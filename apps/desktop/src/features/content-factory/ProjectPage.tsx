// One project, start to finish on one page, laid out left to right: the idea (or a one-line
// topic) above the script | avatar/edit options | presenter video above the edited cut.
import { useEffect, useState, type ReactNode } from "react";
import { Button, SegmentedControl } from "../../components/ui";
import { IconChevronLeft, IconExternal } from "../../components/icons";
import { useEditChoices } from "../autoedit/EditOptions";
import { api } from "../../lib/api";
import { cloud } from "./cloud";
import { SourceTranscriptionConsent } from "./SourceTranscriptionConsent";
import { LocalTranscriptionObserver } from "./LocalTranscriptionObserver";
import { LOCAL_TRANSCRIPT_EVENT } from "./localTranscription";
import { initialCreationBrief, inspirationSnippet, inspirationSource, SCRIPT_MODES, scriptMode, type StageId, type StageState } from "./contentModel";
import { ConfirmDelete, ErrorNote, openExternal } from "./FactoryParts";
import { createScriptDraft, deleteContentProject } from "./flows";
import { PresenterForm } from "./PresenterForm";
import { EditOutput, outputState, PresenterOutput } from "./ProjectVideoOutputs";
import { EditStageSettings } from "./EditStage";
import { useProjectProgress } from "./projectProgress";
import { ScriptEditor } from "./ScriptEditor";
import { ProjectMaterials } from "./ProjectMaterials.tsx";
import { normalizeProjectMaterials, buildMaterialContext } from "./projectMaterials.ts";
import { ProjectAgent } from "./ProjectAgent.tsx";
import type { ScriptVersion } from "./cloud";
import { usePolled } from "./shared";
import { patchProject, upsertScript, useFactory, type ContentProject, type ScriptDraft } from "./store";
import type { FactoryText } from "./text";
import { TopicBriefSummary } from "./TopicBriefSummary";
import { useCalendarText } from "./calendarText";
import { setFactoryFocus } from "./store";
import { goToPage } from "./shared";

// Projects whose missing script draft is being created (effects may run twice in StrictMode).
const draftingFor = new Set<string>();

export function ProjectPage({ project, script, tx, onBack }: {
  project: ContentProject;
  script?: ScriptDraft;
  tx: FactoryText;
  onBack: () => void;
}) {
  const { tx: calendarTx } = useCalendarText();
  const inspirations = usePolled(project.inspirationId ? () => cloud.listInspirations() : null, 0, "inspirations");
  useEffect(() => {
    const refresh = () => { void inspirations.reload(); };
    window.addEventListener(LOCAL_TRANSCRIPT_EVENT, refresh);
    return () => window.removeEventListener(LOCAL_TRANSCRIPT_EVENT, refresh);
  }, [inspirations.reload]);
  const inspiration = inspirations.data?.find(item => item.id === project.inspirationId);
  const initialBrief = initialCreationBrief(project, inspiration);
  const reference = project.topicBrief || project.inspirationId ? <details className="cf-creation-reference" data-creation-reference>
    <summary>{tx.referenceInspiration}</summary>
    {project.topicBrief ? <TopicBriefSummary brief={project.topicBrief} tx={tx} /> : inspiration
      ? <IdeaSummary item={inspiration} tx={tx} />
      : <p className="cf-note">{project.inspirationTitle || tx.sourceGone}</p>}
  </details> : null;
  const materialInputs = normalizeProjectMaterials(project.materials).map(item => ({ id: item.id, title: item.title || (item.kind === "file" ? "File" : item.kind === "link" ? "Link" : "Text"), kind: item.kind, role: item.role,
    ...(item.kind === "link" ? { url: item.url } : { text: item.text }) }));
  const [revision, setRevision] = useState<{ id: string; version: ScriptVersion }>();
  const discussion = <ProjectAgent project={project} script={script} context={JSON.stringify({
    titles: script?.titles, creationBrief: script?.creationBrief ?? initialBrief, styleName: script?.styleName, topicBrief: project.topicBrief, materials: buildMaterialContext(project),
  })} onRevision={version => setRevision({ id: `${project.id}-${Date.now()}`, version })} />;
  const [deleteError, setDeleteError] = useState<unknown>(null);
  const [deleting, setDeleting] = useState(false);
  const remove = async () => {
    if (deleting) return;
    setDeleting(true); setDeleteError(null);
    try { await deleteContentProject(project); onBack(); }
    catch (error) { setDeleteError(error); setDeleting(false); }
  };
  const progress = useProjectProgress(project, script, true);
  const { stages } = progress;
  const styles = usePolled(() => api.listNexcutStyles(), 0, "local-styles");
  const styleNames = (styles.data ?? []).filter((item) => item.distilled).map((item) => item.name);
  const lastAvatarId = useFactory().state.lastAvatarId;
  // New interactive entry points share defaults; persisted explicit choices win.
  const edit = useEditChoices(project.editChoices ?? {});
  // Every project owns one script draft; older projects without one get it on first open.
  const projectId = project.id;
  const missingScript = !script;
  useEffect(() => {
    if (!missingScript || draftingFor.has(projectId)) return;
    draftingFor.add(projectId);
    void createScriptDraft({
      title: project.title,
      inspirationId: project.inspirationId,
      inspirationTitle: project.inspirationTitle,
      projectId,
    }).then((draft) => patchProject(projectId, { scriptId: draft.id })).finally(() => draftingFor.delete(projectId));
    // Only when the draft is missing; the other fields are just its starting values.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missingScript, projectId]);
  const outputs = outputState(project, progress, tx);
  const running = stages.presenter === "running" || stages.edit === "running" || outputs.handingOff;
  // The card that needs the user next gets the emphasis: script → presenter → edit.
  const next: StageId | null = stages.script !== "done" ? "script"
    : stages.presenter !== "done" ? "presenter" : outputs.editState !== "done" ? "edit" : null;
  return (
    <div className="route-scroll cf-project-route">
      <div className="page-frame autoedit-frame-wide">
        <div className="cf-project-head">
          <button type="button" className="autoedit-icon-btn" aria-label={tx.back} data-action="project-back" onClick={onBack}>
            <IconChevronLeft size={16} aria-hidden />
          </button>
          <input
            className="autoedit-input cf-title-input cf-project-title"
            aria-label={tx.projectTitlePh}
            placeholder={tx.projectTitlePh}
            value={project.title}
            onChange={(event) => patchProject(project.id, { title: event.currentTarget.value })}
          />
          <ConfirmDelete tx={tx} disabled={deleting} onConfirm={() => void remove()} />
        </div>
        {project.inspirationId ? <LocalTranscriptionObserver /> : null}
        <ErrorNote error={deleteError} tx={tx} />
        <ol className="cf-steps">
          <li className={["cf-step", stages.script, "cf-script-column", next === "script" && "is-next"].filter(Boolean).join(" ")} data-step="script">
            {script ? <ScriptEditor key={script.id} draft={script} initialBrief={initialBrief} reference={<>{reference}<ProjectMaterials project={project} /></>} materials={materialInputs} revision={revision} discussion={discussion} topic={project.topic?.trim() || project.title} topicBrief={project.topicBrief} styleNames={styleNames} tx={tx}
              heading={<StepHeading state={stages.script} label={tx.stages.script} tx={tx} extra={<ScriptModeSwitch draft={script} tx={tx} />} />} /> : null}
          </li>
          <Step stage="presenter" state={stages.presenter} label={tx.stages.presenter} tx={tx} next={next === "presenter"}>
            {project.calendarEntryId ? <div className="cf-calendar-editor">
              <p>{calendarTx.autoHint}</p>
              <Button data-action="project-calendar-production" onClick={() => { setFactoryFocus({ calendarEntryId: project.calendarEntryId }); goToPage("inspiration"); }}>{calendarTx.configure}</Button>
            </div> : <>
              {project.presenterJobId ? <PresenterOutput project={project} progress={progress} tx={tx} /> : null}
              <PresenterForm
              tx={tx}
              script={script?.body ?? ""}
              initialAvatarId={project.avatarId ?? lastAvatarId}
              projectId={project.id}
              edit={edit}
              autoEdit={project.autoEdit !== false}
              running={running}
              hasJob={Boolean(project.presenterJobId)}
              onAvatarChange={(avatarId) => patchProject(project.id, { avatarId })}
            /></>}
          </Step>
          <Step stage="edit" state={outputs.editState} label={tx.stages.edit} tx={tx} next={next === "edit"} className="cf-edit-column">
            {/* No empty frame before there is anything to show: the cut, or a ready presenter video to send. */}
            {project.editJobId || stages.presenter === "done" ? <EditOutput project={project} progress={progress} choices={edit.choices} tx={tx} /> : null}
            <EditStageSettings project={project} progress={progress} edit={edit} tx={tx} />
          </Step>
        </ol>
      </div>
    </div>
  );
}

function Step({ stage, state, label, tx, locked, next, className, extra, children }: {
  stage: StageId;
  state: StageState;
  label: string;
  tx: FactoryText;
  locked?: boolean;
  /** The step the user should do next: emphasized. */
  next?: boolean;
  className?: string;
  /** Shown at the right end of the step's title row. */
  extra?: ReactNode;
  children: ReactNode;
}) {
  return (
    <li className={["cf-step", state, locked && "locked", next && "is-next", className].filter(Boolean).join(" ")} data-step={stage}>
      <StepHeading state={state} label={label} tx={tx} extra={extra} />
      <div className="cf-step-body" aria-disabled={locked || undefined}>{children}</div>
    </li>
  );
}

function StepHeading({ state, label, tx, extra }: { state: StageState; label: string; tx: FactoryText; extra?: ReactNode }) {
  return <div className="cf-step-head"><span className="cf-step-dot" aria-hidden /><strong>{label}</strong><em>{tx.states[state]}</em>{extra}</div>;
}

/** AI 生成 / 我有文案, remembered on the script. */
function ScriptModeSwitch({ draft, tx }: { draft: ScriptDraft; tx: FactoryText }) {
  const mode = scriptMode(draft);
  return (
    <SegmentedControl
      className="cf-step-switch settings-segment-contrast"
      label={tx.stages.script}
      value={mode}
      onChange={(value) => upsertScript({ ...draft, mode: value })}
      options={SCRIPT_MODES.map((value) => ({ value, label: tx.scriptModes[value], id: `cf-script-mode-${value}` }))}
    />
  );
}

function IdeaSummary({ item, tx }: { item: import("./cloud").Inspiration; tx: FactoryText }) {
  const platform = inspirationSource(item) === "manual" && /^(?:文本|文字|手动|text|manual)$/i.test(item.platform?.trim() ?? "") ? undefined : item.platform;
  const meta = [platform, item.author].filter(Boolean).join(" · ");
  const snippet = inspirationSnippet(item, 240);
  return (
    <div className="cf-idea-summary">
      {item.coverUrl ? <img className="cf-idea-summary-cover" src={item.coverUrl} alt="" loading="lazy" /> : null}
      <div className="cf-idea-summary-body">
        <strong>{item.title || tx.untitled}</strong>
        {meta ? <span className="cf-meta">{meta}</span> : null}
        {snippet ? <p className="cf-snippet cf-snippet-long">{snippet}</p> : null}
        {!item.transcript?.trim() && (item.mediaType === "video" || item.videoUrl) && ["keyword", "creator", "link"].includes(item.sourceType) ? <SourceTranscriptionConsent item={item} tx={tx} /> : null}
        {item.sourceUrl ? (
          <button type="button" className="autoedit-act" onClick={() => openExternal(item.sourceUrl)}>
            <IconExternal size={13} aria-hidden /> {tx.openSource}
          </button>
        ) : null}
      </div>
    </div>
  );
}
