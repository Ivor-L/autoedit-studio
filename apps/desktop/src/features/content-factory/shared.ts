// Small helpers shared by the content-factory pages.
import { useCallback, useEffect, useRef, useState } from "react";
import { useAppStore } from "../../stores/app-store";
import { openDraftHome } from "../autoedit/draftHome";
import { ACCOUNT_EVENT } from "../autoedit/AutoeditAccount";
import { cloudErrorText } from "./cloud";

// Last loaded value per cache key, so a page opened again (e.g. switching hub tabs) shows it
// at once while it refreshes. Cleared when the signed-in account changes.
const lastLoaded = new Map<string, unknown>();
if (typeof window !== "undefined") window.addEventListener(ACCOUNT_EVENT, () => lastLoaded.clear());

/** Test hooks: seed or forget cached values. */
export function primePolledCache(key: string, value: unknown) {
  lastLoaded.set(key, value);
}

export function clearPolledCache() {
  lastLoaded.clear();
}

/**
 * Load async data, optionally polling; never writes after unmount.
 * With a cacheKey the last value is shown immediately on remount and refreshed in the background.
 */
export function usePolled<T>(fetcher: (() => Promise<T>) | null, pollMs = 0, cacheKey?: string) {
  const cached = cacheKey !== undefined && lastLoaded.has(cacheKey) ? (lastLoaded.get(cacheKey) as T) : null;
  const [data, setDataState] = useState<T | null>(cached);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(fetcher) && cached === null);
  const alive = useRef(true);
  const fetchRef = useRef(fetcher);
  fetchRef.current = fetcher;
  const keyRef = useRef(cacheKey);
  keyRef.current = cacheKey;
  const setData = useCallback((next: T | null | ((prev: T | null) => T | null)) => {
    setDataState((prev) => {
      const value = typeof next === "function" ? (next as (prev: T | null) => T | null)(prev) : next;
      if (keyRef.current !== undefined) {
        if (value === null) lastLoaded.delete(keyRef.current);
        else lastLoaded.set(keyRef.current, value);
      }
      return value;
    });
  }, []);
  const load = useCallback(async () => {
    const run = fetchRef.current;
    if (!run) return;
    try {
      const value = await run();
      if (alive.current) { setData(value); setError(null); }
    } catch (err) {
      if (alive.current) setError(cloudErrorText(err));
    } finally {
      if (alive.current) setLoading(false);
    }
  }, [setData]);
  const enabled = fetcher !== null;
  useEffect(() => {
    alive.current = true;
    if (!enabled) return () => { alive.current = false; };
    void load();
    if (!pollMs) return () => { alive.current = false; };
    const timer = window.setInterval(() => void load(), pollMs);
    return () => { alive.current = false; window.clearInterval(timer); };
  }, [enabled, load, pollMs]);
  return { data, error, loading, reload: load, setData };
}

/** Hand a task to the agent: open a fresh draft chat and send the prompt as its first message. */
export async function startAgentTask(prompt: string): Promise<boolean> {
  openDraftHome();
  return useAppStore.getState().sendPrompt(prompt);
}

/** Navigate to another NexCut page. */
export function goToPage(page: Parameters<ReturnType<typeof useAppStore.getState>["setPage"]>[0]) {
  useAppStore.getState().setPage(page);
}

/** A random idempotency key for paid requests; reused on retry of the same action. */
export const idempotencyKey = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

export const URL_PATTERN = /^https?:\/\/\S+$/i;
