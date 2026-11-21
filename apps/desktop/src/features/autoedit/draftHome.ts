// "New task" without a history row: show the empty home with its composer and persist nothing.
// The session is created by sendPrompt when the first message is sent (same as the app's startup home),
// so clicking away without typing leaves no empty session behind.
import { useAppStore } from "../../stores/app-store";
import { clearSessionPanes } from "../../lib/session-panes";
import { switchWorkPanelSession } from "../../stores/slices/work-panel-slice";
import { isRemoteSession } from "../../lib/remote-session-safety";

export function openDraftHome(): void {
  const state = useAppStore.getState();
  state.closeSettings();
  const active = state.sessions.find((s) => s.id === state.activeSessionId);
  if (isRemoteSession(active)) {
    // Remote projects need their own session request; keep the host's behaviour there.
    void state.newSession();
    return;
  }
  useAppStore.setState((s) => {
    const stack = s.navStack.slice(0, s.navIndex + 1);
    const nextStack = [...stack, { page: "chat" as const }].slice(-50);
    return {
      ...switchWorkPanelSession(s, undefined),
      ...clearSessionPanes(),
      activeSessionId: undefined,
      draftConfiguration: null,
      messages: [],
      page: "chat" as const,
      navStack: nextStack,
      navIndex: nextStack.length - 1,
      isRunning: false,
    };
  });
  requestAnimationFrame(() => document.querySelector<HTMLTextAreaElement>(".composer-input")?.focus());
}
