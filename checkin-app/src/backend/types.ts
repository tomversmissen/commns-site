import type { DailyRuleKey } from "../strings";
import type { IsoDate, LocalNow } from "../lib/dates";

export interface ChallengeConfig {
  name: string;
  startDate: IsoDate; // 2027-01-02
  endDate: IsoDate; // 2027-01-31
  timezone: string; // Europe/Amsterdam
  graceMinutes: number; // 1440 = yesterday can be filled in the whole next day (until 23:59)
  /** Weeks with a weekly goal for common workouts: 4 (2-8, 9-15, 16-22, 23-29 January). */
  goalWeeks: number;
  /** common workouts: trainings needed per week (5). */
  workoutsPerWeek: number;
  /** From this date the content is deleted (proposal: 2027-02-14). */
  retentionDate: IsoDate;
}

export type DailyItems = Record<DailyRuleKey, boolean>;
/** The four daily habits plus whether you trained that day (common workouts, counted per week). */
export type CheckInItems = DailyItems & { workout: boolean };

export interface CheckIn {
  day: IsoDate;
  items: CheckInItems;
  submittedAt: string; // set by the server
}

export type DayState = "complete" | "partial" | "open" | "missed" | "future";

export interface DayProgress {
  day: IsoDate;
  dayNo: number;
  state: DayState;
  isToday: boolean;
  missedReason?: "empty" | "partial";
  /** Trained that day (common workouts). Does not change whether the day is complete. */
  workout: boolean;
}

export type WorkoutWeekState = "future" | "open" | "met" | "unmet";

/** common workouts for one week: final once the last day of the week is closed (end of the next day). */
export interface WorkoutWeek {
  weekNo: number;
  start: IsoDate;
  end: IsoDate;
  count: number;
  target: number;
  state: WorkoutWeekState;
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
  workouts: WorkoutWeek[];
  status: LabelStatus;
  labelAwarded: boolean;
  /** Yesterday's date when it can still be filled in and is not complete yet. */
  yesterdayOpen: IsoDate | null;
  /** After the retention date: only the saved end result remains (days and workouts are empty). */
  archived?: boolean;
  /** Only when archived: common workouts weeks met. */
  workoutWeeksMet?: number;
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

/** hard: what is difficult, missing: what they miss, more / less: what they want to see more or less of. */
export type FeedbackKind = "hard" | "missing" | "more" | "less";

/** Feedback to commns. Only the writer and admins can read it. */
export interface FeedbackItem {
  id: string;
  kind: FeedbackKind;
  body: string;
  createdAt: string;
}

export interface Consent {
  kind: "participation";
  policyVersion: string;
  acceptedAt: string;
  withdrawnAt: string | null;
}

export interface MyData {
  profile: Profile;
  email: string | null;
  joinedOn: IsoDate;
  consents: Consent[];
  checkIns: number;
  feedback: number;
}

// ---------- Beheer (admins only; the database refuses everyone else) ----------

export interface AdminParticipant {
  id: string;
  displayName: string;
  email: string | null;
  isAdmin: boolean;
  joinedOn: IsoDate;
  /** False when someone has a profile but no participation consent (does not take part). */
  participant: boolean;
  progress: Progress;
  afterMidnightDays: IsoDate[];
  label: { awardedAt: string; note: string | null } | null;
}

export interface AdminFeedback extends FeedbackItem {
  displayName: string;
}

/** signed_out: show login. needs_profile: logged in, but no name or participation consent yet. */
export type AuthState = "signed_out" | "needs_profile" | "ready";

/** Everything the screens need. Implemented by the Supabase backend and by the mock. */
export interface Backend {
  kind: "supabase" | "mock";
  /** Server time. The client clock is never trusted. */
  now(): Date;
  getConfig(): Promise<ChallengeConfig>;

  // Login and joining
  getAuthState(): Promise<AuthState>;
  /** Called when the login state changes, also from another tab (the magic link opens a new tab). */
  onAuthChange(cb: () => void): () => void;
  /** True when the app was opened from a login link that did not work (expired, or opened in another browser). */
  linkError: boolean;
  sendLoginEmail(email: string): Promise<void>;
  verifyLoginCode(email: string, code: string): Promise<void>;
  /** Creates the profile and records participation consent. */
  completeSignup(name: string): Promise<void>;

  getProfile(): Promise<Profile | null>;
  getProgress(): Promise<Progress>;
  getCheckIn(day: IsoDate): Promise<CheckIn | null>;
  submitCheckIn(day: IsoDate, items: CheckInItems): Promise<CheckIn>;
  getCounter(): Promise<ParticipantCounter>;

  // Feedback
  getMyFeedback(): Promise<FeedbackItem[]>;
  sendFeedback(kind: FeedbackKind, body: string): Promise<void>;
  deleteFeedback(id: string): Promise<void>;

  // Ik / mijn gegevens
  getMyData(): Promise<MyData>;
  updateDisplayName(name: string): Promise<void>;
  deleteAccount(): Promise<void>;
  signOut(): Promise<void>;

  // Beheer
  adminParticipants(): Promise<AdminParticipant[]>;
  /** force: award to someone who is not finished_eligible; needs a note. */
  adminSetLabel(userId: string, award: boolean, note: string | null, force?: boolean): Promise<void>;
  /** Awards to the listed people who are finished_eligible and have no label yet. Returns how many. */
  adminAwardEligible(userIds: string[]): Promise<number>;
  adminFeedback(): Promise<AdminFeedback[]>;
  adminCleanupStatus(): Promise<AdminCleanup>;
  adminInactiveAccounts(days: number): Promise<InactiveAccount[]>;
}

export interface AdminCleanup {
  deleteFrom: IsoDate;
  /** When the content was deleted, null when not yet. */
  deletedAt: string | null;
}

export interface InactiveAccount {
  id: string;
  displayName: string;
  email: string | null;
  lastActive: string;
}
