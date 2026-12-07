// Content-factory cloud client. The local editing engine holds the NexCut account token
// (device-code login) and forwards /api/cloud/<path> to the backend's /api/nexcut/<path>,
// so the renderer never sees the token and only talks to 127.0.0.1 like the editing pages.
import type { WritingDnaProfile } from "@pi-desktop/shared";
import type { TopicBrief } from "./discovery";
import { hydrateStructuredIdea } from "./topicBoardIdeas";
import type { InspirationBreakdown, BreakdownStatus, TopicOrigin, TopicReference, StructuredTopic } from "./breakdown";
import { assertProfileScope, profileScope, profileScopeManaged, scopedCloudPath } from "./profileScope";
import { api } from "../../lib/api";
import { ENGINE } from "../autoedit/engine";
import { engineFetch } from "../autoedit/engine-client";

export const CLOUD_BASE = `${ENGINE}/api/cloud/content`;

/** Why a cloud call failed, in the terms a page can act on. */
export type CloudErrorKind =
  | "engine" // local engine not running or not reachable
  | "login" // not logged in, or the login expired / lacks permission
  | "credits" // balance too low (402)
  | "invalid" // the request was rejected (400 / 422)
  | "missing" // the item does not exist (404)
  | "server"; // anything else

export class CloudError extends Error {
  constructor(
    readonly kind: CloudErrorKind,
    message: string,
    readonly status = 0,
    readonly code = "",
  ) {
    super(message);
    this.name = "CloudError";
  }
}

export function classifyStatus(status: number): CloudErrorKind {
  if (status === 401 || status === 403) return "login";
  if (status === 402) return "credits";
  if (status === 400 || status === 409 || status === 422) return "invalid";
  if (status === 404) return "missing";
  return "server";
}

interface Envelope<T> {
  ok?: boolean;
  data?: T;
  error?: { code?: string; message?: string };
  detail?: unknown;
}

/** The backend's own (Chinese) rule message from a FastAPI validation list; generic otherwise. */
function validationMessage(detail: unknown[]): string {
  for (const item of detail) {
    const msg = typeof (item as { msg?: unknown })?.msg === "string" ? (item as { msg: string }).msg : "";
    const own = msg.replace(/^Value error,\s*/, "");
    if (own !== msg && own.trim()) return own.trim();
  }
  return "输入不符合要求";
}

function errorFields(body: Envelope<unknown> | null): { code: string; message: string } {
  const detail = body?.detail;
  if (detail && typeof detail === "object" && !Array.isArray(detail)) {
    const record = detail as { code?: unknown; message?: unknown };
    return { code: String(record.code ?? ""), message: String(record.message ?? "") };
  }
  if (typeof detail === "string") return { code: "", message: detail };
  if (Array.isArray(detail)) return { code: "VALIDATION", message: validationMessage(detail) };
  return { code: body?.error?.code ?? "", message: body?.error?.message ?? "" };
}

/** Unwrap one backend response; exported for tests. */
export async function readCloudResponse<T>(response: Response): Promise<T> {
  let body: Envelope<T> | null = null;
  try { body = (await response.json()) as Envelope<T>; } catch { body = null; }
  if (response.ok && body && body.ok !== false) return (body.data ?? (body as T)) as T;
  const { code, message } = errorFields(body);
  const kind = response.ok ? "server" : classifyStatus(response.status);
  throw new CloudError(kind, message || `HTTP ${response.status}`, response.status, code);
}

export async function cloudRequest<T>(
  path: string,
  init: { method?: string; body?: unknown; form?: FormData; signal?: AbortSignal } = {},
  fetchImpl: typeof fetch = engineFetch as typeof fetch,
): Promise<T> {
  const scope = profileScope();
  if (profileScopeManaged() && !scope.profileId && !/^\/profiles(?:[/?]|$)/.test(path)) throw new DOMException("Profile context loading", "AbortError");
  const scopedPath = scopedCloudPath(path, scope);
  // IPC does not forward arbitrary headers; profileId MUST travel in the query.
  if (scope.accountId && init.method && init.method !== "GET") {
    const owner = await api.nexcutAccountStatus();
    assertProfileScope(scope);
    if (!owner.loggedIn || owner.user?.id !== scope.accountId) throw new CloudError("login", "Account changed", 401);
  }
  init.signal?.throwIfAborted();
  const headers: Record<string, string> = {};
  let body: BodyInit | undefined;
  if (init.form) body = init.form;
  else if (init.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(init.body);
  }
  let response: Response;
  try {
    response = await fetchImpl(`${CLOUD_BASE}${scopedPath}`, { method: init.method ?? "GET", headers, body, signal: init.signal });
  } catch (error) {
    if ((error as { name?: string }).name === "AbortError") throw error;
    throw new CloudError("engine", "剪辑引擎没在运行");
  }
  const result = await readCloudResponse<T>(response);
  assertProfileScope(scope);
  return result;
}

/** Bounded read only: cancellation never replays a mutation or a paid job. */
export const CLOUD_READ_TIMEOUT_MS = 10000;
export async function cloudRead<T>(path: string, options: { signal?: AbortSignal; timeoutMs?: number } = {}): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let cancel: () => void = () => {};
  const interrupted = new Promise<never>((_resolve, reject) => {
    cancel = () => { controller.abort(); reject(new DOMException("Aborted", "AbortError")); };
    options.signal?.addEventListener("abort", cancel, { once: true });
    timer = setTimeout(() => {
      reject(new CloudError("server", "读取超时，请重试", 408, "READ_TIMEOUT")); controller.abort();
    }, options.timeoutMs ?? CLOUD_READ_TIMEOUT_MS);
    if (options.signal?.aborted) cancel();
  });
  try {
    if (controller.signal.aborted) return await interrupted;
    return await Promise.race([cloudRequest<T>(path, { signal: controller.signal }), interrupted]);
  } finally {
    clearTimeout(timer); options.signal?.removeEventListener("abort", cancel);
  }
}

// ---- Typed endpoints (backend: apps/api/app/routes/nexcut_content.py, branch
// feat/nexcut-content-factory-api). Responses are unwrapped to the item itself. ----

export interface Inspiration {
  asTemplate?: boolean;
  id: string;
  profileId?: string;
  origin?: TopicOrigin;
  reference?: TopicReference;
  topicBrief?: StructuredTopic;
  breakdownStatus?: BreakdownStatus;
  breakdownError?: string | null;
  breakdown?: InspirationBreakdown | null;
  actualCredits?: number;
  title: string;
  body: string;
  platform?: string;
  sourceType: string;
  sourceLabel?: string;
  sourceUrl?: string;
  author?: string;
  authorAvatarUrl?: string;
  coverUrl?: string;
  videoUrl?: string;
  summary?: string;
  transcript?: string;
  transcriptStatus?: string;
  transcriptExecution?: "local" | "server" | "cloud";
  /** Snapshot hint only; never substitutes for a fresh source quote. */
  transcriptCloudAuthorization?: boolean;
  transcriptModel?: string;
  analysis?: { hook?: string; structure?: string[]; learnable?: string[]; dependencies?: string[] } & Record<string, unknown>;
  createdAt?: string;
  mediaType?: string;
  /** Image notes: the note's pictures (proxied). */
  mediaUrls?: string[];
  publishedAt?: string | null;
  likes?: number;
  collects?: number;
  comments?: number;
  shares?: number;
}

export interface CollectionJob {
  jobId: string;
  status: string;
  requestCount?: number;
  completedRequests?: number;
  itemCount?: number;
  inspirationIds: string[];
  error?: string | null;
}

export interface RadarCreator {
  avatarUrl?: string;
  profileUrl?: string;
  /** Optional provider metadata; absent means unknown, not zero. */
  followerCount?: number | null;
  id?: string;
  name: string;
  platform?: string;
  accountRef?: string;
  enabled?: boolean;
}

export interface CreatorLookupJob {
  jobId: string;
  status: "processing" | "completed" | "failed";
  credits: number;
  result: { creator?: RadarCreator };
  error?: string | null;
}

export interface RadarConfig {
  keywords: string[];
  /** New follows store a verified platform account identifier, never a display nickname. */
  creators: RadarCreator[];
  platforms: string[];
  schedule: string;
}

export interface RadarState {
  config: RadarConfig;
  nextRunAt: string | null;
  /** False when the collection provider is not configured on the server. */
  serviceAvailable: boolean;
}

export interface RadarCreatorSuggestion {
  name: string;
  platform?: string;
  reason?: string;
}
export interface RadarSuggestion {
  keywords: string[];
  creators: RadarCreatorSuggestion[];
}

/** Normalize the service contract and older string suggestions without coercing objects. */
function radarSuggestions(value: unknown): RadarSuggestion {
  if (!value || typeof value !== "object" || !("keywords" in value) || !Array.isArray(value.keywords)) {
    throw new CloudError("server", "Invalid keyword suggestions", 502);
  }
  const keywords = [...new Set(value.keywords.filter((item): item is string => typeof item === "string")
    .map(item => item.trim()).filter(item => item.length > 0 && item.length <= 20))].slice(0, 10);
  if (!keywords.length) throw new CloudError("server", "No usable keyword suggestions", 502);
  const rows = "creators" in value && Array.isArray(value.creators) ? value.creators : [];
  const creators: RadarCreatorSuggestion[] = [];
  for (const row of rows) {
    const item: unknown = typeof row === "string" ? { name: row } : row;
    if (!item || typeof item !== "object" || !("name" in item) || typeof item.name !== "string") continue;
    const name = item.name.trim().slice(0, 30);
    if (!name || creators.some(creator => creator.name === name)) continue;
    creators.push({ name,
      ...("platform" in item && typeof item.platform === "string" && ["小红书", "抖音", "视频号"].includes(item.platform) ? { platform: item.platform } : {}),
      ...("reason" in item && typeof item.reason === "string" && item.reason.trim() ? { reason: item.reason.trim().slice(0, 60) } : {}),
    });
    if (creators.length === 10) break;
  }
  return { keywords, creators };
}

export interface RadarRunPlan {
  requestCount: number;
  /** Credits the run will reserve (released if it finds nothing). */
  credits: number;
  totalCredits?: number | null;
  balance?: number;
  enabled?: boolean;
  requiresConfirmation?: boolean;
  jobId?: string;
  status?: string;
}

export interface ScriptVersion {
  provenance?: { kind: "asr"; upload: string; jobId: string };
  title: string;
  titles?: string[];
  script: string;
}

export interface ScriptMaterial {
  id: string;
  title: string;
  kind: "text" | "file" | "link";
  role: "fact" | "reference";
  text?: string;
  url?: string;
}

export interface CloudStyle {
  id: string;
  name: string;
  status: string;
  summary?: string;
  documentCount?: number;
  updatedAt?: string;
}

export interface Avatar {
  id: string;
  name: string;
  sourceType: "IMAGE" | "VIDEO";
  avatar?: string;
  imageUrl?: string;
  videoUrl?: string;
  voiceUrl?: string;
}

export interface PresenterJob {
  jobId: string;
  status: "queued" | "processing" | "completed" | "failed" | "cancelled" | string;
  progress?: number;
  videoUrl?: string | null;
  coverUrl?: string | null;
  error?: string | null;
  createdAt?: string;
}

const enc = encodeURIComponent;
const items = <T>(value: { items?: T[] }) => value.items ?? [];

/** The idea list is paged by the backend (100 per page at most); read pages up to this many items. */
export const MAX_INSPIRATIONS = 500;

async function allInspirations(source?: string, options: { signal?: AbortSignal; onPage?: (items: Inspiration[]) => void } = {}): Promise<Inspiration[]> {
  const scope = profileScope();
  const all: Inspiration[] = [];
  let cursor: string | null = "0";
  const seen = new Set<string>();
  while (cursor !== null && all.length < MAX_INSPIRATIONS) {
    if (options.signal?.aborted) throw new DOMException("Aborted", "AbortError");
    if (seen.has(cursor)) break;
    seen.add(cursor);
    const query: string = `limit=100&cursor=${enc(cursor)}${source ? `&source=${enc(source)}` : ""}`;
    const page = await cloudRead<{ items?: Inspiration[]; nextCursor?: string | null }>(`/inspirations?${query}`, { signal: options.signal });
    if (options.signal?.aborted) throw new DOMException("Aborted", "AbortError");
    assertProfileScope(scope);
    all.push(...(page.items ?? []).map(hydrateStructuredIdea));
    options.onPage?.(all.slice(0, MAX_INSPIRATIONS));
    cursor = page.nextCursor ?? null;
  }
  return all.slice(0, MAX_INSPIRATIONS);
}

/** Collection is not ASR consent. A cloud service with unavailable pricing may still save sources. */
async function requireLocalTranscription(): Promise<void> {
  try {
    const value = await cloudRead<{ version: number; execution: string; model?: string }>("/asr/capabilities");
    if (value?.version === 1 && value.execution === "cloud" && value.model === "qwen3-asr-flash-filetrans") return;
    throw new CloudError("invalid", "Transcription capability unavailable", 503, "LOCAL_TRANSCRIPTION_UNAVAILABLE");
  } catch (error) {
    if (!(error instanceof CloudError) || error.status !== 404) throw error;
  }
  // Compatibility for explicitly local older servers; never submit to a server-only ASR queue.
  const value = await cloudRead<{ version: number; execution: string; available: boolean }>("/transcriptions/capabilities")
    .catch(error => { if (error instanceof CloudError && error.status === 404) return null; throw error; });
  if (value?.version !== 1 || value.execution !== "local" || value.available !== true) {
    throw new CloudError("invalid", "Transcription capability unavailable", 503, "LOCAL_TRANSCRIPTION_UNAVAILABLE");
  }
}

export const cloud = {
  listInspirations: (source?: string, options?: { signal?: AbortSignal; onPage?: (items: Inspiration[]) => void }) => allInspirations(source, options),
  getInspiration: async (id: string, signal?: AbortSignal): Promise<Inspiration | null> => {
    try { const item = (await cloudRead<{ inspiration: Inspiration | null }>(`/inspirations/${enc(id)}`, { signal })).inspiration; return item ? hydrateStructuredIdea(item) : null; }
    catch (error) {
      // Older servers lack the exact-ID endpoint. Match only the owned persisted ID.
      if (!(error instanceof CloudError) || error.status !== 404) throw error;
      return (await allInspirations(undefined, { signal })).find((item) => item.id === id) ?? null;
    }
  },
  createTextInspiration: (text: string, title?: string) =>
    cloudRequest<{ inspiration: Inspiration; created: boolean }>("/inspirations/text", { method: "POST", body: { text, ...(title ? { title } : {}) } })
      .then((value) => value.inspiration),
  // Explicit submission authorizes this durable breakdown, not historical radar jobs.
  createLinkInspiration: (url: string) => cloudRequest<import("./breakdown").BreakdownAdmission>("/inspirations/link", { method: "POST", body: { url } }),
  linkJob: (jobId: string) => cloudRequest<CollectionJob>(`/inspirations/link-jobs/${enc(jobId)}`),
  deleteInspiration: (id: string) => cloudRequest<void>(`/inspirations/${enc(id)}`, { method: "DELETE" }),

  resolveRadarCreator: (url: string, idempotencyKey: string, signal?: AbortSignal) => cloudRequest<CreatorLookupJob>("/radar/creators/resolve", { method: "POST", body: { url, idempotencyKey }, signal }),
  radar: () => cloudRequest<RadarState>("/radar"),
  // Saving follows is configuration only, not collection or transcription consent.
  saveRadar: (config: RadarConfig) => cloudRequest<RadarState>("/radar", { method: "PUT", body: config }),
  suggestRadar: (intro: string) => cloudRequest<unknown>("/radar/suggest", { method: "POST", body: { intro } }).then(radarSuggestions),
  planRadarRun: async () => {
    await requireLocalTranscription();
    const quote = await cloudRequest<RadarRunPlan>("/radar/run", { method: "POST", body: { confirm: false } });
    const amount = quote.totalCredits ?? quote.credits;
    if (quote.enabled === false || typeof amount !== "number" || !Number.isFinite(amount) || amount < 0) {
      throw new CloudError("server", "雷达积分配置未开放", 503);
    }
    return { ...quote, credits: amount };
  },
  runRadar: async () => { await requireLocalTranscription(); return cloudRequest<RadarRunPlan>("/radar/run", { method: "POST", body: { confirm: true } }); },
  radarJob: (jobId: string) => cloudRequest<CollectionJob>(`/radar/jobs/${enc(jobId)}`),

  scriptCapabilities: async (): Promise<{ outputFormats: string[]; materials: boolean }> => {
    try { return await cloudRead("/scripts/capabilities"); }
    catch (error) {
      if (error instanceof CloudError && error.status === 404) return { outputFormats: [], materials: false };
      throw error;
    }
  },

  generateScripts: (input: {
    outputFormat?: "titles_v1";
    materials?: ScriptMaterial[];
    inspirationId?: string;
    topic?: string;
    topicBrief?: TopicBrief;
    style?: WritingDnaProfile;
    durationSeconds?: number;
    requirement?: string;
    versions: number;
    idempotencyKey: string;
  }) => cloudRequest<{ versions: ScriptVersion[] }>("/scripts/generate", { method: "POST", body: input }),

  listStyles: () => cloudRequest<{ items: CloudStyle[] }>("/styles").then(items),
  createStyle: (name: string, profile: WritingDnaProfile, summary: string) =>
    cloudRequest<{ style: CloudStyle }>("/styles", { method: "POST", body: { name, profile, summary } }).then((value) => value.style),
  updateStyleProfile: (id: string, profile: WritingDnaProfile, summary: string) =>
    cloudRequest<{ style: CloudStyle }>(`/styles/${enc(id)}/profile`, { method: "PUT", body: { profile, summary } }).then((value) => value.style),

  listAvatars: () => cloudRequest<{ items: Avatar[] }>("/avatars").then(items),
  createAvatar: (input: { name: string; sourceType: "IMAGE" | "VIDEO"; imageUrl: string; videoUrl?: string; voiceUrl?: string }) =>
    cloudRequest<{ avatar: Avatar }>("/avatars", { method: "POST", body: input }).then((value) => value.avatar),
  deleteAvatar: (id: string) => cloudRequest<void>(`/avatars/${enc(id)}`, { method: "DELETE" }),
  upload: (kind: "image" | "audio" | "video", file: File) => {
    const form = new FormData();
    form.append("kind", kind);
    form.append("file", file, file.name);
    return cloudRequest<{ url: string }>("/uploads", { method: "POST", form });
  },

  listPresenterJobs: () => cloudRequest<{ items: PresenterJob[] }>("/presenter/jobs?limit=50").then(items),
  presenterJob: (jobId: string) => cloudRequest<PresenterJob>(`/presenter/jobs/${enc(jobId)}`),
  /** The voice is the avatar's bound voice unless `voiceUrl` (an uploaded https sample) is given. */
  submitPresenterJob: (input: { avatarId: string; script: string; language: "zh-CN" | "yue"; voiceUrl?: string; idempotencyKey: string }) =>
    cloudRequest<{ jobId: string; jobIds: string[]; segmentCount: number }>("/presenter/jobs", { method: "POST", body: input }),
};

export type ScriptRequest = Parameters<typeof cloud.generateScripts>[0];

/**
 * The script is still being written: a gateway gave up waiting (Cloudflare 524 after ~100 s, or a
 * 502/504 without the backend's own code), or the backend says this key is still running. The
 * backend keeps going, and the same idempotency key returns the result once it is done.
 */
export function stillGenerating(error: unknown): boolean {
  if (!(error instanceof CloudError)) return false;
  if (error.status === 409) return error.code === "NEXCUT_SCRIPT_RUNNING";
  return [408, 502, 504, 520, 522, 524].includes(error.status) && !error.code;
}

/** Generate scripts, asking again with the same key while the backend is still writing them. */
export async function generateScriptsUntilDone(
  input: ScriptRequest,
  { pollMs = 5000, timeoutMs = 6 * 60_000, sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)), now = Date.now } = {},
): Promise<{ versions: ScriptVersion[] }> {
  const deadline = now() + timeoutMs;
  for (;;) {
    try {
      return await cloud.generateScripts(input);
    } catch (error) {
      if (!stillGenerating(error) || now() + pollMs > deadline) throw error;
      await sleep(pollMs);
    }
  }
}

/** One-line Chinese explanation for a failed cloud call. */
export function cloudErrorText(error: unknown): string {
  if (error instanceof CloudError) {
    switch (error.kind) {
      case "engine": return "剪辑引擎没在运行";
      case "login": return "请先登录 NexCut 账号";
      case "credits": return "积分不足，请先充值";
      case "missing": return "内容不存在或已删除";
      case "invalid":
        return stillGenerating(error) ? "还在生成，稍后再点一次（不会重复扣费）" : error.message || "输入不符合要求";
      default:
        return stillGenerating(error) ? "还在生成，稍后再点一次（不会重复扣费）" : error.message || "服务暂时不可用";
    }
  }
  return error instanceof Error ? error.message : String(error);
}
