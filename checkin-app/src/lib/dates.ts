// Calendar logic in the challenge timezone (Europe/Amsterdam).
// The database is the source of truth; this mirrors it for display and for the mock backend.
// Dates are ISO strings (yyyy-mm-dd) so they never shift with the device timezone.

export type IsoDate = string;

export interface LocalNow {
  date: IsoDate;
  /** Minutes since local midnight. */
  minutes: number;
}

const partsCache = new Map<string, Intl.DateTimeFormat>();

export function localNow(now: Date, timeZone: string): LocalNow {
  let fmt = partsCache.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    partsCache.set(timeZone, fmt);
  }
  const p = Object.fromEntries(fmt.formatToParts(now).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
}

export function addDays(date: IsoDate, n: number): IsoDate {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** b minus a, in whole days. */
export function daysBetween(a: IsoDate, b: IsoDate): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

export function dateRange(start: IsoDate, end: IsoDate): IsoDate[] {
  const out: IsoDate[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
  return out;
}

/**
 * A day can be filled in on the day itself until 24:00, and the next day until the grace time (24:00 = the whole next day).
 * After that it is closed.
 */
export function isDayOpen(day: IsoDate, now: LocalNow, graceMinutes: number): boolean {
  if (day === now.date) return true;
  return addDays(day, 1) === now.date && now.minutes < graceMinutes;
}

/** True once the grace limit of `day` has passed. */
export function isDayClosed(day: IsoDate, now: LocalNow, graceMinutes: number): boolean {
  if (day >= now.date) return false;
  if (addDays(day, 1) === now.date) return now.minutes >= graceMinutes;
  return true;
}

export function formatMinutes(m: number): string {
  if (m >= 24 * 60) return "23:59"; // grace 24:00 = until the end of the day
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}
