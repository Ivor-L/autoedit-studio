// Server-owned calendar contracts. Reads never authorize production or AI work.
import { cloudRequest } from "./cloud";
import type { DiscoveryQuote, TopicBrief } from "./discovery";

export interface CalendarGeneration {
  avatarId: string;
  language: "zh-CN" | "yue";
  /** Hard generated-audio maximum for capped calendar production. */
  durationSeconds: number;
  requirement: string;
  maxCredits: number;
  dailyCredits: number;
  monthlyCredits: number;
}
export interface CalendarInput {
  title: string;
  date: string;
  time: string;
  timezone: string;
  platform: string;
  notes: string;
  inspirationId?: string;
  recommendationId?: string;
  projectId?: string;
  locked: boolean;
  autoGenerate: boolean;
  leadHours: number;
  generation?: CalendarGeneration;
}
export type CalendarStatus = "planned" | "generating" | "ready" | "failed" | "blocked" | "uncertain";
export interface CalendarItem extends CalendarInput {
  id: string;
  revision: number;
  directionId: string | null;
  directionRevision: number | null;
  topicBrief?: TopicBrief;
  createdAt: string;
  updatedAt: string;
  productionAt: string | null;
  status: CalendarStatus;
  script?: string;
  presenterJobId?: string;
  videoUrl?: string;
  reason?: string;
  activeRunId?: string;
  profileId?: string;
  productionRun?: { id: string; status: "queued" | "processing" | "completed" | "failed" | "cancelled" | "uncertain"; startedAt: string; credits: number; scriptStatus?: string; videoStatus?: string };
}
export interface CalendarState { items: CalendarItem[]; workerAvailable: boolean; productionAvailable?: boolean; unavailableCode?: string; reason?: string }
export interface CalendarPreview {
  durationIsHardMaximum?: boolean;
  supportedAvatarTypes?: Array<"IMAGE" | "VIDEO">;
  estimateOnly?: boolean;
  consentAvailable?: boolean;
  productionAvailable?: boolean;
  unavailableCode?: string;
  reason?: string;
  previewId: string;
  expiresAt: string;
  totalCredits: number;
  scriptCredits: number;
  videoCredits: number;
  balance: number;
  workerAvailable: boolean;
}
export interface CalendarPlanInput {
  startDate: string;
  days: number;
  perWeek: number;
  weekdays: number[];
  time: string;
  timezone: string;
  instruction: string;
}
export interface CalendarPlanJob {
  jobId: string;
  status: "queued" | "processing" | "completed" | "failed" | "cancelled";
  credits: number;
  error?: string;
  result?: { draftId: string; directionRevision: number; items: CalendarInput[]; warnings: string[] };
}
const enc = encodeURIComponent;
export const calendar = {
  list: (from: string, to: string, signal?: AbortSignal) =>
    cloudRequest<CalendarState>(`/calendar?from=${enc(from)}&to=${enc(to)}`, { signal }),
  get: (id: string, signal?: AbortSignal) => cloudRequest<{ item: CalendarItem }>(`/calendar/${enc(id)}`, { signal }),
  create: (input: CalendarInput, idempotencyKey: string, previewId?: string) =>
    cloudRequest<{ item: CalendarItem }>("/calendar", { method: "POST", body: { input, idempotencyKey, ...(previewId ? { previewId } : {}) } }),
  update: (id: string, input: CalendarInput, expectedRevision: number, previewId?: string) =>
    cloudRequest<{ item: CalendarItem }>(`/calendar/${enc(id)}`, { method: "PUT", body: { input, expectedRevision, ...(previewId ? { previewId } : {}) } }),
  remove: (id: string, expectedRevision: number) =>
    cloudRequest<void>(`/calendar/${enc(id)}?expectedRevision=${expectedRevision}`, { method: "DELETE" }),
  preview: (input: CalendarInput, item?: Pick<CalendarItem, "id" | "revision">) =>
    cloudRequest<CalendarPreview>("/calendar/preview", { method: "POST", body: { input, ...(item ? { entryId: item.id, expectedRevision: item.revision } : {}) } }),
  produce: (id: string, expectedRevision: number, previewId: string, idempotencyKey: string) =>
    cloudRequest<{ item: CalendarItem }>(`/calendar/${enc(id)}/produce`, { method: "POST", body: { expectedRevision, previewId, idempotencyKey } }),
  link: (id: string, expectedRevision: number, projectId: string, presenterJobId?: string, signal?: AbortSignal) =>
    cloudRequest<{ item: CalendarItem }>(`/calendar/${enc(id)}/link`, { method: "POST", signal, body: { expectedRevision, projectId, ...(presenterJobId ? { presenterJobId } : {}) } }),
  quotePlan: (input: CalendarPlanInput) => cloudRequest<DiscoveryQuote>("/calendar/plan/quote", { method: "POST", body: { input } }),
  runPlan: (quoteId: string, idempotencyKey: string) => cloudRequest<CalendarPlanJob>("/calendar/plan/run", { method: "POST", body: { quoteId, idempotencyKey } }),
  plan: (id: string, signal?: AbortSignal) => cloudRequest<CalendarPlanJob>(`/calendar/plans/${enc(id)}`, { signal }),
  confirmPlan: (id: string, idempotencyKey: string) => cloudRequest<{ items: CalendarItem[] }>(`/calendar/plans/${enc(id)}/confirm`, { method: "POST", body: { idempotencyKey } }),
};

/** Explicit editable fields only; never send status, artifacts or server authorization back. */
export function calendarInput(item: CalendarInput): CalendarInput {
  return {
    title: item.title, date: item.date, time: item.time, timezone: item.timezone, platform: item.platform,
    notes: item.notes, locked: item.locked, autoGenerate: item.autoGenerate, leadHours: item.leadHours,
    ...(item.inspirationId ? { inspirationId: item.inspirationId } : {}),
    ...(item.recommendationId ? { recommendationId: item.recommendationId } : {}),
    ...(item.projectId ? { projectId: item.projectId } : {}),
    ...(item.generation ? { generation: {
      avatarId: item.generation.avatarId, language: item.generation.language, durationSeconds: item.generation.durationSeconds,
      requirement: item.generation.requirement, maxCredits: item.generation.maxCredits,
      dailyCredits: item.generation.dailyCredits, monthlyCredits: item.generation.monthlyCredits,
    } } : {}),
  };
}
