// Client for the local editing engine (auto-edit-lab/tools/engine.py, 127.0.0.1 only).
import { useCallback, useEffect, useRef, useState } from "react";
import { editingMediaUrl, engineFetch, hasEngineBridge, uploadThroughBridge } from "./engine-client";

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

export const engineUrl = editingMediaUrl;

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
  effectIds: string[];   // the preset's effects (ids in the effect library), in order
  sampleCount: number;
  cover: string | null;
  hooks?: HookMode[];    // recommended openings; missing on older engines
}

/** One editing technique in the effect library: filter tags and a sample rendered on the demo digital human. */
export interface EffectItem {
  id: string;
  name: string;
  component: string;
  desc: string;
  category: string;    // 开场 / 关键词 / 章节 / 数据 / 讲解 / 画面 / 对比 / 引语 / 人物 / 情绪
  styles: string[];    // 财经 / 衬线 / 科普 / AI博主
  sources: string[];   // 参考 · <reference video>
  tags: string[];
  notes: string[];
  official: boolean;
  pending: boolean;    // no digital-human sample yet
  image: string | null;
  video: string | null;
  videoDuration?: number | null;
  usedBy: string[];
}

/** Caption look a user can change per preset; applies to the burned-in captions and the JianYing draft. */
export interface CaptionLook {
  font: string;
  size: number;              // px on a 1080×1920 frame
  color: string;             // #RRGGBB
  y: number;                 // top of the caption box, share of frame height
  stroke: { color: string; width: number };
  background: string;        // #RRGGBB or "none"
  backgroundOpacity: number;
  shadow: boolean;
  maxLines?: number;
}

export interface CaptionInfo {
  value: CaptionLook;        // in effect (with the user's changes)
  original: CaptionLook;     // the preset as shipped
  customized: boolean;
  editable: boolean;
  previewImage: string | null;
  fonts: { id: string; name: string; url: string }[];
}

export interface PresetDetail extends PresetSummary {
  font: string;
  palette: Record<string, string>;
  rhythm: { presenterShare?: number[]; changesPerMinute?: number };
  jianying: { captionFont?: string; textFont?: string; animations: Record<string, string>; sfx: Record<string, string> };
  effects: EffectItem[];
  caption?: CaptionInfo;     // missing on older engines
}

export type JobStatus = "queued" | "running" | "done" | "failed" | "planned" | "draft" | "review";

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
  credits?: { total: number; byFeature: Record<string, number> };   // NexCut credits actually spent (charged − refunded)
  estimate?: number | null;                                          // quote at submit time
  creditsError?: CreditsShortage | null;                             // the job stopped because the balance ran out
}

// ---------------------------------------------------------------- NexCut account (engine holds the tokens; never exposed)

export interface AccountState {
  billing: boolean;          // false when the engine runs with AUTOEDIT_BILLING=off
  loggedIn: boolean;
  user?: { id: string; name: string; email?: string; avatar?: string | null } | null;
  balance?: number | null;   // null when the account service is unreachable
  rechargeUrl?: string;
  error?: string;
  pending?: boolean;
  models?: Array<{ id: string; multiplier: number }>;   // 模型倍率（服务端价格表算的相对价格）
  /** 版本低于服务器的最低版本：整屏提示更新（UpgradeGate） */
  upgrade?: { currentVersion: string; minVersion: string; latestVersion?: string; downloadUrl: string; notes?: string };
}

export interface CreditsShortage {
  code: "INSUFFICIENT_CREDITS";
  error: string;
  required: number;
  balance: number | null;
  rechargeUrl: string | null;
}

export interface LoginStart {
  userCode: string;
  verificationUri: string;
  verificationUriComplete: string;
  expiresIn: number;
  interval: number;
}

export interface LoginPoll {
  status: "pending" | "approved" | "denied" | "expired" | "none" | "error";
  account?: AccountState;
  error?: string;
}

/** An engine error with its machine code (LOGIN_REQUIRED / INSUFFICIENT_CREDITS / BILLING_UNAVAILABLE …) and payload. */
export class EngineError extends Error {
  constructor(message: string, readonly code: string | undefined, readonly data: Record<string, unknown>) {
    super(message);
  }
}

async function postEngine<T>(path: string, body?: unknown): Promise<T> {
  const res = await engineFetch(`${ENGINE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = (await res.json()) as T & { error?: string; code?: string };
  if (!res.ok) throw new EngineError(json.error ?? `HTTP ${res.status}`, json.code, json as Record<string, unknown>);
  return json;
}

export const startLogin = () => postEngine<LoginStart>("/api/account/login");
export const pollLogin = () => postEngine<LoginPoll>("/api/account/login/poll");
export const logout = () => postEngine<{ loggedIn: false }>("/api/account/logout");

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

/** Rough cut before planning: remove pauses and retakes / only pauses / leave the recording as is. */
export type TrimMode = "full" | "pauses" | "none";
/** Background music: the director picks a mood from the built-in library, or none. */
export type BgmMode = "auto" | "none";

/** What a job produces: a JianYing draft only (fast), the finished MP4 only, or both. */
export type OutputMode = "draft" | "video" | "both";

export interface JobDetail extends JobSummary {
  scenes: { id: string; component: string; name: string; from?: string; to?: string; note: string }[];
  review: string;
  storyboard?: StoryboardScene[];   // missing on older engines
  log?: string;
}

/** One planned scene shown on the storyboard page before rendering. */
export interface StoryboardScene {
  id: string;
  component: string;
  name: string;
  start: number | null;
  end: number | null;
  said: string;
  shown: string[];
  note: string;
  variant: { key: string; value: string; options: string[] } | null;
  thumbs: string[];
}

/** GET a JSON endpoint; optional polling. Returns data, error and a reload callback. */
export function useEngine<T>(path: string | null, pollMs = 0) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const alive = useRef(true);
  const load = useCallback(async () => {
    if (!path) return;
    try {
      const res = await engineFetch(`${ENGINE}${path}`);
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
export async function uploadVideo(file: File, onProgress: (ratio: number) => void): Promise<string> {
  if (hasEngineBridge()) {
    const res = await uploadThroughBridge(`/api/uploads?name=${encodeURIComponent(file.name)}`, file, onProgress);
    const body = await res.json() as { upload?: string; error?: string };
    if (!res.ok || !body.upload) throw new Error(body.error ?? `HTTP ${res.status}`);
    return body.upload;
  }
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
  trim?: TrimMode;
  review?: boolean;
  bgm?: BgmMode;
}): Promise<JobSummary> {
  const res = await engineFetch(`${ENGINE}/api/jobs`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as JobSummary & { error?: string; code?: string };
  if (!res.ok) throw new EngineError(json.error ?? `HTTP ${res.status}`, json.code, json as unknown as Record<string, unknown>);
  return json;
}

export interface ExtractionJob {
  id: string;
  title: string;
  status: JobStatus;
  progress: number;
  stage: string;
  group: string | null;
  sourceTag?: string | null;   // filter tag the extracted effects carry in the library
  error: string | null;
  url: string | null;
  createdAt: number;
  thumb: string | null;
  log: string;
}

export async function createExtraction(body: { upload?: string; url?: string; name?: string }): Promise<ExtractionJob> {
  const res = await engineFetch(`${ENGINE}/api/extractions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as ExtractionJob & { error?: string };
  if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
  return json;
}

async function call(method: string, path: string, body?: unknown): Promise<Record<string, unknown>> {
  const res = await engineFetch(`${ENGINE}${path}`, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = (await res.json()) as Record<string, unknown> & { error?: string };
  if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
  return json;
}

/** Storyboard review: delete a scene or switch its look; confirm to render; or have the director plan again. */
export const editScene = (id: string, scene: string, body: { delete?: boolean; variant?: string }) =>
  call("POST", `/api/jobs/${encodeURIComponent(id)}/scenes/${encodeURIComponent(scene)}`, body) as Promise<{ storyboard?: StoryboardScene[] }>;
export const confirmRender = (id: string) => call("POST", `/api/jobs/${encodeURIComponent(id)}/render`);
export const replanJob = (id: string) => call("POST", `/api/jobs/${encodeURIComponent(id)}/replan`);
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
export async function uploadMaterial(file: File, folder: string | null, onProgress: (ratio: number) => void): Promise<MaterialItem> {
  if (hasEngineBridge()) {
    const query = `name=${encodeURIComponent(file.name)}${folder ? `&folder=${encodeURIComponent(folder)}` : ""}`;
    const res = await uploadThroughBridge(`/api/materials/upload?${query}`, file, onProgress);
    const body = await res.json() as MaterialItem & { error?: string };
    if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
    return body;
  }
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
  effects: string[];
}

export const createPreset = (body: PresetInput) => call("POST", "/api/presets", body);
export const updatePreset = (id: string, body: Partial<PresetInput>) =>
  call("PATCH", `/api/presets/${encodeURIComponent(id)}`, body);
/** Release builds have no local director or decomposition; users request an official breakdown instead. */
export interface EngineHealth {
  ok: boolean;
  features?: { localDirector: boolean; localExtract: boolean };
}

export type BreakdownStatus = "pending" | "accepted" | "published" | "rejected";

export interface BreakdownRequest {
  id: string;
  url: string;
  note: string;
  status: BreakdownStatus;
  adminNote?: string | null;
  presetId?: string | null;
  createdAt: string;
}

export const requestBreakdown = (body: { url: string; note: string }) =>
  call("POST", "/api/breakdown-requests", body) as unknown as Promise<BreakdownRequest>;

/** Save only the fields that differ from the preset as shipped; null restores it. */
export const setPresetCaption = (id: string, caption: Partial<CaptionLook> | null) =>
  call("PATCH", `/api/presets/${encodeURIComponent(id)}/caption`, { caption }) as unknown as Promise<PresetDetail>;
export const deletePreset = (id: string) => call("DELETE", `/api/presets/${encodeURIComponent(id)}`);
export const updateEffect = (id: string, body: { name?: string }) => call("PATCH", `/api/effects/${encodeURIComponent(id)}`, body);
export const deleteEffect = (id: string) => call("DELETE", `/api/effects/${encodeURIComponent(id)}`);
