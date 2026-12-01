import { api } from "../../lib/api";
import { confirmStyleFinal } from "./styleFinal";
import { createProject, openProject } from "./flows";
import { activeCreatorProfile, applyProfileMemory, saveProfile } from "./profileStore";
import { assertProfileScope, belongsToProfile, profileScope } from "./profileScope";
import { profileInput } from "./profiles";
import { currentFactory, patchProject, upsertScript, type ContentProject } from "./store";
import { recordWorkStep, workTopic } from "./WorkModel";
import { topicFromIdea } from "./iterationTopic";
import { type ContentReview, type PublishRecord } from "./publishAnalytics";
import { reviewMemoryEligible } from "./reviewEvidence";

export function syncPublicationRecords(projectId: string, records: PublishRecord[]): void {
  const scope = profileScope(), project = currentFactory().projects.find(item => item.id === projectId);
  if (!project || !belongsToProfile(project, scope) || records.some(row => row.projectId !== projectId || row.profileId !== scope.profileId)) return;
  const rows = records.map(({ id, platform, url, publishedAt }) => ({ id, platform, url, publishedAt }));
  if (JSON.stringify(rows) !== JSON.stringify((project.publishRecords ?? []).map(({ id, platform, url, publishedAt }) => ({ id, platform, url, publishedAt })))) {
    patchProject(projectId, { publishRecords: rows });
    recordWorkStep(projectId, "publish", rows.length ? "done" : "idle", rows.map(row => row.platform).join(" · "));
    if (scope.accountId) for (const row of rows) if (!project.publishRecords?.some(item => item.id === row.id)) confirmStyleFinal(projectId, "published", row.id, scope.accountId);
  }
}
export function workProductionSeconds(project: ContentProject): number | undefined {
  const intervals = (project.steps ?? []).flatMap(item => {
    if (typeof item.startedAt !== "string" || typeof item.completedAt !== "string") return [];
    const start = Date.parse(item.startedAt), end = Date.parse(item.completedAt);
    return Number.isFinite(start) && Number.isFinite(end) && end >= start ? [{ start, end }] : [];
  }).sort((a, b) => a.start - b.start || a.end - b.end);
  if (!intervals.length) return undefined;
  let { start, end } = intervals[0], milliseconds = 0;
  for (const next of intervals.slice(1)) {
    if (next.start <= end) end = Math.max(end, next.end);
    else { milliseconds += end - start; ({ start, end } = next); }
  }
  return (milliseconds + end - start) / 1000;
}
const pending = new Map<string, Promise<string>>();
/** Explicit editable next Work, never automatic publishing or a destructive rewrite of the original. */
export async function createReviewWork(projectId: string, review: ContentReview, title: string, platform?: string): Promise<string> {
  const scope = profileScope(), source = currentFactory().projects.find(item => item.id === projectId);
  if (!source || !belongsToProfile(source, scope) || review.profileId !== scope.profileId) throw new DOMException("Review context changed", "AbortError");
  const key = `${scope.accountId}:${scope.profileId}:${review.id}:${projectId}:${platform ?? "series"}`;
  const existing = currentFactory().projects.find(item => item.reviewSourceId === key);
  if (existing) { openProject(existing.id); return existing.id; }
  const known = pending.get(key); if (known) return known;
  const task = (async () => {
    const topic = topicFromIdea(title.trim(), key, activeCreatorProfile());
    if (platform) topic.platform = platform;
    const id = await createProject({ topicBrief: topic, reference: source.reference, styleName: currentFactory().scripts.find(item => item.id === source.scriptId)?.styleName });
    assertProfileScope(scope);
    patchProject(id, { reviewSourceId: key, series: source.series || workTopic(source).title, activeStage: platform ? "script" : "topic", ...(platform ? { startWriting: true } : {}) });
    if (platform) {
      const target = currentFactory().projects.find(item => item.id === id), script = currentFactory().scripts.find(item => item.id === target?.scriptId);
      const original = currentFactory().scripts.find(item => item.id === source.scriptId);
      if (script && original) upsertScript({ ...script, body: original.body, mode: original.mode, versions: [...(script.versions ?? []), { title: original.title, script: original.body, ...(original.titles ? { titles: original.titles } : {}) }].slice(-12), creationBrief: `Adapt this original work for ${platform}. Preserve facts; change only platform packaging and structure. ${review.summary ?? ""}` });
    }
    openProject(id); return id;
  })();
  pending.set(key, task); try { return await task; } finally { pending.delete(key); }
}
export async function applyPillarSuggestion(project: ContentProject, review: ContentReview, pillar: string): Promise<void> {
  const scope = profileScope(), profile = activeCreatorProfile();
  if (!profile || !belongsToProfile(project, scope) || review.profileId !== profile.id || !pillar.trim()) throw new DOMException("Review context changed", "AbortError");
  if (!reviewMemoryEligible(review, project.id)) throw new Error("At least 4 samples in the conclusion cohort are required / 结论所在分组至少需要 4 条样本");
  const input = profileInput(profile);
  input.positioning.pillars = [...new Set([...input.positioning.pillars, pillar.trim()])].slice(-8);
  await saveProfile(input, profile);
}
export async function stopReviewedPattern(review: ContentReview): Promise<void> {
  const scope = profileScope();
  if (!scope.profileId || review.profileId !== scope.profileId || !review.id || !reviewMemoryEligible(review) || !review.summary) throw new Error("Confirmed comparable evidence is required");
  const account = await api.nexcutAccountStatus(); assertProfileScope(scope);
  if (!account.loggedIn || account.user?.id !== scope.accountId) throw new DOMException("Account changed", "AbortError");
  await applyProfileMemory(scope.profileId, { id: `stopped-${review.id}`, kind: "avoid", text: review.summary.slice(0, 1000), stage: "stopped", refId: review.id, confirmed: true });
}
