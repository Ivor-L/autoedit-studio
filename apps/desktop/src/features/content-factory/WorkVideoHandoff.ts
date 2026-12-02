import { api } from "../../lib/api";
import { createProject, openProject } from "./flows";
import { currentFactory, patchProject } from "./store";
import { assertProfileScope, belongsToProfile } from "./profileScope";
import { registerIterationVideoHandoff, type IterationVideoInput } from "./iterationVideo";
import { recordWorkStep } from "./WorkModel";

const admissions = new Map<string, Promise<string>>();

export function validRecordingUpload(value: unknown): value is string {
  return typeof value === "string" && value.length <= 4096 && /^assets\/uploads\//.test(value)
    && value.split("/").every(part => Boolean(part) && !part.startsWith(".") && !/[\\%?#\x00-\x20]/.test(part));
}

/** No upload, transcription or model call here; the shared registry already uploaded the file. */
export function handoffIterationRecording(input: IterationVideoInput): Promise<string> {
  assertProfileScope(input.scope);
  if (!input.scope.accountId || !input.scope.profileId || !validRecordingUpload(input.upload) || typeof input.filename !== "string" || input.filename.length > 1000) {
    return Promise.reject(new Error("A valid recording, account and creator profile are required"));
  }
  const key = JSON.stringify([input.scope.accountId, input.scope.profileId, input.scope.epoch, input.upload]);
  const pending = admissions.get(key);
  if (pending) return pending;
  const request = (async () => {
    const account = await api.nexcutAccountStatus();
    assertProfileScope(input.scope);
    if (!account.loggedIn || account.user?.id !== input.scope.accountId) throw new DOMException("Account changed", "AbortError");
    const existing = currentFactory().projects.find(project => belongsToProfile(project, input.scope)
      && project.recordedVideo?.accountId === input.scope.accountId && project.recordedVideo.upload === input.upload);
    if (existing) { patchProject(existing.id, { activeStage: "presenter", presenterMode: "recorded" }); openProject(existing.id); return existing.id; }
    // An empty script stays empty: a filename or the director's storyboard is not a transcript.
    const id = await createProject();
    assertProfileScope(input.scope);
    const title = input.filename.replace(/^.*[\\/]/, "").replace(/\.[^.]+$/, "").trim().slice(0, 160) || input.filename.slice(0, 160);
    patchProject(id, { title, accountId: input.scope.accountId!, profileId: input.scope.profileId!,
      activeStage: "presenter", presenterMode: "recorded", scriptSkipped: true, startWriting: false,
      autoEdit: false, editChoices: undefined, recordedVideo: { upload: input.upload, name: input.filename, accountId: input.scope.accountId! } });
    recordWorkStep(id, "presenter", "done", input.filename, input.upload);
    assertProfileScope(input.scope);
    openProject(id);
    return id;
  })();
  admissions.set(key, request);
  void request.finally(() => { if (admissions.get(key) === request) admissions.delete(key); }).catch(() => {});
  return request;
}

/** Mount once at the factory/shell lifetime, not once for every upload button. */
export function registerWorkVideoHandoff(): () => void {
  return registerIterationVideoHandoff(async input => { await handoffIterationRecording(input); });
}
