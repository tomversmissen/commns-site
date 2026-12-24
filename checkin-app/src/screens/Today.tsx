import { useState } from "preact/hooks";
import { useBackend } from "../backend";
import { useAsync } from "../lib/useAsync";
import { addDays, type IsoDate } from "../lib/dates";
import { ProgressHero } from "../components/ProgressHero";
import { DayStrip } from "../components/DayStrip";
import { CheckInForm } from "../components/CheckInForm";
import { ErrorState, TodaySkeleton } from "../components/States";
import { dayLines, habitOrder, rules, t, formatDate, formatDay } from "../strings";

export function Today({ refreshKey }: { refreshKey: number }) {
  const backend = useBackend();
  const [saves, setSaves] = useState(0);
  const [target, setTarget] = useState<"today" | "yesterday">("today");
  const [retry, setRetry] = useState(0);

  const data = useAsync(async () => {
    const [config, progress, incoming, counter] = await Promise.all([
      backend.getConfig(),
      backend.getProgress(),
      backend.getIncomingClaims(),
      backend.getCounter(),
    ]);
    const today = progress.now.date;
    const inWindow = today >= config.startDate && today <= config.endDate;
    const yesterday = addDays(today, -1);
    const [todayCheckIn, yesterdayCheckIn] = await Promise.all([
      inWindow ? backend.getCheckIn(today) : Promise.resolve(null),
      progress.yesterdayOpen ? backend.getCheckIn(yesterday) : Promise.resolve(null),
    ]);
    return { config, progress, incoming, counter, today, inWindow, yesterday, todayCheckIn, yesterdayCheckIn };
  }, [refreshKey, saves, retry]);

  if (!data.data) {
    return data.status === "error" ? <ErrorState onRetry={() => setRetry((n) => n + 1)} /> : <TodaySkeleton />;
  }

  const d = data.data;
  const p = d.progress;
  const showYesterday = target === "yesterday" && p.yesterdayOpen;
  const formDay: IsoDate | null = showYesterday ? d.yesterday : d.inWindow ? d.today : null;

  return (
    <div class="screen today" aria-busy={data.status === "loading"}>
      <ProgressHero p={p} />

      {p.dayNo >= 1 && p.dayNo <= p.totalDays && dayLines[p.dayNo - 1] && (
        <p class="day-line" aria-label={t.dayLine(p.dayNo)}>
          {dayLines[p.dayNo - 1]}
        </p>
      )}

      {d.incoming.length > 0 && (
        <a class="notice" href="#/week">
          <span>
            <b>{t.confirmations.waiting(d.incoming.length)}</b>
            <span class="notice-sub">{d.incoming.map((c) => t.confirmations.from(c.claimantName, c.weekNo)).join(" · ")}</span>
          </span>
          <span class="notice-cta">{t.confirmations.open} →</span>
        </a>
      )}

      {p.yesterdayOpen && !showYesterday && (
        <div class="prompt">
          <p>{t.yesterday.prompt}</p>
          <button type="button" class="btn-ghost" onClick={() => setTarget("yesterday")}>
            {t.yesterday.button}
          </button>
        </div>
      )}

      {formDay && (
        <div class="form-wrap">
          <div class="form-meta">
            <span class="muted">{formatDay(formDay)}</span>
            {showYesterday && (
              <button type="button" class="link" onClick={() => setTarget("today")}>
                {t.yesterday.back}
              </button>
            )}
          </div>
          <CheckInForm
            key={formDay}
            config={d.config}
            day={formDay}
            which={showYesterday ? "yesterday" : "today"}
            existing={showYesterday ? d.yesterdayCheckIn : d.todayCheckIn}
            workoutWeek={p.workouts.find((w) => w.start <= formDay && formDay <= w.end) ?? null}
            onSaved={() => {
              setSaves((n) => n + 1);
              if (showYesterday) setTarget("today");
            }}
          />
        </div>
      )}

      {p.status === "not_started" && (
        <section class="card rules-intro" aria-labelledby="rules-title">
          <h2 id="rules-title" class="lbl">
            {t.rulesIntro.title}
          </h2>
          <dl>
            {habitOrder.map((k) => (
              <div key={k}>
                <dt>{rules[k].name}</dt>
                <dd>{rules[k].short}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {p.archived && (
        <section class="card stack" aria-labelledby="archive-title">
          <h2 id="archive-title" class="lbl">{t.archive.title}</h2>
          <p class="small">{t.archive.weeks(p.weeksMet ?? 0, d.config.commonPeopleWeeks)}</p>
          {d.config.workoutsPerWeek > 0 && (
            <p class="small">{t.archive.workoutWeeks(p.workoutWeeksMet ?? 0, d.config.commonPeopleWeeks)}</p>
          )}
          <p class="muted small">{t.archive.body(formatDate(`${d.config.retentionDate}T12:00:00Z`))}</p>
        </section>
      )}

      {p.status !== "not_started" && !p.archived && <DayStrip p={p} />}

      <section class="counter-block" aria-label="Deelnemers">
        <p class="counter-line disp">{t.counter.line(d.counter.inRunning, d.counter.total)}</p>
        <p class="muted small">{t.counter.explain}</p>
      </section>
    </div>
  );
}
