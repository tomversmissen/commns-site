import { MarkFooter } from "../components/MarkFooter";
import { useRef, useState } from "preact/hooks";
import { useBackend } from "../backend";
import { useAsync } from "../lib/useAsync";
import { ErrorState, TodaySkeleton } from "../components/States";
import { errorText, formatDate, t } from "../strings";
import type { FeedbackItem, FeedbackKind } from "../backend/types";

const KINDS = Object.keys(t.feedback.kinds) as FeedbackKind[];
/** Same limit as the feedback table in the database. */
const MAX_LENGTH = 500;

/** Private feedback to commns: one short message at a time, as often as someone likes. */
export function Feedback({ refreshKey }: { refreshKey: number }) {
  const backend = useBackend();
  const [version, setVersion] = useState(0);
  const reload = () => setVersion((v) => v + 1);
  const data = useAsync(async () => {
    const [progress, mine] = await Promise.all([backend.getProgress(), backend.getMyFeedback()]);
    return { archived: !!progress.archived, mine };
  }, [refreshKey, version]);

  if (!data.data) return data.status === "error" ? <ErrorState onRetry={reload} /> : <TodaySkeleton />;
  const { archived, mine } = data.data;

  return (
    <div class="screen" aria-busy={data.status === "loading"}>
      <header class="band statement-band">
        <a class="band-back" href="#/me">
          <span aria-hidden="true">← </span>
          {t.feedback.back}
        </a>
        <h1 class="sr-only">{t.feedback.title}</h1>
        <p class="statement">{t.feedback.statement}</p>
        {!archived && <p class="band-small band-small-center">{t.feedback.sub}</p>}
      </header>

      {archived ? <p class="state-text">{t.feedback.closed}</p> : <FeedbackForm onSent={reload} />}

      {!archived && mine.length > 0 && (
        <section class="card stack" aria-labelledby="fb-mine">
          <h2 id="fb-mine" class="lbl">{t.feedback.mineTitle}</h2>
          <ul class="admin-list">
            {mine.map((f) => <MyFeedback key={f.id} item={f} onDeleted={reload} />)}
          </ul>
        </section>
      )}

      <p class="muted small">{t.feedback.community}</p>
      <MarkFooter />
    </div>
  );
}

function FeedbackForm({ onSent }: { onSent: () => void }) {
  const backend = useBackend();
  const [kind, setKind] = useState<FeedbackKind>("hard");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sending = useRef(false); // guards against double taps

  async function submit(e: Event) {
    e.preventDefault();
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError(null);
    setSent(false);
    try {
      await backend.sendFeedback(kind, body);
      setBody("");
      setSent(true);
      onSent();
    } catch (err) {
      setError(errorText(err));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return (
    <form class="card stack" onSubmit={submit} noValidate>
      <fieldset class="kind-choice">
        <legend>{t.feedback.kindLabel}</legend>
        <div class="kind-options">
          {KINDS.map((k) => (
            <label key={k} class={`chip ${k === kind ? "chip-on" : ""}`}>
              <input type="radio" name="fb-kind" class="sr-only" checked={k === kind} onChange={() => setKind(k)} />
              {t.feedback.kinds[k]}
            </label>
          ))}
        </div>
      </fieldset>

      <div class="field">
        <label for="fb-body">{t.feedback.question[kind]}</label>
        <textarea
          id="fb-body"
          rows={4}
          maxLength={MAX_LENGTH}
          value={body}
          onInput={(e) => {
            setBody((e.target as HTMLTextAreaElement).value);
            setSent(false);
          }}
        />
        <span class="counter muted small" aria-hidden="true">{body.length}/{MAX_LENGTH}</span>
      </div>

      <p class="muted small">{t.feedback.privacy}</p>
      <button type="submit" class="btn" disabled={busy || !body.trim()}>
        {busy ? t.feedback.sending : t.feedback.send}
      </button>
      <p class="ok small" role="status">{sent ? t.feedback.sent : ""}</p>
      <p class="err" role="alert">{error}</p>
    </form>
  );
}

function MyFeedback({ item, onDeleted }: { item: FeedbackItem; onDeleted: () => void }) {
  const backend = useBackend();
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await backend.deleteFeedback(item.id);
      onDeleted();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  return (
    <li>
      <span class="feedback-body">{item.body}</span>
      <span class="muted small">{t.feedback.kinds[item.kind]} · {formatDate(item.createdAt)}</span>
      {!ask ? (
        <button type="button" class="link muted-link" onClick={() => setAsk(true)}>{t.feedback.delete}</button>
      ) : (
        <span class="inline-confirm">
          <button type="button" class="link" onClick={remove} disabled={busy}>{t.feedback.deleteYes}</button>{" "}
          <button type="button" class="link muted-link" onClick={() => setAsk(false)}>{t.week.cancel}</button>
        </span>
      )}
      {error && <p class="err" role="alert">{error}</p>}
    </li>
  );
}
