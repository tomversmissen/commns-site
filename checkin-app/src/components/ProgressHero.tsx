import { useEffect, useState } from "preact/hooks";
import { dayLines, t } from "../strings";
import type { Progress } from "../backend/types";
import mark from "../assets/commns-beeldmerk.svg?raw";

/**
 * The black area at the top of Vandaag (brand style variant A, approved by Steffen on 24 December 2026):
 * the line of the day as the big element, below it a thin bar with the commns mark running along.
 * The bar follows the day of the challenge (1 to 30), not the number of complete days, so everyone
 * reaches the finish. The complete days are shown in the day overview.
 */
export function ProgressHero({ p }: { p: Progress }) {
  const inWindow = p.dayNo >= 1 && p.dayNo <= p.totalDays;
  const day = p.status === "not_started" && !inWindow ? 0 : Math.min(Math.max(p.dayNo, 1), p.totalDays);
  let statement = inWindow ? dayLines[p.dayNo - 1] : "";
  let small: string;
  let note: string | null = null;

  if (p.labelAwarded) {
    statement = t.progress.statementAwarded;
    small = t.progress.awardedSmall;
  } else if (p.status === "not_started") {
    statement = t.progress.statementStart;
    small = t.progress.startsInSmall(p.daysUntilStart);
  } else if (inWindow) {
    if (p.status === "label_lost") {
      small = t.progress.dayLost(p.dayNo, p.totalDays);
      note = t.progress.lostSmall;
    } else if (p.status === "on_track") {
      small = t.progress.dayLeft(p.dayNo, p.totalDays, p.daysLeft);
    } else {
      small = t.progress.dayOnly(p.dayNo, p.totalDays);
    }
  } else {
    // After 31 January.
    switch (p.status) {
      case "label_lost":
        statement = t.progress.statementEnded;
        small = t.progress.endedLostSmall;
        break;
      case "provisionally_eligible":
        statement = t.progress.statementDone;
        small = t.progress.provisionalSmall;
        break;
      case "finished_eligible":
        statement = t.progress.statementDone;
        small = t.progress.finishedEligibleSmall;
        break;
      default:
        statement = t.progress.statementLastDay;
        small = t.progress.lastDayOpenSmall;
    }
  }

  return (
    <section class="band today-band" aria-labelledby="today-title">
      <h1 id="today-title" class="sr-only">
        {t.nav.today}
      </h1>
      <p class={`statement${statement.length > 45 ? " statement-long" : ""}`}>
        {inWindow && !p.labelAwarded && <span class="sr-only">{t.dayLine(p.dayNo)}: </span>}
        {statement}
      </p>
      <Runner day={day} total={p.totalDays} />
      <p class="band-small">{small}</p>
      {note && <p class="band-note">{note}</p>}
    </section>
  );
}

const MARK = 36; // px, width of the running mark

function Runner({ day, total }: { day: number; total: number }) {
  // Start at the left and move to the real day, so the mark slides in on load (instant with reduced motion).
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(day));
    return () => cancelAnimationFrame(id);
  }, [day]);
  const f = shown <= 1 ? 0 : (shown - 1) / (total - 1);
  const left = `calc(${f} * (100% - ${MARK}px))`;
  const fill = shown < 1 ? "0px" : shown >= total ? "100%" : `calc(${f} * (100% - ${MARK}px) + ${MARK / 2}px)`;
  return (
    <div class="runner" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={day} aria-label={t.progress.sliderLabel(day, total)}>
      <span class="runner-mark" style={{ left }} dangerouslySetInnerHTML={{ __html: mark }} />
      <span class="runner-track">
        <span class="runner-fill" style={{ width: fill }} />
      </span>
    </div>
  );
}
