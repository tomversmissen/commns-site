import { useEffect, useState } from "preact/hooks";

export type AsyncState<T> =
  | { status: "loading"; data?: T }
  | { status: "error"; error: unknown; data?: T }
  | { status: "ready"; data: T };

/** Runs `fn` whenever a dependency changes. Keeps the previous data while reloading, so screens don't flash. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]): AsyncState<T> {
  const [state, setState] = useState<AsyncState<T>>({ status: "loading" });
  useEffect(() => {
    let alive = true;
    setState((s) => ({ status: "loading", data: s.data }));
    fn().then(
      (data) => alive && setState({ status: "ready", data }),
      (error) => alive && setState((s) => ({ status: "error", error, data: s.data })),
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
}
