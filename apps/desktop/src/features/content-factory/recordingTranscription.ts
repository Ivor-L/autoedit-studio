import { api } from "../../lib/api";
import { ENGINE } from "../autoedit/engine";
import { engineFetch } from "../autoedit/engine-client";
import { assertProfileScope, belongsToProfile, profileScope, profileScopeManaged } from "./profileScope";
import { currentFactory, flushFactory, patchProject, transactFactory } from "./store";
import { applyRecordedTranscript, type RecordingAsrProvenance } from "./WorkMedia";

export interface RecordingQuote { upload: string; execution: "cloud" | "local"; durationSeconds: number; maxDurationSeconds: number; credits: number; sufficient: boolean }
export interface RecordingTranscript { durationSeconds?: number; id: string; status: "queued" | "running" | "completed" | "failed" | "needs_confirmation"; upload: string; text?: string; provenance: RecordingAsrProvenance; error?: string }
async function request<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await engineFetch(`${ENGINE}/api/recordings${path}`, { method: body === undefined ? "GET" : "POST", signal,
    ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }) });
  const value = await response.json();
  if (!response.ok) throw Object.assign(new Error(typeof value.error === "string" ? value.error : `Recording transcription unavailable (${response.status})`), { status: response.status });
  return value as T;
}
export async function quoteRecording(upload: string, signal?: AbortSignal): Promise<RecordingQuote> {
  const quote = await request<RecordingQuote>("/quote", { upload }, signal);
  if (quote.upload !== upload || !["cloud", "local"].includes(quote.execution) || !Number.isFinite(quote.credits) || quote.credits < 0
    || !Number.isFinite(quote.durationSeconds) || quote.durationSeconds <= 0 || typeof quote.sufficient !== "boolean") throw new Error("Invalid recording quote");
  return quote;
}
function validateResult(result: RecordingTranscript, upload: string): void {
  if (!result || !/^[A-Za-z0-9_-]{1,200}$/.test(result.id) || result.upload !== upload || !["queued", "running", "completed", "failed", "needs_confirmation"].includes(result.status)
    || result.provenance?.kind !== "asr" || result.provenance.upload !== upload || result.provenance.jobId !== result.id
    || result.status === "completed" && (typeof result.text !== "string" || !result.text.trim() || result.text.length > 200_000)) throw new Error("Invalid recording transcript provenance");
}
const pending = new Map<string, Promise<RecordingTranscript>>();
export function transcribeWorkRecording(projectId: string, accountId: string, current: () => boolean): Promise<RecordingTranscript> {
  const key = `${accountId}:${projectId}`, known = pending.get(key); if (known) return known;
  const task = (async () => {
    const scope = profileScope(), project = currentFactory().projects.find(item => item.id === projectId), recording = project?.recordedVideo;
    const account = await api.nexcutAccountStatus(); assertProfileScope(scope);
    if (!current() || !project || !recording || !account.loggedIn || account.user?.id !== accountId || recording.accountId !== accountId
      || profileScopeManaged() && !belongsToProfile(project, scope)) throw new DOMException("Recording context changed", "AbortError");
    const operationId = recording.transcriptionOperationId ?? crypto.randomUUID();
    // Stable admission is saved BEFORE POST; a lost acknowledgement reuses it, never a new charge.
    patchProject(projectId, { recordedVideo: { ...recording, transcriptionOperationId: operationId, scriptAtSubmit: recording.scriptAtSubmit ?? currentFactory().scripts.find(item => item.id === project.scriptId)?.body ?? "" } });
    await flushFactory(); assertProfileScope(scope); if (!current()) throw new DOMException("Recording context changed", "AbortError");
    const result = await request<RecordingTranscript>("/transcriptions", { upload: recording.upload, operationId, confirmed: true });
    assertProfileScope(scope); if (!current()) throw new DOMException("Recording context changed", "AbortError");
    validateResult(result, recording.upload);
    const latest = currentFactory().projects.find(item => item.id === projectId)?.recordedVideo;
    if (latest?.upload !== recording.upload) throw new DOMException("Recording changed", "AbortError");
    patchProject(projectId, { recordedVideo: { ...latest, transcriptJobId: result.id, transcriptionStatus: result.status } });
    return result;
  })();
  pending.set(key, task); void task.finally(() => { if (pending.get(key) === task) pending.delete(key); }).catch(() => {}); return task;
}
export async function observeWorkRecording(projectId: string, jobId: string, current: () => boolean): Promise<RecordingTranscript | null> {
  const scope = profileScope(), project = currentFactory().projects.find(item => item.id === projectId), recording = project?.recordedVideo;
  if (!recording || recording.transcriptJobId !== jobId || !current()) return null;
  const result = await request<RecordingTranscript>(`/transcriptions/${encodeURIComponent(jobId)}`); assertProfileScope(scope);
  if (!current()) return null; validateResult(result, recording.upload);
  const latest = currentFactory().projects.find(item => item.id === projectId)?.recordedVideo;
  if (!latest || latest.upload !== recording.upload || latest.transcriptJobId !== jobId) return null;
  if (result.status !== latest.transcriptionStatus) patchProject(projectId, { recordedVideo: { ...latest, transcriptionStatus: result.status } });
  if (result.status === "completed") {
    const seconds = result.durationSeconds;
    const rate = typeof seconds === "number" && Number.isFinite(seconds) && seconds > 0 && seconds <= 300 ? Array.from(result.text!.replace(/\s/g, "")).length / seconds : NaN;
    if (rate >= 1 && rate <= 15) patchProject(projectId, { recordedVideo: { ...latest, transcriptionStatus: result.status, measuredCharsPerSecond: Math.round(rate * 100) / 100 } });
    transactFactory(state => applyRecordedTranscript(state, projectId, jobId, result.text!, new Date().toISOString(), result.provenance));
  }
  return result;
}
