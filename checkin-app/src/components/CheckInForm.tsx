import { useEffect, useRef, useState } from "preact/hooks";
import { dailyRuleOrder, rules, t, type DailyRuleKey } from "../strings";
import { useBackend } from "../backend";
import { allMet } from "../lib/progress";
import type { CheckIn, CheckInItems, ChallengeConfig, WorkoutWeek } from "../backend/types";
import type { IsoDate } from "../lib/dates";
import { formatMinutes } from "../lib/dates";

const NONE: CheckInItems = { mornings: false, foods: false, hours: false, steps: false, workout: false };

interface Props {
  config: ChallengeConfig;
  day: IsoDate;
  which: "today" | "yesterday";
  existing: CheckIn | null;
  /** The common workouts week this day belongs to (none on 30 and 31 January). */
  workoutWeek: WorkoutWeek | null;
  onSaved: (c: CheckIn) => void;
}

export function CheckInForm({ config, day, which, existing, workoutWeek, onSaved }: Props) {
  const backend = useBackend();
  const [editing, setEditing] = useState(!existing);
  const [items, setItems] = useState<CheckInItems>({ ...NONE, ...existing?.items });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const doneRef = useRef<HTMLDivElement>(null);
  const submitting = useRef(false); // guards against double taps

  useEffect(() => {
    setEditing(!existing);
    setItems({ ...NONE, ...existing?.items });
    setError(null);
  }, [day, existing?.submittedAt]);

  const editUntil = `${which === "today" ? "morgen" : "vandaag"} ${formatMinutes(config.graceMinutes)}`;
  const title = which === "today" ? t.form.titleToday : t.form.titleYesterday;
  const all = dailyRuleOrder.every((k) => items[k]);
  // The week count as it would be after saving (the progress only knows what is saved).
  const savedWorkout = existing?.items.workout === true;
  const count = (shown: boolean) => (workoutWeek ? workoutWeek.count - (savedWorkout ? 1 : 0) + (shown ? 1 : 0) : 0);
  const workoutLine = (shown: boolean) => {
    if (!workoutWeek) return t.form.workoutNone;
    const n = count(shown);
    return n >= workoutWeek.target ? t.form.workoutMet(n, workoutWeek.target) : t.form.workoutCount(n, workoutWeek.target);
  };

  async function submit(e: Event) {
    e.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setSaving(true);
    setError(null);
    try {
      const saved = await backend.submitCheckIn(day, { ...items, workout: workoutWeek ? items.workout : false });
      setEditing(false);
      onSaved(saved);
      requestAnimationFrame(() => doneRef.current?.focus());
    } catch (err) {
      setError(err instanceof Error && err.message === "day_closed" ? t.form.closed : t.form.error);
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  if (existing && !editing) {
    const ok = allMet(existing);
    return (
      <section class="card checkin done" aria-labelledby="ci-title">
        <div class="done-head" ref={doneRef} tabIndex={-1}>
          <p class="lbl">{title}</p>
          <h2 id="ci-title" class="disp done-title">
            {ok ? t.form.doneTitleAll : t.form.doneTitlePartial}
          </h2>
          <p class="muted">{pick(ok ? t.form.doneAll : t.form.donePartial, day)}</p>
        </div>
        <ul class="chips" aria-label="Regels">
          {dailyRuleOrder.map((k) => (
            <li key={k} class={`chip ${existing.items[k] ? "chip-on" : "chip-off"}`}>
              {rules[k].name}
              <span class="sr-only">: {existing.items[k] ? t.form.met : t.form.notMet}</span>
            </li>
          ))}
          {workoutWeek && (
            <li class={`chip ${existing.items.workout ? "chip-on" : "chip-off"}`}>
              {rules.workouts.name}
              <span class="sr-only">: {existing.items.workout ? t.form.workoutSwitch : t.form.notMet}</span>
            </li>
          )}
        </ul>
        {workoutWeek && <p class="small muted">{workoutLine(existing.items.workout)}</p>}
        <p class="small">
          {t.form.feedbackAsk} <a class="link" href="#/feedback">{t.form.feedbackLink}</a>
        </p>
        <div class="done-foot">
          <span class="muted small">{t.form.editUntil(editUntil)}</span>
          <button type="button" class="btn-ghost" onClick={() => setEditing(true)}>
            {t.form.edit}
          </button>
        </div>
      </section>
    );
  }

  return (
    <form class="card checkin" onSubmit={submit} aria-labelledby="ci-title" noValidate>
      <p class="lbl">{title}</p>
      <h2 id="ci-title" class="sr-only">
        {title}
      </h2>
      <div class="rules" role="group" aria-label={t.form.daily}>
        {dailyRuleOrder.map((k) => (
          <RuleToggle key={k} rule={k} on={items[k]} onToggle={() => setItems((cur) => ({ ...cur, [k]: !cur[k] }))} />
        ))}
      </div>

      {!all && <p class="hint">{t.form.notAllHint}</p>}

      {workoutWeek && (
        <div class="workout-block" role="group" aria-labelledby="ci-workout-title">
          <p class="lbl" id="ci-workout-title">{t.form.workoutTitle}</p>
          <div class="rules">
            <RuleToggle rule="workouts" on={items.workout} onToggle={() => setItems((cur) => ({ ...cur, workout: !cur.workout }))} />
          </div>
          <p class="small muted workout-count" aria-live="polite">{workoutLine(items.workout)}</p>
        </div>
      )}

      <button class="btn" type="submit" disabled={saving}>
        {saving ? t.form.submitting : existing ? t.form.update : t.form.submit}
      </button>
      <p class="err" role="alert">
        {error}
      </p>
    </form>
  );
}

/** The same reaction for the same day, a different one on other days. */
function pick(list: string[], day: IsoDate): string {
  return list[Number(day.slice(8, 10)) % list.length];
}

function RuleToggle({ rule, on, onToggle }: { rule: DailyRuleKey | "workouts"; on: boolean; onToggle: () => void }) {
  const [open, setOpen] = useState(false);
  const id = `rule-${rule}`;
  return (
    <div class={`rule ${on ? "rule-on" : ""}`}>
      <button type="button" role="switch" aria-checked={on} class="rule-switch" onClick={onToggle} id={id}>
        <span class="rule-text">
          <span class="rule-name">{rules[rule].name}</span>
          <span class="rule-short">{rules[rule].short}</span>
        </span>
        <span class="track" aria-hidden="true">
          <span class="thumb" />
        </span>
      </button>
      <button
        type="button"
        class="rule-more"
        aria-expanded={open}
        aria-controls={`${id}-explain`}
        onClick={() => setOpen(!open)}
      >
        {t.form.explain}
        <span aria-hidden="true" class={`caret ${open ? "caret-open" : ""}`}>
          ›
        </span>
      </button>
      <p id={`${id}-explain`} class="rule-explain" hidden={!open}>
        {rules[rule].explain}
      </p>
    </div>
  );
}
