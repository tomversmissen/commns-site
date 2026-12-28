import { useState } from "preact/hooks";
import { useBackend } from "../backend";
import { errorText, t } from "../strings";

// Kept outside the component so a trip to the privacy statement does not wipe what was filled in.
const draft = { name: "", participation: false };

/** First login: name and participation consent (required, not pre-ticked). */
export function Welcome({ onDone }: { onDone: () => void }) {
  const backend = useBackend();
  const [name, setName] = useState(draft.name);
  const [participation, setParticipation] = useState(draft.participation);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function join(e: Event) {
    e.preventDefault();
    if (busy) return;
    if (!participation) {
      setError(t.welcome.needConsent);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await backend.completeSignup(name);
      Object.assign(draft, { name: "", participation: false });
      onDone();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  return (
    <div class="screen auth">
      <header class="page-head band">
        <h1 class="disp page-title">{t.welcome.title}</h1>
        <p class="page-sub">{t.welcome.intro}</p>
      </header>

      <form class="stack" onSubmit={join} noValidate>
        <div class="card stack">
          <div class="field">
            <label for="welcome-name">{t.me.nameLabel}</label>
            <input
              id="welcome-name"
              type="text"
              maxLength={40}
              autoComplete="nickname"
              value={name}
              onInput={(e) => {
                const v = (e.target as HTMLInputElement).value;
                setName(v);
                draft.name = v;
              }}
            />
            <span class="muted small">{t.me.nameHint}</span>
          </div>
        </div>

        <section class="card stack" aria-labelledby="w-part">
          <h2 id="w-part" class="lbl">{t.welcome.participationTitle}</h2>
          <p class="small">{t.welcome.participationBody}</p>
          <a class="link" href="#/privacy">{t.welcome.privacyLink}</a>
          <label class="check-row">
            <input
              type="checkbox"
              checked={participation}
              onChange={(e) => {
                const v = (e.target as HTMLInputElement).checked;
                setParticipation(v);
                draft.participation = v;
                if (v) setError(null);
              }}
            />
            <span>{t.welcome.participationCheck}</span>
          </label>
        </section>

        <button type="submit" class="btn" disabled={busy || !name.trim()}>
          {busy ? t.welcome.joining : t.welcome.join}
        </button>
        <p class="err" role="alert">{error}</p>
      </form>
    </div>
  );
}
