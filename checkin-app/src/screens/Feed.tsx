import { useEffect, useRef, useState } from "preact/hooks";
import { useBackend } from "../backend";
import { ErrorState } from "../components/States";
import { addDays, localNow } from "../lib/dates";
import { dailyRuleOrder, errorText, formatDay, rules, t } from "../strings";
import type { FeedItem, FeedPhoto, Profile } from "../backend/types";

export function Feed({ refreshKey }: { refreshKey: number }) {
  const backend = useBackend();
  const [items, setItems] = useState<FeedItem[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [loadingMore, setLoadingMore] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [today, setToday] = useState("");
  const [closed, setClosed] = useState(false);
  const [open, setOpen] = useState<{ photo: FeedPhoto; name: string } | null>(null);
  const sentinel = useRef<HTMLDivElement>(null);

  async function loadFirst() {
    setStatus("loading");
    try {
      const [page, me, config] = await Promise.all([backend.getFeed(null), backend.getProfile(), backend.getConfig()]);
      setItems(page.items);
      setNext(page.next);
      setProfile(me);
      const localToday = localNow(backend.now(), config.timezone).date;
      setToday(localToday);
      setClosed(localToday >= config.retentionDate);
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }

  async function loadMore() {
    if (!next || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await backend.getFeed(next);
      setItems((cur) => [...cur, ...page.items]);
      setNext(page.next);
    } finally {
      setLoadingMore(false);
    }
  }

  useEffect(() => {
    loadFirst();
  }, [refreshKey]);

  // Load older days automatically when the bottom comes into view (the button stays as a fallback).
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !next) return;
    const io = new IntersectionObserver((entries) => entries[0].isIntersecting && loadMore(), { rootMargin: "400px" });
    io.observe(el);
    return () => io.disconnect();
  }, [next, loadingMore, status]);

  if (status === "error") return <ErrorState onRetry={loadFirst} />;

  const days: { day: string; items: FeedItem[] }[] = [];
  for (const it of items) {
    const last = days[days.length - 1];
    if (last && last.day === it.day) last.items.push(it);
    else days.push({ day: it.day, items: [it] });
  }
  const dayTitle = (d: string) => (d === today ? t.feed.today : d === addDays(today, -1) ? t.feed.yesterday : formatDay(d));

  return (
    <div class="screen feed" aria-busy={status === "loading"}>
      <header class="page-head">
        <h1 class="disp page-title">{t.feed.title}</h1>
        <p class="page-sub">{t.feed.sub}</p>
      </header>

      {status === "loading" && <FeedSkeleton />}
      {status === "ready" && items.length === 0 && <p class="state-text">{closed ? t.archive.feedClosed : t.feed.empty}</p>}

      {days.map((d) => (
        <section key={d.day} class="feed-day" aria-label={dayTitle(d.day)}>
          <h2 class="feed-day-title lbl">{dayTitle(d.day)}</h2>
          <ul class="feed-list">
            {d.items.map((it) => (
              <FeedEntry
                key={it.checkInId}
                item={it}
                canDelete={it.isOwn || !!profile?.isAdmin}
                onOpen={(photo) => setOpen({ photo, name: it.displayName })}
                onDeleted={() => setItems((cur) => cur.filter((x) => x.checkInId !== it.checkInId))}
              />
            ))}
          </ul>
        </section>
      ))}

      {status === "ready" && items.length > 0 && (
        <div ref={sentinel} class="feed-end">
          {next ? (
            <button type="button" class="btn-ghost" onClick={loadMore} disabled={loadingMore}>
              {loadingMore ? t.form.submitting : t.feed.more}
            </button>
          ) : (
            <p class="muted small">{t.feed.end}</p>
          )}
        </div>
      )}

      {open && <Lightbox photo={open.photo} name={open.name} onClose={() => setOpen(null)} />}
    </div>
  );
}

function FeedEntry({ item, canDelete, onOpen, onDeleted }: { item: FeedItem; canDelete: boolean; onOpen: (p: FeedPhoto) => void; onDeleted: () => void }) {
  const backend = useBackend();
  const [ask, setAsk] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const met = dailyRuleOrder.filter((k) => item.items[k]);

  async function remove() {
    try {
      await backend.deleteCheckIn(item.checkInId);
      onDeleted();
    } catch (e) {
      setError(errorText(e));
    }
  }

  return (
    <li class="feed-item">
      <div class="feed-item-head">
        <span class="avatar" aria-hidden="true">{item.displayName.slice(0, 1).toUpperCase()}</span>
        <b class="feed-name">
          {item.displayName}
          {item.isOwn && <span class="muted"> · {t.feed.you}</span>}
        </b>
      </div>
      {item.note && <p class="feed-note">{item.note}</p>}
      {item.photos.map((p) => (
        <button key={p.id} type="button" class="photo" onClick={() => onOpen(p)} aria-label={t.feed.photoOf(item.displayName)}>
          <img src={p.thumbUrl} alt="" loading="lazy" decoding="async" width={p.width} height={p.height} />
        </button>
      ))}
      {met.length > 0 && (
        <ul class="chips chips-small" aria-label="Gehaald">
          {met.map((k) => (
            <li key={k} class="chip chip-soft">
              {rules[k].name}
            </li>
          ))}
        </ul>
      )}
      {canDelete && (
        <div class="feed-item-foot">
          {!ask ? (
            <button type="button" class="link muted-link" onClick={() => setAsk(true)}>
              {item.isOwn ? t.feed.delete : t.feed.deleteAdmin}
            </button>
          ) : (
            <span class="inline-confirm">
              {t.feed.deleteConfirm}{" "}
              <button type="button" class="link" onClick={remove}>{t.feed.deleteYes}</button>{" "}
              <button type="button" class="link muted-link" onClick={() => setAsk(false)}>{t.week.cancel}</button>
            </span>
          )}
          <span class="err" role="alert">{error}</span>
        </div>
      )}
    </li>
  );
}

function Lightbox({ photo, name, onClose }: { photo: FeedPhoto; name: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog ref={ref} class="lightbox" onClose={onClose} onClick={(e) => e.target === ref.current && onClose()} aria-label={t.feed.photoOf(name)}>
      <img src={photo.fullUrl} alt={t.feed.photoOf(name)} width={photo.width} height={photo.height} />
      <button type="button" class="btn-ghost lightbox-close" onClick={onClose}>
        {t.feed.close}
      </button>
    </dialog>
  );
}

function FeedSkeleton() {
  return (
    <div class="feed-sk" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <div key={i} class="feed-sk-item">
          <div class="sk sk-line" style={{ width: "35%" }} />
          <div class="sk sk-line" style={{ width: "80%" }} />
          <div class="sk sk-photo" />
        </div>
      ))}
    </div>
  );
}
