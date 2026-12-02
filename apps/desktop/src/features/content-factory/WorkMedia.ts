import { preserveScriptBody } from "./scriptBodyHistory";
import { api } from "../../lib/api";
import { createJob, uploadVideo } from "../autoedit/engine";
import { editRequest, type EditChoices } from "../autoedit/EditOptions";
import { assertProfileScope, belongsToProfile, profileScope, profileScopeManaged } from "./profileScope";
import { currentFactory, patchProject, transactFactory, type FactoryState } from "./store";

export interface RecordingAsrProvenance { kind: "asr"; upload: string; jobId: string }
/** Future supported ASR adapter must supply provenance; storyboard/plan text is never sufficient. */
export function applyRecordedTranscript(state: FactoryState, projectId: string, jobId: string, body: string, at: string, provenance?: RecordingAsrProvenance): FactoryState {
  const project = state.projects.find(item => item.id === projectId);
  if (provenance?.kind !== "asr" || provenance.jobId !== jobId || provenance.upload !== project?.recordedVideo?.upload) return state;
  if (!project?.recordedVideo || project.recordedVideo.transcriptJobId !== jobId || project.recordedVideo.transcriptImported || !body.trim()) return state;
  const draft = state.scripts.find(item => item.id === project.scriptId);
  if (!draft) return state;
  const adopt = !draft.body.trim() || draft.body === project.recordedVideo.scriptAtSubmit;
  const version = { title: draft.title || project.title, script: body.trim(), provenance };
  return { ...state, scripts: state.scripts.map(item => item.id !== draft.id ? item : preserveScriptBody(item, { ...item, ...(adopt ? { body: version.script, mode: "own" as const, adoptedAiDraft: undefined, recordingProvenance: provenance } : {}), versions: [...(item.versions ?? []), version].slice(-12), updatedAt: at })),
    projects: state.projects.map(item => item.id !== projectId ? item : { ...item, scriptSkipped: false, recordedVideo: { ...project.recordedVideo!, transcriptImported: true },
      steps: [...(item.steps ?? []).filter(step => step.stage !== "script"), { stage: "script", status: "done", summary: "Recording ASR transcript", outputRef: jobId, at }] }) };
}

export async function uploadWorkRecording(projectId: string, file: File, accountId: string, current: () => boolean, onProgress: (ratio: number) => void): Promise<void> {
  const scope = profileScope();
  const account = await api.nexcutAccountStatus();
  assertProfileScope(scope);
  const project = currentFactory().projects.find(item => item.id === projectId);
  if (!project || profileScopeManaged() && !belongsToProfile(project, scope) || !current() || !account.loggedIn || account.user?.id !== accountId) throw new Error("Recording upload expired");
  if (!file.size || file.size > 4 * 1024 ** 3 || !file.type.startsWith("video/")) throw new Error("Choose a video under 4 GB");
  const upload = await uploadVideo(file, onProgress);
  assertProfileScope(scope);
  if (!current()) return;
  patchProject(projectId, { presenterMode: "recorded", autoEdit: false, editChoices: undefined, presenterJobId: undefined, presenterStatus: undefined, presenterVideo: undefined, presenterCover: undefined, recordedVideo: { upload, name: file.name, accountId }, editJobId: undefined, editStatus: undefined, editVideo: undefined, editSkipped: false });
}

/** Called only by the App's quoted consent button, never by an agent response. */
export async function editWorkRecording(projectId: string, choices: EditChoices, accountId: string, current: () => boolean): Promise<void> {
  const project = currentFactory().projects.find(item => item.id === projectId);
  const recording = project?.recordedVideo;
  const scope = profileScope();
  const account = await api.nexcutAccountStatus();
  assertProfileScope(scope);
  if (!project || profileScopeManaged() && !belongsToProfile(project, scope)) throw new DOMException("Context changed", "AbortError");
  if (!recording || !current() || !account.loggedIn || account.user?.id !== accountId || recording.accountId !== accountId) throw new Error("Recording confirmation expired");
  const job = await createJob({ upload: recording.upload, title: project.title, ...editRequest(choices) });
  assertProfileScope(scope);
  if (!current()) return;
  patchProject(projectId, { editJobId: job.id, editStatus: job.status, editSkipped: false, recordedVideo: { ...recording } });
}
