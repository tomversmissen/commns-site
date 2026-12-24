import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { TestDb, ams, type Uid } from "./harness";
import { addDays } from "../../src/lib/dates";

// common workouts (migration 10): train 5 days a week, in the common people weeks 2-8, 9-15, 16-22, 23-29 January.
let db: TestDb;
let anna: Uid, bram: Uid, cas: Uid, admin: Uid;

/** Checks in every day from `from` to `to`, with a training on the given offsets (0 = first day). */
async function checkInDays(uid: Uid, from: string, to: string, trainedOn: (offset: number) => boolean) {
  for (let d = from, i = 0; d <= to; d = addDays(d, 1), i++) {
    await db.setClock(ams(d, "21:00"));
    await db.submit(uid, d, { workout: trainedOn(i) });
  }
}

beforeAll(async () => {
  db = await TestDb.create();
  await db.setClock(ams("2026-12-28", "10:00"));
  anna = await db.participant("Anna"); // 5 trainings in week 1
  bram = await db.participant("Bram"); // 4 trainings in week 1
  cas = await db.participant("Cas"); // 5 trainings by Wednesday 6 January
  admin = await db.participant("Beheer");
  await db.makeAdmin(admin);
  await checkInDays(anna, "2027-01-02", "2027-01-08", (i) => i !== 3 && i !== 6);
  await checkInDays(bram, "2027-01-02", "2027-01-08", (i) => i < 4);
  await checkInDays(cas, "2027-01-02", "2027-01-06", () => true);
  // common people week 1 met for everyone (counts for both), so only common workouts decides.
  await db.setClock(ams("2027-01-06", "21:30"));
  for (const [a, b] of [[anna, bram], [cas, admin]]) {
    const [{ create_claim }] = await db.as<{ create_claim: string }>(a, "select public.create_claim(1, $1, null)", [b]);
    await db.as(b, "select public.respond_to_claim($1, 'confirm')", [create_claim]);
  }
}, 30_000);

describe("saving a check-in", () => {
  it("stores the training next to the four daily habits", async () => {
    await db.setClock(ams("2027-01-07", "20:00"));
    const [r] = await db.submit(cas, "2027-01-07", { workout: false });
    expect(r.submit_check_in).toMatchObject({ day: "2027-01-07", items: { mornings: true, foods: true, hours: true, steps: true, workout: false } });
  });

  it("refuses a check-in without the training (an old version of the app) or with a non-boolean", async () => {
    await db.setClock(ams("2027-01-07", "20:00"));
    expect(await db.errorAs(cas, `select public.submit_check_in('2027-01-07', '{"mornings":true,"foods":true,"hours":true,"steps":true}')`)).toBe("invalid_items");
    expect(await db.errorAs(cas, `select public.submit_check_in('2027-01-07', '{"mornings":true,"foods":true,"hours":true,"steps":true,"workout":"ja"}')`)).toBe("invalid_items");
    expect(await db.errorAs(cas, `select public.submit_check_in('2027-01-07', '{"mornings":true,"foods":true,"hours":true,"steps":true,"workout":true,"extra":true}')`)).toBe("invalid_items");
  });
});

describe("progress", () => {
  it("a day without a training is still complete", async () => {
    await db.setClock(ams("2027-01-08", "22:00"));
    const p = await db.progress(anna);
    expect(p.days[3]).toMatchObject({ day: "2027-01-05", state: "complete", workout: false });
    expect(p.completeDays).toBe(7);
  });

  it("the week is met at 5, even before the week ends", async () => {
    await db.setClock(ams("2027-01-06", "22:00"));
    expect((await db.progress(cas)).workouts[0]).toMatchObject({ weekNo: 1, count: 5, target: 5, state: "met", final: false });
  });

  it("4 trainings: open until the last day closes at the end of the next day, then the label is lost", async () => {
    await db.setClock(ams("2027-01-09", "23:59"));
    const before = await db.progress(bram);
    expect(before.workouts[0]).toMatchObject({ count: 4, state: "open", final: false });
    expect(before.status).toBe("on_track");

    await db.setClock(ams("2027-01-10", "00:00"));
    const after = await db.progress(bram);
    expect(after.workouts[0]).toMatchObject({ count: 4, state: "unmet", final: true });
    expect(after.status).toBe("label_lost");
    expect((await db.progress(anna)).workouts[0]).toMatchObject({ count: 5, state: "met", final: true });
  });

  it("a training ticked on yesterday morning still counts for last week", async () => {
    await db.setClock(ams("2027-01-09", "09:00"));
    await db.submit(bram, "2027-01-08", { workout: true });
    expect((await db.progress(bram)).workouts[0]).toMatchObject({ count: 5, state: "met" });
    await db.submit(bram, "2027-01-08", { workout: false });
  });

  it("only weeks 1 to 4 have a goal (30 and 31 January do not)", async () => {
    await db.setClock(ams("2027-01-10", "00:00"));
    const p = await db.progress(anna);
    expect(p.workouts.map((w) => `${w.start}/${w.end}`)).toEqual([
      "2027-01-02/2027-01-08", "2027-01-09/2027-01-15", "2027-01-16/2027-01-22", "2027-01-23/2027-01-29",
    ]);
    expect(p.workouts[1]).toMatchObject({ count: 0, state: "open" });
    expect(p.workouts[2].state).toBe("future");
  });

  it("the counter and the admin overview follow", async () => {
    await db.setClock(ams("2027-01-10", "00:00"));
    const [{ admin_participants }] = await db.as<{ admin_participants: { id: string; progress: { status: string; workouts: { count: number }[] } }[] }>(
      admin, "select public.admin_participants()");
    expect(admin_participants.find((r) => r.id === bram)!.progress).toMatchObject({ status: "label_lost", workouts: [{ count: 4 }, {}, {}, {}] });
  });

  it("the setting can be changed (0 turns common workouts off)", async () => {
    await db.setClock(ams("2027-01-10", "00:00"));
    await db.admin("update public.challenge_config set workouts_per_week = 4");
    expect((await db.progress(bram)).workouts[0]).toMatchObject({ target: 4, state: "met" });
    await db.admin("update public.challenge_config set workouts_per_week = 0");
    expect((await db.progress(bram)).workouts).toEqual([]);
    await db.admin("update public.challenge_config set workouts_per_week = 5");
  });
});

describe("upgrading a database with check-ins from before migration 10", () => {
  it("gives existing check-ins no training, so they are still complete days", async () => {
    const dir = join(import.meta.dirname, "../../../supabase");
    const pg = new PGlite();
    await pg.exec(readFileSync(join(dir, "tests/supabase-stub.sql"), "utf8"));
    const files = readdirSync(join(dir, "migrations")).filter((f) => f.endsWith(".sql")).sort();
    const ten = files.findIndex((f) => f.includes("_common_workouts"));
    for (const f of files.slice(0, ten)) await pg.exec(readFileSync(join(dir, "migrations", f), "utf8"));
    await pg.exec(`
      insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000001', 'a@example.test');
      insert into private.test_clock (fake_now) values ('2027-01-02T19:00Z');
      select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
      select public.create_profile('A');
      select public.give_consent('participation');
      select public.submit_check_in('2027-01-02', '{"mornings":true,"foods":true,"hours":true,"steps":true}');`);
    await pg.exec(readFileSync(join(dir, "migrations", files[ten]), "utf8"));
    const { rows } = await pg.query<{ p: { days: { state: string; workout: boolean }[]; workouts: { count: number }[] } }>(
      "select private.progress_for('00000000-0000-0000-0000-000000000001') as p");
    expect(rows[0].p.days[0]).toMatchObject({ state: "complete", workout: false });
    expect(rows[0].p.workouts[0].count).toBe(0);
    const items = await pg.query<{ n: number }>("select count(*)::int as n from public.check_in_items where rule_key = 'workout'");
    expect(items.rows[0].n).toBe(1);
  });
});
