import type { StylePickSignal } from "@pi-desktop/shared";
import { api } from "../../lib/api";
import { assertProfileScope, belongsToProfile, profileScope, profileScopeManaged } from "./profileScope";
import { currentFactory, upsertScript } from "./store";
import type { ScriptVersion } from "./cloud";

const pending = new Map<string, Promise<void>>();
async function identity(value: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return "pick-" + [...new Uint8Array(bytes)].map(value => value.toString(16).padStart(2, "0")).join("");
}
/** A version choice is a direct preference pair, never a user's final edit diff. */
export function selectScriptVersion(scriptId: string, version: ScriptVersion): Promise<void> {
  const scope = profileScope(), key = JSON.stringify([scope.accountId, scope.profileId, scriptId, version.title, version.script]);
  const existing = pending.get(key); if (existing) return existing;
  const task = select(scriptId, version);
  pending.set(key, task); void task.finally(() => { if (pending.get(key) === task) pending.delete(key); }).catch(() => {});
  return task;
}
async function select(scriptId: string, version: ScriptVersion): Promise<void> {
  const scope = profileScope(), draft = currentFactory().scripts.find(item => item.id === scriptId);
  const project = currentFactory().projects.find(item => item.scriptId === scriptId);
  const selected = draft?.versions?.find(item => item.script === version.script && item.title === version.title);
  if (!draft || !project || !selected || profileScopeManaged() && (!belongsToProfile(project, scope) || !scope.accountId)) throw new DOMException("Version context changed", "AbortError");
  const current = () => {
    assertProfileScope(scope);
    const latest = currentFactory().scripts.find(item => item.id === scriptId), work = currentFactory().projects.find(item => item.id === project.id);
    if (!latest || !work || work.scriptId !== scriptId || profileScopeManaged() && !belongsToProfile(work, scope)
      || latest.body !== draft.body || latest.title !== draft.title || latest.styleName !== draft.styleName
      || latest.adoptedAiDraft !== draft.adoptedAiDraft || JSON.stringify(latest.recordingProvenance) !== JSON.stringify(draft.recordingProvenance)
      || !latest.versions?.some(item => JSON.stringify(item) === JSON.stringify(selected))) throw new DOMException("Version context changed", "AbortError");
    if (work.writeRequest && work.writeRequest.status !== "failed") throw new Error("Writing is still running / 写稿进行中");
    return latest;
  };
  current();
  const asr = selected.provenance?.kind === "asr";
  if (!asr && scope.accountId && draft.styleName && draft.body.trim() && draft.body !== selected.script) {
    const pair = { projectId: project.id, platform: project.topicBrief?.platform ?? "", source: "pick" as const,
      chosen: { title: selected.title, text: selected.script }, rejected: { title: draft.title ?? "", text: draft.body } };
    const id = await identity(JSON.stringify([scope.accountId, scope.profileId, draft.styleName, pair])); current();
    const account = await api.nexcutAccountStatus(); current();
    if (!account.loggedIn || account.user?.id !== scope.accountId) throw new DOMException("Version account changed", "AbortError");
    const input: Omit<StylePickSignal, "at"> = { id, ...pair };
    const receipt = await api.nexcutStyleLearning(draft.styleName, { action: "record-pick", input }); current();
    const signal = Array.isArray(receipt?.pickSignals) ? receipt.pickSignals.find(item => item.id === id) : undefined;
    if (!signal || signal.source !== "pick" || signal.projectId !== pair.projectId || signal.platform !== pair.platform
      || signal.chosen?.title !== pair.chosen.title || signal.chosen?.text !== pair.chosen.text
      || signal.rejected?.title !== pair.rejected.title || signal.rejected?.text !== pair.rejected.text
      || typeof signal.at !== "string" || !Number.isFinite(Date.parse(signal.at))) throw new Error("Invalid preference confirmation / 偏好确认回执无效");
    const latestAccount = await api.nexcutAccountStatus(); current();
    if (!latestAccount.loggedIn || latestAccount.user?.id !== scope.accountId) throw new DOMException("Version account changed", "AbortError");
  }
  const latest = current();
  upsertScript({ ...latest, title: selected.title, titles: selected.titles, body: selected.script, mode: asr ? "own" : "ai",
    adoptedAiDraft: asr ? undefined : selected.script, recordingProvenance: asr ? selected.provenance : undefined });
}
