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
import { currentFactory, ensureFactoryLoaded, patchProject, resetFactoryForTests, upsertScript, useFactory } from "../src/features/content-factory/store";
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
let quoteMode = "valid", paidMode = "valid", pendingQuote, pendingPaid; const quotes = [], paid = []; let visible = true; let displayedProjectId = "work";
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
  if (path === "/api/effects" && method === "GET") return new Response("[]");
  if (path === "/api/presets" && method === "GET") return new Response(JSON.stringify([{id: "clean", name: "Clean", description: "", tags: []}]));
  if (path.endsWith("/quote") && method === "POST") {
    quotes.push({path, body: JSON.parse(init.body)});
    if (quoteMode === "late") return new Promise(resolve => { pendingQuote = () => resolve(new Response(JSON.stringify({totalCredits: 23, estimateOnly: true, sufficient: true}))); });
    if (quoteMode === "402") return new Response("{}", {status: 402});
    if (quoteMode === "timeout") throw new DOMException("Controlled quote timeout", "TimeoutError");
    if (quoteMode === "malformed") return new Response(JSON.stringify({totalCredits: "free", estimateOnly: true}));
    return new Response(JSON.stringify({totalCredits: 23, estimateOnly: true, sufficient: quoteMode !== "insufficient"}));
  }
  if (path === "/api/cloud/content/presenter/jobs" && method === "POST") {
    paid.push({path, body: JSON.parse(init.body)});
    if (paidMode === "late") return new Promise(resolve => { pendingPaid = () => resolve(new Response(JSON.stringify({ok:true,data:{jobId:"presenter-job",jobIds:["presenter-job"],segmentCount:1}}))); });
    if (paidMode === "402") return new Response(JSON.stringify({ok:false,error:{code:"INSUFFICIENT_CREDITS",message:"Insufficient credits"}}), {status:402});
    if (paidMode === "timeout") throw new DOMException("Controlled submit timeout", "TimeoutError");
    data = {jobId:"presenter-job",jobIds:["presenter-job"],segmentCount:1};
  } else if (path === "/api/cloud/content/presenter/jobs/presenter-job" && method === "GET") data = {jobId:"presenter-job",status:"running"};
  else if (path === "/api/jobs" && method === "POST") { paid.push({path,body:JSON.parse(init.body)}); data = {id:"edit-job",status:"queued"}; }
  else if (path === "/api/uploads/from-url" && method === "POST") { paid.push({path,body:JSON.parse(init.body)}); return new Response(JSON.stringify({upload:"real-upload.mp4"})); }
  else
  if (path === "/api/cloud/content/avatars" && method === "GET") data = { items: [{id:"avatar",name:"Current avatar",voiceUrl:"https://offline.invalid/voice.mp3"}] };
  else if (path === "/api/cloud/content/inspirations" && method === "GET") data = { items: [], nextCursor: null };
  else if (path === "/api/cloud/content/profiles" && method === "GET") data = { profiles: [], defaultProfileId: "default" };
  else { unexpected.push(method + ":" + path); throw Error("Unexpected HTTP boundary"); }
  return new Response(JSON.stringify({ ok: true, data }));
};
await i18n.use(initReactI18next).init({ lng: "en", resources: { en: { translation: catalogs.en }, "zh-CN": { translation: catalogs["zh-CN"] } }, interpolation: { escapeValue: false } });
await ensureFactoryLoaded();
resetFactoryForTests({ version: 1, projects: [{ id: "work", title: "Check the actual bill", topic: "Check the actual bill", scriptId: "draft", activeStage: "script", durationSeconds: 37, avatarId:"avatar", autoEdit:false, editSetup:{preset:"clean"}, createdAt: "2026-12-01" }], scripts: [{ id: "draft", title: "Draft", body: "Current user-selected script", projectId: "work", creationBrief: "Use concrete evidence and ordinary spoken paragraphs.", updatedAt: "2026-12-01" }] });
useAppStore.setState({ page: "projects", workspace: { path: "/fixture/work", name: "Offline writing" }, activeProjectPath: "/fixture/work", activeSessionId: undefined,
  providers: [{ id: "offline", name: "Offline fixture", enabled: true, authKind: "none", supportedThinkingLevels: ["off"], defaultModelId: "fixture-model", models: [{ id: "fixture-model", name: "Offline model", thinkingLevels: ["off"] }] }],
  providerModels: {}, settings: { defaultProviderId: "offline", defaultModelId: "fixture-model", enterToSend: true }, recentModels: [], messages: [], plugins: [],
});
const originalActions = Object.fromEntries(["sendPrompt", "selectSession", "refreshSessions", "handleAgentEvent"].map(key => [key, useAppStore.getState()[key]]));
function App() {
  const { state } = useFactory(), discussion = useWorkDiscussion(); useTranslation();
  useEffect(() => api.onAgentEvent(event => useAppStore.getState().handleAgentEvent(event)), []);
  return visible ? <div className="fixture-shell main-pane"><div className="main-titlebar fixture-chrome" /><Button className="app-work-panel-toggle no-drag" data-work-discussion-toggle aria-label="Toggle work discussion" aria-pressed={discussion.open} onClick={toggleWorkDiscussion}>◧</Button><div className="route-surface route-page"><div className="nexcut-hub"><ProjectPage project={{...state.projects[0],id:displayedProjectId}} script={state.scripts[0]} tx={factoryText(i18n.language)} onBack={() => {}} /></div></div></div> : null;
}
const root = createRoot(document.getElementById("root"));
flushSync(() => root.render(<App />));

const project = () => currentFactory().projects[0];
const block = action => '```nexcut-action\n' + JSON.stringify({action}) + '\n```';
const remount = async () => { visible = false; flushSync(() => root.render(<App key="off" />)); await sleep(); visible = true; flushSync(() => root.render(<App key={Date.now()} />)); await sleep(200); };
const event = value => { check(hostListener, "Real host listener connected"); hostListener({sessionId:"work-session",ts:Date.now(),event:value}); };
async function begin(action = "presenter") {
  await wait(() => document.querySelector('.cf-project-agent-panel .composer-input'), "Owned Work session ready");
  check(sessions.length === 1 && prompts.length === 0, "Discussion opens without model or paid dispatch");
  event({type:"message_end",message:{id:"proposal",role:"assistant",status:"complete",content:block(action),createdAt:new Date().toISOString()}});
  event({type:"agent_end"});
  await wait(() => document.querySelector('[data-action="review-paid-action"]'), "Public paid proposal card must exist");
  await sleep(500);
}
async function review() {
  await wait(() => !find('[data-action="review-paid-action"]').disabled, "Read-only configured quote enables review");
  await click('[data-action="review-paid-action"]');
  await wait(() => document.querySelector('[role="dialog"] [data-action="submit-presenter"]'), "Actual Work presenter confirmation form");
  await wait(() => !find('[role="dialog"] [data-action="submit-presenter"]').disabled, "Actual confirmation configured quote");
  check(paid.length === 0, "Review opens a form, never submits paid work");
}
const switchOwner = async () => { owner = "other-owner"; window.dispatchEvent(new Event("nexcut-account-changed")); await sleep(100); };
function verify() {
  check(!unexpected.length, "Unexpected boundaries: " + unexpected.join(","));
  for (const [key,action] of Object.entries(originalActions)) check(useAppStore.getState()[key] === action, "Real app store action: " + key);
  check(prompts.length === 0, "No cloud writing/model send from paid proposals");
}
window.paidActionProbe = async scenario => {
  if (["402", "timeout", "malformed", "insufficient", "owner-quote"].includes(scenario)) quoteMode = scenario === "owner-quote" ? "late" : scenario;
  if (scenario === "edit" || scenario === "missing-duration" || scenario === "foreign-media") patchProject("work", {presenterVideo:"https://offline.invalid/current-user-video.mp4", presenterStatus:"done"});
  if (scenario === "missing-duration") patchProject("work", {durationSeconds:undefined});
  if (scenario === "foreign-media") patchProject("work", {recordedVideo:{upload:"foreign.mp4",name:"foreign",accountId:"foreign"}});
  await begin(["edit","missing-media","missing-duration","foreign-media"].includes(scenario) ? "edit" : "presenter");
  if (["402", "timeout", "malformed", "insufficient", "missing-media", "missing-duration", "foreign-media"].includes(scenario)) {
    check(find('[data-action="review-paid-action"]').disabled && paid.length === 0, "Missing/failed quote or media cannot admit review or submit");
    const count = quotes.length; await sleep(800); check(quotes.length === count && paid.length === 0, "No automatic paid retry");
    if (["missing-media", "missing-duration", "foreign-media"].includes(scenario)) check(quotes.length === 0, "No invented media or duration quote");
  } else if (scenario === "owner-quote") {
    await wait(() => pendingQuote, "Quote edge awaiting response"); await switchOwner(); pendingQuote(); await sleep(100);
    check(!document.querySelector('[data-action="review-paid-action"]') && !document.querySelector('[role="dialog"]') && paid.length === 0, "Late old-owner quote cannot resurrect card/review");
  } else if (scenario === "edit") {
    await wait(() => !find('[data-action="review-paid-action"]').disabled, "Actual current-video edit quote");
    check(quotes[0].path === "/api/jobs/quote" && quotes[0].body.durationSeconds === 37, "Quote uses real Work duration and choices");
    await click('[data-action="review-paid-action"]');
    await wait(() => document.querySelector('[role="dialog"] [data-action="work-start-edit"]'), "Actual Work edit confirmation");
    await wait(() => !find('[role="dialog"] [data-action="work-start-edit"]').disabled, "Edit form configured quote");
    check(paid.length === 0, "Edit review has no import or generation");
    await click('[role="dialog"] [data-action="work-start-edit"]');
    await wait(() => paid.length === 2, "Explicit edit submit imports current media and generates once");
    check(paid[0].body.url === project().presenterVideo && paid[1].body.preset === "clean", "Edit consumes actual media/choices");
  } else {
    check(quotes[0].body.avatarId === "avatar" && quotes[0].body.script === "Current user-selected script", "Card quotes current Work inputs only");
    check(find('[data-action="review-paid-action"]').textContent.includes("≈ 23"), "Configured credits shown on review CTA");
    if (scenario === "owner-admit") {
      gateAccount = true; find('[data-action="review-paid-action"]').click(); await wait(() => pendingAccount, "Review awaiting account validation");
      await switchOwner(); pendingAccount(); await sleep(100);
      check(!document.querySelector('[role="dialog"]') && paid.length === 0, "Late proposal admission cannot reopen modal");
    } else if (scenario === "stale-input") {
      gateAccount = true; find('[data-action="review-paid-action"]').click(); await wait(() => pendingAccount, "Review validating quoted inputs");
      upsertScript({...currentFactory().scripts[0],body:"Newest user script"}); pendingAccount(); await sleep(100);
      check(!document.querySelector('[role="dialog"]') && paid.length === 0, "Changed input cannot late-admit a stale quote");
      await wait(() => quotes.at(-1)?.body.script === "Newest user script" && !find('[data-action="review-paid-action"]').disabled, "Read-only quote follows current script");
      await click('[data-action="review-paid-action"]');
      await wait(() => document.querySelector('[role="dialog"] [data-action="submit-presenter"]'), "Review opens latest Work form");
      await wait(() => !find('[role="dialog"] [data-action="submit-presenter"]').disabled, "Newest form quote");
      await click('[role="dialog"] [data-action="submit-presenter"]'); await wait(() => paid.length === 1, "Explicit current script submit");
      check(paid[0].body.script === "Newest user script", "No stale script captured by proposal");
    } else if (scenario === "duplicates") {
      const message = useAppStore.getState().messages.find(item=>item.id === "proposal");
      event({type:"message_end",message}); event({type:"agent_end"}); await sleep(100);
      check(document.querySelectorAll('[data-action="review-paid-action"]').length === 1 && paid.length === 0, "Replayed host event creates one intent only");
      const session = sessions[0]; session.messages.push(message);
      await remount(); await wait(() => document.querySelector('[data-action="review-paid-action"]'), "Remount shows preserved proposal");
      check(document.querySelectorAll('[data-action="review-paid-action"]').length === 1 && paid.length === 0 && !document.querySelector('[role="dialog"]'), "Remount duplicates no card or consent");
    } else if (scenario === "session") {
      useAppStore.setState({activeSessionId:"foreign",messages:[]}); await sleep(100);
      check(!document.querySelector('[data-action="review-paid-action"]') && paid.length === 0, "Foreign session has no cards");
    } else if (scenario === "unmount") {
      gateAccount = true; find('[data-action="review-paid-action"]').click(); await wait(() => pendingAccount, "Review admission pending");
      visible = false; flushSync(() => root.render(<App key="gone" />)); pendingAccount(); await sleep(100);
      check(!document.querySelector('[role="dialog"]') && paid.length === 0, "Unmount blocks late modal");
    } else {
      await review();
      if (["close-discussion", "project-review", "session-review", "proposal-replaced"].includes(scenario)) {
        if (scenario === "close-discussion") toggleWorkDiscussion();
        if (scenario === "project-review") { displayedProjectId = "other-work"; flushSync(() => root.render(<App />)); }
        if (scenario === "session-review") useAppStore.setState({selectingSessionId:"other"});
        if (scenario === "proposal-replaced") { event({type:"message_end",message:{id:"new-proposal",role:"assistant",status:"complete",content:block("presenter"),createdAt:new Date().toISOString()}}); event({type:"agent_end"}); }
        await sleep(100); check(!document.querySelector('[role="dialog"]') && paid.length === 0, "Revoked source/scope immediately closes review");
      } else if (scenario === "owner-submit") {
        gateAccount = true; find('[role="dialog"] [data-action="submit-presenter"]').click(); await wait(() => pendingAccount, "Paid submit account validation pending");
        await switchOwner(); pendingAccount(); await sleep(100);
        check(paid.length === 0 && !document.querySelector('[role="dialog"]') && !project().presenterJobId, "Owner switch blocks late paid submit");
      } else {
        if (scenario === "paid-402" || scenario === "paid-timeout") paidMode = scenario.slice(5);
        if (scenario === "late-paid") paidMode = "late";
        const submit = find('[role="dialog"] [data-action="submit-presenter"]'); submit.click(); submit.click();
        await wait(() => paid.length === 1, "Only explicit final submit dispatches once");
        check(paid[0].body.script === "Current user-selected script" && paid[0].body.avatarId === "avatar" && paid[0].body.idempotencyKey, "Existing paid submit current inputs and idempotency retained");
        if (scenario === "late-paid") { await wait(() => pendingPaid, "Paid response pending"); await switchOwner(); pendingPaid(); await sleep(100); check(!project().presenterJobId && !document.querySelector('[role="dialog"]'), "Late paid reply cannot write another account Work"); }
        if (scenario === "paid-402" || scenario === "paid-timeout") {
          await wait(() => document.querySelector('[role="dialog"] .cf-error'), "Existing paid error displayed");
          await sleep(400); check(paid.length === 1 && !project().presenterJobId, "Failure never auto-retries paid job");
        }
        await remount(); check(paid.length === 1 && !document.querySelector('[role="dialog"]'), "Remount cannot replay paid action/consent");
      }
    }
  }
  verify(); return {scenario,realActions:true,quotes:quotes.length,paid:paid.length,unexpectedBoundaries:unexpected.length};
};
window.paidActionVisual = async (language, state) => {
  await i18n.changeLanguage(language); document.documentElement.lang = language;
  await begin(); if (state === "review") await review();
  const target = find(state === "review" ? '[role="dialog"] [data-action="submit-presenter"]' : '[data-action="review-paid-action"]');
  target.scrollIntoView({block:"center"}); await sleep(100); verify();
};
window.paidActionLayout = () => {
  const n = find(document.querySelector('[role="dialog"]') ? '[role="dialog"] [data-action="submit-presenter"]' : '[data-action="review-paid-action"]'); const r=n.getBoundingClientRect();
  return {rootWidth:document.documentElement.scrollWidth,rect:{x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width},disabled:n.disabled,label:n.textContent,hitTarget:n.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),paid:paid.length};
};
