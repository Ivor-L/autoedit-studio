// Small helpers shared by the content-factory pages.
import { useCallback, useEffect, useRef, useState } from "react";
import { useAppStore } from "../../stores/app-store";
import { openDraftHome } from "../autoedit/draftHome";
import { cloudErrorText } from "./cloud";

/** Load async data, optionally polling; never writes after unmount. */
export function usePolled<T>(fetcher: (() => Promise<T>) | null, pollMs = 0) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(fetcher));
  const alive = useRef(true);
  const fetchRef = useRef(fetcher);
  fetchRef.current = fetcher;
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
  }, []);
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
