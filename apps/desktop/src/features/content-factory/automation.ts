// Phase-three wire contract: only explicit save/preview changes authorization; reads never dispatch.
import type { WritingDnaProfile } from "@pi-desktop/shared";
import { cloudRead, cloudRequest } from "./cloud";

export interface AutomationInput {
  enabled: boolean;
  collect: boolean;
  recommend: boolean;
  frequency: "daily" | "weekly";
  weekday: number;
  time: string;
  timezone: string;
  maxRequestsPerRun: number;
  perRunCredits: number;
  dailyCredits: number;
  monthlyCredits: number;
  dailyRequests: number;
  monthlyRequests: number;
  topicLimit: number;
  notify: boolean;
}
export interface AutomationConfig extends AutomationInput {
  id: string;
  revision: number;
  nextRunAt: string | null;
  lastRunAt: string | null;
  directionRevision: number;
  updatedAt: string;
  /** Exact saved authorization is newly confirmed for pure recommendations. */
  recommendationOnlyAuthorized?: boolean;
}
export interface AutomationUsage {
  dayCredits: number;
  monthCredits: number;
  dayRequests: number;
  monthRequests: number;
}
export interface AutomationState {
  config: AutomationConfig | null;
  usage: AutomationUsage;
  workerAvailable: boolean;
  /** New scoped executor capability; absent on older servers. */
  recommendationOnlyAvailable?: boolean;
  legacyScheduleActive: boolean;
  unreadCount: number;
}
export interface AutomationPreview {
  previewId: string;
  expiresAt: string;
  collectionRequests: number;
  collectionCredits: number;
  recommendationCredits: number;
  maxCredits: number;
  balance: number;
  directionRevision: number;
  workerAvailable: boolean;
}
export type RecommendationSchedule = Pick<AutomationInput, "frequency" | "weekday" | "time" | "timezone" | "topicLimit" | "notify">;
export type AutomationLimits = Pick<AutomationInput, "perRunCredits" | "dailyCredits" | "monthlyCredits">;
export interface RecommendationPreview extends AutomationPreview {
  input: AutomationInput;
  previousLimits: AutomationLimits | null;
  limitsChanged: boolean;
}
export const recommendationOnlyAvailable = (state: AutomationState): boolean => state.recommendationOnlyAvailable === true;

export type AutomationRunStatus = "queued" | "collecting" | "recommending" | "completed" | "partial" | "skipped" | "failed" | "paused" | "uncertain";
export interface AutomationRun {
  id: string;
  configRevision: number;
  directionRevision: number;
  scheduledAt: string;
  startedAt: string | null;
  completedAt: string | null;
  status: AutomationRunStatus;
  requestCount: number;
  chargedCredits: number;
  reservedCredits: number;
  collectionJobId: string | null;
  recommendationJobId: string | null;
  batchId: string | null;
  itemCount: number;
  reason: string | null;
}
export interface AutomationNotice {
  id: string;
  runId: string;
  kind: "ready" | "budget" | "error" | "review";
  message: string;
  createdAt: string;
  readAt: string | null;
  batchId: string | null;
}
export const automation = {
  state: (signal?: AbortSignal) => cloudRead<AutomationState>("/automation", { signal }),
  preview: (input: AutomationInput, style?: WritingDnaProfile, styleName?: string) =>
    cloudRequest<AutomationPreview>("/automation/preview", { method: "POST", body: { input, ...(style ? { style } : {}), ...(styleName ? { styleName } : {}) } }),
  save: (input: AutomationInput, expectedRevision: number | null, previewId?: string) =>
    cloudRequest<AutomationState>("/automation", { method: "PUT", body: { input, expectedRevision, ...(previewId ? { previewId } : {}) } }),
  recommendationPreview: (schedule: RecommendationSchedule, expectedRevision: number | null, style?: WritingDnaProfile, styleName?: string) =>
    cloudRequest<RecommendationPreview>("/automation/recommendation/preview", { method: "POST", body: { schedule, expectedRevision, ...(style ? { style } : {}), ...(styleName ? { styleName } : {}) } }),
  saveRecommendation: (input: AutomationInput, expectedRevision: number | null, previewId?: string) =>
    cloudRequest<AutomationState>("/automation/recommendation", { method: "PUT", body: { input, expectedRevision, ...(previewId ? { previewId } : {}) } }),
  pause: (expectedRevision: number) => cloudRequest<AutomationState>("/automation/pause", { method: "POST", body: { expectedRevision } }),
  runs: (cursor?: string) => cloudRequest<{ items: AutomationRun[]; nextCursor: string | null }>(`/automation/runs?limit=20${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`),
  run: (id: string) => cloudRequest<AutomationRun>(`/automation/runs/${encodeURIComponent(id)}`),
  notices: (cursor?: string) => cloudRequest<{ items: AutomationNotice[]; nextCursor: string | null }>(`/automation/notices?limit=20${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`),
  markRead: (id: string) => cloudRequest<{ item: AutomationNotice }>(`/automation/notices/${encodeURIComponent(id)}/read`, { method: "PUT" }),
};
