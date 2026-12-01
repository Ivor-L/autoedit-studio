import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { catalogs } from "@pi-desktop/i18n";
import { toggleWorkDiscussion, workDiscussionState } from "../../apps/desktop/src/features/content-factory/workDiscussion";
import { ProjectAgent } from "../../apps/desktop/src/features/content-factory/ProjectAgent";
import "../../apps/desktop/src/features/content-factory/work-workspace.css";
import { ensureFactoryLoaded, currentFactory, upsertProject, upsertScript } from "../../apps/desktop/src/features/content-factory/store";
import { useAppStore } from "../../apps/desktop/src/stores/app-store";
import { api } from "../../apps/desktop/src/lib/api";
import { ACCOUNT_EVENT } from "../../apps/desktop/src/features/autoedit/AutoeditAccount";
import { baselineProfile } from "../../apps/desktop/src/features/content-factory/profiles";

window.addEventListener("error", event => console.error(event.error?.stack ?? event.message));
window.piDesktop = { platform: "darwin", on: () => () => {}, invoke: async (channel: string) => { if (channel === "pi-desktop/modes/run/get") return { ok: true, data: { run: null } }; throw new Error(`Unexpected IPC ${channel}`); } } as unknown as typeof window.piDesktop;
const project = { id: "project", title: "Current project", createdAt: "now", scriptId: "draft" };
const script = { id: "draft", title: "Chosen", body: "Keep this chosen script", updatedAt: "now" };
const canonical: any[] = [];
const sessions: any[] = [];
const prompts: any[] = [], revisions: any[] = [], creates: any[] = [];
const decisions: any[] = [];
let proposal: any;
let user = "account", failPrompt = false, holdAccount = false, finishAccount: (() => void) | null = null;
let accountFailure = "";
Object.assign(api, {
  loadNexcutFactory: async () => null, saveNexcutFactory: async () => {},
  nexcutAccountStatus: async () => {
    if (holdAccount) await new Promise<void>(resolve => { finishAccount = resolve; });
    if (accountFailure === "timeout") throw new DOMException("Controlled account timeout", "TimeoutError");
    if (accountFailure === "402") throw new Error("402 Insufficient credits");
    if (accountFailure === "malformed") return { loggedIn: true, user: null };
    return { loggedIn: !!user, user: user ? { id: user } : null };
  },
  createSession: async (input: any) => { creates.push(input); const session = { ...input, id: "real-project-session", source: "desktop", createdAt: "now", updatedAt: "now", messageCount: 0 }; sessions.push(session); return { session }; },
  listSessions: async () => ({ sessions }),
  getSession: async (id: string) => ({ session: sessions.find(item => item.id === id) ? { ...sessions.find(item => item.id === id), messages: canonical } : null }),
  pendingPlans: async () => ({ plans: [], state: "inactive" }), pendingInteractive: async () => ({ asks: [], permissions: [] }),
  getTodos: async (sessionId: string) => ({ sessionId, todos: [], revision: 0 }), onHostStatus: () => () => {},
  backgroundTasksList: async () => ({ tasks: [] }), onBackgroundTasksChanged: () => () => {},
  prompt: async (input: any) => { prompts.push(input); if (failPrompt) throw new Error("Controlled refusal"); return { accepted: true, turnId: "turn" }; },
  configureSession: async (id: string, config: any) => { const session = sessions.find(item => item.id === id); Object.assign(session, config); return { session: { ...session } }; },
  resolveAskTool: async (value: any) => { decisions.push(["ask", value]); },
  resolvePermission: async (value: any) => { decisions.push(["permission", value]); },
  resolvePlan: async (value: any) => { decisions.push(["plan", value]); return { proposal: { ...proposal, status: "rejected" }, state: "inactive", action: "reject" }; },
  saveSettings: async () => ({}),
});
window.fetch = (async input => {
  const url = new URL(String(input)), path = url.pathname.replace("/api/cloud/content", "");
  const response = (data: unknown) => new Response(JSON.stringify({ ok: true, data }));
  if (path === "/profiles") return response({ profiles: [{ ...baselineProfile("Offline", "Evidence"), id: "default", revision: 1, createdAt: "2026-12-01", updatedAt: "2026-12-01" }], defaultProfileId: "default", activeProfileId: "default", maxProfiles: 5 });
  if (path === "/profiles/default/context") return response({ profileId: "default", profileRevision: 1, boundaries: [], memory: [] });
  throw new Error("Unexpected fixture HTTP " + path);
}) as typeof fetch;
await i18n.use(initReactI18next).init({ lng: "en", resources: { en: { translation: catalogs.en }, "zh-CN": { translation: catalogs["zh-CN"] } }, interpolation: { escapeValue: false } });
await ensureFactoryLoaded(); upsertProject(project); upsertScript(script);
useAppStore.setState({ page: "projects", workspace: { path: "/work" } as any, activeProjectPath: "/work", activeSessionId: "unrelated",
  providers: [{ id: "p", name: "Fixture", enabled: true, authKind: "none", defaultModelId: "m", supportedThinkingLevels: ["off"], models: [{ id: "m", name: "Fixture model", thinkingLevels: ["off"] }, { id: "chosen-model", name: "User choice", thinkingLevels: ["off"] }] }] as any,
  providerModels: {}, settings: { defaultProviderId: "p", defaultModelId: "m", enterToSend: true } as any,
  recentModels: [], messages: [], plugins: [],
});
const root = createRoot(document.getElementById("root")!);
const render = () => flushSync(() => root.render(<div className="work-workspace" style={{ height: "100vh" }}><div className="work-workspace-body"><main className="work-main"><header className="work-header">Current Work</header><div className="work-stage-scroll">Keep this chosen script</div></main><ProjectAgent project={project} script={script} context="Five titles, current style and local material: verified facts" onRevision={value => revisions.push(value)} /></div></div>));
render();
const wait = (ms = 70) => new Promise(resolve => setTimeout(resolve, ms));
const check = (value: unknown, message: string) => { if (!value) throw new Error(message); };
const button = (text: string) => [...document.querySelectorAll<HTMLButtonElement>("button")].find(node => node.textContent === text)!;
const click = async (text: string) => { check(button(text), `Missing ${text}`); button(text).click(); await wait(); };
const event = (value: any) => useAppStore.getState().handleAgentEvent({ sessionId: "real-project-session", turnId: "turn", event: value } as any);
(window as any).probe = async () => {
  await wait(300); check(creates.length === 1 && prompts.length === 0, "Default-open discussion never sends");
  check(!document.querySelector(".cf-project-agent textarea"), "No feedback box on the card; the discussion lives in the side panel");
  check(creates.length === 1 && prompts.length === 0, "Open creates without sending");
  check(document.querySelector('.cf-project-agent-panel:not([aria-modal])') && !document.querySelector(".cf-project-agent-backdrop"), "Non-modal side panel, no backdrop");
  check(document.querySelector('[data-session-pane="real-project-session"]') && document.querySelector(".composer-input"), "Must render actual shared pane + Composer");
  check(useAppStore.getState().page === "projects", "Route preserved");
  const sessionId = "real-project-session";
  check(document.querySelector(".composer-model-thinking-chip") && !document.querySelector(".composer-mode-chip, .composer-permission-chip"), "Model remains; developer mode controls hidden");
  (document.querySelector(".composer-model-thinking-chip") as HTMLButtonElement).click(); await wait();
  const chosen = document.querySelector<HTMLButtonElement>('.composer-model-option[title="chosen-model"]');
  check(chosen, "User can select another model"); chosen!.click(); await wait();
  check(useAppStore.getState().sessions.find(item => item.id === sessionId)?.modelId === "chosen-model", "User choice reaches actual configuration");
  check(useAppStore.getState().sessions.find(item => item.id === sessionId)?.permissionMode === "ask", "Hiding mode controls never changes permission");
  useAppStore.setState({ pendingAsks: { [sessionId]: [{ sessionId, requestId: "ask", toolCallId: "ask-tool", questions: [{ question: "Choose a revision focus", options: ["Clarity", "Tone"] }] }] } as any });
  await wait();
  (document.querySelector(".asktool-option") as HTMLButtonElement).click(); await wait();
  (document.querySelector(".asktool-card .btn-primary") as HTMLButtonElement).click(); await wait();
  check(decisions.at(-1)?.[0] === "ask" && decisions.at(-1)?.[1].sessionId === sessionId, "Real ask card resolves its scoped request");
  useAppStore.setState({ pendingPermissions: { [sessionId]: [{ sessionId, requestId: "permission", toolCallId: "shell", toolName: "shell", risk: "high" }] } as any });
  await wait();
  (document.querySelector(".permission-card .btn-ghost") as HTMLButtonElement).click(); await wait();
  check(decisions.at(-1)?.[0] === "permission" && decisions.at(-1)?.[1].decision === "deny", "Real permission denial remains available");
  proposal = { id: "proposal", sessionId, turnId: "plan-turn", toolCallId: "submit-plan", kind: "plan", title: "Proposed rewrite", markdown: "Only if approved", question: "Proceed?", plan: "Only if approved", version: 1, status: "pending", createdAt: "now", updatedAt: "now" };
  useAppStore.setState({ pendingPlans: { [sessionId]: proposal }, planCheckpoints: { [sessionId]: proposal } }); await wait();
  check(document.querySelector('.composer-input')?.getAttribute('contenteditable') === 'false', "Plan approval gates real input");
  (document.querySelector(".plan-approval-reject") as HTMLButtonElement).click(); await wait();
  check(decisions.at(-1)?.[0] === "plan" && decisions.at(-1)?.[1].action === "reject", "Real plan approval rejection remains available");
  toggleWorkDiscussion(); await wait();
  check(!document.querySelector(".cf-project-agent-panel"), "Close hides the side panel");
  const rail = document.querySelector<HTMLButtonElement>('[data-action="open-work-discussion"]');
  check(rail, "P2.13 collapsed discussion exposes a focusable rail");
  check(!document.querySelector("[data-discussion-unread]"), "No unread without new assistant output");
  const hiddenAnswer = { id: "hidden-answer", role: "assistant", status: "streaming", createdAt: new Date().toISOString(), content: "New while collapsed" };
  event({ type: "agent_start" }); event({ type: "message_start", message: hiddenAnswer }); await wait();
  check(document.querySelector("[data-discussion-unread]") && rail!.getAttribute("aria-label")?.includes("New message"), "P2.13 hidden output marks current discussion unread");
  const beforeRail = prompts.length;
  rail!.click(); await wait();
  check(document.querySelector(".cf-project-agent-panel") && !document.querySelector("[data-discussion-unread]"), "Rail opens discussion and clears unread");
  check(prompts.length === beforeRail && creates.length === 1, "Rail never sends or creates another session");
  event({ type: "message_end", message: { ...hiddenAnswer, status: "complete" } }); event({ type: "agent_end" }); await wait();
  toggleWorkDiscussion(); await wait();
  useAppStore.setState({ messages: [...useAppStore.getState().messages] }); await wait();
  check(!document.querySelector("[data-discussion-unread]"), "Replayed history is not a new message");
  toggleWorkDiscussion(); await wait(); failPrompt = true;
  await click("Review");
  check(document.querySelector('.cf-project-agent > [role="alert"]'), "A failed quick request is explained on the card");
  failPrompt = false;
  button("Review").click(); button("Review").click(); await wait();
  check(prompts.length === 2 && prompts.every(item => item.sessionId === "real-project-session"), "Quick requests target the mapped session, once per click burst");
  check(JSON.stringify(prompts.at(-1)).includes("dbs-script-flow") && JSON.stringify(prompts.at(-1)).includes("PROJECT_DATA"), "Quick request carries its skill routing and the Work data");
  check(document.querySelector(".cf-project-agent-panel"), "A quick request opens the side panel");
  event({ type: "agent_start" });
  const answer = { id: "answer", role: "assistant", status: "complete", createdAt: new Date().toISOString(), content: '```nexcut-script\n' + JSON.stringify({ title: "Revised", titles: ["a", "b", "c", "d", "e"], script: "A genuine revised body" }) + '\n```' };
  event({ type: "message_start", message: { ...answer, status: "streaming" } });
  await wait(); check(!button("Add revision to options"), "Running answer is not a candidate");
  canonical.push(answer); event({ type: "message_end", message: answer }); event({ type: "agent_end" });
  await wait();
  check(document.querySelector(".session-pane")!.textContent!.includes("genuine revised body"), "Existing event runtime updates canonical transcript");
  check(revisions.length === 0 && currentFactory().scripts[0].body === script.body, "Reply cannot import/apply itself");
  await click("Add revision to options");
  check(revisions.length === 1 && revisions[0].sourceMessageId === "answer", "Explicit actual answer import");
  check(button("Added to options").disabled, "Import once per source message");
  check(currentFactory().scripts[0].body === script.body, "Import does not overwrite chosen body");
  const input = document.querySelector<HTMLElement>(".composer-input")!;
  input.textContent = "Unsent drawer draft"; input.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText" })); await wait();
  toggleWorkDiscussion(); await wait(300); if (!workDiscussionState().open) toggleWorkDiscussion(); await wait();
  check(document.querySelector(".composer-input")!.textContent!.includes("Unsent drawer draft"), "Close/reopen must preserve real Composer draft");
  useAppStore.setState({ activeSessionId: "unrelated" }); await wait();
  check(!document.querySelector(".composer-input"), "Session switch suspends actions");
  check(!document.querySelector("[data-discussion-unread]"), "Other session cannot retain unread status");
  toggleWorkDiscussion(); await wait(300); if (!workDiscussionState().open) toggleWorkDiscussion(); await wait();
  holdAccount = true;
  window.dispatchEvent(new Event(ACCOUNT_EVENT));
  check(!document.querySelector(".composer-input"), "Account event suspends immediately, before status response");
  user = "other"; holdAccount = false; finishAccount?.(); await wait();
  check(!document.querySelector(".composer-input"), "Other account cannot see former transcript");
  check(!document.querySelector("[data-discussion-unread]"), "Other account cannot see former unread status");
  check(prompts.length === 2, "Close/open/account/switch caused no implicit sends");
  user = "account"; window.dispatchEvent(new Event(ACCOUNT_EVENT)); await wait(300);
  check(!document.querySelector(".composer-input"), "Returning account remains paused until explicit retry");
  await click("Retry");
  check(creates.length === 1, "Original account reuses scoped binding");
  check(useAppStore.getState().sessions.find(item => item.id === sessionId)?.modelId === "chosen-model", "Reopen retains user-selected model");
  const editor = document.querySelector<HTMLElement>(".composer-input")!;
  editor.textContent = "Direct real Composer follow-up";
  editor.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText" })); await wait();
  const beforeSend = prompts.length;
  (document.querySelector(".composer-shell .send-btn") as HTMLButtonElement).click(); await wait();
  check(prompts.length === beforeSend + 1 && prompts.at(-1).sessionId === "real-project-session", "Real Composer explicit send passes scoped account gate");
  check(JSON.stringify(prompts.at(-1)).includes("PROJECT_DATA") && JSON.stringify(prompts.at(-1)).includes("local material"), "Every Composer follow-up includes current project materials");
  event({ type: "agent_end" }); await wait();
  const keyboardEditor = document.querySelector<HTMLElement>(".composer-input")!;
  keyboardEditor.textContent = "Keyboard real Composer follow-up";
  keyboardEditor.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText" })); await wait();
  keyboardEditor.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", bubbles: true, cancelable: true })); await wait();
  check(prompts.length === beforeSend + 2, "Real Composer Enter still submits once");
  event({ type: "agent_end" }); await wait();
  for (const failure of ["402", "timeout", "malformed"]) {
    if (workDiscussionState().open) toggleWorkDiscussion();
    accountFailure = failure; window.dispatchEvent(new Event(ACCOUNT_EVENT)); await wait();
    const before = prompts.length;
    document.querySelector<HTMLButtonElement>('[data-action="open-work-discussion"]')!.click(); await wait();
    check(!document.querySelector(".composer-input") && !document.querySelector("[data-discussion-unread]"), "Failed account observation cannot expose prior discussion: " + failure);
    check(prompts.length === before, "Failed rail opening never sends: " + failure);
    accountFailure = ""; window.dispatchEvent(new Event(ACCOUNT_EVENT)); await wait(300);
    await click("Retry");
    check(document.querySelector(".composer-input") && prompts.length === before && creates.length === 1, "Explicit account retry only reuses discussion: " + failure);
  }
  return { mountedInert: true, realComponents: true, routePreserved: true, quickRequest: true, canonicalReply: true, explicitRevision: true, draftPreserved: true, scopeSuspended: true, readRetry: true };
};

let visualSerial = 0;
(window as any).discussionRailVisual = async (language: string) => {
  await i18n.changeLanguage(language);
  if (!workDiscussionState().open) toggleWorkDiscussion();
  await wait();
  toggleWorkDiscussion(); await wait();
  const hidden = { id: "visual-" + ++visualSerial, role: "assistant", status: "complete", createdAt: new Date().toISOString(), content: "New discussion output " + visualSerial };
  event({ type: "agent_start" }); event({ type: "message_start", message: { ...hidden, status: "streaming" } });
  canonical.push(hidden); event({ type: "message_end", message: hidden }); event({ type: "agent_end" });
  await wait();
  check(document.querySelector("[data-discussion-unread]"), "Visual unread dot");
  return { prompts: prompts.length, creates: creates.length };
};
(window as any).discussionRailGeometry = () => {
  const button = document.querySelector<HTMLButtonElement>('[data-action="open-work-discussion"]')!;
  const rail = button.closest(".cf-project-agent")!.getBoundingClientRect(), rect = button.getBoundingClientRect();
  const work = document.querySelector(".work-main")!.getBoundingClientRect();
  const dot = document.querySelector("[data-discussion-unread]")!.getBoundingClientRect();
  return { rail: rail.toJSON(), rect: rect.toJSON(), work: work.toJSON(), dot: dot.toJSON(), label: button.getAttribute("aria-label"),
    dotColor: getComputedStyle(document.querySelector("[data-discussion-unread]")!).backgroundColor,
    width: document.documentElement.scrollWidth, target: { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 },
    hit: !!document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)?.closest('[data-action="open-work-discussion"]') };
};
(window as any).discussionRailAfter = (before: { prompts: number; creates: number }) => {
  check(workDiscussionState().open && document.querySelector(".cf-project-agent-panel"), "Coordinate/keyboard rail opens");
  check(!document.querySelector("[data-discussion-unread]"), "Opening clears unread");
  check(prompts.length === before.prompts && creates.length === before.creates, "Opening does not send/create");
};
