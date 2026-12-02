import { cloudRequest } from "./cloud";

export const METRIC_FIELDS = ["views", "completion", "likes", "comments", "saves", "shares", "newFollowers"] as const;
export type MetricField = (typeof METRIC_FIELDS)[number];
export type Metrics = Partial<Record<MetricField, number>>;
export type MetricWindow = "24h" | "72h" | "7d";
export interface PublishRecord {
  id: string; profileId: string; projectId: string; platform: string; url: string; publishedAt: string;
  isSponsored: boolean; contentType: "presenter" | "edit" | "series"; series?: string;
  externalFactors: Array<"hotspot" | "paidTraffic" | "unknown">; attribution: Record<string, unknown>; productionSeconds?: number;
}
export interface MetricSnapshot {
  id: string; recordId: string; projectId: string; profileId: string; platform: string; window: MetricWindow;
  metrics: Metrics; source: "manual" | "screenshot" | "public"; capturedAt: string;
  derived: { deepEngagementRate: number | null; followersPerThousand: number | null; interactions: number | null };
}
export interface MetricCohort {
  platform: string; contentType: string; series?: string | null; isSponsored: boolean; window: MetricWindow; sampleCount: number;
  evidenceLevel: "data_only" | "preliminary" | "eligible_for_confirmation"; memoryEligible: boolean;
  interactionBaseline?: { n: number; median: number | null; scope: "profile_comparable_cohort" };
  stats: Record<string, { n: number; median: number | null; p75: number | null }>;
  members: Array<{ recordId: string; projectId: string; publishedAt?: string | null; attribution?: Record<string, unknown>; metrics: Metrics; uncertain: boolean }>;
}
export type ReviewConclusion = "scale" | "repackage" | "change_series" | "adapt_platform" | "stop" | "insufficient_samples";
export interface ContentReview {
  id?: string; profileId: string; projectId?: string; cohorts: MetricCohort[]; conclusion: ReviewConclusion | null;
  summary?: string; memoryEligible: boolean; uncertain: boolean; credits?: number; status?: string; error?: string;
  conclusionCohort?: import("./reviewEvidence").ReviewCohortIdentity | null;
  experiment: { variable: "opening" | "title" | "cover" | "avatar" | "preset" | "publishTime"; hypothesis: string; successCriterion: string; window: MetricWindow } | null;
}
export interface WeeklyReview { profileId: string; weekStart: string; publishedCount: number; completedCount: number | null; productionSeconds: number | null; strongestContent: { projectId: string; metrics: Metrics; attribution?: Record<string, unknown> } | null; strongestBasis?: "views_relative_to_cohort_median" | "interactions_relative_to_profile_median" | null; strongestScore?: number | null; review?: ContentReview | null; cohorts: MetricCohort[]; experiment: ContentReview["experiment"] }
export interface PaidMetricResult { status: string; jobId: string; result?: { metrics: Metrics }; credits?: number; error?: string }
const scope = (path: string, profileId?: string) => profileId ? `${path}${path.includes("?") ? "&" : "?"}profileId=${encodeURIComponent(profileId)}` : path;
export function parseMetricInputs(value: Partial<Record<MetricField, string>>): Metrics {
  const out: Metrics = {};
  for (const key of METRIC_FIELDS) {
    const raw = value[key]?.trim();
    if (!raw) continue;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0 || (key === "completion" ? n > 100 : !Number.isInteger(n))) throw new Error(`Invalid metric: ${key}`);
    out[key] = key === "completion" ? n / 100 : n;
  }
  return out;
}
export function metricInputs(value: Metrics): Partial<Record<MetricField, string>> {
  return Object.fromEntries(METRIC_FIELDS.filter(key => value[key] !== undefined).map(key => [key, String(key === "completion" ? value[key]! * 100 : value[key]) ]));
}
export function reviewAction(conclusion: ReviewConclusion): "new-series" | "packaging" | "profile" | "platform" | "stop" | "none" {
  return { scale: "new-series", repackage: "packaging", change_series: "profile", adapt_platform: "platform", stop: "stop", insufficient_samples: "none" }[conclusion] as ReturnType<typeof reviewAction>;
}
export const analyticsClient = {
  reminders: (profileId?: string) => cloudRequest<{ items: Array<{ recordId: string; projectId: string; platform: string; window: MetricWindow; dueAt: string }> }>(scope("/metrics/reminders", profileId)),
  records: (projectId: string, profileId?: string) => cloudRequest<{ items: PublishRecord[] }>(scope(`/publish-records?projectId=${encodeURIComponent(projectId)}`, profileId)),
  saveRecord: (input: Omit<PublishRecord, "id" | "profileId">, profileId?: string, id?: string) => cloudRequest<{ record: PublishRecord }>(scope(`/publish-records${id ? `/${encodeURIComponent(id)}` : ""}`, profileId), { method: id ? "PATCH" : "POST", body: input }),
  deleteRecord: (id: string, profileId?: string) => cloudRequest(scope(`/publish-records/${encodeURIComponent(id)}`, profileId), { method: "DELETE" }),
  snapshots: (projectId: string, profileId?: string) => cloudRequest<{ items: MetricSnapshot[] }>(scope(`/metrics/snapshots?projectId=${encodeURIComponent(projectId)}`, profileId)),
  saveMetrics: (input: { recordId: string; window: MetricWindow; metrics: Metrics; source: "manual" | "screenshot"; operationId: string; ocrJobId?: string; confirmed: boolean }, profileId?: string) => cloudRequest<{ snapshot: MetricSnapshot }>(scope("/metrics/snapshots", profileId), { method: "POST", body: input }),
  fetchPublic: (recordId: string, window: MetricWindow, operationId: string, profileId?: string) => cloudRequest<PaidMetricResult>(scope("/metrics/public", profileId), { method: "POST", body: { recordId, window, operationId } }),
  ocr: (file: File, operationId: string, profileId?: string) => { const form = new FormData(); form.set("file", file); form.set("operationId", operationId); return cloudRequest<PaidMetricResult>(scope("/metrics/ocr", profileId), { method: "POST", form }); },
  review: (projectId: string, window: MetricWindow, operationId: string, paid: boolean, profileId?: string) => cloudRequest<ContentReview>(scope(paid ? "/reviews" : "/reviews/preview", profileId), { method: "POST", body: { projectId, window, operationId } }),
  weeklyReview: (weekStart: string, operationId: string, profileId?: string, signal?: AbortSignal) => cloudRequest<ContentReview>(scope("/reviews", profileId), { method: "POST", body: { weekStart, window: "72h", operationId }, signal }),
  weekly: (weekStart: string, profileId?: string) => cloudRequest<WeeklyReview>(scope(`/reviews/weekly?weekStart=${weekStart}`, profileId)),
  memory: (profileId: string, input: { id: string; kind: "topic" | "packaging" | "editing" | "avoid"; text: string; stage: "observed" | "kept" | "stopped"; refId: string; confirmed: true }) => cloudRequest(scope(`/profiles/${encodeURIComponent(profileId)}/memory/actions`, profileId), { method: "POST", body: input }),
};
