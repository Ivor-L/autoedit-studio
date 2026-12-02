import type { CreatorNotice } from "../creator/jobNotices";
import { persistCreatorNotice } from "../creator/jobNotices";
import { creatorNoticeRequestsAttention } from "../creator/jobNoticeModel";
import { currentFactory } from "./store";
import { cloudRead } from "./cloud";
import { belongsToProfile, profileScope, scopeIsCurrent } from "./profileScope";
import { api } from "../../lib/api";
import { syncProjectReport } from "./projectReporting";

const safe = (value: unknown): value is string => typeof value === "string" && /^[a-zA-Z0-9_-]{1,200}$/.test(value);
export function iterationWeekStart(now = new Date()): string {
  const day = new Date(now); day.setDate(day.getDate() - (day.getDay() + 6) % 7);
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
}
export type IterationNoticeDependencies = {
  read: (path: string, signal: AbortSignal) => Promise<unknown>;
  save: (notice: CreatorNotice, current: () => boolean) => Promise<boolean>;
  notify: (notice: CreatorNotice) => Promise<void>;
  now: () => Date;
};
export const iterationNoticeDependencies = { read: (path: string, signal: AbortSignal) => cloudRead(path, { signal }), save: persistCreatorNotice, now: () => new Date() };
/** GET-only poll. Durable IDs dedupe restart; no automatic paid fetch or review. */
export async function pollIterationNotices(accountId: string, deps: IterationNoticeDependencies, signal: AbortSignal): Promise<void> {
  const scope = profileScope(), current = () => !signal.aborted && scopeIsCurrent(scope) && scope.accountId === accountId;
  if (!current() || !scope.profileId) return;
  const owner = await api.nexcutAccountStatus(); if (!current() || !owner.loggedIn || owner.user?.id !== accountId) return;
  const [terminal, metrics, weekly] = await Promise.all([deps.read("/notices?limit=30", signal), deps.read("/metrics/reminders", signal), deps.read("/reviews/weekly/reminders", signal)]);
  if (!current()) return;
  const rows = (value: unknown) => value && typeof value === "object" && Array.isArray((value as { items?: unknown }).items) ? (value as { items: unknown[] }).items : [];
  const notices: CreatorNotice[] = [];
  for (const raw of rows(terminal)) {
    if (!raw || typeof raw !== "object") continue;
    const row = raw as Record<string, unknown>;
    if (row.kind === "profile_enhancement" && safe(row.id) && row.profileId === scope.profileId && ["completed", "failed", "cancelled"].includes(String(row.status))) {
      notices.push({ id: `enhancement:${accountId}:${scope.profileId}:${row.id}:${row.status}`, accountId, profileId: scope.profileId,
        kind: "enhancement", status: row.status === "completed" ? "done" : "failed", title: String(row.title ?? scope.profileId).slice(0, 300),
        createdAt: typeof row.createdAt === "string" && Number.isFinite(Date.parse(row.createdAt)) ? row.createdAt : deps.now().toISOString(), target: { kind: "profile", profileId: scope.profileId } });
      continue;
    }
    if (!safe(row.id) || !safe(row.sourceId) || row.profileId !== scope.profileId || !["completed", "failed"].includes(String(row.status))) continue;
    notices.push({ id: `iteration:${accountId}:${scope.profileId}:${row.id}:${row.status}`, accountId, profileId: scope.profileId,
      kind: "breakdown", status: row.status === "completed" ? "done" : "failed", title: String(row.title ?? row.sourceId).slice(0, 300),
      createdAt: typeof row.createdAt === "string" && Number.isFinite(Date.parse(row.createdAt)) ? row.createdAt : deps.now().toISOString(), target: { kind: "inspiration", inspirationId: row.sourceId } });
  }
  for (const raw of rows(metrics)) {
    if (!raw || typeof raw !== "object") continue;
    const row = raw as Record<string, unknown>;
    if (!safe(row.recordId) || !safe(row.projectId) || !["24h", "72h", "7d"].includes(String(row.window)) || row.profileId !== scope.profileId) continue;
    if (!currentFactory().projects.some(item => item.id === row.projectId && item.profileId === scope.profileId && (!item.accountId || item.accountId === accountId))) continue;
    notices.push({ id: `metrics:${accountId}:${scope.profileId}:${row.recordId}:${row.window}`, accountId, profileId: scope.profileId,
      kind: "metrics", status: "done", title: `${row.platform} · ${row.window}`, createdAt: deps.now().toISOString(), target: { kind: "work", projectId: row.projectId } });
  }
  for (const raw of rows(weekly)) {
    if (!raw || typeof raw !== "object") continue;
    const row = raw as Record<string, unknown>;
    if (!safe(row.id) || row.profileId !== scope.profileId || typeof row.weekStart !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(row.weekStart)) continue;
    notices.push({ id: `weekly:${accountId}:${scope.profileId}:${row.id}`, accountId, profileId: scope.profileId, kind: "weekly", status: "done", title: row.weekStart, weekStart: row.weekStart,
      createdAt: deps.now().toISOString(), target: { kind: "review", profileId: scope.profileId } });
  }
  for (const notice of notices) {
    if (!current()) return;
    if (await deps.save(notice, current) && current() && creatorNoticeRequestsAttention(notice)) await deps.notify(notice);
  }
}

export async function syncIterationProjectReports(accountId: string, signal: AbortSignal): Promise<void> {
  const scope = profileScope(), current = () => !signal.aborted && scopeIsCurrent(scope) && scope.accountId === accountId;
  const errors: unknown[] = [];
  for (const project of currentFactory().projects.filter(item => belongsToProfile(item, scope))) {
    if (!current()) break;
    try { await syncProjectReport(project.id, current, signal); }
    catch (error) { errors.push(error); }
  }
  if (errors.length) throw new AggregateError(errors, "Project summary sync failed");
}

/** Summary mutations and GET notices are independent; neither failure hides the other. */
export async function observeIteration(accountId: string, deps: IterationNoticeDependencies, signal: AbortSignal): Promise<void> {
  const results = await Promise.allSettled([syncIterationProjectReports(accountId, signal), pollIterationNotices(accountId, deps, signal)]);
  const errors = results.flatMap(result => result.status === "rejected"
    ? result.reason instanceof AggregateError ? result.reason.errors : [result.reason] : []);
  if (errors.length) throw new AggregateError(errors, "Iteration observation failed");
}
