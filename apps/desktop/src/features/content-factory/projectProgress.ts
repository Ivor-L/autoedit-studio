// Live progress of one project: polls its presenter job and its smart-edit job only while they
// run, and keeps the last seen states and media on the project so the list renders from cache.
import { useEffect, useState } from "react";
import { engineUrl, useEngine, type JobSummary } from "../autoedit/engine";
import { cloud } from "./cloud";
import { isFinished, jobState, pipelineStages, type StageId, type StageState } from "./contentModel";
import { autoSendToEdit } from "./flows";
import { usePolled } from "./shared";
import { patchProject, type ContentProject, type ScriptDraft } from "./store";

const PRESENTER_POLL_MS = 5000;
const EDIT_POLL_MS = 4000;

export interface ProjectProgress {
  stages: Record<StageId, StageState>;
  presenterProgress: number | null;
  presenterError: string | null;
  /** The presenter video once it is ready. */
  presenterVideo: string | null;
  presenterCover: string | null;
  edit: JobSummary | null;
  /** The finished cut once smart edit is done. */
  finalVideo: string | null;
  thumb: string | null;
  error: string | null;
}

/** `live`: poll even finished jobs once (the project page); cards trust the cached states. */
export function useProjectProgress(project: ContentProject, script: ScriptDraft | undefined, live = false): ProjectProgress {
  const presenterId = project.presenterJobId;
  const presenterCached = Boolean(project.presenterStatus && isFinished(project.presenterStatus));
  const [presenterPolling, setPresenterPolling] = useState(!presenterCached);
  const presenter = usePolled(
    presenterId && (live || !presenterCached) ? () => cloud.presenterJob(presenterId) : null,
    presenterPolling ? PRESENTER_POLL_MS : 0,
  );
  const presenterRunning = Boolean(presenter.data && !isFinished(presenter.data.status));
  if (presenter.data && presenterRunning !== presenterPolling) setPresenterPolling(presenterRunning);

  const editCached = Boolean(project.editStatus && isFinished(project.editStatus));
  const editPath = project.editJobId && (live || !editCached) ? `/api/jobs/${encodeURIComponent(project.editJobId)}` : null;
  const [editPolling, setEditPolling] = useState(!editCached);
  const edit = useEngine<JobSummary>(editPath, editPath && editPolling ? EDIT_POLL_MS : 0);
  const editRunning = Boolean(edit.data && !isFinished(edit.data.status));
  if (edit.data && editRunning !== editPolling) setEditPolling(editRunning);

  const presenterStatus = presenter.data?.status ?? project.presenterStatus;
  const presenterVideo = presenter.data ? presenter.data.videoUrl ?? null : project.presenterVideo ?? null;
  const presenterCover = presenter.data ? presenter.data.coverUrl ?? null : project.presenterCover ?? null;
  const editStatus = edit.data?.status ?? project.editStatus;
  const finalVideo = engineUrl(edit.data ? edit.data.video : project.editVideo) ?? null;
  const editThumb = engineUrl(edit.data ? edit.data.thumb : project.editThumb) ?? null;

  // Remember what was seen, so the list shows it next time without polling finished jobs.
  const id = project.id;
  const seenPresenter = presenter.data;
  useEffect(() => {
    if (!seenPresenter || project.presenterJobId !== seenPresenter.jobId) return;
    patchProject(id, {
      presenterStatus: seenPresenter.status,
      presenterVideo: seenPresenter.videoUrl ?? undefined,
      presenterCover: seenPresenter.coverUrl ?? undefined,
    });
  }, [id, project.presenterJobId, seenPresenter]);
  const seenEdit = edit.data;
  useEffect(() => {
    if (!seenEdit || project.editJobId !== seenEdit.id) return;
    patchProject(id, {
      editStatus: seenEdit.status,
      editVideo: seenEdit.video ? `http://127.0.0.1:47321${seenEdit.video}` : undefined,
      editThumb: seenEdit.thumb ? `http://127.0.0.1:47321${seenEdit.thumb}` : undefined,
    });
  }, [id, project.editJobId, seenEdit]);

  // 生成成片 chose the edit options already: the ready presenter video goes to smart edit by itself.
  const presenterDone = jobState(presenterStatus) === "done";
  useEffect(() => {
    if (presenterDone && presenterVideo) void autoSendToEdit(project, presenterVideo);
  }, [presenterDone, presenterVideo, project]);

  const progress = presenter.data?.progress;
  return {
    stages: pipelineStages({ project, script, presenterStatus, editStatus }),
    presenterProgress: typeof progress === "number" ? Math.round(progress) : null,
    presenterError: presenter.data?.error ?? null,
    presenterVideo,
    presenterCover,
    edit: edit.data,
    finalVideo,
    thumb: editThumb ?? presenterCover,
    error: presenter.error ?? null,
  };
}
