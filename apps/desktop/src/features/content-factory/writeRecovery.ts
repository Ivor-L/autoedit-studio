import type { UiMessage } from "@pi-desktop/shared";
import type { ContentProject, ScriptDraft, WriteRequest } from "./store";
import { ownsWriteReply } from "./writeTurn";
import { parseProjectAgentRevision } from "./projectAgent.ts";

export const WRITE_INACTIVITY_MS = 15 * 60 * 1000;
export type WriteRecoveryDecision = { kind: "none" } | { kind: "fail"; reason: "timeout" | "format" | "aborted" } | { kind: "repair"; messageIds: string[] };
/** Pure completed-turn/clock decision. No dispatch or persistence is hidden here. */
export function decideWriteRecovery(request: WriteRequest, messages: UiMessage[], running: boolean, now: number, lastOutputAt: number): WriteRecoveryDecision {
  if (request.status === "failed" || request.consumed) return { kind: "none" };
  const before = new Set(request.beforeMessageIds ?? []);
  const started = Date.parse(request.requestedAt);
  const fresh = messages.filter(item => item.role === "assistant" && !item.parentToolCallId && !item.toolName && !item.toolCallId && !before.has(item.id)
    && ownsWriteReply(request, item.id, request.replyTo?.sessionId ?? "", messages)
    && (request.beforeMessageIds !== undefined || Number.isFinite(Date.parse(item.createdAt)) && Date.parse(item.createdAt) >= started));
  if (!running && fresh.some(item => parseProjectAgentRevision(item, "recovery", false)?.requestId === request.id && !request.handledMessageIds?.includes(item.id))) return { kind: "none" };
  const messageTimes = fresh.map(item => Date.parse(item.createdAt)).filter(value => Number.isFinite(value) && value <= now);
  const at = Math.max(Number.isFinite(started) ? started : now, Number.isFinite(lastOutputAt) ? lastOutputAt : 0, ...messageTimes);
  if (now - at >= WRITE_INACTIVITY_MS) return { kind: "fail", reason: "timeout" };
  if (running) return { kind: "none" };
  const unseen = fresh.filter(item => !request.formatHandledMessageIds?.includes(item.id) && !request.handledMessageIds?.includes(item.id));
  if (!unseen.length) return { kind: "none" };
  if (unseen.some(item => item.status === "aborted" || item.status === "error" || item.error || item.isError)) return { kind: "fail", reason: "aborted" };
  if (unseen.every(item => item.status === "streaming")) return { kind: "none" };
  return request.formatRetried ? { kind: "fail", reason: "format" } : { kind: "repair", messageIds: fresh.map(item => item.id) };
}
export function writeFormatFeedback(id: string, zh: boolean): string {
  return zh ? `请按约定交回恰好一个 nexcut-script 和一个 nexcut-publish JSON 代码块。nexcut-script 的 requestId 必须为 ${id}。保留已写正文和实际标题，不要只提问或重复解释。` : `Return exactly one nexcut-script and one nexcut-publish JSON block as agreed. The nexcut-script requestId must be ${id}. Keep the written body and actual titles; do not stop at a question or explanation.`;
}

/** Recover already-written output rejected by an older parser; never restart a failed request. */
export function findFailedFormatWriteResult(project: ContentProject, script: ScriptDraft | undefined, sessionId: string, messages: UiMessage[], running: boolean) {
  const request = project.writeRequest;
  if (running || !request || request.status !== "failed" || !request.formatRetried || request.consumed
    || !request.buttonOwned || request.replyTo?.sessionId !== sessionId || !script || script.body.trim()) return undefined;
  const failedAt = Date.parse(project.steps?.find(step => step.stage === "script" && step.status === "failed")?.at ?? "");
  if (!Number.isFinite(failedAt)) return undefined;
  const owned = { ...request, status: "running" as const };
  return [...messages].reverse().flatMap(message => {
    const result = parseProjectAgentRevision(message, sessionId, false);
    const completedAt = Date.parse(message.createdAt);
    return Number.isFinite(completedAt) && completedAt <= failedAt && result?.requestId === request.id && !request.handledMessageIds?.includes(message.id)
      && ownsWriteReply(owned, message.id, sessionId, messages) ? [result] : [];
  })[0];
}
