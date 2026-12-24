// The real backend: Supabase Auth and Postgres (through the functions in supabase/migrations).
// Only the project URL and the publishable key are used here; both are public by design.
// Everything that matters is enforced in the database (row level security and security definer functions).

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type {
  AdminCleanup, AdminClaim, AdminFeedback, AdminParticipant, AuthState, InactiveAccount, Backend, ChallengeConfig, CheckIn, CheckInItems, ClaimView, FeedbackItem, IncomingClaim, MyData, ParticipantCounter, Profile, Progress,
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
        .select("name, start_date, end_date, timezone, grace_until_next_day_local_time, common_people_weeks, workouts_per_week, claim_expiry_hours, max_claims_per_week, claim_counts_for_both, retention_delete_content_after")
        .single();
      fail(error);
      config = {
        name: data!.name,
        startDate: data!.start_date,
        endDate: data!.end_date,
        timezone: data!.timezone,
        graceMinutes: parseTime(data!.grace_until_next_day_local_time),
        commonPeopleWeeks: data!.common_people_weeks,
        workoutsPerWeek: data!.workouts_per_week,
        claimExpiryHours: data!.claim_expiry_hours,
        maxClaimsPerWeek: data!.max_claims_per_week,
        claimCountsForBoth: data!.claim_counts_for_both,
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

    async getIncomingClaims(): Promise<IncomingClaim[]> {
      const { data, error } = await client.rpc("my_incoming_claims");
      fail(error);
      return ((data ?? []) as { id: string; claimant_id: string; claimant_name: string; week_no: number; note: string | null; requested_at: string }[]).map((c) => ({
        id: c.id,
        claimantId: c.claimant_id,
        claimantName: c.claimant_name,
        weekNo: c.week_no,
        note: c.note,
        requestedAt: c.requested_at,
      }));
    },

    async getCounter() {
      const { data, error } = await client.rpc("participant_counter");
      fail(error);
      return data as ParticipantCounter;
    },

    // ---------- Week ----------

    async getMyClaims(): Promise<ClaimView[]> {
      const { data, error } = await client.rpc("my_claims");
      fail(error);
      type Row = { id: string; week_no: number; other_name: string; is_free_text: boolean; note: string | null; status: ClaimView["status"]; decline_reason: ClaimView["declineReason"]; requested_at: string };
      return ((data ?? []) as Row[]).map((c) => ({
        id: c.id,
        weekNo: c.week_no,
        otherName: c.other_name,
        isFreeText: c.is_free_text,
        note: c.note,
        status: c.status,
        declineReason: c.decline_reason,
        requestedAt: c.requested_at,
      }));
    },

    async searchParticipants(query: string) {
      const uid = await myId();
      // Escape the LIKE wildcards so a name with % or _ is searched literally.
      const q = query.trim().replace(/[\\%_]/g, (m) => "\\" + m);
      let req = client.from("profiles").select("id, display_name").neq("id", uid).is("deleted_at", null).order("display_name").limit(8);
      if (q) req = req.ilike("display_name", `%${q}%`);
      const { data, error } = await req;
      fail(error);
      return (data ?? []).map((p) => ({ id: p.id as string, displayName: p.display_name as string }));
    },

    async createClaim(weekNo, other, note) {
      const { error } = await client.rpc("create_claim", {
        p_week_no: weekNo,
        p_other_user_id: "userId" in other ? other.userId : null,
        p_other_name: "name" in other ? other.name : null,
        p_note: note,
      });
      fail(error);
    },

    async respondToClaim(claimId, decision) {
      const { error } = await client.rpc("respond_to_claim", { p_claim_id: claimId, p_decision: decision });
      fail(error);
    },

    async blockClaimant(userId) {
      const uid = await myId();
      const { error } = await client
        .from("blocked_claimants")
        .upsert({ blocker_id: uid, blocked_id: userId }, { onConflict: "blocker_id,blocked_id", ignoreDuplicates: true });
      fail(error);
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

    async adminClaims() {
      const { data, error } = await client.rpc("admin_claims");
      fail(error);
      return (data ?? []) as AdminClaim[];
    },

    async adminDecideClaim(claimId, approve, note) {
      const { error } = await client.rpc("admin_decide_claim", { p_claim_id: claimId, p_approve: approve, p_note: note });
      fail(error);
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
