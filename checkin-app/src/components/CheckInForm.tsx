import { useEffect, useRef, useState } from "preact/hooks";
import { dailyRuleOrder, errorText, rules, t, type DailyRuleKey } from "../strings";
import { preparePhoto, type PreparedPhoto } from "../lib/photo";
import { useBackend } from "../backend";
import { allMet } from "../lib/progress";
import type { CheckIn, ChallengeConfig, DailyItems, FeedPhoto } from "../backend/types";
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

  // Photo: the saved ones for this day, and one picked but not uploaded yet.
  const [photos, setPhotos] = useState<FeedPhoto[]>([]);
  const [photoConsent, setPhotoConsent] = useState<boolean | null>(null);
  const [pending, setPending] = useState<{ photo: PreparedPhoto; url: string } | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [askDelete, setAskDelete] = useState(false);

  const loadPhotos = () => {
    if (existing) backend.getDayPhotos(day).then(setPhotos, () => setPhotos([]));
    else setPhotos([]);
  };

  useEffect(() => {
    setEditing(!existing);
    setItems(existing?.items ?? NONE);
    setNote(existing?.note ?? "");
    setError(null);
    loadPhotos();
  }, [day, existing?.submittedAt]);

  // Only a different day clears the photo state; a first save must keep a photo error visible.
  useEffect(() => {
    setPhotoError(null);
    setAskDelete(false);
    clearPending();
  }, [day]);

  useEffect(() => {
    backend.getPhotoConsent().then(setPhotoConsent, () => setPhotoConsent(false));
  }, []);

  function clearPending() {
    setPending((p) => {
      if (p) URL.revokeObjectURL(p.url);
      return null;
    });
  }

  async function pick(e: Event) {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    setPhotoBusy(true);
    setPhotoError(null);
    try {
      const photo = await preparePhoto(file, config.photoMaxLongSide, config.photoMaxBytes);
      clearPending();
      setPending({ photo, url: URL.createObjectURL(photo.thumb) });
    } catch (err) {
      setPhotoError(errorText(err));
    } finally {
      setPhotoBusy(false);
    }
  }

  async function removeSaved(id: string) {
    setPhotoBusy(true);
    setPhotoError(null);
    try {
      await backend.deletePhoto(id);
      setAskDelete(false);
      loadPhotos();
    } catch (err) {
      setPhotoError(errorText(err));
    } finally {
      setPhotoBusy(false);
    }
  }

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
      if (pending) {
        try {
          await backend.addPhoto(day, pending.photo);
          clearPending();
        } catch (err) {
          setPhotoError(`${t.form.photoSavedWithoutPhoto} ${errorText(err)}`);
        }
        loadPhotos();
      }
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
        {photos.map((p) => (
          <img key={p.id} class="done-photo" src={p.thumbUrl} alt={t.form.photoAlt} width={p.width} height={p.height} />
        ))}
        {photoError && <p class="err" role="alert">{photoError}</p>}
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

      <PhotoField
        photos={photos}
        pending={pending?.url ?? null}
        consent={photoConsent}
        max={config.photosPerDayMax}
        busy={photoBusy}
        error={photoError}
        askDelete={askDelete}
        onPick={pick}
        onClearPending={clearPending}
        onAskDelete={setAskDelete}
        onDelete={removeSaved}
      />

      <button class="btn" type="submit" disabled={saving || photoBusy}>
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

interface PhotoFieldProps {
  photos: FeedPhoto[];
  pending: string | null;
  consent: boolean | null;
  max: number;
  busy: boolean;
  error: string | null;
  askDelete: boolean;
  onPick: (e: Event) => void;
  onClearPending: () => void;
  onAskDelete: (v: boolean) => void;
  onDelete: (id: string) => void;
}

function PhotoField({ photos, pending, consent, max, busy, error, askDelete, onPick, onClearPending, onAskDelete, onDelete }: PhotoFieldProps) {
  if (consent === null) return null;
  const room = photos.length + (pending ? 1 : 0) < max;
  return (
    <div class="field photo-field">
      <span class="field-label">
        {t.form.photoLabel} <span class="muted">({t.form.noteOptional})</span>
      </span>
      {photos.map((p) => (
        <div key={p.id} class="photo-slot">
          <img src={p.thumbUrl} alt={t.form.photoAlt} width={p.width} height={p.height} />
          {!askDelete ? (
            <button type="button" class="link muted-link" onClick={() => onAskDelete(true)} disabled={busy}>
              {t.form.photoDelete}
            </button>
          ) : (
            <span class="inline-confirm">
              <button type="button" class="link" onClick={() => onDelete(p.id)} disabled={busy}>
                {t.form.photoDeleteConfirm}
              </button>{" "}
              <button type="button" class="link muted-link" onClick={() => onAskDelete(false)}>
                {t.week.cancel}
              </button>
            </span>
          )}
        </div>
      ))}
      {pending && (
        <div class="photo-slot">
          <img src={pending} alt={t.form.photoAlt} />
          <button type="button" class="link muted-link" onClick={onClearPending}>
            {t.form.photoRemovePending}
          </button>
        </div>
      )}
      {consent && room && (
        <label class={`btn-ghost photo-add ${busy ? "is-busy" : ""}`}>
          <input type="file" accept="image/*" class="sr-only" onChange={onPick} disabled={busy} />
          {busy ? t.form.photoPreparing : t.form.photoAdd}
        </label>
      )}
      {consent ? (
        <span class="muted small">{t.form.photoPrivacy}</span>
      ) : (
        <span class="muted small">
          {t.form.photoOff} <a class="link" href="#/me">{t.nav.me}</a>
        </span>
      )}
      {error && <p class="err" role="alert">{error}</p>}
    </div>
  );
}
