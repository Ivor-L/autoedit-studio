// Local copies of idea covers and videos, served over nexcut-media://. Remote CDN links expire.
import { closeSync, constants, createReadStream, fstatSync, lstatSync, mkdirSync, openSync, readdirSync, realpathSync, renameSync, rmSync, unlinkSync, writeSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { Readable } from "node:stream";
import { randomUUID } from "node:crypto";
import type { CustomScheme } from "electron";
import { NEXCUT_MEDIA_SCHEME, parseByteRange, type NexcutIdeaMedia } from "@pi-desktop/shared";
import { createPublicHttpsClient, type PublicHttpsLookup, type PublicHttpsRouteLookup } from "./public-https-fetch";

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
const DOWNLOAD_TIMEOUT_MS = 120_000;

type Kind = keyof typeof LIMITS;
export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;
type NetworkOptions = { lookupImpl?: PublicHttpsLookup; routeImpl?: PublicHttpsRouteLookup; signal?: AbortSignal; timeoutMs?: number };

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

function contained(parent: string, child: string): boolean {
  const path = relative(parent, child);
  return path !== "" && path !== ".." && !path.startsWith(`..${sep}`) && !isAbsolute(path);
}

function directory(path: string, create: boolean): string {
  if (create) {
    try { mkdirSync(path, { mode: 0o700 }); } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    }
  }
  const stats = lstatSync(path);
  if (stats.isSymbolicLink() || !stats.isDirectory()) throw codedError("Unsafe media directory", "PERMISSION_DENIED");
  return realpathSync(path);
}

/** Documents itself may be an OS-managed alias; only our own descendants reject symlinks. */
function checkedRoot(root: string, create = false): string {
  const absolute = resolve(root);
  const parent = dirname(absolute);
  const anchor = basename(parent) === MEDIA_SUBPATH[0] ? dirname(parent) : parent;
  let canonical = realpathSync(anchor);
  for (const name of relative(anchor, absolute).split(sep)) {
    const child = directory(join(canonical, name), create);
    if (!contained(canonical, child)) throw codedError("Media directory escaped its root", "PERMISSION_DENIED");
    canonical = child;
  }
  return canonical;
}

function checkedIdeaDir(root: string, id: string, create = false): string {
  const canonical = checkedRoot(root, create);
  const dir = directory(join(canonical, id), create);
  if (!contained(canonical, dir)) throw codedError("Idea directory escaped its root", "PERMISSION_DENIED");
  return dir;
}

function regularFile(dir: string, name: string): boolean {
  try {
    const path = join(dir, name);
    const stats = lstatSync(path);
    return !stats.isSymbolicLink() && stats.isFile() && stats.size > 0 && contained(dir, realpathSync(path));
  } catch { return false; }
}

function stored(root: string, id: string, kind: Kind): string | null {
  try {
    const dir = checkedIdeaDir(root, id);
    return readdirSync(dir).find(name => FILE_NAME.test(name) && name.startsWith(`${kind}.`) && regularFile(dir, name)) ?? null;
  } catch { return null; }
}

/** The idea's local files as renderer URLs. */
export function localIdeaMedia(root: string, id: unknown): NexcutIdeaMedia {
  const ideaId = assertIdeaId(id);
  const out: NexcutIdeaMedia = {};
  for (const kind of ["cover", "video"] as const) {
    const name = stored(root, ideaId, kind);
    if (name) out[kind] = `${NEXCUT_MEDIA_SCHEME}://ideas/${ideaId}/${name}`;
  }
  return out;
}

function sourceUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : null;
  } catch { return null; }
}

function abortable<T>(task: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) { void task.catch(() => undefined); return Promise.reject(signal.reason); }
  return new Promise<T>((resolveTask, reject) => {
    const abort = () => reject(signal.reason);
    signal.addEventListener("abort", abort, { once: true });
    task.then(resolveTask, reject).finally(() => signal.removeEventListener("abort", abort));
  });
}

/** Use the real Chromium session in production: legacy injected wrappers may discard init.
 * Tests inject both the transport and resolver edge; neither can bypass the public policy. */
async function publicMediaResponse(url: string, fetchImpl: FetchLike, options: NetworkOptions, signal: AbortSignal): Promise<Response> {
  let transport = fetchImpl;
  let routeImpl = options.routeImpl;
  if (!options.lookupImpl && !routeImpl) {
    const { session } = await import("electron");
    transport = (target, init) => session.defaultSession.fetch(target, { ...init, credentials: "omit" });
    routeImpl = target => session.defaultSession.resolveProxy(target);
  }
  const guard = createPublicHttpsClient({ fetchImpl: (target, init) => transport(target, init), lookupImpl: options.lookupImpl, routeImpl });
  let current = url;
  for (let hop = 0; hop <= 5; hop += 1) {
    await abortable(guard.assertPublicUrl(current, "third-party"), signal);
    const pending = transport(current, { redirect: "manual", signal, credentials: "omit" });
    // A transport that ignores abort must not leave a late response body open.
    void pending.then(response => { if (signal.aborted) void response.body?.cancel().catch(() => undefined); }, () => undefined);
    const response = await abortable(pending, signal);
    if (response.status < 300 || response.status >= 400) return response;
    const location = response.headers.get("location");
    void response.body?.cancel().catch(() => undefined);
    if (!location) throw codedError("Redirect without a location", "UPSTREAM");
    current = new URL(location, current).toString();
  }
  throw codedError("Too many media redirects", "UPSTREAM");
}

type IdeaState = { controller: AbortController; tasks: Map<Kind, Promise<void>> };
const generations = new Map<string, IdeaState>();
const ideaKey = (root: string, id: string) => `${resolve(root)}\0${id}`;
function generation(root: string, id: string): IdeaState {
  const key = ideaKey(root, id);
  let state = generations.get(key);
  if (!state) {
    state = { controller: new AbortController(), tasks: new Map() };
    generations.set(key, state);
  }
  return state;
}

async function download(root: string, id: string, kind: Kind, url: string, fetchImpl: FetchLike, options: NetworkOptions, state: IdeaState): Promise<void> {
  const signal = AbortSignal.any([state.controller.signal, AbortSignal.timeout(options.timeoutMs ?? DOWNLOAD_TIMEOUT_MS), ...(options.signal ? [options.signal] : [])]);
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  let response: Response | undefined;
  let temporary: string | undefined;
  let dir: string | undefined;
  let fd: number | undefined;
  let dirIdentity: { dev: number; ino: number } | undefined;
  const checkDirectory = () => {
    if (!dir || !dirIdentity || checkedIdeaDir(root, id) !== dir) throw codedError("Media directory changed", "PERMISSION_DENIED");
    const stats = lstatSync(dir);
    if (stats.dev !== dirIdentity.dev || stats.ino !== dirIdentity.ino) throw codedError("Media directory replaced", "PERMISSION_DENIED");
  };
  const check = () => {
    signal.throwIfAborted();
    if (generations.get(ideaKey(root, id)) !== state) throw codedError("Media save was deleted", "CANCELLED");
  };
  try {
    response = await publicMediaResponse(url, fetchImpl, options, signal);
    check();
    if (!response.ok) throw codedError(`HTTP ${response.status}`, "UPSTREAM");
    const type = (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    const extension = EXTENSION[type] ?? (kind === "video" && type === "application/octet-stream" ? "mp4" : undefined);
    if (!extension || (kind === "cover") !== type.startsWith("image/")) throw codedError("Unsupported media", "UNSUPPORTED");
    if (Number(response.headers.get("content-length") ?? 0) > LIMITS[kind] || !response.body) throw codedError("Media is empty or too large", "TOO_LARGE");
    check();
    dir = checkedIdeaDir(root, id, true);
    dirIdentity = lstatSync(dir);
    const target = join(dir, `${kind}.${extension}`);
    // An existing symlink is not a cache entry and must not be overwritten or followed.
    try {
      if (!lstatSync(target).isFile()) throw codedError("Unsafe media file", "PERMISSION_DENIED");
    } catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
    temporary = join(dir, `.${kind}-${randomUUID()}.part`);
    fd = openSync(temporary, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
    reader = response.body.getReader();
    let size = 0;
    for (;;) {
      const chunk = await abortable(reader.read(), signal);
      check();
      checkDirectory();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > LIMITS[kind]) throw codedError("Media is too large", "TOO_LARGE");
      for (let offset = 0; offset < chunk.value.length;) {
        const written = writeSync(fd, chunk.value, offset, chunk.value.length - offset);
        if (!written) throw codedError("Media write made no progress", "INTERNAL");
        offset += written;
      }
    }
    if (!size) throw codedError("Media is empty", "TOO_LARGE");
    closeSync(fd);
    fd = undefined;
    check();
    checkDirectory();
    renameSync(temporary, target);
    temporary = undefined;
  } finally {
    if (fd !== undefined) closeSync(fd);
    if (reader) { void reader.cancel().catch(() => undefined); }
    else { void response?.body?.cancel().catch(() => undefined); }
    if (temporary && dir) {
      try { checkDirectory(); unlinkSync(temporary); } catch { /* removed or no longer safe */ }
    }
  }
}

/** Missing/expired sources are skipped; no sources still discovers existing disk media. */
export async function saveIdeaMedia(
  root: string,
  id: unknown,
  sources: { cover?: unknown; video?: unknown } | null | undefined,
  fetchImpl: FetchLike,
  options: NetworkOptions = {},
): Promise<NexcutIdeaMedia> {
  const ideaId = assertIdeaId(id);
  const state = generation(root, ideaId);
  for (const kind of ["cover", "video"] as const) {
    if (state.controller.signal.aborted) return {};
    const url = sourceUrl(sources?.[kind]);
    if (!url || stored(root, ideaId, kind)) continue;
    let task = state.tasks.get(kind);
    if (!task) {
      task = download(root, ideaId, kind, url, fetchImpl, options, state).finally(() => state.tasks.delete(kind));
      state.tasks.set(kind, task);
    }
    try { await task; } catch { /* keep the remote URL */ }
  }
  return state.controller.signal.aborted ? {} : localIdeaMedia(root, ideaId);
}

export function removeIdeaMedia(root: string, id: unknown): void {
  const ideaId = assertIdeaId(id);
  const key = ideaKey(root, ideaId);
  generations.get(key)?.controller.abort();
  generations.delete(key);
  // Invalidate first, even when there is no directory yet or the path is unsafe.
  try { rmSync(checkedIdeaDir(root, ideaId), { recursive: true, force: true }); } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
}

export const NEXCUT_MEDIA_SCHEME_PRIVILEGES: CustomScheme = {
  scheme: NEXCUT_MEDIA_SCHEME,
  privileges: { standard: true, secure: true, stream: true },
};

function notFound(): Response {
  return new Response("not found", { status: 404, headers: { "content-type": "text/plain", "x-content-type-options": "nosniff" } });
}

/** Resolve a request URL to one stored file; malformed escapes and unsafe paths are null. */
export function resolveMediaRequest(root: string, requestUrl: string): { path: string; mime: string } | null {
  try {
    const url = new URL(requestUrl);
    if (url.protocol !== `${NEXCUT_MEDIA_SCHEME}:` || url.hostname !== "ideas") return null;
    const parts = url.pathname.split("/").filter(Boolean).map(part => decodeURIComponent(part));
    if (parts.length !== 2 || !IDEA_ID.test(parts[0]) || !FILE_NAME.test(parts[1])) return null;
    const mime = MIME[parts[1].split(".").pop() ?? ""];
    const dir = checkedIdeaDir(root, parts[0]);
    return mime && regularFile(dir, parts[1]) ? { path: join(dir, parts[1]), mime } : null;
  } catch { return null; }
}

export async function serveMediaRequest(root: string, request: Request): Promise<Response> {
  const target = resolveMediaRequest(root, request.url);
  if (!target) return notFound();
  let fd: number | undefined;
  try {
    fd = openSync(target.path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    const stats = fstatSync(fd);
    const pathStats = lstatSync(target.path);
    if (stats.dev !== pathStats.dev || stats.ino !== pathStats.ino || !stats.isFile() || stats.size <= 0 || resolveMediaRequest(root, request.url)?.path !== target.path) {
      closeSync(fd);
      return notFound();
    }
    const range = parseByteRange(request.headers.get("range"), stats.size);
    const start = range?.start ?? 0;
    const end = range?.end ?? stats.size - 1;
    const body = Readable.toWeb(createReadStream(target.path, { fd, autoClose: true, start, end })) as ReadableStream<Uint8Array>;
    fd = undefined; // The stream owns the verified descriptor; it never reopens the path.
    return new Response(body, {
      status: range ? 206 : 200,
      headers: {
        "content-type": target.mime,
        "content-length": String(end - start + 1),
        "accept-ranges": "bytes",
        ...(range ? { "content-range": `bytes ${start}-${end}/${stats.size}` } : {}),
        "cache-control": "no-cache",
        "x-content-type-options": "nosniff",
      },
    });
  } catch {
    if (fd !== undefined) closeSync(fd);
    return notFound();
  }
}
