import type { UiMessage } from "@pi-desktop/shared";
import { api } from "../../lib/api";
import { isRemoteSession } from "../../lib/remote-session-safety";
import { useAppStore } from "../../stores/app-store";
import { cloud } from "../content-factory/cloud";
import { jobState } from "../content-factory/contentModel";
import { parseProjectAgentRevision } from "../content-factory/projectAgent.ts";
import { currentFactory, ensureFactoryLoaded, factoryReady, flushFactory, newId, transactFactory, type ContentProject, type ScriptDraft } from "../content-factory/store";
import { ENGINE, type JobSummary } from "../autoedit/engine";
import { engineFetch } from "../autoedit/engine-client";

export type WorkArtifact = { kind: "script"; title: string; body: string; titles?: string[]; sourceMessageId: string; index: number }
  | { kind: "presenter" | "edit"; title: string; jobId: string; sourceMessageId: string; index: number };
export type ArtifactScope = { accountId: string; sessionId: string; source?: never } | { accountId: string; source: "edit-page"; sessionId?: never };
const TOOLS = "plugin_autoedit_studio_autoedit_engine_";
const record = (value: unknown): Record<string, unknown> | null => value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
const text = (value: unknown, max: number): value is string => typeof value === "string" && !!value.trim() && value.length <= max;
const safeId = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9_-]{1,200}$/.test(value);

/** Actual MCP replies can nest details, structuredContent or JSON text content. */
function payload(value: unknown, depth = 0): Record<string, unknown> | null {
  if (depth > 5) return null;
  if (typeof value === "string") {
    if (value.length > 200_000) return null;
    try { return payload(JSON.parse(value), depth + 1); } catch { return null; }
  }
  const data = record(value); if (!data || data.isError === true) return null;
  for (const key of ["details", "structuredContent"]) if (data[key] !== undefined) return payload(data[key], depth + 1);
  if (Array.isArray(data.content)) {
    const blocks = data.content.filter(item => record(item)?.type === "text");
    if (blocks.length === 1) return payload(record(blocks[0])?.text, depth + 1);
  }
  return data;
}

/** No prose guessing, partial output or foreign tool result is a saveable artifact. */
export function messageWorkArtifacts(message: UiMessage): WorkArtifact[] {
  if (!message.id || message.error || message.isError || message.outputTruncated || message.parentToolCallId) return [];
  if (message.role === "assistant") {
    const parsed = parseProjectAgentRevision(message, "", false);
    return parsed ? [{ kind: "script", title: parsed.title, body: parsed.script, titles: parsed.titles, sourceMessageId: message.id, index: 0 }] : [];
  }
  if (message.role !== "tool" || message.toolStatus !== "success" || !message.toolName?.startsWith(TOOLS)) return [];
  const name = message.toolName.slice(TOOLS.length), data = payload(message.toolResult ?? message.content);
  if (!data) return [];
  if (name === "generate_scripts" && Array.isArray(data.versions)) {
    return data.versions.slice(0, 3).flatMap((value, index) => {
      const item = record(value);
      return item && text(item.title, 300) && text(item.script, 50_000)
        ? [{ kind: "script" as const, title: item.title.trim(), body: item.script.trim(), sourceMessageId: message.id, index }] : [];
    });
  }
  const kind = ["submit_edit", "get_job"].includes(name) ? "edit" : ["submit_presenter", "get_presenter"].includes(name) ? "presenter" : null;
  const args = record(message.toolArgs);
  const id = data.job_id ?? data.id ?? args?.job_id;
  return kind && safeId(id) ? [{ kind, jobId: id, title: text(data.title, 300) ? data.title : id, sourceMessageId: message.id, index: 0 }] : [];
}

export const artifactSourceKey = (scope: ArtifactScope, artifact: WorkArtifact) => JSON.stringify([
  scope.accountId, ...(artifact.kind === "script" ? [scope.sessionId, artifact.sourceMessageId, artifact.index] : [artifact.kind, artifact.jobId]),
]);

function requireScope(scope: ArtifactScope, current: () => boolean) {
  if (!current() || !scope.accountId) throw new Error("Work handoff is unavailable");
  if (scope.source === "edit-page") return;
  const session = useAppStore.getState().sessions.find(item => item.id === scope.sessionId);
  if (!current() || !scope.accountId || !session || isRemoteSession(session) || session.source === "pi-native" || session.scheduledRun) throw new Error("Work handoff is unavailable");
}

export function artifactWork(scope: ArtifactScope, artifact: WorkArtifact): ContentProject | undefined {
  const key = artifactSourceKey(scope, artifact);
  return currentFactory().projects.find(item => item.artifactSources?.includes(key));
}

async function media(artifact: Exclude<WorkArtifact, { kind: "script" }>, signal?: AbortSignal): Promise<Partial<ContentProject>> {
  if (artifact.kind === "presenter") {
    const job = await cloud.presenterJob(artifact.jobId);
    return { presenterJobId: artifact.jobId, presenterStatus: job.status,
      ...(jobState(job.status) === "done" ? { presenterVideo: job.videoUrl ?? undefined, presenterCover: job.coverUrl ?? undefined } : {}) };
  }
  const response = await engineFetch(`${ENGINE}/api/jobs/${encodeURIComponent(artifact.jobId)}`, { signal });
  if (!response.ok) throw new Error("Editing task is unavailable");
  const job = await response.json() as JobSummary;
  if (job.id !== artifact.jobId) throw new Error("Editing task identity changed");
  return { editJobId: job.id, editStatus: job.status, editVideo: job.video ?? undefined, editThumb: job.thumb ?? undefined };
}

const saves = new Map<string, Promise<string>>();
/** Explicit UI action. Existing media IDs only: never import/submit/edit/collect/charge. */
export function saveWorkArtifact(scope: ArtifactScope, artifact: WorkArtifact, current: () => boolean, targetId?: string): Promise<string> {
  const key = artifactSourceKey(scope, artifact);
  const pending = saves.get(key); if (pending) return pending;
  const save = (async () => {
    requireScope(scope, current);
    if (scope.source === "edit-page" && artifact.kind !== "edit") throw new Error("Invalid editing artifact");
    if (!text(artifact.title, 300) || !text(artifact.sourceMessageId, 200)
      || !Number.isInteger(artifact.index) || artifact.index < 0 || artifact.index > 2
      || (artifact.kind === "script" ? !text(artifact.body, 50_000) : !safeId(artifact.jobId))) throw new Error("Invalid Work artifact");
    const account = await api.nexcutAccountStatus();
    requireScope(scope, current);
    if (!account.loggedIn || account.user?.id !== scope.accountId) throw new Error("Sign in to the original account");
    await ensureFactoryLoaded();
    requireScope(scope, current);
    if (!factoryReady()) throw new Error("Work document could not be loaded");
    const existing = artifactWork(scope, artifact);
    if (existing) { await flushFactory(); requireScope(scope, current); return existing.id; }
    const linked = currentFactory().projects.find(item => item.agentSessions?.some(binding => binding.accountId === scope.accountId && binding.sessionId === scope.sessionId));
    const target = targetId ? currentFactory().projects.find(item => item.id === targetId) : linked;
    if (targetId && !target || target?.artifactAccountId && target.artifactAccountId !== scope.accountId || target?.calendarAccountId && target.calendarAccountId !== scope.accountId) throw new Error("Work is unavailable");
    const attachment = artifact.kind === "script" ? {} : await media(artifact);
    requireScope(scope, current);
    const at = new Date().toISOString(), id = target?.id ?? newId("project");
    transactFactory(state => {
      const latest = state.projects.find(item => item.id === id);
      if (target && !latest) throw new Error("Work was removed");
      if (latest?.calendarAccountId && latest.calendarAccountId !== scope.accountId || latest?.artifactAccountId && latest.artifactAccountId !== scope.accountId) throw new Error("Work is unavailable");
      const sources = [...(latest?.artifactSources ?? []), key].slice(-100);
      let project: ContentProject = { ...(latest ?? { id, title: artifact.title, createdAt: at }), ...attachment,
        artifactAccountId: scope.accountId, artifactSources: sources, updatedAt: at };
      if (artifact.kind === "presenter" && latest?.presenterJobId !== artifact.jobId) {
        // Saving another presenter is not permission to reuse an earlier automatic edit.
        project = { ...project, editChoices: undefined, autoEdit: false, editHandoffError: undefined };
      }
      let scripts = state.scripts;
      if (artifact.kind === "script") {
        const selected = scripts.find(item => item.id === project.scriptId);
        if (selected?.body.trim()) {
          const version = { title: artifact.title, script: artifact.body, ...(artifact.titles ? { titles: artifact.titles } : {}) };
          scripts = scripts.map(item => item.id === selected.id ? { ...item, versions: [...(item.versions ?? []), version].slice(-12) } : item);
        } else {
          const scriptId = selected?.id ?? newId("script");
          const draft: ScriptDraft = { ...(selected ?? {}), id: scriptId, projectId: id, title: artifact.title, body: artifact.body,
            mode: "own", updatedAt: at, ...(artifact.titles ? { titles: artifact.titles } : {}) };
          scripts = [draft, ...scripts.filter(item => item.id !== scriptId)]; project = { ...project, scriptId };
        }
      }
      return { ...state, scripts, projects: [project, ...state.projects.filter(item => item.id !== id)] };
    });
    await flushFactory(); requireScope(scope, current); return id;
  })();
  saves.set(key, save);
  void save.finally(() => { if (saves.get(key) === save) saves.delete(key); }).catch(() => {});
  return save;
}
