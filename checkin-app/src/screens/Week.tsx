import { useState } from "preact/hooks";
import { useBackend } from "../backend";
import { useAsync } from "../lib/useAsync";
import { ErrorState, TodaySkeleton } from "../components/States";
import { formatShort, t } from "../strings";
import type { WorkoutWeek } from "../backend/types";

/** The weekly goal: common workouts, 5 trainings in each of the four weeks. */
export function Week({ refreshKey }: { refreshKey: number }) {
  const backend = useBackend();
  const [retry, setRetry] = useState(0);

  const data = useAsync(async () => {
    const [config, progress] = await Promise.all([backend.getConfig(), backend.getProgress()]);
    return { config, progress };
  }, [refreshKey, retry]);

  if (!data.data) {
    return data.status === "error" ? <ErrorState onRetry={() => setRetry((n) => n + 1)} /> : <TodaySkeleton />;
  }
  const { config, progress } = data.data;
  const today = progress.now.date;
  const current = progress.workouts.find((w) => w.start <= today && today <= w.end);

  return (
    <div class="screen week" aria-busy={data.status === "loading"}>
      <header class="page-head band">
        <p class="lbl">{current ? t.week.range(formatShort(current.start), formatShort(current.end)) : t.week.kicker}</p>
        <h1 class="disp page-title">{current ? t.week.title(current.weekNo) : t.week.titleNone}</h1>
        <p class="page-sub">{t.week.sub(config.workoutsPerWeek)}</p>
      </header>

      {progress.archived && <p class="state-text">{t.archive.weekClosed}</p>}

      {progress.workouts.length > 0 && (
        <section class="weeks" aria-label="Weken">
          {progress.workouts.map((w) => (
            <WeekCard key={w.weekNo} week={w} isCurrent={w === current} />
          ))}
          <p class="muted small">{t.week.lastDays}</p>
        </section>
      )}
    </div>
  );
}

function WeekCard({ week, isCurrent }: { week: WorkoutWeek; isCurrent: boolean }) {
  return (
    <article class={`card week-card week-card-${week.state}${isCurrent ? " week-card-current" : ""}`} aria-labelledby={`wk-${week.weekNo}`}>
      <div class="week-card-head">
        <div>
          <h2 id={`wk-${week.weekNo}`} class="week-card-title">
            {t.week.title(week.weekNo)}
          </h2>
          <span class="muted small">{t.week.range(formatShort(week.start), formatShort(week.end))}</span>
        </div>
        <span class={`state-chip state-${week.state}`}>{t.week.state[week.state]}</span>
      </div>

      {week.state !== "future" && (
        <dl class="week-data">
          <div>
            <dt class="lbl">{t.week.dataWorkouts}</dt>
            <dd>{t.week.workoutsValue(week.count, week.target)}</dd>
          </div>
        </dl>
      )}
    </article>
  );
}
