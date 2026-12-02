// The real backend: Supabase Auth, Postgres (through the functions in supabase/migrations) and Storage.
// Only the project URL and the publishable key are used here; both are public by design.
// Everything that matters is enforced in the database (row level security and security definer functions).

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Backend, ChallengeConfig, CheckIn, DailyItems, IncomingClaim, ParticipantCounter, Profile, Progress } from "./types";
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

  // The phone's clock is not trusted: measure the difference with the server once.
  let offsetMs = 0;
  const t0 = Date.now();
  const { data: serverNow, error: timeError } = await client.rpc("server_now");
  if (!timeError && serverNow) offsetMs = Date.parse(serverNow as string) - (t0 + Date.now()) / 2;

  let config: ChallengeConfig | null = null;

  return {
    kind: "supabase",
    client,
    now: () => new Date(Date.now() + offsetMs),

    async getConfig() {
      if (config) return config;
      const { data, error } = await client
        .from("challenge_config")
        .select("name, start_date, end_date, timezone, grace_until_next_day_local_time, max_note_length, common_people_weeks, claim_expiry_hours, claim_counts_for_both")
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
        claimCountsForBoth: data!.claim_counts_for_both,
      };
      return config;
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
      return ((data ?? []) as { id: string; claimant_name: string; week_no: number; note: string | null; requested_at: string }[]).map((c) => ({
        id: c.id,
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
  };
}
