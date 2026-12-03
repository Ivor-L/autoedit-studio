import { cloudRequest, type Inspiration } from "./cloud";
import { breakdownClient, type BreakdownAdmission } from "./breakdown";
import { assertProfileScope, belongsToProfile, profileScope } from "./profileScope";
import { currentFactory } from "./store";
import type { ContentReview } from "./publishAnalytics";

const pending = new Map<string, Promise<BreakdownAdmission>>();
/** The explicit priced button grants exactly the existing durable text-breakdown pipeline. */
export async function saveWorkTemplate(projectId: string, review: ContentReview): Promise<BreakdownAdmission> {
  const scope = profileScope(), project = currentFactory().projects.find(item => item.id === projectId);
  const script = currentFactory().scripts.find(item => item.id === project?.scriptId);
  if (!project || !script?.body.trim() || !belongsToProfile(project, scope) || review.profileId !== scope.profileId || review.projectId !== projectId || review.conclusion !== "scale" || !review.id) throw new Error("An owned scale review and final script are required / 需要本人作品、定稿和加码复盘");
  const key = `${scope.accountId}:${scope.profileId}:${review.id}`;
  const prior = pending.get(key); if (prior) return prior;
  const task = (async () => {
    const origin = { kind: "review", id: review.id };
    const result = await cloudRequest<{ inspiration: Inspiration }>("/inspirations/text", { method: "POST", body: { text: script.body, title: project.title, origin, asTemplate: true } });
    assertProfileScope(scope);
    // Source identity is durable server-side. Failed/uncertain admission retries reuse it.
    return breakdownClient.start(result.inspiration.id);
  })();
  pending.set(key, task); try { return await task; } finally { if (pending.get(key) === task) pending.delete(key); }
}
