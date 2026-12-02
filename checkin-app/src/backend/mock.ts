// __COMMNS_MOCK_BACKEND__ (marker: the build check fails if this file ends up in a production bundle)
//
// Fake backend for looking at the UI before any Supabase project exists. Runs only with `npm run dev:mock`.
// Everything lives in memory (plus sessionStorage, so a reload keeps your clicks). Nothing is sent anywhere.

import { addDays, dateRange, isDayOpen, localNow, type IsoDate } from "../lib/dates";
import { computeProgress } from "../lib/progress";
import type {
  Backend,
  ChallengeConfig,
  CheckIn,
  DailyItems,
  IncomingClaim,
  MyClaim,
  ParticipantCounter,
  Profile,
} from "./types";

export const mockConfig: ChallengeConfig = {
  name: "common habits",
  startDate: "2027-01-01",
  endDate: "2027-01-31",
  timezone: "Europe/Amsterdam",
  graceMinutes: 12 * 60,
  maxNoteLength: 140,
  commonPeopleWeeks: 4,
  claimExpiryHours: 48,
  claimCountsForBoth: true,
};

export type Scenario = "on_track" | "label_lost";

export interface MockControls {
  clock: Date;
  scenario: Scenario;
}

const STORE_KEY = "commns-mock-v1";
const ALL: DailyItems = { mornings: true, foods: true, hours: true, steps: true };

interface Stored {
  clock: string;
  scenario: Scenario;
  edits: CheckIn[];
}

function load(): Stored {
  try {
    const raw = sessionStorage.getItem(STORE_KEY);
    if (raw) return JSON.parse(raw) as Stored;
  } catch {
    /* ignore */
  }
  // Default: Tuesday 12 January 2027, 09:30 Amsterdam time. Yesterday is still open.
  return { clock: "2027-01-12T08:30:00Z", scenario: "on_track", edits: [] };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const notes = [
  "Om 5:40 op, buiten nog donker.",
  "12.300 stappen, grotendeels langs het water.",
  "Eerste drie uur zonder telefoon. Rustiger hoofd.",
  null,
  "Soep gemaakt met alleen groente en zout.",
  null,
];

export function createMockBackend() {
  let state = load();
  const listeners = new Set<() => void>();
  const save = () => {
    sessionStorage.setItem(STORE_KEY, JSON.stringify(state));
    listeners.forEach((l) => l());
  };

  const clock = () => new Date(state.clock);
  const today = () => localNow(clock(), mockConfig.timezone).date;

  /**
   * Generated history: every closed day complete (unless the scenario says otherwise).
   * Yesterday stays empty while it is still open, so the "gisteren kun je nog invullen" prompt shows in the morning.
   */
  function checkIns(): CheckIn[] {
    const t = today();
    const now = localNow(clock(), mockConfig.timezone);
    const lastGenerated = addDays(t, now.minutes < mockConfig.graceMinutes ? -2 : -1);
    const generated: CheckIn[] = dateRange(mockConfig.startDate, lastGenerated)
      .filter((d) => d <= mockConfig.endDate)
      .map((day, i) => ({
        day,
        items: state.scenario === "label_lost" && day === "2027-01-05" ? { ...ALL, foods: false } : ALL,
        note: notes[i % notes.length],
        submittedAt: `${day}T20:${String(10 + (i % 40)).padStart(2, "0")}:00Z`,
      }));
    const map = new Map(generated.map((c) => [c.day, c]));
    for (const e of state.edits) map.set(e.day, e);
    return [...map.values()].filter((c) => c.day <= t);
  }

  function claims(): MyClaim[] {
    const t = today();
    const list: MyClaim[] = [];
    // Every week: a claim on its third day. Confirmed two days later, so the current week shows "in afwachting" for a while.
    for (let n = 1; n <= mockConfig.commonPeopleWeeks; n++) {
      const asked = addDays(mockConfig.startDate, (n - 1) * 7 + 2);
      if (t < asked) break;
      const confirmed = t >= addDays(asked, 2);
      list.push({ weekNo: n, status: confirmed ? "confirmed" : "pending", requestedAt: `${asked}T18:00:00Z`, asOtherParty: false });
    }
    return list;
  }

  const backend: Backend & { marker: string; controls: MockControls; setControls(c: Partial<MockControls>): void; reset(): void; subscribe(l: () => void): () => void } = {
    kind: "mock",
    // Runtime string (not a comment, which minifiers strip): scripts/check-build.mjs fails the build if it appears.
    marker: "__COMMNS_MOCK_BACKEND__",
    now: clock,
    get controls() {
      return { clock: clock(), scenario: state.scenario };
    },
    setControls(c) {
      if (c.clock) state.clock = c.clock.toISOString();
      if (c.scenario) state.scenario = c.scenario;
      save();
    },
    reset() {
      sessionStorage.removeItem(STORE_KEY);
      state = load();
      save();
    },
    subscribe(l) {
      listeners.add(l);
      return () => listeners.delete(l);
    },

    async getConfig() {
      return mockConfig;
    },

    async getProfile(): Promise<Profile> {
      return { id: "me", displayName: "Steffen", isAdmin: true };
    },

    async getProgress() {
      await sleep(250);
      return computeProgress({
        config: mockConfig,
        now: clock(),
        checkIns: checkIns(),
        claims: claims(),
        joinedOn: mockConfig.startDate,
        labelAwarded: false,
      });
    },

    async getCheckIn(day: IsoDate) {
      await sleep(120);
      return checkIns().find((c) => c.day === day) ?? null;
    },

    async submitCheckIn(day, items, note) {
      await sleep(500);
      // Same checks the database function submit_check_in will do.
      const now = localNow(clock(), mockConfig.timezone);
      if (day < mockConfig.startDate || day > mockConfig.endDate) throw new Error("day_outside_challenge");
      if (day > now.date) throw new Error("day_in_future");
      if (!isDayOpen(day, now, mockConfig.graceMinutes)) throw new Error("day_closed");
      if (note && note.length > mockConfig.maxNoteLength) throw new Error("note_too_long");
      const saved: CheckIn = { day, items, note: note || null, submittedAt: clock().toISOString() };
      state.edits = [...state.edits.filter((e) => e.day !== day), saved];
      save();
      return saved;
    },

    async getIncomingClaims(): Promise<IncomingClaim[]> {
      const t = today();
      if (t < "2027-01-08" || t > "2027-01-28") return [];
      return [{ id: "c-noor", claimantName: "Noor", weekNo: Math.min(4, Math.floor((Date.parse(t) - Date.parse("2027-01-01")) / 604_800_000) + 1), note: "Samen gewandeld na de meetup.", requestedAt: `${t}T07:00:00Z` }];
    },

    async getCounter(): Promise<ParticipantCounter> {
      const t = today();
      if (t < mockConfig.startDate) return { inRunning: 47, total: 47 };
      const dropped = Math.min(19, Math.floor((Date.parse(t) - Date.parse(mockConfig.startDate)) / 86_400_000 / 1.6));
      return { inRunning: 47 - dropped, total: 47 };
    },
  };

  return backend;
}

export type MockBackend = ReturnType<typeof createMockBackend>;
