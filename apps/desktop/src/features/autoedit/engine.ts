// Client for the local editing engine (auto-edit-lab/tools/engine.py, 127.0.0.1 only).
import { useCallback, useEffect, useRef, useState } from "react";

/** Close a modal with Escape. */
export function useEscape(onClose: () => void) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
}

export const ENGINE = "http://127.0.0.1:47321";

export const engineUrl = (path: string | null | undefined): string | undefined => (path ? `${ENGINE}${path}` : undefined);

export type BaseStyle = "serif" | "default" | "kepu";

/** Opening (hook) packaging the engine can put on the first seconds; a preset lists the ones it recommends. */
export type HookMode = "frame" | "circle" | "blur" | "tear" | "spot";
/** Per job: no opening (default), let the director pick from the preset's recommendations, or a fixed mode. */
export type HookChoice = "none" | "auto" | HookMode;

export interface PresetSummary {
  id: string;
  title: string;
  summary: string;
  tags: string[];
  official: boolean;
  base: BaseStyle;
  groups: { id: string; title: string }[];
  sampleCount: number;
  cover: string | null;
  richness?: Richness;   // missing when an older engine is still running
  hooks?: HookMode[];    // recommended openings; missing on older engines
}

/** How complete a preset is: weighted coverage of effect categories its base look can render, plus what to add. */
export interface Richness {
  score: number;
  level: string;
  usableEffects: number;
  unusableEffects: number;
  categories: { key: string; label: string; count: number }[];
  suggestions: {
    key: string;
    label: string;
    hint: string;
    find: string;
    missing: boolean;
    groups: { id: string; title: string; count: number }[];
  }[];
  unreachable: string[];
}

/** One editing technique inside an effect group. */
export interface EffectItem {
  id: string;
  name: string;
  component: string;
  desc: string;
  from: string;
  image: string | null;
  video: string | null;
}

export interface GroupSummary {
  id: string;
  title: string;
  official: boolean;
  base: BaseStyle;
  desc: string;
  tags: string[];
  effectCount: number;
  cover: string | null;
  source: string;
  createdAt: number;
  usedBy: string[];
  categories: string[];
}

export interface GroupDetail extends GroupSummary {
  notes: string;
  effects: EffectItem[];
  analysis: string;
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
  groupDetails: { id: string; title: string; official: boolean; effects: EffectItem[] }[];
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
  error?: string | null;
  output?: OutputMode;
  publish?: PublishState;   // titles + covers, generated in the background after the cut
}

export type PublishState = "none" | "running" | "ready" | "failed";
export type CoverSize = "3x4" | "9x16";

/** Titles and covers of a finished job (tools/publish.py in the engine). */
export interface PublishDetail {
  state: PublishState;
  error?: string;
  douyin: { titles: string[]; desc: string } | null;
  xhs: { titles: string[]; body: string; tags: string[] } | null;
  cover: { kicker: string; main: string; sub: string } | null;
  covers: Partial<Record<CoverSize, string | null>>;
  frames: (string | null)[];
  frame: number;
}

/** What a job produces: a JianYing draft only (fast), the finished MP4 only, or both. */
export type OutputMode = "draft" | "video" | "both";

export interface JobDetail extends JobSummary {
  scenes: { id: string; component: string; name: string; from?: string; to?: string; note: string }[];
  review: string;
  log?: string;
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

/** Upload a video to the engine with progress (XHR: fetch has no upload progress). Returns the engine-side path. */
export function uploadVideo(file: File, onProgress: (ratio: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${ENGINE}/api/uploads?name=${encodeURIComponent(file.name)}`);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    };
    xhr.onload = () => {
      try {
        const body = JSON.parse(xhr.responseText) as { upload?: string; error?: string };
        if (xhr.status >= 200 && xhr.status < 300 && body.upload) resolve(body.upload);
        else reject(new Error(body.error ?? `HTTP ${xhr.status}`));
      } catch {
        reject(new Error(`HTTP ${xhr.status}`));
      }
    };
    xhr.onerror = () => reject(new Error("engine unreachable"));
    xhr.send(file);
  });
}

/** Where image components get their pictures: none (text effects only), stock photos, AI images, or my materials. */
export type MaterialSource = "none" | "stock" | "ai" | "mine";

export async function createJob(body: {
  upload: string;
  preset: string;
  title: string;
  materials: MaterialSource;
  materialsFolder?: string;
  output: OutputMode;
  hook?: HookChoice;
}): Promise<JobSummary> {
  const res = await fetch(`${ENGINE}/api/jobs`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as JobSummary & { error?: string };
  if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
  return json;
}

export interface ExtractionJob {
  id: string;
  title: string;
  status: JobStatus;
  progress: number;
  stage: string;
  group: string | null;
  error: string | null;
  url: string | null;
  createdAt: number;
  thumb: string | null;
  log: string;
}

export async function createExtraction(body: { upload?: string; url?: string; name?: string }): Promise<ExtractionJob> {
  const res = await fetch(`${ENGINE}/api/extractions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as ExtractionJob & { error?: string };
  if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
  return json;
}

async function call(method: string, path: string, body?: unknown): Promise<Record<string, unknown>> {
  const res = await fetch(`${ENGINE}${path}`, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = (await res.json()) as Record<string, unknown> & { error?: string };
  if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
  return json;
}

export const deleteJob = (id: string) => call("DELETE", `/api/jobs/${encodeURIComponent(id)}`);
export const downloadJob = (id: string) => call("POST", `/api/jobs/${encodeURIComponent(id)}/download`);
/** Regenerate titles + covers; with frame, only re-render the covers from that candidate frame (no model call). */
export const startPublish = (id: string, body: { frame?: number; titles?: boolean } = {}) =>
  call("POST", `/api/jobs/${encodeURIComponent(id)}/publish`, body);
export const downloadCover = (id: string, size: CoverSize) =>
  call("POST", `/api/jobs/${encodeURIComponent(id)}/cover/${size}/download`);
/** Open JianYing. While JianYing is already running it only lists drafts that existed when it started: for a newer
 * draft the engine answers needsRestart, and a second call with restart quits JianYing (it autosaves) and reopens it. */
export const openJianying = (job?: string, restart = false) =>
  call("POST", "/api/jianying/open", { job, restart }) as Promise<{ message: string; needsRestart?: boolean }>;

export interface MaterialFolder {
  id: string;
  name: string;
  count: number;
  cover: string | null;
  createdAt: number;
}

export interface MaterialItem {
  id: string;
  folder: string | null;
  name: string;
  kind: "image" | "video";
  file: string | null;
  thumb: string | null;
  width: number;
  height: number;
  duration: number;
  orientation: string;
  tags: string[];
  desc: string;
  status: "tagging" | "ready" | "failed";
  error: string | null;
  createdAt: number;
}

/** Upload one material file (image or video) into a folder; the engine tags it in the background. */
export function uploadMaterial(file: File, folder: string | null, onProgress: (ratio: number) => void): Promise<MaterialItem> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const query = `name=${encodeURIComponent(file.name)}${folder ? `&folder=${encodeURIComponent(folder)}` : ""}`;
    xhr.open("POST", `${ENGINE}/api/materials/upload?${query}`);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    };
    xhr.onload = () => {
      try {
        const body = JSON.parse(xhr.responseText) as MaterialItem & { error?: string };
        if (xhr.status >= 200 && xhr.status < 300) resolve(body);
        else reject(new Error(body.error ?? `HTTP ${xhr.status}`));
      } catch {
        reject(new Error(`HTTP ${xhr.status}`));
      }
    };
    xhr.onerror = () => reject(new Error("engine unreachable"));
    xhr.send(file);
  });
}

export const createFolder = (name: string) => call("POST", "/api/materials/folders", { name });
export const renameFolder = (id: string, name: string) => call("PATCH", `/api/materials/folders/${encodeURIComponent(id)}`, { name });
export const deleteFolder = (id: string) => call("DELETE", `/api/materials/folders/${encodeURIComponent(id)}`);
export const updateMaterial = (id: string, body: { name?: string; tags?: string[]; folder?: string }) =>
  call("PATCH", `/api/materials/${encodeURIComponent(id)}`, body);
export const deleteMaterial = (id: string) => call("DELETE", `/api/materials/${encodeURIComponent(id)}`);
export const retagMaterial = (id: string) => call("POST", `/api/materials/${encodeURIComponent(id)}/retag`);

export interface PresetInput {
  title: string;
  base: BaseStyle;
  groups: string[];
}

export const createPreset = (body: PresetInput) => call("POST", "/api/presets", body);
export const updatePreset = (id: string, body: Partial<PresetInput>) =>
  call("PATCH", `/api/presets/${encodeURIComponent(id)}`, body);
export const deletePreset = (id: string) => call("DELETE", `/api/presets/${encodeURIComponent(id)}`);
export const updateGroup = (id: string, body: { title?: string; removeEffects?: string[] }) =>
  call("PATCH", `/api/groups/${encodeURIComponent(id)}`, body);
export const deleteGroup = (id: string) => call("DELETE", `/api/groups/${encodeURIComponent(id)}`);
