import { t } from "../strings";
import type { DayProgress, Progress, WorkoutWeek } from "../backend/types";


const weekdayNames = ["zo", "ma", "di", "wo", "do", "vr", "za"];
/** Weekday header starting at the first day of the challenge (2 January 2027 is a Saturday). */
const weekdayShort = (firstDay: string) => {
  const start = new Date(`${firstDay}T12:00:00Z`).getUTCDay();
  return Array.from({ length: 7 }, (_, i) => weekdayNames[(start + i) % 7]);
};
/** Day of the month for an ISO date (yyyy-mm-dd). */
const dayOfMonth = (iso: string) => Number(iso.slice(8, 10));

function cellLabel(d: DayProgress): string {
  const parts = [`${dayOfMonth(d.day)} januari`];
  if (d.isToday) parts.push(t.strip.cell.today);
  switch (d.state) {
    case "complete":
      parts.push(t.strip.cell.complete);
      break;
    case "partial":
      parts.push(t.strip.cell.partial);
      break;
    case "open":
      parts.push(t.strip.cell.open);
      break;
    case "missed":
      parts.push(d.missedReason === "partial" ? t.strip.cell.missedPartial : t.strip.cell.missedEmpty);
      break;
    case "future":
      parts.push(t.strip.cell.future);
      break;
  }
  if (d.workout) parts.push(t.strip.cell.workout);
  return parts.join(", ");
}

/** One cell per challenge day, one row per week (rows start on the weekday of the first day). */
export function DayStrip({ p }: { p: Progress }) {
  const rows: { workouts?: WorkoutWeek; days: DayProgress[] }[] = [];
  for (let i = 0; i < p.days.length; i += 7) {
    rows.push({ workouts: p.workouts[i / 7], days: p.days.slice(i, i + 7) });
  }
  // The last row (30 and 31 January) has no weekly goal; only say so when there are weekly goals at all.
  const hasGoals = p.workouts.length > 0;

  return (
    <section class="card strip" aria-labelledby="strip-title">
      <div class="section-head">
        <h2 id="strip-title" class="lbl">
          {t.strip.complete(p.completeDays, p.days.length)}
        </h2>
      </div>
      <div class="strip-grid" role="list">
        <div class="strip-row strip-head" aria-hidden="true">
          {weekdayShort(p.days[0]?.day ?? "2027-01-02").map((w) => (
            <span key={w}>{w}</span>
          ))}
          <span />
        </div>
        {rows.map((row, r) => (
          <div class="strip-row" role="listitem" key={r}>
            {Array.from({ length: 7 }, (_, i) => {
              const d = row.days[i];
              if (!d) return <span key={i} class="cell cell-none" aria-hidden="true" />;
              return (
                <span
                  key={d.day}
                  class={`cell cell-${d.state}${d.missedReason ? ` cell-missed-${d.missedReason}` : ""}${d.isToday ? " cell-today" : ""}${d.workout ? " cell-workout" : ""}`}
                  aria-label={cellLabel(d)}
                  role="img"
                >
                  {dayOfMonth(d.day)}
                </span>
              );
            })}
            <span class="week-state">
              <span class="sr-only">{row.workouts ? t.strip.week(row.workouts.weekNo) : t.strip.lastDays}: </span>
              {row.workouts ? (
                row.workouts.state !== "future" && (
                  <span class={`ws-line week-${row.workouts.state}`}>
                    <span class="ws-key">{t.strip.workouts}</span>{" "}
                    {t.strip.workoutCount(row.workouts.count, row.workouts.target)}
                  </span>
                )
              ) : (
                hasGoals && <span class="ws-line week-none">{t.strip.weekState.none}</span>
              )}
            </span>
          </div>
        ))}
      </div>
      <ul class="legend" aria-label="Legenda">
        <li><span class="cell cell-complete sw" />{t.strip.legendComplete}</li>
        <li><span class="cell cell-partial sw" />{t.strip.legendPartial}</li>
        <li><span class="cell cell-missed sw" />{t.strip.legendMissed}</li>
        <li><span class="cell cell-open cell-today sw" />{t.strip.legendToday}</li>
        <li><span class="cell cell-future sw" />{t.strip.legendFuture}</li>
        <li><span class="cell cell-future cell-workout sw" />{t.strip.legendWorkout}</li>
      </ul>
    </section>
  );
}
