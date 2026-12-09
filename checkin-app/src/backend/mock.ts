// __COMMNS_MOCK_BACKEND__ (marker: the build check fails if this file ends up in a production bundle)
//
// Fake backend for looking at the UI before any Supabase project exists. Runs only with `npm run dev:mock`.
// Everything lives in memory (plus sessionStorage, so a reload keeps your clicks). Nothing is sent anywhere.
// It follows the same rules as the database functions, so the screens behave the same.

import { addDays, dateRange, isDayOpen, localNow, type IsoDate } from "../lib/dates";
import { computeProgress, effectiveClaimStatus } from "../lib/progress";
import type { PreparedPhoto } from "../lib/photo";
import type {
  AdminCleanup,
  AdminClaim,
  InactiveAccount,
  AdminParticipant,
  FeedPhoto,
  Backend,
  ChallengeConfig,
  CheckIn,
  ClaimDecision,
  ClaimStatus,
  ClaimView,
  DailyItems,
  FeedItem,
  FeedPage,
  IncomingClaim,
  MyClaim,
  MyData,
  ParticipantCounter,
  ParticipantRef,
  Profile,
  AuthState,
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
  maxClaimsPerWeek: 3,
  claimCountsForBoth: true,
  photoMaxBytes: 5 * 1024 * 1024,
  photoMaxLongSide: 1600,
  photosPerDayMax: 1,
  retentionDate: "2027-02-14",
};

export type Scenario = "on_track" | "label_lost";

/** ready: logged in. signed_out: existing account, logged out. new: logged out, no account yet. */
export type MockAccount = "ready" | "signed_out" | "new";

export interface MockControls {
  clock: Date;
  scenario: Scenario;
  account: MockAccount;
}

const STORE_KEY = "commns-mock-v2";
const ALL: DailyItems = { mornings: true, foods: true, hours: true, steps: true };
const ME = "me";

const people: ParticipantRef[] = [
  "Tom", "Lisa", "Daan", "Noor", "Mila", "Sanne", "Joris", "Fleur", "Bas", "Yara", "Ruben", "Iris",
].map((n) => ({ id: n.toLowerCase(), displayName: n }));
const nameOf = (id: string) => (id === ME ? "Steffen" : people.find((p) => p.id === id)?.displayName ?? "onbekend");

/** Amsterdam winter time is UTC+1. */
const ams = (day: IsoDate, hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCHours(h - 1, m);
  return d.toISOString();
};

interface StoredClaim {
  id: string;
  claimantId: string;
  otherId: string | null;
  otherName: string | null;
  weekNo: number;
  note: string | null;
  requestedAt: string;
  /** Outcome and when it happens. Before that moment the claim is pending. */
  outcome?: { status: ClaimStatus; at: string; declineReason?: "not_true" | "already_knew" };
}

interface Stored {
  clock: string;
  scenario: Scenario;
  auth: AuthState;
  /** After logging in: welcome screen (true) or straight into the app. */
  newUser: boolean;
  displayName: string;
  photoConsent: boolean;
  deleted: boolean;
  edits: CheckIn[];
  claims: StoredClaim[];
  blocked: string[];
  hiddenFeed: string[];
  /** Photos added in this session. Only the thumbnail is kept (sessionStorage is small) and used for both sizes. */
  uploads: { id: string; day: IsoDate; url: string; width: number; height: number }[];
  /** Days whose generated sample photo was deleted. */
  removedPhotoDays: IsoDate[];
  photosWiped: boolean;
  /** Beheer: labels and decisions on the sample free text claims. */
  labels: Record<string, { awardedAt: string; note: string | null }>;
  adminDecisions: Record<string, { status: ClaimStatus; note: string | null; at: string }>;
  orphansRemoved?: boolean;
}

function seedClaims(): StoredClaim[] {
  return [
    { id: "c1", claimantId: ME, otherId: "tom", otherName: null, weekNo: 1, note: "Samen gelopen na de kick-off.", requestedAt: ams("2027-01-03", "18:00"), outcome: { status: "confirmed", at: ams("2027-01-04", "08:10") } },
    { id: "c2", claimantId: ME, otherId: "lisa", otherName: null, weekNo: 2, note: "Koffie na de ochtendwandeling.", requestedAt: ams("2027-01-10", "19:00"), outcome: { status: "confirmed", at: ams("2027-01-12", "15:00") } },
    { id: "c3", claimantId: ME, otherId: "daan", otherName: null, weekNo: 3, note: null, requestedAt: ams("2027-01-17", "12:00"), outcome: { status: "confirmed", at: ams("2027-01-18", "09:00") } },
    { id: "c4", claimantId: ME, otherId: null, otherName: "Lotte (yogales)", weekNo: 4, note: "Kent de community via Mila.", requestedAt: ams("2027-01-24", "10:00"), outcome: { status: "admin_approved", at: ams("2027-01-25", "11:00") } },
    { id: "in1", claimantId: "noor", otherId: ME, otherName: null, weekNo: 2, note: "Samen gewandeld na de meetup.", requestedAt: ams("2027-01-11", "08:00") },
    { id: "in2", claimantId: "mila", otherId: ME, otherName: null, weekNo: 3, note: "Gesprek bij de bakker, bleek ook mee te doen.", requestedAt: ams("2027-01-16", "17:30") },
  ];
}

function fresh(): Stored {
  // Default: Tuesday 12 January 2027, 09:30 Amsterdam time. Yesterday is still open.
  return { clock: ams("2027-01-12", "09:30"), scenario: "on_track", auth: "ready", newUser: false, displayName: "Steffen", photoConsent: true, deleted: false, edits: [], claims: seedClaims(), blocked: [], hiddenFeed: [], uploads: [], removedPhotoDays: [], photosWiped: false, labels: {}, adminDecisions: {} };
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

const notes = [
  "Om 5:40 op, buiten nog donker.",
  "12.300 stappen, grotendeels langs het water.",
  "Eerste drie uur zonder telefoon. Rustiger hoofd.",
  null,
  "Soep gemaakt met alleen groente en zout.",
  null,
  "Zwaar vandaag, toch gedaan.",
  "Met z'n drieën gelopen.",
];

/** Small deterministic hash, so the fake feed looks the same on every reload. */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** A calm monochrome placeholder picture (no real photos in mock mode). */
function fakePhoto(seed: number, w: number, h: number): string {
  const g1 = 40 + (seed % 60);
  const g2 = 150 + ((seed >> 3) % 80);
  const cx = 20 + ((seed >> 5) % 60);
  const cy = 25 + ((seed >> 7) % 50);
  const r = 18 + ((seed >> 9) % 22);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 ${Math.round((100 * h) / w)}" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgb(${g2},${g2},${g2 - 4})"/><stop offset="1" stop-color="rgb(${g1},${g1},${g1})"/></linearGradient></defs><rect width="100" height="200" fill="url(#g)"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="rgb(${g2 + 20},${g2 + 20},${g2 + 16})" opacity=".55"/><rect y="70" width="100" height="130" fill="rgb(${g1 - 20},${g1 - 20},${g1 - 20})" opacity=".35"/></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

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

  function claimStatusAt(c: StoredClaim): ClaimStatus {
    const t = clock().getTime();
    if (c.outcome && t >= Date.parse(c.outcome.at)) return c.outcome.status;
    return effectiveClaimStatus({ weekNo: c.weekNo, status: "pending", requestedAt: c.requestedAt, asOtherParty: false }, clock(), mockConfig.claimExpiryHours, c.otherId === null);
  }
  const visibleClaims = () => state.claims.filter((c) => Date.parse(c.requestedAt) <= clock().getTime());

  /**
   * Generated history: every closed day complete (unless the scenario says otherwise).
   * Yesterday stays empty while it is still open, so the "gisteren kun je nog invullen" prompt shows in the morning.
   */
  function checkIns(): CheckIn[] {
    const t = today();
    const lastGenerated = addDays(t, now().minutes < mockConfig.graceMinutes ? -2 : -1);
    const generated: CheckIn[] = dateRange(mockConfig.startDate, lastGenerated)
      .filter((d) => d <= mockConfig.endDate)
      .map((day, i) => ({
        day,
        items: state.scenario === "label_lost" && day === "2027-01-05" ? { ...ALL, foods: false } : ALL,
        note: notes[i % notes.length],
        submittedAt: ams(day, "20:15"),
      }));
    const map = new Map(generated.map((c) => [c.day, c]));
    for (const e of state.edits) map.set(e.day, e);
    return [...map.values()].filter((c) => c.day <= t && !state.hiddenFeed.includes(`${ME}:${c.day}`));
  }

  function myClaimsForProgress(): MyClaim[] {
    return visibleClaims()
      .filter((c) => c.claimantId === ME || c.otherId === ME)
      .map((c) => {
        const s = claimStatusAt(c);
        // claimStatusAt already applied expiry; pass "pending" only when still pending.
        return { weekNo: c.weekNo, status: s, requestedAt: c.requestedAt, asOtherParty: c.claimantId !== ME };
      });
  }

  /** Other participants' check-ins, generated from a hash so they are stable. */
  function othersOn(day: IsoDate): FeedItem[] {
    return people
      .filter((p) => hash(p.id + day) % 10 < 7) // about 7 in 10 check in on a given day
      .map((p) => {
        const h = hash(p.id + day + "x");
        const items: DailyItems = { mornings: h % 9 !== 0, foods: h % 11 !== 0, hours: h % 13 !== 0, steps: h % 7 !== 0 };
        const photoCount = h % 3 === 0 ? 1 : 0;
        return {
          checkInId: `${p.id}:${day}`,
          userId: p.id,
          displayName: p.displayName,
          day,
          items,
          note: notes[h % notes.length],
          photos: Array.from({ length: photoCount }, (_, i) => {
            const portrait = h % 2 === 0;
            const [w, hh] = portrait ? [1200, 1600] : [1600, 1200];
            const src = fakePhoto(h + i, w, hh);
            return { id: `${p.id}:${day}:${i}`, thumbUrl: src, fullUrl: src, width: w, height: hh };
          }),
          isOwn: false,
        };
      })
      .filter((it) => !state.hiddenFeed.includes(it.checkInId));
  }

  /** My photos for a day: what was uploaded, or a stable sample photo on about half of the days. */
  function myPhotosOn(day: IsoDate): FeedPhoto[] {
    const up = state.uploads.filter((u) => u.day === day).map((u) => ({ id: u.id, thumbUrl: u.url, fullUrl: u.url, width: u.width, height: u.height }));
    if (up.length > 0) return up;
    // Sample photos only on earlier days, so today's check-in starts without one.
    if (day >= today() || state.photosWiped || state.removedPhotoDays.includes(day) || !checkIns().some((c) => c.day === day)) return [];
    const h = hash("me" + day);
    if (h % 2 !== 0) return [];
    const src = fakePhoto(h, 1600, 1200);
    return [{ id: `me:${day}`, thumbUrl: src, fullUrl: src, width: 1600, height: 1200 }];
  }

  const blobToDataUrl = (b: Blob) =>
    new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result as string);
      r.onerror = () => reject(new Error("photo_unreadable"));
      r.readAsDataURL(b);
    });

  // ----- Beheer sample data -----

  /** How each sample participant behaves, so the admin table shows every kind of status. */
  const personas: Record<string, { stopAfter?: IsoDate; partialOn?: IsoDate; joinedOn?: IsoDate; afterMidnight?: IsoDate[]; pendingWeek?: number }> = {
    sanne: { partialOn: "2027-01-05" },
    joris: { stopAfter: "2027-01-09" },
    yara: { joinedOn: "2027-01-04" },
    bas: { afterMidnight: ["2027-01-03", "2027-01-11"] },
    fleur: { pendingWeek: 2 },
  };

  function samplePerson(p: ParticipantRef): AdminParticipant {
    const persona = personas[p.id] ?? {};
    const t = today();
    const lastGenerated = addDays(t, now().minutes < mockConfig.graceMinutes ? -2 : -1);
    const joinedOn = persona.joinedOn ?? "2026-12-20";
    const days = dateRange(joinedOn > mockConfig.startDate ? joinedOn : mockConfig.startDate, lastGenerated).filter(
      (d) => d <= mockConfig.endDate && (!persona.stopAfter || d <= persona.stopAfter),
    );
    const ins: CheckIn[] = days.map((day) => ({
      day,
      items: day === persona.partialOn ? { ...ALL, foods: false } : ALL,
      note: null,
      submittedAt: ams(day, "21:00"),
    }));
    const claims: MyClaim[] = [];
    for (let w = 1; w <= mockConfig.commonPeopleWeeks; w++) {
      const at = ams(addDays(mockConfig.startDate, (w - 1) * 7 + 2), "12:00");
      if (Date.parse(at) > clock().getTime() || (persona.stopAfter && at.slice(0, 10) > persona.stopAfter)) continue;
      claims.push({ weekNo: w, status: w === persona.pendingWeek ? "pending" : "confirmed", requestedAt: w === persona.pendingWeek ? new Date(clock().getTime() - 3_600_000).toISOString() : at, asOtherParty: false });
    }
    const label = state.labels[p.id] ?? null;
    return {
      id: p.id,
      displayName: p.displayName,
      email: `${p.id}@voorbeeld.nl`,
      isAdmin: false,
      joinedOn,
      participant: true,
      progress: computeProgress({ config: mockConfig, now: clock(), checkIns: ins, claims, joinedOn, labelAwarded: !!label }),
      afterMidnightDays: (persona.afterMidnight ?? []).filter((d) => d <= lastGenerated),
      label,
    };
  }

  const sampleClaims: AdminClaim[] = [
    { id: "a1", weekNo: 2, claimantName: "Daan", otherName: "Kees (buurman)", isFreeText: true, note: "Samen de hond uitgelaten, kent de community via Noor.", status: "pending", declineReason: null, adminNote: null, requestedAt: ams("2027-01-10", "18:00"), respondedAt: null },
    { id: "a2", weekNo: 1, claimantName: "Bas", otherName: "Iris", isFreeText: false, note: null, status: "declined", declineReason: "not_true", adminNote: null, requestedAt: ams("2027-01-05", "20:00"), respondedAt: ams("2027-01-06", "09:00") },
    { id: "a3", weekNo: 3, claimantName: "Mila", otherName: "Henk (opa van Sanne)", isFreeText: true, note: null, status: "pending", declineReason: null, adminNote: null, requestedAt: ams("2027-01-17", "11:00"), respondedAt: null },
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

    async completeSignup(name: string, photos: boolean) {
      await sleep(500);
      const clean = name.trim();
      if (clean.length < 1 || clean.length > 40) throw new Error("invalid_name");
      state.displayName = clean;
      state.photoConsent = photos;
      state.auth = "ready";
      state.newUser = false;
      persist();
    },

    async getProfile(): Promise<Profile> {
      return { id: ME, displayName: state.displayName, isAdmin: true };
    },

    async getProgress() {
      await sleep(250);
      const p = computeProgress({ config: mockConfig, now: clock(), checkIns: checkIns(), claims: myClaimsForProgress(), joinedOn: mockConfig.startDate, labelAwarded: !!state.labels[ME] });
      if (!archived()) return p;
      // Like the database after the retention job: only the end result remains.
      return { ...p, days: [], weeks: [], yesterdayOpen: null, archived: true, weeksMet: p.weeks.filter((w) => w.state === "met").length };
    },

    async getCheckIn(day: IsoDate) {
      await sleep(120);
      return checkIns().find((c) => c.day === day) ?? null;
    },

    async submitCheckIn(day, items, note) {
      await sleep(500);
      // Same checks the database function submit_check_in does.
      const n = now();
      if (day < mockConfig.startDate || day > mockConfig.endDate) throw new Error("day_outside_challenge");
      if (day > n.date) throw new Error("day_in_future");
      if (!isDayOpen(day, n, mockConfig.graceMinutes)) throw new Error("day_closed");
      if (note && note.length > mockConfig.maxNoteLength) throw new Error("note_too_long");
      const saved: CheckIn = { day, items, note: note || null, submittedAt: clock().toISOString() };
      state.edits = [...state.edits.filter((e) => e.day !== day), saved];
      state.hiddenFeed = state.hiddenFeed.filter((h) => h !== `${ME}:${day}`);
      persist();
      return saved;
    },

    async getIncomingClaims(): Promise<IncomingClaim[]> {
      await sleep(100);
      return visibleClaims()
        .filter((c) => c.otherId === ME && claimStatusAt(c) === "pending" && !state.blocked.includes(c.claimantId))
        .map((c) => ({ id: c.id, claimantId: c.claimantId, claimantName: nameOf(c.claimantId), weekNo: c.weekNo, note: c.note, requestedAt: c.requestedAt }));
    },

    async getCounter(): Promise<ParticipantCounter> {
      const t = today();
      if (t < mockConfig.startDate) return { inRunning: 47, total: 47 };
      const dropped = Math.min(19, Math.floor((Date.parse(t) - Date.parse(mockConfig.startDate)) / 86_400_000 / 1.6));
      return { inRunning: 47 - dropped, total: 47 };
    },

    // ----- Week -----

    async getMyClaims(): Promise<ClaimView[]> {
      await sleep(150);
      return visibleClaims()
        .filter((c) => c.claimantId === ME)
        .sort((a, b) => a.weekNo - b.weekNo || a.requestedAt.localeCompare(b.requestedAt))
        .map((c) => {
          const status = claimStatusAt(c);
          return {
            id: c.id,
            weekNo: c.weekNo,
            otherName: c.otherId ? nameOf(c.otherId) : c.otherName!,
            isFreeText: !c.otherId,
            note: c.note,
            status,
            declineReason: status === "declined" ? (c.outcome?.declineReason ?? null) : null,
            requestedAt: c.requestedAt,
          };
        });
    },

    async searchParticipants(query: string) {
      await sleep(80);
      const q = query.trim().toLowerCase();
      return people.filter((p) => !q || p.displayName.toLowerCase().includes(q)).slice(0, 8);
    },

    async createClaim(weekNo, other, note) {
      await sleep(400);
      // Same checks as create_claim in the database.
      const t = today();
      const ws = addDays(mockConfig.startDate, (weekNo - 1) * 7);
      if (weekNo < 1 || weekNo > mockConfig.commonPeopleWeeks) throw new Error("invalid_week");
      if (t < ws || t > addDays(ws, 6)) throw new Error("week_not_open");
      if (visibleClaims().filter((c) => c.claimantId === ME && c.weekNo === weekNo).length >= mockConfig.maxClaimsPerWeek) throw new Error("claim_limit_week");
      if ("userId" in other) {
        if (other.userId === ME) throw new Error("cannot_claim_self");
        const pairUsed = visibleClaims().some(
          (c) => ((c.claimantId === ME && c.otherId === other.userId) || (c.claimantId === other.userId && c.otherId === ME)) && ["pending", "confirmed", "declined"].includes(claimStatusAt(c)),
        );
        if (pairUsed) throw new Error("claim_not_possible");
      }
      const id = `new-${Date.now()}`;
      state.claims.push({
        id,
        claimantId: ME,
        otherId: "userId" in other ? other.userId : null,
        otherName: "name" in other ? other.name.trim() : null,
        weekNo,
        note: note?.trim() || null,
        requestedAt: clock().toISOString(),
        // In mock mode the other person "answers" after 3 hours, so you can see it change with +1u.
        outcome: "userId" in other ? { status: "confirmed", at: new Date(clock().getTime() + 3 * 3_600_000).toISOString() } : undefined,
      });
      persist();
    },

    async respondToClaim(claimId: string, decision: ClaimDecision) {
      await sleep(350);
      const c = state.claims.find((x) => x.id === claimId);
      if (!c || c.otherId !== ME) throw new Error("not_allowed");
      if (claimStatusAt(c) !== "pending") throw new Error("claim_not_open");
      c.outcome = decision === "confirm"
        ? { status: "confirmed", at: clock().toISOString() }
        : { status: "declined", at: clock().toISOString(), declineReason: decision };
      persist();
    },

    async blockClaimant(userId: string) {
      await sleep(200);
      if (!state.blocked.includes(userId)) state.blocked.push(userId);
      persist();
    },

    // ----- Photos -----

    async getPhotoConsent() {
      return state.photoConsent;
    },

    async getDayPhotos(day: IsoDate) {
      await sleep(150);
      return myPhotosOn(day);
    },

    async addPhoto(day: IsoDate, photo: PreparedPhoto) {
      await sleep(700);
      if (!state.photoConsent) throw new Error("photo_not_allowed");
      if (!isDayOpen(day, now(), mockConfig.graceMinutes)) throw new Error("day_closed");
      if (!checkIns().some((c) => c.day === day)) throw new Error("no_check_in");
      if (myPhotosOn(day).length >= mockConfig.photosPerDayMax) throw new Error("photo_not_allowed");
      state.uploads.push({ id: `up:${Date.now()}`, day, url: await blobToDataUrl(photo.thumb), width: photo.width, height: photo.height });
      persist();
    },

    async deletePhoto(photoId: string) {
      await sleep(250);
      if (photoId.startsWith("me:")) state.removedPhotoDays.push(photoId.slice(3));
      state.uploads = state.uploads.filter((u) => u.id !== photoId);
      persist();
    },

    // ----- Feed -----

    async getFeed(cursor: string | null): Promise<FeedPage> {
      await sleep(300);
      const t = today();
      if (archived()) return { items: [], next: null };
      const newest = cursor ?? (t > mockConfig.endDate ? mockConfig.endDate : t);
      if (newest < mockConfig.startDate) return { items: [], next: null };
      const days = dateRange(addDays(newest, -2), newest).filter((d) => d >= mockConfig.startDate).reverse();
      const mine = checkIns();
      const items: FeedItem[] = [];
      for (const day of days) {
        const own = mine.find((c) => c.day === day);
        if (own) {
          items.push({
            checkInId: `${ME}:${day}`, userId: ME, displayName: state.displayName, day, items: own.items, note: own.note, isOwn: true,
            photos: myPhotosOn(day),
          });
        }
        const others = othersOn(day);
        // Today: only those who already checked in by now (roughly after 07:00).
        items.push(...(day === t ? others.filter((_, i) => i * 90 + 7 * 60 < now().minutes) : others));
      }
      const oldest = days[days.length - 1];
      return { items, next: oldest > mockConfig.startDate ? addDays(oldest, -1) : null };
    },

    async deleteCheckIn(checkInId: string) {
      await sleep(250);
      if (!checkInId.startsWith(`${ME}:`)) throw new Error("not_allowed");
      state.hiddenFeed.push(checkInId);
      state.edits = state.edits.filter((e) => `${ME}:${e.day}` !== checkInId);
      persist();
    },

    // ----- Ik -----

    async getMyData(): Promise<MyData> {
      await sleep(150);
      const consents = [
        { kind: "participation" as const, policyVersion: "placeholder-2026-12", acceptedAt: ams("2026-12-28", "20:04"), withdrawnAt: null },
        { kind: "photos" as const, policyVersion: "placeholder-2026-12", acceptedAt: ams("2026-12-28", "20:04"), withdrawnAt: state.photoConsent ? null : clock().toISOString() },
      ];
      return {
        profile: { id: ME, displayName: state.displayName, isAdmin: true },
        email: "jij@voorbeeld.nl",
        joinedOn: "2026-12-28",
        consents,
        checkIns: checkIns().length,
        photos: checkIns().reduce((n, c) => n + myPhotosOn(c.day).length, 0),
        claims: visibleClaims().filter((c) => c.claimantId === ME).length,
      };
    },

    async updateDisplayName(name: string) {
      await sleep(250);
      const n = name.trim();
      if (n.length < 1 || n.length > 40) throw new Error("invalid_name");
      state.displayName = n;
      persist();
    },

    async setPhotoConsent(on: boolean) {
      await sleep(250);
      state.photoConsent = on;
      persist();
    },

    async deleteMyPhotos() {
      await sleep(400);
      state.photosWiped = true;
      state.uploads = [];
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
        progress: computeProgress({ config: mockConfig, now: clock(), checkIns: checkIns(), claims: myClaimsForProgress(), joinedOn: mockConfig.startDate, labelAwarded: !!meLabel }),
        afterMidnightDays: [],
        label: meLabel,
      };
      return [mine, ...people.map(samplePerson)].sort((a, b) => a.displayName.localeCompare(b.displayName, "nl"));
    },

    async adminClaims() {
      await sleep(250);
      const t = clock().getTime();
      const others = sampleClaims
        .filter((c) => Date.parse(c.requestedAt) <= t)
        .map((c) => {
          const d = state.adminDecisions[c.id];
          return d ? { ...c, status: d.status, adminNote: d.note, respondedAt: d.at } : c;
        });
      const mine: AdminClaim[] = visibleClaims()
        .filter((c) => c.claimantId === ME && c.otherId === null)
        .map((c) => ({
          id: c.id, weekNo: c.weekNo, claimantName: state.displayName, otherName: c.otherName ?? "", isFreeText: true, note: c.note,
          status: claimStatusAt(c), declineReason: null, adminNote: null, requestedAt: c.requestedAt,
          respondedAt: c.outcome && Date.parse(c.outcome.at) <= t ? c.outcome.at : null,
        }));
      return [...others, ...mine].sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
    },

    async adminDecideClaim(claimId: string, approve: boolean, note: string | null) {
      await sleep(300);
      const status: ClaimStatus = approve ? "admin_approved" : "admin_rejected";
      const at = clock().toISOString();
      const own = state.claims.find((c) => c.id === claimId);
      if (own) {
        if (own.otherId !== null) throw new Error("not_free_text");
        if (claimStatusAt(own) !== "pending") throw new Error("claim_not_open");
        own.outcome = { status, at };
      } else {
        const c = sampleClaims.find((x) => x.id === claimId);
        if (!c || !c.isFreeText) throw new Error("not_free_text");
        if (state.adminDecisions[claimId]) throw new Error("claim_not_open");
        state.adminDecisions[claimId] = { status, note: note?.trim() || null, at };
      }
      persist();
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

    async adminCleanupStatus(): Promise<AdminCleanup> {
      await sleep(250);
      const done = archived();
      return {
        deleteFrom: mockConfig.retentionDate,
        deletedAt: done ? ams(mockConfig.retentionDate, "00:05") : null,
        orphanedFiles: done && !state.orphansRemoved
          ? people.flatMap((p) => [`${p.id}/2027-01-05/a.jpg`, `${p.id}/2027-01-05/a.thumb.jpg`])
          : [],
      };
    },

    async adminRemoveOrphanedFiles(paths: string[]) {
      await sleep(600);
      state.orphansRemoved = true;
      persist();
      return paths.length;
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
