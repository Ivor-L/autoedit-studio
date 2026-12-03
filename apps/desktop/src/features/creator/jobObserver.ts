import type { CreatorNoticeTarget } from "@pi-desktop/shared";
import { ENGINE } from "../autoedit/engine";
import { engineFetch } from "../autoedit/engine-client";
import { cloudRead } from "../content-factory/cloud";
import { currentFactory } from "../content-factory/store";
import { creatorNoticeId, creatorNotices, persistCreatorNotice, type CreatorNotice } from "./jobNotices";
import { knownCreatorJobs, publishCreatorJob, type CreatorJobData, type CreatorJobKind, type KnownCreatorJob } from "./jobStatus";

export const CREATOR_OBSERVER_LIMITS = { concurrency: 2, jobs: 48, fastMs: 5000, slowMs: 20000, timeoutMs: 12000 } as const;
export function creatorOutcome(kind: CreatorJobKind, status: string): CreatorNotice["status"] | null {
  if ((kind === "calendar" && status === "ready") || ["done", "completed", "succeeded", "success", "finished"].includes(status)) return "done";
  if (["failed", "cancelled", "canceled", "blocked", "uncertain", "partial"].includes(status)) return "failed";
  return null;
}
export type CreatorObserverDependencies = {
  read: (kind: CreatorJobKind | "calendarList" | "runs" | "notices", id: string, signal: AbortSignal) => Promise<unknown>;
  now: () => number;
  notify: (notice: CreatorNotice) => Promise<void>;
  onError: (kind: string, error: unknown) => void;
  discoverFactory?: boolean;
};
/** Exact GETs only. Never calls Agent, production, retry, consent or mutation endpoints. */
export const readCreatorStatus: CreatorObserverDependencies["read"] = async (kind, id, signal) => {
  if (kind === "edit") {
    const response = await engineFetch(`${ENGINE}/api/jobs/${encodeURIComponent(id)}`, { signal });
    if (!response.ok) throw new Error(`Creator editing status HTTP ${response.status}`);
    return response.json();
  }
  const paths = {
    presenter: `/presenter/jobs/${encodeURIComponent(id)}`,
    calendar: `/calendar/${encodeURIComponent(id)}`,
    automation: `/automation/runs/${encodeURIComponent(id)}`,
    calendarList: `/calendar?${id}`,
    runs: "/automation/runs?limit=20",
    notices: "/automation/notices?limit=20",
  };
  return cloudRead(paths[kind], { signal });
};
type Entry = { job: KnownCreatorJob; due: number; observed: boolean; terminal: boolean };
type Task = { key: string; due: number; run: (signal: AbortSignal, current: () => boolean) => Promise<void> };
const safeId = (id: unknown): id is string => typeof id === "string" && /^[a-zA-Z0-9_-]{1,200}$/.test(id);
const record = (value: unknown): Record<string, unknown> | null => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
const page = (value: unknown): unknown[] => Array.isArray(value) ? value : Array.isArray(record(value)?.items) ? (record(value)?.items as unknown[]) : [];

/** Single owner; max two in-flight reads, no overlapping key, fixed cadence after settlement. */
export function createCreatorJobObserver(accountId: string, deps: CreatorObserverDependencies) {
  const entries = new Map<string, Entry>();
  const snapshots = new Map<string, Parameters<typeof publishCreatorJob>[0]>();
  const inFlight = new Map<string, AbortController>();
  const discoveryDue = new Map<string, number>();
  const baseline = new Set<string>();
  const delivered = new Set<string>();
  const startedAt = deps.now();
  let stopped = false, paused = false, version = 0;
  const interval = (kind: CreatorJobKind) => kind === "presenter" || kind === "edit" ? CREATOR_OBSERVER_LIMITS.fastMs : CREATOR_OBSERVER_LIMITS.slowMs;
  const add = (job: KnownCreatorJob) => {
    if (!safeId(job.id) || deps.discoverFactory === false && (job.kind === "calendar" || job.kind === "automation")) return;
    const key = `${job.kind}:${job.id}`;
    const existing = entries.get(key);
    if (existing) {
      const changed = existing.job.initialStatus !== job.initialStatus;
      existing.job = existing.job.target.kind === "work" && job.target.kind === "edit" ? { ...job, target: existing.job.target } : job;
      if (changed && job.initialStatus && ["queued", "running", "processing", "generating", "collecting", "recommending", "review"].includes(job.initialStatus)) {
        if (existing.terminal) existing.due = 0;
        existing.observed = true; existing.terminal = false;
      }
      return;
    }
    if (entries.size >= CREATOR_OBSERVER_LIMITS.jobs) {
      const removable = [...entries].find(([key, entry]) => entry.terminal && !inFlight.has(key));
      if (!removable) return; entries.delete(removable[0]);
    }
    const active = job.initialStatus && (job.kind === "calendar" ? job.initialStatus === "generating"
      : ["queued", "running", "processing", "collecting", "recommending", "review"].includes(job.initialStatus));
    entries.set(key, { job, due: 0, observed: Boolean(active), terminal: false });
  };
  const announce = async (job: KnownCreatorJob, status: CreatorNotice["status"], current: () => boolean) => {
    // Editing results stay in their task cards. Keep status observation, but no
    // persisted unread attention, sidebar result dialog or native notification.
    if (job.kind === "edit") return;
    const id = creatorNoticeId(accountId, job.kind, job.id, status);
    if (!current() || delivered.has(id) || creatorNotices(accountId).some(item => item.id === id)) return;
    const notice: CreatorNotice = { id, accountId, kind: job.kind, status, title: job.title.slice(0, 300), target: job.target, createdAt: new Date(deps.now()).toISOString() };
    if (await persistCreatorNotice(notice, current)) {
      delivered.add(id);
      while (delivered.size > 512) { const oldest = delivered.values().next().value; if (oldest) delivered.delete(oldest); }
      if (current()) await deps.notify(notice);
    }
  };
  const accept = async (entry: Entry, raw: unknown, current: () => boolean, fromDiscovery = false) => {
    const value = record(raw);
    if (!current() || !value || typeof value.status !== "string") return;
    const { job } = entry;
    // Exact identity prevents a malformed/misrouted response from touching another card.
    const responseId = job.kind === "presenter" ? value.jobId : value.id;
    if (responseId !== job.id) return;
    const snapshot = { accountId, kind: job.kind, id: job.id, status: value.status,
      data: value as unknown as CreatorJobData[CreatorJobKind], observedAt: deps.now() };
    snapshots.delete(`${job.kind}:${job.id}`); snapshots.set(`${job.kind}:${job.id}`, snapshot);
    while (snapshots.size > 128) { const oldest = snapshots.keys().next().value; if (oldest) snapshots.delete(oldest); }
    publishCreatorJob(snapshot);
    const outcome = creatorOutcome(job.kind, value.status);
    const createdAt = Date.parse(String(value.createdAt ?? value.scheduledAt ?? ""));
    const isNew = fromDiscovery && baseline.has(job.kind) && createdAt > startedAt;
    if (outcome && (entry.observed || isNew)) await announce(job, outcome, current);
    entry.observed = !outcome && (job.kind === "calendar" ? ["planned", "generating"].includes(value.status)
      : ["queued", "running", "processing", "collecting", "recommending", "review"].includes(value.status));
    entry.terminal = Boolean(outcome) || ["skipped", "paused", "draft", "planned"].includes(value.status) && job.kind !== "calendar";
  };
  const discover = async (kind: CreatorJobKind, raw: unknown, current: () => boolean) => {
    if (!current()) return;
    for (const candidate of page(raw).slice(0, 24)) {
      const item = record(candidate); if (!item || !safeId(item.id)) continue;
      const id = item.id;
      const target: CreatorNoticeTarget = kind === "calendar" ? { kind: "calendar", entryId: id }
        : kind === "automation" ? { kind: "automation", runId: id } : { kind: "edit", jobId: id };
      const existing = entries.get(`${kind}:${id}`);
      add({ kind, id, title: existing?.job.title || (typeof item.title === "string" ? item.title : ""), target: existing?.job.target ?? target });
      const entry = entries.get(`${kind}:${id}`);
      if (entry && !inFlight.has(`${kind}:${id}`)) { await accept(entry, item, current, true); entry.due = deps.now() + interval(kind); }
    }
    baseline.add(kind);
  };
  const syncKnown = () => {
    for (const project of currentFactory().projects.slice(0, 96)) {
      // Calendar/media imported under another account must not be observed under this one.
      if ((project.calendarAccountId && project.calendarAccountId !== accountId) || (project.artifactAccountId && project.artifactAccountId !== accountId)) continue;
      if (project.presenterJobId) add({ kind: "presenter", id: project.presenterJobId, title: project.title, target: { kind: "work", projectId: project.id }, initialStatus: project.presenterStatus });
      const owned = project.calendarAccountId === accountId || project.artifactAccountId === accountId
        || project.agentSessions?.some(binding => binding.accountId === accountId);
      if (project.editJobId && owned) add({ kind: "edit", id: project.editJobId, title: project.title, target: { kind: "work", projectId: project.id }, initialStatus: project.editStatus });
      if (project.calendarEntryId && project.calendarAccountId === accountId) add({ kind: "calendar", id: project.calendarEntryId, title: project.title, target: { kind: "calendar", entryId: project.calendarEntryId } });
    }
    for (const job of knownCreatorJobs(accountId)) add(job);
  };
  const dateRange = () => {
    const start = new Date(deps.now()), end = new Date(deps.now()); start.setUTCDate(start.getUTCDate() - 7); end.setUTCDate(end.getUTCDate() + 35);
    return `from=${start.toISOString().slice(0, 10)}&to=${end.toISOString().slice(0, 10)}`;
  };
  const tasks = (): Task[] => [
    ...(deps.discoverFactory === false ? [] : [ ["calendarList", "calendar"], ["runs", "automation"] ] as const).map(([key, kind]) => ({ key, due: discoveryDue.get(key) ?? 0,
      run: async (signal: AbortSignal, current: () => boolean) => { await discover(kind, await deps.read(key, key === "calendarList" ? dateRange() : "", signal), current); } })),
    ...deps.discoverFactory === false ? [] : [{ key: "notices", due: discoveryDue.get("notices") ?? 0, run: async (signal: AbortSignal, current: () => boolean) => {
      const raw = await deps.read("notices", "", signal);
      if (!current()) return;
      // Server read state only suppresses notices; it never acknowledges anything automatically.
      for (const candidate of page(raw).slice(0, 20)) {
        const item = record(candidate); if (!item || !safeId(item.runId)) continue;
        if (item.readAt) {
          for (const status of ["done", "failed"] as const) delivered.add(creatorNoticeId(accountId, "automation", item.runId, status));
          while (delivered.size > 512) { const oldest = delivered.values().next().value; if (oldest) delivered.delete(oldest); }
          continue;
        }
        // Runs are authoritative for success/failure; notices alone never invent a terminal state.
        add({ kind: "automation", id: item.runId, title: "", target: { kind: "automation", runId: item.runId } });
      }
    } }],
    ...[...entries].filter(([, entry]) => !entry.terminal).map(([key, entry]) => ({ key, due: entry.due, run: async (signal: AbortSignal, current: () => boolean) => {
      const value = await deps.read(entry.job.kind, entry.job.id, signal);
      if (!current() || signal.aborted) return;
      await accept(entry, entry.job.kind === "calendar" ? record(value)?.item : value, current);
    } })),
  ];
  const tick = () => {
    if (stopped || paused) return;
    syncKnown();
    const now = deps.now();
    for (const task of tasks().filter(task => task.due <= now && !inFlight.has(task.key)).sort((a, b) => a.due - b.due)) {
      if (inFlight.size >= CREATOR_OBSERVER_LIMITS.concurrency) break;
      // A list and an exact-ID GET for its rows cannot race to overwrite the registry.
      const related = (key: string) => key === "calendarList" || key.startsWith("calendar:") ? "calendar"
        : key === "runs" || key.startsWith("automation:") ? "automation" : key;
      if ([...inFlight.keys()].some(key => related(key) === related(task.key))) continue;
      const controller = new AbortController(); inFlight.set(task.key, controller);
      // Keep the slot until the read settles, even if an external transport ignores abort.
      const timeout = setTimeout(() => controller.abort(), CREATOR_OBSERVER_LIMITS.timeoutMs);
      const at = version;
      const current = () => !stopped && !paused && at === version && !controller.signal.aborted;
      void task.run(controller.signal, current).catch(error => { if (current()) deps.onError(task.key, error); }).finally(() => {
        clearTimeout(timeout); inFlight.delete(task.key);
        const entry = entries.get(task.key);
        if (entry) entry.due = deps.now() + interval(entry.job.kind);
        else discoveryDue.set(task.key, deps.now() + CREATOR_OBSERVER_LIMITS.slowMs);
      });
    }
  };
  const pause = () => { paused = true; version += 1; for (const controller of inFlight.values()) controller.abort(); };
  return { tick, pause, resume: () => { if (!stopped) { paused = false; for (const snapshot of snapshots.values()) publishCreatorJob(snapshot); } }, stop: () => { stopped = true; pause(); },
    pending: () => inFlight.size, size: () => entries.size };
}
