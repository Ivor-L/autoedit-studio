import { IPC } from "@pi-desktop/shared";

const LOCAL = "http://127.0.0.1:47321";
type Reply = { status: number; body: string; contentType: string };
export type EditingState = { state: "starting" | "ready" | "unavailable" | "incompatible" | "failed" | "stopped"; source?: "external" | "managed"; code?: string };
export const hasEngineBridge = () => typeof window !== "undefined" && window.piDesktop?.engineBridge === true;

async function invoke<T>(channel: string, ...args: unknown[]): Promise<T> {
  const bridge = window.piDesktop;
  if (!bridge?.engineBridge) throw new Error("Editing bridge unavailable");
  const result = await bridge.invoke<T>(channel, ...args);
  if (!result.ok) throw Object.assign(new Error(result.error.message), { code: result.error.code });
  return result.data;
}

export const engineStatus = (retry = false): Promise<EditingState> => invoke(IPC.invoke.nexcutEngineStatus, retry);
function response(reply: Reply): Response {
  return new Response([204, 205, 304].includes(reply.status) ? null : reply.body, { status: reply.status, headers: { "content-type": reply.contentType } });
}
function pathOf(input: string): string {
  if (!input.startsWith(LOCAL + "/")) throw new Error("Only the local editing engine is available");
  return input.slice(LOCAL.length);
}
function aborted(): DOMException { return new DOMException("Aborted", "AbortError"); }

/** Default app path is IPC. The absent-bridge path is for isolated fetch fixtures. */
export async function engineFetch(input: string, init: RequestInit = {}): Promise<Response> {
  if (!hasEngineBridge()) return fetch(input, init);
  const path = pathOf(input);
  if (init.body instanceof Blob || init.body instanceof FormData) {
    let blob: Blob, contentType: string;
    if (init.body instanceof FormData) {
      const size = [...init.body.values()].reduce((sum, entry) => sum + (typeof entry === "string" ? entry.length * 4 : entry.size), 0);
      if (size > 31 * 1024 ** 2) throw new Error("Form upload too large");
      const request = new Request("http://fixture.invalid", { method: "POST", body: init.body });
      contentType = request.headers.get("content-type")!; blob = await request.blob();
      if (blob.size > 32 * 1024 ** 2) throw new Error("Form upload too large");
    } else { blob = init.body; contentType = "application/octet-stream"; }
    return response(await bridgeUpload(path, blob, contentType, undefined, init.signal ?? undefined));
  }
  if (init.body !== undefined && init.body !== null && typeof init.body !== "string") throw new Error("Unsupported engine body");
  const id = crypto.randomUUID();
  if (init.signal?.aborted) throw aborted();
  const cancel = () => { void invoke(IPC.invoke.nexcutEngineCancel, id).catch(() => undefined); };
  init.signal?.addEventListener("abort", cancel, { once: true });
  try {
    const request = invoke<Reply>(IPC.invoke.nexcutEngineRequest, { id, path, method: init.method ?? "GET", ...(init.body != null ? { body: init.body } : {}) });
    const reply = await request;
    if (init.signal?.aborted) throw aborted();
    return response(reply);
  } catch (error) { if (init.signal?.aborted) throw aborted(); throw error; }
  finally { init.signal?.removeEventListener("abort", cancel); }
}

async function bridgeUpload(path: string, file: Blob, contentType: string, onProgress?: (ratio: number) => void, signal?: AbortSignal): Promise<Reply> {
  const id = crypto.randomUUID();
  if (signal?.aborted) throw aborted();
  const cancel = () => { void invoke(IPC.invoke.nexcutEngineCancel, id).catch(() => undefined); };
  signal?.addEventListener("abort", cancel, { once: true });
  try {
    await invoke(IPC.invoke.nexcutEngineUploadBegin, { id, path, size: file.size, contentType });
    for (let offset = 0; offset < file.size; offset += 1024 ** 2) {
      if (signal?.aborted) throw aborted();
      const bytes = new Uint8Array(await file.slice(offset, offset + 1024 ** 2).arrayBuffer());
      await invoke(IPC.invoke.nexcutEngineUploadChunk, id, offset, bytes);
      onProgress?.(Math.min(0.95, (offset + bytes.byteLength) / file.size * 0.95));
    }
    if (signal?.aborted) throw aborted();
    const result = await invoke<Reply>(IPC.invoke.nexcutEngineUploadCommit, id);
    if (signal?.aborted) throw aborted();
    onProgress?.(1); return result;
  } finally { signal?.removeEventListener("abort", cancel); cancel(); }
}

export async function uploadThroughBridge(path: string, file: File, onProgress: (ratio: number) => void): Promise<Response> {
  return response(await bridgeUpload(path, file, "application/octet-stream", onProgress));
}

/** Convert legacy persisted loopback media too; never proxy a foreign URL. */
export function editingMediaUrl(path: string | null | undefined): string | undefined {
  if (!path) return undefined;
  const origin = typeof window !== "undefined" ? window.piDesktop?.engineMediaOrigin : undefined;
  const relative = path.startsWith(LOCAL + "/files/") ? path.slice(LOCAL.length) : path;
  if (/^nexcut-engine:\/\/[a-f0-9]+\/files\//.test(relative)) return origin ? origin + new URL(relative).pathname + new URL(relative).search : undefined;
  if (!relative.startsWith("/files/")) return path.startsWith("/") ? undefined : path;
  return `${origin ?? LOCAL}${relative}`;
}
