import { createHash } from "node:crypto";
import { openAsBlob } from "node:fs";
import { lstat, open, realpath, unlink } from "node:fs/promises";
import { join, relative, isAbsolute } from "node:path";
import { homedir } from "node:os";
import { EditingMcpError, choice, exact, id, loadJson, privateDirectory, record, responseJson, saveJson, text, type JsonObject } from "./utils";

import { downloadOssAsset, fileChecksums, uploadOssOutput } from "./oss-transfer";

const MAX_VIDEO = 512 * 1024 * 1024;
export type GatewayRequest = (path: string, init?: RequestInit) => Promise<Response>;
export type EditingCall = { call_id: string; lease_token: string; operation: string; arguments: JsonObject; context: JsonObject };
type Job = { grant: string; job: string; digest: string; phase: string; upload?: string; engineId?: string; root: string; device: number; inode: number; storage?: "oss" | "local" };
type ExecutorOptions = { stateDir: string; engineRoot?: string; enginePort?: number; fetchImpl?: typeof fetch };

/** Fixed editing operations only. Neither cloud parameters nor MCP clients choose a local path. */
export class EditingMcpExecutor {
  private readonly fetchImpl: typeof fetch;
  private readonly root: string;
  private readonly port: number;
  private pending: Promise<void> = Promise.resolve();
  private readonly options: ExecutorOptions;
  constructor(options: ExecutorOptions) {
    this.options = options;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.root = options.engineRoot ?? join(homedir(), ".nexcut", "nexcut-engine");
    this.port = options.enginePort ?? 47321;
  }

  private async identity(): Promise<{ root: string; device: number; inode: number }> {
    const stat = await lstat(this.root);
    const root = await realpath(this.root);
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new EditingMcpError("engine_mismatch");
    const binding = { root, device: stat.dev, inode: stat.ino };
    const path = join(this.options.stateDir, "engine-binding.json");
    const saved = await loadJson(path);
    if (saved && JSON.stringify(saved) !== JSON.stringify(binding)) throw new EditingMcpError("engine_mismatch");
    if (!saved) await saveJson(path, binding);
    return binding;
  }

  private async engine(path: string, init: RequestInit = {}, signal?: AbortSignal): Promise<unknown> {
    const deadline = AbortSignal.timeout(path.startsWith("/api/uploads") ? 15 * 60_000 : 20_000);
    const response = await this.fetchImpl(`http://127.0.0.1:${this.port}${path}`, {
      ...init, redirect: "error", signal: signal ? AbortSignal.any([signal, deadline]) : deadline,
    });
    const result = await responseJson(response, 4 * 1024 * 1024);
    if (!response.ok) {
      const code = !Array.isArray(result) ? result.code : null;
      if (response.status === 401 && code === "LOGIN_REQUIRED") throw new EditingMcpError("login_required");
      if (response.status === 402 && code === "INSUFFICIENT_CREDITS") throw new EditingMcpError("insufficient_credits");
      throw new EditingMcpError(response.status >= 400 && response.status < 500 ? "engine_rejected" : "engine_uncertain");
    }
    return result;
  }

  private async health(signal?: AbortSignal): Promise<JsonObject> {
    const identity = await this.identity();
    const value = record(await this.engine("/api/health", {}, signal));
    const features = record(value.features);
    if (value.ok !== true || value.ready !== true || value.service !== "nexcut-editing-engine"
      || value.protocolVersion !== 1 || typeof value.root !== "string"
      || await realpath(value.root) !== identity.root || typeof features.localDirector !== "boolean") {
      throw new EditingMcpError("engine_mismatch");
    }
    return features;
  }

  async execute(call: EditingCall, deviceId: string, allowEdits: boolean, gateway: GatewayRequest, signal: AbortSignal): Promise<JsonObject> {
    const run = this.pending.then(() => {
      signal.throwIfAborted();
      return this.executeOne(call, deviceId, allowEdits, gateway, signal);
    });
    this.pending = run.then(() => undefined, () => undefined);
    return run;
  }

  private async executeOne(call: EditingCall, deviceId: string, allowEdits: boolean, gateway: GatewayRequest, signal: AbortSignal): Promise<JsonObject> {
    id(call.call_id); id(call.lease_token); id(deviceId);
    const grant = id(call.context.grant_id);
    if (call.operation === "get_device_status") {
      exact(call.arguments, []);
      const features = await this.health(signal);
      return { engine_online: true, edits_enabled: allowEdits, execution_mode: features.localDirector ? "local_model_bridge" : "nexcut_cloud",
        model_bridge_required: features.localDirector === true, account_status: "not_checked" };
    }
    if (call.operation === "list_presets") {
      exact(call.arguments, []);
      await this.health(signal);
      const values = await this.engine("/api/presets", {}, signal);
      if (!Array.isArray(values)) throw new EditingMcpError("engine_protocol");
      return { presets: values.slice(0, 500).map(value => {
        const preset = record(value);
        return { id: id(preset.id), title: typeof preset.title === "string" ? preset.title.slice(0, 160) : "",
          summary: typeof preset.summary === "string" ? preset.summary.slice(0, 500) : "", official: preset.official === true,
          hooks: Array.isArray(preset.hooks) ? preset.hooks.filter((item): item is string => typeof item === "string").slice(0, 20) : [] };
      }) };
    }
    if (call.operation === "submit_edit") {
      if (!allowEdits) throw new EditingMcpError("editing_disabled");
      return this.submit(call.arguments, call.context, grant, deviceId, gateway, signal);
    }
    if (call.operation === "get_job") {
      exact(call.arguments, ["job_id", "local_job_id"]);
      return this.getJob(call, grant, deviceId, gateway, signal);
    }
    throw new EditingMcpError("operation_not_allowed");
  }

  private jobPath(grant: string, job: string): string {
    return join(this.options.stateDir, "jobs", createHash("sha256").update(`${grant}:${job}`).digest("hex") + ".json");
  }

  private async submit(args: JsonObject, context: JsonObject, grant: string, deviceId: string, gateway: GatewayRequest, signal: AbortSignal): Promise<JsonObject> {
    exact(args, ["request_id", "asset_id", "preset_id", "confirm_cost", "title", "material_source", "output", "trim", "bgm", "hook", "review"]);
    if (args.confirm_cost !== true || (args.review !== undefined && args.review !== false)) throw new EditingMcpError("confirmation_required");
    id(args.request_id);
    const jobId = id(context.job_id);
    const assetId = id(args.asset_id);
    const body = {
      preset: id(args.preset_id), title: text(args.title ?? "MCP edit", 160),
      materials: choice(args.material_source, ["none", "stock", "ai", "mine"], "none"),
      output: choice(args.output, ["draft", "video", "both"], "video"),
      trim: choice(args.trim, ["full", "pauses", "none"], "full"), bgm: choice(args.bgm, ["auto", "none"], "auto"),
      hook: choice(args.hook, ["none", "auto", "frame", "circle", "blur", "tear", "spot"], "none"), review: false,
    };
    const digest = createHash("sha256").update(JSON.stringify({ ...body, assetId, requestId: args.request_id })).digest("hex");
    const path = this.jobPath(grant, jobId);
    const previous = await loadJson(path) as Job | null;
    if (previous) {
      if (previous.grant !== grant || previous.job !== jobId || previous.digest !== digest) throw new EditingMcpError("idempotency_conflict");
      if (previous.engineId) return { local_job_id: previous.engineId, status: "accepted" };
      throw new EditingMcpError(previous.phase === "failed" ? "engine_rejected" : "submission_uncertain");
    }
    await this.health(signal);
    const binding = await this.identity();
    const job: Job = { grant, job: jobId, digest, phase: "preparing", ...binding };
    await saveJson(path, job);
    const asset = record(context.asset);
    exact(asset, ["asset_id", "filename", "size_bytes", "sha256", "download_path", "storage"]);
    const filename = text(asset.filename, 180);
    if (asset.storage !== undefined && asset.storage !== "oss" && asset.storage !== "local") throw new EditingMcpError("invalid_asset");
    if (context.output_storage !== undefined && context.output_storage !== "oss" && context.output_storage !== "local") throw new EditingMcpError("invalid_output");
    job.storage = context.output_storage === "oss" ? "oss" : context.output_storage === "local" ? "local" : asset.storage === "oss" ? "oss" : "local";
    if (asset.asset_id !== assetId || /[\\/]/.test(filename) || !/\.(mp4|mov|m4v|mkv|webm)$/i.test(filename)
      || typeof asset.size_bytes !== "number" || !Number.isInteger(asset.size_bytes) || asset.size_bytes < 1 || asset.size_bytes > MAX_VIDEO
      || typeof asset.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(asset.sha256)) throw new EditingMcpError("invalid_asset");
    const downloadPath = `/api/nexcut/mcp/device/${deviceId}/assets/${assetId}`;
    if (asset.download_path !== downloadPath) throw new EditingMcpError("invalid_asset");
    const cache = join(this.options.stateDir, "assets");
    await privateDirectory(cache);
    const local = join(cache, createHash("sha256").update(`${grant}:${assetId}`).digest("hex"));
    try {
      let response = await gateway(downloadPath, { signal });
      if (asset.storage === "oss") {
        if (!response.ok) throw new EditingMcpError("asset_unavailable");
        const metadata = record(await responseJson(response));
        response = await downloadOssAsset(record(metadata.data ?? metadata), asset.size_bytes, asset.sha256, this.fetchImpl, signal);
      }
      if (!response.ok || !response.body) throw new EditingMcpError("asset_unavailable");
      const file = await open(local, "wx", 0o600);
      const hash = createHash("sha256");
      let size = 0;
      try {
        const reader = response.body.getReader();
        try {
          for (;;) {
            const part = await reader.read();
            if (part.done) break;
            signal.throwIfAborted(); size += part.value.byteLength;
            if (size > asset.size_bytes) throw new EditingMcpError("invalid_asset");
            hash.update(part.value); await file.writeFile(part.value);
          }
        } finally { await reader.cancel().catch(() => undefined); }
        await file.sync();
      } finally { await file.close(); }
      if (size !== asset.size_bytes || hash.digest("hex") !== asset.sha256) throw new EditingMcpError("invalid_asset");
      const blob = await openAsBlob(local);
      const uploaded = record(await this.engine(`/api/uploads?name=${encodeURIComponent(`mcp-${jobId}${filename.slice(filename.lastIndexOf(".")).toLowerCase()}`)}`, {
        method: "POST", headers: { "Content-Type": "application/octet-stream", "Content-Length": String(size) }, body: blob,
      }, signal));
      if (typeof uploaded.upload !== "string" || !/^assets\/uploads\/[A-Za-z0-9_.-]+$/.test(uploaded.upload)) throw new EditingMcpError("engine_protocol");
      job.upload = uploaded.upload; job.phase = "submitting";
      await saveJson(path, job);
      const result = record(await this.engine("/api/jobs", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, upload: job.upload }),
      }, signal));
      if (typeof result.id !== "string" || !/^job-[A-Za-z0-9_-]+$/.test(result.id)) throw new EditingMcpError("engine_uncertain");
      job.engineId = result.id; job.phase = "accepted";
      await saveJson(path, job);
      return { local_job_id: result.id, status: "accepted" };
    } catch (error) {
      const definite = error instanceof EditingMcpError && ["login_required", "insufficient_credits", "engine_rejected"].includes(error.code);
      job.phase = job.phase === "submitting" && !definite ? "uncertain" : "failed";
      await saveJson(path, job);
      if (job.phase === "uncertain") throw new EditingMcpError("submission_uncertain");
      throw error;
    } finally { await unlink(local).catch(() => undefined); }
  }

  private async getJob(call: EditingCall, grant: string, deviceId: string, gateway: GatewayRequest, signal: AbortSignal): Promise<JsonObject> {
    const args = call.arguments;
    const jobId = id(args.job_id);
    const localId = id(args.local_job_id);
    const job = await loadJson(this.jobPath(grant, jobId)) as Job | null;
    if (!job || job.grant !== grant || job.job !== jobId || job.engineId !== localId) throw new EditingMcpError("job_not_found");
    await this.health(signal);
    const binding = await this.identity();
    if (binding.root !== job.root || binding.device !== job.device || binding.inode !== job.inode) throw new EditingMcpError("engine_mismatch");
    const value = record(await this.engine(`/api/jobs/${encodeURIComponent(localId)}`, {}, signal));
    const status = choice(value.status, ["queued", "running", "review", "done", "failed", "completed"], "failed");
    const result: JsonObject = { status: status === "done" ? "completed" : status,
      progress: typeof value.progress === "number" && Number.isFinite(value.progress) ? Math.min(1, Math.max(0, value.progress)) : 0,
      output: choice(value.output, ["draft", "video", "both"], "video"),
      drafts_on_mac: Array.isArray(value.drafts) ? value.drafts.filter((item): item is string => typeof item === "string" && !/[\\/\u0000-\u001f]/.test(item)).slice(0, 10) : [],
    };
    if (value.error) result.error_code = "engine_failed";
    if (result.status !== "completed" || typeof value.video !== "string") return result;
    const url = new URL(value.video, "http://127.0.0.1");
    if (url.origin !== "http://127.0.0.1" || !url.pathname.startsWith("/files/") || url.search || url.hash) throw new EditingMcpError("invalid_output");
    const rel = decodeURIComponent(url.pathname.slice(7));
    if (isAbsolute(rel) || rel.includes("\\")) throw new EditingMcpError("invalid_output");
    const expected = join(binding.root, "productions", localId, "out");
    const target = join(binding.root, rel);
    if (await realpath(expected) !== expected || await realpath(target) !== target
      || relative(expected, target).startsWith("..") || !(await lstat(target)).isFile() || !target.endsWith(".mp4")) throw new EditingMcpError("invalid_output");
    const size = (await lstat(target)).size;
    if (size < 1 || size > MAX_VIDEO) throw new EditingMcpError("output_too_large");
    const checksums = await fileChecksums(target, size, signal);
    const digest = checksums.sha256;
    if (job.storage === "oss") {
      await uploadOssOutput(target, checksums, call, deviceId, jobId, gateway, this.fetchImpl, signal);
    } else {
      const uploaded = await gateway(`/api/nexcut/mcp/device/${deviceId}/jobs/${jobId}/output`, {
        method: "PUT", signal, headers: { "Content-Type": "video/mp4", "Content-Length": String(size), "X-Content-SHA256": digest }, body: await openAsBlob(target),
      });
      if (!uploaded.ok) throw new EditingMcpError("output_upload_failed");
    }
    return { ...result, output_uploaded: true, output_sha256: digest, output_size_bytes: size };
  }
}
