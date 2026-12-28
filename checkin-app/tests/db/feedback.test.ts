import { beforeAll, describe, expect, it } from "vitest";
import { TestDb, ams, type Uid } from "./harness";

let db: TestDb;
let anna: Uid, bram: Uid, admin: Uid, nina: Uid;

const send = (uid: Uid | null, kind: string | null, body: string | null) => db.errorAs(uid, "select public.submit_feedback($1, $2)", [kind, body]);

beforeAll(async () => {
  db = await TestDb.create();
  await db.setClock(ams("2027-01-05", "20:00"));
  anna = await db.participant("Anna");
  bram = await db.participant("Bram");
  admin = await db.participant("Steffen");
  await db.makeAdmin(admin);
  // Nina has a profile but no participation consent.
  nina = await db.createUser("nina@example.test");
  await db.as(nina, "select public.create_profile('Nina')");
});

describe("feedback", () => {
  it("is stored with the server time and without surrounding spaces", async () => {
    expect(await send(anna, "hard", "  Vroeg opstaan  ")).toBeNull();
    const rows = await db.as<{ kind: string; body: string; created_at: Date }>(anna, "select kind, body, created_at from public.feedback");
    expect(rows).toEqual([{ kind: "hard", body: "Vroeg opstaan", created_at: new Date("2027-01-05T19:00:00Z") }]);
  });

  it("is visible to the writer and admins only", async () => {
    expect(await db.as(bram, "select id from public.feedback")).toHaveLength(0);
    expect(await db.errorAs(null, "select id from public.feedback")).toMatch(/permission denied/);
    expect(await db.errorAs(bram, "select public.admin_feedback()")).toBe("not_allowed");
    expect(await db.errorAs(null, "select public.admin_feedback()")).toMatch(/permission denied/);
    const [{ admin_feedback }] = await db.as<{ admin_feedback: unknown[] }>(admin, "select public.admin_feedback()");
    expect(admin_feedback).toMatchObject([{ displayName: "Anna", kind: "hard", body: "Vroeg opstaan" }]);
  });

  it("rejects empty or too long text, an unknown kind, and people who do not take part", async () => {
    expect(await send(anna, "hard", "   ")).toBe("feedback_empty");
    expect(await send(anna, "hard", null)).toBe("feedback_empty");
    expect(await send(anna, "hard", "x".repeat(501))).toBe("note_too_long");
    expect(await send(anna, "boos", "x")).toBe("invalid_kind");
    expect(await send(anna, null, "x")).toBe("invalid_kind");
    expect(await send(nina, "hard", "x")).toBe("no_participation_consent");
    expect(await send(null, "hard", "x")).toMatch(/permission denied/);
  });

  it("cannot be written or changed around the function", async () => {
    expect(await db.errorAs(anna, "insert into public.feedback (user_id, kind, body, created_at) values (auth.uid(), 'hard', 'x', now())")).toMatch(/permission denied/);
    expect(await db.errorAs(anna, "update public.feedback set body = 'x'")).toMatch(/permission denied/);
  });

  it("can be deleted by the writer, not by others", async () => {
    await db.as(bram, "delete from public.feedback");
    await db.as(admin, "delete from public.feedback");
    expect(await db.admin("select 1 from public.feedback")).toHaveLength(1);
    await db.as(anna, "delete from public.feedback");
    expect(await db.admin("select 1 from public.feedback")).toHaveLength(0);
  });

  it("is limited to 10 a day", async () => {
    for (let i = 0; i < 10; i++) expect(await send(bram, "more", `Idee ${i}`)).toBeNull();
    expect(await send(bram, "more", "Nog een")).toBe("feedback_limit");
    await db.setClock(ams("2027-01-06", "08:00"));
    expect(await send(bram, "more", "Nog een")).toBeNull();
  });
});
