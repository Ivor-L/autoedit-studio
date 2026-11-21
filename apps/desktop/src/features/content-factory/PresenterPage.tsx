// 口播: digital-human presenter jobs. Cards play their video on hover; a new job is
// submitted from the top-right modal (opened automatically when a script is handed over).
import { useEffect, useState } from "react";
import { Button } from "../../components/ui";
import { IconDownload, IconPlus, IconSparkles, IconVideo } from "../../components/icons";
import { SkeletonGrid } from "../autoedit/Skeleton";
import { cloud, type PresenterJob } from "./cloud";
import { isFinished, jobState, shortTime } from "./contentModel";
import { ErrorNote, PageHead, StateChip, handoffErrorText, openExternal, useHoverVideo } from "./FactoryParts";
import { projectForPresenterJob, sendProjectToEdit } from "./flows";
import { PresenterModal } from "./PresenterModal";
import { goToPage, usePolled } from "./shared";
import { takeFactoryFocus, useFactory, type ContentProject } from "./store";
import { useFactoryText, type FactoryText } from "./text";

const POLL_MS = 5000;

interface ModalSeed {
  script: string;
  projectId?: string;
  avatarId?: string;
}

export function PresenterPage() {
  const tx = useFactoryText();
  const { state, focus } = useFactory();
  const [unfinished, setUnfinished] = useState(false);
  const jobs = usePolled(() => cloud.listPresenterJobs(), unfinished ? POLL_MS : 0, "presenter-jobs");
  useEffect(() => {
    setUnfinished((jobs.data ?? []).some((job) => !isFinished(job.status)));
  }, [jobs.data]);
  const [seed, setSeed] = useState<ModalSeed | null>(null);
  // Handed over from 文案 (做口播) or 数字人形象 (做口播): open the form prefilled, once.
  const handedOver = focus.presenterScript !== undefined || focus.avatarId !== undefined;
  useEffect(() => {
    if (!handedOver) return;
    const taken = takeFactoryFocus();
    setSeed({ script: taken.presenterScript ?? "", projectId: taken.presenterProjectId, avatarId: taken.avatarId });
  }, [handedOver]);
  const modalSeed: ModalSeed | null = handedOver
    ? { script: focus.presenterScript ?? "", projectId: focus.presenterProjectId, avatarId: focus.avatarId }
    : seed;
  const list = jobs.data ?? [];
  return (
    <div className="route-scroll">
      <div className="page-frame autoedit-frame-wide">
        <PageHead title={tx.presenterTitle}>
          <Button variant="primary" onClick={() => setSeed({ script: "" })}>
            <IconPlus size={14} aria-hidden /> {tx.newPresenter}
          </Button>
        </PageHead>
        <ErrorNote error={jobs.error} tx={tx} />
        {jobs.loading ? <SkeletonGrid count={8} gridClass="cf-video-grid" cardClass="cf-skel-video" /> : null}
        {jobs.data && list.length === 0 ? <p className="dest-row-meta cf-empty">{tx.presenterEmpty}</p> : null}
        <div className="cf-video-grid">
          {list.map((job) => (
            <PresenterCard key={job.jobId} job={job} projects={state.projects} tx={tx} />
          ))}
        </div>
      </div>
      {modalSeed ? (
        <PresenterModal
          tx={tx}
          initialScript={modalSeed.script}
          initialAvatarId={modalSeed.avatarId}
          projectId={modalSeed.projectId}
          onClose={() => setSeed(null)}
          onSubmitted={() => {
            setSeed(null);
            void jobs.reload();
          }}
        />
      ) : null}
    </div>
  );
}

function PresenterCard({ job, projects, tx }: { job: PresenterJob; projects: readonly ContentProject[]; tx: FactoryText }) {
  const hover = useHoverVideo();
  const state = jobState(job.status);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const linked = projects.find((item) => item.presenterJobId === job.jobId);
  const title = linked?.title || shortTime(job.createdAt) || tx.untitled;
  const send = async () => {
    if (!job.videoUrl) return;
    setBusy(true);
    setError(null);
    try {
      const projectId = await projectForPresenterJob(job.jobId, title, projects);
      await sendProjectToEdit(projectId, job.videoUrl, title);
      goToPage("works");
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  };
  return (
    <article className={`autoedit-job cf-video-card ${state}`} onMouseEnter={hover.onMouseEnter} onMouseLeave={hover.onMouseLeave}>
      <div className="autoedit-job-thumb">
        {job.videoUrl ? (
          <video ref={hover.ref} src={job.videoUrl} poster={job.coverUrl ?? undefined} muted loop playsInline preload="metadata" />
        ) : job.coverUrl ? (
          <img src={job.coverUrl} alt="" />
        ) : (
          <IconVideo size={22} aria-hidden />
        )}
        <StateChip state={state} tx={tx} />
        {state === "running" && typeof job.progress === "number" ? (
          <span className="autoedit-job-dur">{Math.round(job.progress <= 1 ? job.progress * 100 : job.progress)}%</span>
        ) : null}
        {state === "done" && job.videoUrl ? (
          <div className="autoedit-job-actions">
            <button type="button" className="autoedit-act" onClick={() => openExternal(job.videoUrl)}>
              <IconDownload size={14} aria-hidden /> {tx.download}
            </button>
            <button type="button" className="autoedit-act primary" disabled={busy || Boolean(linked?.editJobId)} onClick={() => void send()}>
              <IconSparkles size={14} aria-hidden /> {busy ? tx.sendingToEdit : tx.sendToEdit}
            </button>
            {error ? (
              <span className="autoedit-act-note" role="alert">{handoffErrorText(error, tx)}</span>
            ) : null}
          </div>
        ) : null}
      </div>
      <div className="autoedit-job-body">
        <strong className="autoedit-job-title">{title}</strong>
        {state === "failed" && job.error ? <ErrorNote error={job.error} tx={tx} className="cf-card-error" /> : null}
      </div>
    </article>
  );
}
