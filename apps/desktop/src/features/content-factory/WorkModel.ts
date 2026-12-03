import { currentFactory, patchProject, type ContentProject, type ScriptDraft, type WorkStage, type WorkStep, type WorkStepStatus, type WorkTopicBrief } from "./store";

/** Visible workflow only; persisted cover/publication evidence remains backward compatible. */
export const VISIBLE_WORK_STAGES = ["topic", "script", "presenter", "edit"] as const satisfies readonly WorkStage[];
export const visibleWorkStage = (stage: WorkStage): WorkStage => stage === "cover" || stage === "publish" ? "edit" : stage;

/** Legacy works get an editable topic without treating another video's title as ours. */
export function workTopic(project: ContentProject): WorkTopicBrief {
  if (project.topicBrief) return project.topicBrief;
  return { version: 1, recommendationId: project.recommendationId ?? "", batchId: "", directionId: "", directionRevision: 0,
    title: project.topic?.trim() || (project.inspirationId ? "" : project.title), angle: "", audience: "", goal: "", platform: "", format: "", reason: "",
    outline: [], missingEvidence: [], sources: [], createdAt: project.createdAt,
    origin: { kind: project.calendarEntryId ? "calendar" : "idea", id: project.calendarEntryId ?? project.id } };
}

export function updateWorkTopic(projectId: string, patch: Partial<WorkTopicBrief>, editBaseline?: WorkTopicBrief): void {
  const project = currentFactory().projects.find(item => item.id === projectId);
  if (!project) return;
  const previous = workTopic(project), next = { ...previous, ...patch };
  if (JSON.stringify(previous) === JSON.stringify(next)) return;
  const snapshot = editBaseline ?? previous, history = project.topicHistory ?? [];
  const alreadySaved = editBaseline && JSON.stringify(history.at(-1)) === JSON.stringify(editBaseline);
  patchProject(projectId, { topicBrief: next, topic: next.title, topicChanged: Boolean(project.scriptId && currentFactory().scripts.find(s => s.id === project.scriptId)?.body.trim()),
    topicHistory: alreadySaved ? history : [...history, structuredClone(snapshot)].slice(-12) });
}

export function workStageStatus(project: ContentProject, script?: ScriptDraft): Record<WorkStage, WorkStepStatus> {
  const job = (value?: string): WorkStepStatus => !value ? "idle" : ["done", "completed"].includes(value) ? "done" : ["failed", "cancelled"].includes(value) ? "failed" : "running";
  const status: Record<WorkStage, WorkStepStatus> = {
    topic: workTopic(project).title.trim() ? "done" : "idle",
    script: project.writeRequest ? project.writeRequest.status ?? "running" : script?.body.trim() || project.scriptSkipped ? "done" : "idle",
    presenter: project.recordedVideo ? "done" : job(project.presenterStatus),
    edit: project.editSkipped ? "done" : job(project.editStatus),
    cover: project.coverSkipped ? "done" : "idle",
    publish: project.publishRecords?.length ? "done" : "idle",
  };
  for (const step of project.steps ?? []) {
    if (step.stage === "cover" || step.stage === "topic" && !["idle", "done"].includes(step.status)) status[step.stage] = step.status;
  }
  if (project.writeRequest?.question) status.topic = "waiting";
  return status;
}

export function nextWorkStage(project: ContentProject, script?: ScriptDraft): WorkStage {
  if (project.activeStage) return visibleWorkStage(project.activeStage);
  if (project.startWriting || project.writeRequest) return "script";
  const states = workStageStatus(project, script);
  return VISIBLE_WORK_STAGES.find(stage => states[stage] !== "done") ?? "edit";
}

export function recordWorkStep(projectId: string, stage: WorkStage, status: WorkStepStatus, summary: string, outputRef?: string): void {
  const project = currentFactory().projects.find(item => item.id === projectId);
  if (!project) return;
  const previous = project.steps?.find(item => item.stage === stage);
  if (previous?.status === status && previous.summary === summary && previous.outputRef === outputRef) return;
  const at = new Date().toISOString();
  const step: WorkStep = { stage, status, summary: summary.slice(0, 300), at, ...(outputRef ? { outputRef } : {}),
    ...(status === "running" ? { startedAt: previous?.status === "running" ? previous.startedAt ?? at : at } : previous?.startedAt ? { startedAt: previous.startedAt } : {}),
    ...(status === "done" && previous?.startedAt ? { completedAt: previous.completedAt ?? at } : {}) };
  patchProject(projectId, { steps: [...(project.steps ?? []).filter(item => item.stage !== stage), step],
    stepNotes: { ...project.stepNotes, [stage]: { summary: step.summary, at } } });
}

export function shouldStartWorkWriting(project: ContentProject, script?: ScriptDraft): boolean {
  return project.startWriting === true && !project.calendarEntryId && !project.writingStartedAt && !project.writeRequest
    && Boolean(script && (!script.body.trim() || project.reviewSourceId) && workTopic(project).title.trim());
}

export const dockWidth = (width: number) => Math.max(300, Math.min(720, Number.isFinite(width) ? width : 420));


/** Call only from a deliberate Do this / Start creating action, before routing to the Work. */
export function requestWorkWriting(projectId: string): void {
  const project = currentFactory().projects.find(item => item.id === projectId);
  if (!project || project.calendarEntryId || project.writeRequest || project.writingStartedAt) return;
  patchProject(projectId, { startWriting: true, activeStage: "script" });
}
