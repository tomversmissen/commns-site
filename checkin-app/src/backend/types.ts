import type { DailyRuleKey } from "../strings";
import type { IsoDate, LocalNow } from "../lib/dates";
import type { PreparedPhoto } from "../lib/photo";

export interface ChallengeConfig {
  name: string;
  startDate: IsoDate; // 2027-01-01
  endDate: IsoDate; // 2027-01-31
  timezone: string; // Europe/Amsterdam
  graceMinutes: number; // 720 = yesterday can be filled in until 12:00
  maxNoteLength: number;
  commonPeopleWeeks: number; // 4
  claimExpiryHours: number; // 48 (proposal, not confirmed)
  maxClaimsPerWeek: number; // 3 (proposal)
  claimCountsForBoth: boolean; // OPEN, default true
  photoMaxBytes: number;
  photoMaxLongSide: number; // px
  photosPerDayMax: number; // 1 (proposal)
  /** From this date the feed is closed and the content is deleted (proposal: 2027-02-14). */
  retentionDate: IsoDate;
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
  /** After the retention date: only the saved end result remains (days and weeks are empty). */
  archived?: boolean;
  /** Only when archived: common people weeks met. */
  weeksMet?: number;
}

export interface IncomingClaim {
  id: string;
  claimantId: string;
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

/** A's own claim, as shown on the Week screen. Status "expired" is computed by the server. */
export interface ClaimView {
  id: string;
  weekNo: number;
  otherName: string;
  isFreeText: boolean;
  note: string | null;
  status: ClaimStatus;
  declineReason: "not_true" | "already_knew" | null;
  requestedAt: string;
}

export interface ParticipantRef {
  id: string;
  displayName: string;
}

export type ClaimDecision = "confirm" | "not_true" | "already_knew";

export interface FeedPhoto {
  id: string;
  thumbUrl: string;
  fullUrl: string;
  width: number;
  height: number;
}

export interface FeedItem {
  checkInId: string;
  userId: string;
  displayName: string;
  day: IsoDate;
  items: DailyItems;
  note: string | null;
  photos: FeedPhoto[];
  isOwn: boolean;
}

export interface FeedPage {
  items: FeedItem[];
  /** Pass to getFeed for the next page; null when there is nothing older. */
  next: string | null;
}

export interface Consent {
  kind: "participation" | "photos";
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
  photos: number;
  claims: number;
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

export interface AdminClaim {
  id: string;
  weekNo: number;
  claimantName: string;
  otherName: string;
  isFreeText: boolean;
  note: string | null;
  status: ClaimStatus;
  declineReason: "not_true" | "already_knew" | null;
  adminNote: string | null;
  requestedAt: string;
  respondedAt: string | null;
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
  /** Creates the profile and records participation consent (and photo consent when chosen). */
  completeSignup(name: string, photos: boolean): Promise<void>;

  getProfile(): Promise<Profile | null>;
  getProgress(): Promise<Progress>;
  getCheckIn(day: IsoDate): Promise<CheckIn | null>;
  submitCheckIn(day: IsoDate, items: DailyItems, note: string | null): Promise<CheckIn>;
  getIncomingClaims(): Promise<IncomingClaim[]>;
  getCounter(): Promise<ParticipantCounter>;

  // Photos with a check-in
  getPhotoConsent(): Promise<boolean>;
  getDayPhotos(day: IsoDate): Promise<FeedPhoto[]>;
  /** The check-in for the day must exist and the day must still be open. */
  addPhoto(day: IsoDate, photo: PreparedPhoto): Promise<void>;
  deletePhoto(photoId: string): Promise<void>;

  // Week (common people)
  getMyClaims(): Promise<ClaimView[]>;
  searchParticipants(query: string): Promise<ParticipantRef[]>;
  createClaim(weekNo: number, other: { userId: string } | { name: string }, note: string | null): Promise<void>;
  respondToClaim(claimId: string, decision: ClaimDecision): Promise<void>;
  blockClaimant(userId: string): Promise<void>;

  // Feed
  getFeed(cursor: string | null): Promise<FeedPage>;
  deleteCheckIn(checkInId: string): Promise<void>;

  // Ik / mijn gegevens
  getMyData(): Promise<MyData>;
  updateDisplayName(name: string): Promise<void>;
  setPhotoConsent(on: boolean): Promise<void>;
  deleteMyPhotos(): Promise<void>;
  deleteAccount(): Promise<void>;
  signOut(): Promise<void>;

  // Beheer
  adminParticipants(): Promise<AdminParticipant[]>;
  adminClaims(): Promise<AdminClaim[]>;
  adminDecideClaim(claimId: string, approve: boolean, note: string | null): Promise<void>;
  /** force: award to someone who is not finished_eligible; needs a note. */
  adminSetLabel(userId: string, award: boolean, note: string | null, force?: boolean): Promise<void>;
  /** Awards to the listed people who are finished_eligible and have no label yet. Returns how many. */
  adminAwardEligible(userIds: string[]): Promise<number>;
  adminCleanupStatus(): Promise<AdminCleanup>;
  /** Removes photo files that no photo row points to. Returns how many were removed. */
  adminRemoveOrphanedFiles(paths: string[]): Promise<number>;
  adminInactiveAccounts(days: number): Promise<InactiveAccount[]>;
}

export interface AdminCleanup {
  deleteFrom: IsoDate;
  /** When the content was deleted, null when not yet. */
  deletedAt: string | null;
  orphanedFiles: string[];
}

export interface InactiveAccount {
  id: string;
  displayName: string;
  email: string | null;
  lastActive: string;
}
