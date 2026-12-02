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
import { currentFactory, ensureFactoryLoaded, patchProject, resetFactoryForTests, useFactory } from "../src/features/content-factory/store";
import { factoryText } from "../src/features/content-factory/text";
import { Button } from "../src/components/ui";
import { toggleWorkDiscussion, useWorkDiscussion } from "../src/features/content-factory/workDiscussion";
import "../src/features/content-factory/content-factory.css";
import "../src/styles/tokens.css";
import "../src/styles/ui-kit.css";

// Real ProjectPage, ProjectAgent, Composer, app-store actions and factory store.
// Only host IPC/HTTP responses and the wall clock are controlled.
const check = (value, message) => { if (!value) throw Error(message); };
const sleep = (ms = 50) => new Promise(resolve => setTimeout(resolve, ms));
const wait = async (predicate, label, ms = 3000) => { const end = performance.now() + ms; while (!predicate()) { if (performance.now() > end) throw Error("Timed out: " + label); await sleep(20); } };
const find = selector => { const value = document.querySelector(selector); check(value, "Missing " + selector); return value; };
const click = async selector => { const value = find(selector); check(!value.disabled, "Disabled " + selector); value.click(); await sleep(); };
const sessions = [], prompts = [], unexpected = [], saves = [];
let owner = "owner", promptMode = "accept", hostListener, messageNumber = 0, gateAccount = false;
let pendingAccount;
const nativeNow = Date.now.bind(Date); let clockOffset = 0;
Date.now = () => nativeNow() + clockOffset;
window.piDesktop = { platform: "darwin", on: () => () => {}, invoke: async channel => {
  if (channel === IPC.invoke.modesRunGet) return { ok: true, data: { run: null } };
  if (channel === IPC.invoke.liveVoiceStatus) return { ok: true, data: { status: "unavailable", available: false } };
  if (channel === IPC.invoke.settingsGet) return { ok: true, data: { enterToSend: true } };
  unexpected.push("IPC:" + channel); throw Error("Unexpected IPC boundary");
} };
Object.assign(api, {
  loadNexcutFactory: async () => null, saveNexcutFactory: async value => { saves.push(value); },
  nexcutAccountStatus: async () => {
    if (gateAccount) { gateAccount = false; return new Promise(resolve => { pendingAccount = () => resolve({ loggedIn: true, user: { id: "owner" } }); }); }
    return { loggedIn: true, user: { id: owner } };
  },
  getProject: async () => ({ workspace: { path: "/fixture/work", name: "Offline writing" } }),
  setProject: async path => ({ workspace: { path, name: "Offline writing" } }),
  listNexcutStyles: async () => [], listSessions: async () => ({ sessions: sessions.map(({ messages, ...summary }) => ({ ...summary, messageCount: messages.length })) }),
  createSession: async input => { const session = { ...input, id: "work-session", source: "desktop", createdAt: "2026-12-01", updatedAt: "2026-12-01", messageCount: 0, messages: [] }; sessions.push(session); return { session }; },
  getSession: async id => ({ session: structuredClone(sessions.find(session => session.id === id)) }),
  configureSession: async (id, config) => { const session = sessions.find(session => session.id === id); Object.assign(session, config); return { session: structuredClone(session) }; },
  pendingPlans: async () => ({ plans: [], state: "inactive" }), pendingInteractive: async () => ({ asks: [], permissions: [] }),
  getTodos: async sessionId => ({ sessionId, todos: [], revision: 0 }), listQueuedPrompts: async () => ({ entries: [] }),
  onHostStatus: () => () => {}, backgroundTasksList: async () => ({ tasks: [] }), onBackgroundTasksChanged: () => () => {},
  onAgentEvent: listener => { hostListener = listener; return () => { hostListener = undefined; }; },
  prompt: async input => {
    prompts.push(structuredClone(input));
    check(input.sessionId === "work-session", "Write/repair use the same owned local session");
    if (promptMode === "error" && prompts.length > 1) throw Error("Controlled repair admission unavailable");
    if (promptMode === "false" && prompts.length > 1) return { accepted: false };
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
resetFactoryForTests({ version: 1, projects: [{ id: "work", title: "Check the actual bill", topic: "Check the actual bill", scriptId: "draft", activeStage: "script", durationSeconds: 60, createdAt: "2026-12-01" }], scripts: [{ id: "draft", title: "Draft", body: "", projectId: "work", creationBrief: "Use concrete evidence and ordinary spoken paragraphs.", updatedAt: "2026-12-01" }] });
useAppStore.setState({ page: "projects", workspace: { path: "/fixture/work", name: "Offline writing" }, activeProjectPath: "/fixture/work", activeSessionId: undefined,
  providers: [{ id: "offline", name: "Offline fixture", enabled: true, authKind: "none", supportedThinkingLevels: ["off"], defaultModelId: "fixture-model", models: [{ id: "fixture-model", name: "Offline model", thinkingLevels: ["off"] }] }],
  providerModels: {}, settings: { defaultProviderId: "offline", defaultModelId: "fixture-model", enterToSend: true }, recentModels: [], messages: [], plugins: [],
});
const originalActions = Object.fromEntries(["sendPrompt", "selectSession", "refreshSessions", "handleAgentEvent"].map(key => [key, useAppStore.getState()[key]]));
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
const valid = id => block("nexcut-script", { requestId: id, title: titles[0], titles, script: body, angle: "Compare verified costs", summary: "A usable spoken draft" }) + "\n" + block("nexcut-publish", { platforms: [{ platform: "抖音", titles, covers: ["先算清楚"], openings: ["先看你实际付了多少。"] }] });
const invalid = (kind, id) => {
  if (kind === "missing-id") return block("nexcut-script", { title: "A draft", titles: ["One", "Two", "Three", "Four", "Five"], script: body });
  if (kind === "bad-json") return "```nexcut-script\n{bad json}\n```";
  if (kind === "two-blocks") return valid(id) + "\n" + block("nexcut-script", { requestId: id, title: "Conflicting draft", script: body });
  return "Which angle would you like me to use?";
};
const event = (value, sessionId = "work-session") => { check(hostListener, "Host event subscriber is connected"); hostListener({ sessionId, ts: Date.now(), event: value }); };
async function reply(content, { running = false, id = "assistant-" + ++messageNumber, sessionId = "work-session" } = {}) {
  const message = { id, role: "assistant", status: running ? "streaming" : "complete", content, createdAt: new Date().toISOString() };
  const session = sessions.find(session => session.id === sessionId); if (session) session.messages.push(message);
  event({ type: running ? "message_start" : "message_end", message }, sessionId);
  if (!running) event({ type: "agent_end" }, sessionId);
  await sleep(100); return id;
}
async function begin() {
  await wait(() => document.querySelector('.cf-project-agent-panel .composer-input'), "Shared Composer and real owned session ready");
  check(sessions.length === 1 && prompts.length === 0, "Opening discussion creates one session but sends no prompt");
  const button = find('[data-action="work-write-script"]'); button.click(); button.click();
  await wait(() => prompts.length === 1 && project().writeRequest, "Public Write button sends exactly one request");
  await sleep(80);
  const request = project().writeRequest;
  check(prompts[0].content.includes(request.id) && prompts[0].content.includes("Use concrete evidence"), "Actual app-store prompt includes armed request and requirements");
  check(find('[data-action="work-write-script"]').disabled, "Pending write disables duplicate admission");
  return request.id;
}
async function repair(kind) {
  const id = await begin(); await reply(invalid(kind, id));
  await wait(() => prompts.length === 2, "one automatic format follow-up after invalid completed reply");
  const feedback = prompts[1].content.split("USER_REQUEST:").at(-1);
  check(feedback.includes(id) && feedback.includes("nexcut-script") && feedback.includes("nexcut-publish"), "Format follow-up echoes current requestId and canonical blocks");
  check(project().writeRequest.id === id && project().writeRequest.formatRetried === true && project().writeRequest.formatHandledMessageIds.length >= 1, "One repair is durably marked before admission");
  await sleep(150); check(prompts.length === 2, "Rerender of first invalid output never sends another repair");
  return id;
}
async function failed() {
  await wait(() => project().writeRequest?.status === "failed", "Failed write status");
  await wait(() => document.querySelector('.work-run-card button'), "Explicit Retry visible");
  check(!find('.work-run-card button').disabled && !find('[data-action="work-write-script"]').disabled, "Failure restores public retry/write controls");
  check(project().steps.find(step => step.stage === "script")?.status === "failed", "Failure is persisted on the script step");
}
function verify() {
  check(!unexpected.length, "No unexpected IPC/HTTP boundaries: " + unexpected.join(", "));
  for (const [key, action] of Object.entries(originalActions)) check(useAppStore.getState()[key] === action, "Real app-store action retained: " + key);
}
window.writeRecoveryProbe = async scenario => {
  if (["question", "missing-id", "bad-json", "two-blocks"].includes(scenario)) {
    const id = await repair(scenario); await reply(invalid(scenario, id)); await failed();
    check(prompts.length === 2 && draft().body === "", "Second invalid reply fails without a third automatic send or fabricated draft");
    await reply(valid(id)); check(project().writeRequest.status === "failed" && draft().body === "", "Late valid output cannot adopt a failed request");
    const retry = find('.work-run-card button'); retry.click(); retry.click();
    await wait(() => prompts.length === 3 && project().writeRequest?.id !== id, "Explicit Retry starts one new requestId");
    check(!project().writeRequest.formatRetried && prompts[2].content.includes(project().writeRequest.id), "Explicit retry has a fresh format budget and matching prompt");
  } else if (scenario === "writing-phases" || scenario === "recover-rejected-phases") {
    const id = await begin();
    const value={requestId:id,title:titles[0],titles,script:body,steps:["topic","script","flow","tone","packaging","check"].map(stage=>({stage,status:"done",summary:"Actual "+stage+" work"}))};
    const content=block("nexcut-script",value)+"\n"+block("nexcut-publish",{platforms:[{platform:"抖音",titles,covers:[],openings:[]}]});
    if(scenario === "writing-phases") await reply(content);
    else {
      const prior=project().writeRequest, stamp=new Date().toISOString();
      const row={id:"already-complete",role:"assistant",status:"complete",content,createdAt:stamp};sessions[0].messages.push(row);
      patchProject("work",{writeRequest:{...prior,status:"failed",formatRetried:true},steps:[{stage:"script",status:"failed",summary:"Old parser rejected writing metadata",at:stamp}]});
      useAppStore.setState({messages:[...useAppStore.getState().messages,row],runningSessions:{}});
    }
    await wait(()=>!project().writeRequest&&draft().body===body,"Actual six writing phases deliver or recover body on left");
    check(find('.work-script-body').value===body&&prompts.length===1,"Body appears without format repair or paid replay");
    check(!project().steps.some(step=>["presenter","edit","cover","publish"].includes(step.stage)&&step.status==="done"),"Writing substeps never claim media completion");
  } else if (scenario === "corrected") {
    const id = await repair("question"); await reply(valid(id));
    await wait(() => !project().writeRequest && draft().body === body, "Corrected usable prose adopted");
    const compatibility = [titles[0]];
    check(JSON.stringify(draft().titles) === JSON.stringify(compatibility) && draft().versions.length === 1 && JSON.stringify(draft().versions[0].titles) === JSON.stringify(compatibility), "Compatibility draft/version retain first Douyin title without padding");
    check(JSON.stringify(project().publishCopy.platforms[0].titles) === JSON.stringify(titles), "All actual publishing titles remain in their platform group");
    const issue = project().scriptCheck.issues.find(issue => issue.code === "title-count");
    check(issue?.count === 2 && issue.expected === 5 && !project().scriptCheck.ok, "Actual title count is a retained review issue");
    await click('.work-script-check summary');
    check(find('.work-script-check').textContent.includes("Only 2 titles; expected 5") && find('.work-script-check').open, "Title-count check visible on real Work page");
    check(find('.work-script-body').value === body && prompts.length === 2 && project().steps.find(step => step.stage === "script").status === "done", "Usable body delivered without extra quality regeneration");
  } else if (scenario === "admission-error" || scenario === "admission-false") {
    await begin(); promptMode = scenario === "admission-error" ? "error" : "false"; await reply(invalid("question"));
    await wait(() => prompts.length === 2, "One repair admission attempted"); await failed();
    check(prompts.length === 2 && draft().body === "", "Rejected repair cannot loop or invent an adopted draft");
  } else if (scenario === "timeout") {
    const id = await begin(); clockOffset += 15 * 60 * 1000 + 1;
    event({ type: "agent_end" }); await failed();
    check(project().writeRequest.id === id && prompts.length === 1 && draft().body === "", "Expired output-free request fails with no model replay");
  } else if (scenario === "fresh-output") {
    const id = await begin(); clockOffset += 14 * 60 * 1000;
    await reply("Continuing with the verified bill comparison.", { running: true });
    clockOffset += 2 * 60 * 1000;
    event({ type: "agent_start" }); await sleep();
    check(project().writeRequest.id === id && project().writeRequest.status !== "failed" && prompts.length === 1, "Fresh streaming output resets inactivity beyond original fifteen-minute deadline");
    await reply(valid(id)); await wait(() => !project().writeRequest && draft().body === body, "Fresh-output request still adopts normally");
  } else if (scenario === "owner-send" || scenario === "session-send") {
    const id = await begin(); gateAccount = true; await reply(invalid("question", id));
    await wait(() => pendingAccount, "Repair waiting on real account boundary");
    if (scenario === "owner-send") { owner = "other-owner"; window.dispatchEvent(new Event("nexcut-account-changed")); }
    else { sessions.push({ id: "other-session", title: "Other conversation", projectPath: "/fixture/work", source: "desktop", messages: [], providerId: "offline", modelId: "fixture-model" }); await useAppStore.getState().refreshSessions(); await useAppStore.getState().selectSession("other-session", { presentation: "preserve-route" }); }
    pendingAccount(); await sleep(200);
    check(prompts.length === 1 && draft().body === "", "Changed owner/session blocks late format send");
    await reply(valid(id)); check(draft().body === "" && prompts.length === 1, "Changed owner/session also blocks late adoption");
  } else if (scenario === "owner-adopt" || scenario === "session-adopt") {
    const id = await begin();
    if (scenario === "owner-adopt") { owner = "other-owner"; window.dispatchEvent(new Event("nexcut-account-changed")); await sleep(); }
    else { sessions.push({ id: "other-session", title: "Other conversation", projectPath: "/fixture/work", source: "desktop", messages: [], providerId: "offline", modelId: "fixture-model" }); await useAppStore.getState().refreshSessions(); await useAppStore.getState().selectSession("other-session", { presentation: "preserve-route" }); }
    await reply(valid(id)); check(draft().body === "" && prompts.length === 1, "Late canonical reply cannot adopt under another owner/session");
  }
  verify(); return { scenario, prompts: prompts.length, sessionCreates: sessions.filter(session => session.id === "work-session").length, realStoreActions: true, unexpectedBoundaries: unexpected.length };
};
window.writeRecoveryVisual = async (language, state) => {
  await i18n.changeLanguage(language); document.documentElement.lang = language;
  if (!project().writeRequest || project().writeRequest.status !== "failed") {
    if (!prompts.length) { const id = await repair("question"); await reply(invalid("question", id)); await failed(); }
    else await failed();
  }
  const toggle = find('[data-work-discussion-toggle]');
  if (toggle.getAttribute('aria-pressed') !== 'true') toggle.click();
  await sleep(100);
  if (state === "retry") {
    await click('.work-run-card button'); await wait(() => project().writeRequest.status !== "failed", "Visual explicit retry pending");
  }
  verify();
};
window.writeRecoveryLayout = () => {
  const rect = selector => { const n = document.querySelector(selector); if (!n) return null; const r = n.getBoundingClientRect(); return { x: r.x, y: r.y, right: r.right, bottom: r.bottom, width: r.width, height: r.height, scrollWidth: n.scrollWidth, clientWidth: n.clientWidth }; };
  return { width: innerWidth, rootWidth: document.documentElement.scrollWidth, main: rect('.work-main'), panel: rect('.cf-project-agent-panel'), card: rect('.work-run-card'), retry: rect('.work-run-card button'), write: rect('[data-action="work-write-script"]'), composer: rect('.composer-dock'), pane: rect('.session-pane'), stage: rect('.work-stage-scroll'), status: project().writeRequest?.status, overflow: [...document.querySelectorAll('.work-run-card,.work-run-card li,.work-stage-footer,.cf-project-agent-panel,.composer-dock')].filter(n => n.scrollWidth > n.clientWidth + 1).map(n => n.className) };
};
