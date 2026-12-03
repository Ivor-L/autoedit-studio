import { randomBytes } from "node:crypto";

export const ENGINE_BASE = "http://127.0.0.1:47321";
export const ENGINE_MEDIA_SCHEME = "nexcut-engine";
const mediaHost = randomBytes(24).toString("hex");
export const engineMediaOrigin = `${ENGINE_MEDIA_SCHEME}://${mediaHost}`;
export const ENGINE_MEDIA_ARGUMENT = `--nexcut-engine-media=${engineMediaOrigin}`;
export const ENGINE_MEDIA_SCHEME_PRIVILEGES = {
  scheme: ENGINE_MEDIA_SCHEME,
  privileges: { standard: true, secure: true, stream: true, corsEnabled: true },
};
const MAX_RESPONSE = 16 * 1024 * 1024;
export const MAX_JSON_BODY = 8 * 1024 * 1024;
const METHODS = new Set(["GET", "POST", "PUT", "PATCH", "DELETE"]);
const API_ROOTS = new Set(["health", "account", "presets", "effects", "jobs", "extractions", "materials", "uploads", "jianying", "breakdown-requests", "transcriptions", "recordings"]);
const CLOUD_ROOTS = new Set(["profiles", "publish-records", "metrics", "reviews", "profile", "uploads", "inspirations", "collection-jobs", "styles", "avatars", "presenter", "scripts", "radar", "direction", "topics", "discovery", "automation", "calendar", "transcriptions", "notices", "projects"]);

export function engineError(code: string, message: string): Error & { errorCode: string } {
  return Object.assign(new Error(message), { errorCode: code });
}

/** Validate raw segments before URL parsing can normalize away traversal. */
export function checkedEnginePath(value: unknown, media = false): string {
  if (typeof value !== "string" || value.length > 8192 || !value.startsWith("/") || value.startsWith("//") || /[\\\x00-\x20#]/.test(value)) throw engineError("INVALID_ARGUMENT", "Invalid engine path");
  const [pathname] = value.split("?");
  const segments = pathname.slice(1).split("/");
  for (const segment of segments) {
    let decoded: string;
    try { decoded = decodeURIComponent(segment); } catch { throw engineError("INVALID_ARGUMENT", "Invalid engine escape"); }
    if (!decoded || decoded === "." || decoded === ".." || decoded.startsWith(".") || /[\\/%\x00-\x1f]/.test(decoded)) throw engineError("INVALID_ARGUMENT", "Unsafe engine segment");
  }
  if (media) {
    if (segments[0] !== "files" || segments.length < 3 || !["assets", "productions", "library", "references", "packages"].includes(segments[1])) throw engineError("PERMISSION_DENIED", "Only engine media files are available");
  } else {
    const allowed = segments[0] === "api" && (API_ROOTS.has(segments[1]) || (segments[1] === "cloud" && segments[2] === "content" && CLOUD_ROOTS.has(segments[3])));
    const transcriptionSession = segments[1] === "transcriptions" && ["session", "prepare", "control"].includes(decodeURIComponent(segments[2] ?? ""));
    if (!allowed || transcriptionSession || segments.includes("runtime") || segments.includes("mcp")) throw engineError("PERMISSION_DENIED", "Engine endpoint is not exposed to the renderer");
  }
  const parsed = new URL(value, ENGINE_BASE);
  if (parsed.origin !== ENGINE_BASE || parsed.username || parsed.password) throw engineError("PERMISSION_DENIED", "Engine origin mismatch");
  return value;
}

export type EngineRequest = { id: string; path: string; method?: string; body?: string };
export type EngineReply = { status: number; body: string; contentType: string };
type Ensure = () => Promise<{ state: string; code?: string }>;

export class EngineTransport {
  private active = new Map<string, AbortController>();
  private disposed = false;
  private options: { ensure: Ensure; fetchImpl?: typeof fetch; privateFetch?: (path: string, init: RequestInit) => Promise<Response>; timeoutMs?: number; maxResponse?: number };
  constructor(options: { ensure: Ensure; fetchImpl?: typeof fetch; privateFetch?: (path: string, init: RequestInit) => Promise<Response>; timeoutMs?: number; maxResponse?: number }) { this.options = options; }

  private key(owner: number, id: string): string {
    if (!Number.isInteger(owner) || !/^[a-zA-Z0-9_-]{8,80}$/.test(id)) throw engineError("INVALID_ARGUMENT", "Invalid engine request identity");
    return `${owner}:${id}`;
  }

  async request(owner: number, input: EngineRequest, streamBody?: { body: BodyInit; size: number; contentType: string }): Promise<EngineReply> {
    if (this.disposed) throw engineError("UNAVAILABLE", "Engine bridge stopped");
    const path = checkedEnginePath(input.path);
    const method = input.method ?? "GET";
    if (!METHODS.has(method)) throw engineError("INVALID_ARGUMENT", "Unsupported engine method");
    if (method === "GET" && (input.body !== undefined || streamBody)) throw engineError("INVALID_ARGUMENT", "GET cannot carry a body");
    if (input.body !== undefined && (typeof input.body !== "string" || Buffer.byteLength(input.body) > MAX_JSON_BODY)) throw engineError("INVALID_ARGUMENT", "Engine JSON body too large");
    const key = this.key(owner, input.id);
    if (this.active.has(key) || this.active.size >= 16) throw engineError("BUSY", "Engine request limit reached");
    const controller = new AbortController();
    this.active.set(key, controller);
    const timer = setTimeout(() => controller.abort(), this.options.timeoutMs ?? 120_000);
    try {
      const state = await this.options.ensure();
      if (controller.signal.aborted || this.disposed) throw engineError("CANCELLED", "Engine request cancelled");
      if (state.state !== "ready") throw engineError(state.code ?? "UNAVAILABLE", "Editing engine is not ready");
      const headers: Record<string, string> = {};
      if (input.body !== undefined) headers["Content-Type"] = "application/json";
      if (streamBody) {
        if (!Number.isSafeInteger(streamBody.size) || streamBody.size < 0 || streamBody.size > 2 * 1024 ** 3) throw engineError("INVALID_ARGUMENT", "Upload size is invalid");
        if (!/^(application\/octet-stream|multipart\/form-data; boundary=[a-zA-Z0-9'()+_,.\/:=?-]{1,80})$/.test(streamBody.contentType)) throw engineError("INVALID_ARGUMENT", "Upload type is invalid");
        headers["Content-Type"] = streamBody.contentType;
        // Chromium net.fetch rejects caller-supplied Content-Length. It computes
        // framing from the body; the spool already enforces the exact byte count.
      }
      const init: RequestInit & { duplex?: string } = {
        method, headers, redirect: "error", signal: controller.signal,
        body: streamBody?.body ?? input.body,
        ...(streamBody ? { duplex: "half" } : {}),
      };
      const privateRecording = /^\/api\/recordings(?:\/|$)/.test(path);
      if (privateRecording && !this.options.privateFetch) throw engineError("UNAVAILABLE", "Recording transcription requires the managed engine");
      const response = privateRecording ? await this.options.privateFetch!(path, init) : await (this.options.fetchImpl ?? fetch)(`${ENGINE_BASE}${path}`, init);
      const contentType = response.headers.get("content-type") ?? "application/json";
      const reader = response.body?.getReader();
      const chunks: Uint8Array[] = [];
      let size = 0;
      if (reader) try {
        while (true) {
          const next = await reader.read();
          if (next.done) break;
          size += next.value.byteLength;
          if (size > (this.options.maxResponse ?? MAX_RESPONSE)) { controller.abort(); throw engineError("INVALID_ARGUMENT", "Engine response too large"); }
          chunks.push(next.value);
        }
      } finally { reader.releaseLock(); }
      return { status: response.status, contentType, body: Buffer.concat(chunks).toString("utf8") };
    } finally { clearTimeout(timer); this.active.delete(key); }
  }

  cancel(owner: number, id: string): void { this.active.get(this.key(owner, id))?.abort(); }
  cancelOwner(owner: number): void {
    for (const [key, controller] of this.active) if (key.startsWith(`${owner}:`)) controller.abort();
  }
  dispose(): void { this.disposed = true; for (const controller of this.active.values()) controller.abort(); this.active.clear(); }
}

const MEDIA_MIME: Record<string, string> = {
  mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm", m4v: "video/x-m4v",
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif",
  mp3: "audio/mpeg", wav: "audio/wav", m4a: "audio/mp4", ogg: "audio/ogg",
  ttf: "font/ttf", otf: "font/otf", woff: "font/woff", woff2: "font/woff2",
};

/** Only a run-scoped, read-only media capability, never an API/network proxy. */
export async function serveEngineMedia(request: Request, options: { ensure: Ensure; fetchImpl?: typeof fetch; origin?: string }): Promise<Response> {
  const denied = () => new Response("not found", { status: 404, headers: { "content-type": "text/plain", "x-content-type-options": "nosniff" } });
  let url: URL, mime: string;
  try {
    url = new URL(request.url);
    if (`${url.protocol}//${url.host}` !== (options.origin ?? engineMediaOrigin) || !["GET", "HEAD"].includes(request.method)) return denied();
    checkedEnginePath(url.pathname + url.search, true);
    const ext = url.pathname.split(".").pop()?.toLowerCase() ?? "";
    mime = MEDIA_MIME[ext];
    if (!mime) return denied();
  } catch { return denied(); }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10 * 60_000);
  const stop = () => controller.abort(); request.signal.addEventListener("abort", stop, { once: true });
  const clean = () => { clearTimeout(timer); request.signal.removeEventListener("abort", stop); };
  try {
    if ((await options.ensure()).state !== "ready") { clean(); return new Response("engine unavailable", { status: 503 }); }
    const headers: Record<string, string> = {};
    const range = request.headers.get("range");
    if (range) { if (!/^bytes=(?:\d+-\d*|-\d+)$/.test(range)) { clean(); return denied(); } headers.Range = range; }
    const response = await (options.fetchImpl ?? fetch)(ENGINE_BASE + url.pathname + url.search, { method: request.method, headers, redirect: "error", signal: controller.signal });
    if (![200, 206, 416].includes(response.status)) { controller.abort(); clean(); return denied(); }
    const safe = new Headers({ "content-type": mime, "x-content-type-options": "nosniff", "cache-control": "no-store", "access-control-allow-origin": "*", "content-security-policy": "default-src 'none'; sandbox" });
    for (const name of ["content-length", "content-range", "accept-ranges"]) { const value = response.headers.get(name); if (value) safe.set(name, value); }
    if (!response.body || request.method === "HEAD") { clean(); return new Response(null, { status: response.status, headers: safe }); }
    let bytes = 0;
    const reader = response.body.getReader();
    const body = new ReadableStream<Uint8Array>({
      async pull(sink) {
        try {
          const next = await reader.read();
          if (next.done) { clean(); sink.close(); return; }
          bytes += next.value.byteLength;
          if (bytes > 2 * 1024 ** 3) throw engineError("INVALID_ARGUMENT", "Media response too large");
          sink.enqueue(next.value);
        } catch (error) { controller.abort(); clean(); sink.error(error); }
      },
      async cancel() { controller.abort(); clean(); await reader.cancel(); },
    });
    return new Response(body, { status: response.status, headers: safe });
  } catch { controller.abort(); clean(); return denied(); }
}
