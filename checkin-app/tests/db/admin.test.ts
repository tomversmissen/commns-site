import { beforeAll, describe, expect, it } from "vitest";
import { TestDb, ams, type Uid } from "./harness";
import { addDays } from "../../src/lib/dates";

let db: TestDb;
let admin: Uid, perfect: Uid, friend: Uid, partial: Uid;
let freeTextClaim: string;

type Row = { id: string; displayName: string; email: string; progress: { status: string }; afterMidnightDays: string[]; label: unknown };

const participants = async () => {
  const [r] = await db.as<{ admin_participants: Row[] }>(admin, "select public.admin_participants()");
  return r.admin_participants;
};

beforeAll(async () => {
  db = await TestDb.create();
  await db.setClock(ams("2026-12-28", "10:00"));
  admin = await db.participant("Steffen");
  await db.makeAdmin(admin);
  perfect = await db.participant("Perfect");
  friend = await db.participant("Friend");
  partial = await db.participant("Partial");

  // The whole challenge (2 to 31 January): perfect and friend check in every evening, partial misses foods on the 14th.
  // Perfect meets common people every week (week 4 with a free text name the admin decides on).
  for (let d = "2027-01-02"; d <= "2027-01-31"; d = addDays(d, 1)) {
    await db.setClock(ams(d, "21:00"));
    await db.submit(perfect, d);
    await db.submit(friend, d);
    await db.submit(partial, d, { foods: d !== "2027-01-14" });
    const week = Math.floor((Date.parse(d) - Date.parse("2027-01-02")) / 604_800_000) + 1;
    if (week <= 4 && d === addDays("2027-01-02", (week - 1) * 7 + 2)) {
      const other = week === 1 ? friend : week === 2 ? partial : week === 3 ? admin : null;
      const [{ create_claim }] = await db.as<{ create_claim: string }>(perfect, "select public.create_claim($1, $2, $3)", [week, other, other ? null : "Lotte"]);
      if (other) await db.as(other, "select public.respond_to_claim($1, 'confirm')", [create_claim]);
      else freeTextClaim = create_claim;
    }
  }
  // Partial fills in the 20th after midnight, within the grace period.
  await db.setClock(ams("2027-01-21", "08:00"));
  await db.submit(partial, "2027-01-20");
}, 60_000);

describe("only admins", () => {
  it("refuses every admin function for a normal participant", async () => {
    for (const sql of [
      "select public.admin_participants()",
      "select public.admin_claims()",
      `select public.admin_decide_claim('${"00000000-0000-0000-0000-000000000000"}', true)`,
      `select public.admin_set_label('${perfect}', true)`,
      `select public.admin_award_eligible(array['${perfect}']::uuid[])`,
    ]) {
      expect(await db.errorAs(perfect, sql)).toBe("not_allowed");
    }
  });

  it("anonymous visitors cannot even call them", async () => {
    expect(await db.errorAs(null, "select public.admin_participants()")).toMatch(/permission denied/);
  });

  it("the storage overview and orphan list are not reachable from the app", async () => {
    expect(await db.errorAs(admin, "select * from private.storage_usage")).toMatch(/permission denied/);
    expect(await db.errorAs(admin, "select * from private.orphaned_files()")).toMatch(/permission denied/);
  });
});

describe("participants table", () => {
  it("shows email, status and after midnight days", async () => {
    await db.setClock(ams("2027-01-25", "10:00"));
    const rows = await participants();
    expect(rows.map((r) => r.displayName)).toEqual(["Friend", "Partial", "Perfect", "Steffen"]);
    const p = rows.find((r) => r.id === partial)!;
    expect(p.email).toBe("partial@example.test");
    expect(p.progress.status).toBe("label_lost");
    expect(p.afterMidnightDays).toEqual(["2027-01-20"]);
    expect(rows.find((r) => r.id === perfect)!.progress.status).toBe("on_track");
  });
});

describe("free text claims", () => {
  it("are listed for the admin, with declined ones", async () => {
    const [{ admin_claims }] = await db.as<{ admin_claims: { id: string; isFreeText: boolean; status: string; otherName: string }[] }>(admin, "select public.admin_claims()");
    expect(admin_claims).toContainEqual(expect.objectContaining({ id: freeTextClaim, isFreeText: true, status: "pending", otherName: "Lotte" }));
  });

  it("only free text claims can be decided, and only once", async () => {
    const [{ id: participantClaim }] = await db.admin<{ id: string }>("select id from public.meeting_claims where other_user_id = $1", [friend]);
    expect(await db.errorAs(admin, "select public.admin_decide_claim($1, true)", [participantClaim])).toBe("not_free_text");
    await db.as(admin, "select public.admin_decide_claim($1, true, 'Kent de community via Mila')", [freeTextClaim]);
    expect(await db.errorAs(admin, "select public.admin_decide_claim($1, false)", [freeTextClaim])).toBe("claim_not_open");
    const [c] = await db.admin<{ status: string; admin_note: string; decided_by: string }>("select status, admin_note, decided_by from public.meeting_claims where id = $1", [freeTextClaim]);
    expect(c).toEqual({ status: "admin_approved", admin_note: "Kent de community via Mila", decided_by: admin });
  });
});

describe("the label", () => {
  it("can only be awarded once someone is finished_eligible, unless forced with a note", async () => {
    await db.setClock(ams("2027-02-01", "11:00"));
    expect((await db.progress(perfect)).status).toBe("provisionally_eligible");
    expect(await db.errorAs(admin, "select public.admin_set_label($1, true)", [perfect])).toBe("not_eligible");
    expect(await db.errorAs(admin, "select public.admin_set_label($1, true, null, true)", [partial])).toBe("note_required");
  });

  it("bulk award gives it only to the eligible people in the list", async () => {
    await db.setClock(ams("2027-02-01", "13:00"));
    expect((await db.progress(perfect)).status).toBe("finished_eligible");
    const [{ admin_award_eligible }] = await db.as<{ admin_award_eligible: number }>(admin, "select public.admin_award_eligible($1::uuid[])", [[perfect, partial, friend]]);
    expect(admin_award_eligible).toBe(1);
    expect((await db.progress(perfect)).labelAwarded).toBe(true);
    expect((await db.progress(partial)).labelAwarded).toBe(false);
    // Again: nothing new, no duplicate.
    const [again] = await db.as<{ admin_award_eligible: number }>(admin, "select public.admin_award_eligible($1::uuid[])", [[perfect]]);
    expect(again.admin_award_eligible).toBe(0);
    expect(await db.admin("select 1 from public.labels where user_id = $1", [perfect])).toHaveLength(1);
  });

  it("can be revoked and given as an exception, with history kept", async () => {
    await db.as(admin, "select public.admin_set_label($1, false, 'Per ongeluk')", [perfect]);
    expect((await db.progress(perfect)).labelAwarded).toBe(false);
    await db.as(admin, "select public.admin_set_label($1, true, 'Telefoon kapot op 14 januari, foto als bewijs', true)", [partial]);
    expect((await db.progress(partial)).labelAwarded).toBe(true);
    expect(await db.admin("select 1 from public.labels where user_id = $1", [perfect])).toHaveLength(1); // revoked row kept
    const rows = await participants();
    expect(rows.find((r) => r.id === partial)!.label).toMatchObject({ note: "Telefoon kapot op 14 januari, foto als bewijs" });
    expect(rows.find((r) => r.id === perfect)!.label).toBeNull();
  });

  it("a participant cannot award a label to themselves", async () => {
    expect(await db.errorAs(friend, "insert into public.labels (user_id) values (auth.uid())")).toMatch(/row-level security/);
  });
});

describe("owner tools in the SQL editor", () => {
  it("list storage use and orphaned files", async () => {
    await db.admin(
      `insert into storage.objects (bucket_id, name, metadata) values
       ('checkin-photos', $1, '{"size": 2097152}'), ('checkin-photos', $2, '{"size": 1048576}')`,
      [`${perfect}/2027-01-05/a.jpg`, `${perfect}/2027-01-05/lost.jpg`],
    );
    const usage = await db.admin<{ display_name: string; files: number; megabytes: string }>("select * from private.storage_usage");
    expect(usage[0]).toMatchObject({ display_name: "Perfect", files: 2, megabytes: "3.0" });
    const orphans = await db.admin<{ name: string }>("select name from private.orphaned_files()");
    expect(orphans.map((o) => o.name)).toEqual([`${perfect}/2027-01-05/a.jpg`, `${perfect}/2027-01-05/lost.jpg`]);
  });
});
