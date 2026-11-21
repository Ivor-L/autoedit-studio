/**
 * NexCut model gateway enforcement (main process).
 *
 * All model inference goes through one built-in provider declared by the bundled `autoedit.studio`
 * plugin (`contributes.providers`, id `nexcut`): our cloud gateway at
 * `<api base>/api/nexcut/llm/v1` (OpenAI-compatible; upstream OpenLux; the upstream key lives on the
 * server only). Its credential is the NexCut account's short-lived access token, resolved per request
 * by `VendorOAuth.resolveAuth` → `NexcutAccount.accessToken()`.
 *
 * While enforced (default; `NEXCUT_ENFORCE_GATEWAY=0` turns it off for development):
 * - the provider list the app sees contains only the NexCut provider;
 * - every agent launch (chat, subagents, plugin agent.complete, live-voice classifier) uses it;
 * - adding / editing / importing providers and vendor sign-in are refused.
 * A placeholder OAuth credential is stored for the provider while signed in so the existing
 * readiness checks (`hasOauth` / `hasSecret`) treat it as configured; it carries no token.
 */
import { promises as fs } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { IPC } from "@pi-desktop/shared";

export const NEXCUT_PROVIDER_ID = "plugin:autoedit.studio:nexcut";
export const NEXCUT_DEFAULT_MODEL_ID = "deepseek-v4.1-flash";

export function nexcutGatewayEnforced(): boolean {
  return process.env.NEXCUT_ENFORCE_GATEWAY !== "0";
}

export class NexcutGatewayLockedError extends Error {
  readonly errorCode = "NEXCUT_MODELS_LOCKED";
  constructor() {
    super("NexCut 统一使用内置模型（按积分计费），不能自己添加或修改模型服务");
  }
}

/** Renderer channels that would add, change or import model providers / vendor accounts. */
export const NEXCUT_LOCKED_CHANNELS: ReadonlySet<string> = new Set([
  IPC.invoke.providersCreate,
  IPC.invoke.providersUpdate,
  IPC.invoke.providersDelete,
  IPC.invoke.providersSetSecret,
  IPC.invoke.providersOauthStart,
  IPC.invoke.providersOauthRespond,
  IPC.invoke.providersOauthDelete,
  IPC.invoke.modelConfigImportRun,
]);

export function onlyNexcutProviders<T extends { id: string }>(providers: T[]): T[] {
  return nexcutGatewayEnforced() ? providers.filter((provider) => provider.id === NEXCUT_PROVIDER_ID) : providers;
}

type HostCall = <T>(method: string, params?: unknown) => Promise<T>;

/** Keep the readiness placeholder in step with the account: present while signed in, gone otherwise. */
export async function syncNexcutProviderMarker(call: HostCall, loggedIn: boolean): Promise<void> {
  const secretRef = `secret:provider:${NEXCUT_PROVIDER_ID}:oauth`;   // = secretRefForProviderOauth (oauth.ts)
  const { has } = await call<{ has: boolean }>("secrets.has", { secretRef });
  if (loggedIn && !has) {
    await call("secrets.set", { secretRef, value: JSON.stringify({ nexcutAccount: true }) });
  } else if (!loggedIn && has) {
    await call("secrets.delete", { secretRef });
  }
}

/**
 * The engine (auto-edit-lab) has no model picker of its own: it uses the model the user last chose in the app.
 * Every NexCut launch records that model as `nexcutModel` in the settings file the engine reads
 * (`~/.config/auto-edit-lab/settings.json`, read by tools/model_gateway.py); other keys are kept.
 */
export async function rememberNexcutEngineModel(modelId: string, dir = join(homedir(), ".config", "auto-edit-lab")): Promise<void> {
  if (!modelId) return;
  const file = join(dir, "settings.json");
  let settings: Record<string, unknown> = {};
  try {
    const parsed = JSON.parse(await fs.readFile(file, "utf8")) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) settings = parsed as Record<string, unknown>;
  } catch {
    // missing or unreadable: start a fresh file
  }
  if (settings.nexcutModel !== modelId) {
    await fs.mkdir(dir, { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    await fs.writeFile(tmp, `${JSON.stringify({ ...settings, nexcutModel: modelId }, null, 2)}\n`, "utf8");
    await fs.rename(tmp, file);
  }
}
