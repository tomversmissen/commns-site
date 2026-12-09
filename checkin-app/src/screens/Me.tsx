import { useState } from "preact/hooks";
import { useBackend } from "../backend";
import { useAsync } from "../lib/useAsync";
import { ErrorState, TodaySkeleton } from "../components/States";
import { errorText, formatDate, t } from "../strings";
import type { Consent } from "../backend/types";

export function Me({ refreshKey, onDeleted }: { refreshKey: number; onDeleted: () => void }) {
  const backend = useBackend();
  const [version, setVersion] = useState(0);
  const data = useAsync(() => backend.getMyData(), [refreshKey, version]);
  const reload = () => setVersion((v) => v + 1);

  if (!data.data) return data.status === "error" ? <ErrorState onRetry={reload} /> : <TodaySkeleton />;
  const d = data.data;
  const latest = (kind: Consent["kind"]) => [...d.consents].reverse().find((c) => c.kind === kind);
  const photos = latest("photos");
  const photosOn = !!photos && !photos.withdrawnAt;
  const participation = latest("participation");

  return (
    <div class="screen me" aria-busy={data.status === "loading"}>
      <header class="page-head">
        <h1 class="disp page-title">{t.me.title}</h1>
      </header>

      <NameForm initial={d.profile.displayName} onSaved={reload} />

      <section class="card stack" aria-labelledby="consent-title">
        <h2 id="consent-title" class="lbl">{t.me.consentTitle}</h2>
        <div class="consent-row">
          <div>
            <b>{t.me.participation}</b>
            {participation && <p class="muted small">{t.me.given(formatDate(participation.acceptedAt), participation.policyVersion)}</p>}
          </div>
        </div>
        <PhotoConsent on={photosOn} consent={photos} photoCount={d.photos} onChanged={reload} />
      </section>

      <section class="card stack" aria-labelledby="stored-title">
        <h2 id="stored-title" class="lbl">{t.me.storedTitle}</h2>
        <dl class="facts">
          <div><dt>{t.me.email}</dt><dd>{d.email ?? "–"}</dd></div>
          <div><dt>{t.me.joined}</dt><dd>{formatDate(`${d.joinedOn}T12:00:00Z`)}</dd></div>
          <div><dt>{t.me.checkIns}</dt><dd>{d.checkIns}</dd></div>
          <div><dt>{t.me.photosCount}</dt><dd>{d.photos}</dd></div>
          <div><dt>{t.me.claims}</dt><dd>{d.claims}</dd></div>
        </dl>
        <p class="muted small">{t.me.retention}</p>
        <a class="link" href="#/privacy">{t.me.privacy}</a>
      </section>

      <div class="me-links">
        {d.profile.isAdmin && <a class="btn-ghost" href="#/admin">{t.me.admin}</a>}
        <button type="button" class="btn-ghost" onClick={() => backend.signOut().then(() => location.reload())}>
          {t.me.signOut}
        </button>
      </div>

      <DeleteAccount onDeleted={onDeleted} />
    </div>
  );
}

function NameForm({ initial, onSaved }: { initial: string; onSaved: () => void }) {
  const backend = useBackend();
  const [name, setName] = useState(initial);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(e: Event) {
    e.preventDefault();
    setBusy(true);
    try {
      await backend.updateDisplayName(name);
      setMsg({ ok: true, text: t.me.saved });
      onSaved();
    } catch (err) {
      setMsg({ ok: false, text: errorText(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form class="card stack" onSubmit={save} noValidate>
      <div class="field">
        <label for="me-name">{t.me.nameLabel}</label>
        <div class="inline-field">
          <input id="me-name" type="text" maxLength={40} value={name} autoComplete="nickname"
            onInput={(e) => { setName((e.target as HTMLInputElement).value); setMsg(null); }} />
          <button type="submit" class="btn-ghost" disabled={busy || name.trim() === initial}>{t.me.save}</button>
        </div>
        <span class="muted small">{t.me.nameHint}</span>
      </div>
      {msg && <p class={msg.ok ? "ok small" : "err"} role="status">{msg.text}</p>}
    </form>
  );
}

function PhotoConsent({ on, consent, photoCount, onChanged }: { on: boolean; consent?: Consent; photoCount: number; onChanged: () => void }) {
  const backend = useBackend();
  const [busy, setBusy] = useState(false);
  const [offerDelete, setOfferDelete] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function toggle() {
    setBusy(true);
    try {
      await backend.setPhotoConsent(!on);
      setOfferDelete(on && photoCount > 0);
      onChanged();
    } catch (e) {
      setMsg(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function removeAll() {
    setBusy(true);
    try {
      await backend.deleteMyPhotos();
      setOfferDelete(false);
      setMsg(t.me.photosDeleted);
      onChanged();
    } catch (e) {
      setMsg(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div class="consent-row">
      <div class={`rule ${on ? "rule-on" : ""} consent-switch`}>
        <button type="button" role="switch" aria-checked={on} class="rule-switch" onClick={toggle} disabled={busy}>
          <b>{t.me.photos}</b>
          <span class="track" aria-hidden="true"><span class="thumb" /></span>
        </button>
      </div>
      {consent && (
        <p class="muted small">
          {on ? t.me.given(formatDate(consent.acceptedAt), consent.policyVersion) : consent.withdrawnAt ? t.me.withdrawn(formatDate(consent.withdrawnAt)) : ""}
        </p>
      )}
      {!on && <p class="muted small">{t.me.photosOffHint}</p>}
      {offerDelete && (
        <div class="confirm-box">
          <p>{t.me.deletePhotosOffer}</p>
          <button type="button" class="btn-ghost" onClick={removeAll} disabled={busy}>{t.me.deletePhotos}</button>
        </div>
      )}
      {!offerDelete && photoCount > 0 && (
        <button type="button" class="link muted-link" onClick={removeAll} disabled={busy}>{t.me.deletePhotos}</button>
      )}
      {msg && <p class="small" role="status">{msg}</p>}
    </div>
  );
}

function DeleteAccount({ onDeleted }: { onDeleted: () => void }) {
  const backend = useBackend();
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await backend.deleteAccount();
      onDeleted();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  return (
    <section class="danger" aria-labelledby="danger-title">
      <h2 id="danger-title" class="lbl">{t.me.dangerTitle}</h2>
      <p class="muted small">{t.me.dangerBody}</p>
      {!ask ? (
        <button type="button" class="btn-ghost" onClick={() => setAsk(true)}>{t.me.deleteAccount}</button>
      ) : (
        <div class="actions-row">
          <button type="button" class="btn-danger" onClick={remove} disabled={busy}>
            {busy ? t.form.submitting : t.me.deleteAccountYes}
          </button>
          <button type="button" class="link" onClick={() => setAsk(false)}>{t.week.cancel}</button>
        </div>
      )}
      <p class="err" role="alert">{error}</p>
    </section>
  );
}
