// Phase-one NexCut discovery contract. Server owns directions, quotes and recommendation batches.
import type { WritingDnaProfile } from "@pi-desktop/shared";
import { cloudRequest, type RadarConfig } from "./cloud";

export interface ContentDirectionInput {
  name: string;
  identity: string;
  audience: string;
  valueProposition: string;
  goal: string;
  platform: string;
  format: string;
  resources: string;
  boundaries: string;
  pillars: string[];
  keywords: string[];
  styleName?: string;
}
export interface ContentDirection extends ContentDirectionInput {
  id: string;
  revision: number;
  updatedAt: string;
}
export interface DirectionState {
  direction: ContentDirection | null;
  suggestedProfile: Partial<ContentDirectionInput>;
  radarConfig: RadarConfig;
}
export interface DiscoveryQuote {
  quoteId: string;
  totalCredits: number;
  balance: number;
  expiresAt: string;
  modelKey: string;
}
export interface TopicSource {
  id: string;
  title: string;
  platform: string;
  sourceUrl?: string;
  author?: string;
  publishedAt?: string;
  summary: string;
  evidence: "text" | "title_only";
}
export interface TopicBrief {
  version: 1;
  recommendationId: string;
  batchId: string;
  directionId: string;
  directionRevision: number;
  title: string;
  angle: string;
  audience: string;
  goal: string;
  platform: string;
  format: string;
  reason: string;
  outline: string[];
  missingEvidence: string[];
  sources: TopicSource[];
  styleName?: string;
  origin?: { kind: "recommendation" | "breakdown" | "idea" | "calendar" | "review"; id: string };
  series?: string;
  expiresAt?: string;
  sensitive?: boolean;
  /** Topic card: the experience or number that makes viewers trust the creator (may be a placeholder). */
  anchor?: string;
  /** Topic card: one example title. The topic itself is `title`. */
  titleExample?: string;
  createdAt: string;
}
export type TopicFeedback = "none" | "saved" | "dismissed" | "selected";
export interface TopicCandidate {
  id: string;
  brief: TopicBrief;
  feedback: TopicFeedback;
  feedbackReason?: string | null;
  parentRecommendationId?: string;
}
export interface TopicBatch {
  id: string;
  directionId: string;
  directionRevision: number;
  createdAt: string;
  sourceCount: number;
  stale: boolean;
  items: TopicCandidate[];
}
export interface DiscoveryJob {
  jobId: string;
  kind: "direction_plan" | "topic_recommend" | "topic_reangle";
  status: "queued" | "processing" | "completed" | "failed" | "cancelled";
  credits: number;
  stale: boolean;
  result: { plan?: ContentDirectionInput; batch?: TopicBatch };
  error?: string | null;
}
export interface RecommendationInput {
  limit: number;
  style?: WritingDnaProfile;
  styleName?: string;
  excludeTopics: { title: string; angle: string }[];
}
export interface ReangleInput extends RecommendationInput {
  candidateId: string;
  instruction?: string;
}
export interface TopicLibrary {
  items: TopicCandidate[];
  nextCursor: string | null;
}
export const discovery = {
  direction: () => cloudRequest<DirectionState>("/direction"),
  saveDirection: (input: ContentDirectionInput, expectedRevision: number | null, applyRadarKeywords: boolean) =>
    cloudRequest<DirectionState>("/direction", { method: "PUT", body: { input, expectedRevision, applyRadarKeywords } }),
  quotePlan: (input: ContentDirectionInput, style?: WritingDnaProfile) =>
    cloudRequest<DiscoveryQuote>("/direction/plan/quote", { method: "POST", body: { input, ...(style ? { style } : {}) } }),
  runPlan: (quoteId: string, idempotencyKey: string) =>
    cloudRequest<DiscoveryJob>("/direction/plan/run", { method: "POST", body: { quoteId, idempotencyKey } }),
  quoteRecommendations: (input: RecommendationInput) =>
    cloudRequest<DiscoveryQuote>("/topics/recommend/quote", { method: "POST", body: input }),
  runRecommendations: (quoteId: string, idempotencyKey: string) =>
    cloudRequest<DiscoveryJob>("/topics/recommend/run", { method: "POST", body: { quoteId, idempotencyKey } }),
  quoteAngles: (input: ReangleInput) =>
    cloudRequest<DiscoveryQuote>("/topics/angles/quote", { method: "POST", body: input }),
  runAngles: (quoteId: string, idempotencyKey: string) =>
    cloudRequest<DiscoveryJob>("/topics/angles/run", { method: "POST", body: { quoteId, idempotencyKey } }),
  topicLibrary: (state: "saved" | "dismissed" | "selected", cursor?: string) =>
    cloudRequest<TopicLibrary>(`/topics/library?state=${state}&limit=20${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`),
  job: (id: string) => cloudRequest<DiscoveryJob>(`/discovery/jobs/${encodeURIComponent(id)}`),
  latestBatch: () => cloudRequest<{ batch: TopicBatch | null }>("/topics/batches/latest"),
  feedback: (id: string, state: TopicFeedback, reason?: string) =>
    cloudRequest<{ item: TopicCandidate }>(`/topics/${encodeURIComponent(id)}/feedback`, { method: "PUT", body: { state, ...(reason ? { reason } : {}) } }),
};
