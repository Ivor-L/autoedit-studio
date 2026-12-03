import { useEffect, useSyncExternalStore } from "react";
import type { CreatorNoticeTarget } from "@pi-desktop/shared";
import type { JobSummary } from "../autoedit/engine";
import type { PresenterJob } from "../content-factory/cloud";
import type { CalendarItem } from "../content-factory/calendar";
import type { AutomationRun } from "../content-factory/automation";

export type CreatorJobData = { presenter: PresenterJob; edit: JobSummary; calendar: CalendarItem; automation: AutomationRun };
export type CreatorJobKind = keyof CreatorJobData;
export type KnownCreatorJob = {
  kind: CreatorJobKind; id: string; title: string; target: CreatorNoticeTarget;
  /** Supply only a real observed/submitted nonterminal status, never a fabricated running state. */
  initialStatus?: string;
};
export type CreatorJobSnapshot<K extends CreatorJobKind = CreatorJobKind> = {
  accountId: string; kind: K; id: string; status: string; data: CreatorJobData[K]; observedAt: number;
};
const listeners = new Set<() => void>();
const known = new Map<string, KnownCreatorJob>();
const results = new Map<string, CreatorJobSnapshot>();
let activeAccount: string | null = null;
const key = (kind: CreatorJobKind, id: string) => `${kind}:${id}`;
const emit = () => { for (const listener of listeners) listener(); };
export const subscribeCreatorJobs = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const creatorObservationAccount = () => activeAccount;
export function scopeCreatorJobs(accountId: string | null) {
  activeAccount = accountId; known.clear(); results.clear(); emit();
}
/** Register an already-known job; never submits, discovers all jobs or grants production consent. */
export function rememberCreatorJob(accountId: string, job: KnownCreatorJob): void {
  if (accountId !== activeAccount || !/^[a-zA-Z0-9_-]{1,200}$/.test(job.id)) return;
  known.delete(key(job.kind, job.id)); known.set(key(job.kind, job.id), job);
  while (known.size > 64) { const oldest = known.keys().next().value; if (oldest) known.delete(oldest); }
}
export const knownCreatorJobs = (accountId: string) => accountId === activeAccount ? [...known.values()] : [];
/** Observer-owned authoritative GET snapshots, partitioned by real authenticated account. */
export function publishCreatorJob(value: CreatorJobSnapshot): void {
  if (value.accountId !== activeAccount) return;
  results.delete(key(value.kind, value.id)); results.set(key(value.kind, value.id), value);
  while (results.size > 128) { const oldest = results.keys().next().value; if (oldest) results.delete(oldest); }
  emit();
}
export function getCreatorJobStatus<K extends CreatorJobKind>(accountId: string | null, kind: K, id?: string | null): CreatorJobSnapshot<K> | null {
  return accountId && accountId === activeAccount && id ? (results.get(key(kind, id)) as CreatorJobSnapshot<K> | undefined) ?? null : null;
}
export function useCreatorObservationAccount() {
  return useSyncExternalStore(subscribeCreatorJobs, creatorObservationAccount, creatorObservationAccount);
}
/** Cards/pages consume this hook instead of asking the Agent to poll. No side effects or mutation. */
export function useCreatorJobStatus<K extends CreatorJobKind>(accountId: string | null, kind: K, id?: string | null) {
  return useSyncExternalStore(subscribeCreatorJobs, () => getCreatorJobStatus(accountId, kind, id), () => getCreatorJobStatus(accountId, kind, id));
}

/** Page/card entry point: pin a real known job, then keep observing after that page unmounts. */
export function useObserveCreatorJob(accountId: string | null, job: KnownCreatorJob | null): void {
  const observing = useSyncExternalStore(subscribeCreatorJobs, creatorObservationAccount, creatorObservationAccount);
  useEffect(() => {
    if (accountId && job && observing === accountId) rememberCreatorJob(accountId, job);
  }, [accountId, job, observing]);
}
