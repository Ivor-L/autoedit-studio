import { api } from "../../lib/api";
import { engineFetch } from "../autoedit/engine-client";
import { cloudRequest } from "./cloud";
import { currentFactory, flushFactory, normalizeProjectReporting, patchProject, type ContentProject } from "./store";
import { assertProfileScope, belongsToProfile, profileScope, scopeIsCurrent } from "./profileScope";
import { jobState } from "./contentModel";
import { workProductionSeconds } from "./reviewActions";

const validAt = (at: unknown): at is string => typeof at === "string" && at.length <= 64 && Number.isFinite(Date.parse(at));
const latestAt = (values: unknown[]): string | undefined => values.filter(validAt).sort((a, b) => Date.parse(a) - Date.parse(b)).at(-1);

export function projectReportInput(project: ContentProject) {
  const edited = typeof project.editStatus === "string" && jobState(project.editStatus) === "done";
  const skipped = project.editSkipped && (project.recordedVideo || typeof project.presenterStatus === "string" && jobState(project.presenterStatus) === "done");
  const publishedAt = latestAt((project.publishRecords ?? []).map(record => record.publishedAt));
  const finished = project.manualStatus === "done" || edited || skipped || !!publishedAt;
  const steps = project.steps ?? [];
  const stageAt = (stages: string[]) => latestAt(steps.filter(step => step.status === "done" && stages.includes(step.stage)).map(step => validAt(step.completedAt) ? step.completedAt : step.at));
  // updatedAt is not a completion event: even a free reporting patch may change it.
  const completedAt = finished ? (validAt(project.completedAt) ? project.completedAt : undefined)
    ?? (edited ? stageAt(["edit"]) : skipped ? stageAt(["edit", "presenter"]) : undefined)
    ?? publishedAt ?? stageAt(["publish"]) : undefined;
  const tasks = steps.flatMap(step => validAt(step.startedAt) && validAt(step.completedAt) && Date.parse(step.completedAt) >= Date.parse(step.startedAt)
    ? [{ id: `${step.stage}:${step.outputRef ?? project.id}`, startedAt: step.startedAt, endedAt: step.completedAt }] : [])
    .sort((a, b) => a.id.localeCompare(b.id) || a.startedAt.localeCompare(b.startedAt) || a.endedAt.localeCompare(b.endedAt));
  const productionSeconds = workProductionSeconds(project);
  return { projectId: project.id, ...(completedAt ? { completedAt } : {}), ...(productionSeconds !== undefined ? { productionSeconds } : {}), tasks };
}
const pending = new Map<string, Promise<void>>();
/** Free summary sync; persist identity before HTTP so restart/retry replays the same revision. */
export async function syncProjectReport(projectId: string, current: () => boolean, signal?: AbortSignal): Promise<void> {
  const scope = profileScope(), key = JSON.stringify([scope.accountId, scope.profileId, scope.epoch, projectId]);
  const isCurrent = () => current() && !signal?.aborted && scopeIsCurrent(scope);
  if (!isCurrent()) return;
  const existing = pending.get(key); if (existing) return existing;
  const task = (async () => {
    const project = currentFactory().projects.find(item => item.id === projectId);
    if (!project || !belongsToProfile(project, scope)) return;
    const input = projectReportInput(project), signature = JSON.stringify(input), prior = normalizeProjectReporting(project.reporting);
    if (prior?.signature === signature && prior.synced) return;
    const revision = prior?.signature === signature ? prior.revision : (prior?.revision ?? 0) + 1;
    if (!Number.isSafeInteger(revision)) throw new Error("Project report revision exhausted");
    const matches = () => {
      const latest = currentFactory().projects.find(item => item.id === projectId);
      return isCurrent() && latest && belongsToProfile(latest, scope) && latest.reporting?.signature === signature
        && latest.reporting.revision === revision && JSON.stringify(projectReportInput(latest)) === signature;
    };
    patchProject(projectId, { reporting: { signature, revision, synced: false } });
    await flushFactory(); assertProfileScope(scope);
    if (!matches()) return;
    // Recheck at the actual HTTP edge, after cloudRequest's asynchronous account check.
    await cloudRequest("/projects/summary", { method: "PUT", body: { ...input, revision }, signal }, async (url, init) => {
      assertProfileScope(scope);
      if (!matches()) throw new DOMException("Report context changed", "AbortError");
      return engineFetch(String(url), init);
    });
    assertProfileScope(scope);
    if (!matches()) return;
    const owner = await api.nexcutAccountStatus(); assertProfileScope(scope);
    if (!owner.loggedIn || owner.user?.id !== scope.accountId) throw new DOMException("Account changed", "AbortError");
    if (matches()) patchProject(projectId, { reporting: { signature, revision, synced: true } });
  })();
  pending.set(key, task); try { await task; } finally { if (pending.get(key) === task) pending.delete(key); }
}
