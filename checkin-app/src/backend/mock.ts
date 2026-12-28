// __COMMNS_MOCK_BACKEND__ (marker: the build check fails if this file ends up in a production bundle)
//
// Fake backend for looking at the UI before any Supabase project exists. Runs only with `npm run dev:mock`.
// Everything lives in memory (plus sessionStorage, so a reload keeps your clicks). Nothing is sent anywhere.
// It follows the same rules as the database functions, so the screens behave the same.

import { addDays, dateRange, daysBetween, isDayOpen, localNow, type IsoDate } from "../lib/dates";
import { computeProgress } from "../lib/progress";
import type {
  AdminCleanup,
  InactiveAccount,
  AdminFeedback,
  AdminParticipant,
  Backend,
  ChallengeConfig,
  CheckIn,
  DailyItems,
  FeedbackItem,
  FeedbackKind,
  MyData,
  ParticipantCounter,
  Profile,
  AuthState,
} from "./types";

export const mockConfig: ChallengeConfig = {
  name: "common habits",
  startDate: "2027-01-02",
  endDate: "2027-01-31",
  timezone: "Europe/Amsterdam",
  graceMinutes: 24 * 60,
  goalWeeks: 4,
  workoutsPerWeek: 5,
  retentionDate: "2027-02-14",
};

export type Scenario = "on_track" | "label_lost" | "few_workouts";

/** ready: logged in. signed_out: existing account, logged out. new: logged out, no account yet. */
export type MockAccount = "ready" | "signed_out" | "new";

export interface MockControls {
  clock: Date;
  scenario: Scenario;
  account: MockAccount;
}

const STORE_KEY = "commns-mock-v5";
const ALL: DailyItems = { mornings: true, foods: true, hours: true, steps: true };
/** Sample training rhythm: rest on the 4th and 7th day of each challenge week (Tuesday and Friday), so 5 a week. */
const trains = (day: IsoDate, fewIn?: number) => {
  const offset = daysBetween(mockConfig.startDate, day);
  const week = Math.floor(offset / 7) + 1;
  if (fewIn === week && offset % 7 === 0) return false; // only 4 that week
  return offset % 7 !== 3 && offset % 7 !== 6;
};
const ME = "me";

/** Sample participants for Beheer. */
const people = [
  "Tom", "Lisa", "Daan", "Noor", "Mila", "Sanne", "Joris", "Fleur", "Bas", "Yara", "Ruben", "Iris",
].map((n) => ({ id: n.toLowerCase(), displayName: n }));

/** Amsterdam winter time is UTC+1. */
const ams = (day: IsoDate, hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCHours(h - 1, m);
  return d.toISOString();
};

interface Stored {
  clock: string;
  scenario: Scenario;
  auth: AuthState;
  /** After logging in: welcome screen (true) or straight into the app. */
  newUser: boolean;
  displayName: string;
  deleted: boolean;
  edits: CheckIn[];
  feedback: FeedbackItem[];
  /** Beheer: labels. */
  labels: Record<string, { awardedAt: string; note: string | null }>;
}

function fresh(): Stored {
  // Default: Tuesday 12 January 2027, 09:30 Amsterdam time. Yesterday is still open.
  return { clock: ams("2027-01-12", "09:30"), scenario: "on_track", auth: "ready", newUser: false, displayName: "Steffen", deleted: false, edits: [], feedback: [], labels: {} };
}

function load(): Stored {
  try {
    const raw = sessionStorage.getItem(STORE_KEY);
    if (raw) return { ...fresh(), ...(JSON.parse(raw) as Partial<Stored>) };
  } catch {
    /* ignore */
  }
  return fresh();
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function createMockBackend() {
  let state = load();
  const listeners = new Set<() => void>();
  // Data changes are only stored; the screens update themselves after their own actions.
  const persist = () => sessionStorage.setItem(STORE_KEY, JSON.stringify(state));
  // Test controls (clock, scenario, reset) and account deletion reload every screen.
  const save = () => {
    persist();
    listeners.forEach((l) => l());
  };

  const clock = () => new Date(state.clock);
  const now = () => localNow(clock(), mockConfig.timezone);
  const today = () => now().date;
  const archived = () => today() >= mockConfig.retentionDate;

  /**
   * Generated history: every closed day complete (unless the scenario says otherwise).
   * Yesterday stays empty while it is still open, so the "gisteren kun je nog invullen" prompt shows in the morning.
   */
  function checkIns(): CheckIn[] {
    const t = today();
    const lastGenerated = addDays(t, now().minutes < mockConfig.graceMinutes ? -2 : -1);
    const generated: CheckIn[] = dateRange(mockConfig.startDate, lastGenerated)
      .filter((d) => d <= mockConfig.endDate)
      .map((day) => ({
        day,
        items: {
          ...(state.scenario === "label_lost" && day === "2027-01-05" ? { ...ALL, foods: false } : ALL),
          workout: trains(day, state.scenario === "few_workouts" ? 1 : undefined),
        },
        submittedAt: ams(day, "20:15"),
      }));
    const map = new Map(generated.map((c) => [c.day, c]));
    for (const e of state.edits) map.set(e.day, e);
    return [...map.values()].filter((c) => c.day <= t);
  }

  // ----- Beheer sample data -----

  /** How each sample participant behaves, so the admin table shows every kind of status. */
  const personas: Record<string, { stopAfter?: IsoDate; partialOn?: IsoDate; joinedOn?: IsoDate; afterMidnight?: IsoDate[]; fewWorkoutsWeek?: number }> = {
    sanne: { partialOn: "2027-01-05" },
    iris: { fewWorkoutsWeek: 1 },
    joris: { stopAfter: "2027-01-09" },
    yara: { joinedOn: "2027-01-04" },
    bas: { afterMidnight: ["2027-01-03", "2027-01-11"] },
  };

  function samplePerson(p: { id: string; displayName: string }): AdminParticipant {
    const persona = personas[p.id] ?? {};
    const t = today();
    const lastGenerated = addDays(t, now().minutes < mockConfig.graceMinutes ? -2 : -1);
    const joinedOn = persona.joinedOn ?? "2026-12-20";
    const days = dateRange(joinedOn > mockConfig.startDate ? joinedOn : mockConfig.startDate, lastGenerated).filter(
      (d) => d <= mockConfig.endDate && (!persona.stopAfter || d <= persona.stopAfter),
    );
    const ins: CheckIn[] = days.map((day) => ({
      day,
      items: { ...(day === persona.partialOn ? { ...ALL, foods: false } : ALL), workout: trains(day, persona.fewWorkoutsWeek) },
      submittedAt: ams(day, "21:00"),
    }));
    const label = state.labels[p.id] ?? null;
    return {
      id: p.id,
      displayName: p.displayName,
      email: `${p.id}@voorbeeld.nl`,
      isAdmin: false,
      joinedOn,
      participant: true,
      progress: computeProgress({ config: mockConfig, now: clock(), checkIns: ins, joinedOn, labelAwarded: !!label }),
      afterMidnightDays: (persona.afterMidnight ?? []).filter((d) => d <= lastGenerated),
      label,
    };
  }

  const sampleFeedback: AdminFeedback[] = [
    { id: "f1", displayName: "Lisa", kind: "hard", body: "Voor 6:00 opstaan lukt, maar ik ben 's avonds om negen uur al op.", createdAt: ams("2027-01-04", "20:40") },
    { id: "f2", displayName: "Ruben", kind: "missing", body: "Ideeën voor onbewerkte lunches op werk. In de kantine is bijna alles bewerkt.", createdAt: ams("2027-01-06", "12:50") },
    { id: "f3", displayName: "Noor", kind: "more", body: "Samen wandelen, graag ook doordeweeks in de ochtend.", createdAt: ams("2027-01-08", "09:15") },
    { id: "f4", displayName: "Joris", kind: "hard", body: "Drie uur geen social media is lastig, want ik gebruik Instagram voor mijn werk.", createdAt: ams("2027-01-09", "10:05") },
    { id: "f5", displayName: "Iris", kind: "less", body: "Minder berichten op één dag in de groep.", createdAt: ams("2027-01-11", "19:20") },
  ];

  const backend: Backend & { marker: string; controls: MockControls; isDeleted(): boolean; setControls(c: Partial<MockControls>): void; reset(): void; subscribe(l: () => void): () => void } = {
    kind: "mock",
    // Runtime string (not a comment, which minifiers strip): scripts/check-build.mjs fails the build if it appears.
    marker: "__COMMNS_MOCK_BACKEND__",
    now: clock,
    get controls() {
      const account: MockAccount = state.auth === "ready" ? "ready" : state.newUser ? "new" : "signed_out";
      return { clock: clock(), scenario: state.scenario, account };
    },
    isDeleted: () => state.deleted,
    setControls(c) {
      if (c.clock) state.clock = c.clock.toISOString();
      if (c.scenario) state.scenario = c.scenario;
      if (c.account) {
        state.auth = c.account === "ready" ? "ready" : "signed_out";
        state.newUser = c.account === "new";
      }
      save();
    },
    reset() {
      sessionStorage.removeItem(STORE_KEY);
      state = fresh();
      save();
    },
    subscribe(l) {
      listeners.add(l);
      return () => listeners.delete(l);
    },

    async getConfig() {
      return mockConfig;
    },

    linkError: false,

    async getAuthState() {
      return state.auth;
    },

    onAuthChange() {
      return () => {};
    },

    async sendLoginEmail(email: string) {
      await sleep(500);
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) throw new Error("invalid_email");
    },

    // Any 6 digits work, except 000000 (to see the error).
    async verifyLoginCode(_email: string, code: string) {
      await sleep(500);
      if (!/^\d{6}$/.test(code) || code === "000000") throw new Error("invalid_code");
      state.auth = state.newUser ? "needs_profile" : "ready";
      persist();
    },

    async completeSignup(name: string) {
      await sleep(500);
      const clean = name.trim();
      if (clean.length < 1 || clean.length > 40) throw new Error("invalid_name");
      state.displayName = clean;
      state.auth = "ready";
      state.newUser = false;
      persist();
    },

    async getProfile(): Promise<Profile> {
      return { id: ME, displayName: state.displayName, isAdmin: true };
    },

    async getProgress() {
      await sleep(250);
      const p = computeProgress({ config: mockConfig, now: clock(), checkIns: checkIns(), joinedOn: mockConfig.startDate, labelAwarded: !!state.labels[ME] });
      if (!archived()) return p;
      // Like the database after the retention job: only the end result remains.
      return {
        ...p, days: [], workouts: [], yesterdayOpen: null, archived: true,
        workoutWeeksMet: p.workouts.filter((w) => w.state === "met").length,
      };
    },

    async getCheckIn(day: IsoDate) {
      await sleep(120);
      return checkIns().find((c) => c.day === day) ?? null;
    },

    async submitCheckIn(day, items) {
      await sleep(500);
      // Same checks the database function submit_check_in does.
      const n = now();
      if (day < mockConfig.startDate || day > mockConfig.endDate) throw new Error("day_outside_challenge");
      if (day > n.date) throw new Error("day_in_future");
      if (!isDayOpen(day, n, mockConfig.graceMinutes)) throw new Error("day_closed");
      const saved: CheckIn = { day, items, submittedAt: clock().toISOString() };
      state.edits = [...state.edits.filter((e) => e.day !== day), saved];
      persist();
      return saved;
    },

    async getCounter(): Promise<ParticipantCounter> {
      const t = today();
      if (t < mockConfig.startDate) return { inRunning: 47, total: 47 };
      const dropped = Math.min(19, Math.floor((Date.parse(t) - Date.parse(mockConfig.startDate)) / 86_400_000 / 1.6));
      return { inRunning: 47 - dropped, total: 47 };
    },

    // ----- Feedback -----

    async getMyFeedback() {
      await sleep(150);
      return [...state.feedback].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },

    async sendFeedback(kind: FeedbackKind, body: string) {
      await sleep(400);
      // Same checks as submit_feedback in the database.
      const text = body.trim();
      if (archived()) throw new Error("feedback_closed");
      if (!text) throw new Error("feedback_empty");
      if (text.length > 500) throw new Error("note_too_long");
      if (state.feedback.filter((f) => localNow(new Date(f.createdAt), mockConfig.timezone).date === today()).length >= 10) throw new Error("feedback_limit");
      state.feedback.push({ id: `fb-${Date.now()}`, kind, body: text, createdAt: clock().toISOString() });
      persist();
    },

    async deleteFeedback(id: string) {
      await sleep(200);
      state.feedback = state.feedback.filter((f) => f.id !== id);
      persist();
    },

    // ----- Ik -----

    async getMyData(): Promise<MyData> {
      await sleep(150);
      const consents = [
        { kind: "participation" as const, policyVersion: "placeholder-2026-12", acceptedAt: ams("2026-12-28", "20:04"), withdrawnAt: null },
      ];
      return {
        profile: { id: ME, displayName: state.displayName, isAdmin: true },
        email: "jij@voorbeeld.nl",
        joinedOn: "2026-12-28",
        consents,
        checkIns: checkIns().length,
        feedback: state.feedback.length,
      };
    },

    async updateDisplayName(name: string) {
      await sleep(250);
      const n = name.trim();
      if (n.length < 1 || n.length > 40) throw new Error("invalid_name");
      state.displayName = n;
      persist();
    },

    async deleteAccount() {
      await sleep(600);
      state.deleted = true;
      save();
    },

    // ----- Beheer -----

    async adminParticipants() {
      await sleep(400);
      const meLabel = state.labels[ME] ?? null;
      const mine: AdminParticipant = {
        id: ME,
        displayName: state.displayName,
        email: "jij@voorbeeld.nl",
        isAdmin: true,
        joinedOn: "2026-12-28",
        participant: true,
        progress: computeProgress({ config: mockConfig, now: clock(), checkIns: checkIns(), joinedOn: mockConfig.startDate, labelAwarded: !!meLabel }),
        afterMidnightDays: [],
        label: meLabel,
      };
      return [mine, ...people.map(samplePerson)].sort((a, b) => a.displayName.localeCompare(b.displayName, "nl"));
    },

    async adminSetLabel(userId: string, award: boolean, note: string | null, force = false) {
      await sleep(300);
      if (!award) {
        delete state.labels[userId];
      } else if (!state.labels[userId]) {
        const row = (await backend.adminParticipants()).find((p) => p.id === userId);
        if (!row) throw new Error("not_found");
        if (!force && row.progress.status !== "finished_eligible") throw new Error("not_eligible");
        if (force && !note?.trim()) throw new Error("note_required");
        state.labels[userId] = { awardedAt: clock().toISOString(), note: note?.trim() || null };
      }
      persist();
    },

    async adminAwardEligible(userIds: string[]) {
      const rows = await backend.adminParticipants();
      let n = 0;
      for (const id of userIds) {
        const row = rows.find((p) => p.id === id);
        if (row && !state.labels[id] && row.progress.status === "finished_eligible") {
          state.labels[id] = { awardedAt: clock().toISOString(), note: null };
          n++;
        }
      }
      persist();
      return n;
    },

    async adminFeedback() {
      await sleep(200);
      if (archived()) return [];
      const t = clock().getTime();
      const mine = state.feedback.map((f) => ({ ...f, displayName: state.displayName }));
      return [...sampleFeedback, ...mine].filter((f) => Date.parse(f.createdAt) <= t).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },

    async adminCleanupStatus(): Promise<AdminCleanup> {
      await sleep(250);
      const done = archived();
      return {
        deleteFrom: mockConfig.retentionDate,
        deletedAt: done ? ams(mockConfig.retentionDate, "00:05") : null,
      };
    },

    async adminInactiveAccounts(days: number): Promise<InactiveAccount[]> {
      await sleep(250);
      const limit = clock().getTime() - days * 86_400_000;
      return [
        { id: "u-joris", displayName: "Joris", email: "joris@voorbeeld.nl", lastActive: ams("2027-01-09", "21:00") },
        { id: "u-yara", displayName: "Yara", email: "yara@voorbeeld.nl", lastActive: ams("2027-01-20", "20:30") },
        { id: "u-sanne", displayName: "Sanne", email: "sanne@voorbeeld.nl", lastActive: ams("2027-02-01", "10:15") },
      ].filter((a) => Date.parse(a.lastActive) < limit);
    },

    async signOut() {
      await sleep(100);
      state.auth = "signed_out";
      persist();
    },
  };

  return backend;
}

export type MockBackend = ReturnType<typeof createMockBackend>;
