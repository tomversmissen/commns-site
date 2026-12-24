import { useEffect, useRef, useState } from "preact/hooks";
import { useBackend } from "../backend";
import { useAsync } from "../lib/useAsync";
import { ErrorState, TodaySkeleton } from "../components/States";
import { errorText, formatShort, t } from "../strings";
import type { ClaimDecision, ClaimView, IncomingClaim, ParticipantRef, Progress, WeekProgress, WorkoutWeek } from "../backend/types";

export function Week({ refreshKey, onChanged }: { refreshKey: number; onChanged: () => void }) {
  const backend = useBackend();
  const [version, setVersion] = useState(0);
  const reload = () => {
    setVersion((v) => v + 1);
    onChanged();
  };

  const data = useAsync(async () => {
    const [config, progress, claims, incoming] = await Promise.all([
      backend.getConfig(),
      backend.getProgress(),
      backend.getMyClaims(),
      backend.getIncomingClaims(),
    ]);
    return { config, progress, claims, incoming };
  }, [refreshKey, version]);

  if (!data.data) {
    return data.status === "error" ? <ErrorState onRetry={reload} /> : <TodaySkeleton />;
  }
  const { config, progress, claims, incoming } = data.data;
  const current = progress.weeks.find((w) => w.start <= progress.now.date && progress.now.date <= w.end);

  return (
    <div class="screen week" aria-busy={data.status === "loading"}>
      <header class="page-head band">
        <p class="lbl">{current ? t.week.range(formatShort(current.start), formatShort(current.end)) : t.week.kicker}</p>
        <h1 class="disp page-title">{current ? t.week.title(current.weekNo) : t.week.titleNone}</h1>
        <p class="page-sub">{t.week.sub}</p>
      </header>

      {incoming.length > 0 && (
        <section class="incoming" aria-labelledby="incoming-title">
          <h2 id="incoming-title" class="lbl">
            {t.week.incomingTitle(incoming.length)}
          </h2>
          {incoming.map((c) => (
            <IncomingCard key={c.id} claim={c} now={backend.now()} expiryHours={config.claimExpiryHours} onDone={reload} />
          ))}
        </section>
      )}

      {current && t.week.questions[current.weekNo - 1] && (
        <section class="card question" aria-labelledby="question-title">
          <h2 id="question-title" class="lbl">{t.week.questionTitle}</h2>
          <p class="muted small">{t.week.questionHint}</p>
          <p class="question-text">{t.week.questions[current.weekNo - 1]}</p>
        </section>
      )}

      {progress.archived && <p class="state-text">{t.archive.weekClosed}</p>}

      <section class="weeks" aria-label="Weken">
        {progress.weeks.map((w) => (
          <WeekCard
            key={w.weekNo}
            week={w}
            isCurrent={w === current}
            claims={claims.filter((c) => c.weekNo === w.weekNo)}
            progress={progress}
            workouts={progress.workouts.find((x) => x.weekNo === w.weekNo) ?? null}
            expiryHours={config.claimExpiryHours}
            maxClaims={config.maxClaimsPerWeek}
            onCreated={reload}
          />
        ))}
        {!progress.archived && <p class="muted small">{t.week.lastDays}</p>}
      </section>
    </div>
  );
}

function hoursLeft(requestedAt: string, now: Date, expiryHours: number) {
  return Math.floor((Date.parse(requestedAt) + expiryHours * 3_600_000 - now.getTime()) / 3_600_000);
}

function IncomingCard({ claim, now, expiryHours, onDone }: { claim: IncomingClaim; now: Date; expiryHours: number; onDone: () => void }) {
  const backend = useBackend();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [askBlock, setAskBlock] = useState(false);

  async function act(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      onDone();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }
  const respond = (d: ClaimDecision) => act(() => backend.respondToClaim(claim.id, d));

  return (
    <article class="card incoming-card">
      <p class="incoming-body">{t.week.incomingBody(claim.claimantName, claim.weekNo)}</p>
      {claim.note && <p class="quote">“{claim.note}”</p>}
      <p class="muted small">{t.week.timeLeft(hoursLeft(claim.requestedAt, now, expiryHours))}</p>
      <div class="actions">
        <button type="button" class="btn" disabled={busy} onClick={() => respond("confirm")}>
          {t.week.confirm}
        </button>
        <div class="actions-row">
          <button type="button" class="btn-ghost" disabled={busy} onClick={() => respond("not_true")}>
            {t.week.notTrue}
          </button>
          <button type="button" class="btn-ghost" disabled={busy} onClick={() => respond("already_knew")}>
            {t.week.alreadyKnew}
          </button>
        </div>
      </div>
      {!askBlock ? (
        <button type="button" class="link muted-link" onClick={() => setAskBlock(true)}>
          {t.week.block(claim.claimantName)}
        </button>
      ) : (
        <div class="confirm-box" role="group" aria-label={t.week.block(claim.claimantName)}>
          <p>{t.week.blockConfirm(claim.claimantName)}</p>
          <div class="actions-row">
            <button type="button" class="btn-ghost" disabled={busy}
              onClick={() => act(async () => { await backend.respondToClaim(claim.id, "not_true"); await backend.blockClaimant(claim.claimantId); })}>
              {t.week.blockYes}
            </button>
            <button type="button" class="link" onClick={() => setAskBlock(false)}>
              {t.week.cancel}
            </button>
          </div>
        </div>
      )}
      <p class="err" role="alert">{error}</p>
    </article>
  );
}

interface WeekCardProps {
  week: WeekProgress;
  isCurrent: boolean;
  claims: ClaimView[];
  progress: Progress;
  workouts: WorkoutWeek | null;
  expiryHours: number;
  maxClaims: number;
  onCreated: () => void;
}

function WeekCard({ week, isCurrent, claims, workouts, expiryHours, maxClaims, onCreated }: WeekCardProps) {
  const backend = useBackend();
  const canClaim = isCurrent && week.state !== "met";
  const activeClaims = claims.filter((c) => c.status !== "expired" && c.status !== "declined" && c.status !== "admin_rejected");
  const limitReached = claims.length >= maxClaims;
  const met = claims.find((c) => c.status === "confirmed" || c.status === "admin_approved");
  // The confirmed person is already shown in the week data, so the list shows the others.
  const listed = week.state === "future" ? claims : claims.filter((c) => c !== met);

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
          {workouts && workouts.target > 0 && (
            <div>
              <dt class="lbl">{t.week.dataWorkouts}</dt>
              <dd>{t.week.workoutsValue(workouts.count, workouts.target)}</dd>
            </div>
          )}
          <div>
            <dt class="lbl">{t.week.dataPeople}</dt>
            <dd>{met?.otherName ?? t.week.peopleNone}</dd>
          </div>
        </dl>
      )}

      {listed.length > 0 && (
        <ul class="claims">
          {listed.map((c) => (
            <li key={c.id} class={`claim claim-${c.status}`}>
              <span class="claim-name">{c.otherName}</span>
              <span class="claim-status">
                {c.status === "pending"
                  ? c.isFreeText
                    ? t.week.claimStatus.pendingAdmin
                    : `${t.week.claimStatus.pending(c.otherName)} · ${t.week.hoursLeftShort(hoursLeft(c.requestedAt, backend.now(), expiryHours))}`
                  : t.week.claimStatus[c.status]}
              </span>
              {(c.status === "declined" || c.status === "expired" || c.status === "admin_rejected") && isCurrent && week.state !== "met" && (
                <span class="claim-hint muted small">{t.week.retryHint}</span>
              )}
            </li>
          ))}
        </ul>
      )}

      {canClaim && activeClaims.length === 0 && !limitReached && <ClaimForm weekNo={week.weekNo} onCreated={onCreated} />}
      {canClaim && limitReached && week.state === "open" && <p class="muted small">{t.week.limitReached}</p>}
    </article>
  );
}

function ClaimForm({ weekNo, onCreated }: { weekNo: number; onCreated: () => void }) {
  const backend = useBackend();
  const [mode, setMode] = useState<"search" | "free">("search");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ParticipantRef[]>([]);
  const [chosen, setChosen] = useState<ParticipantRef | null>(null);
  const [freeName, setFreeName] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sending = useRef(false);

  useEffect(() => {
    if (mode !== "search" || chosen) return;
    let alive = true;
    const id = setTimeout(() => {
      backend.searchParticipants(query).then((r) => alive && setResults(r), () => alive && setResults([]));
    }, 150);
    return () => {
      alive = false;
      clearTimeout(id);
    };
  }, [query, mode, chosen]);

  const ready = mode === "search" ? !!chosen : freeName.trim().length > 0;

  async function submit(e: Event) {
    e.preventDefault();
    if (!ready || sending.current) return;
    sending.current = true;
    setBusy(true);
    setError(null);
    try {
      await backend.createClaim(weekNo, chosen && mode === "search" ? { userId: chosen.id } : { name: freeName }, note.trim() || null);
      onCreated();
    } catch (err) {
      setError(errorText(err));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return (
    <form class="claim-form" onSubmit={submit} noValidate>
      <h3 class="claim-form-title">{t.week.formTitle}</h3>

      {mode === "search" ? (
        chosen ? (
          <div class="chosen">
            <span>{t.week.chosen(chosen.displayName)}</span>
            <button type="button" class="link" onClick={() => setChosen(null)}>
              {t.week.change}
            </button>
          </div>
        ) : (
          <div class="field">
            <label for={`search-${weekNo}`}>{t.week.searchLabel}</label>
            <input
              id={`search-${weekNo}`}
              type="search"
              value={query}
              placeholder={t.week.searchPlaceholder}
              autoComplete="off"
              onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
            />
            <ul class="results" aria-label="Deelnemers">
              {results.map((p) => (
                <li key={p.id}>
                  <button type="button" class="result" onClick={() => setChosen(p)}>
                    {p.displayName}
                  </button>
                </li>
              ))}
              {results.length === 0 && query.trim() && <li class="muted small">{t.week.noResults}</li>}
            </ul>
          </div>
        )
      ) : (
        <div class="field">
          <label for={`free-${weekNo}`}>{t.week.freeTextLabel}</label>
          <input id={`free-${weekNo}`} type="text" maxLength={60} value={freeName} onInput={(e) => setFreeName((e.target as HTMLInputElement).value)} />
          <span class="muted small">{t.week.freeTextHint}</span>
        </div>
      )}

      <button type="button" class="link" onClick={() => { setMode(mode === "search" ? "free" : "search"); setError(null); }}>
        {mode === "search" ? t.week.freeTextToggle : t.week.freeTextBack}
      </button>

      <div class="field">
        <label for={`note-${weekNo}`}>
          {t.week.noteLabel} <span class="muted">({t.form.optional})</span>
        </label>
        <input id={`note-${weekNo}`} type="text" maxLength={280} value={note} onInput={(e) => setNote((e.target as HTMLInputElement).value)} />
      </div>

      <button type="submit" class="btn" disabled={!ready || busy}>
        {busy ? t.week.sending : t.week.send}
      </button>
      <p class="err" role="alert">{error}</p>
    </form>
  );
}
