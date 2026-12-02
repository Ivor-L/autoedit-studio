import type { Inspiration } from "./cloud";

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
