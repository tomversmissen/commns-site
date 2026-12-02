import { useEffect, useRef, useState } from "preact/hooks";
import { dailyRuleOrder, rules, t, type DailyRuleKey } from "../strings";
import { useBackend } from "../backend";
import { allMet } from "../lib/progress";
import type { CheckIn, ChallengeConfig, DailyItems } from "../backend/types";
import type { IsoDate } from "../lib/dates";
import { formatMinutes } from "../lib/dates";

const NONE: DailyItems = { mornings: false, foods: false, hours: false, steps: false };

interface Props {
  config: ChallengeConfig;
  day: IsoDate;
  which: "today" | "yesterday";
  existing: CheckIn | null;
  onSaved: (c: CheckIn) => void;
}

export function CheckInForm({ config, day, which, existing, onSaved }: Props) {
  const backend = useBackend();
  const [editing, setEditing] = useState(!existing);
  const [items, setItems] = useState<DailyItems>(existing?.items ?? NONE);
  const [note, setNote] = useState(existing?.note ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const doneRef = useRef<HTMLDivElement>(null);
  const submitting = useRef(false); // guards against double taps

  useEffect(() => {
    setEditing(!existing);
    setItems(existing?.items ?? NONE);
    setNote(existing?.note ?? "");
    setError(null);
  }, [day, existing?.submittedAt]);

  const editUntil = `${which === "today" ? "morgen" : "vandaag"} ${formatMinutes(config.graceMinutes)}`;
  const title = which === "today" ? t.form.titleToday : t.form.titleYesterday;
  const all = dailyRuleOrder.every((k) => items[k]);

  async function submit(e: Event) {
    e.preventDefault();
    if (submitting.current) return;
    if (note.length > config.maxNoteLength) {
      setError(t.form.noteTooLong(config.maxNoteLength));
      return;
    }
    submitting.current = true;
    setSaving(true);
    setError(null);
    try {
      const saved = await backend.submitCheckIn(day, items, note.trim() || null);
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
          <p class="muted">{ok ? t.form.doneBodyAll : t.form.doneBodyPartial}</p>
        </div>
        <ul class="chips" aria-label="Regels">
          {dailyRuleOrder.map((k) => (
            <li key={k} class={`chip ${existing.items[k] ? "chip-on" : "chip-off"}`}>
              {rules[k].name}
              <span class="sr-only">: {existing.items[k] ? t.form.met : t.form.notMet}</span>
            </li>
          ))}
        </ul>
        {existing.note && <p class="done-note">{existing.note}</p>}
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
      <div class="rules">
        {dailyRuleOrder.map((k) => (
          <RuleToggle key={k} rule={k} on={items[k]} onToggle={() => setItems((cur) => ({ ...cur, [k]: !cur[k] }))} />
        ))}
      </div>

      {!all && <p class="hint">{t.form.notAllHint}</p>}

      <div class="field">
        <label for="ci-note">
          {t.form.noteLabel} <span class="muted">({t.form.noteOptional})</span>
        </label>
        <input
          id="ci-note"
          type="text"
          value={note}
          maxLength={config.maxNoteLength}
          placeholder={t.form.notePlaceholder}
          onInput={(e) => setNote((e.target as HTMLInputElement).value)}
          enterKeyHint="done"
        />
        <span class="counter muted small" aria-hidden="true">
          {note.length}/{config.maxNoteLength}
        </span>
      </div>

      <button class="btn" type="submit" disabled={saving}>
        {saving ? t.form.submitting : existing ? t.form.update : t.form.submit}
      </button>
      <p class="err" role="alert">
        {error}
      </p>
    </form>
  );
}

function RuleToggle({ rule, on, onToggle }: { rule: DailyRuleKey; on: boolean; onToggle: () => void }) {
  const [open, setOpen] = useState(false);
  const id = `rule-${rule}`;
  return (
    <div class={`rule ${on ? "rule-on" : ""}`}>
      <button type="button" role="switch" aria-checked={on} class="rule-switch" onClick={onToggle} id={id}>
        <span class="rule-name">{rules[rule].name}</span>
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
