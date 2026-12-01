import { api } from "../../lib/api";
import { startStyleEditAnalysis } from "./styleEditAnalysis";
import { assertProfileScope, belongsToProfile, profileScope, profileScopeManaged, scopeIsCurrent } from "./profileScope";
import { currentFactory, upsertScript } from "./store";
import type { ScriptVersion } from "./cloud";

/** Record the real chosen/rejected pair as observations, never admit generated options as owned corpus. */
export async function selectScriptVersion(scriptId: string, version: ScriptVersion): Promise<void> {
  const scope = profileScope(), draft = currentFactory().scripts.find(item => item.id === scriptId);
  const project = currentFactory().projects.find(item => item.scriptId === scriptId);
  if (!draft || !project || profileScopeManaged() && (!belongsToProfile(project, scope) || !scope.accountId) || !draft.versions?.some(item => item.script === version.script && item.title === version.title)) throw new DOMException("Version context changed", "AbortError");
  if (project.writeRequest && project.writeRequest.status !== "failed") throw new Error("Writing is still running / 写稿进行中");
  const rejected = draft.body;
  const asr = version.provenance?.kind === "asr";
  upsertScript({ ...draft, title: version.title, titles: version.titles, body: version.script, mode: asr ? "own" : "ai",
    adoptedAiDraft: asr ? undefined : version.script, recordingProvenance: asr ? version.provenance : undefined });
  if (asr || !scope.accountId || !draft.styleName || !rejected.trim() || rejected === version.script) return;
  const learning = await api.nexcutStyleLearning(draft.styleName); assertProfileScope(scope);
  await startStyleEditAnalysis(draft.styleName, learning, { projectId: project.id, platform: project.topicBrief?.platform ?? "", title: version.title,
    text: version.script, aiDraft: rejected, source: "ai" }, scope.accountId, () => scopeIsCurrent(scope) && currentFactory().scripts.some(item => item.id === scriptId && item.body === version.script));
}
