import { useTranslation } from "react-i18next";
import { creatorError } from "../creator/errors";
import { Button, GenerationOverlay, Panel } from "../../components/ui";
import { IconDownload } from "../../components/icons";
import type { EditChoices } from "../autoedit/EditOptions";
import { ErrorNote, openExternal } from "./FactoryParts";
import { EditActions } from "./ProjectEdit";
import type { ProjectProgress } from "./projectProgress";
import type { ContentProject } from "./store";
import type { FactoryText } from "./text";

/** Unknown progress stays indeterminate; percentages come only from finite server values. */
export function outputPercent(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? Math.round(Math.max(0, Math.min(100, value))) : null;
}

/** What the presenter and edit outputs show right now, shared by the stage cards and the legacy stack. */
export function outputState(project: ContentProject, progress: ProjectProgress, tx: FactoryText) {
  const { stages, edit: job } = progress;
  const handingOff = stages.presenter === "done" && Boolean(project.editChoices) && project.autoEdit !== false && !project.editJobId && !project.editHandoffError;
  const editPending = stages.edit === "running" || handingOff;
  const editFailure = stages.edit === "failed" ? job?.error || tx.states.failed : undefined;
  const presenterFailure = stages.presenter === "failed" ? progress.presenterError || tx.states.failed : undefined;
  const presenterVideo = stages.presenter === "running" || presenterFailure ? undefined : progress.presenterVideo ?? undefined;
  const finalVideo = editPending || editFailure ? undefined : progress.finalVideo ?? undefined;
  const editState = editFailure ? "failed" as const : editPending ? "running" as const : stages.edit;
  return { handingOff, editPending, editFailure, presenterFailure, presenterVideo, finalVideo, editState,
    showActions: stages.presenter === "done" && !handingOff && stages.edit !== "running" };
}

function percentText(tx: FactoryText, value: number | null | undefined) {
  const p = outputPercent(value);
  return p === null ? "" : ` ${tx.progress(p)}`;
}

/** The presenter video: generation flow, playback and download. `heading` adds its own title row. */
export function PresenterOutput({ project, progress, tx, heading = false }: {
  project: ContentProject; progress: ProjectProgress; tx: FactoryText; heading?: boolean;
}) {
  const { i18n } = useTranslation();
  const { stages } = progress;
  const { presenterFailure, presenterVideo } = outputState(project, progress, tx);
  const label = `${tx.makingPresenter}${percentText(tx, progress.presenterProgress)}`;
  return <section data-output="presenter" aria-label={tx.presenterVideoTitle}>
    {heading ? <header className="cf-output-heading"><strong>{tx.presenterVideoTitle}</strong><span>{tx.states[stages.presenter]}</span></header> : null}
    <div className="cf-output-frame cf-video-slot">
      <GenerationOverlay seed={`${project.id}:presenter:${project.presenterJobId ?? "idle"}`} pending={stages.presenter === "running"}
        mediaSrc={presenterVideo} label={presenterVideo ? tx.loadingVideo : label} failure={presenterFailure ? creatorError(presenterFailure, i18n.language).summary : undefined} failureLabel={tx.videoLoadFailed}>
        {presenterVideo ? <video key={presenterVideo} src={presenterVideo} poster={progress.presenterCover ?? undefined} aria-label={tx.presenterVideoTitle} controls playsInline preload="auto" /> : null}
      </GenerationOverlay>
    </div>
    {presenterVideo ? <div className="cf-step-actions"><Button size="sm" data-action="download-presenter" onClick={() => openExternal(presenterVideo)}><IconDownload size={13} aria-hidden />{tx.downloadVideo}</Button></div> : null}
    <ErrorNote error={presenterFailure || progress.error} tx={tx} />
  </section>;
}

/** The edited cut: progress, playback, and the play/download/剪映/retry actions. */
export function EditOutput({ project, progress, choices, tx, heading = false }: {
  project: ContentProject; progress: ProjectProgress; choices: EditChoices; tx: FactoryText; heading?: boolean;
}) {
  const { i18n } = useTranslation();
  const { edit: job } = progress;
  const { handingOff, editPending, editFailure, finalVideo, editState, showActions } = outputState(project, progress, tx);
  const label = handingOff ? tx.preparingEdit : `${tx.editingCut}${percentText(tx, job ? job.progress * 100 : null)}`;
  return <section data-output="edit" aria-label={tx.editedVideoTitle}>
    {heading ? <header className="cf-output-heading"><strong>{tx.editedVideoTitle}</strong><span>{tx.states[editState]}</span></header> : null}
    <div className="cf-output-frame cf-video-slot">
      <GenerationOverlay seed={`${project.id}:edit:${project.editJobId ?? "idle"}`} pending={editPending}
        mediaSrc={finalVideo} label={finalVideo ? tx.loadingVideo : label} failure={editFailure ? creatorError(editFailure, i18n.language).summary : undefined} failureLabel={tx.videoLoadFailed}>
        {finalVideo ? <video key={finalVideo} src={finalVideo} poster={job?.thumb ? progress.thumb ?? undefined : undefined} aria-label={tx.editedVideoTitle} controls playsInline preload="auto" /> : null}
      </GenerationOverlay>
    </div>
    <ErrorNote error={editFailure} tx={tx} />
    {showActions ? <div className="cf-step-actions"><EditActions key={project.editHandoffError ?? ""} project={project} job={job} presenterVideo={progress.presenterVideo} choices={choices} tx={tx} /></div> : null}
  </section>;
}

/** Both outputs stacked in their own panels (kept for surfaces outside the Work page). */
export function ProjectVideoOutputs({ project, progress, choices, tx }: {
  project: ContentProject; progress: ProjectProgress; choices: EditChoices; tx: FactoryText;
}) {
  const { editState } = outputState(project, progress, tx);
  return <div className="cf-output-stack">
    <Panel className={`cf-output-panel ${progress.stages.presenter}`}>
      <PresenterOutput project={project} progress={progress} tx={tx} heading />
    </Panel>
    <Panel className={`cf-output-panel ${editState}`}>
      <EditOutput project={project} progress={progress} choices={choices} tx={tx} heading />
    </Panel>
  </div>;
}
