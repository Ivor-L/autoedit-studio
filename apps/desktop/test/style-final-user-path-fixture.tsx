import React, { useEffect, useState } from "react";
import { IPC } from "@pi-desktop/shared";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import i18n from "i18next";
import { initReactI18next, useTranslation } from "react-i18next";
import { catalogs } from "@pi-desktop/i18n";
import { api } from "../src/lib/api";
import { useAppStore } from "../src/stores/app-store";
import { ProjectPage } from "../src/features/content-factory/ProjectPage";
import { StyleFeedbackObserver } from "../src/features/content-factory/StyleFeedbackObserver";
import { StyleRedistillationObserver } from "../src/features/content-factory/StyleRedistillationObserver";
import { currentFactory, ensureFactoryLoaded, patchProject, resetFactoryForTests, upsertScript, useFactory } from "../src/features/content-factory/store";
import { setProfileScope } from "../src/features/content-factory/profileScope";
import { factoryText } from "../src/features/content-factory/text";
import { Button } from "../src/components/ui";
import { toggleWorkDiscussion, useWorkDiscussion } from "../src/features/content-factory/workDiscussion";
import { publishStyleLearning } from "../src/lib/style-learning-events";
import "../src/features/content-factory/content-factory.css";
import "../src/styles/tokens.css";
import "../src/styles/ui-kit.css";

// Real renderer, observers, stores, style-learning API/event wrapper and dispatch actions.
// Only host IPC/HTTP responses are supplied. The interval wrapper observes installation,
// forwards unchanged, and never advances a fake thirty-second filesystem poll.
const check = (value, message) => { if (!value) throw Error(message); };
const sleep = (ms = 40) => new Promise(resolve => setTimeout(resolve, ms));
const wait = async (predicate, label, timeout = 4000) => { const end = performance.now() + timeout; while (!predicate()) { if (performance.now() > end) throw Error("Timed out: " + label); await sleep(15); } };
const find = selector => { const value = document.querySelector(selector); check(value, "Missing " + selector); return value; };
const click = async selector => { const value = find(selector); check(!value.disabled, "Disabled " + selector); value.click(); await sleep(); };
const intervalDelays = [], nativeInterval = window.setInterval.bind(window);
window.setInterval = ((callback, delay, ...args) => { intervalDelays.push(Number(delay)); return nativeInterval(callback, delay, ...args); });
const calls = [], prompts = [], sessions = [], saves = [], unexpected = [];
let owner = "owner", recordMode = "ok", pauseRead = false, pauseAccount = false;
let releaseRecord, releaseRead, releaseAccount;
const emptyLearning = () => ({ version: 1, adjustments: [], corpus: [], editSignals: [], acknowledgedProjects: [], lastDistilledAt: null, distilledCorpusIds: [], candidate: null, versions: [], editAnalyses: [] });
let learning = emptyLearning();
const dna = Object.fromEntries(["languageDna", "structurePatterns", "cognitiveFramework", "materialStrategy", "visualStyleGuide", "writingDna"].map(key => [key, "Original offline " + key]));
const records = () => calls.filter(call => call.kind === "learning" && call.command.action === "record-final");
const reads = () => calls.filter(call => call.kind === "learning" && call.command.action === "read");
const lists = () => calls.filter(call => call.kind === "list");
const commands = action => calls.filter(call => call.kind === "learning" && call.command.action === action);
const background = () => sessions.filter(session => session.id !== "work-session");
const ok = data => ({ ok: true, data: structuredClone(data) });
window.piDesktop = { platform: "darwin", on: () => () => {}, invoke: async (channel, ...args) => {
  if (channel === IPC.invoke.modesRunGet) return ok({ run: null });
  if (channel === IPC.invoke.liveVoiceStatus) return ok({ status: "unavailable", available: false });
  if (channel === IPC.invoke.settingsGet) return ok({ enterToSend: true });
  if (channel === IPC.invoke.nexcutStylesList) { calls.push({ kind: "list", owner }); return ok(owner === "owner" ? [{ name: "voice", distilled: true }] : []); }
  if (channel === IPC.invoke.nexcutStylesRead) { calls.push({ kind: "dna", name: args[0] }); return ok({ profile: dna }); }
  if (channel === IPC.invoke.nexcutStyleLearning) {
    const [name, command] = args; check(name === "voice", "Only selected offline style is read");
    calls.push({ kind: "learning", name, command: structuredClone(command) });
    if (command.action === "read") {
      if (pauseRead) { pauseRead = false; const snapshot = structuredClone(learning); return new Promise(resolve => { releaseRead = () => resolve(ok(snapshot)); }); }
      return ok(learning);
    }
    if (command.action === "record-final") {
      check(saves.some(doc => doc.projects.some(project => project.styleFinals?.some(receipt => receipt.status === "submitted" && receipt.input.text === command.input.text))), "Durable submitted receipt must precede record-final IPC");
      if (recordMode === "lost") throw Error("Controlled lost record acknowledgement");
      if (recordMode === "hold") return new Promise(resolve => { releaseRecord = () => resolve(ok(learning)); });
      return ok(learning);
    }
    if (command.action === "redistillation-state") learning = { ...learning, redistillation: structuredClone(command.input) };
    else if (command.action === "edit-analysis-state") learning = { ...learning, editAnalyses: [...learning.editAnalyses.filter(item => item.projectId !== command.input.projectId), structuredClone(command.input)] };
    else if (command.action === "propose-dna") learning = { ...learning, candidate: { ...structuredClone(command.input), id: "preview", createdAt: "2026-12-01" } };
    else if (command.action !== "set-adjustment" && command.action !== "propose-adjustment") { unexpected.push("learning:" + command.action); throw Error("Unexpected style mutation"); }
    return ok(learning);
  }
  unexpected.push("IPC:" + channel); throw Error("Unexpected IPC boundary");
} };
Object.assign(api, {
  loadNexcutFactory: async () => null, saveNexcutFactory: async value => { saves.push(structuredClone(value)); },
  nexcutAccountStatus: async () => {
    if (pauseAccount) { pauseAccount = false; const captured = owner; return new Promise(resolve => { releaseAccount = () => resolve({ loggedIn: true, user: { id: captured } }); }); }
    return { loggedIn: true, user: { id: owner } };
  },
  getProject: async () => ({ workspace: { path: "/fixture/work", name: "Offline writing" } }),
  setProject: async path => ({ workspace: { path, name: "Offline writing" } }),
  listSessions: async () => ({ sessions: sessions.map(({ messages, ...summary }) => ({ ...summary, messageCount: messages.length })) }),
  createSession: async input => {
    const session = { ...input, id: input.title === "voice" ? "style-session-" + background().length : "work-session", source: "desktop", createdAt: "2026-12-01", updatedAt: "2026-12-01", messageCount: 0, messages: [] };
    sessions.push(session); return { session: structuredClone(session) };
  },
  getSession: async (id, options) => { calls.push({ kind: "session", id, options: structuredClone(options) }); return { session: structuredClone(sessions.find(session => session.id === id)) }; },
  configureSession: async (id, config) => { const session = sessions.find(session => session.id === id); Object.assign(session, config); return { session: structuredClone(session) }; },
  pendingPlans: async () => ({ plans: [], state: "inactive" }), pendingInteractive: async () => ({ asks: [], permissions: [] }),
  getTodos: async sessionId => ({ sessionId, todos: [], revision: 0 }), listQueuedPrompts: async () => ({ entries: [] }),
  onHostStatus: () => () => {}, backgroundTasksList: async () => ({ tasks: [] }), onBackgroundTasksChanged: () => () => {},
  prompt: async input => {
    check(input.sessionId.startsWith("style-session-"), "Only eligible style analysis may dispatch in this fixture");
    check(learning.redistillation?.sessionId === input.sessionId || learning.editAnalyses.some(item => item.sessionId === input.sessionId), "Style admission persisted before prompt");
    prompts.push(structuredClone(input)); return { accepted: true, turnId: "offline-turn" };
  },
});
window.fetch = async (input, init = {}) => {
  const path = new URL(String(input)).pathname, method = init.method || "GET";
  let data;
  if (path === "/api/presets" && method === "GET") return new Response("[]");
  if (path === "/api/cloud/content/avatars" && method === "GET") data = { avatars: [] };
  else if (path === "/api/cloud/content/inspirations" && method === "GET") data = { items: [], nextCursor: null };
  else if (path === "/api/cloud/content/profiles" && method === "GET") data = { profiles: [], defaultProfileId: "profile" };
  else if (path === "/api/cloud/content/presenter/jobs/historical" && method === "GET") data = { jobId: "historical", status: "completed", videoUrl: null };
  else { unexpected.push(method + ":" + path); throw Error("Unexpected HTTP boundary"); }
  return new Response(JSON.stringify({ ok: true, data }));
};
await i18n.use(initReactI18next).init({ lng: "en", resources: { en: { translation: catalogs.en }, "zh-CN": { translation: catalogs["zh-CN"] } }, interpolation: { escapeValue: false } });
const originalBody = "A confirmed original explanation uses concrete evidence and coherent spoken paragraphs. ".repeat(4);
await ensureFactoryLoaded();
resetFactoryForTests({ version: 1, projects: [{ id: "work", accountId: "owner", profileId: "profile", title: "Concrete evidence", topic: "Concrete evidence", scriptId: "draft", activeStage: "script", autoEdit: false, createdAt: "2026-12-01", steps: [{ stage: "script", status: "done", summary: "Generated draft adopted", at: "2026-12-01" }] }], scripts: [{ id: "draft", projectId: "work", title: "Draft", body: originalBody, styleName: "voice", mode: "ai", adoptedAiDraft: originalBody, versions: [{ title: "Draft", script: originalBody }], updatedAt: "2026-12-01T10:00:00Z" }] });
setProfileScope("owner", "profile", "profile");
useAppStore.setState({ page: "projects", workspace: { path: "/fixture/work", name: "Offline writing" }, activeProjectPath: "/fixture/work", activeSessionId: undefined,
  providers: [{ id: "offline", name: "Offline fixture", enabled: true, authKind: "none", supportedThinkingLevels: ["off"], defaultModelId: "fixture-model", models: [{ id: "fixture-model", name: "Offline model", thinkingLevels: ["off"] }] }],
  draftConfiguration: { providerId: "offline", modelId: "fixture-model" }, providerModels: { offline: [{ providerId: "offline", modelId: "fixture-model", capabilities: ["text"], cost: { input: 0.1, output: 0.2 } }] }, settings: { defaultProviderId: "offline", defaultModelId: "fixture-model", enterToSend: true }, recentModels: [], messages: [], plugins: [],
});
const actionNames = ["sendPrompt", "selectSession", "refreshSessions", "handleAgentEvent"], realActions = actionNames.map(key => useAppStore.getState()[key]);
const learningApi = api.nexcutStyleLearning;
function App({ observers = true, copies = 1 }) {
  const { state } = useFactory(), discussion = useWorkDiscussion(), [accountId, setAccountId] = useState(owner); useTranslation();
  useEffect(() => { const changed = () => setAccountId(owner); window.addEventListener("nexcut-account-changed", changed); return () => window.removeEventListener("nexcut-account-changed", changed); }, []);
  return <>{observers && <><StyleFeedbackObserver accountId={accountId} />{copies > 1 && <StyleFeedbackObserver accountId={accountId} />}<StyleRedistillationObserver accountId={accountId} /></>}<div className="fixture-shell main-pane"><div className="main-titlebar fixture-chrome" /><Button className="app-work-panel-toggle no-drag" data-work-discussion-toggle aria-label="Toggle work discussion" aria-pressed={discussion.open} onClick={toggleWorkDiscussion}>◧</Button><div className="route-surface route-page"><div className="nexcut-hub"><ProjectPage project={state.projects[0]} script={state.scripts[0]} tx={factoryText(i18n.language)} onBack={() => {}} /></div></div></div></>;
}
const root = createRoot(document.getElementById("root"));
const render = async (observers = true, copies = 1) => { flushSync(() => root.render(<App observers={observers} copies={copies} />)); await sleep(100); };
const unmount = async () => { flushSync(() => root.render(<div />)); await sleep(); };
const project = () => currentFactory().projects[0], draft = () => currentFactory().scripts[0];
const final = () => project().styleFinals?.at(-1);
const event = value => useAppStore.getState().handleAgentEvent({ sessionId: "work-session", ts: Date.now(), event: value });
const count = () => ({ lists: lists().length, reads: reads().length, records: records().length, prompts: prompts.length });
async function settle() { let previous = JSON.stringify(count()); for (let i = 0; i < 20; i++) { await sleep(30); const next = JSON.stringify(count()); if (next === previous) { await sleep(60); if (next === JSON.stringify(count())) return; } previous = next; } throw Error("Observer work did not settle"); }
async function ready(observers = true, copies = 1) {
  await render(observers, copies); await wait(() => document.querySelector('.cf-project-agent-panel .composer-input'), "Real shared Composer ready"); await settle();
  check(document.querySelector('[data-action="confirm-script-final"]'), "Public Confirm final control must exist");
  check(records().length === 0 && prompts.length === 0, "Generated script done/history alone is never final confirmation");
}
async function churn(n = 12) {
  for (let index = 0; index < n; index++) {
    patchProject("work", { title: "Updated work " + index, durationSeconds: 60 + index });
    upsertScript({ ...draft(), body: "Later streaming prose " + index + " ".repeat(index), mode: "own" });
    event({ type: "message_start", message: { id: "stream-" + index, role: "assistant", status: "streaming", content: "Ordinary streamed discussion " + index, createdAt: new Date().toISOString() } });
  }
  await sleep(100);
}
function eligible() {
  learning = { ...emptyLearning(), corpus: Array.from({ length: 5 }, (_, index) => ({ id: "sample-" + index, projectId: "source-" + index, source: "own-script", file: "sample-" + index, weight: 3, editRatio: null, createdAt: "2026-11-01" })) };
}
function changeAccount() { owner = "other-owner"; setProfileScope("other-owner", "other-profile", "other-profile"); window.dispatchEvent(new Event("nexcut-account-changed")); }
function verify() {
  check(!unexpected.length, "Unexpected boundaries: " + unexpected.join(", "));
  check(!intervalDelays.includes(30000), "Style observers must not install thirty-second filesystem scans");
  check(api.nexcutStyleLearning === learningApi && actionNames.every((key, index) => useAppStore.getState()[key] === realActions[index]), "Style API wrapper and app-store actions stay real");
}
window.styleFinalProbe = async scenario => {
  if (scenario === "initial-recovery") {
    await ready(false); const button = find('[data-action="confirm-script-final"]'); button.click(); button.click(); await sleep();
    check(final()?.status === "pending" && records().length === 0, "Public confirmation can persist before app-owned observer recovery");
    await render(true); await wait(() => final()?.status === "recorded", "Initial pending snapshot recovered");
    check(records().length === 1 && final().input.text === originalBody, "Mount recovery dispatches the original snapshot exactly once");
  } else {
    await ready(true, scenario === "manual" ? 2 : 1);
    if (scenario === "inert") {
      const before = count(); patchProject("work", { presenterJobId: "historical", presenterStatus: "completed" }); await churn(); await settle();
      check(records().length === 0 && !project().styleFinals?.length && prompts.length === 0, "Ordinary edits, generated done step and historical presenter never record or run a model");
      check(reads().length === before.reads && lists().length === before.lists, "Factory/body/stream churn performs no style filesystem scans");
    } else if (scenario === "manual" || scenario === "unknown") {
      recordMode = scenario === "unknown" ? "lost" : "hold";
      const button = find('[data-action="confirm-script-final"]'); button.click(); button.click();
      await wait(() => records().length === 1, "One public record-final admission");
      if (scenario === "manual") check(final().status === "submitted", "Submission recorded before pending IPC acknowledgement");
      await churn();
      check(records().length === 1 && records()[0].command.input.text === originalBody && final().input.text === originalBody, "Concurrent observers and streaming edits preserve one frozen snapshot");
      check(records()[0].command.input.source === "ai" && records()[0].command.input.aiDraft === originalBody && records()[0].command.input.title === "Concrete evidence", "Frozen AI provenance and original work title survive subsequent edits");
      if (scenario === "manual") { releaseRecord(); await wait(() => final()?.status === "recorded", "Record acknowledged"); }
      else await wait(() => final()?.status === "uncertain", "Unknown acknowledgement stays uncertain");
      const expected = scenario === "unknown" ? "uncertain" : "recorded";
      await unmount(); await render(true); await settle(); await churn();
      check(records().length === 1 && final().status === expected && final().input.text === originalBody && prompts.length === 0, "Remount/state churn never replays a recorded or uncertain final");
    } else if (scenario === "events") {
      const before = count();
      await api.nexcutStyleLearning("voice", { action: "set-adjustment", id: "existing", stage: "kept", confirmed: true }); await settle();
      check(reads().length === before.reads + 1 && lists().length === before.lists + 1, "Real mutation wrapper emits one bounded idle read");
      const after = count(); await churn(); await settle();
      check(reads().length === after.reads && lists().length === after.lists, "Ordinary app/factory updates cannot rescan style files");
      event({ type: "agent_start" }); await settle(); const running = count();
      publishStyleLearning("voice"); await settle(); check(reads().length === running.reads && lists().length === running.lists, "Mutation signals while Agent runs cannot scan/start jobs");
      eligible(); event({ type: "agent_end" }); await wait(() => prompts.length === 1, "Agent idle transition processes eligible style"); await settle();
      check(reads().length === running.reads + 3 && lists().length === running.lists + 2, "Idle admission performs scan, fenced reread and one mutation-event recovery read only");
      check(background().length === 1 && commands("redistillation-state").length === 1 && learning.redistillation.status === "submitted", "Exactly one durable background style job");
      check(useAppStore.getState().activeSessionId === "work-session" && prompts[0].viewingSessionId === "work-session", "Background style processing preserves visible Work discussion");
      const job = background()[0]; event({ type: "agent_start" });
      job.messages = [{ id: "dna-preview", role: "assistant", status: "complete", createdAt: "2026-12-01", content: '```nexcut-style\n' + JSON.stringify({ profile: dna, summary: "Bounded offline preview", corpusIds: ["sample-0"], conflicts: [] }) + '\n```' }];
      const collected = count(); event({ type: "agent_end" }); await wait(() => learning.redistillation.status === "completed", "Idle observer collects eligible preview"); await settle();
      const read = calls.filter(call => call.kind === "session" && call.id === job.id).at(-1);
      check(read.options.messageLimit === 20 && read.options.contentLimit === 300000, "Background result read is bounded");
      check(reads().length === collected.reads + 2 && lists().length === collected.lists + 2 && prompts.length === 1 && learning.candidate.id === "preview", "Preview collection adds only one follow-up event read, never another model send");
      check(commands("adopt-dna").length === 0, "Preview never overwrites adopted DNA");
    } else if (scenario === "owner-record" || scenario === "unmount-record") {
      pauseAccount = true; find('[data-action="confirm-script-final"]').click(); await wait(() => releaseAccount, "Final waiting on owner revalidation");
      if (scenario === "owner-record") changeAccount(); else await unmount();
      await sleep(); releaseAccount(); await settle();
      check(records().length === 0 && prompts.length === 0 && final().status === "pending", "Changed owner/unmount fences late record admission");
    } else if (scenario === "owner-job" || scenario === "unmount-job") {
      eligible(); pauseRead = true; publishStyleLearning("voice"); await wait(() => releaseRead, "Style scan suspended at IPC boundary");
      if (scenario === "owner-job") changeAccount(); else await unmount();
      await sleep(); releaseRead(); await settle();
      check(background().length === 0 && prompts.length === 0 && records().length === 0, "Changed owner/unmount fences late eligible paid job");
    } else if (scenario === "owner-ack" || scenario === "unmount-ack") {
      upsertScript({ ...draft(), body: "Substantially edited first-hand user wording. ".repeat(9), mode: "own" }); await sleep();
      recordMode = "hold"; find('[data-action="confirm-script-final"]').click(); await wait(() => releaseRecord, "Frozen edited AI final admission pending");
      check(records()[0].command.input.aiDraft === originalBody, "AI provenance is frozen with user edits");
      if (scenario === "owner-ack") changeAccount(); else await unmount();
      await sleep(); releaseRecord(); await settle();
      check(records().length === 1 && prompts.length === 0 && background().length === 0 && !commands("edit-analysis-state").length, "Late record acknowledgement cannot start old-owner edit-analysis job");
    }
  }
  verify(); return { scenario, ...count(), backgroundJobs: background().length, noPolling: true, realActions: true, unexpectedBoundaries: unexpected.length };
};
window.styleFinalVisual = async language => { await ready(); await i18n.changeLanguage(language); document.documentElement.lang = language; const toggle = find('[data-work-discussion-toggle]'); if (toggle.getAttribute('aria-pressed') === 'true') toggle.click(); await sleep(100); find('[data-action="confirm-script-final"]').scrollIntoView({ block: "center" }); verify(); };
window.styleFinalLayout = () => {
  const rect = selector => { const n = find(selector), r = n.getBoundingClientRect(); return { x: r.x, y: r.y, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; };
  const button = find('[data-action="confirm-script-final"]'), r = button.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  return { width: innerWidth, height: innerHeight, rootWidth: document.documentElement.scrollWidth, confirm: rect('[data-action="confirm-script-final"]'), label: button.textContent, disabled: button.disabled, hitTarget: hit === button || button.contains(hit), tools: rect('.work-script-tools'), overflow: [...document.querySelectorAll('.work-script-tools,.work-stage-scroll,.work-stage-footer,.work-writing-settings')].filter(n => n.scrollWidth > n.clientWidth + 1).map(n => n.className) };
};
