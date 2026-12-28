// common people left common habits on 28 December 2026 (migration 12). These tests check that it is
// really off: nobody can make, answer, read or review claims or block anyone, and the label only
// depends on the four daily habits and common workouts.

import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { TestDb, ams, type Uid } from "./harness";
import { addDays } from "../../src/lib/dates";

let db: TestDb;
let anna: Uid, bram: Uid, admin: Uid;

beforeAll(async () => {
  db = await TestDb.create();
  await db.setClock(ams("2026-12-28", "10:00"));
  anna = await db.participant("Anna");
  bram = await db.participant("Bram");
  admin = await db.participant("Steffen");
  await db.makeAdmin(admin);
}, 30_000);

describe("common people is off", () => {
  it("participants cannot make, answer or read claims", async () => {
    await db.setClock(ams("2027-01-03", "18:00"));
    for (const sql of [
      `select public.create_claim(1, '${bram}', null)`,
      "select public.create_claim(1, null, 'Lotte')",
      "select public.respond_to_claim('00000000-0000-0000-0000-000000000000', 'confirm')",
      "select * from public.my_incoming_claims()",
      "select * from public.my_claims()",
      "select * from public.meeting_claims",
    ]) {
      expect(await db.errorAs(anna, sql), sql).toMatch(/permission denied/);
    }
  });

  it("nobody can block anyone any more", async () => {
    expect(await db.errorAs(anna, "insert into public.blocked_claimants (blocker_id, blocked_id) values (auth.uid(), $1)", [bram])).toMatch(/permission denied/);
    expect(await db.errorAs(anna, "select * from public.blocked_claimants")).toMatch(/permission denied/);
  });

  it("admins cannot review claims any more either", async () => {
    expect(await db.errorAs(admin, "select public.admin_claims()")).toMatch(/permission denied/);
    expect(await db.errorAs(admin, "select public.admin_decide_claim('00000000-0000-0000-0000-000000000000', true)")).toMatch(/permission denied/);
  });

  it("the label only depends on the daily habits and common workouts", async () => {
    // Every day all four, trained 5 times a week (rest on day 4 and 7 of each week): finished without meeting anyone.
    for (let d = "2027-01-02", i = 0; d <= "2027-01-31"; d = addDays(d, 1), i++) {
      await db.setClock(ams(d, "21:00"));
      await db.submit(anna, d, { workout: i % 7 !== 3 && i % 7 !== 6 });
    }
    await db.setClock(ams("2027-02-02", "10:00"));
    const p = await db.progress(anna);
    expect(p).not.toHaveProperty("weeks");
    expect(p.workouts.map((w) => w.state)).toEqual(["met", "met", "met", "met"]);
    expect(p.status).toBe("finished_eligible");
    await db.as(admin, "select public.admin_set_label($1, true)", [anna]);
  });
});

describe("upgrading a database with claims from before migration 12", () => {
  it("empties the claims and blocks, and the week no longer depends on them", async () => {
    const dir = join(import.meta.dirname, "../../../supabase");
    const pg = new PGlite();
    await pg.exec(readFileSync(join(dir, "tests/supabase-stub.sql"), "utf8"));
    const files = readdirSync(join(dir, "migrations")).filter((f) => f.endsWith(".sql")).sort();
    const twelve = files.findIndex((f) => f.includes("_zonder_common_people"));
    expect(twelve).toBeGreaterThan(0);
    for (const f of files.slice(0, twelve)) await pg.exec(readFileSync(join(dir, "migrations", f), "utf8"));
    const a = "00000000-0000-0000-0000-000000000001";
    const b = "00000000-0000-0000-0000-000000000002";
    await pg.exec(`
      insert into auth.users (id, email) values ('${a}', 'a@example.test'), ('${b}', 'b@example.test');
      insert into private.test_clock (fake_now) values ('2026-12-28T10:00Z');
      select set_config('request.jwt.claim.sub', '${b}', false);
      select public.create_profile('B');
      select public.give_consent('participation');
      select set_config('request.jwt.claim.sub', '${a}', false);
      select public.create_profile('A');
      select public.give_consent('participation');
      update private.test_clock set fake_now = '2027-01-03T17:00Z';
      select public.create_claim(1, '${b}', null);
      insert into public.blocked_claimants (blocker_id, blocked_id) values ('${a}', '${b}');`);
    // Before migration 12 a claim nobody answered keeps week 1 waiting.
    const before = await pg.query<{ p: { weeks: { state: string }[] } }>(`select private.progress_for('${a}') as p`);
    expect(before.rows[0].p.weeks[0].state).toBe("pending");

    await pg.exec(readFileSync(join(dir, "migrations", files[twelve]), "utf8"));
    const counts = await pg.query<{ claims: number; blocks: number }>(
      "select (select count(*)::int from public.meeting_claims) as claims, (select count(*)::int from public.blocked_claimants) as blocks");
    expect(counts.rows[0]).toEqual({ claims: 0, blocks: 0 });
    const after = await pg.query<{ p: Record<string, unknown> }>(`select private.progress_for('${a}') as p`);
    expect(after.rows[0].p).not.toHaveProperty("weeks");
    expect(after.rows[0].p.status).toBe("on_track");
  });
});
