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
import { currentFactory, ensureFactoryLoaded, flushFactory, normalizeFactory, resetFactoryForTests, useFactory } from "../src/features/content-factory/store";
import { factoryText } from "../src/features/content-factory/text";
import { Button } from "../src/components/ui";
import { toggleWorkDiscussion, useWorkDiscussion } from "../src/features/content-factory/workDiscussion";
import "../src/features/content-factory/content-factory.css";
import "../src/styles/tokens.css";
import "../src/styles/ui-kit.css";

// Real ProjectPage, ProjectAgent, Composer, app-store actions and factory store.
// Only host IPC/HTTP responses and the wall clock are controlled.
const check = (value, message) => { if (!value) throw Error(message); };
// Two animation frames flush React effects without arbitrary wall-clock sleeps.
const frames = async () => { await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame); };
const wait = async (predicate, label, ms = 3000) => { const end = performance.now() + ms; while (!predicate()) { if (performance.now() > end) throw Error("Timed out: " + label); await frames(); } };
const find = selector => { const value = document.querySelector(selector); check(value, "Missing " + selector); return value; };
const click = async selector => { const value = find(selector); check(!value.disabled, "Disabled " + selector); value.click(); await frames(); };
const restarted = JSON.parse(localStorage.getItem("write-turn-restart") || "null");
const sessions = restarted?.sessions ?? [], prompts = restarted?.prompts ?? [], queued = restarted?.queued ?? [], steers = restarted?.steers ?? [], unexpected = [], saves = [];
let rejectOrdinary = false, holdRepair = false, releaseRepair, repairSettled = false, holdButton = false, releaseButton;
let promptMode = "accept", hostListener, messageNumber = restarted?.messageNumber ?? 0;
const nativeNow = Date.now.bind(Date); let clockOffset = 0;
Date.now = () => nativeNow() + clockOffset;
window.piDesktop = { platform: "darwin", on: () => () => {}, invoke: async channel => {
  if (channel === IPC.invoke.modesRunGet) return { ok: true, data: { run: null } };
  if (channel === IPC.invoke.liveVoiceStatus) return { ok: true, data: { status: "unavailable", available: false } };
  if (channel === IPC.invoke.settingsGet) return { ok: true, data: { enterToSend: true } };
  unexpected.push("IPC:" + channel); throw Error("Unexpected IPC boundary");
} };
Object.assign(api, {
  loadNexcutFactory: async () => null, saveNexcutFactory: async value => { saves.push(structuredClone(value)); },
  nexcutAccountStatus: async () => ({ loggedIn: true, user: { id: "owner" } }),
  getProject: async () => ({ workspace: { path: "/fixture/work", name: "Offline writing" } }),
  setProject: async path => ({ workspace: { path, name: "Offline writing" } }),
  listNexcutStyles: async () => [], listSessions: async () => ({ sessions: sessions.map(({ messages, ...summary }) => ({ ...summary, messageCount: messages.length })) }),
  createSession: async input => { const session = { ...input, id: "work-session", source: "desktop", createdAt: "2026-12-01", updatedAt: "2026-12-01", messageCount: 0, messages: [] }; sessions.push(session); return { session }; },
  getSession: async id => ({ session: structuredClone(sessions.find(session => session.id === id)) }),
  configureSession: async (id, config) => { const session = sessions.find(session => session.id === id); Object.assign(session, config); return { session: structuredClone(session) }; },
  pendingPlans: async () => ({ plans: [], state: "inactive" }), pendingInteractive: async () => ({ asks: [], permissions: [] }),
  getTodos: async sessionId => ({ sessionId, todos: [], revision: 0 }), listQueuedPrompts: async () => ({ entries: rejectOrdinary ? [] : queued.map((item, index) => ({ ...item, id: "queued-" + index, status: "queued", createdAt: new Date().toISOString() })) }),
  onHostStatus: () => () => {}, backgroundTasksList: async () => ({ tasks: [] }), onBackgroundTasksChanged: () => () => {},
  onAgentEvent: listener => { hostListener = listener; return () => { hostListener = undefined; }; },
  queuePrompt: async input => {
    queued.push(structuredClone(input));
    if (rejectOrdinary) throw Error("Controlled ordinary queue rejection");
    return { ...input, id: "queued-" + (queued.length - 1), status: "queued", createdAt: new Date().toISOString() };
  },
  steer: async input => {
    steers.push(structuredClone(input));
    if (rejectOrdinary) throw Error("Controlled ordinary steering rejection");
    sessions.find(session => session.id === input.sessionId).messages.push({ id: input.messageId, role: "user", status: "complete", createdAt: new Date().toISOString(), content: input.content, steering: true });
    return { accepted: true };
  },
  prompt: async input => {
    prompts.push(structuredClone(input));
    check(input.sessionId === "work-session", "Write/repair use the same owned local session");
    if (holdButton && prompts.length === 1) {
      const optimistic = useAppStore.getState().messages.find(message => message.id === input.messageId);
      check(optimistic?.role === "user" && optimistic.content === input.content, "Host admission sees the actual optimistic button user row");
      await new Promise(resolve => { releaseButton = resolve; });
    }
    if (promptMode === "false-first") return { accepted: false };
    if (promptMode === "402") throw Object.assign(Error("402: insufficient credits"), { code: "INSUFFICIENT_CREDITS", status: 402 });
    if (rejectOrdinary && input.content.endsWith("Only discuss the evidence. Do not replace the current body.")) return { accepted: false };
    if (holdRepair && prompts.length === 2) {
      holdRepair = false;
      await new Promise((resolve, reject) => { releaseRepair = fail => { repairSettled = true; fail ? reject(Error("Controlled late repair rejection")) : resolve(); }; });
    }
    const session = sessions.find(session => session.id === input.sessionId);
    session.messages.push({ id: input.messageId, role: "user", status: "complete", createdAt: new Date().toISOString(), content: input.content });
    return { accepted: true };
  },
});
window.fetch = async (input, init = {}) => {
  const path = new URL(String(input)).pathname, method = init.method || "GET";
  let data;
  if (path === "/api/presets" && method === "GET") return new Response("[]");
  if (path === "/api/cloud/content/avatars" && method === "GET") data = { avatars: [] };
  else if (path === "/api/cloud/content/inspirations" && method === "GET") data = { items: [], nextCursor: null };
  else if (path === "/api/cloud/content/profiles" && method === "GET") data = { profiles: [], defaultProfileId: "default" };
  else { unexpected.push(method + ":" + path); throw Error("Unexpected HTTP boundary"); }
  return new Response(JSON.stringify({ ok: true, data }));
};
await i18n.use(initReactI18next).init({ lng: "en", resources: { en: { translation: catalogs.en }, "zh-CN": { translation: catalogs["zh-CN"] } }, interpolation: { escapeValue: false } });
await ensureFactoryLoaded();
resetFactoryForTests({ version: 1, projects: [{ id: "work", title: "Check the actual bill", topic: "Check the actual bill", scriptId: "draft", activeStage: "script", durationSeconds: 60, steps: [{ stage: "script", status: "done", summary: "Existing selected body", at: "2026-12-01" }], createdAt: "2026-12-01" }], scripts: [{ id: "draft", title: "Draft", body: "用户已确认的当前正文。核对每项费用之后，再根据自己的需要作判断。", projectId: "work", creationBrief: "Use concrete evidence and ordinary spoken paragraphs.", updatedAt: "2026-12-01" }] });
if (restarted) resetFactoryForTests(normalizeFactory(restarted.factory));
useAppStore.setState({ page: "projects", workspace: { path: "/fixture/work", name: "Offline writing" }, activeProjectPath: "/fixture/work", activeSessionId: undefined,
  providers: [{ id: "offline", name: "Offline fixture", enabled: true, authKind: "none", supportedThinkingLevels: ["off"], defaultModelId: "fixture-model", models: [{ id: "fixture-model", name: "Offline model", thinkingLevels: ["off"] }] }],
  providerModels: {}, settings: { defaultProviderId: "offline", defaultModelId: "fixture-model", enterToSend: true }, recentModels: [], messages: [], plugins: [],
});
const originalActions = Object.fromEntries(["sendPrompt", "steerPrompt", "enqueuePrompt", "selectSession", "refreshSessions", "handleAgentEvent"].map(key => [key, useAppStore.getState()[key]]));
function App() {
  const { state } = useFactory(), discussion = useWorkDiscussion(); useTranslation();
  useEffect(() => api.onAgentEvent(event => useAppStore.getState().handleAgentEvent(event)), []);
  return <div className="fixture-shell main-pane"><div className="main-titlebar fixture-chrome" /><Button className="app-work-panel-toggle no-drag" data-work-discussion-toggle aria-label="Toggle work discussion" aria-pressed={discussion.open} onClick={toggleWorkDiscussion}>◧</Button><div className="route-surface route-page"><div className="nexcut-hub"><ProjectPage project={state.projects[0]} script={state.scripts[0]} tx={factoryText(i18n.language)} onBack={() => {}} /></div></div></div>;
}
const root = createRoot(document.getElementById("root"));
flushSync(() => root.render(<App />));
const project = () => currentFactory().projects[0], draft = () => currentFactory().scripts[0];
const block = (tag, value) => "```" + tag + "\n" + JSON.stringify(value) + "\n```";
const body = "先把账单上的每项费用核对清楚，再比较真正用得上的服务。记录已经确认的数字，把尚未知道的部分留给自己核实。用实际支出做判断，不要因为促销提示就着急下单。".repeat(5).slice(0, 292);
const titles = ["先核对账单", "算清真实费用"];
const valid = (id, title = titles[0], script = body) => block("nexcut-script", { requestId: id, title, titles, script, angle: "Compare verified costs", summary: "A usable spoken draft" }) + "\n" + block("nexcut-publish", { platforms: [{ platform: "抖音", titles, covers: ["先算清楚"], openings: ["先看你实际付了多少。"] }] });
const event = (value, sessionId = "work-session") => { check(hostListener, "Host event subscriber is connected"); hostListener({ sessionId, ts: Date.now(), event: value }); };
async function reply(content, { running = false, id = "assistant-" + ++messageNumber, sessionId = "work-session" } = {}) {
  const message = { id, role: "assistant", status: running ? "streaming" : "complete", content, createdAt: new Date().toISOString() };
  const session = sessions.find(session => session.id === sessionId); if (session) session.messages.push(message);
  event({ type: running ? "message_start" : "message_end", message }, sessionId);
  if (!running) event({ type: "agent_end" }, sessionId);
  await frames(); return id;
}
async function begin() {
  await wait(() => document.querySelector('.cf-project-agent-panel .composer-input'), "Shared Composer and real owned session ready");
  check(sessions.length === 1 && prompts.length === 0, "Opening discussion creates one session but sends no prompt");
  const button = find('[data-action="work-write-script"]'); button.click(); button.click();
  await wait(() => prompts.length === 1 && project().writeRequest, "Public Write button sends exactly one request");
  await frames();
  const request = project().writeRequest;
  check(prompts[0].content.includes(request.id) && prompts[0].content.includes("Use concrete evidence"), "Actual app-store prompt includes armed request and requirements");
  if (!["false-first", "402"].includes(promptMode)) check(find('[data-action="work-write-script"]').disabled, "Pending write disables duplicate admission");
  return request.id;
}
function verify() {
  check(!unexpected.length, "No unexpected IPC/HTTP boundaries: " + unexpected.join(", "));
  for (const [key, action] of Object.entries(originalActions)) check(useAppStore.getState()[key] === action, "Real app-store action retained: " + key);
}
const initialBody = "用户已确认的当前正文。核对每项费用之后，再根据自己的需要作判断。";
const candidateTitle = "讨论候选，不要替换正文";
const candidateBody = "讨论里提出的另一种写法。" + body;
const scriptStep = () => project().steps?.find(step => step.stage === "script");
const candidateRow = () => [...document.querySelectorAll('.cf-project-agent-candidates > div')].find(node => node.querySelector('span')?.textContent === candidateTitle);
function editable(expected = initialBody) {
  check(draft().body === expected, "P2.3: ordinary discussion must not replace the selected body");
  const input = find('.work-script-body');
  check(input.value === expected && !input.readOnly && !input.disabled, "P2.3: current body is visible and unlocked");
  check(!find('[data-action="work-write-script"]').disabled, "P2.3: explicit Write remains available");
  check(!project().writeRequest && ["idle", "done"].includes(scriptStep()?.status), "P2.3: ordinary discussion durably retires write ownership and records idle/done");
}
async function candidate(expected = initialBody, add = false) {
  await wait(() => candidateRow(), "P2.3: requestId-bearing ordinary reply remains a visible candidate");
  editable(expected);
  const button = candidateRow().querySelector('button');
  check(button && !button.disabled, "P2.3: old requestId candidate can be added explicitly");
  if (add) {
    button.click();
    await wait(() => draft().versions?.some(version => version.script === candidateBody), "P2.3: explicit Add appends candidate");
    await wait(() => candidateRow()?.querySelector('button')?.disabled, "P2.3: duplicate Add is disabled");
    editable(expected);
  }
}
async function ordinary({ steer = false, reject = false } = {}) {
  const before = prompts.length + queued.length + steers.length;
  rejectOrdinary = reject;
  const input = find('.cf-project-agent-panel .composer-input');
  input.focus(); input.textContent = "Only discuss the evidence. Do not replace the current body.";
  input.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: input.textContent }));
  await frames();
  if (steer) input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", altKey: true, bubbles: true, cancelable: true }));
  else await click('.cf-project-agent-panel .send-btn:not(.stop-btn)');
  await wait(() => prompts.length + queued.length + steers.length > before, "Real Composer dispatch reaches host prompt/queue/steer boundary");
  await frames();
  const submitted = [...prompts, ...queued, ...steers].find(item => item.content.endsWith("Only discuss the evidence. Do not replace the current body."));
  check(submitted && !submitted.content.includes('"writeRequest":'), "Ordinary Composer dispatch omits automatic-write request context");
  if (reject) await wait(() => find('.composer-input').textContent.includes("Only discuss"), "Rejected ordinary send restores Composer draft");
}
async function normalAdoption() {
  const id = await begin(); await reply(valid(id));
  await wait(() => !project().writeRequest && draft().body === body, "Button-owned response auto-adopts once");
  check(draft().versions?.filter(version => version.script === body).length === 1 && scriptStep()?.status === "done", "Button adoption retains one version and completed script stage");
  check(![...document.querySelectorAll('.cf-project-agent-candidates > div span')].some(node => node.textContent === titles[0]), "Applied exact assistant message is not offered as a new script candidate");
  editable(body); return id;
}
async function reloadFactory() {
  const before = prompts.length, snapshot = structuredClone(currentFactory());
  flushSync(() => root.render(null));
  resetFactoryForTests(normalizeFactory(JSON.parse(JSON.stringify(snapshot))));
  flushSync(() => root.render(<App />));
  await wait(() => document.querySelector('.cf-project-agent-panel .composer-input'), "Real Work/Agent/Composer remount rebinds existing session");
  await frames(); check(prompts.length === before, "Remount/normalization sends no prompt or repair");
}
async function finishFailure() {
  await wait(() => project().writeRequest?.status === "failed", "Failure unlocks explicit recovery");
  check(draft().body === initialBody && !find('.work-script-body').readOnly && !find('[data-action="work-write-script"]').disabled, "Failed send/output never overwrites or locks existing body");
  check(document.querySelector('.work-run-card button') && scriptStep()?.status === "failed", "Failed write retains explicit retry and durable failed step");
}
window.writeTurnProbe = async scenario => {
  if (scenario === "button") {
    await normalAdoption();
  } else if (scenario === "button-fast-output") {
    holdButton = true;
    const id = await begin();
    await wait(() => releaseButton, "Button prompt paused before host admission response");
    await reply(valid(id));
    await wait(() => !project().writeRequest && draft().body === body, "Fast host answer is bound and adopted before admission resolves");
    releaseButton(); await frames();
    check(prompts.length === 1 && draft().versions?.filter(version => version.script === body).length === 1, "Late button ack cannot rearm or duplicate adoption");
    editable(body);
  } else if (scenario === "ordinary-unowned") {
    await wait(() => document.querySelector('.cf-project-agent-panel .composer-input'), "Ordinary discussion ready without a Write click");
    await ordinary(); await reply(valid("never-button-owned", candidateTitle, candidateBody));
    await candidate(initialBody, true);
  } else if (["pending-queue", "pending-steer", "pending-rejected", "revoke-remount", "revoke-restart"].includes(scenario)) {
    const id = await begin();
    if (scenario === "pending-steer") event({ type: "status", status: { phase: "running", currentTurnId: "button-turn" } });
    await ordinary({ steer: scenario === "pending-steer", reject: scenario === "pending-rejected" });
    check(scenario !== "pending-queue" || queued.length === 1, "Running Composer uses real host queue admission");
    check(scenario !== "pending-steer" || steers.length === 1, "Alt+Enter uses real host steering admission");
    if (scenario === "revoke-remount") await reloadFactory();
    if (scenario !== "revoke-remount") check(!project().writeRequest, "P2.3: ordinary Composer dispatch revokes pending button ownership");
    await reply(valid(id, candidateTitle, candidateBody));
    await candidate(initialBody, scenario === "pending-queue");
    if (scenario === "revoke-restart") { await checkpoint("revoked", id); return result(scenario, { restart: true }); }
  } else if (["consumed", "consumed-remount", "consumed-restart", "visual"].includes(scenario)) {
    const id = await normalAdoption();
    await ordinary(); await reply(valid(id, candidateTitle, candidateBody));
    await candidate(body, scenario === "consumed");
    check(draft().versions?.filter(version => version.script === body).length === 1, "Consumed request never duplicates the applied version");
    if (scenario === "consumed-remount") { await reloadFactory(); await candidate(body); }
    if (scenario === "consumed-restart") { await checkpoint("consumed", id); return result(scenario, { restart: true }); }
  } else if (["repair-fenced", "repair-late-reject", "format-fenced"].includes(scenario)) {
    const id = await begin(); holdRepair = true;
    await reply(scenario === "format-fenced" ? "Which angle should I use?" : valid(id, "过短，需要一次检查修复", "正文太短。"));
    await wait(() => releaseRepair, "Automatic repair is pending at host admission");
    check(prompts.length === 2 && project().writeRequest?.id === id, "One existing format/check repair is preserved before ordinary chat");
    event({ type: "status", status: { phase: "running", currentTurnId: "repair-turn" } });
    await ordinary({ steer: true });
    if (scenario !== "repair-late-reject") check(!project().writeRequest, "P2.3: ordinary chat revokes an in-flight repair");
    releaseRepair(scenario === "repair-late-reject");
    await wait(() => repairSettled, "Old repair send settles after revocation");
    await frames();
    check(draft().body === initialBody && !project().writeRequest, "P2.3: late repair rejection fallback cannot adopt the superseded answer");
    await reply(valid(id, candidateTitle, candidateBody)); await candidate();
    check(prompts.length === 2, "No third automatic format/check send after ordinary discussion");
  } else if (scenario === "format" || scenario === "check") {
    const id = await begin();
    await reply(scenario === "format" ? "Which angle should I use?" : valid(id, "过短，需要一次检查修复", "正文太短。"));
    await wait(() => prompts.length === 2, "Existing one automatic format/check repair preserved");
    check(prompts[1].content.includes(id), "Repair keeps requestId and owned session");
    await reply(valid(id));
    await wait(() => !project().writeRequest && draft().body === body, "Corrected button repair auto-adopts");
    check(prompts.length === 2 && draft().versions?.filter(version => version.script === body).length === 1, "One repair creates one adopted version only");
  } else if (["send-false", "send-402", "timeout", "malformed"].includes(scenario)) {
    if (scenario === "send-false") promptMode = "false-first";
    if (scenario === "send-402") promptMode = "402";
    const id = await begin();
    if (scenario === "timeout") { clockOffset += 15 * 60 * 1000 + 1; event({ type: "agent_end" }); }
    if (scenario === "malformed") {
      await reply("```nexcut-script\n{malformed}\n```");
      await wait(() => prompts.length === 2, "Malformed completed output gets one format repair");
      await reply("```nexcut-script\n{still malformed}\n```");
    }
    await finishFailure();
    await reply(valid(id, candidateTitle, candidateBody));
    check(draft().body === initialBody && project().writeRequest?.status === "failed", "Failed request never adopts late old-id output");
    await wait(() => candidateRow(), "Failed requestId output remains explicitly addable");
  } else throw Error("Unknown write-turn scenario " + scenario);
  return result(scenario);
};
function result(scenario, extra = {}) {
  verify(); return { scenario, prompts: prompts.length, queues: queued.length, steers: steers.length, realStoreActions: true, unexpectedBoundaries: unexpected.length, ...extra };
}
async function checkpoint(kind, id) {
  await flushFactory();
  check(saves.length, "Restart uses a document actually saved at the host boundary");
  localStorage.setItem("write-turn-restart", JSON.stringify({ kind, id, factory: saves.at(-1), sessions, prompts, queued, steers, messageNumber }));
}
window.writeTurnAfterRestart = async () => {
  check(restarted, "A fresh renderer must read the saved restart checkpoint");
  await wait(() => document.querySelector('.cf-project-agent-panel .composer-input'), "Restart rehydrates the same real host-owned discussion");
  const before = prompts.length;
  if (restarted.kind === "consumed") check(![...document.querySelectorAll('.cf-project-agent-candidates > div span')].some(node => node.textContent === titles[0]), "Applied exact message stays hidden after restart");
  await candidate(restarted.kind === "consumed" ? body : initialBody);
  await reply(valid(restarted.id, candidateTitle, candidateBody));
  await candidate(restarted.kind === "consumed" ? body : initialBody);
  check(prompts.length === before && sessions.length === 1, "Restart never repeats button send, repair or session creation");
  localStorage.removeItem("write-turn-restart"); return result("after-restart");
};
window.writeTurnVisual = async language => {
  await i18n.changeLanguage(language); document.documentElement.lang = language;
  await window.writeTurnProbe("visual");
  check(candidateRow(), "Visual fixture includes an old-id candidate beside the unchanged current body");
};
window.writeTurnLayout = () => {
  const rect = selector => { const n = typeof selector === "string" ? document.querySelector(selector) : selector; if (!n) return null; const r = n.getBoundingClientRect(); return { x: r.x, y: r.y, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; };
  return { width: innerWidth, rootWidth: document.documentElement.scrollWidth, main: rect('.work-main'), panel: rect('.cf-project-agent-panel'), candidate: rect(candidateRow()), add: rect(candidateRow()?.querySelector('button')), body: rect('.work-script-body'), write: rect('[data-action="work-write-script"]'), composer: rect('.composer-dock'), pane: rect('.session-pane'), candidateCount: document.querySelectorAll('.cf-project-agent-candidates > div').length, bodyUnchanged: draft().body === body, bodyUnlocked: !find('.work-script-body').readOnly, writeUnlocked: !find('[data-action="work-write-script"]').disabled, overflow: [...document.querySelectorAll('.cf-project-agent-candidates,.work-stage-footer,.cf-project-agent-panel,.composer-dock')].filter(n => n.scrollWidth > n.clientWidth + 1).map(n => n.className) };
};
