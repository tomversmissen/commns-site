import { createContext } from "preact";
import { useContext } from "preact/hooks";
import type { Backend } from "./types";

/** Mock mode exists only in `vite --mode mock`. MODE is a build-time constant, so a production build drops the mock entirely. */
export const IS_MOCK = import.meta.env.MODE === "mock";

export async function loadBackend(): Promise<Backend | null> {
  if (IS_MOCK) {
    const { createMockBackend } = await import("./mock");
    return createMockBackend();
  }
  // The Supabase backend is added in the next step.
  return null;
}

export const BackendContext = createContext<Backend | null>(null);

export function useBackend(): Backend {
  const b = useContext(BackendContext);
  if (!b) throw new Error("No backend");
  return b;
}
