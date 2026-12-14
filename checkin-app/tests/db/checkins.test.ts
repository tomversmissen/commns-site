import { beforeAll, describe, expect, it } from "vitest";
import { TestDb, ams, type Uid } from "./harness";

let db: TestDb;
let anna: Uid, bram: Uid, cas: Uid, admin: Uid, nina: Uid;

beforeAll(async () => {
  db = await TestDb.create();
  await db.setClock(ams("2026-12-20", "10:00"));
  anna = await db.participant("Anna", { photos: true });
  bram = await db.participant("Bram");
  cas = await db.participant("Cas");
  admin = await db.participant("Steffen");
  await db.makeAdmin(admin);
  // Nina has a profile but no participation consent.
  nina = await db.createUser("nina@example.test");
  await db.as(nina, "select public.create_profile('Nina')");
});

describe("submit_check_in", () => {
  it("accepts today, with time set by the server", async () => {
    await db.setClock(ams("2027-01-05", "20:00"));
    const [r] = await db.submit(anna, "2027-01-05", {}, "Om 5:40 op.");
    expect(r.submit_check_in).toMatchObject({ day: "2027-01-05", note: "Om 5:40 op.", submittedAt: "2027-01-05T19:00:00+00:00" });
  });

  it("rejects a future day and days outside the challenge", async () => {
    await db.setClock(ams("2027-01-05", "20:00"));
    expect(await db.errorAs(anna, "select public.submit_check_in('2027-01-06', '{\"mornings\":true,\"foods\":true,\"hours\":true,\"steps\":true}')")).toBe("day_in_future");
    expect(await db.errorAs(anna, "select public.submit_check_in('2027-01-01', '{\"mornings\":true,\"foods\":true,\"hours\":true,\"steps\":true}')")).toBe("day_outside_challenge");
    expect(await db.errorAs(anna, "select public.submit_check_in('2026-12-31', '{\"mornings\":true,\"foods\":true,\"hours\":true,\"steps\":true}')")).toBe("day_outside_challenge");
    expect(await db.errorAs(anna, "select public.submit_check_in('2027-02-01', '{\"mornings\":true,\"foods\":true,\"hours\":true,\"steps\":true}')")).toBe("day_outside_challenge");
  });

  it("accepts yesterday before 12:00 Amsterdam time and rejects it from 12:00", async () => {
    await db.setClock(ams("2027-01-07", "11:59"));
    await db.submit(bram, "2027-01-06");
    await db.setClock(ams("2027-01-07", "12:00"));
    await expect(db.submit(cas, "2027-01-06")).rejects.toThrow("day_closed");
  });

  it("marks a check-in after midnight for the admin, but not for others", async () => {
    const [row] = await db.admin<{ after_midnight: boolean }>(
      "select after_midnight from public.check_ins where user_id = $1 and day = '2027-01-06'", [bram]);
    expect(row.after_midnight).toBe(true);
    expect(await db.errorAs(anna, "select after_midnight from public.check_ins")).toMatch(/permission denied/);
  });

  it("accepts the last day (31 January) until 1 February 12:00", async () => {
    await db.setClock(ams("2027-02-01", "11:30"));
    await db.submit(anna, "2027-01-31");
    await db.setClock(ams("2027-02-01", "12:00"));
    await expect(db.submit(anna, "2027-01-31")).rejects.toThrow("day_closed");
  });

  it("a second check-in on the same day updates instead of duplicating", async () => {
    await db.setClock(ams("2027-01-10", "09:00"));
    await db.submit(cas, "2027-01-10", { foods: false });
    await db.setClock(ams("2027-01-10", "21:00"));
    await db.submit(cas, "2027-01-10", { foods: true }, "Toch gehaald.");
    const rows = await db.admin<{ n: number; met: boolean; submitted_at: Date; updated_at: Date }>(
      `select (select count(*)::int from public.check_ins where user_id = $1 and day = '2027-01-10') as n,
              (select met from public.check_in_items it join public.check_ins ci on ci.id = it.check_in_id
                where ci.user_id = $1 and ci.day = '2027-01-10' and rule_key = 'foods') as met,
              ci.submitted_at, ci.updated_at
         from public.check_ins ci where ci.user_id = $1 and ci.day = '2027-01-10'`, [cas]);
    expect(rows[0].n).toBe(1);
    expect(rows[0].met).toBe(true);
    expect(rows[0].submitted_at.toISOString()).toBe("2027-01-10T08:00:00.000Z");
    expect(rows[0].updated_at.toISOString()).toBe("2027-01-10T20:00:00.000Z");
  });

  it("ignores any client attempt to write check-ins directly or set submitted_at", async () => {
    expect(await db.errorAs(anna, "insert into public.check_ins (user_id, day, submitted_at, updated_at) values (auth.uid(), '2027-01-03', '2027-01-03', '2027-01-03')")).toMatch(/permission denied/);
    expect(await db.errorAs(anna, "update public.check_ins set submitted_at = '2020-01-01' where user_id = auth.uid()")).toMatch(/permission denied/);
    expect(await db.errorAs(anna, "insert into public.check_in_items values (gen_random_uuid(), 'foods', true)")).toMatch(/permission denied/);
  });

  it("rejects a user without participation consent", async () => {
    await db.setClock(ams("2027-01-10", "20:00"));
    await expect(db.submit(nina, "2027-01-10")).rejects.toThrow("no_participation_consent");
  });

  it("rejects malformed items and a note that is too long", async () => {
    await db.setClock(ams("2027-01-11", "20:00"));
    expect(await db.errorAs(anna, "select public.submit_check_in('2027-01-11', '{\"mornings\":true}')")).toBe("invalid_items");
    expect(await db.errorAs(anna, "select public.submit_check_in('2027-01-11', '{\"mornings\":1,\"foods\":true,\"hours\":true,\"steps\":true}')")).toBe("invalid_items");
    await expect(db.submit(anna, "2027-01-11", {}, "x".repeat(141))).rejects.toThrow("note_too_long");
  });
});

describe("row level security", () => {
  it("participants see each other's check-ins; someone without consent sees none and is not seen", async () => {
    const seenByBram = await db.as<{ user_id: string }>(bram, "select user_id from public.check_ins");
    expect(new Set(seenByBram.map((r) => r.user_id))).toEqual(new Set([anna, bram, cas]));
    expect(await db.as(nina, "select id from public.check_ins")).toHaveLength(0);
    expect(await db.as(nina, "select * from public.profiles where id <> auth.uid()")).toHaveLength(0);
    const names = await db.as<{ display_name: string }>(anna, "select display_name from public.profiles order by 1");
    expect(names.map((n) => n.display_name)).toEqual(["Anna", "Bram", "Cas", "Steffen"]);
  });

  it("a user cannot delete someone else's check-in; an admin can (moderation)", async () => {
    await db.as(bram, "delete from public.check_ins where user_id = $1", [anna]);
    const [{ n }] = await db.admin<{ n: number }>("select count(*)::int n from public.check_ins where user_id = $1", [anna]);
    expect(n).toBeGreaterThan(0);
    await db.setClock(ams("2027-01-12", "20:00"));
    await db.submit(cas, "2027-01-12");
    await db.as(admin, "delete from public.check_ins where user_id = $1 and day = '2027-01-12'", [cas]);
    expect(await db.admin("select 1 from public.check_ins where user_id = $1 and day = '2027-01-12'", [cas])).toHaveLength(0);
  });

  it("is_admin cannot be set by a user, and email addresses are not readable", async () => {
    expect(await db.errorAs(anna, "update public.profiles set is_admin = true where id = auth.uid()")).toMatch(/permission denied/);
    expect(await db.errorAs(anna, "select email from auth.users")).toMatch(/permission denied/);
    const cols = await db.admin<{ column_name: string }>(
      "select column_name from information_schema.columns where table_schema = 'public' and column_name ilike '%mail%'");
    expect(cols).toHaveLength(0);
  });

  it("a user can change only their own display name", async () => {
    await db.as(anna, "update public.profiles set display_name = 'Anna V' where id = auth.uid()");
    await db.as(anna, "update public.profiles set display_name = 'gehackt' where id = $1", [bram]);
    const rows = await db.admin<{ display_name: string }>("select display_name from public.profiles where id in ($1, $2) order by display_name", [anna, bram]);
    expect(rows.map((r) => r.display_name)).toEqual(["Anna V", "Bram"]);
  });

  it("only an admin can award a label; a user sees only their own", async () => {
    expect(await db.errorAs(anna, "insert into public.labels (user_id) values (auth.uid())")).toMatch(/row-level security/);
    await db.as(admin, "insert into public.labels (user_id, awarded_by) values ($1, auth.uid())", [bram]);
    expect(await db.as(anna, "select * from public.labels")).toHaveLength(0);
    expect(await db.as(bram, "select * from public.labels")).toHaveLength(1);
    expect((await db.progress(bram)).labelAwarded).toBe(true);
  });

  it("settings and consents cannot be changed directly", async () => {
    expect(await db.errorAs(admin, "update public.challenge_config set end_date = '2027-03-01'")).toMatch(/permission denied/);
    expect(await db.errorAs(anna, "insert into public.consents (user_id, kind, policy_version) values (auth.uid(), 'photos', 'x')")).toMatch(/permission denied/);
    expect(await db.errorAs(anna, "select * from private.test_clock")).toMatch(/permission denied/);
  });

  it("consent history is kept when consent is withdrawn and given again", async () => {
    await db.as(cas, "select public.give_consent('photos')");
    await db.as(cas, "select public.withdraw_consent('photos')");
    await db.as(cas, "select public.give_consent('photos')");
    const rows = await db.as<{ withdrawn_at: Date | null; policy_version: string }>(cas,
      "select withdrawn_at, policy_version from public.consents where kind = 'photos' order by id");
    expect(rows).toHaveLength(2);
    expect(rows[0].withdrawn_at).not.toBeNull();
    expect(rows[1].withdrawn_at).toBeNull();
    expect(rows[1].policy_version).toBe("placeholder-2026-12");
  });

  it("anonymous visitors see only the counter", async () => {
    const [{ participant_counter }] = await db.as<{ participant_counter: { total: number } }>(null, "select public.participant_counter()");
    expect(participant_counter.total).toBe(4);
    expect(await db.errorAs(null, "select id from public.check_ins")).toMatch(/permission denied/);
    expect(await db.errorAs(null, "select public.my_progress()")).toMatch(/permission denied/);
  });
});

describe("photos and storage", () => {
  // A photo can only be added while its day is open.
  beforeAll(() => db.setClock(ams("2027-01-05", "20:00")));
  const path = (uid: string, f = "a") => `${uid}/2027-01-05/${f}.jpg`;

  it("upload only into your own folder, and only with photo consent", async () => {
    await db.as(anna, "insert into storage.objects (bucket_id, name, owner) values ('checkin-photos', $1, auth.uid())", [path(anna)]);
    await db.as(anna, "insert into storage.objects (bucket_id, name, owner) values ('checkin-photos', $1, auth.uid())", [path(anna, "a.thumb")]);
    expect(await db.errorAs(anna, "insert into storage.objects (bucket_id, name) values ('checkin-photos', $1)", [path(bram)])).toMatch(/row-level security/);
    // Bram has no photo consent.
    expect(await db.errorAs(bram, "insert into storage.objects (bucket_id, name) values ('checkin-photos', $1)", [path(bram)])).toMatch(/row-level security/);
  });

  it("others can read a file only once it is linked to a visible photo; nobody can list or delete others' files", async () => {
    expect(await db.as(bram, "select name from storage.objects")).toHaveLength(0);
    await db.as(anna, `insert into public.photos (user_id, check_in_id, storage_path, thumb_path, content_type, bytes, width, height)
      select auth.uid(), id, $1, $2, 'image/jpeg', 400000, 1600, 1200 from public.check_ins where user_id = auth.uid() and day = '2027-01-05'`,
      [path(anna), path(anna, "a.thumb")]);
    expect(await db.as(bram, "select name from storage.objects")).toHaveLength(2);
    expect(await db.as(nina, "select name from storage.objects")).toHaveLength(0);
    await db.as(bram, "delete from storage.objects where name = $1", [path(anna)]);
    expect(await db.admin("select 1 from storage.objects where name = $1", [path(anna)])).toHaveLength(1);
  });

  it("withdrawing photo consent hides the photos from others", async () => {
    await db.as(anna, "select public.withdraw_consent('photos')");
    expect(await db.as(bram, "select * from public.photos")).toHaveLength(0);
    expect(await db.as(bram, "select name from storage.objects")).toHaveLength(0);
    expect(await db.as(anna, "select * from public.photos")).toHaveLength(1);
    await db.as(anna, "select public.give_consent('photos')");
  });

  it("a photo row over the size limit or pointing at someone else's folder is refused", async () => {
    const insert = `insert into public.photos (user_id, check_in_id, storage_path, thumb_path, content_type, bytes, width, height)
      select auth.uid(), id, $1, $2, 'image/jpeg', $3, 1600, 1200 from public.check_ins where user_id = auth.uid() and day = '2027-01-05'`;
    expect(await db.errorAs(anna, insert, [path(anna, "big"), path(anna, "big.thumb"), 6_000_000])).toMatch(/row-level security/);
    expect(await db.errorAs(anna, insert, [path(bram, "x"), path(bram, "x.thumb"), 1000])).toMatch(/row-level security/);
  });

  it("the bucket is private with size and type limits from the settings", async () => {
    const [b] = await db.admin<{ public: boolean; file_size_limit: number; allowed_mime_types: string[] }>(
      "select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'checkin-photos'");
    expect(b).toEqual({ public: false, file_size_limit: 5242880, allowed_mime_types: ["image/jpeg", "image/webp"] });
  });
});
