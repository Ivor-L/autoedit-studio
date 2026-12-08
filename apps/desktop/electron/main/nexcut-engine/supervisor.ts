import { execFile, spawn, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { realpathSync, statSync } from "node:fs";
import { delimiter, dirname, isAbsolute, join } from "node:path";
import type { EngineLaunchConfig } from "./config.js";

export type EngineStatus = {
  state: "starting" | "ready" | "unavailable" | "incompatible" | "failed" | "stopped";
  source?: "external" | "managed";
  code?: string;
};

type Options = {
  config: EngineLaunchConfig | null;
  fetchImpl?: typeof fetch;
  spawnImpl?: typeof spawn;
  probeTimeoutMs?: number;
  startTimeoutMs?: number;
  pollMs?: number;
  onReady?: () => void | Promise<void>;
  onChange?: (status: EngineStatus) => void;
  /** Command line of a local process, or null when it cannot be read. Replacing a stale engine needs it. */
  processCommandImpl?: (pid: number) => Promise<string | null>;
  signalImpl?: (pid: number, signal: "SIGTERM") => void;
};
type Health = { kind: "health"; root: string; ready: boolean; legacy: boolean; pid?: number; backend?: string };
type Probe = Health | { kind: "absent"; code: string } | { kind: "blocked"; code: string };
type Owned = {
  child: ChildProcess;
  token: string;
  stderrBytes: number;
  cleanup: () => void;
};
const BASE = "http://127.0.0.1:47321";
const MAX_BODY = 32 * 1024;

/** Read-only `ps` lookup; Windows has no equivalent without a shell, so stale engines stay unverified there. */
function processCommand(pid: number): Promise<string | null> {
  if (process.platform === "win32") return Promise.resolve(null);
  return new Promise(resolve => {
    execFile("/bin/ps", ["-o", "command=", "-p", String(pid)], { timeout: 2000, maxBuffer: 16 * 1024, windowsHide: true },
      (error, stdout) => resolve(error ? null : String(stdout).trim() || null));
  });
}
/** A Python process running the editing engine entry, nothing else. */
export function isEngineCommand(command: string): boolean {
  return /python/i.test(command) && /(^|[\\/\s])engine\.py(\s|$)/.test(command);
}
function aborted(): Error { return Object.assign(new Error("Engine operation cancelled"), { name: "AbortError" }); }
function milliseconds(value: number | undefined, fallback: number): number {
  if (value === undefined) return fallback;
  if (!Number.isFinite(value) || value < 1 || value > 120_000) throw new Error("Engine timeout must be between 1 and 120000 milliseconds");
  return value;
}
export function engineEnvironment(config: EngineLaunchConfig): NodeJS.ProcessEnv {
  const result: NodeJS.ProcessEnv = {};
  // Do not pass credentials, owner tokens, proxies, Python injection, or loader overrides.
  for (const key of ["PATH", "HOME", "USERPROFILE", "SYSTEMROOT", "WINDIR", "TEMP", "TMP", "TMPDIR", "LANG", "LC_ALL", "LC_CTYPE", "PATHEXT", "APPDATA", "LOCALAPPDATA"]) {
    if (process.env[key] !== undefined) result[key] = process.env[key];
  }
  const installed = config.bundled;
  if (installed) {
    // Bundled tools win without losing OS utilities (open/ps/osascript etc.). Do
    // not inherit developer Homebrew/npm/Python paths in an installed engine.
    const base = process.platform === "win32"
      ? [join(result.SYSTEMROOT ?? "C:\\Windows", "System32"), result.SYSTEMROOT ?? "C:\\Windows"]
      : ["/usr/bin", "/bin", "/usr/sbin", "/sbin"];
    result.PATH = [...new Set([config.python, installed.ffmpeg, installed.ffprobe, installed.node].filter((path): path is string => !!path).map(dirname).concat(base))].join(delimiter);
  }
  return { ...result, AUTOEDIT_ROOT: config.root, AUTOEDIT_PY: config.python,
    ...(installed ? { AUTOEDIT_BUNDLED_RUNTIME: "1", AUTOEDIT_ASR_PYTHON: installed.asrPython,
      AUTOEDIT_FFMPEG: installed.ffmpeg, AUTOEDIT_FFPROBE: installed.ffprobe,
      PYTHONDONTWRITEBYTECODE: "1", HF_HUB_OFFLINE: "1", TRANSFORMERS_OFFLINE: "1",
      ...(installed.backend === "qwen-cloud" ? { AUTOEDIT_BUNDLED_BACKEND: "qwen-cloud", AUTOEDIT_ASR_BACKEND: "cloud", AUTOEDIT_RUNTIME_MANIFEST: installed.manifest,
        AUTOEDIT_NODE: installed.node, AUTOEDIT_HYPIT: installed.hypit, AUTOEDIT_CHROMIUM: installed.chromium }
        : { AUTOEDIT_BUNDLED_ASR_MODEL: installed.model, AUTOEDIT_ASR_BACKEND: "local" }) } : {}),
  };
}
async function jsonBody(response: Response, signal: AbortSignal): Promise<unknown> {
  if (!response.body) throw new Error("Missing health body");
  const reader = response.body.getReader();
  const cancel = () => { void reader.cancel().catch(() => {}); };
  signal.addEventListener("abort", cancel, { once: true });
  if (signal.aborted) cancel();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY) throw new Error("Health body limit");
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } finally {
    signal.removeEventListener("abort", cancel);
    // Do not wait for a malicious/never-ending response to acknowledge cancellation.
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

/** Fixed loopback endpoint, explicit launch configuration, no task replay or automatic restart. */
export class NexcutEngineSupervisor {
  private readonly options: Options;
  private readonly config: EngineLaunchConfig | null;
  private readonly fetchImpl: typeof fetch;
  private readonly spawnImpl: typeof spawn;
  private readonly processCommandImpl: (pid: number) => Promise<string | null>;
  private readonly signalImpl: (pid: number, signal: "SIGTERM") => void;
  private readonly probeMs: number;
  private readonly startMs: number;
  private readonly pollMs: number;
  private current: EngineStatus = { state: "unavailable", code: "NEXCUT_ENGINE_NOT_CHECKED" };
  private readonly lifetime = new AbortController();
  private startup?: AbortController;
  private flight?: Promise<EngineStatus>;
  private disposal?: Promise<void>;
  #owned?: Owned;
  private restartBlocked = false;

  constructor(options: Options) {
    this.options = options;
    this.config = options.config ? { ...options.config } : null;
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
    this.spawnImpl = options.spawnImpl ?? spawn;
    this.processCommandImpl = options.processCommandImpl ?? processCommand;
    this.signalImpl = options.signalImpl ?? ((pid, signal) => { process.kill(pid, signal); });
    this.probeMs = milliseconds(options.probeTimeoutMs, 1500);
    this.startMs = milliseconds(options.startTimeoutMs, 30_000);
    this.pollMs = milliseconds(options.pollMs, 250);
  }

  status(): EngineStatus { return { ...this.current }; }

  /** Private capability never leaves Main or appears in status, renderer input or media. */
  async recordingRequest(path: string, init: RequestInit): Promise<Response> {
    const method = init.method ?? "GET";
    if (!(method === "POST" && ["/api/recordings/quote", "/api/recordings/transcriptions"].includes(path)
      || method === "GET" && /^\/api\/recordings\/transcriptions\/[A-Za-z0-9_-]{1,200}$/.test(path))) throw new Error("Recording endpoint is not permitted");
    const owned = this.#owned;
    if (!owned || this.current.state !== "ready" || this.current.source !== "managed" || this.lifetime.signal.aborted) throw new Error("Recording transcription requires the managed engine");
    const headers = new Headers();
    headers.set("X-NexCut-Engine-Owner", owned.token);
    if (init.body !== undefined) headers.set("Content-Type", "application/json");
    return this.fetchImpl(`${BASE}${path}`, { ...init, headers, redirect: "error" });
  }

  private change(status: EngineStatus): EngineStatus {
    if (this.lifetime.signal.aborted && status.state !== "stopped") return this.status();
    const becameReady = status.state === "ready" && this.current.state !== "ready";
    const changed = JSON.stringify(status) !== JSON.stringify(this.current);
    this.current = { ...status };
    if (changed) {
      try { this.options.onChange?.(this.status()); } catch { /* Observers cannot change lifecycle ownership. */ }
    }
    if (becameReady && !this.lifetime.signal.aborted) {
      try {
        void Promise.resolve(this.options.onReady?.()).catch(() => {
          if (!this.lifetime.signal.aborted && this.current.state === "ready") this.change({ ...this.current, code: "NEXCUT_ENGINE_READY_CALLBACK_FAILED" });
        });
      } catch { this.change({ ...this.current, code: "NEXCUT_ENGINE_READY_CALLBACK_FAILED" }); }
    }
    return this.status();
  }

  /** Race even injected fetch implementations against cancellation; never follow redirects. */
  private async request<T>(path: string, init: RequestInit, signal: AbortSignal, consume: (response: Response, requestSignal: AbortSignal) => Promise<T>, timeoutMs = this.probeMs): Promise<T> {
    const controller = new AbortController();
    const cancel = () => controller.abort();
    signal.addEventListener("abort", cancel, { once: true });
    if (signal.aborted) cancel();
    const timer = setTimeout(cancel, timeoutMs);
    let rejectAbort: (() => void) | undefined;
    const cancelled = new Promise<never>((_, reject) => {
      rejectAbort = () => reject(aborted());
      controller.signal.addEventListener("abort", rejectAbort, { once: true });
      if (controller.signal.aborted) rejectAbort();
    });
    try {
      if (controller.signal.aborted) throw aborted();
      return await Promise.race([
        this.fetchImpl(`${BASE}${path}`, { ...init, redirect: "error", signal: controller.signal }).then(response => {
          if (controller.signal.aborted) {
            void response.body?.cancel().catch(() => {});
            throw aborted();
          }
          return consume(response, controller.signal);
        }),
        cancelled,
      ]);
    } finally {
      clearTimeout(timer);
      signal.removeEventListener("abort", cancel);
      if (rejectAbort) controller.signal.removeEventListener("abort", rejectAbort);
      controller.abort();
    }
  }

  private health(value: unknown): Probe {
    if (!value || typeof value !== "object" || Array.isArray(value)) return { kind: "blocked", code: "NEXCUT_ENGINE_INVALID_HEALTH" };
    const data = value as Record<string, unknown>;
    const features = data.features as Record<string, unknown> | undefined;
    if (data.ok !== true || typeof data.root !== "string" || !isAbsolute(data.root) || !features || typeof features.localDirector !== "boolean" || typeof features.localExtract !== "boolean") {
      return { kind: "blocked", code: "NEXCUT_ENGINE_INVALID_HEALTH" };
    }
    const legacy = !["service", "protocolVersion", "pid", "ready"].some(key => key in data);
    if (!legacy && (data.service !== "nexcut-editing-engine" || data.protocolVersion !== 1 || typeof data.ready !== "boolean" || typeof data.pid !== "number" || !Number.isSafeInteger(data.pid) || data.pid <= 0)) {
      return { kind: "blocked", code: "NEXCUT_ENGINE_PROTOCOL_MISMATCH" };
    }
    let root: string;
    try {
      root = realpathSync(data.root);
      if (!statSync(root).isDirectory()) throw new Error("Not a directory");
      if (this.config) {
        if (root !== this.config.root) return { kind: "blocked", code: "NEXCUT_ENGINE_ROOT_MISMATCH" };
      } else if (!statSync(join(root, "tools", "engine.py")).isFile()) throw new Error("Missing entry");
    } catch { return { kind: "blocked", code: "NEXCUT_ENGINE_INVALID_ROOT" }; }
    const backend = typeof data.backend === "string" && data.backend.length <= 40 ? data.backend : undefined;
    return { kind: "health", root, legacy, ready: legacy || data.ready === true, pid: legacy ? undefined : data.pid as number, backend };
  }

  private async probe(signal: AbortSignal, timeoutMs = this.probeMs): Promise<Probe> {
    let responded = false;
    try {
      return await this.request("/api/health", { method: "GET" }, signal, async (response, requestSignal) => {
        responded = true;
        if (response.status !== 200) {
          void response.body?.cancel().catch(() => {});
          return { kind: "blocked", code: "NEXCUT_ENGINE_OCCUPIED_PORT" };
        }
        return this.health(await jsonBody(response, requestSignal));
      }, timeoutMs);
    } catch (error) {
      if (signal.aborted) throw aborted();
      const cause = error as { code?: string; name?: string; cause?: { code?: string } };
      const code = cause.cause?.code ?? cause.code;
      if (!responded && (code === "ECONNREFUSED" || code === "ETIMEDOUT" || code === "UND_ERR_CONNECT_TIMEOUT" || cause.name === "AbortError" || cause.name === "TimeoutError")) {
        return { kind: "absent", code: "NEXCUT_ENGINE_UNREACHABLE" };
      }
      return { kind: "blocked", code: responded ? "NEXCUT_ENGINE_INVALID_HEALTH" : "NEXCUT_ENGINE_PROBE_FAILED" };
    }
  }

  ensure(retry = false): Promise<EngineStatus> {
    if (this.lifetime.signal.aborted) return Promise.resolve(this.status());
    if (this.flight) return this.flight;
    if (this.current.state === "ready" || (this.restartBlocked && !retry)) return Promise.resolve(this.status());
    // Explicit retry can re-probe a retained child; launch() still prevents duplicates.
    if (retry) this.restartBlocked = false;
    if (this.restartBlocked) return Promise.resolve(this.status());
    const controller = new AbortController();
    const cancel = () => controller.abort();
    this.lifetime.signal.addEventListener("abort", cancel, { once: true });
    this.startup = controller;
    // Assign singleflight before callbacks or spawn can reenter ensure().
    const flight = Promise.resolve().then(() => this.run(controller.signal)).catch(() => {
      if (this.lifetime.signal.aborted || controller.signal.aborted) return this.status();
      this.restartBlocked = true;
      return this.change({ state: "failed", code: "NEXCUT_ENGINE_START_FAILED" });
    }).finally(() => {
      this.lifetime.signal.removeEventListener("abort", cancel);
      if (this.startup === controller) this.startup = undefined;
      if (this.flight === flight) this.flight = undefined;
    });
    this.flight = flight;
    return flight;
  }

  /** Probe an attached engine without authorizing a replacement or task recovery. */
  recheck(): Promise<EngineStatus> {
    if (this.lifetime.signal.aborted || this.current.state !== "ready") return Promise.resolve(this.status());
    if (this.flight) return this.flight;
    const flight = this.probe(this.lifetime.signal).then(result => {
      if (this.lifetime.signal.aborted) return this.status();
      if (result.kind === "health" && result.ready && !this.stale(result)) return this.accept(result);
      this.restartBlocked = true;
      if (result.kind === "health") return this.change({ state: "incompatible", source: this.current.source, code: "NEXCUT_ENGINE_BACKEND_MISMATCH" });
      return this.change({ state: result.kind === "blocked" ? "incompatible" : "failed", source: this.current.source,
        code: result.kind === "blocked" ? result.code : "NEXCUT_ENGINE_CONNECTION_LOST" });
    }).catch(() => this.status()).finally(() => { if (this.flight === flight) this.flight = undefined; });
    this.flight = flight;
    return flight;
  }

  private launch(): void {
    const config = this.config;
    if (!config || this.lifetime.signal.aborted || this.#owned) return;
    const token = randomBytes(32).toString("hex");
    const child: ChildProcess = this.spawnImpl(config.python, ["-I", ...(config.bundled ? ["-B"] : []), config.entry, "--port", "47321", "--data-root", config.root, "--owner-token-stdin"], {
      cwd: config.root, env: engineEnvironment(config), stdio: ["pipe", "ignore", "ignore"], windowsHide: true, detached: true,
    });
    // Detached busy engines may outlive the app: output must never depend on
    // a pipe whose reader disappears at app exit (SIGPIPE/BrokenPipeError).
    const owned: Owned = { child, token, stderrBytes: 0, cleanup: () => {} };
    this.#owned = owned;
    const stderr = (chunk: Buffer | string) => { owned.stderrBytes = Math.min(8192, owned.stderrBytes + Buffer.byteLength(chunk)); };
    const ended = () => {
      if (this.#owned !== owned) return;
      this.#owned = undefined;
      owned.token = "";
      owned.cleanup();
      if (this.current.state === "ready" && this.current.source === "external") return;
      this.restartBlocked = true;
      this.change({ state: "failed", source: "managed", code: "NEXCUT_ENGINE_PROCESS_EXITED" });
      // A lock/bind race may have been won by an external engine. The bounded
      // startup probe may still reuse it, but must never launch a replacement.
    };
    const processError = () => {
      if (child.pid === undefined) { ended(); return; }
      if (this.current.state === "ready" && this.current.source === "external") return;
      // An error on a process with a PID is not proof that it exited.
      this.restartBlocked = true;
      this.change({ state: "failed", source: "managed", code: "NEXCUT_ENGINE_PROCESS_ERROR" });
      this.startup?.abort();
    };
    const stdinError = () => {
      if (this.current.state === "ready" && this.current.source === "external") return;
      this.restartBlocked = true;
      this.change({ state: "failed", source: "managed", code: "NEXCUT_ENGINE_OWNER_CHANNEL_FAILED" });
      this.startup?.abort();
    };
    child.once("exit", ended);
    child.on("error", processError);
    child.stdin?.on("error", stdinError);
    child.stdout?.on("error", stdinError);
    child.stderr?.on("error", stdinError);
    child.stderr?.on("data", stderr);
    child.stdout?.resume();
    let cleaned = false;
    owned.cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      child.removeListener("exit", ended);
      // Keep an inert error listener until close; Node child_process can emit a late error.
      child.removeListener("error", processError);
      child.on("error", () => {});
      child.stdin?.removeListener("error", stdinError);
      child.stdin?.on("error", () => {});
      child.stderr?.removeListener("data", stderr);
      child.stdout?.removeListener("error", stdinError);
      child.stderr?.removeListener("error", stdinError);
      child.stdout?.on("error", () => {});
      child.stderr?.on("error", () => {});
      child.stdout?.resume();
      child.stderr?.resume();
      child.unref();
      // Closing read pipes risks SIGPIPE in a preserved busy engine.
      for (const stream of [child.stdin, child.stdout, child.stderr]) {
        (stream as (typeof stream & { unref?: () => void }))?.unref?.();
      }
    };
    child.stdin?.end(`${token}\n`);
  }

  private async pause(signal: AbortSignal, delay: number): Promise<void> {
    if (signal.aborted) throw aborted();
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(done, delay);
      function done() { signal.removeEventListener("abort", cancel); resolve(); }
      function cancel() { clearTimeout(timer); signal.removeEventListener("abort", cancel); reject(aborted()); }
      signal.addEventListener("abort", cancel, { once: true });
    });
  }

  private async run(signal: AbortSignal): Promise<EngineStatus> {
    if (signal.aborted) return this.status();
    let deadline = Date.now() + this.startMs;
    let result = await this.probe(signal, Math.min(this.probeMs, this.startMs));
    if (signal.aborted) return this.status();
    if (result.kind === "health" && this.stale(result)) {
      // An engine left running with another runtime (e.g. an orphan started without the
      // installed cloud backend) would accept work and fail it. Replace it only when idle.
      const replaced = await this.replaceStale(result, signal);
      if (signal.aborted) return this.status();
      if (!("kind" in replaced)) return replaced;
      result = replaced;
      deadline = Date.now() + this.startMs;
    }
    if (result.kind === "blocked") {
      this.restartBlocked = true;
      return this.change({ state: "incompatible", code: result.code });
    }
    if (result.kind === "absent") {
      if (!this.config) return this.change({ state: "unavailable", code: "NEXCUT_ENGINE_NOT_CONFIGURED" });
      this.change({ state: "starting", source: "managed" });
      if (signal.aborted) return this.status();
      this.launch();
    } else if (this.stale(result)) {
      this.restartBlocked = true;
      return this.change({ state: "incompatible", code: "NEXCUT_ENGINE_BACKEND_MISMATCH" });
    } else if (result.ready) {
      return this.accept(result);
    } else {
      this.change({ state: "starting", source: "external" });
    }
    // Seeing an occupied compatible endpoint never authorizes a later spawn.
    while (!signal.aborted && Date.now() < deadline) {
      await this.pause(signal, Math.min(this.pollMs, deadline - Date.now()));
      if (signal.aborted || Date.now() >= deadline) break;
      result = await this.probe(signal, Math.max(1, Math.min(this.probeMs, deadline - Date.now())));
      if (signal.aborted) break;
      if (result.kind === "blocked") {
        this.restartBlocked = true;
        return this.change({ state: "incompatible", code: result.code });
      }
      if (result.kind === "health" && this.stale(result)) {
        this.restartBlocked = true;
        return this.change({ state: "incompatible", code: "NEXCUT_ENGINE_BACKEND_MISMATCH" });
      }
      if (result.kind === "health" && result.ready) return this.accept(result);
    }
    if (signal.aborted) return this.status();
    if (this.current.state === "failed") return this.status();
    this.restartBlocked = true;
    return this.change({ state: "failed", source: this.#owned ? "managed" : "external", code: "NEXCUT_ENGINE_START_TIMEOUT" });
  }

  /** Installed builds must run the engine with the backend they bundle; source checkouts are not checked. */
  private stale(health: Health): boolean {
    const bundled = this.config?.bundled;
    return !!bundled && health.backend !== (bundled.backend ?? "local");
  }

  /**
   * Stop an idle engine that reports the wrong runtime, then hand back the next probe.
   * Requires: a pid from the new protocol, `/api/runtime/state` saying not busy, and `ps`
   * confirming that pid is a Python process running engine.py. One SIGTERM, never SIGKILL.
   */
  private async replaceStale(health: Health, signal: AbortSignal): Promise<Probe | EngineStatus> {
    const refuse = (code: string) => {
      this.restartBlocked = true;
      return this.change({ state: "incompatible", code });
    };
    const pid = health.pid;
    if (health.legacy || pid === undefined || pid === process.pid || pid === this.#owned?.child.pid) return refuse("NEXCUT_ENGINE_BACKEND_MISMATCH");
    let busy: unknown;
    try {
      busy = await this.request("/api/runtime/state", { method: "GET" }, signal, async (response, requestSignal) => {
        if (response.status !== 200) {
          void response.body?.cancel().catch(() => {});
          return undefined;
        }
        const body = await jsonBody(response, requestSignal);
        return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>).busy : undefined;
      });
    } catch {
      if (signal.aborted) throw aborted();
    }
    if (busy !== false) return refuse("NEXCUT_ENGINE_STALE_BUSY");
    const command = await this.processCommandImpl(pid).catch(() => null);
    if (signal.aborted) throw aborted();
    if (!command || !isEngineCommand(command)) return refuse("NEXCUT_ENGINE_STALE_UNVERIFIED");
    try { this.signalImpl(pid, "SIGTERM"); } catch { return refuse("NEXCUT_ENGINE_STALE_STOP_FAILED"); }
    const deadline = Date.now() + this.startMs;
    while (Date.now() < deadline) {
      await this.pause(signal, Math.min(this.pollMs, Math.max(1, deadline - Date.now())));
      const next = await this.probe(signal, Math.max(1, Math.min(this.probeMs, deadline - Date.now())));
      if (next.kind !== "health" || next.pid !== pid) return next;
    }
    return refuse("NEXCUT_ENGINE_STALE_STOP_FAILED");
  }

  private accept(health: Health): EngineStatus {
    const owned = this.#owned;
    const managed = !!owned && !health.legacy && health.pid === owned.child.pid;
    return this.change({ state: "ready", source: managed ? "managed" : "external" });
  }

  dispose(): Promise<void> {
    if (this.disposal) return this.disposal;
    this.disposal = Promise.resolve().then(() => this.finishDisposal());
    this.lifetime.abort();
    this.change({ state: "stopped" });
    return this.disposal;
  }

  private async finishDisposal(): Promise<void> {
    await this.flight;
    const owned = this.#owned;
    if (!owned) return;
    try {
      // Fresh identity check: never send the capability to a raced/replaced external process.
      const signal = new AbortController().signal;
      const health = await this.probe(signal);
      if (this.#owned === owned && health.kind === "health" && !health.legacy && health.pid === owned.child.pid && health.root === this.config?.root) {
        await this.request("/api/runtime/shutdown", {
          method: "POST", headers: { "X-NexCut-Engine-Owner": owned.token },
        }, signal, async response => {
          // 200 = idle shutdown accepted; 409 (or anything unknown) = preserve.
          void response.body?.cancel().catch(() => {});
          return response.status;
        });
      }
    } catch { /* Unknown/busy processes survive. Never escalate to a signal. */ }
    finally {
      if (this.#owned === owned) this.#owned = undefined;
      owned.token = "";
      owned.cleanup();
    }
  }
}
