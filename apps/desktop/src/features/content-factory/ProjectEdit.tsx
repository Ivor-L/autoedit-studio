// The edit step of a project: send the presenter video to smart edit, follow it, then play,
// download, or open the cut in 剪映.
import { useState } from "react";
import { IconClose, IconDownload, IconExternal, IconPlay, IconSparkles } from "../../components/icons";
import { portalOverlay } from "../../components/ui";
import { downloadJob, engineUrl, openJianying, useEscape, type JobSummary } from "../autoedit/engine";
import { handoffErrorText, openExternal } from "./FactoryParts";
import { EditHandoffError, sendProjectToEdit } from "./flows";
import { goToPage } from "./shared";
import type { ContentProject } from "./store";
import type { FactoryText } from "./text";

export function EditActions({ project, job, presenterVideo, tx }: {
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
      <>
        {presenterVideo ? (
          <button
            type="button"
            className="autoedit-act primary"
            disabled={busy}
            onClick={() => void act(async () => { await sendProjectToEdit(project.id, presenterVideo, project.title || project.id); })}
          >
            <IconSparkles size={13} aria-hidden /> {busy ? tx.sendingToEdit : tx.redoEdit}
          </button>
        ) : null}
        <button type="button" className="autoedit-act" onClick={() => goToPage("edit")}>{tx.openEdit}</button>
        {note ? <span className="cf-note" role="alert">{note}</span> : null}
      </>
    ) : (
      <span className="cf-note" role="status">{Math.round(job.progress * 100)}% {job.stage}</span>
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

export function PlayModal({ title, src, tx, onClose }: { title: string; src: string; tx: FactoryText; onClose: () => void }) {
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
