import { beforeAll, describe, expect, it } from "vitest";
import { TestDb, ams, type Uid } from "./harness";
import { addDays } from "../../src/lib/dates";

// Retention date in config: 2027-02-14 (proposal). Amsterdam is UTC+1 in February too.
let db: TestDb;
let admin: Uid, perfect: Uid, friend: Uid, lost: Uid;

const run = async () => (await db.admin<{ r: Record<string, unknown> }>("select private.run_retention() as r"))[0].r;
const count = async (table: string) => Number((await db.admin<{ n: number }>(`select count(*)::int as n from ${table}`))[0].n);

beforeAll(async () => {
  db = await TestDb.create();
  await db.setClock(ams("2026-12-28", "10:00"));
  admin = await db.participant("Steffen");
  await db.makeAdmin(admin);
  perfect = await db.participant("Perfect", { photos: true });
  friend = await db.participant("Friend");
  lost = await db.participant("Lost");

  for (let d = "2027-01-01"; d <= "2027-01-31"; d = addDays(d, 1)) {
    await db.setClock(ams(d, "21:00"));
    await db.submit(perfect, d, {}, d === "2027-01-05" ? "Mooie ochtend" : undefined);
    await db.submit(friend, d);
    if (d !== "2027-01-10") await db.submit(lost, d);
    const week = Math.floor((Date.parse(d) - Date.parse("2027-01-01")) / 604_800_000) + 1;
    if (week <= 4 && d === addDays("2027-01-01", (week - 1) * 7 + 1)) {
      const other = [friend, lost, admin][week - 1] ?? null;
      const [{ create_claim }] = await db.as<{ create_claim: string }>(perfect, "select public.create_claim($1, $2, $3)", [week, other, other ? null : "Lotte"]);
      if (other) await db.as(other, "select public.respond_to_claim($1, 'confirm')", [create_claim]);
      else await db.as(admin, "select public.admin_decide_claim($1, true)", [create_claim]);
    }
    if (d === "2027-01-03") await db.as(lost, "select public.create_claim(1, null, 'Buurman Kees')");
    if (d === "2027-01-05") {
      const [{ id }] = await db.admin<{ id: string }>("select id from public.check_ins where user_id = $1 and day = $2", [perfect, d]);
      await db.as(perfect, `insert into public.photos (user_id, check_in_id, storage_path, thumb_path, content_type, bytes, width, height)
        values ($1, $2, $3, $4, 'image/jpeg', 200000, 1600, 1200)`, [perfect, id, `${perfect}/${d}/a.jpg`, `${perfect}/${d}/a.thumb.jpg`]);
      await db.admin("insert into storage.objects (bucket_id, name) values ('checkin-photos', $1), ('checkin-photos', $2)",
        [`${perfect}/${d}/a.jpg`, `${perfect}/${d}/a.thumb.jpg`]);
    }
  }
  await db.setClock(ams("2027-02-02", "10:00"));
  await db.as(admin, "select public.admin_set_label($1, true)", [perfect]);
}, 60_000);

describe("before the retention date", () => {
  it("the job does nothing", async () => {
    await db.setClock(ams("2027-02-13", "23:59"));
    expect(await run()).toMatchObject({ ran: false, deleteFrom: "2027-02-14" });
    expect(await count("public.check_ins")).toBe(92);
    expect(await count("public.photos")).toBe(1);
    expect(await count("public.challenge_results")).toBe(0);
  });

  it("the feed is still open", async () => {
    expect(await db.as(friend, "select 1 from public.check_ins where user_id = $1", [perfect])).toHaveLength(31);
    expect(await db.as(friend, "select 1 from public.photos where user_id = $1", [perfect])).toHaveLength(1);
  });

  it("an admin cannot delete a file that still belongs to a photo", async () => {
    await db.as(admin, "delete from storage.objects where name = $1", [`${perfect}/2027-01-05/a.jpg`]);
    expect(await count("storage.objects")).toBe(2);
  });
});

describe("on the retention date", () => {
  it("the feed closes at midnight, even before the job ran", async () => {
    await db.setClock(ams("2027-02-14", "00:01"));
    expect(await db.as(friend, "select 1 from public.check_ins where user_id = $1", [perfect])).toHaveLength(0);
    expect(await db.as(friend, "select 1 from public.photos where user_id = $1", [perfect])).toHaveLength(0);
    expect(await db.as(perfect, "select 1 from public.check_ins where user_id = $1", [perfect])).toHaveLength(31);
  });

  it("saves the end results and deletes the content", async () => {
    await db.setClock(ams("2027-02-14", "00:05"));
    expect(await run()).toMatchObject({ ran: true, resultsSaved: 4, checkInsDeleted: 92, photosDeleted: 1, claimsDeleted: 5 });
    for (const t of ["public.check_ins", "public.check_in_items", "public.photos", "public.meeting_claims", "public.blocked_claimants"]) {
      expect(await count(t)).toBe(0);
    }
    const results = await db.admin<{ user_id: string; complete_days: number; met_weeks: number; status: string }>(
      "select user_id, complete_days, met_weeks, status from public.challenge_results");
    expect(results.find((r) => r.user_id === perfect)).toMatchObject({ complete_days: 31, met_weeks: 4, status: "finished_eligible" });
    expect(results.find((r) => r.user_id === lost)).toMatchObject({ complete_days: 30, status: "label_lost" });
  });

  it("keeps accounts, consents and labels", async () => {
    expect(await count("public.profiles")).toBe(4);
    expect(await count("public.consents")).toBe(5);
    expect(await count("public.labels")).toBe(1);
  });

  it("progress shows the saved end result", async () => {
    const p = await db.progress(perfect);
    expect(p).toMatchObject({ archived: true, completeDays: 31, weeksMet: 4, status: "finished_eligible", labelAwarded: true, days: [], weeks: [] });
    expect((await db.progress(lost)).status).toBe("label_lost");
    // Admin table keeps working.
    const [{ admin_participants }] = await db.as<{ admin_participants: { id: string; progress: { completeDays: number } }[] }>(admin, "select public.admin_participants()");
    expect(admin_participants.find((r) => r.id === friend)!.progress.completeDays).toBe(31);
  });

  it("running again changes nothing", async () => {
    await db.setClock(ams("2027-02-20", "10:05"));
    expect(await run()).toMatchObject({ ran: true, resultsSaved: 0, checkInsDeleted: 0 });
    const [r] = await db.admin<{ complete_days: number }>("select complete_days from public.challenge_results where user_id = $1", [perfect]);
    expect(r.complete_days).toBe(31);
  });

  it("each participant sees only their own result", async () => {
    expect(await db.as(friend, "select user_id from public.challenge_results")).toEqual([{ user_id: friend }]);
    expect(await db.as(admin, "select user_id from public.challenge_results")).toHaveLength(4);
  });
});

describe("photo files after retention", () => {
  it("are listed for the admin and the admin can delete them", async () => {
    const [{ admin_cleanup_status: s }] = await db.as<{ admin_cleanup_status: { deleteFrom: string; deletedAt: string; orphanedFiles: string[] } }>(admin, "select public.admin_cleanup_status()");
    expect(s.deleteFrom).toBe("2027-02-14");
    expect(s.deletedAt).toBeTruthy();
    expect(s.orphanedFiles).toEqual([`${perfect}/2027-01-05/a.jpg`, `${perfect}/2027-01-05/a.thumb.jpg`]);
    await db.as(admin, "delete from storage.objects where bucket_id = 'checkin-photos'");
    expect(await count("storage.objects")).toBe(0);
  });

  it("nobody else can see the status or run the job", async () => {
    expect(await db.errorAs(friend, "select public.admin_cleanup_status()")).toBe("not_allowed");
    expect(await db.errorAs(friend, "select private.run_retention()")).toMatch(/permission denied/);
    expect(await db.errorAs(admin, "select private.run_retention()")).toMatch(/permission denied/);
  });
});

describe("inactive accounts", () => {
  it("lists accounts without activity for the given number of days, deletes nothing", async () => {
    await db.admin("update public.profiles set created_at = '2026-12-28'");
    await db.admin("update auth.users set last_sign_in_at = $1 where id = $2", [ams("2027-03-01", "09:00"), friend]);
    await db.setClock(ams("2027-05-20", "10:00"));
    const list = async (days: number) =>
      (await db.as<{ admin_inactive_accounts: { displayName: string }[] }>(admin, "select public.admin_inactive_accounts($1)", [days]))[0]
        .admin_inactive_accounts.map((a) => a.displayName).sort();
    expect(await list(90)).toEqual(["Lost", "Perfect", "Steffen"]);
    expect(await list(30)).toEqual(["Friend", "Lost", "Perfect", "Steffen"]);
    expect(await count("public.profiles")).toBe(4);
    expect(await db.errorAs(friend, "select public.admin_inactive_accounts(90)")).toBe("not_allowed");
  });
});
