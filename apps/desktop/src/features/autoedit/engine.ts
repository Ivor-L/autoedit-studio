// Client for the local editing engine (auto-edit-lab/tools/engine.py, 127.0.0.1 only).
import { useCallback, useEffect, useRef, useState } from "react";

export const ENGINE = "http://127.0.0.1:47321";

export const engineUrl = (path: string | null | undefined): string | undefined => (path ? `${ENGINE}${path}` : undefined);

export interface PresetSummary {
  id: string;
  title: string;
  summary: string;
  tags: string[];
  official: boolean;
  sampleCount: number;
  cover: string | null;
}

export interface PresetSample {
  key: string;
  component: string;
  name: string;
  desc: string;
  image: string;
  video: string | null;
  videoDuration?: number;
  from: string;
  note: string;
}

export interface PresetDetail extends PresetSummary {
  font: string;
  palette: Record<string, string>;
  rhythm: { presenterShare?: number[]; changesPerMinute?: number };
  jianying: { captionFont?: string; textFont?: string; animations: Record<string, string>; sfx: Record<string, string> };
  samples: PresetSample[];
}

export type JobStatus = "queued" | "running" | "done" | "failed" | "planned" | "draft";

export interface JobSummary {
  id: string;
  title: string;
  style: string;
  status: JobStatus;
  progress: number;
  stage: string;
  updatedAt: number;
  sceneCount: number;
  duration: number | null;
  thumb: string | null;
  video: string | null;
  drafts: string[];
}

export interface JobDetail extends JobSummary {
  scenes: { id: string; component: string; name: string; from?: string; to?: string; note: string }[];
  review: string;
}

/** GET a JSON endpoint; optional polling. Returns data, error and a reload callback. */
export function useEngine<T>(path: string | null, pollMs = 0) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const alive = useRef(true);
  const load = useCallback(async () => {
    if (!path) return;
    try {
      const res = await fetch(`${ENGINE}${path}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as T;
      if (alive.current) {
        setData(json);
        setError(null);
      }
    } catch (err) {
      if (alive.current) setError(err instanceof Error ? err.message : String(err));
    }
  }, [path]);
  useEffect(() => {
    alive.current = true;
    void load();
    if (!pollMs) return () => { alive.current = false; };
    const timer = window.setInterval(() => void load(), pollMs);
    return () => {
      alive.current = false;
      window.clearInterval(timer);
    };
  }, [load, pollMs]);
  return { data, error, reload: load };
}
