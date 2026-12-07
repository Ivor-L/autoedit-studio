import type { UiMessage } from "@pi-desktop/shared";
import { cloud } from "../content-factory/cloud";
import { jobState } from "../content-factory/contentModel";
import { currentFactory, ensureFactoryLoaded, flushFactory, patchProject } from "../content-factory/store";
import { sendProjectToEdit } from "../content-factory/flows";
import type { EditChoices } from "../autoedit/EditOptions";
import { saveWorkArtifact, type ArtifactScope } from "./workArtifacts";

export type EditProposal = { presenterJobId: string; title: string; durationSeconds: number; sourceMessageId: string };
export function parseEditProposal(message: UiMessage): EditProposal | null {
  if (message.role !== "assistant" || message.status !== "complete" || message.error || message.isError || message.parentToolCallId || message.outputTruncated || message.content.length > 12000) return null;
  const blocks = [...message.content.matchAll(/^```nexcut-edit\r?\n([\s\S]*?)\r?\n```[ \t]*$/gm)];
  if (blocks.length !== 1) return null;
  try {
    const item: unknown = JSON.parse(blocks[0][1]);
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const data = item as Record<string, unknown>;
    if (Object.keys(data).some(key => !["presenterJobId", "title", "durationSeconds"].includes(key))
      || typeof data.presenterJobId !== "string" || !/^[A-Za-z0-9_-]{1,200}$/.test(data.presenterJobId)
      || typeof data.title !== "string" || !data.title.trim() || data.title.length > 300
      || typeof data.durationSeconds !== "number" || !Number.isFinite(data.durationSeconds) || data.durationSeconds <= 0 || data.durationSeconds > 86400) return null;
    return { presenterJobId: data.presenterJobId, title: data.title.trim(), durationSeconds: data.durationSeconds, sourceMessageId: message.id };
  } catch { return null; }
}

export const editProposalKey = (scope: ArtifactScope, proposal: EditProposal) => JSON.stringify([scope.accountId, scope.sessionId, proposal.sourceMessageId]);
export const hasEditProposal = (project: { editProposalKey?: string; editProposalKeys?: string[] }, key: string) => project.editProposalKey === key || project.editProposalKeys?.includes(key) === true;
const pending = new Map<string, Promise<string>>();
/** Explicit confirmation only. Persist one admission before the potentially paid request. */
export function submitChatEdit(scope: ArtifactScope, proposal: EditProposal, choices: EditChoices, current: () => boolean): Promise<string> {
  const key = editProposalKey(scope, proposal), existing = pending.get(key);
  if (existing) return existing;
  const run = (async () => {
    if (!current() || !choices.preset || scope.source) throw new Error("Editing confirmation expired");
    await ensureFactoryLoaded();
    const admitted = () => currentFactory().projects.find(project => hasEditProposal(project, key));
    const previous = admitted(); if (previous) return previous.id;
    const job = await cloud.presenterJob(proposal.presenterJobId);
    if (!current() || job.jobId !== proposal.presenterJobId || jobState(job.status) !== "done" || !job.videoUrl) throw new Error("The presenter is not ready. Editing was not submitted.");
    const id = await saveWorkArtifact(scope, { kind: "presenter", title: proposal.title, jobId: proposal.presenterJobId, sourceMessageId: proposal.sourceMessageId, index: 0 }, current);
    if (!current()) throw new Error("Editing confirmation expired");
    const saved = admitted(); if (saved) return saved.id;
    const project = currentFactory().projects.find(item => item.id === id);
    if (!project) throw new Error("Work was removed");
    const admissions = [...new Set([...(project.editProposalKeys ?? []), ...(project.editProposalKey ? [project.editProposalKey] : []), key])];
    if (admissions.length > 512) throw new Error("This Work has reached its confirmation history limit");
    patchProject(id, { editProposalKey: key, editProposalKeys: admissions }); await flushFactory();
    if (!current()) throw new Error("Editing confirmation expired");
    await sendProjectToEdit(id, job.videoUrl, proposal.title, choices, current);
    await flushFactory(); return id;
  })();
  pending.set(key, run);
  void run.finally(() => { if (pending.get(key) === run) pending.delete(key); }).catch(() => {});
  return run;
}
