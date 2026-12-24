import { MarkFooter } from "../components/MarkFooter";
import { useState } from "preact/hooks";
import { useBackend } from "../backend";
import { useAsync } from "../lib/useAsync";
import { ErrorState, TodaySkeleton } from "../components/States";
import { errorText, formatDate, t } from "../strings";

export function Me({ refreshKey, onDeleted }: { refreshKey: number; onDeleted: () => void }) {
  const backend = useBackend();
  const [version, setVersion] = useState(0);
  const data = useAsync(() => backend.getMyData(), [refreshKey, version]);
  const reload = () => setVersion((v) => v + 1);

  if (!data.data) return data.status === "error" ? <ErrorState onRetry={reload} /> : <TodaySkeleton />;
  const d = data.data;
  const participation = d.consents[d.consents.length - 1];

  return (
    <div class="screen me" aria-busy={data.status === "loading"}>
      <header class="band statement-band">
        <h1 class="sr-only">{t.me.title}</h1>
        <p class={`statement${isLong(t.me.hello(d.profile.displayName)) ? " statement-long" : ""}`}>{t.me.hello(d.profile.displayName)}</p>
        <p class="band-small band-small-center">{t.me.bandSmall}</p>
      </header>

      <NameForm initial={d.profile.displayName} onSaved={reload} />

      <section class="card stack" aria-labelledby="consent-title">
        <h2 id="consent-title" class="lbl">{t.me.consentTitle}</h2>
        <div class="consent-row">
          <div>
            <span class="consent-name">{t.me.participation}</span>
            {participation && <p class="muted small">{t.me.given(formatDate(participation.acceptedAt), participation.policyVersion)}</p>}
          </div>
        </div>
      </section>

      <section class="card stack" aria-labelledby="stored-title">
        <h2 id="stored-title" class="lbl">{t.me.storedTitle}</h2>
        <dl class="facts">
          <div><dt>{t.me.email}</dt><dd>{d.email ?? "–"}</dd></div>
          <div><dt>{t.me.joined}</dt><dd>{formatDate(`${d.joinedOn}T12:00:00Z`)}</dd></div>
          <div><dt>{t.me.checkIns}</dt><dd>{d.checkIns}</dd></div>
          <div><dt>{t.me.claims}</dt><dd>{d.claims}</dd></div>
          <div><dt>{t.me.feedback}</dt><dd>{d.feedback}</dd></div>
        </dl>
        <p class="muted small">{t.me.retention}</p>
        <a class="link" href="#/privacy">{t.me.privacy}</a>
      </section>

      <section class="card stack" aria-labelledby="me-feedback-title">
        <h2 id="me-feedback-title" class="lbl">{t.me.feedbackTitle}</h2>
        <p class="small">{t.me.feedbackBody}</p>
        <a class="btn btn-link" href="#/feedback">
          {t.me.feedbackButton}
        </a>
      </section>

      <div class="me-links">
        {d.profile.isAdmin && <a class="btn-ghost" href="#/admin">{t.me.admin}</a>}
        <button type="button" class="btn-ghost" onClick={() => backend.signOut().then(() => location.reload())}>
          {t.me.signOut}
        </button>
      </div>

      <DeleteAccount onDeleted={onDeleted} />
      <MarkFooter />
    </div>
  );
}

/** Smaller serif for long lines: over 45 characters, or a single word over 16 (names can be 40 long). */
function isLong(line: string) {
  return line.length > 45 || line.split(/\s+/).some((w) => w.length > 16);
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
