import type { DailyRuleKey } from "../strings";
import type { IsoDate, LocalNow } from "../lib/dates";

export interface ChallengeConfig {
  name: string;
  startDate: IsoDate; // 2027-01-01
  endDate: IsoDate; // 2027-01-31
  timezone: string; // Europe/Amsterdam
  graceMinutes: number; // 720 = yesterday can be filled in until 12:00
  maxNoteLength: number;
  commonPeopleWeeks: number; // 4
  claimExpiryHours: number; // 48 (proposal, not confirmed)
  claimCountsForBoth: boolean; // OPEN, default true
}

export type DailyItems = Record<DailyRuleKey, boolean>;

export interface CheckIn {
  day: IsoDate;
  items: DailyItems;
  note: string | null;
  submittedAt: string; // set by the server
}

export type ClaimStatus = "pending" | "confirmed" | "declined" | "expired" | "admin_approved" | "admin_rejected";

/** A common people claim as it affects the current user (as claimant, or as the other party). */
export interface MyClaim {
  weekNo: number;
  status: ClaimStatus;
  requestedAt: string;
  /** True when the current user is the other party (B) rather than the claimant (A). */
  asOtherParty: boolean;
}

export type DayState = "complete" | "partial" | "open" | "missed" | "future";

export interface DayProgress {
  day: IsoDate;
  dayNo: number;
  state: DayState;
  isToday: boolean;
  missedReason?: "empty" | "partial";
}

export type WeekState = "future" | "open" | "pending" | "met" | "unmet";

export interface WeekProgress {
  weekNo: number;
  start: IsoDate;
  end: IsoDate;
  state: WeekState;
  final: boolean;
}

export type LabelStatus = "not_started" | "on_track" | "label_lost" | "provisionally_eligible" | "finished_eligible";

export interface Progress {
  now: LocalNow;
  totalDays: number;
  /** 1..totalDays during the challenge, 0 before, totalDays + 1 after. */
  dayNo: number;
  /** Calendar days left until and including the end date. */
  daysLeft: number;
  /** Days until the start date (only meaningful before the start). */
  daysUntilStart: number;
  completeDays: number;
  days: DayProgress[];
  weeks: WeekProgress[];
  status: LabelStatus;
  labelAwarded: boolean;
  /** Yesterday's date when it can still be filled in and is not complete yet. */
  yesterdayOpen: IsoDate | null;
}

export interface IncomingClaim {
  id: string;
  claimantName: string;
  weekNo: number;
  note: string | null;
  requestedAt: string;
}

export interface ParticipantCounter {
  inRunning: number;
  total: number;
}

export interface Profile {
  id: string;
  displayName: string;
  isAdmin: boolean;
}

/** Everything the screens need. Implemented by the Supabase backend and by the mock. */
export interface Backend {
  kind: "supabase" | "mock";
  /** Server time. The client clock is never trusted. */
  now(): Date;
  getConfig(): Promise<ChallengeConfig>;
  getProfile(): Promise<Profile | null>;
  getProgress(): Promise<Progress>;
  getCheckIn(day: IsoDate): Promise<CheckIn | null>;
  submitCheckIn(day: IsoDate, items: DailyItems, note: string | null): Promise<CheckIn>;
  getIncomingClaims(): Promise<IncomingClaim[]>;
  getCounter(): Promise<ParticipantCounter>;
}
