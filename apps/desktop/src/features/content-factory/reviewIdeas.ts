import { api } from "../../lib/api";
import { cloudRequest, type Inspiration } from "./cloud";
import { assertProfileScope, belongsToProfile, profileScope } from "./profileScope";
import { currentFactory, type ContentProject } from "./store";
import type { ContentReview } from "./publishAnalytics";
import { workTopic } from "./WorkModel";
import { isTopicBrief } from "./topicBrief";

/** A real saved source becomes local v1 evidence; no synthetic source is sent to the server. */
export function hydrateReviewIdea(item: Inspiration): Inspiration {
  const raw = item.topicBrief;
  if (item.origin?.kind !== "review" || !raw || typeof raw.title !== "string" || !item.id || typeof item.body !== "string" || typeof item.title !== "string"
    || typeof item.createdAt !== "string" || !Number.isFinite(Date.parse(item.createdAt))) return item;
  const origin = item.origin, id = item.id;
  return { ...item, topicBrief: { ...raw, version: 1, recommendationId: `review:${id}`, batchId: `review:${origin.id}`,
    directionId: item.profileId || "legacy-default", directionRevision: 1, title: raw.title, angle: raw.angle || "—",
    audience: raw.audience || "—", goal: raw.goal || "", platform: raw.platform || "—", format: raw.format || "",
    reason: raw.reason || "—", outline: raw.outline || [], missingEvidence: raw.missingEvidence || [],
    sources: [{ id, title: item.title, platform: "文本", summary: item.body.slice(0, 5000), evidence: "text" }],
    createdAt: item.createdAt, origin } };
}
const pending = new Map<string, Promise<Inspiration>>();
/** Explicit free library save, never Work/script/model/task creation. Server origin dedup survives remount. */
export async function saveReviewIdea(projectId: string, review: ContentReview, title: string, current: () => boolean = () => true): Promise<Inspiration> {
  const scope = profileScope(), source = currentFactory().projects.find(item => item.id === projectId);
  if (!source || !belongsToProfile(source, scope) || !scope.accountId || !scope.profileId
    || review.profileId !== scope.profileId || review.projectId && review.projectId !== projectId
    || review.conclusion !== "scale" || !review.id || review.id.length > 160 || !title.trim() || title.trim().length > 200)
    throw new Error("An owned scale review and topic are required / 需要本人作品的加码复盘和选题");
  const topic = workTopic(source);
  const signature = JSON.stringify([source.title, source.series, topic]);
  const validate = () => {
    assertProfileScope(scope);
    const latest = currentFactory().projects.find(item => item.id === projectId);
    if (!current() || !latest || !belongsToProfile(latest, scope) || JSON.stringify([latest.title, latest.series, workTopic(latest)]) !== signature)
      throw new DOMException("Review topic context changed", "AbortError");
  };
  const verify = async () => { validate(); const account = await api.nexcutAccountStatus(); validate();
    if (!account.loggedIn || account.user?.id !== scope.accountId) throw new DOMException("Review account changed", "AbortError"); };
  const key = JSON.stringify([scope.accountId, scope.profileId, review.id]);
  const existing = pending.get(key); if (existing) return existing;
  const task = (async () => {
    await verify();
    const origin = { kind: "review" as const, id: review.id! };
    const series = (source.series || topic.series || topic.title).slice(0, 200);
    const brief = { title: title.trim(), angle: topic.angle.slice(0, 1000), audience: topic.audience.slice(0, 1000),
      goal: topic.goal.slice(0, 1000), platform: topic.platform.slice(0, 30), format: topic.format.slice(0, 100),
      reason: (review.summary || topic.reason).slice(0, 2000), outline: [], missingEvidence: [], sources: [], series, origin };
    const value = await cloudRequest<{ inspiration: Inspiration & { accountId?: unknown } }>("/inspirations/text", { method: "POST", body: { text: brief.title, title: brief.title, topicBrief: brief, origin } });
    await verify();
    const item = value?.inspiration;
    if (!item || typeof item.id !== "string" || !/^[A-Za-z0-9_-]{1,160}$/.test(item.id)
      || item.profileId !== scope.profileId || item.accountId && item.accountId !== scope.accountId
      || item.sourceType !== "text" || item.asTemplate || item.origin?.kind !== "review" || item.origin.id !== origin.id
      || typeof item.title !== "string" || !item.title.trim() || item.title.length > 200
      || typeof item.body !== "string" || !item.body.trim() || item.body.length > 20000
      || typeof item.createdAt !== "string" || !Number.isFinite(Date.parse(item.createdAt))
      || !item.topicBrief || typeof item.topicBrief.title !== "string" || item.topicBrief.title !== item.title
      || typeof item.topicBrief.series !== "string" || !item.topicBrief.series.trim() || item.topicBrief.series.length > 200
      || item.topicBrief.origin && (item.topicBrief.origin.kind !== "review" || item.topicBrief.origin.id !== origin.id)
      || ["angle", "audience", "goal", "platform", "format", "reason"].some(key => {
        const value = (item.topicBrief as unknown as Record<string, unknown>)[key];
        return value !== undefined && typeof value !== "string";
      }))
      throw new Error("Invalid saved review topic; retry / 复盘选题保存回执无效，请重试");
    const saved = hydrateReviewIdea(item);
    if (!isTopicBrief(saved.topicBrief)) throw new Error("Invalid saved review topic brief / 复盘选题回执无效");
    // No optimistic local Work or library row; the authoritative list owns observation.
    return saved;
  })();
  pending.set(key, task);
  try { return await task; } finally { if (pending.get(key) === task) pending.delete(key); }
}
