// Beheer: loaded as a separate chunk, only when an admin opens it.
// The database refuses every admin function for non-admins; hiding this screen is not the protection.
import { useState } from "preact/hooks";
import { useBackend } from "../backend";
import { useAsync } from "../lib/useAsync";
import { ErrorState, TodaySkeleton } from "../components/States";
import { errorText, formatDate, formatShort, t } from "../strings";
import { formatMinutes } from "../lib/dates";
import { adminStats as stats, feedbackCsv, toCsv } from "../lib/csv";
import type { AdminClaim, AdminFeedback, AdminParticipant, ChallengeConfig, FeedbackKind, LabelStatus } from "../backend/types";

type Filter = "all" | LabelStatus | "awarded" | "after_midnight";
type Sort = "name" | "days" | "status";

const STATUS_ORDER: LabelStatus[] = ["finished_eligible", "provisionally_eligible", "on_track", "not_started", "label_lost"];

export default function Admin({ refreshKey }: { refreshKey: number }) {
  const backend = useBackend();
  const [version, setVersion] = useState(0);
  const reload = () => setVersion((v) => v + 1);
  const data = useAsync(async () => {
    const profile = await backend.getProfile();
    if (!profile?.isAdmin) return { allowed: false as const };
    const [people, claims, feedback, config] = await Promise.all([backend.adminParticipants(), backend.adminClaims(), backend.adminFeedback(), backend.getConfig()]);
    return { allowed: true as const, people, claims, feedback, config };
  }, [refreshKey, version]);

  if (!data.data) return data.status === "error" ? <ErrorState onRetry={reload} /> : <TodaySkeleton />;
  if (!data.data.allowed) {
    return (
      <div class="screen state">
        <p class="state-text">{t.admin.noAccess}</p>
      </div>
    );
  }
  const { people, claims, feedback, config } = data.data;
  const participants = people.filter((p) => p.participant);
  const toReview = claims.filter((c) => c.isFreeText && c.status === "pending");
  const eligible = participants.filter((p) => p.progress.status === "finished_eligible" && !p.label);

  return (
    <div class="screen admin" aria-busy={data.status === "loading"}>
      <header class="page-head band">
        <h1 class="disp page-title">{t.admin.title}</h1>
        <p class="page-sub">{t.admin.sub}</p>
      </header>

      <dl class="admin-summary">
        <div><dt>{t.admin.summary.participants}</dt><dd>{participants.length}</dd></div>
        <div>
          <dt>{t.admin.summary.running}</dt>
          <dd>{participants.filter((p) => p.progress.status !== "label_lost").length}</dd>
        </div>
        <div><dt>{t.admin.summary.eligible}</dt><dd>{eligible.length}</dd></div>
        <div><dt>{t.admin.summary.awarded}</dt><dd>{people.filter((p) => p.label).length}</dd></div>
        <div><dt>{t.admin.summary.toReview}</dt><dd>{toReview.length}</dd></div>
      </dl>

      <ReviewSection claims={claims} onChanged={reload} />
      <FeedbackSection feedback={feedback} />
      <LabelSection eligible={eligible} onChanged={reload} />
      <ParticipantsSection people={people} config={config} onChanged={reload} />
      <DeclinedSection claims={claims} />
      <CleanupSection refreshKey={refreshKey} />
      <InactiveSection refreshKey={refreshKey} />
      <ExportSection people={people} config={config} />
      <ConfigSection config={config} />
    </div>
  );
}

// ---------- Free text claims ----------

function ReviewSection({ claims, onChanged }: { claims: AdminClaim[]; onChanged: () => void }) {
  const open = claims.filter((c) => c.isFreeText && c.status === "pending");
  const decided = claims.filter((c) => c.isFreeText && (c.status === "admin_approved" || c.status === "admin_rejected"));
  return (
    <section class="stack" aria-labelledby="adm-review">
      <h2 id="adm-review" class="lbl">{t.admin.reviewTitle}</h2>
      <p class="muted small">{t.admin.reviewIntro}</p>
      {open.length === 0 && <p class="card muted">{t.admin.reviewEmpty}</p>}
      {open.map((c) => (
        <ReviewCard key={c.id} claim={c} onChanged={onChanged} />
      ))}
      {decided.length > 0 && (
        <details class="admin-details">
          <summary>{t.admin.decidedTitle} ({decided.length})</summary>
          <ul class="admin-list">
            {decided.map((c) => (
              <li key={c.id}>
                <span>{t.admin.claimLine(c.claimantName, c.otherName, c.weekNo)}</span>
                <span class="muted small">
                  {c.status === "admin_approved" ? t.admin.approved : t.admin.rejected}
                  {c.respondedAt && ` · ${formatDate(c.respondedAt)}`}
                  {c.adminNote && ` · ${c.adminNote}`}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

function ReviewCard({ claim, onChanged }: { claim: AdminClaim; onChanged: () => void }) {
  const backend = useBackend();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function decide(approve: boolean) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await backend.adminDecideClaim(claim.id, approve, note.trim() || null);
      onChanged();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  return (
    <article class="card stack admin-claim">
      <p class="admin-claim-line">{t.admin.claimLine(claim.claimantName, claim.otherName, claim.weekNo)}</p>
      {claim.note && <p class="quote">“{claim.note}”</p>}
      <p class="muted small">{formatDate(claim.requestedAt)}</p>
      <input
        type="text"
        class="admin-input"
        maxLength={200}
        placeholder={t.admin.notePlaceholder}
        aria-label={t.admin.notePlaceholder}
        value={note}
        onInput={(e) => setNote((e.target as HTMLInputElement).value)}
      />
      <div class="actions-row">
        <button type="button" class="btn" onClick={() => decide(true)} disabled={busy}>{t.admin.approve}</button>
        <button type="button" class="btn-ghost" onClick={() => decide(false)} disabled={busy}>{t.admin.reject}</button>
      </div>
      {error && <p class="err" role="alert">{error}</p>}
    </article>
  );
}

// ---------- Feedback ----------

const FEEDBACK_SHOWN = 10;

function FeedbackSection({ feedback }: { feedback: AdminFeedback[] }) {
  const [kind, setKind] = useState<FeedbackKind | "all">("all");
  const [all, setAll] = useState(false);
  const kinds = Object.entries(t.feedback.kinds) as [FeedbackKind, string][];
  const matching = feedback.filter((f) => kind === "all" || f.kind === kind);
  const shown = all ? matching : matching.slice(0, FEEDBACK_SHOWN);
  return (
    <section class="stack" aria-labelledby="adm-feedback">
      <h2 id="adm-feedback" class="lbl">{t.admin.feedbackTitle}</h2>
      {feedback.length === 0 ? (
        <p class="card muted">{t.admin.feedbackEmpty}</p>
      ) : (
        <>
          <div class="admin-controls">
            <label>
              <span class="muted small">{t.admin.filter}</span>
              <select value={kind} onChange={(e) => setKind((e.target as HTMLSelectElement).value as FeedbackKind | "all")}>
                <option value="all">{t.admin.feedbackAll(feedback.length)}</option>
                {kinds.map(([k, l]) => <option key={k} value={k}>{l} ({feedback.filter((f) => f.kind === k).length})</option>)}
              </select>
            </label>
          </div>
          {shown.length > 0 && (
            <ul class="admin-list card">
              {shown.map((f) => (
                <li key={f.id}>
                  <span class="feedback-body">{f.body}</span>
                  <span class="muted small">{t.feedback.kinds[f.kind]} · {f.displayName} · {formatDate(f.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
          {shown.length < matching.length && (
            <button type="button" class="link" onClick={() => setAll(true)}>{t.admin.feedbackMore(matching.length)}</button>
          )}
          <button type="button" class="btn-ghost admin-export" onClick={() => downloadCsv("commns-feedback", feedbackCsv(feedback, t.feedback.kinds))}>
            {t.admin.feedbackExport}
          </button>
          <p class="muted small">{t.admin.feedbackExportHint}</p>
        </>
      )}
    </section>
  );
}

// ---------- Label in bulk ----------

function LabelSection({ eligible, onChanged }: { eligible: AdminParticipant[]; onChanged: () => void }) {
  const backend = useBackend();
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function awardAll() {
    setBusy(true);
    setMsg(null);
    try {
      const n = await backend.adminAwardEligible(eligible.map((p) => p.id));
      setMsg({ ok: true, text: t.admin.bulkDone(n) });
      setAsk(false);
      onChanged();
    } catch (e) {
      setMsg({ ok: false, text: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section class="card stack" aria-labelledby="adm-label">
      <h2 id="adm-label" class="lbl">{t.admin.labelTitle}</h2>
      <p class="small">{t.admin.labelIntro}</p>
      {eligible.length === 0 ? (
        <p class="muted small">{t.admin.bulkNone}</p>
      ) : !ask ? (
        <button type="button" class="btn" onClick={() => setAsk(true)}>{t.admin.bulk(eligible.length)}</button>
      ) : (
        <div class="confirm-box">
          <p>{t.admin.bulkConfirm(eligible.length)}</p>
          <ul class="admin-names">
            {eligible.map((p) => <li key={p.id}>{p.displayName}</li>)}
          </ul>
          <div class="actions-row">
            <button type="button" class="btn" onClick={awardAll} disabled={busy}>{busy ? t.form.submitting : t.admin.bulkYes}</button>
            <button type="button" class="link" onClick={() => setAsk(false)}>{t.week.cancel}</button>
          </div>
        </div>
      )}
      {msg && <p class={msg.ok ? "ok small" : "err"} role="status">{msg.text}</p>}
    </section>
  );
}

// ---------- Participants ----------

function ParticipantsSection({ people, config, onChanged }: { people: AdminParticipant[]; config: ChallengeConfig; onChanged: () => void }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("name");

  const shown = people
    .filter((p) => {
      if (filter === "all") return true;
      if (filter === "awarded") return !!p.label;
      if (filter === "after_midnight") return p.afterMidnightDays.length > 0;
      return p.participant && p.progress.status === filter;
    })
    .sort((a, b) => {
      if (sort === "days") return b.progress.completeDays - a.progress.completeDays || a.displayName.localeCompare(b.displayName, "nl");
      if (sort === "status")
        return STATUS_ORDER.indexOf(a.progress.status) - STATUS_ORDER.indexOf(b.progress.status) || a.displayName.localeCompare(b.displayName, "nl");
      return a.displayName.localeCompare(b.displayName, "nl");
    });

  return (
    <section class="stack" aria-labelledby="adm-people">
      <h2 id="adm-people" class="lbl">{t.admin.participantsTitle}</h2>
      <div class="admin-controls">
        <label>
          <span class="muted small">{t.admin.filter}</span>
          <select value={filter} onChange={(e) => setFilter((e.target as HTMLSelectElement).value as Filter)}>
            {Object.entries(t.admin.filters).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label>
          <span class="muted small">{t.admin.sort}</span>
          <select value={sort} onChange={(e) => setSort((e.target as HTMLSelectElement).value as Sort)}>
            {Object.entries(t.admin.sorts).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
      </div>
      {shown.length === 0 && <p class="muted">{t.admin.none}</p>}
      <ul class="admin-people">
        {shown.map((p) => <PersonRow key={p.id} p={p} weeks={config.commonPeopleWeeks} onChanged={onChanged} />)}
      </ul>
    </section>
  );
}

function PersonRow({ p, weeks, onChanged }: { p: AdminParticipant; weeks: number; onChanged: () => void }) {
  const backend = useBackend();
  const s = stats(p);
  const [mode, setMode] = useState<"idle" | "force" | "revoke">("idle");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const eligible = p.progress.status === "finished_eligible";

  async function run(award: boolean, force: boolean) {
    setBusy(true);
    setError(null);
    try {
      await backend.adminSetLabel(p.id, award, note.trim() || null, force);
      setMode("idle");
      setNote("");
      onChanged();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <li class="card admin-person">
      <div class="admin-person-head">
        <div>
          <b>{p.displayName}</b>
          {p.isAdmin && <span class="chip chip-soft admin-tag">{t.admin.adminTag}</span>}
          <div class="muted small admin-email">{p.email}</div>
        </div>
        <span class={`state-chip admin-status admin-status-${p.progress.status}`}>
          {p.participant ? t.admin.status[p.progress.status] : t.admin.noParticipation}
        </span>
      </div>

      {p.participant && (
        <>
          <p class="small admin-numbers">
            {t.admin.daysLine(s.complete, s.elapsed, s.missed)} · {t.admin.weeksLine(s.weeksMet, s.workoutWeeksMet, weeks)}
          </p>
          <div class="mini-grid" role="img" aria-label={t.admin.daysLine(s.complete, s.elapsed, s.missed)}>
            {p.progress.days.map((d) => (
              <span key={d.day} class={`mini mini-${d.state}`} title={`${formatShort(d.day)}: ${d.state}`} />
            ))}
          </div>
          {p.afterMidnightDays.length > 0 && (
            <p class="small">{t.admin.afterMidnight(p.afterMidnightDays.map(formatShort).join(", "))}</p>
          )}
        </>
      )}

      <div class="admin-label-row">
        {p.label ? (
          <>
            <span class="small">
              <b>{t.admin.labelGiven(formatDate(p.label.awardedAt))}</b>
              {p.label.note && <span class="muted"> · {p.label.note}</span>}
            </span>
            {mode !== "revoke" ? (
              <button type="button" class="link muted-link" onClick={() => setMode("revoke")}>{t.admin.revoke}</button>
            ) : (
              <span class="inline-confirm">
                <button type="button" class="link" onClick={() => run(false, false)} disabled={busy}>{t.admin.revokeYes}</button>{" "}
                <button type="button" class="link muted-link" onClick={() => setMode("idle")}>{t.week.cancel}</button>
              </span>
            )}
          </>
        ) : eligible ? (
          <button type="button" class="btn-ghost" onClick={() => run(true, false)} disabled={busy}>{t.admin.give}</button>
        ) : p.participant && mode !== "force" ? (
          <button type="button" class="link muted-link" onClick={() => setMode("force")}>{t.admin.giveAnyway}</button>
        ) : null}
      </div>

      {mode === "force" && !p.label && (
        <div class="confirm-box">
          <input
            type="text"
            class="admin-input"
            maxLength={200}
            placeholder={t.admin.forceNote}
            aria-label={t.admin.forceNote}
            value={note}
            onInput={(e) => setNote((e.target as HTMLInputElement).value)}
          />
          <div class="actions-row">
            <button type="button" class="btn-ghost" onClick={() => run(true, true)} disabled={busy || !note.trim()}>{t.admin.forceYes}</button>
            <button type="button" class="link" onClick={() => setMode("idle")}>{t.week.cancel}</button>
          </div>
        </div>
      )}
      {error && <p class="err" role="alert">{error}</p>}
    </li>
  );
}

// ---------- Declined claims ----------

function DeclinedSection({ claims }: { claims: AdminClaim[] }) {
  const declined = claims.filter((c) => c.status === "declined");
  return (
    <section class="stack" aria-labelledby="adm-declined">
      <h2 id="adm-declined" class="lbl">{t.admin.declinedTitle}</h2>
      {declined.length === 0 ? (
        <p class="muted small">{t.admin.declinedEmpty}</p>
      ) : (
        <ul class="admin-list card">
          {declined.map((c) => (
            <li key={c.id}>
              <span>{t.admin.claimLine(c.claimantName, c.otherName, c.weekNo)}</span>
              <span class="muted small">
                {c.declineReason ? t.admin.declineReason[c.declineReason] : ""}
                {c.respondedAt && ` · ${formatDate(c.respondedAt)}`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ---------- Cleanup after the challenge ----------

function CleanupSection({ refreshKey }: { refreshKey: number }) {
  const backend = useBackend();
  const status = useAsync(() => backend.adminCleanupStatus(), [refreshKey]);
  const s = status.data;

  return (
    <section class="card stack" aria-labelledby="adm-cleanup">
      <h2 id="adm-cleanup" class="lbl">{t.admin.cleanupTitle}</h2>
      {!s ? (
        status.status === "error" ? <p class="err">{t.errors.loadFailed}</p> : <p class="muted small">…</p>
      ) : (
        <>
          <p class="small">{t.admin.cleanupIntro(formatDate(`${s.deleteFrom}T12:00:00Z`))}</p>
          <p class="small"><b>{s.deletedAt ? t.admin.cleanupDone(formatDate(s.deletedAt)) : t.admin.cleanupPending(formatDate(`${s.deleteFrom}T12:00:00Z`))}</b></p>
        </>
      )}
    </section>
  );
}

// ---------- Accounts without activity ----------

function InactiveSection({ refreshKey }: { refreshKey: number }) {
  const backend = useBackend();
  const [days, setDays] = useState(90);
  const list = useAsync(() => backend.adminInactiveAccounts(days), [days, refreshKey]);
  return (
    <section class="stack" aria-labelledby="adm-inactive">
      <h2 id="adm-inactive" class="lbl">{t.admin.inactiveTitle}</h2>
      <p class="muted small">{t.admin.inactiveIntro}</p>
      <label class="admin-days">
        <span class="small">{t.admin.inactiveDays}</span>
        <select value={String(days)} onChange={(e) => setDays(Number((e.target as HTMLSelectElement).value))}>
          {[30, 90, 180, 365].map((n) => <option key={n} value={n}>{n} {t.admin.inactiveDaysUnit}</option>)}
        </select>
      </label>
      {list.status === "error" && <p class="err">{t.errors.loadFailed}</p>}
      {list.data && list.data.length === 0 && <p class="muted small">{t.admin.inactiveNone}</p>}
      {list.data && list.data.length > 0 && (
        <ul class="admin-list card">
          {list.data.map((a) => (
            <li key={a.id}>
              <span>{a.displayName}</span>
              <span class="muted small admin-email">{a.email} · {t.admin.lastActive(formatDate(a.lastActive))}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ---------- CSV export ----------

function downloadCsv(name: string, csv: string) {
  // BOM so Excel opens the accents correctly.
  const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name}-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ExportSection({ people, config }: { people: AdminParticipant[]; config: ChallengeConfig }) {
  const download = () => downloadCsv("commns-deelnemers", toCsv(people, config.commonPeopleWeeks));
  return (
    <section class="card stack" aria-labelledby="adm-export">
      <h2 id="adm-export" class="lbl">{t.admin.exportTitle}</h2>
      <p class="small admin-warning">{t.admin.exportWarning}</p>
      <button type="button" class="btn-ghost admin-export" onClick={download}>{t.admin.exportButton}</button>
    </section>
  );
}

// ---------- Settings (read only) ----------

function ConfigSection({ config }: { config: ChallengeConfig }) {
  const c = t.admin.config;
  const rows: [string, string][] = [
    [c.period, `${formatDate(`${config.startDate}T12:00:00Z`)} – ${formatDate(`${config.endDate}T12:00:00Z`)}`],
    [c.grace, formatMinutes(config.graceMinutes)],
    [c.expiry, t.admin.hours(config.claimExpiryHours)],
    [c.maxClaims, String(config.maxClaimsPerWeek)],
    [c.workouts, String(config.workoutsPerWeek)],
    [c.bothCount, config.claimCountsForBoth ? t.admin.yes : t.admin.no],
    [t.admin.retention, formatDate(`${config.retentionDate}T12:00:00Z`)],
  ];
  return (
    <section class="card stack" aria-labelledby="adm-config">
      <h2 id="adm-config" class="lbl">{t.admin.configTitle}</h2>
      <p class="muted small">{t.admin.configIntro}</p>
      <dl class="facts">
        {rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
      </dl>
    </section>
  );
}
