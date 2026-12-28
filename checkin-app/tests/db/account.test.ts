import { beforeAll, describe, expect, it } from "vitest";
import { TestDb, ams, type Uid } from "./harness";

let db: TestDb;
let anna: Uid, bram: Uid;

beforeAll(async () => {
  db = await TestDb.create();
  await db.setClock(ams("2026-12-20", "10:00"));
  anna = await db.participant("Anna");
  bram = await db.participant("Bram");

  await db.setClock(ams("2027-01-03", "20:00"));
  await db.submit(anna, "2027-01-03");
  await db.as(anna, "select public.submit_feedback('hard', 'Vroeg opstaan')");
});

describe("mijn gegevens", () => {
  it("shows the user's own email, consents and counts, and nobody else's", async () => {
    const [{ my_data }] = await db.as<{ my_data: Record<string, unknown> }>(anna, "select public.my_data()");
    expect(my_data).toMatchObject({ email: "anna@example.test", checkIns: 1, feedback: 1 });
    expect(my_data).not.toHaveProperty("claims");
    expect((my_data.consents as unknown[]).length).toBe(1);
    const [{ my_data: brams }] = await db.as<{ my_data: Record<string, unknown> }>(bram, "select public.my_data()");
    expect(brams.email).toBe("bram@example.test");
    expect(await db.errorAs(null, "select public.my_data()")).toMatch(/permission denied/);
  });
});

describe("delete_my_account", () => {
  it("removes all of Anna's rows; other participants are not touched", async () => {
    await db.as(anna, "select public.delete_my_account()");

    for (const [table, col] of [["profiles", "id"], ["consents", "user_id"], ["check_ins", "user_id"], ["feedback", "user_id"], ["labels", "user_id"]] as const) {
      expect(await db.admin(`select 1 from public.${table} where ${col} = $1`, [anna]), table).toHaveLength(0);
    }
    expect(await db.admin("select 1 from auth.users where id = $1", [anna])).toHaveLength(0);
    expect(await db.admin("select 1 from public.check_in_items it left join public.check_ins ci on ci.id = it.check_in_id where ci.id is null")).toHaveLength(0);

    expect(await db.admin("select 1 from public.profiles where id = $1", [bram])).toHaveLength(1);
  });

  it("an anonymous visitor cannot delete anything", async () => {
    expect(await db.errorAs(null, "select public.delete_my_account()")).toMatch(/permission denied/);
  });
});
