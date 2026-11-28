import { ENGINE } from "../autoedit/engine";
import { engineFetch } from "../autoedit/engine-client";

export const LOCAL_TRANSCRIPT_EVENT = "nexcut-local-transcript-completed";
export interface LocalTranscriptionState {
  version: 1;
  execution: "local";
  enabled: boolean;
  paused: boolean;
  model: { ready: boolean; preparing: boolean; backend: string; modelId: string; reason?: string };
  pendingCount: number; completedCount: number; failedCount: number;
  current: null | { id: string; stage: "downloading" | "transcribing" | "syncing" };
  errorCode?: string;
}
async function request(path = "", body?: unknown, signal?: AbortSignal): Promise<LocalTranscriptionState> {
  const response = await engineFetch(`${ENGINE}/api/transcriptions${path}`, {
    method: body === undefined ? "GET" : "POST", signal,
    ...(body !== undefined ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) throw Object.assign(new Error("Local transcription unavailable"), { status: response.status });
  const value: LocalTranscriptionState = await response.json();
  if (value?.version !== 1 || value.execution !== "local" || typeof value.paused !== "boolean" || !value.model
    || typeof value.model.ready !== "boolean" || typeof value.model.preparing !== "boolean"
    || ![value.pendingCount, value.completedCount, value.failedCount].every(number => Number.isSafeInteger(number) && number >= 0)
    || (value.current !== null && !["downloading", "transcribing", "syncing"].includes(value.current?.stage))) {
    throw new Error("Invalid local transcription status");
  }
  return value;
}
export const localTranscription = {
  status: (signal?: AbortSignal) => request("", undefined, signal),
};
export function transcriptStateLabel(status: string | undefined): "pending" | "processing" | "failed" | "complete" | "unavailable" {
  if (status === "local_pending") return "pending";
  if (status === "local_processing" || status === "local_claimed") return "processing";
  if (status === "local_failed") return "failed";
  if (status === "local_completed" || status === "completed" || status === "reused") return "complete";
  return "unavailable";
}
