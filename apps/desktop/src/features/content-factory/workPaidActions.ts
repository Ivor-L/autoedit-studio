import type { UiMessage } from "@pi-desktop/shared";

export type WorkPaidAction = "presenter" | "edit";
export interface WorkPaidProposal {
  action: WorkPaidAction;
  sourceMessageId: string;
  sourceSessionId: string;
}
export interface WorkPaidReview {
  proposal: WorkPaidProposal;
  projectId: string;
  accountId: string;
  scopeKey: string;
  /** Revoked on owner/session/message changes and source-card unmount. */
  isCurrent: () => boolean;
}

/** An intent, never paid parameters or consent. The app resolves all inputs itself. */
export function parseWorkPaidAction(message: UiMessage, sessionId: string, running: boolean): WorkPaidProposal | null {
  if (!sessionId || running || !message.id || message.role !== "assistant" || message.status !== "complete"
    || message.error || message.isError || message.outputTruncated || message.parentToolCallId
    || message.nestedParentToolCallId || message.agentName || message.sessionMessage || message.toolName || message.toolCallId
    || message.toolArgs !== undefined || message.toolResult !== undefined || message.toolStatus
    || typeof message.content !== "string" || message.content.length > 8000) return null;
  // Count all fences as well as the exact tag: duplicates, nested and unfinished blocks fail closed.
  if ((message.content.match(/```/g) ?? []).length !== 2) return null;
  const blocks = [...message.content.matchAll(/^```nexcut-action\r?\n([\s\S]*?)\r?\n```[ \t]*$/gm)];
  if (blocks.length !== 1 || blocks[0][1].length > 128) return null;
  // A lexical whitelist also rejects duplicate JSON keys (JSON.parse alone would accept them).
  const match = /^[ \t\r\n]*\{[ \t\r\n]*"action"[ \t\r\n]*:[ \t\r\n]*"(presenter|edit)"[ \t\r\n]*\}[ \t\r\n]*$/.exec(blocks[0][1]);
  return match ? { action: match[1] as WorkPaidAction, sourceMessageId: message.id, sourceSessionId: sessionId } : null;
}
