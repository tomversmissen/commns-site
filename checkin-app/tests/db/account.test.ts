import { beforeAll, describe, expect, it } from "vitest";
import { TestDb, ams, type Uid } from "./harness";

let db: TestDb;
let anna: Uid, bram: Uid, cas: Uid, dirk: Uid;

const claim = (uid: Uid, week: number, other: Uid | null, name: string | null = null) =>
  db.as<{ create_claim: string }>(uid, "select public.create_claim($1, $2, $3)", [week, other, name]).then((r) => r[0].create_claim);

beforeAll(async () => {
  db = await TestDb.create();
  await db.setClock(ams("2026-12-20", "10:00"));
  anna = await db.participant("Anna");
  bram = await db.participant("Bram");
  cas = await db.participant("Cas");
  dirk = await db.participant("Dirk");

  await db.setClock(ams("2027-01-03", "20:00"));
  await db.submit(anna, "2027-01-03");
  await db.as(anna, "select public.submit_feedback('hard', 'Vroeg opstaan')");

  // Bram claimed Anna and she confirmed: Bram's week 1 depends on Anna.
  const confirmed = await claim(bram, 1, anna);
  await db.as(anna, "select public.respond_to_claim($1, 'confirm')", [confirmed]);
  // Anna claimed Cas and Cas confirmed: Cas's week 1 (counts for both) depends on Anna.
  const confirmed2 = await claim(anna, 1, cas);
  await db.as(cas, "select public.respond_to_claim($1, 'confirm')", [confirmed2]);
  // Dirk's claim to Anna is still pending, and Anna has a free text claim.
  await claim(dirk, 1, anna);
  await claim(anna, 1, null, "Lotte");
});

describe("mijn gegevens", () => {
  it("shows the user's own email, consents and counts, and nobody else's", async () => {
    const [{ my_data }] = await db.as<{ my_data: Record<string, unknown> }>(anna, "select public.my_data()");
    expect(my_data).toMatchObject({ email: "anna@example.test", checkIns: 1, claims: 2, feedback: 1 });
    expect((my_data.consents as unknown[]).length).toBe(1);
    const [{ my_data: brams }] = await db.as<{ my_data: Record<string, unknown> }>(bram, "select public.my_data()");
    expect(brams.email).toBe("bram@example.test");
    expect(await db.errorAs(null, "select public.my_data()")).toMatch(/permission denied/);
  });
});

describe("delete_my_account", () => {
  it("removes all of Anna's rows; other participants keep their confirmed weeks", async () => {
    await db.as(anna, "select public.delete_my_account()");

    for (const [table, col] of [["profiles", "id"], ["consents", "user_id"], ["check_ins", "user_id"], ["feedback", "user_id"], ["labels", "user_id"]] as const) {
      expect(await db.admin(`select 1 from public.${table} where ${col} = $1`, [anna]), table).toHaveLength(0);
    }
    expect(await db.admin("select 1 from auth.users where id = $1", [anna])).toHaveLength(0);
    expect(await db.admin("select 1 from public.check_in_items it left join public.check_ins ci on ci.id = it.check_in_id where ci.id is null")).toHaveLength(0);

    // The free text name and the pending claim are gone; confirmed meetings remain without Anna's id or note.
    expect(await db.admin("select 1 from public.meeting_claims where other_name = 'Lotte'")).toHaveLength(0);
    expect(await db.admin("select 1 from public.meeting_claims where claimant_id = $1", [dirk])).toHaveLength(0);
    const rest = await db.admin<{ claimant_id: string | null; other_user_id: string | null; note: string | null }>(
      "select claimant_id, other_user_id, note from public.meeting_claims order by claimant_id nulls first");
    expect(rest).toEqual([
      { claimant_id: null, other_user_id: cas, note: null },
      { claimant_id: bram, other_user_id: null, note: null },
    ]);

    await db.setClock(ams("2027-01-09", "10:00"));
    expect((await db.progress(bram)).weeks[0].state).toBe("met");
    expect((await db.progress(cas)).weeks[0].state).toBe("met");
    const [{ other_name }] = await db.as<{ other_name: string }>(bram, "select other_name from public.my_claims()");
    expect(other_name).toBe("verwijderd account");
  });

  it("an anonymous visitor cannot delete anything", async () => {
    expect(await db.errorAs(null, "select public.delete_my_account()")).toMatch(/permission denied/);
  });
});
