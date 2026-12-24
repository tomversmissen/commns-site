import type { AdminFeedback, AdminParticipant, FeedbackKind } from "../backend/types";

/** Counts for one row of the admin table. */
export function adminStats(p: AdminParticipant) {
  const days = p.progress.days;
  const elapsed = days.filter((d) => d.state !== "future").length;
  const missed = days.filter((d) => d.state === "missed").length;
  const archived = p.progress.archived;
  const weeksMet = archived ? p.progress.weeksMet ?? 0 : p.progress.weeks.filter((w) => w.state === "met").length;
  const workoutWeeksMet = archived ? p.progress.workoutWeeksMet ?? 0 : p.progress.workouts.filter((w) => w.state === "met").length;
  return { elapsed, missed, weeksMet, workoutWeeksMet, complete: p.progress.completeDays };
}

/** Quotes a CSV field and neutralises spreadsheet formulas (a name starting with = is shown as text). */
export function csvField(v: string | number): string {
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export function toCsv(people: AdminParticipant[], weeks: number): string {
  const head = ["naam", "e-mail", "doet mee", "status", "dagen compleet", "dagen verstreken", "gemist", `weken common people (van ${weeks})`, `weken common workouts (van ${weeks})`, "na middernacht", "label sinds", "label notitie"];
  const rows = people.map((p) => {
    const s = adminStats(p);
    return [
      p.displayName, p.email ?? "", p.participant ? "ja" : "nee", p.progress.status, s.complete, s.elapsed, s.missed, s.weeksMet, s.workoutWeeksMet,
      p.afterMidnightDays.join(" "), p.label?.awardedAt.slice(0, 10) ?? "", p.label?.note ?? "",
    ];
  });
  return toRows([head, ...rows]);
}

/** Feedback without names, so it can be kept and used for content. */
export function feedbackCsv(feedback: AdminFeedback[], kinds: Record<FeedbackKind, string>): string {
  return toRows([["soort", "datum", "tekst"], ...feedback.map((f) => [kinds[f.kind], f.createdAt.slice(0, 10), f.body])]);
}

const toRows = (rows: (string | number)[][]) => rows.map((r) => r.map(csvField).join(";")).join("\r\n");
