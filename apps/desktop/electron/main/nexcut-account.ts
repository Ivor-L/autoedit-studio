/**
 * NexCut account (main process): device-code sign-in against our cloud, token storage and refresh.
 *
 * One token file is shared with the local editing engine (auto-edit-lab/tools/account.py):
 * `~/.config/auto-edit-lab/account.json` (0600). Refresh tokens rotate, so whoever refreshes holds
 * `account.json.lock` (created with O_EXCL; a lock older than 30 s is stale) and re-reads the file first —
 * the engine may have refreshed a moment ago. The renderer never sees token material.
 *
 * The access token is also the credential of the built-in NexCut model provider: every model request
 * (chat agent, subagents, plugin agent.complete) asks `accessToken()` right before it is sent.
 */
import { homedir } from "node:os";
import { join } from "node:path";
import { promises as fs, constants as fsc } from "node:fs";

export const NEXCUT_CLIENT_ID = "nexcut-desktop";
export const NEXCUT_DEFAULT_API_BASE = "https://skill-api.atomx.top";
export const NEXCUT_RECHARGE_URL = "https://skill.atomx.top/#credit-recharge";
const LOCK_STALE_MS = 30_000;
const REFRESH_MARGIN_S = 60;

export type NexcutAccountState = {
  billing: true;
  loggedIn: boolean;
  user?: { id: string; name: string; email?: string; avatar?: string | null } | null;
  balance?: number | null;
  rechargeUrl?: string;
  error?: string;
  pending?: boolean;
  /** Relative price per gateway model (1x = the server's base model), from the billing policy. */
  models?: Array<{ id: string; multiplier: number }>;
  /** Set when this app is older than the server's minimum version: the app shows a full-screen update page. */
  upgrade?: NexcutUpgrade;
};

export type NexcutUpgrade = {
  currentVersion: string;
  minVersion: string;
  latestVersion?: string;
  downloadUrl: string;
  notes?: string;
};

export type NexcutLoginStart = {
  userCode: string;
  verificationUri: string;
  verificationUriComplete: string;
  expiresIn: number;
  interval: number;
};

export type NexcutLoginPoll = {
  status: "pending" | "approved" | "denied" | "expired" | "none" | "error";
  account?: NexcutAccountState;
  error?: string;
};

type TokenFile = {
  base?: string;
  accessToken?: string;
  refreshToken?: string;
  expiresAt?: number;
  userId?: string;
  savedAt?: number;
};

type TokenResponse = {
  access_token: string;
  refresh_token: string;
  expires_in?: number;
  user_id?: string;
};

export type NexcutProfile = { name: string; avatar: string | null };

const AVATAR_MAX_BYTES = 5 * 1024 * 1024;
const AVATAR_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

export class NexcutNotLoggedInError extends Error {
  readonly code = "NEXCUT_LOGIN_REQUIRED";
}

export type NexcutAccountDeps = {
  openExternal: (url: string) => Promise<void>;
  /** This app's version, sent as X-NexCut-Version; the server refuses versions below its minimum (426). */
  appVersion?: string;
  /** Called after sign-in / sign-out so the provider readiness marker and the renderer follow. */
  onChange?: (loggedIn: boolean) => void | Promise<void>;
  fetchImpl?: typeof fetch;
  dir?: string;
  apiBase?: string;
};

export class NexcutAccount {
  private pending: { deviceCode: string; interval: number; expiresAt: number; lastPoll: number } | null = null;
  private refreshing: Promise<string> | null = null;
  private readonly dir: string;
  private readonly file: string;
  private readonly lock: string;

  constructor(private readonly deps: NexcutAccountDeps) {
    this.dir = deps.dir ?? join(homedir(), ".config", "auto-edit-lab");
    this.file = join(this.dir, "account.json");
    this.lock = `${this.file}.lock`;
  }

  /** NEXCUT_API_BASE env → settings.json nexcutApiBase → production. Same order as the engine. */
  async apiBase(): Promise<string> {
    if (this.deps.apiBase) return this.deps.apiBase.replace(/\/$/, "");
    const env = process.env.NEXCUT_API_BASE;
    if (env) return env.replace(/\/$/, "");
    try {
      const settings = JSON.parse(await fs.readFile(join(this.dir, "settings.json"), "utf8")) as { nexcutApiBase?: string };
      if (settings.nexcutApiBase) return settings.nexcutApiBase.replace(/\/$/, "");
    } catch {
      // no settings file: production
    }
    return NEXCUT_DEFAULT_API_BASE;
  }

  private get fetch(): typeof fetch {
    return this.deps.fetchImpl ?? fetch;
  }

  private async http(method: string, path: string, body?: unknown, token?: string): Promise<{ status: number; json: any }> {
    let res: Response;
    try {
      res = await this.fetch(`${await this.apiBase()}${path}`, {
        method,
        headers: {
          "Content-Type": "application/json",
          "User-Agent": "NexCut-Desktop/1.0",
          ...(this.deps.appVersion ? { "X-NexCut-Version": this.deps.appVersion } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(20_000),
      });
    } catch (error) {
      throw new Error(`连不上 NexCut 账号服务：${error instanceof Error ? error.message : String(error)}`);
    }
    let json: any = {};
    try {
      json = await res.json();
    } catch {
      json = {};
    }
    return { status: res.status, json };
  }

  // ---------------------------------------------------------------- token file (shared with the engine)
  private async read(): Promise<TokenFile> {
    try {
      return JSON.parse(await fs.readFile(this.file, "utf8")) as TokenFile;
    } catch {
      return {};
    }
  }

  private async write(data: TokenFile): Promise<void> {
    await fs.mkdir(this.dir, { recursive: true });
    const tmp = `${this.file}.${process.pid}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(data), { mode: 0o600 });
    await fs.rename(tmp, this.file);
  }

  private async withFileLock<T>(fn: () => Promise<T>): Promise<T> {
    await fs.mkdir(this.dir, { recursive: true });
    const deadline = Date.now() + 20_000;
    for (;;) {
      try {
        const handle = await fs.open(this.lock, fsc.O_WRONLY | fsc.O_CREAT | fsc.O_EXCL, 0o600);
        await handle.writeFile(`${process.pid} desktop ${Date.now()}`);
        await handle.close();
        break;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
        try {
          const stat = await fs.stat(this.lock);
          if (Date.now() - stat.mtimeMs > LOCK_STALE_MS) {
            await fs.rm(this.lock, { force: true });
            continue;
          }
        } catch {
          continue;
        }
        if (Date.now() > deadline) throw new Error("账号文件被占用，请稍后重试");
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    }
    try {
      return await fn();
    } finally {
      await fs.rm(this.lock, { force: true });
    }
  }

  private async store(tokens: TokenResponse): Promise<void> {
    await this.write({
      base: await this.apiBase(),
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      expiresAt: Math.floor(Date.now() / 1000) + Number(tokens.expires_in ?? 3600),
      userId: tokens.user_id,
      savedAt: Math.floor(Date.now() / 1000),
    });
  }

  async loggedIn(): Promise<boolean> {
    const data = await this.read();
    return Boolean(data.refreshToken) && (data.base ?? (await this.apiBase())) === (await this.apiBase());
  }

  /** Local identity only, for trusted factory binding reconciliation; never refreshes or exposes credentials. */
  async localAccountId(): Promise<string | null> {
    const data = await this.read();
    const base = await this.apiBase();
    return (data.base ?? base) === base && typeof data.userId === "string" && data.userId.trim()
      ? data.userId : null;
  }

  /** A valid access token; refreshes under the shared lock when it is about to expire. */
  async accessToken(): Promise<string> {
    const data = await this.read();
    const base = await this.apiBase();
    if (!data.refreshToken || (data.base ?? base) !== base) throw new NexcutNotLoggedInError("请先登录 NexCut");
    if (data.accessToken && Number(data.expiresAt ?? 0) - Date.now() / 1000 > REFRESH_MARGIN_S) return data.accessToken;
    // One refresh at a time in this process; across processes the file lock serializes.
    this.refreshing ??= this.withFileLock(() => this.refreshLocked()).finally(() => {
      this.refreshing = null;
    });
    return this.refreshing;
  }

  private async refreshLocked(): Promise<string> {
    const data = await this.read();
    if (!data.refreshToken) throw new NexcutNotLoggedInError("请先登录 NexCut");
    if (data.accessToken && Number(data.expiresAt ?? 0) - Date.now() / 1000 > REFRESH_MARGIN_S) return data.accessToken;
    const { status, json } = await this.http("POST", "/oauth/token", {
      grant_type: "refresh_token",
      client_id: NEXCUT_CLIENT_ID,
      refresh_token: data.refreshToken,
    });
    if (status === 200 && json?.access_token) {
      await this.store(json as TokenResponse);
      return json.access_token as string;
    }
    if (status === 400 || status === 401 || status === 403) {
      await fs.rm(this.file, { force: true });
      void this.deps.onChange?.(false);
      throw new NexcutNotLoggedInError("登录已过期，请重新登录 NexCut");
    }
    throw new Error(errorMessage(json, `刷新登录失败（HTTP ${status}）`));
  }

  /** The server rejected the token: expire it locally so the next accessToken() refreshes. */
  async expireAccessToken(): Promise<void> {
    await this.withFileLock(async () => {
      const data = await this.read();
      if (data.refreshToken) await this.write({ ...data, expiresAt: 0 });
    });
  }

  // ---------------------------------------------------------------- sign in / out / status
  async startLogin(): Promise<NexcutLoginStart> {
    const { status, json } = await this.http("POST", "/oauth/device/code", {
      client_id: NEXCUT_CLIENT_ID,
      scope: "nexcut:account nexcut:credits",
      client: { name: "NexCut", platform: process.platform },
    });
    if (status !== 200 || !json?.device_code) throw new Error(errorMessage(json, `申请登录失败（HTTP ${status}）`));
    const interval = json.interval == null ? 3 : Math.max(0, Number(json.interval));
    this.pending = {
      deviceCode: json.device_code,
      interval,
      expiresAt: Date.now() + Number(json.expires_in ?? 600) * 1000,
      lastPoll: 0,
    };
    const start: NexcutLoginStart = {
      userCode: json.user_code,
      verificationUri: json.verification_uri,
      verificationUriComplete: json.verification_uri_complete ?? json.verification_uri,
      expiresIn: Number(json.expires_in ?? 600),
      interval,
    };
    await this.deps.openExternal(start.verificationUriComplete).catch(() => undefined);
    return start;
  }

  async pollLogin(): Promise<NexcutLoginPoll> {
    const pending = this.pending;
    if (!pending) return (await this.loggedIn()) ? { status: "approved", account: await this.status() } : { status: "none" };
    if (Date.now() > pending.expiresAt) {
      this.pending = null;
      return { status: "expired" };
    }
    if (Date.now() - pending.lastPoll < pending.interval * 1000 - 200) return { status: "pending" };
    pending.lastPoll = Date.now();
    const { status, json } = await this.http("POST", "/oauth/token", {
      grant_type: "urn:ietf:params:oauth:grant-type:device_code",
      client_id: NEXCUT_CLIENT_ID,
      device_code: pending.deviceCode,
    });
    if (status === 428 || json?.error === "authorization_pending") return { status: "pending" };
    this.pending = null;
    if (status === 200 && json?.access_token) {
      await this.withFileLock(() => this.store(json as TokenResponse));
      await this.deps.onChange?.(true);
      return { status: "approved", account: await this.status() };
    }
    const code = typeof json?.error === "object" ? json.error?.code : json?.error;
    if (status === 403 || code === "access_denied") return { status: "denied" };
    if (code === "expired_token") return { status: "expired" };
    return { status: "error", error: errorMessage(json, `登录失败（HTTP ${status}）`) };
  }

  async logout(): Promise<{ loggedIn: false }> {
    this.pending = null;
    const data = await this.withFileLock(async () => {
      const current = await this.read();
      await fs.rm(this.file, { force: true });
      return current;
    });
    if (data.refreshToken) {
      await this.http("POST", "/oauth/revoke", { client_id: NEXCUT_CLIENT_ID, refresh_token: data.refreshToken }).catch(
        () => undefined,
      );
    }
    await this.deps.onChange?.(false);
    return { loggedIn: false };
  }

  /** A signed-in JSON call that refreshes the access token once when the server rejects it. */
  private async authed(method: string, path: string, body?: unknown): Promise<{ status: number; json: any }> {
    let res = await this.http(method, path, body, await this.accessToken());
    if (res.status === 401) {
      await this.expireAccessToken();
      res = await this.http(method, path, body, await this.accessToken());
    }
    return res;
  }

  /** Change the display name and/or avatar (an URL returned by uploadAvatar). Returns the updated user. */
  async updateProfile(input: { name?: string; avatarUrl?: string }): Promise<NexcutProfile> {
    const body: { name?: string; avatarUrl?: string } = {};
    if (typeof input?.name === "string") body.name = input.name;
    if (typeof input?.avatarUrl === "string") body.avatarUrl = input.avatarUrl;
    if (!Object.keys(body).length) throw new Error("没有要修改的内容");
    const res = await this.authed("PATCH", "/api/nexcut/content/profile", body);
    if (res.status !== 200) throw new Error(errorMessage(res.json, `保存资料失败（HTTP ${res.status}）`));
    const user = res.json?.data?.user ?? {};
    await this.deps.onChange?.(true);
    return { name: String(user.name ?? ""), avatar: typeof user.avatar === "string" ? user.avatar : null };
  }

  /** Upload a new avatar image (PNG/JPEG/WebP up to 5 MB) and return its public URL. */
  async uploadAvatar(bytes: Uint8Array, filename: string, contentType: string): Promise<string> {
    if (!(bytes instanceof Uint8Array) || bytes.byteLength === 0) throw new Error("请选择一张图片");
    if (bytes.byteLength > AVATAR_MAX_BYTES) throw new Error("头像图片不能超过 5MB");
    if (!AVATAR_TYPES.has(contentType)) throw new Error("头像只支持 PNG、JPG、WebP");
    const safeName = (String(filename || "avatar").split(/[\\/]/).pop() ?? "avatar").slice(-80) || "avatar";
    const send = async (token: string) => {
      const form = new FormData();
      form.append("kind", "image");
      form.append("file", new Blob([Uint8Array.from(bytes)], { type: contentType }), safeName);
      try {
        const res = await this.fetch(`${await this.apiBase()}/api/nexcut/content/uploads`, {
          method: "POST",
          headers: { "User-Agent": "NexCut-Desktop/1.0", Authorization: `Bearer ${token}` },
          body: form,
          signal: AbortSignal.timeout(60_000),
        });
        let json: any = {};
        try { json = await res.json(); } catch { json = {}; }
        return { status: res.status, json };
      } catch (error) {
        throw new Error(`连不上 NexCut 账号服务：${error instanceof Error ? error.message : String(error)}`);
      }
    };
    let res = await send(await this.accessToken());
    if (res.status === 401) {
      await this.expireAccessToken();
      res = await send(await this.accessToken());
    }
    const url = res.json?.data?.url;
    // The upload endpoint answers 201 Created.
    if (res.status < 200 || res.status >= 300 || typeof url !== "string") throw new Error(errorMessage(res.json, `上传头像失败（HTTP ${res.status}）`));
    return url;
  }

  /** Account state for the renderer; never throws (offline: loggedIn stays true, balance null + error). */
  private versionChecked = 0;
  private upgradeInfo: NexcutUpgrade | null = null;

  /** Minimum-version check (public endpoint, cached 10 min; forced after a 426). Network errors never block. */
  async upgradeRequired(force = false): Promise<NexcutUpgrade | null> {
    const version = this.deps.appVersion;
    if (!version) return null;
    // 正常时 10 分钟查一次；正处在「需要更新」时每分钟查一次（服务器调低最低版本后能自己恢复）
    const ttl = this.upgradeInfo ? 60_000 : 10 * 60_000;
    if (!force && Date.now() - this.versionChecked < ttl) return this.upgradeInfo;
    try {
      const res = await this.http("GET", "/api/nexcut/version");
      const data = res.json?.data;
      if (res.status === 200 && data) {
        this.upgradeInfo = data.upgradeRequired
          ? { currentVersion: version, minVersion: String(data.minVersion), latestVersion: data.latestVersion || undefined,
              downloadUrl: String(data.downloadUrl), notes: data.notes || undefined }
          : null;
        this.versionChecked = Date.now();
      }
    } catch {
      // offline: keep the last answer
    }
    return this.upgradeInfo;
  }

  async status(): Promise<NexcutAccountState> {
    const upgrade = await this.upgradeRequired();
    if (upgrade) return { billing: true, loggedIn: await this.loggedIn(), upgrade };
    if (!(await this.loggedIn())) return { billing: true, loggedIn: false, pending: Boolean(this.pending) };
    try {
      let token = await this.accessToken();
      let res = await this.http("GET", "/api/nexcut/account", undefined, token);
      if (res.status === 401) {
        await this.expireAccessToken();
        token = await this.accessToken();
        res = await this.http("GET", "/api/nexcut/account", undefined, token);
      }
      if (res.status === 426) {
        const upgrade = await this.upgradeRequired(true);
        if (upgrade) return { billing: true, loggedIn: true, upgrade };
      }
      if (res.status !== 200) throw new Error(errorMessage(res.json, `读取账号失败（HTTP ${res.status}）`));
      const data = res.json?.data ?? {};
      return {
        billing: true,
        loggedIn: true,
        user: data.user ?? null,
        balance: data.balance ?? null,
        rechargeUrl: data.rechargeUrl ?? NEXCUT_RECHARGE_URL,
        models: Array.isArray(data.models) ? data.models : [],
      };
    } catch (error) {
      if (error instanceof NexcutNotLoggedInError) return { billing: true, loggedIn: false, error: error.message };
      return {
        billing: true,
        loggedIn: true,
        user: null,
        balance: null,
        rechargeUrl: NEXCUT_RECHARGE_URL,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }
}

function errorMessage(json: any, fallback: string): string {
  const err = json?.error;
  if (err && typeof err === "object") return String(err.message ?? err.code ?? fallback);
  return String(json?.detail ?? err ?? fallback);
}
