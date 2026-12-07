// The Work page's right-side AI discussion: whether it is shown, and whether a Work page is on
// screen to own it. The shell's panel button reads this on content-factory pages instead of
// opening the files/browser work panel; the Work page's ProjectAgent renders the panel itself.
import { useSyncExternalStore } from "react";

type State = { open: boolean; available: boolean };
let state: State = { open: false, available: false };
const listeners = new Set<() => void>();

function set(patch: Partial<State>) {
  const next = { ...state, ...patch };
  if (next.open === state.open && next.available === state.available) return;
  state = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const workDiscussionState = () => state;
export const useWorkDiscussion = () => useSyncExternalStore(subscribe, workDiscussionState, workDiscussionState);

export function setWorkDiscussionOpen(open: boolean) { set({ open: open && state.available }); }
export function toggleWorkDiscussion() { setWorkDiscussionOpen(!state.open); }

/** Every Work entry starts open; leaving clears visibility. Shell and collapsed rail share this state. */
export function setWorkDiscussionAvailable(available: boolean) {
  set(available ? { available, open: true } : { available, open: false });
}

export function resetWorkDiscussionForTests() { state = { open: false, available: false }; }
