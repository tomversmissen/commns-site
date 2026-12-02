import { useEffect, useState } from "preact/hooks";
import { BackendContext, IS_MOCK, loadBackend } from "./backend";
import type { Backend } from "./backend/types";
import type { MockBackend } from "./backend/mock";
import { Today } from "./screens/Today";
import { ErrorState, Placeholder, TodaySkeleton } from "./components/States";
import { MockBar } from "./components/MockBar";
import { t } from "./strings";

type Route = "today" | "week" | "feed" | "me";

// Hash routing: GitHub Pages cannot rewrite deep links, so /checkin/#/feed instead of /checkin/feed.
function readRoute(): Route {
  const h = location.hash.replace(/^#\/?/, "");
  return (["week", "feed", "me"] as const).find((r) => h.startsWith(r)) ?? "today";
}

export function App() {
  const [backend, setBackend] = useState<Backend | null | undefined>(undefined);
  const [route, setRoute] = useState<Route>(readRoute);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    loadBackend().then(setBackend, () => setBackend(null));
    const onHash = () => {
      setRoute(readRoute());
      window.scrollTo(0, 0);
    };
    addEventListener("hashchange", onHash);
    return () => removeEventListener("hashchange", onHash);
  }, []);

  // In mock mode, moving the fake clock reloads the screens.
  useEffect(() => {
    if (backend && IS_MOCK) return (backend as MockBackend).subscribe(() => setRefreshKey((n) => n + 1));
  }, [backend]);

  return (
    <BackendContext.Provider value={backend ?? null}>
      {backend && IS_MOCK && <MockBar backend={backend as MockBackend} key={refreshKey} />}
      <header class="top">
        <a class="wordmark" href="#/" aria-label="commns, naar vandaag">
          {t.brand}
        </a>
        <span class="lbl muted">{t.challenge}</span>
      </header>
      <main id="main">
        {backend === undefined ? (
          <TodaySkeleton />
        ) : backend === null ? (
          <ErrorState message={t.errors.noBackend} />
        ) : route === "today" ? (
          <Today refreshKey={refreshKey} />
        ) : (
          <Placeholder />
        )}
      </main>
      <nav class="tabs" aria-label="Hoofdmenu">
        {(
          [
            ["today", "#/", t.nav.today],
            ["week", "#/week", t.nav.week],
            ["feed", "#/feed", t.nav.feed],
            ["me", "#/me", t.nav.me],
          ] as const
        ).map(([r, href, label]) => (
          <a key={r} href={href} aria-current={route === r ? "page" : undefined}>
            {label}
          </a>
        ))}
      </nav>
    </BackendContext.Provider>
  );
}
