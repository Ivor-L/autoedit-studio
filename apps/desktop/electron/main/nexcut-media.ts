// Local copies of idea media. Collected covers and videos are signed CDN links that expire, so
// the first time an idea is shown its cover (and, when opened, its video) is downloaded into
// ~/Documents/NexCut/灵感素材/<ideaId>/ and served to the renderer over `nexcut-media://`.
import { createReadStream, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, unlinkSync } from "node:fs";
import { stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Readable } from "node:stream";
import { randomUUID } from "node:crypto";
import type { CustomScheme } from "electron";
import { NEXCUT_MEDIA_SCHEME, parseByteRange, type NexcutIdeaMedia } from "@pi-desktop/shared";

const MEDIA_SUBPATH = ["NexCut", "灵感素材"] as const;
const IDEA_ID = /^[A-Za-z0-9_-]{1,100}$/;
const FILE_NAME = /^(cover|video)\.(jpg|jpeg|png|webp|gif|avif|mp4|mov|webm)$/;
const MIME: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", avif: "image/avif",
  mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm",
};
const EXTENSION: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/avif": "avif",
  "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm",
};
const LIMITS = { cover: 15 * 1024 * 1024, video: 800 * 1024 * 1024 } as const;

type Kind = keyof typeof LIMITS;
export type FetchLike = (url: string) => Promise<Response>;

function codedError(message: string, errorCode: string): Error {
  return Object.assign(new Error(message), { errorCode });
}

export function ideaMediaRoot(documentsDir: string): string {
  return join(documentsDir, ...MEDIA_SUBPATH);
}

export function assertIdeaId(id: unknown): string {
  if (typeof id !== "string" || !IDEA_ID.test(id)) throw codedError("Invalid idea id", "INVALID_ARGUMENT");
  return id;
}

function stored(dir: string, kind: Kind): string | null {
  let names: string[];
  try { names = readdirSync(dir); } catch { return null; }
  const name = names.find(entry => FILE_NAME.test(entry) && entry.startsWith(`${kind}.`));
  if (!name) return null;
  try { return statSync(join(dir, name)).size > 0 ? name : null; } catch { return null; }
}

/** The idea's local files as renderer URLs. */
export function localIdeaMedia(root: string, id: unknown): NexcutIdeaMedia {
  const ideaId = assertIdeaId(id);
  const dir = join(root, ideaId);
  const out: NexcutIdeaMedia = {};
  for (const kind of ["cover", "video"] as const) {
    const name = stored(dir, kind);
    if (name) out[kind] = `${NEXCUT_MEDIA_SCHEME}://ideas/${ideaId}/${name}`;
  }
  return out;
}

function sourceUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

async function download(fetchImpl: FetchLike, url: string, dir: string, kind: Kind): Promise<void> {
  const response = await fetchImpl(url);
  if (!response.ok) throw codedError(`HTTP ${response.status}`, "UPSTREAM");
  const type = (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  const extension = EXTENSION[type] ?? (kind === "video" && type === "application/octet-stream" ? "mp4" : undefined);
  if (!extension || (kind === "cover") !== type.startsWith("image/")) throw codedError("Unsupported media", "UNSUPPORTED");
  const declared = Number(response.headers.get("content-length") ?? 0);
  if (declared > LIMITS[kind]) throw codedError("Media is too large", "TOO_LARGE");
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length || bytes.length > LIMITS[kind]) throw codedError("Media is empty or too large", "TOO_LARGE");
  mkdirSync(dir, { recursive: true });
  const temporary = join(dir, `.${kind}-${randomUUID()}.part`);
  try {
    await writeFile(temporary, bytes, { mode: 0o600 });
    renameSync(temporary, join(dir, `${kind}.${extension}`));
  } catch (error) {
    try { unlinkSync(temporary); } catch { /* never written */ }
    throw error;
  }
}

const inflight = new Map<string, Promise<void>>();

/**
 * Download what is missing (cover, and the video when given) and return what is stored. A source
 * that fails (expired link, wrong type) is skipped: the renderer keeps showing the remote URL.
 */
export async function saveIdeaMedia(
  root: string,
  id: unknown,
  sources: { cover?: unknown; video?: unknown } | null | undefined,
  fetchImpl: FetchLike,
): Promise<NexcutIdeaMedia> {
  const ideaId = assertIdeaId(id);
  const dir = join(root, ideaId);
  for (const kind of ["cover", "video"] as const) {
    const url = sourceUrl(sources?.[kind]);
    if (!url || stored(dir, kind)) continue;
    const key = `${ideaId}/${kind}`;
    let task = inflight.get(key);
    if (!task) {
      task = download(fetchImpl, url, dir, kind).finally(() => inflight.delete(key));
      inflight.set(key, task);
    }
    try { await task; } catch { /* keep the remote URL */ }
  }
  return localIdeaMedia(root, ideaId);
}

export function removeIdeaMedia(root: string, id: unknown): void {
  const dir = join(root, assertIdeaId(id));
  if (existsSync(dir)) rmSync(dir, { recursive: true, force: true });
}

// ---------------------------------------------------------------- nexcut-media://ideas/<id>/<file>

export const NEXCUT_MEDIA_SCHEME_PRIVILEGES: CustomScheme = {
  scheme: NEXCUT_MEDIA_SCHEME,
  privileges: { standard: true, secure: true, stream: true },
};

function notFound(): Response {
  return new Response("not found", { status: 404, headers: { "content-type": "text/plain", "x-content-type-options": "nosniff" } });
}

/** Resolve a request URL to one stored file; anything else is null. */
export function resolveMediaRequest(root: string, requestUrl: string): { path: string; mime: string } | null {
  let url: URL;
  try { url = new URL(requestUrl); } catch { return null; }
  if (url.protocol !== `${NEXCUT_MEDIA_SCHEME}:` || url.hostname !== "ideas") return null;
  const parts = url.pathname.split("/").filter(Boolean).map(part => decodeURIComponent(part));
  if (parts.length !== 2 || !IDEA_ID.test(parts[0]) || !FILE_NAME.test(parts[1])) return null;
  const mime = MIME[parts[1].split(".").pop() ?? ""];
  return mime ? { path: join(root, parts[0], parts[1]), mime } : null;
}

export async function serveMediaRequest(root: string, request: Request): Promise<Response> {
  const target = resolveMediaRequest(root, request.url);
  if (!target) return notFound();
  let size: number;
  try {
    const stats = await stat(target.path);
    if (!stats.isFile() || stats.size <= 0) return notFound();
    size = stats.size;
  } catch {
    return notFound();
  }
  const range = parseByteRange(request.headers.get("range"), size);
  const start = range?.start ?? 0;
  const end = range?.end ?? size - 1;
  const body = Readable.toWeb(createReadStream(target.path, { start, end })) as ReadableStream<Uint8Array>;
  return new Response(body, {
    status: range ? 206 : 200,
    headers: {
      "content-type": target.mime,
      "content-length": String(end - start + 1),
      "accept-ranges": "bytes",
      ...(range ? { "content-range": `bytes ${start}-${end}/${size}` } : {}),
      "cache-control": "no-cache",
      "x-content-type-options": "nosniff",
    },
  });
}
