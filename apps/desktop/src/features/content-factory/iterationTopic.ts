import type { CreatorProfile } from "./profiles";
import type { StructuredTopic, TopicOrigin } from "./breakdown";
/** Deterministic baseline, not an invented angle/evidence claim. Agent step one fills the blanks. */
export function topicFromIdea(text: string, id: string, profile: CreatorProfile | null, ownScript = false): StructuredTopic {
  const value = text.trim(), first = value.split(/\r?\n/)[0] || value;
  const origin: TopicOrigin = { kind: "idea", id };
  return { version: 1, recommendationId: `idea:${id}`, batchId: `idea:${id}`, directionId: profile?.id || "legacy-default",
    directionRevision: profile?.revision || 1, title: (ownScript ? first : value).slice(0, 300) || "—", angle: "—",
    audience: profile?.positioning.audience.text || "—", goal: profile?.positioning.goal.text || "", platform: profile?.platforms[0] || "—",
    format: profile?.positioning.format.text || "", reason: "—", outline: [], missingEvidence: [],
    sources: [{ id, title: first.slice(0, 300) || "—", platform: profile?.platforms[0] || "—", summary: value.slice(0, 5000), evidence: "text" }],
    createdAt: new Date().toISOString(), origin };
}
