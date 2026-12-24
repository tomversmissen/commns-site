// The database and the app must agree on progress. This runs the same scenarios through
// the SQL function private.progress_for and through src/lib/progress.ts and compares the results.

import { beforeAll, describe, expect, it } from "vitest";
import { TestDb, ams, type Uid } from "./harness";
import { computeProgress } from "../../src/lib/progress";
import type { ChallengeConfig, CheckIn, MyClaim } from "../../src/backend/types";
import { addDays } from "../../src/lib/dates";

let db: TestDb;
let config: ChallengeConfig;
const people: Record<string, Uid> = {};

async function tsProgress(uid: Uid, now: string) {
  const checkIns = (
    await db.admin<{ day: string; items: Record<string, boolean>; submitted_at: Date }>(
      `select to_char(ci.day, 'YYYY-MM-DD') as day, jsonb_object_agg(it.rule_key, it.met) as items, ci.submitted_at
         from public.check_ins ci join public.check_in_items it on it.check_in_id = ci.id
        where ci.user_id = $1 group by ci.id`, [uid])
  ).map((r): CheckIn => ({ day: r.day, items: r.items as CheckIn["items"], submittedAt: r.submitted_at.toISOString() }));
  const claims = (
    await db.admin<{ week_no: number; status: string; requested_at: Date; other_user_id: string | null; claimant_id: string }>(
      "select week_no, status, requested_at, other_user_id, claimant_id from public.meeting_claims where claimant_id = $1 or other_user_id = $1", [uid])
  ).map((c): MyClaim => ({ weekNo: c.week_no, status: c.status as MyClaim["status"], requestedAt: c.requested_at.toISOString(), asOtherParty: c.claimant_id !== uid }));
  const [{ joined_on }] = await db.admin<{ joined_on: string }>("select to_char(joined_on, 'YYYY-MM-DD') joined_on from public.profiles where id = $1", [uid]);
  return JSON.parse(JSON.stringify(computeProgress({ config, now: new Date(now), checkIns, claims, joinedOn: joined_on, labelAwarded: false })));
}

beforeAll(async () => {
  db = await TestDb.create();
  config = { name: "common habits", startDate: "2027-01-02", endDate: "2027-01-31", timezone: "Europe/Amsterdam", graceMinutes: 1440, commonPeopleWeeks: 4, workoutsPerWeek: 5, claimExpiryHours: 48, maxClaimsPerWeek: 3, claimCountsForBoth: true, retentionDate: "2027-02-14" };
  await db.setClock(ams("2026-12-28", "10:00"));
  for (const name of ["perfect", "partial", "lazy", "friend"]) people[name] = await db.participant(name);

  // Play the whole month: every evening the participants check in.
  for (let d = "2027-01-02"; d <= "2027-01-31"; d = addDays(d, 1)) {
    await db.setClock(ams(d, "21:00"));
    const offset = (Date.parse(d) - Date.parse("2027-01-02")) / 86_400_000;
    // Training: perfect rests on Tuesday and Friday (5 a week), friend trains every day,
    // partial trains only 4 times in week 1, lazy trains on even days until stopping.
    await db.submit(people.perfect, d, { workout: offset % 7 !== 3 && offset % 7 !== 6 });
    await db.submit(people.friend, d);
    await db.submit(people.partial, d, { foods: d !== "2027-01-14", workout: !(offset < 7 && offset % 7 >= 4) });
    if (d < "2027-01-20") await db.submit(people.lazy, d, { workout: offset % 2 === 0 });
    const week = Math.floor((Date.parse(d) - Date.parse("2027-01-02")) / 604_800_000) + 1;
    if (week <= 4 && d === addDays("2027-01-02", (week - 1) * 7 + 2)) {
      const [{ create_claim }] = await db.as<{ create_claim: string }>(people.perfect, "select public.create_claim($1, $2, $3)", [week, week === 1 ? people.friend : week === 2 ? people.partial : week === 3 ? people.lazy : null, week === 4 ? "Lotte" : null]);
      if (week === 4) await db.admin("update public.meeting_claims set status = 'admin_approved' where id = $1", [create_claim]);
      else await db.as(week === 1 ? people.friend : week === 2 ? people.partial : people.lazy, "select public.respond_to_claim($1, 'confirm')", [create_claim]);
    }
  }
}, 60_000);

const moments = [
  ams("2026-12-30", "12:00"), ams("2027-01-02", "07:00"), ams("2027-01-08", "11:00"), ams("2027-01-08", "13:00"),
  ams("2027-01-09", "11:59"), ams("2027-01-09", "23:59"), ams("2027-01-10", "00:00"), ams("2027-01-16", "23:59"), ams("2027-01-17", "00:00"), ams("2027-01-22", "09:00"), ams("2027-01-31", "23:59"),
  ams("2027-02-01", "00:00"), ams("2027-02-01", "12:00"), ams("2027-02-01", "23:59"), ams("2027-02-02", "00:00"), ams("2027-02-03", "12:00"),
];

describe("SQL progress equals app progress", () => {
  for (const who of ["perfect", "partial", "lazy", "friend"]) {
    for (const at of moments) {
      it(`${who} at ${at}`, async () => {
        await db.setClock(at);
        const sql = await db.progress(people[who]);
        expect(sql).toEqual(await tsProgress(people[who], at));
      });
    }
  }

  it("the scenarios end as expected", async () => {
    await db.setClock(ams("2027-02-03", "12:00"));
    expect((await db.progress(people.perfect)).status).toBe("finished_eligible");
    expect((await db.progress(people.friend)).status).toBe("label_lost"); // weeks 2-4 not met (only week 1, as B)
    expect((await db.progress(people.partial)).status).toBe("label_lost"); // 4 trainings in week 1, and 14 January food
    expect((await db.progress(people.lazy)).status).toBe("label_lost"); // stopped after 19 January
    const [{ participant_counter }] = await db.as<{ participant_counter: unknown }>(null, "select public.participant_counter()");
    expect(participant_counter).toEqual({ inRunning: 1, total: 4 });
  });
});
