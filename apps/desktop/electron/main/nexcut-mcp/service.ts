import { randomUUID } from "node:crypto";
import { hostname } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import type { NexcutMcpState, NexcutMcpGrant, NexcutMcpCreatedGrant } from "@pi-desktop/shared";
import type { NexcutAccount } from "../nexcut-account";
import { EditingMcpExecutor, type EditingCall } from "./executor";
import { withEditingLease } from "./lease";
import { EditingMcpError, exact, id, loadJson, record, responseJson, safeError, saveJson, text, type JsonObject } from "./utils";

type Options = {
  dataDir: string;
  account: Pick<NexcutAccount, "loggedIn" | "accessToken" | "expireAccessToken" | "apiBase">;
  protect: (plain: string) => string;
  unprotect: (cipher: string) => string;
  fetchImpl?: typeof fetch;
  engineRoot?: string;
  enginePort?: number;
  pollIntervalMs?: number;
  leaseRenewIntervalMs?: number;
};
type Stored = { version: 1; enabled: boolean; allowEdits: boolean; name: string; clientId: string; owner?: string; apiBase?: string; deviceId?: string; secret?: string };
type Receipt = { callId: string; owner: string; deviceId: string; payload: JsonObject };
const PREFIX = "/api/nexcut/mcp";
const MCP_URL = "https://nexcut-mcp.atomx.top/mcp";
function expiry(value: unknown): string {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) return new Date(value * 1000).toISOString();
  return text(value, 60);
}

/** Outbound, account-bound editing connector. Never forwards arbitrary HTTP or desktop IPC. */
export class NexcutMcpService {
  private readonly options: Options;
  private readonly file: string;
  private readonly receiptFile: string;
  private readonly executor: EditingMcpExecutor;
  private state: Stored = { version: 1, enabled: false, allowEdits: false, name: hostname().slice(0, 80), clientId: randomUUID() };
  private loaded = false;
  private initializing?: Promise<void>;
  private connected = false;
  private errorCode?: string;
  private controller?: AbortController;
  private loop?: Promise<void>;
  private mutation = Promise.resolve();

  constructor(options: Options) {
    this.options = options;
    this.file = join(options.dataDir, "nexcut-mcp", "device.json");
    this.receiptFile = join(options.dataDir, "nexcut-mcp", "receipt.json");
    this.executor = new EditingMcpExecutor({ stateDir: join(options.dataDir, "nexcut-mcp", "editing"),
      engineRoot: options.engineRoot, enginePort: options.enginePort, fetchImpl: options.fetchImpl });
  }

  async initialize(): Promise<void> {
    if (this.loaded) return;
    if (!this.initializing) this.initializing = this.load().finally(() => { this.initializing = undefined; });
    await this.initializing;
  }

  private async load(): Promise<void> {
    const raw = await loadJson(this.file, 32 * 1024);
    if (raw) {
      const value = record(raw);
      if (value.version !== 1 || typeof value.enabled !== "boolean" || typeof value.allowEdits !== "boolean") throw new EditingMcpError("invalid_local_state");
      this.state = { version: 1, enabled: value.enabled, allowEdits: value.allowEdits, name: text(value.name, 80), clientId: id(value.clientId),
        owner: value.owner === undefined ? undefined : id(value.owner), apiBase: value.apiBase === undefined ? undefined : text(value.apiBase, 250),
        deviceId: value.deviceId === undefined ? undefined : id(value.deviceId), secret: value.secret === undefined ? undefined : text(value.secret, 8192) };
    }
    this.loaded = true;
    if (this.state.enabled && this.state.deviceId && this.state.secret) this.start();
  }

  private async persist(): Promise<void> { await saveJson(this.file, this.state); }
  private view(): NexcutMcpState {
    return { enabled: this.state.enabled, allowEdits: this.state.allowEdits, name: this.state.name,
      deviceId: this.state.deviceId, connected: this.connected, errorCode: this.errorCode, mcpUrl: MCP_URL };
  }
  async status(): Promise<NexcutMcpState> { await this.initialize(); return this.view(); }

  private async identity(): Promise<{ token: string; owner: string; base: string }> {
    if (!await this.options.account.loggedIn()) throw new EditingMcpError("login_required");
    const token = await this.options.account.accessToken();
    let owner: string;
    try { owner = id(record(JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"))).sub); }
    catch { throw new EditingMcpError("invalid_account"); }
    const url = new URL(await this.options.account.apiBase());
    if (url.username || url.password || url.search || url.hash || !["", "/"].includes(url.pathname)
      || (url.protocol !== "https:" && !(url.protocol === "http:" && ["127.0.0.1", "localhost"].includes(url.hostname)))) throw new EditingMcpError("invalid_gateway");
    const base = url.origin;
    if (this.state.owner && (owner !== this.state.owner || base !== this.state.apiBase)) throw new EditingMcpError("account_changed");
    return { token, owner, base };
  }

  private async request(path: string, init: RequestInit = {}, useDevice = true): Promise<Response> {
    if (!path.startsWith(`${PREFIX}/`) || path.includes("?") || path.includes("#") || path.includes("..")) throw new EditingMcpError("invalid_gateway_path");
    const session = await this.identity();
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${session.token}`);
    if (useDevice && this.state.secret) headers.set("X-Nexcut-Device-Secret", this.options.unprotect(this.state.secret));
    const response = await (this.options.fetchImpl ?? fetch)(`${session.base}${path}`, {
      ...init, headers, redirect: "error", signal: init.signal ? AbortSignal.any([init.signal, AbortSignal.timeout(
        /\/device\/[^/]+\/(?:assets\/[^/]+|jobs\/[^/]+\/output)$/.test(path) ? 15 * 60_000 : 25_000)]) : AbortSignal.timeout(25_000),
    });
    if (response.status === 401) await this.options.account.expireAccessToken();
    return response;
  }

  private async json(path: string, method = "GET", body?: unknown, signal?: AbortSignal): Promise<JsonObject> {
    const response = await this.request(path, { method, signal, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    const result = record(await responseJson(response));
    if (!response.ok) throw new EditingMcpError(response.status === 401 ? "login_required" : response.status === 403 ? "device_revoked" : response.status === 404 ? "gateway_unavailable" : response.status === 409 ? "receipt_conflict" : "gateway_request_failed");
    return record(result.data ?? result);
  }

  async configure(input: { enabled: boolean; allowEdits: boolean; name: string }): Promise<NexcutMcpState> {
    let result!: NexcutMcpState;
    const pending = this.mutation.then(async () => {
      await this.initialize();
      if (typeof input?.enabled !== "boolean" || typeof input?.allowEdits !== "boolean") throw new EditingMcpError("invalid_input");
      const name = text(input.name, 80).trim();
      if (!name) throw new EditingMcpError("invalid_input");
      this.dispose();
      if (this.loop) await this.loop;
      if (!input.enabled) {
        let failure: unknown;
        if (this.state.deviceId) {
          try { await this.json(`${PREFIX}/devices/${this.state.deviceId}`, "PATCH", { enabled: false }); }
          catch (error) { failure = error; }
        }
        this.state.enabled = false; this.state.allowEdits = false;
        this.state.name = name;
        // Keep old credentials when revocation cannot be confirmed so a later disable can retry.
        if (!failure) {
          await this.receipt(null);
          this.state = { version: 1, enabled: false, allowEdits: false, name, clientId: randomUUID() };
        }
        this.errorCode = failure ? "revocation_pending" : undefined;
        await this.persist(); result = this.view(); return;
      }
      const session = await this.identity();
      this.state.owner = session.owner; this.state.apiBase = session.base;
      await this.persist();
      if (!this.state.deviceId || !this.state.secret) {
        this.options.protect("encryption-availability-check");
        const registered = await this.json(`${PREFIX}/devices`, "POST", { client_id: this.state.clientId, name, allow_edits: input.allowEdits });
        const secret = text(registered.device_secret, 200);
        if (secret.length < 32) throw new EditingMcpError("invalid_response");
        const encrypted = this.options.protect(secret);
        this.state.deviceId = id(registered.device_id); this.state.secret = encrypted;
      } else {
        await this.json(`${PREFIX}/devices/${this.state.deviceId}`, "PATCH", { allow_edits: input.allowEdits });
      }
      this.state.name = name; this.state.allowEdits = input.allowEdits; this.state.enabled = true;
      this.errorCode = undefined;
      await this.persist(); this.start(); result = this.view();
    });
    this.mutation = pending.catch(() => undefined);
    await pending;
    return result;
  }

  async grants(): Promise<NexcutMcpGrant[]> {
    await this.initialize();
    if (!this.state.deviceId) return [];
    const value = await this.json(`${PREFIX}/devices/${this.state.deviceId}/grants`);
    if (!Array.isArray(value.grants)) throw new EditingMcpError("invalid_response");
    return value.grants.map(item => {
      const grant = record(item);
      return { grantId: id(grant.grant_id), name: text(grant.name, 80), allowEdits: grant.allow_edits === true,
        expiresAt: expiry(grant.expires_at), revoked: grant.revoked === true };
    });
  }

  async createGrant(input: { name: string; allowEdits: boolean }): Promise<NexcutMcpCreatedGrant> {
    await this.initialize();
    if (!this.state.enabled || !this.state.deviceId || typeof input?.allowEdits !== "boolean") throw new EditingMcpError("editing_disabled");
    if (input.allowEdits && !this.state.allowEdits) throw new EditingMcpError("editing_disabled");
    const value = await this.json(`${PREFIX}/devices/${this.state.deviceId}/grants`, "POST", { name: text(input.name, 80), allow_edits: input.allowEdits });
    const url = new URL(String(value.mcp_url));
    if (url.protocol !== "https:" || url.pathname !== "/mcp" || url.username || url.password || url.search || url.hash) throw new EditingMcpError("invalid_response");
    return { grantId: id(value.grant_id), token: text(value.token, 250), mcpUrl: url.href, expiresAt: expiry(value.expires_at) };
  }

  async revokeGrant(grantId: string): Promise<void> {
    await this.initialize();
    if (!this.state.deviceId) throw new EditingMcpError("device_unavailable");
    await this.json(`${PREFIX}/devices/${this.state.deviceId}/grants/${id(grantId)}`, "DELETE");
  }

  private start(): void {
    if (this.controller || !this.state.enabled) return;
    const controller = new AbortController();
    this.controller = controller;
    this.loop = this.run(controller.signal).finally(() => {
      if (this.controller === controller) this.controller = undefined;
      this.connected = false;
    });
  }

  private async receipt(value: Receipt | null): Promise<void> {
    await saveJson(this.receiptFile, value ? { encrypted: this.options.protect(JSON.stringify(value)) } : {});
  }

  private async run(signal: AbortSignal): Promise<void> {
    while (!signal.aborted && this.state.enabled && this.state.deviceId) {
      try {
        const session = await this.identity();
        const deviceId = this.state.deviceId;
        const prior = await loadJson(this.receiptFile, 800 * 1024);
        if (prior && typeof record(prior).encrypted === "string") {
          const pending = record(JSON.parse(this.options.unprotect(String(record(prior).encrypted)))) as unknown as Receipt;
          if (pending.owner !== session.owner || pending.deviceId !== deviceId) throw new EditingMcpError("account_changed");
          try {
            await this.json(`${PREFIX}/device/${deviceId}/calls/${id(pending.callId)}/result`, "POST", pending.payload, signal);
          } catch (error) {
            if (!(error instanceof EditingMcpError) || error.code !== "receipt_conflict") throw error;
            // The Host owns expired/uncertain calls. Never execute them again.
          }
          await this.receipt(null);
        }
        const polled = await this.json(`${PREFIX}/device/${deviceId}/poll`, "POST", {}, signal);
        this.connected = true; this.errorCode = undefined;
        if (polled.call) {
          await this.identity();
          signal.throwIfAborted();
          const wire = record(polled.call);
          exact(wire, ["call_id", "lease_token", "operation", "arguments", "context"]);
          const call: EditingCall = { call_id: id(wire.call_id), lease_token: id(wire.lease_token), operation: text(wire.operation, 40), arguments: record(wire.arguments), context: record(wire.context) };
          let payload: JsonObject;
          try {
            const result = await withEditingLease(signal,
              async renewSignal => {
                await this.json(`${PREFIX}/device/${deviceId}/calls/${call.call_id}/renew`, "POST", { lease_token: call.lease_token }, renewSignal);
              },
              executionSignal => this.executor.execute(call, deviceId, this.state.allowEdits,
                (path, init) => this.request(path, init), executionSignal), this.options.leaseRenewIntervalMs);
            payload = { lease_token: call.lease_token, result };
          } catch (error) {
            if (error instanceof EditingMcpError && error.code === "lease_lost") throw error;
            payload = { lease_token: call.lease_token, error: { code: safeError(error) } };
          }
          signal.throwIfAborted();
          await this.receipt({ callId: call.call_id, owner: session.owner, deviceId, payload });
          await this.json(`${PREFIX}/device/${deviceId}/calls/${call.call_id}/result`, "POST", payload, signal);
          await this.receipt(null);
          continue;
        }
      } catch (error) {
        if (signal.aborted) return;
        this.connected = false; this.errorCode = safeError(error);
        if (["account_changed", "device_revoked", "invalid_account"].includes(this.errorCode)) return;
      }
      try { await delay(this.options.pollIntervalMs ?? 2_000, undefined, { signal }); }
      catch { return; }
    }
  }

  dispose(): void { this.controller?.abort(); this.connected = false; }
}
