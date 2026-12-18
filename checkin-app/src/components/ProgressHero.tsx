import { useEffect, useState } from "preact/hooks";
import { t } from "../strings";
import type { Progress } from "../backend/types";

/** The big progress block at the top of Vandaag: "nog X dagen tot pre-launch member" plus the slider. */
export function ProgressHero({ p }: { p: Progress }) {
  let kicker = p.dayNo >= 1 && p.dayNo <= p.totalDays ? t.progress.dayOf(p.dayNo, p.totalDays) : t.challenge;
  let big: string;
  let small: string;
  let showSlider = true;

  if (p.labelAwarded) {
    big = t.progress.awardedBig;
    small = t.progress.awardedSmall;
  } else {
    switch (p.status) {
      case "not_started":
        big = t.progress.startsIn(p.daysUntilStart);
        small = t.progress.startsOn;
        break;
      case "on_track":
        if (p.dayNo > p.totalDays) {
          // 1 February before 12:00: the challenge is over, but the last day can still be filled in.
          big = t.progress.lastDayOpenBig;
          small = t.progress.lastDayOpenSmall;
        } else {
          big = t.progress.daysLeftBig(p.daysLeft);
          small = t.progress.daysLeftSmall;
        }
        break;
      case "label_lost":
        big = p.dayNo > p.totalDays ? t.progress.endedLostBig : t.progress.lostBig;
        small = p.dayNo > p.totalDays ? t.progress.endedLostSmall : t.progress.lostSmall;
        showSlider = false;
        break;
      case "provisionally_eligible":
        big = t.progress.finishedEligibleBig;
        small = t.progress.provisionalSmall;
        break;
      case "finished_eligible":
        big = t.progress.finishedEligibleBig;
        small = t.progress.finishedEligibleSmall;
        break;
    }
  }

  return (
    <section class="hero" aria-labelledby="hero-big">
      <p class="lbl">{kicker}</p>
      <h1 id="hero-big" class={`hero-big disp ${p.status === "not_started" && !p.labelAwarded ? "hero-big-quiet" : ""}`}>
        {big}
      </h1>
      <p class="hero-small">{small}</p>
      {showSlider && <Slider done={p.completeDays} total={p.totalDays} />}
      <p class="hero-count">{t.progress.completeCount(p.completeDays, p.totalDays)}</p>
    </section>
  );
}

function Slider({ done, total }: { done: number; total: number }) {
  // Start at 0 and grow to the real value, so the fill animates on load (instant with reduced motion).
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(done));
    return () => cancelAnimationFrame(id);
  }, [done]);
  const pct = (shown / total) * 100;
  return (
    <div
      class="slider"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={done}
      aria-label={t.progress.sliderLabel(done, total)}
    >
      <div class="slider-fill" style={{ width: `${pct}%` }} />
      <div class="slider-knob" style={{ left: `${pct}%` }} />
    </div>
  );
}
