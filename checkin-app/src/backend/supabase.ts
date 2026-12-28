// The real backend: Supabase Auth and Postgres (through the functions in supabase/migrations).
// Only the project URL and the publishable key are used here; both are public by design.
// Everything that matters is enforced in the database (row level security and security definer functions).

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type {
  AdminCleanup, AdminFeedback, AdminParticipant, AuthState, InactiveAccount, Backend, ChallengeConfig, CheckIn, CheckInItems, FeedbackItem, MyData, ParticipantCounter, Profile, Progress,
} from "./types";
import type { IsoDate } from "../lib/dates";

/** Turns a database error like "day_closed" into an Error with that code as message. */
function fail(error: { message: string } | null): never | void {
  if (error) throw new Error(error.message);
}

function parseTime(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

export async function createSupabaseBackend(url: string, key: string): Promise<Backend & { client: SupabaseClient }> {
  const client = createClient(url, key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "pkce" },
  });

  // Opening the login link lands here with ?code=... (or ?error=... when it expired). supabase-js exchanges
  // the code while initialising; getSession() waits for that. Then the query string is cleaned up.
  const params = new URLSearchParams(location.search);
  const cameFromLink = params.has("code") || params.has("error") || params.has("error_description");
  const { data: initial } = await client.auth.getSession();
  const linkError = cameFromLink && !initial.session;
  if (cameFromLink) history.replaceState(null, "", location.pathname + location.hash);

  // The phone's clock is not trusted: measure the difference with the server once.
  let offsetMs = 0;
  const t0 = Date.now();
  const { data: serverNow, error: timeError } = await client.rpc("server_now");
  if (!timeError && serverNow) offsetMs = Date.parse(serverNow as string) - (t0 + Date.now()) / 2;

  let config: ChallengeConfig | null = null;

  async function myId(): Promise<string> {
    const { data } = await client.auth.getUser();
    if (!data.user) throw new Error("not_authenticated");
    return data.user.id;
  }

  return {
    kind: "supabase",
    client,
    now: () => new Date(Date.now() + offsetMs),

    async getConfig() {
      if (config) return config;
      const { data, error } = await client
        .from("challenge_config")
        .select("name, start_date, end_date, timezone, grace_until_next_day_local_time, common_people_weeks, workouts_per_week, retention_delete_content_after")
        .single();
      fail(error);
      config = {
        name: data!.name,
        startDate: data!.start_date,
        endDate: data!.end_date,
        timezone: data!.timezone,
        graceMinutes: parseTime(data!.grace_until_next_day_local_time),
        // The column keeps its old name; it is the number of weeks with a common workouts goal.
        goalWeeks: data!.common_people_weeks,
        workoutsPerWeek: data!.workouts_per_week,
        retentionDate: data!.retention_delete_content_after,
      };
      return config;
    },

    linkError,

    async getAuthState(): Promise<AuthState> {
      const { data } = await client.auth.getSession();
      const uid = data.session?.user.id;
      if (!uid) return "signed_out";
      const [profile, consent] = await Promise.all([
        client.from("profiles").select("id").eq("id", uid).is("deleted_at", null).maybeSingle(),
        client.from("consents").select("id").eq("user_id", uid).eq("kind", "participation").is("withdrawn_at", null).limit(1),
      ]);
      fail(profile.error);
      fail(consent.error);
      return profile.data && (consent.data ?? []).length > 0 ? "ready" : "needs_profile";
    },

    onAuthChange(cb) {
      // Do not call Supabase inside this callback directly (supabase-js holds a lock); defer it.
      const { data } = client.auth.onAuthStateChange((event) => {
        if (event === "SIGNED_IN" || event === "SIGNED_OUT") setTimeout(cb, 0);
      });
      return () => data.subscription.unsubscribe();
    },

    async sendLoginEmail(email) {
      const { error } = await client.auth.signInWithOtp({
        email: email.trim(),
        options: { emailRedirectTo: `${location.origin}${import.meta.env.BASE_URL}`, shouldCreateUser: true },
      });
      if (!error) return;
      if (error.status === 429 || /rate limit/i.test(error.message)) throw new Error("rate_limited");
      if (/invalid|email/i.test(error.message) && error.status === 400) throw new Error("invalid_email");
      throw new Error(error.message);
    },

    async verifyLoginCode(email, code) {
      const { error } = await client.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: "email" });
      if (!error) return;
      if (error.status === 429) throw new Error("rate_limited");
      throw new Error("invalid_code");
    },

    async completeSignup(name) {
      const clean = name.trim();
      if (clean.length < 1 || clean.length > 40) throw new Error("invalid_name");
      const steps: [string, Record<string, unknown>][] = [
        ["create_profile", { p_display_name: clean }],
        ["give_consent", { p_kind: "participation" }],
      ];
      for (const [fn, args] of steps) {
        const { error } = await client.rpc(fn, args);
        fail(error);
      }
    },

    async getProfile(): Promise<Profile | null> {
      const { data: auth } = await client.auth.getUser();
      if (!auth.user) return null;
      const { data, error } = await client.from("profiles").select("id, display_name, is_admin").eq("id", auth.user.id).maybeSingle();
      fail(error);
      return data ? { id: data.id, displayName: data.display_name, isAdmin: data.is_admin } : null;
    },

    async getProgress() {
      const { data, error } = await client.rpc("my_progress");
      fail(error);
      return data as Progress;
    },

    async getCheckIn(day: IsoDate) {
      const { data, error } = await client.rpc("my_check_in", { p_day: day });
      fail(error);
      return (data as CheckIn | null) ?? null;
    },

    async submitCheckIn(day: IsoDate, items: CheckInItems) {
      const { data, error } = await client.rpc("submit_check_in", { p_day: day, p_items: items });
      fail(error);
      return data as CheckIn;
    },

    async getCounter() {
      const { data, error } = await client.rpc("participant_counter");
      fail(error);
      return data as ParticipantCounter;
    },

    // ---------- Feedback ----------

    async getMyFeedback(): Promise<FeedbackItem[]> {
      // Admins may read everything, so always filter on the current user here.
      const uid = await myId();
      const { data, error } = await client.from("feedback").select("id, kind, body, created_at").eq("user_id", uid).order("created_at", { ascending: false });
      fail(error);
      return (data ?? []).map((f) => ({ id: f.id, kind: f.kind as FeedbackItem["kind"], body: f.body, createdAt: f.created_at }));
    },

    async sendFeedback(kind, body) {
      const { error } = await client.rpc("submit_feedback", { p_kind: kind, p_body: body });
      fail(error);
    },

    async deleteFeedback(id) {
      const { error } = await client.from("feedback").delete().eq("id", id);
      fail(error);
    },

    // ---------- Ik ----------

    async getMyData() {
      const { data, error } = await client.rpc("my_data");
      fail(error);
      if (!data) throw new Error("not_authenticated");
      return data as MyData;
    },

    async updateDisplayName(name) {
      const uid = await myId();
      const clean = name.trim();
      if (clean.length < 1 || clean.length > 40) throw new Error("invalid_name");
      const { error } = await client.from("profiles").update({ display_name: clean }).eq("id", uid);
      fail(error);
    },

    async deleteAccount() {
      const { error } = await client.rpc("delete_my_account");
      fail(error);
      // The user no longer exists on the server; only clear the local session.
      await client.auth.signOut({ scope: "local" });
    },

    async signOut() {
      const { error } = await client.auth.signOut();
      fail(error);
    },

    // ---------- Beheer ----------

    async adminParticipants() {
      const { data, error } = await client.rpc("admin_participants");
      fail(error);
      return (data ?? []) as AdminParticipant[];
    },

    async adminSetLabel(userId, award, note, force = false) {
      const { error } = await client.rpc("admin_set_label", { p_user_id: userId, p_award: award, p_note: note, p_force: force });
      fail(error);
    },

    async adminAwardEligible(userIds) {
      const { data, error } = await client.rpc("admin_award_eligible", { p_user_ids: userIds });
      fail(error);
      return data as number;
    },

    async adminFeedback() {
      const { data, error } = await client.rpc("admin_feedback");
      fail(error);
      return (data ?? []) as AdminFeedback[];
    },

    async adminCleanupStatus() {
      const { data, error } = await client.rpc("admin_cleanup_status");
      fail(error);
      return data as AdminCleanup;
    },

    async adminInactiveAccounts(days: number) {
      const { data, error } = await client.rpc("admin_inactive_accounts", { p_days: days });
      fail(error);
      return (data ?? []) as InactiveAccount[];
    },
  };
}
