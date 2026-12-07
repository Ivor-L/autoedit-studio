import { cloudRequest, type Inspiration } from "./cloud";
import type { TopicBrief } from "./discovery";
import { profileScope } from "./profileScope";
export type BreakdownStatus = "fetching" | "transcribing" | "analyzing" | "ready" | "no_content" | "failed" | "credits";
export interface InspirationBreakdown {
  oneLiner: string;
  hook: { quote: string; type: string; why: string };
  segments: Array<{ start?: number | null; end?: number | null; role: string; summary: string }>;
  whyViral: { reusable: string[]; notReusable: string[] };
  commentNeeds?: string[]; template: string;
  /** Chosen on the desktop by the local topic skill; empty until then. */
  topics: Array<{ title: string; angle: string; why: string; audience?: string; goal?: string; anchor?: string; titleExample?: string }>;
  visual?: { cuts: number; avgShotSec: number; subtitleStyle: string; notes: string[] };
  sourceQuality: "text" | "transcript";
  profileId: string; profileRevision: number; model: string; createdAt: string;
}
export interface TopicOrigin { kind: "recommendation" | "breakdown" | "idea" | "calendar" | "review"; id: string }
export interface TopicReference { inspirationId: string; mode: "topic" | "structure" | "close"; pickedTopicIndex?: number }
export type StructuredTopic = TopicBrief & { origin: TopicOrigin; series?: string; expiresAt?: string; sensitive?: boolean };
export function isInspirationBreakdown(value: unknown): value is InspirationBreakdown {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>, text = (v: unknown): v is string => typeof v === "string" && v.length <= 20000;
  const list = (v: unknown): v is string[] => Array.isArray(v) && v.length <= 100 && v.every(text);
  if (!["text", "transcript"].includes(String(row.sourceQuality)) || !text(row.oneLiner) || !row.oneLiner.trim()
    || !text(row.template) || !text(row.profileId) || !text(row.model) || !text(row.createdAt)
    || !Number.isInteger(row.profileRevision) || Number(row.profileRevision) < 1) return false;
  const hook = row.hook as Record<string, unknown> | null, factors = row.whyViral as Record<string, unknown> | null;
  if (!hook || ![hook.quote, hook.type, hook.why].every(text) || !factors || !list(factors.reusable) || !list(factors.notReusable)) return false;
  if (row.commentNeeds !== undefined && !list(row.commentNeeds)) return false;
  if (!Array.isArray(row.segments) || row.segments.length > 100 || !row.segments.every(s => s && typeof s === "object"
    && text(s.role) && text(s.summary) && [s.start, s.end].every(n => n == null || (typeof n === "number" && Number.isFinite(n) && n >= 0)))) return false;
  if (!Array.isArray(row.topics) || row.topics.length > 12 || !row.topics.every(t => t && typeof t === "object" && [t.title, t.angle, t.why].every(text))) return false;
  if (row.visual !== undefined) {
    const v = row.visual as Record<string, unknown> | null;
    if (!v || ![v.cuts, v.avgShotSec].every(n => typeof n === "number" && Number.isFinite(n) && n >= 0) || !text(v.subtitleStyle) || !list(v.notes)) return false;
  }
  return true;
}
export function usableBreakdown(item: Inspiration): item is Inspiration & { breakdown: InspirationBreakdown } {
  return item.breakdownStatus === "ready" && isInspirationBreakdown(item.breakdown);
}
/** Never manufacture a topic from somebody else's title or legacy rule analysis. */
export function topicFromBreakdown(item: Inspiration, index: number, mode: TopicReference["mode"] = "structure"): { topicBrief: StructuredTopic; origin: TopicOrigin; reference: TopicReference } {
  if (!usableBreakdown(item)) throw new Error("Breakdown is not ready");
  const source = item.breakdown, topic = source.topics[index];
  if (!topic?.title.trim() || !topic.angle.trim()) throw new Error("Invalid breakdown topic");
  if (topic.title.replace(/\s+/g, "").toLocaleLowerCase() === item.title.replace(/\s+/g, "").toLocaleLowerCase()) throw new Error("The original title is not your topic");
  const scope = profileScope();
  if (scope.profileId && source.profileId !== scope.profileId) throw new Error("Generate topics for the current profile first");
  const origin: TopicOrigin = { kind: "breakdown", id: `${item.id}:${index}` };
  const topicBrief: StructuredTopic = {
    version: 1, recommendationId: `breakdown:${origin.id}`, batchId: `breakdown:${item.id}`, directionId: source.profileId,
    directionRevision: Math.max(1, source.profileRevision), title: topic.title, angle: topic.angle, audience: topic.audience || "—", goal: topic.goal || "", platform: item.platform || "—", format: "",
    reason: topic.why, outline: [], missingEvidence: [], ...(topic.anchor ? { anchor: topic.anchor } : {}), ...(topic.titleExample ? { titleExample: topic.titleExample } : {}), sources: [{ id: item.id, title: item.title, platform: item.platform || "—", summary: source.oneLiner,
      evidence: "text", ...(item.sourceUrl ? { sourceUrl: item.sourceUrl } : {}) }], createdAt: source.createdAt, origin,
  };
  return { topicBrief, origin, reference: { inspirationId: item.id, mode, pickedTopicIndex: index } };
}
export interface BreakdownAdmission {
  jobId: string | null; status: "queued" | "processing" | "completed" | "failed" | "cancelled" | "uncertain";
  inspirationIds: string[]; inspiration: Inspiration; error?: string | null;
}
export function checkedBreakdownAdmission(value: unknown, sourceId: string): BreakdownAdmission {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid breakdown admission");
  const row = value as Record<string, unknown>, source = row.inspiration as Record<string, unknown> | null;
  if (typeof row.status !== "string" || !["queued", "processing", "completed", "failed", "cancelled", "uncertain"].includes(row.status)
    || !(row.jobId === null || typeof row.jobId === "string" && !!row.jobId.trim())
    || (row.status === "uncertain" && (typeof row.jobId !== "string" || !row.jobId.trim()))
    || !Array.isArray(row.inspirationIds) || !row.inspirationIds.includes(sourceId)
    || !source || source.id !== sourceId || typeof source.breakdownStatus !== "string") throw new Error("Invalid breakdown admission");
  return value as BreakdownAdmission;
}
export interface BreakdownReceipt {
  jobId: string; status: "processing" | "completed" | "failed" | "uncertain";
  credits: number; result: Record<string, unknown>; error?: string | null; inspiration?: Inspiration;
}
export const breakdownOperationId = () => crypto.randomUUID();
const operations = new Map<string, string>();
const operationKey = (sourceId: string, action: string) => `nexcut.breakdown.operation.${JSON.stringify([profileScope().accountId, profileScope().profileId, sourceId, action])}`;
/** Retain failed/uncertain operations across detail remount/restart; reads never dispatch work. */
export function pendingBreakdownOperation(sourceId: string, action: string): string {
  const key = operationKey(sourceId, action);
  let id = operations.get(key);
  try {
    id ||= localStorage.getItem(key) || undefined;
    if (!id || !/^[A-Za-z0-9_-]{16,80}$/.test(id)) id = breakdownOperationId();
    // Fail closed before any paid dispatch when restart-safe identity cannot be saved.
    localStorage.setItem(key, id);
  } catch { throw new Error("Cannot save a safe retry operation / 无法保存安全重试编号，请检查本机存储"); }
  operations.set(key, id);
  return id;
}
export function finishBreakdownOperation(sourceId: string, action: string): void {
  const key = operationKey(sourceId, action); operations.delete(key);
  try { localStorage.removeItem(key); } catch { /* Reusing a completed ID is safe. */ }
}
/** A malformed response is not proof that a paid operation failed. Keep its identity. */
export function checkedBreakdownReceipt(value: unknown): BreakdownReceipt {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid breakdown receipt");
  const row = value as Record<string, unknown>;
  if (typeof row.jobId !== "string" || !row.jobId.trim() || row.jobId.length > 200
    || typeof row.status !== "string" || !["processing", "completed", "failed", "uncertain"].includes(row.status)
    || typeof row.credits !== "number" || !Number.isFinite(row.credits) || row.credits < 0
    || !row.result || typeof row.result !== "object" || Array.isArray(row.result)
    || (row.error != null && typeof row.error !== "string")) throw new Error("Invalid breakdown receipt");
  return value as BreakdownReceipt;
}
async function paidBreakdownOperation(id: string, action: "topics" | "visual", operationId: string): Promise<BreakdownReceipt> {
  const receipt = checkedBreakdownReceipt(await cloudRequest<unknown>(`/inspirations/${encodeURIComponent(id)}/breakdown/${action}`, { method: "POST", body: { operationId } }));
  // Only a confirmed terminal failure allows a fresh explicit retry. Lost/invalid/unknown
  // acknowledgements retain the durable operation; GET observation never admits paid work.
  if (receipt.status === "failed") finishBreakdownOperation(id, action);
  return receipt;
}
const enc = encodeURIComponent;
export const breakdownClient = {
  // Admission identity is server-owned and idempotent while active/ready. No JSON body.
  start: (id: string) => cloudRequest<BreakdownAdmission>(`/inspirations/${enc(id)}/breakdown`, { method: "POST" }),
  supplement: (id: string, text: string) => cloudRequest<BreakdownAdmission>(`/inspirations/${enc(id)}/content`, { method: "PATCH", body: { text } }),
  cancel: (id: string) => cloudRequest<{ inspiration: Inspiration }>(`/inspirations/${enc(id)}/breakdown`, { method: "DELETE" }),
  topics: (id: string, operationId: string) => paidBreakdownOperation(id, "topics", operationId),
  quoteVisual: (id: string) => cloudRequest<{ totalCredits: number; balance: number }>(`/inspirations/${enc(id)}/breakdown/visual/quote`, { method: "POST" }),
  visual: (id: string, operationId: string) => paidBreakdownOperation(id, "visual", operationId),
};
