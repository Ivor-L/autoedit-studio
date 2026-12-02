import type { ContentReview, MetricCohort } from "./publishAnalytics";

export type ReviewCohortIdentity = { platform: string; contentType: string; series: string | null; isSponsored: boolean; window: "24h" | "72h" | "7d" };
const keys = ["platform", "contentType", "series", "isSponsored", "window"] as const;
const series = (value: unknown) => value === undefined || value === null ? null : value;

/** Only the conclusion's own comparable group can authorize profile changes. */
export function reviewConclusionCohort(review: ContentReview, projectId = review.projectId): MetricCohort | null {
  if (review.projectId && projectId && review.projectId !== projectId || !Array.isArray(review.cohorts)) return null;
  const applicable = review.cohorts.filter(group => group && Array.isArray(group.members)
    && (!projectId || group.members.some(member => member.projectId === projectId)));
  const selector = review.conclusionCohort;
  if (selector === null) return null;
  if (selector === undefined) return applicable.length === 1 ? applicable[0] : null;
  if (typeof selector !== "object" || Array.isArray(selector) || Object.keys(selector).length !== keys.length
    || keys.some(key => !(key in selector)) || typeof selector.platform !== "string" || typeof selector.contentType !== "string"
    || !(selector.series === null || typeof selector.series === "string") || typeof selector.isSponsored !== "boolean"
    || !["24h", "72h", "7d"].includes(selector.window)) return null;
  const matching = applicable.filter(group => keys.every(key => key === "series"
    ? series(group[key]) === series(selector[key]) : group[key] === selector[key]));
  return matching.length === 1 ? matching[0] : null;
}

export function reviewMemoryEligible(review: ContentReview, projectId = review.projectId): boolean {
  if (!review.id || review.memoryEligible !== true || !review.conclusion || review.conclusion === "insufficient_samples") return false;
  const group = reviewConclusionCohort(review, projectId);
  return !!group && Number.isInteger(group.sampleCount) && group.sampleCount >= 4
    && ["views", "interactions"].some(field => Number.isInteger(group.stats?.[field]?.n) && group.stats[field].n >= 4);
}
