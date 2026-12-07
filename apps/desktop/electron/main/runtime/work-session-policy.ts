import { isAbsolute, normalize, resolve } from "node:path";
import { parseSessionPurpose, sessionToolDenial, type SessionPurpose } from "@pi-desktop/shared";
import { loadFactoryDocument } from "../nexcut-local";
import { getModuleDirectory } from "../module-path";

type Host = { call<T>(method: string, params?: unknown): Promise<T> };
type LocalSession = {
  id?: string; source?: string; projectPath?: string; remoteWorkspace?: unknown;
  remoteHostKey?: string; scheduledRun?: boolean; worktree?: unknown; purpose?: SessionPurpose;
};
function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function failure(message: string): Error {
  return Object.assign(new Error(`WORK_ACTION_REQUIRED: ${message}`), { errorCode: "WORK_ACTION_REQUIRED" });
}
function localPath(value: unknown): string | undefined {
  if (typeof value !== "string" || !value.trim() || value.length > 4096 || !isAbsolute(value) || /[\u0000-\u001f]/.test(value)) return undefined;
  const path = normalize(value).replace(/([\\/])\1+$/, "$1").replace(/(.+)[\\/]$/, "$1");
  return process.platform === "win32" ? path.toLowerCase() : path;
}
function localSession(session: LocalSession | null | undefined, id: string, path: string): boolean {
  return !!session && session.id === id && !id.startsWith("remote:") && !id.startsWith("pi-native:")
    && (!session.source || session.source === "desktop") && !session.remoteWorkspace && !session.remoteHostKey
    && !session.scheduledRun && !session.worktree && localPath(session.projectPath) === path;
}
/** Run before every launch, not just the Work drawer. A damaged factory closes
 * admission; a stale/foreign binding cannot silently downgrade into normal Chat.
 * Startup calls the same operation without an id to upgrade owned old bindings.
 */
export async function reconcileWorkSessions(input: {
  host: Host; dataDir: string; accountId: () => Promise<string | null>; sessionId?: string;
}): Promise<void> {
  const document = await loadFactoryDocument(input.dataDir);
  if (!document) return;
  if (document.projects !== undefined && !Array.isArray(document.projects)) throw failure("invalid factory projects");
  const bindings: Array<{ sessionId: string; workspacePath: string; accountId: string }> = [];
  for (const project of document.projects ?? []) {
    if (!record(project)) throw failure("invalid factory project");
    if (project.agentSessions === undefined) continue;
    if (!Array.isArray(project.agentSessions)) throw failure("invalid factory session bindings");
    for (const binding of project.agentSessions) {
      if (!record(binding) || typeof binding.sessionId !== "string" || !binding.sessionId.trim()
        || binding.sessionId.length > 200 || typeof binding.accountId !== "string" || !binding.accountId.trim()
        || binding.accountId.length > 200 || typeof binding.workspacePath !== "string" || !localPath(binding.workspacePath)) {
        throw failure("invalid factory session binding");
      }
      bindings.push({ sessionId: binding.sessionId, workspacePath: binding.workspacePath, accountId: binding.accountId });
    }
  }
  if (!bindings.length) return;
  const accountId = await input.accountId();
  for (const binding of bindings) {
    const corresponding = input.sessionId === binding.sessionId;
    if (binding.accountId !== accountId) {
      if (corresponding) throw failure("factory session belongs to another account");
      continue;
    }
    const { session } = await input.host.call<{ session?: LocalSession | null }>("session.get", {
      id: binding.sessionId, messageLimit: 1, contentLimit: 1,
    });
    if (!localSession(session, binding.sessionId, localPath(binding.workspacePath)!)) {
      if (corresponding) throw failure("stale or foreign factory session binding");
      continue;
    }
    await input.host.call("session.restrictWorkDiscussion", { id: binding.sessionId });
  }
}
/** Main reads durable Host authority again at the last plugin/MCP boundary. */
export async function authoritativePurpose(host: Host, id: string): Promise<SessionPurpose | undefined> {
  const { session } = await host.call<{ session?: LocalSession | null }>("session.get", { id, messageLimit: 1, contentLimit: 1 });
  if (!session || session.id !== id) throw failure("session authority unavailable");
  return parseSessionPurpose(session.purpose);
}
/** Only the app-bundled checker is reviewed; same-name installed/dev/MCP tools
 * are not trusted by description, readOnly annotations or declared risk.
 */
export function bundledScriptChecker(tool: { pluginId: string; name: string; fullName: string; }, loaded: Array<{
  manifest: { id: string }; path: string; development: boolean;
}>): boolean {
  if (tool.fullName !== "plugin_nexcut_creator_nexcut_script_check" || tool.pluginId !== "nexcut.creator" || tool.name !== "nexcut_script_check") return false;
  const roots = [
    ...(process.resourcesPath ? [resolve(process.resourcesPath, "plugins/nexcut.creator")] : []),
    resolve(getModuleDirectory(import.meta.url), "../../../resources/plugins/nexcut.creator"),
    resolve(getModuleDirectory(import.meta.url), "../../resources/plugins/nexcut.creator"),
  ];
  return loaded.some(plugin => plugin.manifest.id === "nexcut.creator" && !plugin.development && roots.includes(resolve(plugin.path)));
}
export function assertWorkDispatch(purpose: SessionPurpose | undefined, name: string, trustedChecker: boolean): void {
  if (sessionToolDenial(purpose, name) || (purpose && !trustedChecker)) throw failure("use the app-owned Work action and priced confirmation");
}
