import { describe, expect, it } from "vitest";
import { computeProgress } from "./progress";
import { isDayOpen, localNow } from "./dates";
import { mockConfig as config } from "../backend/mock";
import type { CheckIn, DailyItems, MyClaim } from "../backend/types";

const ALL: DailyItems = { mornings: true, foods: true, hours: true, steps: true };
const ci = (day: string, items: DailyItems = ALL): CheckIn => ({ day, items, note: null, submittedAt: `${day}T20:00:00Z` });
const days = (from: number, to: number, items: DailyItems = ALL) =>
  Array.from({ length: to - from + 1 }, (_, i) => ci(`2027-01-${String(from + i).padStart(2, "0")}`, items));
const confirmedWeeks = (n: number): MyClaim[] =>
  Array.from({ length: n }, (_, i) => ({ weekNo: i + 1, status: "confirmed" as const, requestedAt: "2027-01-02T10:00:00Z", asOtherParty: false }));

const run = (now: string, checkIns: CheckIn[], claims: MyClaim[] = [], joinedOn = "2027-01-02") =>
  computeProgress({ config, now: new Date(now), checkIns, claims, joinedOn, labelAwarded: false });

describe("time in Amsterdam", () => {
  it("uses the Amsterdam date, not UTC", () => {
    // 23:30 UTC on 11 Jan is 00:30 on 12 Jan in Amsterdam (UTC+1 in winter).
    expect(localNow(new Date("2027-01-11T23:30:00Z"), config.timezone)).toEqual({ date: "2027-01-12", minutes: 30 });
  });
  it("yesterday is open until 12:00 and closed from 12:00", () => {
    expect(isDayOpen("2027-01-11", localNow(new Date("2027-01-12T10:59:00Z"), config.timezone), 720)).toBe(true);
    expect(isDayOpen("2027-01-11", localNow(new Date("2027-01-12T11:00:00Z"), config.timezone), 720)).toBe(false);
  });
});

describe("progress", () => {
  it("before the start", () => {
    const p = run("2026-12-02T10:00:00Z", []);
    expect(p.status).toBe("not_started");
    expect(p.daysUntilStart).toBe(31);
    expect(p.dayNo).toBe(0);
  });

  it("day 1 (2 January): 30 days left, today open", () => {
    const p = run("2027-01-02T07:00:00Z", []);
    expect(p.status).toBe("on_track");
    expect(p.daysLeft).toBe(30);
    expect(p.days[0]).toMatchObject({ state: "open", isToday: true });
  });

  it("last day: 1 day left", () => {
    expect(run("2027-01-31T10:00:00Z", days(2, 30), confirmedWeeks(4)).daysLeft).toBe(1);
  });

  it("yesterday still open in the morning, missed after noon", () => {
    const morning = run("2027-01-12T08:30:00Z", days(2, 10), confirmedWeeks(1));
    expect(morning.yesterdayOpen).toBe("2027-01-11");
    expect(morning.status).toBe("on_track");
    const afternoon = run("2027-01-12T11:30:00Z", days(2, 10), confirmedWeeks(1));
    expect(afternoon.yesterdayOpen).toBeNull();
    expect(afternoon.days[9]).toMatchObject({ state: "missed", missedReason: "empty" });
    expect(afternoon.status).toBe("label_lost");
  });

  it("a day with a rule not met counts as missed once closed", () => {
    const list = [...days(2, 4), ci("2027-01-05", { ...ALL, foods: false }), ...days(6, 9)];
    const p = run("2027-01-10T08:00:00Z", list, confirmedWeeks(1));
    expect(p.days[3]).toMatchObject({ state: "missed", missedReason: "partial" });
    expect(p.status).toBe("label_lost");
    expect(p.completeDays).toBe(7);
  });

  it("a missed common people week loses the label once final", () => {
    const p = run("2027-01-09T09:00:00Z", days(2, 8));
    expect(p.weeks[0]).toMatchObject({ state: "unmet", final: true });
    expect(p.status).toBe("label_lost");
  });

  it("a pending claim keeps the week provisional after the week ends, and expires after 48 hours", () => {
    const claim: MyClaim = { weekNo: 1, status: "pending", requestedAt: "2027-01-08T20:00:00Z", asOtherParty: false };
    const during = run("2027-01-09T09:00:00Z", days(2, 8), [claim]);
    expect(during.weeks[0]).toMatchObject({ state: "pending", final: false });
    expect(during.status).toBe("on_track");
    const after = run("2027-01-10T21:00:00Z", days(2, 9), [claim]);
    expect(after.weeks[0]).toMatchObject({ state: "unmet", final: true });
  });

  it("claim_counts_for_both decides whether B's confirmation counts for B", () => {
    const asB: MyClaim[] = [{ weekNo: 1, status: "confirmed", requestedAt: "2027-01-04T10:00:00Z", asOtherParty: true }];
    expect(run("2027-01-09T09:00:00Z", days(2, 8), asB).weeks[0].state).toBe("met");
    const off = computeProgress({ config: { ...config, claimCountsForBoth: false }, now: new Date("2027-01-09T09:00:00Z"), checkIns: days(2, 8), claims: asB, joinedOn: "2027-01-02", labelAwarded: false });
    expect(off.weeks[0].state).toBe("unmet");
  });

  it("no weekly requirement on 30 and 31 January", () => {
    const p = run("2027-02-02T10:00:00Z", days(2, 31), confirmedWeeks(4));
    expect(p.weeks).toHaveLength(4);
    expect(p.status).toBe("finished_eligible");
  });

  it("after the end: provisional until 1 February 12:00", () => {
    expect(run("2027-02-01T09:00:00Z", days(2, 31), confirmedWeeks(4)).status).toBe("provisionally_eligible");
    expect(run("2027-02-01T11:00:00Z", days(2, 31), confirmedWeeks(4)).status).toBe("finished_eligible");
  });

  it("on 1 February morning the last day (31 January) can still be filled in", () => {
    const p = run("2027-02-01T09:00:00Z", days(2, 30), confirmedWeeks(4));
    expect(p.yesterdayOpen).toBe("2027-01-31");
    expect(p.status).toBe("on_track");
  });

  it("a late joiner has the earlier days counted as missed", () => {
    const p = run("2027-01-10T15:00:00Z", days(10, 10), [], "2027-01-10");
    expect(p.days.slice(0, 8).every((d) => d.state === "missed")).toBe(true);
    expect(p.status).toBe("label_lost");
  });
});
