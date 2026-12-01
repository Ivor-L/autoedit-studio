import { useEffect, useRef, useState } from "react";
import { Button, Input } from "../../components/ui";
import { IconChevronLeft } from "../../components/icons";
import { flushSync } from "react-dom";
import { useAppStore } from "../../stores/app-store";
import { ACCOUNT_EVENT } from "../autoedit/AutoeditAccount";
import type { WorkPaidReview } from "./workPaidActions";
import { useWorkDiscussion } from "./workDiscussion";
import { api } from "../../lib/api";
import { useEditChoices } from "../autoedit/EditOptions";
import { cloud, type ScriptVersion } from "./cloud";
import { ConfirmDelete, ErrorNote } from "./FactoryParts";
import { createScriptDraft, deleteContentProject, takeTopicStart } from "./flows";
import { ScriptEditor } from "./ScriptEditor";
import { ProjectAgent, PublishCopyView } from "./ProjectAgent.tsx";
import type { ProjectQuickAction } from "./projectAgent.ts";
import { buildMaterialContext } from "./projectMaterials.ts";
import { adoptWriteAnswer } from "./writeRun";
import { useProjectProgress } from "./projectProgress";
import { usePolled, goToPage } from "./shared";
import { currentFactory, patchProject, upsertScript, setFactoryFocus, type ContentProject, type ScriptDraft, type WorkStage } from "./store";
import { WorkStepper } from "./WorkStepper";
import { WorkTopicStep } from "./WorkTopicStep";
import { WorkPresenterStep } from "./WorkPresenterStep";
import { WorkEditStep } from "./WorkEditStep";
import { WorkRecordingObserver } from "./WorkRecordingObserver";
import { WorkCoverStep } from "./WorkCoverStep";
import { WorkPublishStep } from "./WorkPublishStep";
import { nextWorkStage, recordWorkStep, requestWorkWriting, workTopic } from "./WorkModel";
import { BreakdownInspector } from "./BreakdownInspector";
import { Modal } from "./FactoryParts";
import { WorkReferenceCorrespondence } from "./WorkReferenceCorrespondence";
import { createWorkCorrespondenceOutput } from "./WorkSegmentMappings";
import { describeScriptIssue } from "./scriptCheck";
import { useWorkText } from "./workText";
import type { FactoryText } from "./text";
import { useWorkEditorText } from "./workEditorText";
import { WorkStageLayout } from "./WorkStageLayout";
import { WorkTopicOutput } from "./WorkTopicOutput";
import { chooseWorkAngle, checkedWorkInspirations } from "./workTopicEditing";
import { WorkBreakdownSummary } from "./WorkBreakdownSummary";
import { belongsToProfile } from "./profileScope";
import { useProfileScope } from "./profileStore";
import { usableBreakdown } from "./breakdown";
import "./work-workspace.css";

const draftingFor = new Set<string>();

/** Six real workspaces and one always-mounted, non-overlay project conversation. */
export function ProjectPage({ project, script, tx, onBack }: { project: ContentProject; script?: ScriptDraft; tx: FactoryText; onBack: () => void }) {
  const wtx = useWorkText(), etx = useWorkEditorText();
  const inspirations = usePolled(async () => checkedWorkInspirations(await cloud.listInspirations()), 0, "inspirations");
  const scope = useProfileScope();
  const reference = inspirations.data?.find(item => item.id === project.reference?.inspirationId && belongsToProfile(item, scope) && usableBreakdown(item) && item.breakdown.profileId === scope.profileId);
  const styles = usePolled(() => api.listNexcutStyles(), 0, "local-styles");
  const styleNames = (styles.data ?? []).filter(item => item.distilled).map(item => item.name);
  const [inspect, setInspect] = useState<string | null>(null);
  useEffect(() => { if (takeTopicStart(project.id)) requestWorkWriting(project.id); }, [project.id]);
  const [stage, setStage] = useState<WorkStage>(() => nextWorkStage(project, script));
  const [command, setCommand] = useState<{ id: number; action: ProjectQuickAction; projectId: string }>();
  const discussion = useWorkDiscussion();
  const [paidReview, setPaidReview] = useState<WorkPaidReview | null>(null);
  // Subscribe only for revocation, not submission. All paid work stays in the existing forms.
  const activeSession = useAppStore(state => state.activeSessionId), messages = useAppStore(state => state.messages);
  const runningSessions = useAppStore(state => state.runningSessions), workspace = useAppStore(state => state.workspace);
  const sessions = useAppStore(state => state.sessions), selectingSession = useAppStore(state => state.selectingSessionId);
  useEffect(() => {
    const close = () => flushSync(() => setPaidReview(null));
    window.addEventListener(ACCOUNT_EVENT, close);
    return () => window.removeEventListener(ACCOUNT_EVENT, close);
  }, []);
  const reviewLive = discussion.open && discussion.available && paidReview?.projectId === project.id && paidReview.isCurrent();
  useEffect(() => { if (paidReview && !reviewLive) setPaidReview(null); }, [paidReview, reviewLive, activeSession, messages, runningSessions, workspace, sessions, selectingSession]);
  const commandId = useRef(0);
  const action = (value: ProjectQuickAction) => setCommand({ id: ++commandId.current, action: value, projectId: project.id });
  const [revision, setRevision] = useState<{ id: string; projectId: string; version: ScriptVersion }>();
  const [deleteError, setDeleteError] = useState<unknown>(null), [deleting, setDeleting] = useState(false);
  const edit = useEditChoices(project.editSetup ?? project.editChoices ?? {});
  // autoSendToEdit's legacy gate is editChoices. Do not arm it unless the quoted presenter
  // consent card captured the choices; an explicit false also strips historical arming data.
  const progress = useProjectProgress(project.autoEdit === false ? { ...project, editChoices: undefined } : project, script, true);
  const setupKey = JSON.stringify(edit.choices);
  useEffect(() => {
    if (JSON.stringify(project.editSetup) !== setupKey) patchProject(project.id, { editSetup: edit.choices });
    // Setup is unarmed; only the explicit presenter consent records editChoices.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.id, setupKey]);
  const select = (value: WorkStage) => { setStage(value); patchProject(project.id, { activeStage: value }); };
  useEffect(() => { setStage(nextWorkStage(project, script)); }, [project.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (project.autoEdit === false && project.editChoices) patchProject(project.id, { editChoices: undefined });
  }, [project.id, project.autoEdit, project.editChoices]);
  useEffect(() => {
    if (script || draftingFor.has(project.id)) return;
    const id = project.id;
    draftingFor.add(id);
    void createScriptDraft({ title: project.title, projectId: id }).then(draft => patchProject(id, { scriptId: draft.id }))
      .catch(setDeleteError).finally(() => draftingFor.delete(id));
  }, [project.id, script]);
  // Persist real job transitions as relay summaries, not guessed percentage/timing progress.
  useEffect(() => {
    for (const value of ["presenter", "edit"] as const) {
      const state = progress.stages[value];
      if (state === "running" || state === "done" || state === "failed") recordWorkStep(project.id, value, state, wtx.states[state], value === "presenter" ? project.presenterJobId : project.editJobId);
    }
  }, [project.id, progress.stages.presenter, progress.stages.edit, project.presenterJobId, project.editJobId]); // eslint-disable-line react-hooks/exhaustive-deps
  const remove = async () => {
    if (deleting) return;
    setDeleting(true); setDeleteError(null);
    try { await deleteContentProject(project); onBack(); } catch (value) { setDeleteError(value); setDeleting(false); }
  };
  const topic = workTopic(project);
  const writing = Boolean(project.writeRequest && project.writeRequest.status !== "failed");
  const next = () => {
    const stages: WorkStage[] = ["topic", "script", "presenter", "edit", "cover", "publish"];
    if (stage === "topic") {
      if (!topic.title.trim()) return;
      if (!project.topicBrief) patchProject(project.id, { topicBrief: topic });
      recordWorkStep(project.id, "topic", "done", topic.angle || topic.title);
    }
    if (stage === "script" && script?.body.trim()) recordWorkStep(project.id, "script", "done", script.title, script.id);
    select(stages[Math.min(stages.indexOf(stage) + 1, 5)]);
  };
  const actions = <div className="work-stage-footer">
        {stage === "topic" && <Button variant="primary" data-action="project-quick-angle" disabled={!topic.title.trim() || writing} onClick={() => action("angle")}>{etx.topicGenerate}</Button>}
        {stage === "script" ? <>
          <Button variant="ghost" className="work-skip-script" onClick={() => { patchProject(project.id, { scriptSkipped: true, presenterMode: "recorded" }); select("presenter"); }}>{wtx.noScript}</Button>
          <Button variant="primary" data-action="work-write-script" disabled={!script || !topic.title.trim() || writing} aria-busy={writing} onClick={() => action("write")}>{writing ? etx.writing : script?.body.trim() ? etx.rewrite : wtx.start}</Button>
        </> : null}
        {stage === "edit" ? <Button variant="ghost" disabled={progress.stages.edit === "running"} onClick={() => { patchProject(project.id, { editSkipped: true, autoEdit: false, editChoices: undefined }); recordWorkStep(project.id, "edit", "done", wtx.noEdit); select("cover"); }}>{wtx.noEdit}</Button> : null}
        {stage === "cover" ? <Button variant="ghost" onClick={() => { patchProject(project.id, { coverSkipped: true }); recordWorkStep(project.id, "cover", "done", wtx.noCover); select("publish"); }}>{wtx.noCover}</Button> : null}
        {stage !== "publish" ? <Button data-action="work-next" disabled={stage === "topic" && !topic.title.trim() || stage === "script" && !script?.body.trim() && !project.scriptSkipped} onClick={next}>{wtx.next}</Button> : null}
  </div>;
  return <div className="work-workspace" data-workspace={project.id}>
    {paidReview && reviewLive ? <Modal title={wtx.stages[paidReview.proposal.action]} tx={tx} onClose={() => setPaidReview(null)} wide footer={<Button onClick={() => setPaidReview(null)}>{tx.close}</Button>}>
      {paidReview.proposal.action === "presenter" ? <WorkPresenterStep key={`${paidReview.scopeKey}:presenter`} project={project} script={script} choices={edit.choices} tx={tx} />
        : <WorkEditStep key={`${paidReview.scopeKey}:edit`} project={project} edit={edit} progress={progress} tx={tx} />}
    </Modal> : null}
    <WorkRecordingObserver project={project} />
    {inspect && inspirations.data?.find(item => item.id === inspect) ? <Modal title={wtx.reference} tx={tx} onClose={() => setInspect(null)} wide footer={<Button onClick={() => setInspect(null)}>{tx.close}</Button>}><BreakdownInspector item={inspirations.data.find(item => item.id === inspect)!} readOnly /></Modal> : null}
    <div className="work-workspace-body">
    <main className="work-main">
    <header className="work-header"><Button variant="ghost" aria-label={tx.back} data-action="project-back" onClick={onBack}><IconChevronLeft size={16} /></Button>
        <Input className="work-title" aria-label={tx.projectTitlePh} value={project.title} onChange={event => patchProject(project.id, { title: event.currentTarget.value })} />
        <ConfirmDelete tx={tx} disabled={deleting} onConfirm={() => void remove()} />
    </header>
      <WorkStepper project={project} script={script} active={stage} onChange={select} />
      <div className="work-stage-scroll" data-active-work-stage={stage}>
        <ErrorNote error={deleteError} tx={tx} />
        <h2 className="work-stage-title">{wtx.stages[stage]}</h2>
        {project.stepNotes?.[stage]?.summary ? <p className="work-relay-summary">{project.stepNotes[stage]?.summary}</p> : null}
        {stage === "topic" ? <WorkStageLayout form={<WorkTopicStep key={project.id} project={project} inspirations={inspirations.data ?? []} referenceError={inspirations.error} referenceLoading={inspirations.loading} onReloadReferences={() => void inspirations.reload()} onInspect={setInspect} />} output={<WorkTopicOutput project={project} onInspect={setInspect} />} actions={actions} /> : null}
        {stage === "script" ? <>
          {project.topicChanged ? <p role="status">{wtx.changed}</p> : null}
          {reference && belongsToProfile(project, scope) ? <WorkBreakdownSummary key={`${scope.epoch}:${project.id}:${reference.id}`} item={reference} mode={project.reference!.mode} /> : null}
          {script ? <ScriptEditor draft={script} tx={tx} styleNames={styleNames} revision={revision?.projectId === project.id ? revision : undefined} duration={project.durationSeconds ?? 60}
            onDurationChange={durationSeconds => patchProject(project.id, { durationSeconds })} onAction={action} busy={writing} actions={actions} /> : null}
          {project.writeDetails?.altAngles?.length ? <details><summary>{wtx.changeAngle}</summary>{project.writeDetails.altAngles.map(angle => <p key={angle}><Button variant="ghost" data-action="choose-work-angle" onClick={() => chooseWorkAngle(project.id, angle)}>{angle}</Button></p>)}</details> : null}
          {project.publishCopy ? <PublishCopyView value={project.publishCopy} projectId={project.id} /> : null}
          {script && reference?.breakdown && project.reference?.mode !== "topic" ? <WorkReferenceCorrespondence script={script.body} referenceId={reference.id} segments={reference.breakdown.segments.map(({ start, end, ...segment }) => ({ ...segment, ...(typeof start === "number" ? { start } : {}), ...(typeof end === "number" ? { end } : {}) }))} output={project.writeDetails?.correspondence} /> : null}
          {project.scriptCheck ? <details className="work-script-check"><summary>{wtx.check} · {project.scriptCheck.ok ? wtx.checkOk : project.scriptCheck.issues.length}</summary>
            <ul>{project.scriptCheck.issues.map((issue, index) => <li key={index}>{describeScriptIssue(issue, wtx.stages.topic === "选题")}</li>)}</ul>
          </details> : null}
        </> : null}
        {stage === "presenter" && !(reviewLive && paidReview?.proposal.action === "presenter") ? project.calendarEntryId ? <Button onClick={() => { setFactoryFocus({ calendarEntryId: project.calendarEntryId }); goToPage("inspiration"); }}>{wtx.stages.presenter} · {wtx.save}</Button>
          : <WorkPresenterStep project={project} script={script} choices={edit.choices} tx={tx} actions={actions} /> : null}
        {stage === "edit" && !(reviewLive && paidReview?.proposal.action === "edit") ? <WorkEditStep project={project} edit={edit} progress={progress} tx={tx} actions={actions} /> : null}
        {stage === "cover" ? <WorkCoverStep project={project} job={progress.edit} actions={actions} /> : null}
        {stage === "publish" ? <WorkPublishStep project={project} onPackaging={() => action("publish")} /> : null}
      </div>

    </main>
    <ProjectAgent onPaidAction={value => { if (value.projectId === project.id && value.isCurrent()) setPaidReview(value); }} stage={stage} project={project} script={script} command={command?.projectId === project.id ? command : undefined} onCommandDone={id => setCommand(value => value?.id === id ? undefined : value)}
      context={JSON.stringify({ topicBrief: topic, requirements: script?.creationBrief ?? "", styleName: script?.styleName, materials: buildMaterialContext(project),
        reference: reference ? { mode: project.reference?.mode, title: reference.title, transcript: reference.transcript, analysis: reference.analysis, breakdown: (reference as { breakdown?: unknown }).breakdown } : undefined,
        steps: project.steps })}
      writeInput={() => { const latest = currentFactory().scripts.find(item => item.id === project.scriptId); return { durationSeconds: project.durationSeconds ?? 60, platforms: topic.platform && topic.platform !== "—" ? topic.platform.split(/[,，、]/).filter(Boolean) : undefined, styleName: latest?.styleName, requirement: latest?.creationBrief }; }}
      reference={reference?.transcript} onRevision={version => {
        const latest = currentFactory().scripts.find(item => item.id === project.scriptId);
        if (latest && !(latest.versions ?? []).some(item => item.script === version.script && item.title === version.title)) upsertScript({ ...latest, versions: [...(latest.versions ?? []), version].slice(-12) });
        setRevision({ id: `${project.id}-${Date.now()}`, projectId: project.id, version });
      }}
      onAdopt={(answer, publish, check) => {
        const segments = reference?.breakdown?.segments.map(({ start, end, ...segment }) => ({ ...segment, ...(typeof start === "number" ? { start } : {}), ...(typeof end === "number" ? { end } : {}) }));
        const correspondence = reference && segments && answer.segmentMappings ? createWorkCorrespondenceOutput(answer.script, reference.id, segments, answer.segmentMappings) : null;
        adoptWriteAnswer(project.id, { ...answer, ...(correspondence ? { correspondence } : {}) }, publish, check);
      }} />
    </div>
  </div>;
}
