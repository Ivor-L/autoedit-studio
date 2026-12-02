// Small helpers shared by the content-factory pages.
import { useCallback, useEffect, useRef, useState } from "react";
import { useAppStore } from "../../stores/app-store";
import { openDraftHome } from "../autoedit/draftHome";
import { ACCOUNT_EVENT } from "../autoedit/AutoeditAccount";
import { CloudError, cloudErrorText } from "./cloud";
import { PROFILE_EVENT, profileScopeKey } from "./profileScope";
import { useFactoryText } from "./text";

// Last loaded value per cache key, so a page opened again (e.g. switching hub tabs) shows it
// at once while it refreshes. Cleared when the signed-in account changes.
const lastLoaded = new Map<string, unknown>();
let cacheEpoch = 0;
if (typeof window !== "undefined") for (const event of [ACCOUNT_EVENT, PROFILE_EVENT]) window.addEventListener(event, () => { cacheEpoch += 1; lastLoaded.clear(); });
const scopedKey = (key: string) => `${profileScopeKey()}:${key}`;

/** Test hooks: seed or forget cached values. */
export function primePolledCache(key: string, value: unknown) {
  lastLoaded.set(scopedKey(key), value);
}

export function clearPolledCache() {
  lastLoaded.clear();
}

/**
 * Load async data, optionally polling; never writes after unmount.
 * With a cacheKey the last value is shown immediately on remount and refreshed in the background.
 */
export function usePolled<T>(fetcher: ((signal: AbortSignal, publish: (value: T) => void) => Promise<T>) | null, pollMs = 0, cacheKey?: string) {
  const tx = useFactoryText();
  cacheKey = cacheKey === undefined ? undefined : scopedKey(cacheKey);
  const timeoutText = useRef(tx.readTimeout); timeoutText.current = tx.readTimeout;
  const cached = cacheKey !== undefined && lastLoaded.has(cacheKey) ? (lastLoaded.get(cacheKey) as T) : null;
  const [data, setDataState] = useState<T | null>(cached);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(fetcher) && cached === null);
  const alive = useRef(true), sequence = useRef(0), edits = useRef(0);
  const active = useRef<{ controller: AbortController; promise: Promise<void>; again: boolean } | null>(null);
  const fetchRef = useRef(fetcher); fetchRef.current = fetcher;
  const keyRef = useRef(cacheKey); keyRef.current = cacheKey;
  const ownerKey = profileScopeKey();
  const setData = useCallback((next: T | null | ((prev: T | null) => T | null)) => {
    if (!alive.current || ownerKey !== profileScopeKey()) return;
    edits.current += 1;
    setDataState((prev) => {
      const value = typeof next === "function" ? (next as (prev: T | null) => T | null)(prev) : next;
      if (keyRef.current !== undefined) {
        if (value === null) lastLoaded.delete(keyRef.current);
        else lastLoaded.set(keyRef.current, value);
      }
      return value;
    });
  }, [ownerKey]);
  const load = useCallback((refresh = false): Promise<void> => {
    if (active.current) { if (refresh) active.current.again = true; return active.current.promise; }
    const run = fetchRef.current;
    if (!run) return Promise.resolve();
    const controller = new AbortController(), at = ++sequence.current, epoch = cacheEpoch, editAt = edits.current;
    const current = () => alive.current && at === sequence.current && epoch === cacheEpoch && !controller.signal.aborted;
    const publish = (value: T) => {
      if (!current() || editAt !== edits.current) return;
      setDataState(value); setError(null);
      if (keyRef.current !== undefined) lastLoaded.set(keyRef.current, value);
    };
    setError(null);
    let timer: ReturnType<typeof setTimeout> | undefined;
    let onAbort: () => void = () => {};
    const deadline = new Promise<never>((_resolve, reject) => {
      onAbort = () => reject(new DOMException("Aborted", "AbortError"));
      controller.signal.addEventListener("abort", onAbort, { once: true });
      timer = setTimeout(() => { reject(new CloudError("server", "", 408, "READ_TIMEOUT")); controller.abort(); }, 15000);
    });
    const entry = { controller, promise: Promise.resolve(), again: false };
    const promise = (async () => {
      try { publish(await Promise.race([Promise.resolve().then(() => run(controller.signal, publish)), deadline])); }
      catch (err) {
        if (alive.current && at === sequence.current && epoch === cacheEpoch) setError(err instanceof CloudError && err.code === "READ_TIMEOUT" ? timeoutText.current : cloudErrorText(err));
      } finally {
        clearTimeout(timer); controller.signal.removeEventListener("abort", onAbort);
        if (alive.current && at === sequence.current && epoch === cacheEpoch) setLoading(false);
        if (at === sequence.current) {
          const again = entry.again || editAt !== edits.current;
          active.current = null;
          if (again && alive.current && epoch === cacheEpoch) await load();
        }
      }
    })();
    entry.promise = promise; active.current = entry;
    return promise;
  }, []);
  const enabled = fetcher !== null;
  useEffect(() => {
    alive.current = true;
    const cancel = () => { sequence.current += 1; active.current?.controller.abort(); active.current = null; };
    const accountChanged = () => { cancel(); edits.current += 1; setDataState(null); setError(null); setLoading(enabled); if (enabled) void load(); };
    window.addEventListener(ACCOUNT_EVENT, accountChanged);
    window.addEventListener(PROFILE_EVENT, accountChanged);
    if (enabled) void load();
    const timer = enabled && pollMs ? window.setInterval(() => void load(), pollMs) : null;
    return () => { alive.current = false; cancel(); window.removeEventListener(ACCOUNT_EVENT, accountChanged); window.removeEventListener(PROFILE_EVENT, accountChanged); if (timer) window.clearInterval(timer); };
  }, [enabled, load, pollMs]);
  return { data, error, loading, reload: useCallback(() => load(true), [load]), setData };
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
