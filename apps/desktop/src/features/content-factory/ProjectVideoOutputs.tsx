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

export function ProjectVideoOutputs({ project, progress, choices, tx }: {
  project: ContentProject; progress: ProjectProgress; choices: EditChoices; tx: FactoryText;
}) {
  const { i18n } = useTranslation();
  const { stages, edit: job } = progress;
  const handingOff = stages.presenter === "done" && Boolean(project.editChoices) && !project.editJobId && !project.editHandoffError;
  const editPending = stages.edit === "running" || handingOff;
  const editFailure = stages.edit === "failed" ? job?.error || tx.states.failed : undefined;
  const presenterFailure = stages.presenter === "failed" ? progress.presenterError || tx.states.failed : undefined;
  const presenterVideo = stages.presenter === "running" || presenterFailure ? undefined : progress.presenterVideo ?? undefined;
  const finalVideo = editPending || editFailure ? undefined : progress.finalVideo ?? undefined;
  const percent = (value: number | null | undefined) => { const p = outputPercent(value); return p === null ? "" : ` ${tx.progress(p)}`; };
  const presenterLabel = `${tx.makingPresenter}${percent(progress.presenterProgress)}`;
  const editLabel = handingOff ? tx.preparingEdit : `${tx.editingCut}${percent(job ? job.progress * 100 : null)}`;
  const showActions = stages.presenter === "done" && !handingOff && stages.edit !== "running";
  return <div className="cf-output-stack">
    <Panel className={`cf-output-panel ${stages.presenter}`}>
      <section data-output="presenter" aria-label={tx.presenterVideoTitle}>
        <header className="cf-output-heading"><strong>{tx.presenterVideoTitle}</strong><span>{tx.states[stages.presenter]}</span></header>
        <div className="cf-output-frame cf-video-slot">
          <GenerationOverlay seed={`${project.id}:presenter:${project.presenterJobId ?? "idle"}`} pending={stages.presenter === "running"}
            mediaSrc={presenterVideo} label={presenterVideo ? tx.loadingVideo : presenterLabel} failure={presenterFailure ? creatorError(presenterFailure, i18n.language).summary : undefined} failureLabel={tx.videoLoadFailed}>
            {presenterVideo ? <video key={presenterVideo} src={presenterVideo} poster={progress.presenterCover ?? undefined} aria-label={tx.presenterVideoTitle} controls playsInline preload="auto" /> : null}
          </GenerationOverlay>
        </div>
        {presenterVideo ? <div className="cf-step-actions"><Button size="sm" data-action="download-presenter" onClick={() => openExternal(presenterVideo)}><IconDownload size={13} aria-hidden />{tx.downloadVideo}</Button></div> : null}
        <ErrorNote error={presenterFailure || progress.error} tx={tx} />
      </section>
    </Panel>
    <Panel className={`cf-output-panel ${editFailure ? "failed" : editPending ? "running" : stages.edit}`}>
      <section data-output="edit" aria-label={tx.editedVideoTitle}>
        <header className="cf-output-heading"><strong>{tx.editedVideoTitle}</strong><span>{tx.states[editPending ? "running" : stages.edit]}</span></header>
        <div className="cf-output-frame cf-video-slot">
          <GenerationOverlay seed={`${project.id}:edit:${project.editJobId ?? "idle"}`} pending={editPending}
            mediaSrc={finalVideo} label={finalVideo ? tx.loadingVideo : editLabel} failure={editFailure ? creatorError(editFailure, i18n.language).summary : undefined} failureLabel={tx.videoLoadFailed}>
            {finalVideo ? <video key={finalVideo} src={finalVideo} poster={job?.thumb ? progress.thumb ?? undefined : undefined} aria-label={tx.editedVideoTitle} controls playsInline preload="auto" /> : null}
          </GenerationOverlay>
        </div>
        <ErrorNote error={editFailure} tx={tx} />
        {showActions ? <div className="cf-step-actions"><EditActions key={project.editHandoffError ?? ""} project={project} job={job} presenterVideo={progress.presenterVideo} choices={choices} tx={tx} /></div> : null}
      </section>
    </Panel>
  </div>;
}
