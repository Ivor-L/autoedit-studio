import type { UiMessage } from "@pi-desktop/shared";
import { currentFactory, patchProject, type WriteRequest } from "./store";

/** The requestId is model data. Only the actual local button-send user row owns adoption. */
export function ownsWriteReply(request: WriteRequest, messageId: string, sessionId: string, messages?: UiMessage[]): boolean {
  if (request.consumed || request.status === "failed" || request.beforeMessageIds?.includes(messageId)) return false;
  // Existing in-flight documents predate local send binding; retain their bounded recovery.
  if (!request.buttonOwned) return true;
  if (!messages || request.replyTo?.sessionId !== sessionId) return false;
  const index = messages.findIndex(item => item.id === messageId);
  if (index < 0) return false;
  const user = messages.slice(0, index).findLast(item => item.role === "user" && !item.parentToolCallId);
  return !!user && !user.sessionMessage && user.id === request.replyTo.userMessageId;
}

/** Ordinary discussion withdraws automatic mutation before any async send/steer admission. */
export function revokeWriteTurn(projectId: string): void {
  const project = currentFactory().projects.find(item => item.id === projectId);
  if (!project?.writeRequest) return;
  const script = currentFactory().scripts.find(item => item.id === project.scriptId);
  patchProject(projectId, { writeRequest: undefined, steps: project.steps?.map(step => step.stage === "topic" && step.status === "waiting" ? { ...step, status: project.topicBrief?.title.trim() || project.topic?.trim() || project.title.trim() ? "done" : "idle", summary: "" } : step.stage !== "script" ? step : {
    ...step, status: script?.body.trim() ? "done" : "idle", summary: "",
  }) });
}

/** Fence reentrant renders/reloads before invoking the public adoption callback. */
export function consumeWriteTurn(projectId: string, requestId: string, reply?: { sourceSessionId: string; sourceMessageId: string }): boolean {
  const project = currentFactory().projects.find(item => item.id === projectId), request = project?.writeRequest;
  if (!request || request.id !== requestId || request.status === "failed" || request.consumed) return false;
  patchProject(projectId, { writeRequest: { ...request, consumed: true, status: "failed", question: undefined },
    ...(reply ? { writeAdoptions: [...(project?.writeAdoptions ?? []), { requestId, sessionId: reply.sourceSessionId, messageId: reply.sourceMessageId }].slice(-100) } : {}) });
  return true;
}
