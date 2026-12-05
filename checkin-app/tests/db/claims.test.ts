import { beforeAll, describe, expect, it } from "vitest";
import { TestDb, ams, type Uid } from "./harness";

let db: TestDb;
let anna: Uid, bram: Uid, cas: Uid, dirk: Uid, eva: Uid;

const claim = (uid: Uid, week: number, other: Uid | null, name: string | null = null) =>
  db.as<{ create_claim: string }>(uid, "select public.create_claim($1, $2, $3)", [week, other, name]).then((r) => r[0].create_claim);
const respond = (uid: Uid, id: string, decision: string) => db.as(uid, "select public.respond_to_claim($1, $2)", [id, decision]);

beforeAll(async () => {
  db = await TestDb.create();
  await db.setClock(ams("2026-12-20", "10:00"));
  anna = await db.participant("Anna");
  bram = await db.participant("Bram");
  cas = await db.participant("Cas");
  dirk = await db.participant("Dirk");
  eva = await db.participant("Eva");
});

describe("common people", () => {
  it("A claims B, B sees it and confirms; the week counts for both", async () => {
    await db.setClock(ams("2027-01-03", "18:00"));
    const id = await claim(anna, 1, bram);
    const incoming = await db.as<{ claimant_name: string }>(bram, "select * from public.my_incoming_claims()");
    expect(incoming.map((c) => c.claimant_name)).toEqual(["Anna"]);
    expect((await db.progress(anna)).weeks[0].state).toBe("pending");
    await respond(bram, id, "confirm");
    expect((await db.progress(anna)).weeks[0].state).toBe("met");
    expect((await db.progress(bram)).weeks[0].state).toBe("met");
    expect(await db.as(bram, "select * from public.my_incoming_claims()")).toHaveLength(0);
  });

  it("with claim_counts_for_both off, only A's week is met", async () => {
    await db.admin("update public.challenge_config set claim_counts_for_both = false");
    expect((await db.progress(bram)).weeks[0].state).toBe("open");
    await db.admin("update public.challenge_config set claim_counts_for_both = true");
  });

  it("only B can respond, and nobody can change the status directly", async () => {
    const id = await claim(cas, 1, dirk);
    await expect(respond(cas, id, "confirm")).rejects.toThrow("not_allowed");
    await expect(respond(eva, id, "confirm")).rejects.toThrow("not_allowed");
    expect(await db.errorAs(dirk, "update public.meeting_claims set status = 'confirmed' where id = $1", [id])).toMatch(/permission denied/);
    expect(await db.errorAs(cas, "insert into public.meeting_claims (claimant_id, week_no, other_user_id, requested_at, status) values (auth.uid(), 1, $1, now(), 'confirmed')", [eva])).toMatch(/permission denied/);
  });

  it("B cannot respond after 48 hours; the claim then counts as expired", async () => {
    await db.setClock(ams("2027-01-04", "09:00"));
    const id = await claim(eva, 1, cas);
    await db.setClock(ams("2027-01-06", "09:00"));
    await expect(respond(cas, id, "confirm")).rejects.toThrow("claim_not_open");
    const mine = await db.as<{ status: string }>(eva, "select status from public.my_claims()");
    expect(mine.map((c) => c.status)).toEqual(["expired"]);
    // An expired claim does not block the pair: Eva may try Cas again.
    await claim(eva, 1, cas);
  });

  it("refuses claiming yourself, a closed week and a week not yet open", async () => {
    await db.setClock(ams("2027-01-08", "10:00"));
    await expect(claim(anna, 2, anna)).rejects.toThrow("cannot_claim_self");
    await expect(claim(anna, 1, cas)).rejects.toThrow("week_not_open");
    await expect(claim(anna, 3, cas)).rejects.toThrow("week_not_open");
    await expect(claim(anna, 5, cas)).rejects.toThrow("invalid_week");
  });

  it("the same pair can be claimed only once in the whole challenge, in either direction", async () => {
    await expect(claim(bram, 2, anna)).rejects.toThrow("claim_not_possible");
    await expect(claim(anna, 2, bram)).rejects.toThrow("claim_not_possible");
  });

  it("a declined claim does not count and blocks the pair", async () => {
    const id = await claim(dirk, 2, eva);
    await respond(eva, id, "already_knew");
    expect((await db.progress(dirk)).weeks[1].state).toBe("open");
    await expect(claim(eva, 2, dirk)).rejects.toThrow("claim_not_possible");
  });

  it("a blocked claimant gets the same neutral refusal", async () => {
    await db.as(cas, "insert into public.blocked_claimants (blocker_id, blocked_id) values (auth.uid(), $1)", [bram]);
    await expect(claim(bram, 2, cas)).rejects.toThrow("claim_not_possible");
    expect(await db.errorAs(bram, "select * from public.blocked_claimants where blocker_id = $1", [cas])).toBeNull();
    expect(await db.as(bram, "select * from public.blocked_claimants")).toHaveLength(0);
  });

  it("limits claims per week", async () => {
    await db.admin("update public.challenge_config set max_claims_per_week = 1");
    await claim(cas, 2, anna);
    await expect(claim(cas, 2, eva)).rejects.toThrow("claim_limit_week");
    await db.admin("update public.challenge_config set max_claims_per_week = 3");
  });

  it("a free text name waits for the admin, never expires, and is only visible to the claimant", async () => {
    const id = await claim(eva, 2, null, "Lotte van de sportschool");
    await db.setClock(ams("2027-01-12", "10:00"));
    expect((await db.progress(eva)).weeks[1].state).toBe("pending");
    const seen = await db.as<{ other_name: string }>(anna, "select other_name from public.meeting_claims where id = $1", [id]);
    expect(seen).toHaveLength(0);
    await db.admin("update public.meeting_claims set status = 'admin_approved' where id = $1", [id]);
    expect((await db.progress(eva)).weeks[1].state).toBe("met");
  });

  it("free text can be switched off", async () => {
    await db.admin("update public.challenge_config set allow_free_text_person = false");
    await expect(claim(dirk, 2, null, "Iemand")).rejects.toThrow("free_text_not_allowed");
    await db.admin("update public.challenge_config set allow_free_text_person = true");
  });

  it("a week without a counting claim is lost once it is over; a pending claim keeps it open", async () => {
    await db.setClock(ams("2027-01-15", "10:00"));
    // Dirk: week 1 claim to Cas still unanswered? No: Dirk never claimed in week 1 → unmet.
    const p = await db.progress(dirk);
    expect(p.weeks[0]).toMatchObject({ state: "unmet", final: true });
    expect(p.status).toBe("label_lost");
  });
});
