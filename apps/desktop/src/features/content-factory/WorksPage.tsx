// 成片: every content project as one row, following it from idea to finished cut.
import { useState, type ReactNode } from "react";
import { IconClose, IconDownload, IconExternal, IconFileText, IconMic, IconPlay, IconSparkles, IconVideo } from "../../components/icons";
import { portalOverlay } from "../../components/ui";
import { downloadJob, engineUrl, openJianying, useEngine, useEscape, type JobSummary } from "../autoedit/engine";
import { cloud } from "./cloud";
import { isFinished, pipelineStages, STAGES, type StageId, type StageState } from "./contentModel";
import { ConfirmDelete, ErrorNote, PageHead, handoffErrorText, openExternal, useHoverVideo } from "./FactoryParts";
import { EditHandoffError, presenterFromScript, sendProjectToEdit } from "./flows";
import { goToPage, usePolled } from "./shared";
import { deleteProject, setFactoryFocus, useFactory, type ContentProject, type ScriptDraft } from "./store";
import { useFactoryText, type FactoryText } from "./text";

const PRESENTER_POLL_MS = 5000;
const EDIT_POLL_MS = 4000;

export function WorksPage() {
  const tx = useFactoryText();
  const { state, status } = useFactory();
  return (
    <div className="route-scroll">
      <div className="page-frame autoedit-frame-wide">
        <PageHead title={tx.worksTitle} />
        <ErrorNote error={status.error} tx={tx} />
        {status.ready && state.projects.length === 0 ? <p className="dest-row-meta cf-empty">{tx.worksEmpty}</p> : null}
        <div className="cf-works">
          {state.projects.map((project) => (
            <ProjectRow
              key={project.id}
              project={project}
              script={state.scripts.find((item) => item.id === project.scriptId)}
              projects={state.projects}
              tx={tx}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function ProjectRow({ project, script, projects, tx }: {
  project: ContentProject;
  script?: ScriptDraft;
  projects: readonly ContentProject[];
  tx: FactoryText;
}) {
  const presenterId = project.presenterJobId;
  const [presenterPolling, setPresenterPolling] = useState(false);
  const presenter = usePolled(presenterId ? () => cloud.presenterJob(presenterId) : null, presenterPolling ? PRESENTER_POLL_MS : 0);
  const presenterRunning = Boolean(presenter.data && !isFinished(presenter.data.status));
  if (presenterRunning !== presenterPolling) setPresenterPolling(presenterRunning);
  const editPath = project.editJobId ? `/api/jobs/${encodeURIComponent(project.editJobId)}` : null;
  const [editPolling, setEditPolling] = useState(true);
  const edit = useEngine<JobSummary>(editPath, editPath && editPolling ? EDIT_POLL_MS : 0);
  const editRunning = !edit.data || !isFinished(edit.data.status);
  if (editRunning !== editPolling) setEditPolling(editRunning);
  const stages = pipelineStages({ project, script, presenterStatus: presenter.data?.status, editStatus: edit.data?.status });
  const video = presenter.data?.videoUrl ?? null;
  const hover = useHoverVideo();
  const finalVideo = edit.data?.video ? engineUrl(edit.data.video) : null;
  const previewVideo = finalVideo ?? video;
  return (
    <article className="cf-work-row" onMouseEnter={hover.onMouseEnter} onMouseLeave={hover.onMouseLeave}>
      <div className="cf-work-thumb">
        {edit.data?.thumb && !previewVideo ? <img src={engineUrl(edit.data.thumb)} alt="" /> : null}
        {previewVideo ? (
          <video ref={hover.ref} src={previewVideo} poster={engineUrl(edit.data?.thumb)} muted loop playsInline preload="metadata" />
        ) : null}
        {!previewVideo && !edit.data?.thumb ? <IconVideo size={18} aria-hidden /> : null}
      </div>
      <div className="cf-work-main">
        <div className="cf-work-head">
          <strong className="cf-work-title">{project.title || script?.title || tx.untitled}</strong>
          <div className="cf-row-actions">
            <ConfirmDelete tx={tx} compact onConfirm={() => deleteProject(project.id)} />
          </div>
        </div>
        <ol className="cf-pipeline" aria-label={tx.worksTitle}>
          {STAGES.map((stage) => (
            <StageCell key={stage} stage={stage} state={stages[stage]} tx={tx} title={stage === "inspiration" ? project.inspirationTitle : undefined}>
              {stage === "script" && project.scriptId ? (
                <button type="button" className="autoedit-act" onClick={() => { setFactoryFocus({ scriptId: project.scriptId }); goToPage("scripts"); }}>
                  <IconFileText size={13} aria-hidden /> {tx.openScript}
                </button>
              ) : null}
              {stage === "presenter" ? (
                presenterId ? (
                  <button type="button" className="autoedit-act" onClick={() => goToPage("presenter")}>
                    <IconMic size={13} aria-hidden /> {tx.openPresenter}
                  </button>
                ) : script?.body.trim() ? (
                  <button type="button" className="autoedit-act" onClick={() => void presenterFromScript(script, projects)}>
                    <IconMic size={13} aria-hidden /> {tx.toPresenter}
                  </button>
                ) : null
              ) : null}
              {stage === "edit" ? (
                <EditActions project={project} job={edit.data} presenterVideo={stages.presenter === "done" ? video : null} tx={tx} />
              ) : null}
            </StageCell>
          ))}
        </ol>
        <ErrorNote error={presenter.error} tx={tx} />
      </div>
    </article>
  );
}

function StageCell({ stage, state, title, tx, children }: {
  stage: StageId;
  state: StageState;
  title?: string;
  tx: FactoryText;
  children?: ReactNode;
}) {
  return (
    <li className={`cf-stage ${state}`} title={title}>
      <span className="cf-stage-name">
        <span className="cf-stage-dot" aria-hidden />
        {tx.stages[stage]}
        <em>{tx.states[state]}</em>
      </span>
      {children ? <span className="cf-stage-actions">{children}</span> : null}
    </li>
  );
}

function EditActions({ project, job, presenterVideo, tx }: {
  project: ContentProject;
  job: JobSummary | null;
  presenterVideo: string | null;
  tx: FactoryText;
}) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [unsupported, setUnsupported] = useState(false);
  const [restartAsk, setRestartAsk] = useState(false);
  const [playing, setPlaying] = useState(false);
  const act = async (fn: () => Promise<void>) => {
    setBusy(true);
    setNote(null);
    try { await fn(); } catch (error) {
      setUnsupported(error instanceof EditHandoffError && error.kind === "unsupported");
      setNote(handoffErrorText(error, tx));
    } finally { setBusy(false); }
  };
  if (!project.editJobId) {
    if (!presenterVideo) return null;
    return (
      <>
        <button
          type="button"
          className="autoedit-act primary"
          disabled={busy}
          onClick={() => void act(async () => { await sendProjectToEdit(project.id, presenterVideo, project.title || project.id); })}
        >
          <IconSparkles size={13} aria-hidden /> {busy ? tx.sendingToEdit : tx.sendToEdit}
        </button>
        {unsupported ? (
          <button type="button" className="autoedit-act" onClick={() => openExternal(presenterVideo)}>
            <IconDownload size={13} aria-hidden /> {tx.downloadVideo}
          </button>
        ) : null}
        {note ? <span className="cf-note" role="alert">{note}</span> : null}
      </>
    );
  }
  if (!job) return null;
  if (job.status !== "done") {
    return job.status === "failed" ? (
      <button type="button" className="autoedit-act" onClick={() => goToPage("edit")}>{tx.openEdit}</button>
    ) : (
      <span className="cf-note">{Math.round(job.progress * 100)}% {job.stage}</span>
    );
  }
  return (
    <>
      {job.video ? (
        <>
          <button type="button" className="autoedit-act primary" onClick={() => setPlaying(true)}>
            <IconPlay size={13} aria-hidden /> {tx.play}
          </button>
          <button
            type="button"
            className="autoedit-act"
            disabled={busy}
            onClick={() => void act(async () => { await downloadJob(job.id); setNote(tx.downloaded); })}
          >
            <IconDownload size={13} aria-hidden /> {tx.download}
          </button>
        </>
      ) : null}
      <button
        type="button"
        className={`autoedit-act ${restartAsk ? "confirming" : ""}`}
        disabled={busy || !job.drafts.length}
        onClick={() =>
          void act(async () => {
            const result = await openJianying(job.id, restartAsk);
            setRestartAsk(Boolean(result.needsRestart));
            setNote(result.needsRestart ? tx.jianyingNeedsRestart : null);
          })
        }
      >
        <IconExternal size={13} aria-hidden /> {restartAsk ? tx.restartJianying : tx.openJianying}
      </button>
      {note ? <span className="cf-note" role="status">{note}</span> : null}
      {playing && job.video ? <PlayModal title={job.title} src={engineUrl(job.video) ?? ""} tx={tx} onClose={() => setPlaying(false)} /> : null}
    </>
  );
}

function PlayModal({ title, src, tx, onClose }: { title: string; src: string; tx: FactoryText; onClose: () => void }) {
  useEscape(onClose);
  return portalOverlay(
    <div className="autoedit-modal-backdrop" onClick={onClose} role="presentation">
      <div className="autoedit-player-modal" onClick={(event) => event.stopPropagation()} role="dialog" aria-label={title}>
        <button type="button" className="autoedit-modal-close" onClick={onClose} aria-label={tx.close}>
          <IconClose size={16} aria-hidden />
        </button>
        <video src={src} controls autoPlay />
        <strong>{title}</strong>
      </div>
    </div>,
  );
}
