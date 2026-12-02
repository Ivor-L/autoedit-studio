import React, { useEffect } from "react";
import { IPC } from "@pi-desktop/shared";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import i18n from "i18next";
import { initReactI18next, useTranslation } from "react-i18next";
import { catalogs } from "@pi-desktop/i18n";
import { api } from "../src/lib/api";
import { useAppStore } from "../src/stores/app-store";
import { ProjectPage } from "../src/features/content-factory/ProjectPage";
import { currentFactory, ensureFactoryLoaded, normalizeFactory, resetFactoryForTests, useFactory } from "../src/features/content-factory/store";
import { loadProfiles } from "../src/features/content-factory/profileStore";
import { setProfileScope } from "../src/features/content-factory/profileScope";
import { baselineProfile } from "../src/features/content-factory/profiles";
import { selectPackaging } from "../src/features/content-factory/packagingPicks";
import { factoryText } from "../src/features/content-factory/text";
import { Button } from "../src/components/ui";
import { toggleWorkDiscussion, useWorkDiscussion } from "../src/features/content-factory/workDiscussion";
import "../src/features/content-factory/content-factory.css";
import "../src/styles/tokens.css";
import "../src/styles/ui-kit.css";

// Public Work UI and real stores/actions/adoption. Only IPC and HTTP boundaries
// are replaced. Packaging is exercised through its public service, not patched.
const check = (value, message) => { if (!value) throw Error(message); };
const sleep = (ms = 50) => new Promise(resolve => setTimeout(resolve, ms));
const wait = async (predicate, label) => { const end = performance.now() + 4000; while (!predicate()) { if (performance.now() > end) throw Error("Timed out: " + label); await sleep(20); } };
const find = selector => { const node = document.querySelector(selector); check(node, "Missing " + selector); return node; };
const click = async selector => { const node = find(selector); check(!node.disabled, "Disabled " + selector); node.click(); await sleep(); };
const input = async value => {
  const node = find('.work-script-body');
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(node, value);
  node.dispatchEvent(new Event("input", { bubbles: true })); await sleep();
};
// Hidden Electron windows can update activeElement without a native focusin.
// Deliver the same public DOM focus event so React observes a real edit session.
const focus = selector => { const node = find(selector); node.focus(); node.dispatchEvent(new FocusEvent("focusin", { bubbles: true })); };
const scenario = new URLSearchParams(location.search).get("scenario") || "rewrite";
const originalBody = "My own edited opening, never generated.\n\nSecond paragraph: the dated receipt is my evidence.\nA line break inside the evidence.\n\nLast paragraph: check your own bill before deciding.";
const originalTitle = "My independently edited title", originalTitles = ["My first own title", "My second own title", "My third title", "My fourth title", "My fifth title"];
const oldVersion = { title: "Earlier candidate", script: "An older complete candidate, not my current draft.", titles: ["Older one", "Older two", "Older three", "Older four", "Older five"] };
const phrase = "你先核对账单再决定。", generatedBody = phrase.repeat(Math.round(292 / Array.from(phrase).length));
const opening = "The explicitly selected new opening.";
const sessions = [], prompts = [], unexpected = [], saves = [], http = [], memoryCalls = [];
let owner = "owner", hostListener, generation = 0, pendingMemory;
let memoryMode = scenario.startsWith("opening-") ? scenario.slice(8) : "valid";
const profile = { ...baselineProfile("Offline creator", "Explain real bills"), id: "profile", revision: 1, createdAt: "2026-12-01", updatedAt: "2026-12-01" };
const response = data => new Response(JSON.stringify({ ok: true, data }));
window.piDesktop = { platform: "darwin", on: () => () => {}, invoke: async channel => {
  if (channel === IPC.invoke.modesRunGet) return { ok: true, data: { run: null } };
  if (channel === IPC.invoke.liveVoiceStatus) return { ok: true, data: { status: "unavailable", available: false } };
  if (channel === IPC.invoke.settingsGet) return { ok: true, data: { enterToSend: true } };
  unexpected.push("IPC:" + channel); throw Error("Unexpected IPC boundary: " + channel);
} };
Object.assign(api, {
  loadNexcutFactory: async () => null, saveNexcutFactory: async value => { saves.push(structuredClone(value)); },
  nexcutAccountStatus: async () => ({ loggedIn: true, user: { id: owner } }),
  getProject: async () => ({ workspace: { path: "/fixture/work", name: "Offline body history" } }),
  setProject: async path => ({ workspace: { path, name: "Offline body history" } }),
  listNexcutStyles: async () => [], listSessions: async () => ({ sessions: sessions.map(({ messages, ...summary }) => ({ ...summary, messageCount: messages.length })) }),
  createSession: async value => { check(value.purpose === "nexcut-work-discussion", "Owned discussion purpose"); const session = { ...value, id: "work-session", source: "desktop", createdAt: "2026-12-01", updatedAt: "2026-12-01", messageCount: 0, messages: [] }; sessions.push(session); return { session }; },
  getSession: async id => ({ session: structuredClone(sessions.find(session => session.id === id)) }),
  configureSession: async (id, config) => { const session = sessions.find(session => session.id === id); Object.assign(session, config); return { session: structuredClone(session) }; },
  pendingPlans: async () => ({ plans: [], state: "inactive" }), pendingInteractive: async () => ({ asks: [], permissions: [] }),
  getTodos: async sessionId => ({ sessionId, todos: [], revision: 0 }), listQueuedPrompts: async () => ({ entries: [] }),
  onHostStatus: () => () => {}, backgroundTasksList: async () => ({ tasks: [] }), onBackgroundTasksChanged: () => () => {},
  onAgentEvent: listener => { hostListener = listener; return () => { hostListener = undefined; }; },
  prompt: async value => { prompts.push(structuredClone(value)); check(value.sessionId === "work-session", "Write uses real owned discussion"); sessions[0].messages.push({ id: value.messageId, role: "user", status: "complete", content: value.content, createdAt: new Date().toISOString() }); return { accepted: true }; },
});
window.fetch = async (value, init = {}) => {
  const path = new URL(String(value)).pathname, method = init.method || "GET"; http.push({ path, method });
  if (method === "GET") {
    if (path === "/api/presets" || path === "/api/effects") return new Response("[]");
    if (path === "/api/cloud/content/avatars") return response({ items: [] });
    if (path === "/api/cloud/content/inspirations") return response({ items: [], nextCursor: null });
    if (path === "/api/cloud/content/profiles") return response({ profiles: [profile], defaultProfileId: "profile" });
    if (path === "/api/cloud/content/profiles/profile/context") return response({ profileId: "profile", profileRevision: 1, boundaries: [], memory: [] });
  }
  if (method === "POST" && path === "/api/cloud/content/profiles/profile/memory/actions") {
    const action = JSON.parse(init.body); memoryCalls.push(action);
    check(action.kind === "packaging" && action.confirmed, "Explicit opening observation only");
    if (memoryMode === "402") return new Response(JSON.stringify({ ok: false, error: { code: "INSUFFICIENT_CREDITS", message: "Controlled memory 402" } }), { status: 402 });
    if (memoryMode === "timeout") throw new DOMException("Controlled memory timeout", "TimeoutError");
    if (memoryMode === "malformed") return new Response("{not valid JSON");
    const value = () => response({ memory: { ...action, confirmedByUser: true, evidence: [] } });
    if (["race", "owner-late"].includes(memoryMode)) return new Promise(resolve => { pendingMemory = () => resolve(value()); });
    return value();
  }
  unexpected.push(method + ":" + path); throw Error("Unexpected HTTP boundary");
};
await i18n.use(initReactI18next).init({ lng: "en", resources: { en: { translation: catalogs.en }, "zh-CN": { translation: catalogs["zh-CN"] } }, interpolation: { escapeValue: false } });
await ensureFactoryLoaded(); await loadProfiles();
resetFactoryForTests({ version: 1, projects: [{ id: "work", accountId: "owner", profileId: "profile", title: "Check the actual bill", topic: "Check the actual bill", scriptId: "draft", activeStage: "script", autoEdit: false, publishCopy: { platforms: [{ platform: "抖音", titles: ["Check your bill"], covers: ["Read the receipt"], openings: [opening] }] }, createdAt: "2026-12-01" }], scripts: [{ id: "draft", title: originalTitle, titles: originalTitles, body: originalBody, mode: "own", versions: [oldVersion], projectId: "work", creationBrief: "Use concrete evidence and ordinary paragraphs.", updatedAt: "2026-12-01" }] });
useAppStore.setState({ page: "projects", workspace: { path: "/fixture/work", name: "Offline body history" }, activeProjectPath: "/fixture/work", activeSessionId: undefined,
  providers: [{ id: "offline", name: "Offline fixture", enabled: true, authKind: "none", supportedThinkingLevels: ["off"], defaultModelId: "fixture-model", models: [{ id: "fixture-model", name: "Offline model", thinkingLevels: ["off"] }] }],
  providerModels: {}, settings: { defaultProviderId: "offline", defaultModelId: "fixture-model", enterToSend: true }, recentModels: [], messages: [], plugins: [],
});
const originalActions = Object.fromEntries(["sendPrompt", "selectSession", "refreshSessions", "handleAgentEvent"].map(key => [key, useAppStore.getState()[key]]));
function App() {
  const { state } = useFactory(), discussion = useWorkDiscussion(); useTranslation();
  useEffect(() => api.onAgentEvent(event => useAppStore.getState().handleAgentEvent(event)), []);
  return <div className="fixture-shell main-pane"><div className="main-titlebar fixture-chrome" /><Button className="app-work-panel-toggle no-drag" data-work-discussion-toggle aria-label="Toggle work discussion" aria-pressed={discussion.open} onClick={toggleWorkDiscussion}>◧</Button><div className="route-surface route-page"><div className="nexcut-hub"><ProjectPage project={state.projects[0]} script={state.scripts[0]} tx={factoryText(i18n.language)} onBack={() => {}} /></div></div></div>;
}
const root = createRoot(document.getElementById("root")); flushSync(() => root.render(<App />));
const project = () => currentFactory().projects[0], script = () => currentFactory().scripts[0];
const canonical = value => JSON.stringify(value, (_key, item) => item && typeof item === "object" && !Array.isArray(item) ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b))) : item);
const stable = () => canonical(script());
const event = value => { check(hostListener, "Real host listener connected"); hostListener({ sessionId: "work-session", ts: Date.now(), event: value }); };
const block = (tag, value) => '```' + tag + '\n' + JSON.stringify(value) + '\n```';
const guard = expected => {
  check(!unexpected.length, "Unexpected boundaries: " + unexpected.join(","));
  check(prompts.length === expected, "No automatic model replay: " + prompts.length);
  check(http.filter(item => item.method !== "GET").every(item => item.path.endsWith("/memory/actions")), "No paid/model HTTP calls");
  for (const [key, action] of Object.entries(originalActions)) check(useAppStore.getState()[key] === action, "Real app action: " + key);
};
async function begin() {
  await wait(() => document.querySelector('.cf-project-agent-panel .composer-input'), "Owned discussion ready");
  check(sessions.length === 1 && prompts.length === 0, "Entry never sends");
  check(!script().versions.some(item => item.script === originalBody), "Initial own body is absent from versions");
  if (find('[data-work-discussion-toggle]').getAttribute("aria-pressed") === "true") await click('[data-work-discussion-toggle]');
}
async function startWrite() {
  await click('[data-action="work-write-script"]'); await wait(() => prompts.length === 1 && project().writeRequest, "Explicit write dispatch");
  check(prompts[0].content.includes(project().writeRequest.id), "Actual matching write request in host prompt");
  check(script().body === originalBody, "Starting Write retains current own body");
}
async function deliver() {
  const request = project().writeRequest;
  const message = { id: "write-answer", role: "assistant", status: "complete", createdAt: new Date().toISOString(), content: block("nexcut-script", { requestId: request.id, title: "Generated draft", titles: ["核对账单", "看看实际费用", "先查自己的单据", "比较每月开支", "决定之前算清楚"], script: generatedBody, angle: "Show the actual cost", summary: "Concrete comparison" }) + "\n" + block("nexcut-publish", { platforms: [{ platform: "抖音", titles: ["核对账单"], covers: ["先算账"], openings: [phrase] }] }) };
  sessions[0].messages.push(message); event({ type: "message_end", message }); event({ type: "agent_end" });
  await wait(() => !project().writeRequest && script().body === generatedBody, "Real host answer automatically selected");
  check(project().scriptCheck?.ok && project().publishCopy?.platforms[0].openings[0] === phrase, "Valid actual answer and publishing data adopted together: " + JSON.stringify(project().scriptCheck) + " / " + JSON.stringify(project().publishCopy));
}
function snapshot(body = originalBody, title = originalTitle, titles = originalTitles) {
  check(script().versions.some(item => item.script === body && item.title === title && JSON.stringify(item.titles) === JSON.stringify(titles)), "Entire previous body/title/titles snapshot is recoverable");
}
async function pick(body) {
  find('.work-script-versions').open = true;
  const article = [...document.querySelectorAll('.work-version')].find(node => node.querySelector('p').textContent === body);
  check(article, "Recoverable version visible to user"); const button = article.querySelector('button'); check(!button.disabled, "Version adoption enabled after write"); button.click();
  await wait(() => script().body === body, "Public version adopted");
}
async function reload() {
  const before = stable(); await wait(() => saves.length && canonical(saves.at(-1).scripts[0]) === before, "Host save boundary");
  resetFactoryForTests(normalizeFactory(structuredClone(saves.at(-1)))); flushSync(() => root.render(<App key={++generation} />)); await sleep(200);
  check(stable() === before && find('.work-script-body').value === script().body, "Normalize and remount retain current body and versions");
}
window.bodyHistoryProbe = async () => {
  await begin();
  if (["readonly", "rewrite", "failed-write"].includes(scenario)) {
    await startWrite();
    if (scenario === "readonly") {
      check(find('.work-script-body').readOnly, "Writing body textarea must be readonly");
      focus('.work-script-body'); await input("An actual input event must not overwrite a running write");
      check(script().body === originalBody, "Running write rejects actual body input event");
      find('.work-script-versions').open = true;
      check([...document.querySelectorAll('.work-version button')].every(button => button.disabled), "Version adoption disabled while writing");
      await click('[data-work-stage="topic"]'); check(find('[data-active-work-stage="topic"]'), "Stage navigation remains enabled while writing");
      await click('[data-work-stage="script"]'); check(find('.work-script-body').readOnly, "Writing lock survives stage navigation");
    } else if (scenario === "failed-write") {
      const message = { id: "failed-answer", role: "assistant", status: "error", error: "Controlled host write failure", createdAt: new Date().toISOString(), content: "" };
      event({ type: "message_end", message }); event({ type: "agent_end" });
      await wait(() => project().writeRequest?.status === "failed", "Host failure unlocks write");
      check(!find('.work-script-body').readOnly && !find('[data-action="work-write-script"]').disabled, "Failed write unlocks editor and explicit retry");
      focus('.work-script-body'); await input(originalBody + "\nRecovered local edit."); snapshot(); guard(1);
      return { scenario, realActions: true, unexpectedBoundaries: unexpected.length };
    }
    await deliver(); snapshot();
    await pick(originalBody); check(script().title === originalTitle && JSON.stringify(script().titles) === JSON.stringify(originalTitles), "Recovery restores own title choices");
    await pick(generatedBody); snapshot();
    // A fresh focus session makes a current, not-yet-listed body, then picking
    // the older version must retain exactly that just-before text.
    const edited = generatedBody + "\nMy last-minute edit.";
    focus('.work-script-body'); await input(edited); await pick(oldVersion.script);
    check(script().versions.some(item => item.script === edited), "Selecting an older version retains just-before current body");
    await pick(edited); await reload(); guard(1);
  } else if (scenario === "manual") {
    focus('.work-script-body');
    check(document.activeElement === find('.work-script-body'), "Manual focus reaches actual textarea: " + document.activeElement?.outerHTML.slice(0,300));
    const pasted = "My multiline paste.\n\nEvery later paragraph remains.\nA second evidence line.";
    await input(pasted); await input(pasted + " a"); await input(pasted + " ab"); snapshot();
    check(script().versions.length === 2 && !script().versions.some(item => [pasted, pasted + " a"].includes(item.script)), "One focus/paste session coalesces original, not every keystroke: " + JSON.stringify(script().versions));
    focus('[data-script-requirement]'); focus('.work-script-body'); await input(pasted + " abc");
    check(script().versions.some(item => item.script === pasted + " ab"), "Next focus session snapshots its own original");
    await reload(); guard(0);
  } else {
    const before = stable();
    if (scenario === "opening-during") {
      await startWrite(); let failure; try { await selectPackaging("work", "抖音", "openings", opening); } catch (error) { failure = error; }
      check(failure && memoryCalls.length === 0 && stable() === before, "Running write blocks opening before memory request"); guard(1);
    } else if (["opening-race", "opening-owner-late"].includes(scenario)) {
      const result = selectPackaging("work", "抖音", "openings", opening).then(() => null, error => error);
      await wait(() => pendingMemory, "Deferred real memory HTTP boundary");
      if (scenario === "opening-race") await startWrite();
      else { owner = "other-owner"; setProfileScope(owner, "other-profile", "other-profile"); }
      pendingMemory(); check(await result, "Late opening rejected after scope/write changes");
      check(stable() === before && memoryCalls.length === 1, "Late opening cannot mutate body/history"); guard(scenario === "opening-race" ? 1 : 0);
    } else if (["opening-402", "opening-timeout", "opening-malformed"].includes(scenario)) {
      let failure; try { await selectPackaging("work", "抖音", "openings", opening); } catch (error) { failure = error; }
      check(failure && stable() === before && memoryCalls.length === 1, "Failed opening-memory response retains body/history");
      await sleep(250); await reload(); check(memoryCalls.length === 1, "Failure/remount never replay memory or paid work"); guard(0);
    } else {
      await selectPackaging("work", "抖音", "openings", opening); snapshot();
      check(script().body === opening + originalBody.slice(originalBody.indexOf("\n\n")), "Opening selection preserves every later paragraph and line");
      check(memoryCalls.length === 1, "One explicit packaging observation"); await reload(); guard(0);
    }
  }
  return { scenario, realActions: true, unexpectedBoundaries: unexpected.length };
};
window.bodyHistoryVisual = async language => {
  await i18n.changeLanguage(language); document.documentElement.lang = language; await begin(); await startWrite();
  check(find('.work-script-body').readOnly, "Writing body textarea must be readonly");
  find('.work-script-body').scrollIntoView({ block: "center" }); await sleep(100); guard(1);
};
window.bodyHistoryLayout = () => {
  const node = find('.work-script-body'), r = node.getBoundingClientRect();
  return { rootWidth: document.documentElement.scrollWidth, rect: { x: r.x, y: r.y, right: r.right, bottom: r.bottom, width: r.width, height: r.height }, hitTarget: node === document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2), readOnly: node.readOnly, label: node.getAttribute("aria-label"), writing: Boolean(project().writeRequest), bodyUnchanged: script().body === originalBody, prompts: prompts.length, unexpectedBoundaries: unexpected.length };
};
window.bodyHistoryVisualReady = async () => { await deliver(); snapshot(); find('.work-script-versions').open = true; find('.work-script-body').scrollIntoView({ block: "center" }); await sleep(100); guard(1); };
window.bodyHistoryVisualInput = async () => { await input("Synthetic body input while busy"); check(script().body === originalBody, "Running write rejects actual body input event"); };
