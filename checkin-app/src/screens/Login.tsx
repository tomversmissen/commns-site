import { MarkFooter } from "../components/MarkFooter";
import wordmark from "../assets/commns-woordmerk.svg?raw";
import { useEffect, useRef, useState } from "preact/hooks";
import { useBackend } from "../backend";
import { errorText, t } from "../strings";

const RESEND_SECONDS = 60;

/** Login without a password: a mail with a link and a code. The code also works when the link opens in another browser. */
export function Login({ onDone }: { onDone: () => void }) {
  const backend = useBackend();
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(backend.linkError ? t.login.linkFailed : null);
  const [info, setInfo] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  // The mail has a link; a code only appears once the mail template includes it (needs own SMTP).
  const [showCode, setShowCode] = useState(false);
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  useEffect(() => {
    if (showCode) codeRef.current?.focus();
  }, [showCode]);

  async function send(e?: Event) {
    e?.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      const to = (sentTo ?? email).trim();
      await backend.sendLoginEmail(to);
      if (sentTo) setInfo(t.login.resent);
      setSentTo(to);
      setWait(RESEND_SECONDS);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function verify(e: Event) {
    e.preventDefault();
    if (busy || !sentTo) return;
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      await backend.verifyLoginCode(sentTo, code);
      onDone();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  if (!sentTo) {
    return (
      <div class="screen auth">
        <LoginBand />
        <header class="page-head">
          <h1 class="disp page-title">{t.login.title}</h1>
          <p class="page-sub">{t.login.intro}</p>
        </header>
        <form class="stack" onSubmit={send} noValidate>
          <div class="field">
            <label for="login-email">{t.login.emailLabel}</label>
            <input
              id="login-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellcheck={false}
              required
              value={email}
              onInput={(e) => setEmail((e.target as HTMLInputElement).value)}
            />
          </div>
          <button type="submit" class="btn" disabled={busy || !email.trim()}>
            {busy ? t.login.sending : t.login.send}
          </button>
          <p class="err" role="alert">{error}</p>
        </form>
        <MarkFooter />
      </div>
    );
  }

  return (
    <div class="screen auth">
      <LoginBand />
      <header class="page-head">
        <h1 class="disp page-title">{t.login.checkTitle}</h1>
        <p class="page-sub">{t.login.checkBody(sentTo)}</p>
      </header>
      <p class="muted small">{t.login.sameBrowser}</p>
      {!showCode ? (
        <button type="button" class="link" onClick={() => setShowCode(true)}>
          {t.login.haveCode}
        </button>
      ) : (
        <form class="stack" onSubmit={verify} noValidate>
          <div class="field">
            <label for="login-code">{t.login.codeLabel}</label>
            <input
              ref={codeRef}
              id="login-code"
              class="code-input"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]*"
              maxLength={10}
              value={code}
              onInput={(e) => setCode((e.target as HTMLInputElement).value.replace(/\D/g, ""))}
            />
          </div>
          <button type="submit" class="btn" disabled={busy || code.length < 6}>
            {busy ? t.login.verifying : t.login.verify}
          </button>
          <p class="err" role="alert">{error}</p>
        </form>
      )}
      {!showCode && error && <p class="err" role="alert">{error}</p>}
      {info && <p class="ok small" role="status">{info}</p>}
      <p class="muted small">{t.login.spam}</p>
      <div class="actions-row">
        <button type="button" class="link" onClick={() => send()} disabled={busy || wait > 0}>
          {wait > 0 ? t.login.resendIn(wait) : t.login.resend}
        </button>
        <button
          type="button"
          class="link muted-link"
          onClick={() => {
            setSentTo(null);
            setCode("");
            setShowCode(false);
            setError(null);
            setInfo(null);
          }}
        >
          {t.login.otherEmail}
        </button>
      </div>
      <MarkFooter />
    </div>
  );
}

/** Black area of the login screen: the large wordmark and one sentence. */
function LoginBand() {
  return (
    <div class="band login-band">
      <span class="login-wordmark" role="img" aria-label="commns" dangerouslySetInnerHTML={{ __html: wordmark }} />
      <p class="statement statement-login">
        {t.login.statement.map((line) => (
          <span key={line}>{line}</span>
        ))}
      </p>
    </div>
  );
}
