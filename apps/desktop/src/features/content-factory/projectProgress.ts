// Live progress of one project: polls its presenter job and its smart-edit job only while they
// run, and keeps the last seen states and media on the project so the list renders from cache.
import { useEffect, useState } from "react";
import { useCreatorAccount } from "../creator/useCreatorAccount";
import { useCreatorObservationAccount, useCreatorJobStatus, useObserveCreatorJob } from "../creator/jobStatus";
import { engineUrl, useEngine, type JobSummary } from "../autoedit/engine";
import { cloud } from "./cloud";
import { useScriptActivity } from "./scriptActivity";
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
  const scriptRunning = useScriptActivity(script?.id);
  const accountId = useCreatorAccount(), observing = useCreatorObservationAccount();
  const owned = Boolean(accountId && (!project.artifactAccountId || project.artifactAccountId === accountId) && (!project.calendarAccountId || project.calendarAccountId === accountId));
  const shared = owned && observing === accountId;
  useObserveCreatorJob(owned ? accountId : null, project.presenterJobId ? { kind: "presenter", id: project.presenterJobId, title: project.title, target: { kind: "work", projectId: project.id }, initialStatus: project.presenterStatus } : null);
  useObserveCreatorJob(owned ? accountId : null, project.editJobId ? { kind: "edit", id: project.editJobId, title: project.title, target: { kind: "work", projectId: project.id }, initialStatus: project.editStatus } : null);
  const observedPresenter = useCreatorJobStatus(accountId, "presenter", project.presenterJobId);
  const observedEdit = useCreatorJobStatus(accountId, "edit", project.editJobId);
  const presenterId = project.presenterJobId;
  const presenterCached = Boolean(project.presenterStatus && isFinished(project.presenterStatus));
  const [presenterPolling, setPresenterPolling] = useState(!presenterCached);
  const presenter = usePolled(
    owned && !shared && presenterId && (live || !presenterCached) ? () => cloud.presenterJob(presenterId) : null,
    presenterPolling ? PRESENTER_POLL_MS : 0,
  );
  const presenterRunning = Boolean(presenter.data && !isFinished(presenter.data.status));
  if (presenter.data && presenterRunning !== presenterPolling) setPresenterPolling(presenterRunning);

  const editCached = Boolean(project.editStatus && isFinished(project.editStatus));
  const editPath = owned && !shared && project.editJobId && (live || !editCached) ? `/api/jobs/${encodeURIComponent(project.editJobId)}` : null;
  const [editPolling, setEditPolling] = useState(!editCached);
  const edit = useEngine<JobSummary>(editPath, editPath && editPolling ? EDIT_POLL_MS : 0);
  const editRunning = Boolean(edit.data && !isFinished(edit.data.status));
  if (edit.data && editRunning !== editPolling) setEditPolling(editRunning);

  const presenterData = !owned ? null : shared ? observedPresenter?.data : presenter.data?.jobId === presenterId ? presenter.data : null;
  const editData = !owned ? null : shared ? observedEdit?.data : edit.data?.id === project.editJobId ? edit.data : null;
  const presenterStatus = presenterData?.status ?? project.presenterStatus;
  const presenterVideo = presenterData ? presenterData.videoUrl ?? null : project.presenterVideo ?? null;
  const presenterCover = presenterData ? presenterData.coverUrl ?? null : project.presenterCover ?? null;
  const editStatus = editData?.status ?? project.editStatus;
  const finalVideo = engineUrl(editData ? editData.video : project.editVideo) ?? null;
  const editThumb = engineUrl(editData ? editData.thumb : project.editThumb) ?? null;

  // Remember what was seen, so the list shows it next time without polling finished jobs.
  const id = project.id;
  const seenPresenter = presenterData;
  useEffect(() => {
    if (!seenPresenter || project.presenterJobId !== seenPresenter.jobId) return;
    patchProject(id, {
      presenterStatus: seenPresenter.status,
      presenterVideo: seenPresenter.videoUrl ?? undefined,
      presenterCover: seenPresenter.coverUrl ?? undefined,
    });
  }, [id, project.presenterJobId, seenPresenter]);
  const seenEdit = editData;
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
    if (owned && presenterDone && presenterVideo) void autoSendToEdit(project, presenterVideo);
  }, [owned, presenterDone, presenterVideo, project]);

  const progress = presenterData?.progress;
  return {
    stages: pipelineStages({ project, script, scriptRunning, presenterStatus, editStatus }),
    presenterProgress: typeof progress === "number" ? Math.round(progress) : null,
    presenterError: presenterData?.error ?? null,
    presenterVideo,
    presenterCover,
    edit: editData ?? null,
    finalVideo,
    thumb: editThumb ?? presenterCover,
    error: presenter.error ?? null,
  };
}
