import { useEffect, useState } from "react";
import type { UiMessage } from "@pi-desktop/shared";

export type DiscussionReadState = { identity: string; observed: Map<string, string>; unread: boolean };
export const emptyDiscussionRead = (): DiscussionReadState => ({ identity: "", observed: new Map(), unread: false });

/** Read-only, session-scoped observation; history replay and delegated/tool output are not new replies. */
export function observeDiscussionRead(previous: DiscussionReadState, identity: string, open: boolean, messages: UiMessage[]): DiscussionReadState {
  if (!identity) return previous.identity ? emptyDiscussionRead() : previous;
  const replies = messages.filter(message => message.role === "assistant" && !message.parentToolCallId && message.content.trim()).slice(-2000);
  const sameOwner = previous.identity === identity;
  const observed = new Map(sameOwner ? previous.observed : []);
  let changed = !sameOwner, fresh = false;
  for (const message of replies) {
    if (observed.get(message.id) === message.content) continue;
    fresh = true; changed = true;
    observed.delete(message.id); observed.set(message.id, message.content);
  }
  const retained = new Set(replies.map(message => message.id));
  for (const id of observed.keys()) if (!retained.has(id)) observed.delete(id);
  const unread = !open && sameOwner && (previous.unread || fresh);
  return changed || previous.unread !== unread ? { identity, observed, unread } : previous;
}

export function useDiscussionUnread(identity: string, open: boolean, messages: UiMessage[]): boolean {
  const [read, setRead] = useState(emptyDiscussionRead);
  useEffect(() => { setRead(previous => observeDiscussionRead(previous, identity, open, messages)); }, [identity, open, messages]);
  // Mask a stale owner synchronously; the effect never exposes another Work's unread state.
  return !open && !!identity && read.identity === identity && read.unread;
}
