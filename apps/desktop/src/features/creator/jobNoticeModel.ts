import type { CreatorNoticeTarget } from "@pi-desktop/shared";
import type { CreatorJobKind } from "./jobStatus";
import { creatorTargetVisible } from "../autoedit/moduleVisibility";

export type CreatorNotice = {
  id: string; accountId: string; profileId?: string; weekStart?: string; kind: CreatorJobKind | "breakdown" | "metrics" | "weekly" | "enhancement"; status: "done" | "failed"; title: string;
  target: CreatorNoticeTarget; createdAt: string; readAt?: string;
};
/** History remains durable even when an outcome should not request attention. */
export function creatorNoticeRequestsAttention(notice: CreatorNotice): boolean {
  return creatorTargetVisible(notice.target) && notice.kind !== "edit" && !(notice.kind === "breakdown" && notice.status === "failed");
}
export function normalizeCreatorNotices(value: unknown): CreatorNotice[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is CreatorNotice => {
    if (!item || typeof item !== "object") return false;
    const x = item as CreatorNotice, t = x.target;
    const id = t?.kind === "work" ? t.projectId : t?.kind === "conversation" ? t.sessionId : t?.kind === "edit" ? t.jobId : t?.kind === "calendar" ? t.entryId : t?.kind === "automation" ? t.runId : t?.kind === "inspiration" ? t.inspirationId : t?.kind === "review" || t?.kind === "profile" ? t.profileId : null;
    return typeof x.id === "string" && x.id.length > 0 && x.id.length <= 1200
      && typeof x.accountId === "string" && x.accountId.length > 0 && x.accountId.length <= 200
      && ["presenter", "edit", "calendar", "automation", "breakdown", "metrics", "weekly", "enhancement"].includes(x.kind) && ["done", "failed"].includes(x.status)
      && (x.weekStart === undefined || typeof x.weekStart === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x.weekStart))
      && (x.profileId === undefined || typeof x.profileId === "string" && /^[a-zA-Z0-9_-]{1,200}$/.test(x.profileId))
      && typeof x.title === "string" && x.title.length <= 300 && typeof id === "string" && /^[a-zA-Z0-9_-]{1,200}$/.test(id)
      && typeof x.createdAt === "string" && Number.isFinite(Date.parse(x.createdAt))
      && (x.readAt === undefined || (typeof x.readAt === "string" && Number.isFinite(Date.parse(x.readAt))));
  }).slice(-512);
}
