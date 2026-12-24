import { useEffect, useState } from "preact/hooks";
import { BackendContext, IS_MOCK, loadBackend } from "./backend";
import type { AuthState, Backend } from "./backend/types";
import type { MockBackend } from "./backend/mock";
import { Today } from "./screens/Today";
import { Week } from "./screens/Week";
import { Feedback } from "./screens/Feedback";
import { Me } from "./screens/Me";
import { Login } from "./screens/Login";
import { Welcome } from "./screens/Welcome";
import { ErrorState, Placeholder, TodaySkeleton } from "./components/States";
import { MockBar } from "./components/MockBar";
import wordmark from "./assets/commns-woordmerk.svg?raw";
import mark from "./assets/commns-beeldmerk.svg?raw";
import { t } from "./strings";

type Route = "today" | "week" | "feedback" | "me" | "privacy" | "admin";

// Hash routing: GitHub Pages cannot rewrite deep links, so /checkin/#/week instead of /checkin/week.
function readRoute(): Route {
  const h = location.hash.replace(/^#\/?/, "");
  return (["week", "feedback", "me", "privacy", "admin"] as const).find((r) => h.startsWith(r)) ?? "today";
}

export function App() {
  const [backend, setBackend] = useState<Backend | null | undefined>(undefined);
  const [route, setRoute] = useState<Route>(readRoute);
  const [refreshKey, setRefreshKey] = useState(0);
  const [incoming, setIncoming] = useState(0);
  const [deleted, setDeleted] = useState(false);
  const [auth, setAuth] = useState<AuthState | undefined>(undefined);
  const bump = () => setRefreshKey((n) => n + 1);
  const refreshAuth = () => {
    if (backend) backend.getAuthState().then(setAuth, () => setAuth("signed_out"));
  };

  useEffect(() => {
    loadBackend().then(setBackend, () => setBackend(null));
    const onHash = () => {
      setRoute(readRoute());
      window.scrollTo(0, 0);
    };
    addEventListener("hashchange", onHash);
    return () => removeEventListener("hashchange", onHash);
  }, []);

  // Login state, also when the login link was opened in another tab.
  useEffect(() => {
    if (!backend) return;
    refreshAuth();
    return backend.onAuthChange(refreshAuth);
  }, [backend]);

  // In mock mode, moving the fake clock (or switching the account) reloads the screens.
  useEffect(() => {
    if (!backend || !IS_MOCK) return;
    const mock = backend as MockBackend;
    setDeleted(mock.isDeleted());
    return mock.subscribe(() => {
      setDeleted(mock.isDeleted());
      refreshAuth();
      bump();
    });
  }, [backend]);

  // Badge on the Week tab: confirmations waiting for me.
  useEffect(() => {
    if (!backend || deleted || auth !== "ready") return;
    backend.getIncomingClaims().then((c) => setIncoming(c.length), () => {});
  }, [backend, refreshKey, route, deleted, auth]);

  const ready = auth === "ready" && !deleted;

  let screen;
  if (backend === undefined) screen = <TodaySkeleton />;
  else if (backend === null) screen = <ErrorState message={t.errors.noBackend} />;
  else if (deleted) screen = <div class="screen state"><p class="state-text">{t.me.deleted}</p></div>;
  else if (route === "privacy") screen = <Privacy back={auth === "ready" ? "#/me" : "#/"} />;
  else if (auth === undefined) screen = <TodaySkeleton />;
  else if (auth === "signed_out") screen = <Login onDone={refreshAuth} />;
  else if (auth === "needs_profile") screen = <Welcome onDone={refreshAuth} />;
  else if (route === "today") screen = <Today refreshKey={refreshKey} />;
  else if (route === "week") screen = <Week refreshKey={refreshKey} onChanged={bump} />;
  else if (route === "feedback") screen = <Feedback refreshKey={refreshKey} />;
  else if (route === "me") screen = <Me refreshKey={refreshKey} onDeleted={() => setDeleted(true)} />;
  else if (route === "admin") screen = <AdminLoader refreshKey={refreshKey} />;
  else screen = <Placeholder />;

  // Three tabs. Feedback lives under Ik (block at the bottom of Ik), so Ik stays active there.
  const tabs = [
    ["today", "#/", t.nav.today, 0],
    ["week", "#/week", t.nav.week, incoming],
    ["me", "#/me", t.nav.me, 0],
  ] as const;
  const activeTab = route === "feedback" || route === "admin" || route === "privacy" ? "me" : route;

  return (
    <BackendContext.Provider value={backend ?? null}>
      {backend && IS_MOCK && <MockBar backend={backend as MockBackend} key={refreshKey} />}
      {/* The login screen has its own black area with the large wordmark. */}
      {!(auth === "signed_out" && route !== "privacy" && !deleted) && (
        <header class="top">
          <a class="wordmark" href="#/" aria-label="commns, naar vandaag" dangerouslySetInnerHTML={{ __html: wordmark }} />
          {ready && (route === "today" || route === "week" || route === "me" || route === "feedback") && (
            <span class="top-mark" aria-hidden="true" dangerouslySetInnerHTML={{ __html: mark }} />
          )}
        </header>
      )}
      <main id="main">{screen}</main>
      {ready && (
        <nav class="tabs" aria-label="Hoofdmenu">
          {tabs.map(([r, href, label, badge]) => (
            <a key={r} href={href} aria-current={activeTab === r ? "page" : undefined}>
              <span class="tab-label">
                {label}
                {badge > 0 && (
                  <span class="badge" aria-label={t.confirmations.waiting(badge)}>
                    {badge}
                  </span>
                )}
              </span>
            </a>
          ))}
        </nav>
      )}
    </BackendContext.Provider>
  );
}

type AdminScreen = typeof import("./screens/Admin").default;
let adminScreen: AdminScreen | undefined;

/** Beheer is a separate chunk: participants never download it. */
function AdminLoader({ refreshKey }: { refreshKey: number }) {
  const [Screen, setScreen] = useState<AdminScreen | undefined>(() => adminScreen);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (Screen) return;
    import("./screens/Admin").then(
      (m) => {
        adminScreen = m.default;
        setScreen(() => m.default);
      },
      () => setFailed(true),
    );
  }, [Screen]);
  if (failed) return <ErrorState onRetry={() => location.reload()} />;
  if (!Screen) return <TodaySkeleton />;
  return <Screen refreshKey={refreshKey} />;
}

function Privacy({ back }: { back: string }) {
  // PLACEHOLDER: replace with the final privacy statement (to-do item 12, legal review).
  return (
    <div class="screen">
      <header class="page-head band">
        <h1 class="disp page-title">{t.privacyPage.title}</h1>
        <p class="lbl muted">{t.privacyPage.version}</p>
      </header>
      <p class="page-sub">{t.privacyPage.body}</p>
      <a class="link" href={back}>{t.privacyPage.back}</a>
    </div>
  );
}
