import { describe, expect, it } from "vitest";
import { computeProgress } from "./progress";
import { isDayOpen, localNow } from "./dates";
import { mockConfig as config } from "../backend/mock";
import type { CheckIn, CheckInItems, MyClaim } from "../backend/types";

const ALL: CheckInItems = { mornings: true, foods: true, hours: true, steps: true, workout: true };
const ci = (day: string, items: CheckInItems = ALL): CheckIn => ({ day, items, submittedAt: `${day}T20:00:00Z` });
const days = (from: number, to: number, items: CheckInItems = ALL) =>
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
  it("yesterday is open the whole next day, until 23:59", () => {
    expect(config.graceMinutes).toBe(1440);
    expect(isDayOpen("2027-01-11", localNow(new Date("2027-01-12T22:59:00Z"), config.timezone), 1440)).toBe(true);
    expect(isDayOpen("2027-01-11", localNow(new Date("2027-01-12T23:00:00Z"), config.timezone), 1440)).toBe(false);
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

  it("yesterday still open in the evening, missed from midnight", () => {
    const evening = run("2027-01-12T22:30:00Z", days(2, 10), confirmedWeeks(1));
    expect(evening.yesterdayOpen).toBe("2027-01-11");
    expect(evening.status).toBe("on_track");
    const night = run("2027-01-12T23:30:00Z", days(2, 10), confirmedWeeks(1)); // 00:30 on 13 January
    expect(night.yesterdayOpen).toBe("2027-01-12");
    expect(night.days[9]).toMatchObject({ day: "2027-01-11", state: "missed", missedReason: "empty" });
    expect(night.status).toBe("label_lost");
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

  it("after the end: provisional until 1 February 23:59", () => {
    expect(run("2027-02-01T22:59:00Z", days(2, 31), confirmedWeeks(4)).status).toBe("provisionally_eligible");
    expect(run("2027-02-01T23:00:00Z", days(2, 31), confirmedWeeks(4)).status).toBe("finished_eligible");
  });

  it("on 1 February evening the last day (31 January) can still be filled in", () => {
    const p = run("2027-02-01T21:00:00Z", days(2, 30), confirmedWeeks(4));
    expect(p.yesterdayOpen).toBe("2027-01-31");
    expect(p.status).toBe("on_track");
  });

  it("a late joiner has the earlier days counted as missed", () => {
    const p = run("2027-01-10T15:00:00Z", days(10, 10), [], "2027-01-10");
    // 2-8 January are closed and missed; 9 January (yesterday) can still be filled in.
    expect(p.days.slice(0, 7).every((d) => d.state === "missed")).toBe(true);
    expect(p.status).toBe("label_lost");
  });
});

describe("common workouts", () => {
  const rhythm = (from: number, to: number, trained: (day: number) => boolean) =>
    Array.from({ length: to - from + 1 }, (_, i) => ci(`2027-01-${String(from + i).padStart(2, "0")}`, { ...ALL, workout: trained(from + i) }));
  // 2 January is day 0 of week 1; rest on Tuesday 5 and Friday 8 (and the same weekdays later).
  const fivePerWeek = (d: number) => (d - 2) % 7 !== 3 && (d - 2) % 7 !== 6;

  it("a day without a training is still complete", () => {
    const p = run("2027-01-06T10:00:00Z", rhythm(2, 5, fivePerWeek), confirmedWeeks(1));
    expect(p.days[3]).toMatchObject({ day: "2027-01-05", state: "complete", workout: false });
    expect(p.completeDays).toBe(4);
  });

  it("the week is met at 5, before the week ends", () => {
    const p = run("2027-01-06T20:00:00Z", rhythm(2, 6, () => true), confirmedWeeks(1));
    expect(p.workouts[0]).toMatchObject({ count: 5, target: 5, state: "met", final: false });
  });

  it("4 trainings: open until 23:59 the day after the week, then the label is lost", () => {
    const four = rhythm(2, 8, (d) => d < 6);
    const before = run("2027-01-09T22:59:00Z", four, confirmedWeeks(1));
    expect(before.workouts[0]).toMatchObject({ count: 4, state: "open", final: false });
    expect(before.status).toBe("on_track");
    const after = run("2027-01-09T23:00:00Z", four, confirmedWeeks(1));
    expect(after.workouts[0]).toMatchObject({ count: 4, state: "unmet", final: true });
    expect(after.status).toBe("label_lost");
  });

  it("four weeks, none on 30 and 31 January; 5 a week all month finishes", () => {
    const p = run("2027-02-02T10:00:00Z", rhythm(2, 31, fivePerWeek), confirmedWeeks(4));
    expect(p.workouts.map((w) => [w.start, w.end, w.count, w.state])).toEqual([
      ["2027-01-02", "2027-01-08", 5, "met"], ["2027-01-09", "2027-01-15", 5, "met"],
      ["2027-01-16", "2027-01-22", 5, "met"], ["2027-01-23", "2027-01-29", 5, "met"],
    ]);
    expect(p.status).toBe("finished_eligible");
  });

  it("trainings on 30 and 31 January do not help week 4", () => {
    const p = run("2027-02-02T10:00:00Z", rhythm(2, 31, (d) => fivePerWeek(d) && d !== 28), confirmedWeeks(4));
    expect(p.workouts[3]).toMatchObject({ count: 4, state: "unmet" });
    expect(p.status).toBe("label_lost");
  });

  it("a week without check-ins counts zero trainings, and 0 per week turns it off", () => {
    expect(run("2027-01-10T10:00:00Z", rhythm(2, 8, fivePerWeek), confirmedWeeks(2)).workouts[1]).toMatchObject({ count: 0, state: "open" });
    const off = computeProgress({ config: { ...config, workoutsPerWeek: 0 }, now: new Date("2027-01-10T10:00:00Z"), checkIns: rhythm(2, 9, () => false), claims: confirmedWeeks(2), joinedOn: "2027-01-02", labelAwarded: false });
    expect(off.workouts).toEqual([]);
    expect(off.status).toBe("on_track");
  });
});
