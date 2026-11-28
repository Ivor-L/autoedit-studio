import type { CreatorNoticeTarget } from "@pi-desktop/shared";
import type { CreatorJobKind } from "./jobStatus";

export type CreatorNotice = {
  id: string; accountId: string; kind: CreatorJobKind; status: "done" | "failed"; title: string;
  target: CreatorNoticeTarget; createdAt: string; readAt?: string;
};
export function normalizeCreatorNotices(value: unknown): CreatorNotice[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is CreatorNotice => {
    if (!item || typeof item !== "object") return false;
    const x = item as CreatorNotice, t = x.target;
    const id = t?.kind === "work" ? t.projectId : t?.kind === "conversation" ? t.sessionId : t?.kind === "edit" ? t.jobId : t?.kind === "calendar" ? t.entryId : t?.kind === "automation" ? t.runId : null;
    return typeof x.id === "string" && x.id.length > 0 && x.id.length <= 1200
      && typeof x.accountId === "string" && x.accountId.length > 0 && x.accountId.length <= 200
      && ["presenter", "edit", "calendar", "automation"].includes(x.kind) && ["done", "failed"].includes(x.status)
      && typeof x.title === "string" && x.title.length <= 300 && typeof id === "string" && /^[a-zA-Z0-9_-]{1,200}$/.test(id)
      && typeof x.createdAt === "string" && Number.isFinite(Date.parse(x.createdAt))
      && (x.readAt === undefined || (typeof x.readAt === "string" && Number.isFinite(Date.parse(x.readAt))));
  }).slice(-512);
}
