// One project, start to finish on one page, laid out left to right: the idea (or a one-line
// topic) above the script | the avatar and edit options with 生成成片 | the video it makes.
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "../../components/ui";
import { IconChevronLeft, IconExternal } from "../../components/icons";
import { useEditChoices } from "../autoedit/EditOptions";
import { api } from "../../lib/api";
import { cloud } from "./cloud";
import { inspirationSnippet, SCRIPT_MODES, scriptMode, type StageId, type StageState } from "./contentModel";
import { ConfirmDelete, ErrorNote, openExternal } from "./FactoryParts";
import { createScriptDraft, deleteContentProject } from "./flows";
import { PresenterForm } from "./PresenterForm";
import { EditActions } from "./ProjectEdit";
import { useProjectProgress } from "./projectProgress";
import { ScriptEditor } from "./ScriptEditor";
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
  // A project's deliverable is a video: unless chosen otherwise, edit to both the MP4 and the 剪映 draft.
  const edit = useEditChoices(project.editChoices ?? { output: "both" });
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
  const running = stages.presenter === "running" || stages.edit === "running"
    || Boolean(stages.presenter === "done" && project.editChoices && !project.editJobId && !project.editHandoffError);
  const finalState: StageState = stages.edit !== "missing" ? stages.edit
    : stages.presenter === "running" || stages.presenter === "failed" ? stages.presenter : "missing";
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
        <ErrorNote error={deleteError} tx={tx} />
        <ol className="cf-steps">
          <Step stage="inspiration" state={stages.inspiration} label={project.inspirationId ? tx.stages.inspiration : tx.projectTopic} tx={tx}>
            {project.topicBrief ? <TopicBriefSummary brief={project.topicBrief} tx={tx} /> : project.inspirationId ? (
              <IdeaSummary inspirationId={project.inspirationId} fallbackTitle={project.inspirationTitle} tx={tx} />
            ) : (
              <textarea
                className="autoedit-input cf-textarea"
                rows={2}
                aria-label={tx.projectTopic}
                placeholder={tx.projectTopicPh}
                value={project.topic ?? ""}
                onChange={(event) => patchProject(project.id, { topic: event.currentTarget.value })}
              />
            )}
          </Step>
          <Step
            stage="script"
            state={stages.script}
            label={tx.stages.script}
            tx={tx}
            extra={script ? <ScriptModeSwitch draft={script} tx={tx} /> : null}
          >
            {script ? (
              <ScriptEditor draft={script} topic={project.topic?.trim() || project.title} topicBrief={project.topicBrief} styleNames={styleNames} tx={tx} />
            ) : null}
          </Step>
          <Step stage="presenter" state={stages.presenter} label={tx.stages.presenter} tx={tx}>
            {project.calendarEntryId ? <div className="cf-calendar-editor">
              <p>{calendarTx.autoHint}</p>
              <Button data-action="project-calendar-production" onClick={() => { setFactoryFocus({ calendarEntryId: project.calendarEntryId }); goToPage("inspiration"); }}>{calendarTx.configure}</Button>
            </div> : <PresenterForm
              tx={tx}
              script={script?.body ?? ""}
              initialAvatarId={project.avatarId ?? lastAvatarId}
              projectId={project.id}
              edit={edit}
              running={running}
              hasJob={Boolean(project.presenterJobId)}
              onAvatarChange={(avatarId) => patchProject(project.id, { avatarId })}
            />}
          </Step>
          <Step stage="edit" state={finalState} label={tx.stages.edit} tx={tx}>
            <FinalCut project={project} progress={progress} choices={edit.choices} tx={tx} />
          </Step>
        </ol>
      </div>
    </div>
  );
}

function Step({ stage, state, label, tx, locked, extra, children }: {
  stage: StageId;
  state: StageState;
  label: string;
  tx: FactoryText;
  locked?: boolean;
  /** Shown at the right end of the step's title row. */
  extra?: ReactNode;
  children: ReactNode;
}) {
  return (
    <li className={`cf-step ${state} ${locked ? "locked" : ""}`} data-step={stage}>
      <div className="cf-step-head">
        <span className="cf-step-dot" aria-hidden />
        <strong>{label}</strong>
        <em>{tx.states[state]}</em>
        {extra}
      </div>
      <div className="cf-step-body" aria-disabled={locked || undefined}>{children}</div>
    </li>
  );
}

/** AI 生成 / 我有文案, remembered on the script. */
function ScriptModeSwitch({ draft, tx }: { draft: ScriptDraft; tx: FactoryText }) {
  const mode = scriptMode(draft);
  return (
    <div className="cf-toggles cf-step-switch" role="radiogroup" aria-label={tx.stages.script}>
      {SCRIPT_MODES.map((value) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={mode === value}
          className={mode === value ? "selected" : ""}
          data-script-mode={value}
          onClick={() => upsertScript({ ...draft, mode: value })}
        >
          {tx.scriptModes[value]}
        </button>
      ))}
    </div>
  );
}

function IdeaSummary({ inspirationId, fallbackTitle, tx }: { inspirationId: string; fallbackTitle?: string; tx: FactoryText }) {
  const list = usePolled(() => cloud.listInspirations(), 0, "inspirations");
  const item = list.data?.find((entry) => entry.id === inspirationId);
  if (!item) {
    return list.data ? <p className="dest-row-meta">{fallbackTitle ? `${fallbackTitle} · ` : ""}{tx.sourceGone}</p> : <ErrorNote error={list.error} tx={tx} />;
  }
  const meta = [item.platform, item.author].filter(Boolean).join(" · ");
  const snippet = inspirationSnippet(item, 240);
  return (
    <div className="cf-idea-summary">
      {item.coverUrl ? <img className="cf-idea-summary-cover" src={item.coverUrl} alt="" loading="lazy" /> : null}
      <div className="cf-idea-summary-body">
        <strong>{item.title || tx.untitled}</strong>
        {meta ? <span className="cf-meta">{meta}</span> : null}
        {snippet ? <p className="cf-snippet cf-snippet-long">{snippet}</p> : null}
        {item.sourceUrl ? (
          <button type="button" className="autoedit-act" onClick={() => openExternal(item.sourceUrl)}>
            <IconExternal size={13} aria-hidden /> {tx.openSource}
          </button>
        ) : null}
      </div>
    </div>
  );
}

/**
 * The right column: only the edited cut. Until it exists the frame shows where the work is
 * (presenter video, then editing); 生成成片 already chose the edit options, so nothing to send.
 */
function FinalCut({ project, progress, choices, tx }: {
  project: ContentProject;
  progress: ReturnType<typeof useProjectProgress>;
  choices: ReturnType<typeof useEditChoices>["choices"];
  tx: FactoryText;
}) {
  const { stages } = progress;
  const job = progress.edit;
  const handingOff = stages.presenter === "done" && Boolean(project.editChoices) && !project.editJobId && !project.editHandoffError;
  const percent = (value: number | null | undefined) => (typeof value === "number" ? ` ${tx.progress(value)}` : "");
  let status = "";
  if (stages.presenter === "running") status = `${tx.makingPresenter}${percent(progress.presenterProgress)}`;
  else if (stages.presenter === "failed") status = progress.presenterError ?? tx.states.failed;
  else if (handingOff) status = tx.preparingEdit;
  else if (stages.edit === "running") status = `${tx.editingCut}${percent(job ? Math.round(job.progress * 100) : null)}`;
  else if (stages.edit === "failed") status = job?.error ?? tx.states.failed;
  // The cut exists, or the edit can be (re)started: an old project, or a failed automatic hand-off.
  const showActions = stages.presenter === "done" && !handingOff && stages.edit !== "running";
  return (
    <div className="cf-final">
      {progress.finalVideo ? (
        <video className="cf-step-video" src={progress.finalVideo} poster={progress.thumb ?? undefined} controls playsInline preload="metadata" />
      ) : (
        <div className="cf-step-video cf-video-slot">
          {status ? <span className={`cf-slot-status ${stages.presenter === "failed" || stages.edit === "failed" ? "failed" : ""}`} role="status">{status}</span> : null}
        </div>
      )}
      {showActions ? (
        <div className="cf-step-actions">
          <EditActions
            key={project.editHandoffError ?? ""}
            project={project}
            job={job}
            presenterVideo={progress.presenterVideo}
            choices={choices}
            tx={tx}
          />
        </div>
      ) : null}
      <ErrorNote error={progress.error} tx={tx} />
    </div>
  );
}
