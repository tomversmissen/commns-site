// Progress rules. In production the database computes this (one source of truth);
// this TypeScript version is the reference the SQL is tested against, and it powers the mock backend.

import { addDays, dateRange, daysBetween, isDayClosed, localNow, type IsoDate } from "./dates";
import { dailyRuleOrder } from "../strings";
import type {
  ChallengeConfig,
  CheckIn,
  DayProgress,
  LabelStatus,
  Progress,
  WorkoutWeek,
} from "../backend/types";

export interface ProgressInput {
  config: ChallengeConfig;
  now: Date;
  checkIns: CheckIn[];
  /** Local date the participant joined. Days before it count as missed (late joiners). */
  joinedOn: IsoDate;
  labelAwarded: boolean;
}

export function allMet(c: CheckIn): boolean {
  return dailyRuleOrder.every((k) => c.items[k]);
}

export function computeProgress(input: ProgressInput): Progress {
  const { config, checkIns, joinedOn, labelAwarded } = input;
  const now = localNow(input.now, config.timezone);
  const today = now.date;
  const grace = config.graceMinutes;
  const allDays = dateRange(config.startDate, config.endDate);
  const totalDays = allDays.length;
  const byDay = new Map(checkIns.map((c) => [c.day, c]));

  const days: DayProgress[] = allDays.map((day, i) => {
    const c = day > today || day < joinedOn ? undefined : byDay.get(day);
    const base = { day, dayNo: i + 1, isToday: day === today, workout: c?.items.workout === true };
    if (day > today) return { ...base, state: "future" };
    const closed = isDayClosed(day, now, grace);
    if (c && allMet(c)) return { ...base, state: "complete" };
    if (c) return closed ? { ...base, state: "missed", missedReason: "partial" } : { ...base, state: "partial" };
    return closed ? { ...base, state: "missed", missedReason: "empty" } : { ...base, state: "open" };
  });

  // common workouts: weeks of 7 days from the start (2-8, 9-15, 16-22, 23-29 January); 30 and 31 January
  // have no weekly goal. Met at the target, otherwise open until the last day of the week is closed.
  const workouts: WorkoutWeek[] = [];
  if (config.workoutsPerWeek > 0) {
    for (let n = 1; n <= config.goalWeeks; n++) {
      const start = addDays(config.startDate, (n - 1) * 7);
      const end = addDays(start, 6);
      const count = days.filter((d) => d.day >= start && d.day <= end && d.workout).length;
      const final = isDayClosed(end, now, grace);
      let state: WorkoutWeek["state"];
      if (today < start) state = "future";
      else if (count >= config.workoutsPerWeek) state = "met";
      else state = final ? "unmet" : "open";
      workouts.push({ weekNo: n, start, end, count, target: config.workoutsPerWeek, state, final });
    }
  }

  const completeDays = days.filter((d) => d.state === "complete").length;
  const lost =
    days.some((d) => d.state === "missed") ||
    workouts.some((w) => w.final && w.state === "unmet");
  const afterEnd = today > config.endDate;
  const lastDayComplete = days[days.length - 1].state === "complete";
  const settled = isDayClosed(config.endDate, now, grace) && workouts.every((w) => w.final);

  let status: LabelStatus;
  if (today < config.startDate) status = "not_started";
  else if (lost) status = "label_lost";
  else if (afterEnd && lastDayComplete) status = settled ? "finished_eligible" : "provisionally_eligible";
  else status = "on_track";

  const yesterday = addDays(today, -1);
  const y = days.find((d) => d.day === yesterday);
  const yesterdayOpen = y && (y.state === "open" || y.state === "partial") ? yesterday : null;

  return {
    now,
    totalDays,
    dayNo: today < config.startDate ? 0 : afterEnd ? totalDays + 1 : daysBetween(config.startDate, today) + 1,
    daysLeft: today > config.endDate ? 0 : daysBetween(today, config.endDate) + 1,
    daysUntilStart: Math.max(0, daysBetween(today, config.startDate)),
    completeDays,
    days,
    workouts,
    status,
    labelAwarded,
    yesterdayOpen,
  };
}
