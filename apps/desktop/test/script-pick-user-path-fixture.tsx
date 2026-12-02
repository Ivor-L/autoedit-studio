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
let pickMode = "ok", releasePick;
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
    if (command.action === "record-pick") {
      if (pickMode === "402" || pickMode === "timeout") throw Error(pickMode === "402" ? "402 insufficient credits" : "Controlled request timeout");
      if (pickMode === "malformed") return ok({ ...learning, pickSignals: [] });
      const signal = { ...structuredClone(command.input), at: new Date().toISOString() };
      learning = { ...learning, pickSignals: [...(learning.pickSignals ?? []).filter(item => item.id !== signal.id), signal] };
      if (pickMode === "hold") return new Promise(resolve => { releasePick = () => resolve(ok(learning)); });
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
const selectedBody = "A different chosen version keeps its own verified evidence and natural voice. ".repeat(5);
const finalBody = "I checked the actual bill myself. Here are the measured costs and the reason I changed the service. ".repeat(5);
await ensureFactoryLoaded();
resetFactoryForTests({ version: 1, projects: [{ id: "work", accountId: "owner", profileId: "profile", title: "Concrete evidence", topic: "Concrete evidence", scriptId: "draft", activeStage: "script", autoEdit: false, createdAt: "2026-12-01", steps: [{ stage: "script", status: "done", summary: "Generated draft adopted", at: "2026-12-01" }] }], scripts: [{ id: "draft", projectId: "work", title: "Draft", body: originalBody, styleName: "voice", mode: "ai", adoptedAiDraft: originalBody, versions: [{ title: "Draft", script: originalBody }, { title: "Chosen alternative", script: selectedBody }], updatedAt: "2026-12-01T10:00:00Z" }] });
setProfileScope("owner", "profile", "profile");
useAppStore.setState({ page: "projects", workspace: { path: "/fixture/work", name: "Offline writing" }, activeProjectPath: "/fixture/work", activeSessionId: undefined,
  providers: [{ id: "offline", name: "Offline fixture", enabled: true, authKind: "none", supportedThinkingLevels: ["off"], defaultModelId: "fixture-model", models: [{ id: "fixture-model", name: "Offline model", thinkingLevels: ["off"] }] }],
  draftConfiguration: { providerId: "offline", modelId: "fixture-model" }, providerModels: {}, settings: { defaultProviderId: "offline", defaultModelId: "fixture-model", enterToSend: true }, recentModels: [], messages: [], plugins: [],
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

const pickCalls = () => commands("record-pick");
const pickButton = () => [...document.querySelectorAll('.work-version')].find(node => node.querySelector('strong')?.textContent === "Chosen alternative")?.querySelector('button');
async function start() {
  await ready(); await click('.work-script-versions summary');
  await wait(() => pickButton(), "Stored candidate button visible");
}
async function pick() {
  const button = pickButton(); check(button && !button.disabled, "Candidate selection enabled"); button.click();
  await wait(() => draft().body === selectedBody || document.querySelector('[role="alert"]'), "Version selection or error");
}
function edit(value) {
  const input = find('.work-script-body'); input.focus(); input.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(input, value);
  input.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: value }));
  input.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
}
function chosen() {
  check(draft().body === selectedBody && draft().adoptedAiDraft === selectedBody, "Selected AI version becomes the exact later-final baseline");
  check(draft().versions.some(item => item.script === originalBody), "Previous body remains recoverable");
  check(background().length === 0 && prompts.length === 0 && records().length === 0, "P2.4: version choice never starts edit analysis or records a final");
  check(pickCalls().length === 1 && pickCalls()[0].command.input.source === "pick", "P2.4: selection records one direct pick observation");
  const input = pickCalls()[0].command.input;
  check(input.chosen.text === selectedBody && input.rejected.text === originalBody, "Pick keeps the real chosen/rejected pair");
}
window.scriptPickProbe = async scenario => {
  await start();
  if (["select", "final", "visual"].includes(scenario)) {
    await pick(); chosen();
    if (scenario === "final") {
      edit(finalBody); await wait(() => draft().body === finalBody, "Real input changes selected version before final");
      check(prompts.length === 0 && records().length === 0, "Editor changes alone never trigger analysis");
      find('[data-action="confirm-script-final"]').click();
      await wait(() => records().length === 1 && prompts.length === 1, "Explicit final admits one edit analysis");
      check(records()[0].command.input.aiDraft === selectedBody && records()[0].command.input.text === finalBody, "Only selected last AI version is compared to frozen final");
      const text = prompts[0].content.split("EDIT_DATA:")[1].split("END_EDIT_DATA")[0], data = JSON.parse(text);
      check(data.changes.before.includes("different chosen version") && data.changes.after.includes("checked the actual bill"), "Actual analysis sees chosen AI to authored final, never abandoned AI pair");
      edit("Later editor changes"); await settle();
      check(prompts.length === 1 && records().length === 1 && final().input.text === finalBody, "Ordinary edits cannot mutate or replay final learning");
    }
  } else if (["402", "timeout", "malformed"].includes(scenario)) {
    pickMode = scenario; await pick();
    await wait(() => document.querySelector('[role="alert"]'), "Selection exposes retryable failure");
    check(draft().body === originalBody && draft().adoptedAiDraft === originalBody && background().length === 0 && prompts.length === 0, "Failed acknowledgement preserves current choice without analysis");
    const id = pickCalls()[0].command.input.id; pickMode = "ok"; await pick();
    await wait(() => draft().body === selectedBody && pickCalls().length === 2, "Explicit retry awaits new successful preference acknowledgement");
    check(draft().body === selectedBody && pickCalls().length === 2 && pickCalls()[1].command.input.id === id && learning.pickSignals.length === 1, "Explicit retry reuses one stable pick operation");
  } else if (["late-edit", "late-write", "late-owner", "duplicate"].includes(scenario)) {
    pickMode = "hold"; pickButton().click();
    if (scenario === "duplicate") pickButton().click();
    await wait(() => releasePick, "Selection waits on actual IPC acknowledgement");
    check(draft().body === originalBody, "No selection before acknowledgement");
    if (scenario === "late-edit") { edit("My newer manual prose"); await wait(() => draft().body === "My newer manual prose", "Manual text saved while pick waits"); }
    if (scenario === "late-write") patchProject("work", { writeRequest: { id: "new-run", requestedAt: new Date().toISOString(), durationSeconds: 60, platforms: ["抖音"] } });
    if (scenario === "late-owner") changeAccount();
    releasePick();
    await wait(() => scenario === "duplicate" ? draft().body === selectedBody : document.querySelector('[role="alert"]'), "Late acknowledgement resolves safely");
    check(pickCalls().length === 1 && prompts.length === 0 && background().length === 0, "Duplicate/late selection never infers style edits");
    if (scenario !== "duplicate") check(draft().body === (scenario === "late-edit" ? "My newer manual prose" : originalBody), "Stale pick never replaces latest body");
  } else if (scenario === "asr") {
    const provenance = { kind: "asr", upload: "owned", jobId: "asr-job", accountId: "owner" };
    upsertScript({ ...draft(), versions: [{ title: "Chosen alternative", script: selectedBody, provenance }] }); await sleep(); await pick();
    check(draft().body === selectedBody && draft().recordingProvenance?.jobId === "asr-job" && !draft().adoptedAiDraft, "Canonical ASR provenance remains owned transcript");
    check(pickCalls().length === 0 && prompts.length === 0 && records().length === 0, "ASR is not an AI preference or final edit");
  } else throw Error("Unknown scenario " + scenario);
  verify(); return { scenario, realActions: true, noPolling: true, unexpectedBoundaries: unexpected.length, preferences: pickCalls().length, finalRecords: records().length, analysisPrompts: prompts.length };
};
window.scriptPickVisual = async language => {
  await i18n.changeLanguage(language); document.documentElement.lang = language;
  await window.scriptPickProbe("visual");
  const toggle = find('[data-work-discussion-toggle]'); if (toggle.getAttribute('aria-pressed') === 'true') toggle.click();
  find('.work-script-versions').open = false; await sleep();
  find('[data-action="confirm-script-final"]').scrollIntoView({block:"center"});
};
window.scriptPickLayout = () => {
  const button = find('[data-action="confirm-script-final"]'), r = button.getBoundingClientRect(), hit = document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
  return { rootWidth: document.documentElement.scrollWidth, confirm: { x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height }, label: button.textContent, disabled:button.disabled, hitTarget:hit===button||button.contains(hit), chosen:draft().body===selectedBody, pickOnly:pickCalls().length===1&&prompts.length===0&&records().length===0, overflow:[...document.querySelectorAll('.work-script-tools,.work-stage-scroll,.work-stage-footer,.work-writing-settings')].filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>n.className) };
};
