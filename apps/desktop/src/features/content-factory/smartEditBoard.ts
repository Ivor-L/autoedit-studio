import type { JobStatus } from "../autoedit/engine";
import type { ContentProject } from "./store";
import type { ProfileScope } from "./profileScope";

export interface SmartEditBoardCard {
  key: string; jobId: string; accountId: string; profileId: string; title: string;
  status: JobStatus; column: "doing" | "done";
}
export interface SmartEditBoardOptions { filter: "all" | "avatar" | "edit"; search: string; archived: boolean }
const safeId = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(value);
const statuses = new Set<JobStatus>(["queued", "running", "review", "planned", "draft", "failed", "done"]);
/** Read-only projection. Unknown ownership never inherits the active account.
 * Untagged independent edits (old AND new) belong only to the default profile.
 * All local project links win, including archived/other-profile project links.
 */
export function buildSmartEditBoard(jobs: unknown, projects: ContentProject[], scope: ProfileScope, options: SmartEditBoardOptions): SmartEditBoardCard[] {
  if (!scope.accountId || !scope.profileId || options.archived || options.filter === "avatar" || !Array.isArray(jobs)) return [];
  const linked = new Set(projects.map(project => project.editJobId).filter(Boolean));
  const seen = new Set<string>(), search = options.search.trim().toLowerCase();
  const cards: SmartEditBoardCard[] = [];
  for (const value of jobs.slice(0, 500)) {
    if (!value || typeof value !== "object") continue;
    const job = value as Record<string, unknown>;
    if (!safeId(job.id) || job.accountId !== scope.accountId || linked.has(job.id) || seen.has(job.id)) continue;
    if (job.profileId !== undefined && (!safeId(job.profileId) || job.profileId !== scope.profileId)) continue;
    if (job.profileId === undefined && scope.profileId !== scope.defaultProfileId) continue;
    if (typeof job.status !== "string" || !statuses.has(job.status as JobStatus)) continue;
    const title = typeof job.title === "string" ? job.title.slice(0, 500) : "";
    if (search && !title.toLowerCase().includes(search)) continue;
    seen.add(job.id);
    cards.push({ key: `smart-edit-board:${scope.accountId}:${scope.profileId}:${job.id}`, jobId: job.id,
      accountId: scope.accountId, profileId: scope.profileId, title, status: job.status as JobStatus,
      column: job.status === "done" ? "done" : "doing" });
  }
  return cards;
}
