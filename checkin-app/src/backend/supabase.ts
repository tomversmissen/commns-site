// The real backend: Supabase Auth, Postgres (through the functions in supabase/migrations) and Storage.
// Only the project URL and the publishable key are used here; both are public by design.
// Everything that matters is enforced in the database (row level security and security definer functions).

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type {
  AdminCleanup, AdminClaim, AdminParticipant, AuthState, InactiveAccount, Backend, ChallengeConfig, CheckIn, ClaimView, DailyItems, FeedItem, FeedPage, IncomingClaim, MyData, ParticipantCounter, Profile, Progress,
} from "./types";
import type { IsoDate } from "../lib/dates";

/** Turns a database error like "day_closed" into an Error with that code as message. */
function fail(error: { message: string } | null): never | void {
  if (error) throw new Error(error.message);
}

const BUCKET = "checkin-photos";
const FEED_PAGE = 20;
const SIGNED_URL_SECONDS = 60 * 60;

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

  /** Storage files cannot be deleted from SQL, so the app removes them before the rows go. */
  async function removeFiles(paths: string[]) {
    if (paths.length === 0) return;
    const { error } = await client.storage.from(BUCKET).remove(paths);
    fail(error);
  }

  async function signedUrls(paths: string[]): Promise<Map<string, string>> {
    const urls = new Map<string, string>();
    if (paths.length === 0) return urls;
    const { data, error } = await client.storage.from(BUCKET).createSignedUrls(paths, SIGNED_URL_SECONDS);
    fail(error);
    for (const s of data ?? []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl);
    return urls;
  }

  async function ownPhotoPaths(uid: string): Promise<string[]> {
    const { data, error } = await client.from("photos").select("storage_path, thumb_path").eq("user_id", uid);
    fail(error);
    return (data ?? []).flatMap((p) => [p.storage_path, p.thumb_path]);
  }

  return {
    kind: "supabase",
    client,
    now: () => new Date(Date.now() + offsetMs),

    async getConfig() {
      if (config) return config;
      const { data, error } = await client
        .from("challenge_config")
        .select("name, start_date, end_date, timezone, grace_until_next_day_local_time, max_note_length, common_people_weeks, claim_expiry_hours, max_claims_per_week, claim_counts_for_both, photo_max_bytes, photo_max_long_side_px, photos_per_day_max, retention_delete_content_after")
        .single();
      fail(error);
      config = {
        name: data!.name,
        startDate: data!.start_date,
        endDate: data!.end_date,
        timezone: data!.timezone,
        graceMinutes: parseTime(data!.grace_until_next_day_local_time),
        maxNoteLength: data!.max_note_length,
        commonPeopleWeeks: data!.common_people_weeks,
        claimExpiryHours: data!.claim_expiry_hours,
        maxClaimsPerWeek: data!.max_claims_per_week,
        claimCountsForBoth: data!.claim_counts_for_both,
        photoMaxBytes: data!.photo_max_bytes,
        photoMaxLongSide: data!.photo_max_long_side_px,
        photosPerDayMax: data!.photos_per_day_max,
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

    async completeSignup(name, photos) {
      const clean = name.trim();
      if (clean.length < 1 || clean.length > 40) throw new Error("invalid_name");
      const steps: [string, Record<string, unknown>][] = [
        ["create_profile", { p_display_name: clean }],
        ["give_consent", { p_kind: "participation" }],
      ];
      if (photos) steps.push(["give_consent", { p_kind: "photos" }]);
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

    async submitCheckIn(day: IsoDate, items: DailyItems, note: string | null) {
      const { data, error } = await client.rpc("submit_check_in", { p_day: day, p_items: items, p_note: note });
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

    // ---------- Photos ----------

    async getPhotoConsent() {
      const uid = await myId();
      const { data, error } = await client.from("consents").select("id").eq("user_id", uid).eq("kind", "photos").is("withdrawn_at", null).limit(1);
      fail(error);
      return (data ?? []).length > 0;
    },

    async getDayPhotos(day) {
      const uid = await myId();
      const { data, error } = await client
        .from("photos")
        .select("id, storage_path, thumb_path, width, height, check_ins!inner(day)")
        .eq("user_id", uid)
        .eq("check_ins.day", day)
        .order("created_at");
      fail(error);
      const rows = (data ?? []) as unknown as { id: string; storage_path: string; thumb_path: string; width: number; height: number }[];
      const urls = await signedUrls(rows.flatMap((r) => [r.thumb_path, r.storage_path]));
      return rows
        .filter((r) => urls.has(r.thumb_path) && urls.has(r.storage_path))
        .map((r) => ({ id: r.id, thumbUrl: urls.get(r.thumb_path)!, fullUrl: urls.get(r.storage_path)!, width: r.width, height: r.height }));
    },

    async addPhoto(day, photo) {
      const uid = await myId();
      const { data: ci, error } = await client.from("check_ins").select("id").eq("user_id", uid).eq("day", day).maybeSingle();
      fail(error);
      if (!ci) throw new Error("no_check_in");
      const id = crypto.randomUUID();
      const full = `${uid}/${day}/${id}.jpg`;
      const thumb = `${uid}/${day}/${id}.thumb.jpg`;
      const bucket = client.storage.from(BUCKET);
      const up1 = await bucket.upload(full, photo.full, { contentType: "image/jpeg", upsert: false });
      fail(up1.error);
      const up2 = await bucket.upload(thumb, photo.thumb, { contentType: "image/jpeg", upsert: false });
      if (up2.error) {
        await bucket.remove([full]);
        fail(up2.error);
      }
      const { error: rowError } = await client.from("photos").insert({
        user_id: uid,
        check_in_id: ci.id,
        storage_path: full,
        thumb_path: thumb,
        content_type: "image/jpeg",
        bytes: photo.full.size,
        width: photo.width,
        height: photo.height,
      });
      if (rowError) {
        // Refused by the rules (day closed, limit reached, no consent): do not leave the files behind.
        await bucket.remove([full, thumb]);
        throw new Error(/row-level security/i.test(rowError.message) ? "photo_not_allowed" : rowError.message);
      }
    },

    async deletePhoto(photoId) {
      const { data, error } = await client.from("photos").select("storage_path, thumb_path, user_id").eq("id", photoId).maybeSingle();
      fail(error);
      if (!data) return;
      const uid = await myId();
      if (data.user_id === uid) await removeFiles([data.storage_path, data.thumb_path]);
      const { error: delError } = await client.from("photos").delete().eq("id", photoId);
      fail(delError);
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

    // ---------- Feed ----------

    async getFeed(cursor: string | null): Promise<FeedPage> {
      const uid = await myId();
      // Newest day first; within a day the latest submission first. The cursor is "day|submitted_at" of the last item.
      let req = client
        .from("check_ins")
        .select("id, user_id, day, note, submitted_at, profiles!inner(display_name), check_in_items(rule_key, met), photos(id, storage_path, thumb_path, width, height)")
        .order("day", { ascending: false })
        .order("submitted_at", { ascending: false })
        .limit(FEED_PAGE + 1);
      if (cursor) {
        const [d, at] = cursor.split("|");
        req = req.or(`day.lt.${d},and(day.eq.${d},submitted_at.lt."${at}")`);
      }
      const { data, error } = await req;
      fail(error);
      type Row = {
        id: string; user_id: string; day: IsoDate; note: string | null; submitted_at: string;
        profiles: { display_name: string } | { display_name: string }[];
        check_in_items: { rule_key: keyof DailyItems; met: boolean }[];
        photos: { id: string; storage_path: string; thumb_path: string; width: number; height: number }[];
      };
      const rows = (data ?? []) as unknown as Row[];
      const page = rows.slice(0, FEED_PAGE);

      // Short lived signed URLs: the bucket is private.
      const paths = page.flatMap((r) => r.photos.flatMap((p) => [p.thumb_path, p.storage_path]));
      const urls = await signedUrls(paths);

      const items: FeedItem[] = page.map((r) => {
        const profile = Array.isArray(r.profiles) ? r.profiles[0] : r.profiles;
        const items = { mornings: false, foods: false, hours: false, steps: false } as DailyItems;
        for (const it of r.check_in_items) items[it.rule_key] = it.met;
        return {
          checkInId: r.id,
          userId: r.user_id,
          displayName: profile?.display_name ?? "",
          day: r.day,
          items,
          note: r.note,
          photos: r.photos
            .filter((p) => urls.has(p.thumb_path) && urls.has(p.storage_path))
            .map((p) => ({ id: p.id, thumbUrl: urls.get(p.thumb_path)!, fullUrl: urls.get(p.storage_path)!, width: p.width, height: p.height })),
          isOwn: r.user_id === uid,
        };
      });
      const last = page[page.length - 1];
      return { items, next: rows.length > FEED_PAGE && last ? `${last.day}|${last.submitted_at}` : null };
    },

    async deleteCheckIn(checkInId) {
      const uid = await myId();
      // Own photo files first. An admin cannot delete someone else's files from the app;
      // those are cleaned up by the retention job (see supabase/README.md).
      const { data, error } = await client.from("photos").select("storage_path, thumb_path").eq("check_in_id", checkInId).eq("user_id", uid);
      fail(error);
      await removeFiles((data ?? []).flatMap((p) => [p.storage_path, p.thumb_path]));
      const { error: delError } = await client.from("check_ins").delete().eq("id", checkInId);
      fail(delError);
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

    async setPhotoConsent(on) {
      const { error } = await client.rpc(on ? "give_consent" : "withdraw_consent", { p_kind: "photos" });
      fail(error);
    },

    async deleteMyPhotos() {
      const uid = await myId();
      await removeFiles(await ownPhotoPaths(uid));
      const { error } = await client.from("photos").delete().eq("user_id", uid);
      fail(error);
    },

    async deleteAccount() {
      const uid = await myId();
      await removeFiles(await ownPhotoPaths(uid));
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

    async adminCleanupStatus() {
      const { data, error } = await client.rpc("admin_cleanup_status");
      fail(error);
      return data as AdminCleanup;
    },

    async adminRemoveOrphanedFiles(paths: string[]) {
      // The Storage API takes a limited number of paths per call. It skips files it may not delete.
      let removed = 0;
      for (let i = 0; i < paths.length; i += 100) {
        const { data, error } = await client.storage.from(BUCKET).remove(paths.slice(i, i + 100));
        fail(error);
        removed += data?.length ?? 0;
      }
      return removed;
    },

    async adminInactiveAccounts(days: number) {
      const { data, error } = await client.rpc("admin_inactive_accounts", { p_days: days });
      fail(error);
      return (data ?? []) as InactiveAccount[];
    },
  };
}
