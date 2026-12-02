import { t } from "../strings";
import type { DayProgress, Progress, WeekProgress } from "../backend/types";


const weekdayShort = ["vr", "za", "zo", "ma", "di", "wo", "do"]; // 1 January 2027 is a Friday

function cellLabel(d: DayProgress): string {
  const parts = [`${d.dayNo} januari`];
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
  return parts.join(", ");
}

/** 31 cells, one row per common people week (the challenge starts on a Friday, so rows are Friday to Thursday). */
export function DayStrip({ p }: { p: Progress }) {
  const rows: { week?: WeekProgress; days: DayProgress[] }[] = [];
  for (let i = 0; i < p.days.length; i += 7) {
    rows.push({ week: p.weeks[i / 7], days: p.days.slice(i, i + 7) });
  }

  return (
    <section class="strip" aria-labelledby="strip-title">
      <div class="section-head">
        <h2 id="strip-title" class="lbl">
          {t.strip.title}
        </h2>
        <span class="lbl muted">common people</span>
      </div>
      <div class="strip-grid" role="list">
        <div class="strip-row strip-head" aria-hidden="true">
          {weekdayShort.map((w) => (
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
                  class={`cell cell-${d.state}${d.missedReason ? ` cell-missed-${d.missedReason}` : ""}${d.isToday ? " cell-today" : ""}`}
                  aria-label={cellLabel(d)}
                  role="img"
                >
                  {d.dayNo}
                </span>
              );
            })}
            <span class={`week-state week-${row.week?.state ?? "none"}`}>
              <span class="sr-only">{row.week ? t.strip.week(row.week.weekNo) : t.strip.lastDays}: </span>
              {row.week ? t.strip.weekState[row.week.state] : t.strip.weekState.none}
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
      </ul>
    </section>
  );
}
