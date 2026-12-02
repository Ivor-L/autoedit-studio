import { cloudRequest, type Inspiration } from "./cloud";
import { topicFromBreakdown, type TopicReference, type StructuredTopic } from "./breakdown";
import type { IterationIdea } from "./iterationProject";
import { hydrateReviewIdea } from "./reviewIdeaModel";
export const BREAKDOWN_IDEA_SAVE_AVAILABLE = true;
type IdeaOrigin = { kind: "breakdown"; id: string; topicIndex: number };
/** Local project origins use composite IDs; backend Origin uses source ID + topicIndex. */
export function structuredIdeaWire(item: Inspiration, index: number, mode: TopicReference["mode"] = "structure") {
  const { topicBrief, reference } = topicFromBreakdown(item, index, mode);
  const origin: IdeaOrigin = { kind: "breakdown", id: item.id, topicIndex: index };
  const { title, angle, audience, goal, platform, format, reason, outline, missingEvidence, sources } = topicBrief;
  return { text: `${title}\n${angle}`, title, topicBrief: { title, angle, audience, goal, platform, format, reason, outline, missingEvidence, sources, origin }, origin, reference };
}
/** Rehydrate server IdeaBrief into the local v1 snapshot without sending v1 metadata over the wire. */
export function hydrateStructuredIdea(item: Inspiration): Inspiration {
  if (item.origin?.kind === "review") return hydrateReviewIdea(item);
  const raw = item as Inspiration & { origin?: IdeaOrigin; topicBrief?: Partial<StructuredTopic> };
  if (raw.origin?.kind !== "breakdown" || !Number.isInteger(raw.origin.topicIndex) || !raw.topicBrief) return item;
  const index = raw.origin.topicIndex!, id = `${raw.origin.id}:${index}`, origin = { kind: "breakdown" as const, id };
  const brief = raw.topicBrief;
  return { ...item, origin, topicBrief: { ...brief, version: 1, recommendationId: `breakdown:${id}`, batchId: `breakdown:${raw.origin.id}`,
    directionId: item.profileId || "legacy-default", directionRevision: 1, title: brief.title || item.title, angle: brief.angle || "—",
    audience: brief.audience || "—", goal: brief.goal || "", platform: brief.platform || "—", format: brief.format || "", reason: brief.reason || "—",
    outline: brief.outline || [], missingEvidence: brief.missingEvidence || [], sources: brief.sources || [], createdAt: brief.createdAt || item.createdAt || new Date().toISOString(), origin } };
}
export async function saveBreakdownIdea(item: Inspiration, index: number, mode: TopicReference["mode"] = "structure"): Promise<Inspiration & IterationIdea> {
  const value = await cloudRequest<{ inspiration: Inspiration }>("/inspirations/text", { method: "POST", body: structuredIdeaWire(item, index, mode) });
  return hydrateStructuredIdea(value.inspiration);
}
