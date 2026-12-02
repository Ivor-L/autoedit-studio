import type { StyleFinalInput } from "@pi-desktop/shared";
import { api } from "../../lib/api";
import { currentFactory, flushFactory, patchProject, type ContentProject, type ScriptDraft } from "./store";
import { startStyleEditAnalysis } from "./styleEditAnalysis";

import type { StyleFinalReceipt } from "./styleFinalModel";
export type { StyleFinalReceipt } from "./styleFinalModel";
const listeners = new Set<() => void>();
export function subscribeStyleFinals(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
function changed() { for (const listener of listeners) listener(); }
/** Provenance is frozen at explicit final confirmation, never inferred from future editor state. */
export function createStyleFinalInput(project: ContentProject, script: ScriptDraft): StyleFinalInput | null {
  if (!script.styleName || !script.body.trim()) return null;
  const recording = script.recordingProvenance?.kind === "asr" && script.recordingProvenance.upload === project.recordedVideo?.upload
    && script.recordingProvenance.jobId === project.recordedVideo?.transcriptJobId;
  const generated = (script.versions ?? []).filter(version => !version.provenance);
  const aiDraft = recording ? undefined : script.adoptedAiDraft ?? generated.find(version => version.script === script.body)?.script
    ?? generated.slice().reverse().find(version => version.title === script.title)?.script ?? generated.at(-1)?.script;
  if (script.mode !== "own" && !aiDraft) return null;
  return { projectId: project.id, platform: project.publishRecords?.[0]?.platform ?? "", title: project.title.slice(0, 200), text: script.body,
    source: aiDraft ? "ai" : recording ? "own-recording" : "own-script", ...(aiDraft ? { aiDraft } : {}),
    ...(project.publishRecords?.find(record => record.url)?.url ? { publishedUrl: project.publishRecords.find(record => record.url)!.url } : {}) };
}
export function styleFinalInput(project: ContentProject, _script: ScriptDraft): StyleFinalInput | null {
  return project.styleFinals?.at(-1)?.input ?? null;
}
export function confirmStyleFinal(projectId: string, reason: StyleFinalReceipt["reason"], operation: string, accountId: string): boolean {
  const project = currentFactory().projects.find(item => item.id === projectId), script = currentFactory().scripts.find(item => item.id === project?.scriptId);
  if (!project || !script || !accountId || (project.accountId || project.artifactAccountId || project.calendarAccountId) && (project.accountId || project.artifactAccountId || project.calendarAccountId) !== accountId) return false;
  const id = JSON.stringify([reason, operation]);
  if (project.styleFinals?.some(item => item.id === id)) return false;
  const input = createStyleFinalInput(project, script); if (!input || !script.styleName) return false;
  const receipt: StyleFinalReceipt = { id, reason, accountId, styleName: script.styleName, input: structuredClone(input), status: "pending", at: new Date().toISOString() };
  patchProject(projectId, { styleFinals: [...(project.styleFinals ?? []), receipt].slice(-8) }); changed(); return true;
}
const pending = new Map<string, { task: Promise<void>; current: () => boolean }>();
/** Admission is persisted before IPC; an unknown acknowledgement is never replayed on state churn. */
export function collectStyleFinals(accountId: string, current: () => boolean): Promise<void> {
  const known = pending.get(accountId);
  if (known) return known.task.then(() => {
    if (!known.current() && current() && currentFactory().projects.some(project => project.styleFinals?.some(item => item.accountId === accountId && item.status === "pending"))) return collectStyleFinals(accountId, current);
  });
  const task = (async () => {
    while (current()) {
      const project = currentFactory().projects.find(item => item.styleFinals?.some(event => event.accountId === accountId && event.status === "pending"));
      const event = project?.styleFinals?.find(item => item.accountId === accountId && item.status === "pending");
      if (!project || !event) return;
      const account = await api.nexcutAccountStatus(); if (!current() || !account.loggedIn || account.user?.id !== accountId) return;
      const update = (status: StyleFinalReceipt["status"]) => {
        const latest = currentFactory().projects.find(item => item.id === project.id);
        if (latest) patchProject(project.id, { styleFinals: latest.styleFinals?.map(item => item.id === event.id ? { ...item, status } : item) });
      };
      update("submitted");
      try { await flushFactory(); } catch { update("pending"); return; }
      if (!current()) { update("pending"); return; }
      try {
        const learning = await api.nexcutStyleLearning(event.styleName, { action: "record-final", input: event.input });
        update("recorded");
        if (current()) {
          try { await startStyleEditAnalysis(event.styleName, learning, event.input, accountId, current); }
          catch (error) { console.warn("[nexcut] final edit analysis paused", error instanceof Error ? error.name : "Error"); }
        }
      } catch (error) {
        update("uncertain"); console.warn("[nexcut] final learning acknowledgement unavailable", error instanceof Error ? error.name : "Error");
      }
    }
  })();
  const owned = { task, current };
  pending.set(accountId, owned); void task.finally(() => { if (pending.get(accountId) === owned) pending.delete(accountId); }).catch(() => {});
  return task;
}
