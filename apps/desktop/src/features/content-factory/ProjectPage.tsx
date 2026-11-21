// One project, start to finish on one page: the idea (or a one-line topic), the script, the
// presenter video, and the smart-edit cut. Each step opens once the one before it is done.
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "../../components/ui";
import { IconChevronLeft, IconExternal, IconRefresh } from "../../components/icons";
import { api } from "../../lib/api";
import { cloud } from "./cloud";
import { inspirationSnippet, type StageId, type StageState } from "./contentModel";
import { ConfirmDelete, ErrorNote, PageHead, openExternal } from "./FactoryParts";
import { createScriptDraft } from "./flows";
import { PresenterForm } from "./PresenterForm";
import { EditActions } from "./ProjectEdit";
import { useProjectProgress } from "./projectProgress";
import { ScriptEditor } from "./ScriptEditor";
import { usePolled } from "./shared";
import { deleteProject, patchProject, type ContentProject, type ScriptDraft } from "./store";
import type { FactoryText } from "./text";

// Projects whose missing script draft is being created (effects may run twice in StrictMode).
const draftingFor = new Set<string>();

export function ProjectPage({ project, script, tx, onBack }: {
  project: ContentProject;
  script?: ScriptDraft;
  tx: FactoryText;
  onBack: () => void;
}) {
  const progress = useProjectProgress(project, script, true);
  const { stages } = progress;
  const styles = usePolled(() => api.listNexcutStyles(), 0, "local-styles");
  const styleNames = (styles.data ?? []).filter((item) => item.distilled).map((item) => item.name);
  const [redoPresenter, setRedoPresenter] = useState(false);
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
  const scriptReady = Boolean(script?.body.trim());
  const showPresenterForm = !project.presenterJobId || redoPresenter;
  return (
    <div className="route-scroll">
      <div className="page-frame autoedit-frame-wide">
        <PageHead title={tx.projectsTitle} />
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
          <ConfirmDelete tx={tx} onConfirm={() => { deleteProject(project.id); onBack(); }} />
        </div>
        <ol className="cf-steps">
          <Step stage="inspiration" state={stages.inspiration} label={project.inspirationId ? tx.stages.inspiration : tx.projectTopic} tx={tx}>
            {project.inspirationId ? (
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
          <Step stage="script" state={stages.script} label={tx.stages.script} tx={tx}>
            {script ? (
              <ScriptEditor draft={script} topic={project.topic?.trim() || project.title} styleNames={styleNames} tx={tx} />
            ) : null}
          </Step>
          <Step stage="presenter" state={stages.presenter} label={tx.stages.presenter} tx={tx} locked={!scriptReady && !project.presenterJobId}>
            {showPresenterForm ? (
              <>
                <PresenterForm
                  key={project.presenterJobId ?? "new"}
                  tx={tx}
                  script={script?.body ?? ""}
                  initialAvatarId={project.avatarId}
                  projectId={project.id}
                  onAvatarChange={(avatarId) => patchProject(project.id, { avatarId })}
                  onSubmitted={() => setRedoPresenter(false)}
                />
                {redoPresenter ? (
                  <Button onClick={() => setRedoPresenter(false)}>{tx.cancel}</Button>
                ) : null}
              </>
            ) : (
              <PresenterResult progress={progress} state={stages.presenter} tx={tx} onRedo={() => setRedoPresenter(true)} />
            )}
          </Step>
          <Step stage="edit" state={stages.edit} label={tx.stages.edit} tx={tx} locked={stages.presenter !== "done"}>
            {stages.presenter === "done" ? (
              <div className="cf-step-actions">
                <EditActions project={project} job={progress.edit} presenterVideo={progress.presenterVideo} tx={tx} />
              </div>
            ) : (
              <p className="dest-row-meta">{tx.needsPresenter}</p>
            )}
            {progress.finalVideo ? (
              <video className="cf-step-video" src={progress.finalVideo} poster={progress.thumb ?? undefined} controls playsInline preload="metadata" />
            ) : null}
          </Step>
        </ol>
      </div>
    </div>
  );
}

function Step({ stage, state, label, tx, locked, children }: {
  stage: StageId;
  state: StageState;
  label: string;
  tx: FactoryText;
  locked?: boolean;
  children: ReactNode;
}) {
  return (
    <li className={`cf-step ${state} ${locked ? "locked" : ""}`} data-step={stage}>
      <div className="cf-step-head">
        <span className="cf-step-dot" aria-hidden />
        <strong>{label}</strong>
        <em>{tx.states[state]}</em>
      </div>
      <div className="cf-step-body" aria-disabled={locked || undefined}>{children}</div>
    </li>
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

function PresenterResult({ progress, state, tx, onRedo }: {
  progress: ReturnType<typeof useProjectProgress>;
  state: StageState;
  tx: FactoryText;
  onRedo: () => void;
}) {
  return (
    <div className="cf-presenter-result">
      {progress.presenterVideo ? (
        <video className="cf-step-video" src={progress.presenterVideo} poster={progress.presenterCover ?? undefined} controls playsInline preload="metadata" />
      ) : progress.presenterCover ? (
        <img className="cf-step-video" src={progress.presenterCover} alt="" />
      ) : null}
      <div className="cf-step-actions">
        {state === "running" ? (
          <span className="cf-note" role="status">
            {tx.states.running}{progress.presenterProgress !== null ? ` ${tx.progress(progress.presenterProgress)}` : ""}
          </span>
        ) : null}
        {state === "failed" && progress.presenterError ? <span className="cf-note" role="alert">{progress.presenterError}</span> : null}
        {state === "done" || state === "failed" ? (
          <button type="button" className="autoedit-act" data-action="redo-presenter" onClick={onRedo}>
            <IconRefresh size={13} aria-hidden /> {tx.redoPresenter}
          </button>
        ) : null}
      </div>
      <ErrorNote error={progress.error} tx={tx} />
    </div>
  );
}
