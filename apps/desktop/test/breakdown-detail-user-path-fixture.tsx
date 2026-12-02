import React, { useEffect } from "react";
import { IPC } from "@pi-desktop/shared";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import i18n from "i18next";
import { initReactI18next, useTranslation } from "react-i18next";
import { catalogs } from "@pi-desktop/i18n";
import { api } from "../src/lib/api";
import { useAppStore } from "../src/stores/app-store";
import { InspirationPage } from "../src/features/content-factory/InspirationPage";
import { InspirationDetail } from "../src/features/content-factory/InspirationDetail";
import { clearPolledCache } from "../src/features/content-factory/shared";
import { ProjectPage } from "../src/features/content-factory/ProjectPage";
import { currentFactory, ensureFactoryLoaded, normalizeFactory, resetFactoryForTests, useFactory } from "../src/features/content-factory/store";
import { setProfileScope } from "../src/features/content-factory/profileScope";
import { loadProfiles } from "../src/features/content-factory/profileStore";
import { baselineProfile } from "../src/features/content-factory/profiles";
import { factoryText } from "../src/features/content-factory/text";
import "../src/features/content-factory/content-factory.css";
import "../src/styles/tokens.css";
import "../src/styles/ui-kit.css";

// Real ProjectPage / WorkTopicStep / factory and app stores. Only host IPC and
// HTTP responses are replaced; no mocked components, model actions or routes.
const check = (value, message) => { if (!value) throw Error(message); };
const sleep = (ms = 50) => new Promise(resolve => setTimeout(resolve, ms));
const wait = async (predicate, label, ms = 3500) => { const end = performance.now() + ms; while (!predicate()) { if (performance.now() > end) throw Error("Timed out: " + label); await sleep(20); } };
const find = selector => { const node = document.querySelector(selector); check(node, "Missing " + selector); return node; };
const click = async selector => { const node = find(selector); check(!node.disabled, "Disabled " + selector); node.click(); await sleep(); };
const input = async (selector, value) => {
  const node = find(selector), proto = node instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value").set.call(node, value); node.dispatchEvent(new Event("input", { bubbles: true })); await sleep();
};
// Every document uses only its disposable synthetic profile; remounts keep reconciliation state.
localStorage.clear();
const scenario = new URLSearchParams(location.search).get("scenario") || "header";
const sessions = [], prompts = [], unexpected = [], http = [], saves = [], opened = [];
let owner = "owner", hostListener, visible = true, generation = 0, view = "library", sources;
let savedCandidate = false;
let mode = "ok", held, accountGate, accountReturned = false, requestRows = [], receiptSerial = 0;
const brief = { version: 1, recommendationId: "", batchId: "", directionId: "profile", directionRevision: 1, title: "Check the actual bill", angle: "Compare verified costs", audience: "Renters", goal: "Help an informed choice", platform: "Douyin", format: "Spoken", reason: "A recurring bill affects everyday decisions", outline: ["Show the bill", "Compare the alternatives"], missingEvidence: ["A dated receipt", "A measured comparison"], anchor: "I checked twelve monthly bills", sources: [{ id: "bill", title: "Original bill", platform: "Web", summary: "A dated primary source", evidence: "text", sourceUrl: "https://example.com/bill" }], createdAt: "2026-12-01" };
const breakdown = { oneLiner: "Explain the hidden recurring cost", hook: { quote: "Check your bill", type: "question", why: "Makes a concrete gap visible" }, segments: [{ start: 0, end: 5, role: "Hook", summary: "Ask about the actual bill" }, { start: 5, end: 23, role: "Evidence", summary: "Show a dated receipt" }], whyViral: { reusable: ["Concrete comparison"], notReusable: ["Someone else's experience"] }, template: "Question → evidence → decision", topics: [{ title: "My own cost comparison", angle: "Read the receipt first", why: "A practical next step" }], sourceQuality: "transcript", profileId: "profile", profileRevision: 1, model: "offline", createdAt: "2026-12-01" };
const ready = { id: "ready", title: "Original reference title", body: "Original reference facts", sourceType: "link", sourceUrl: "https://example.com/reference", transcript: "Original words must not replace my draft.", accountId: "owner", profileId: "profile", breakdownStatus: "ready", breakdown: { ...breakdown, topics: [...breakdown.topics, { title: "My measured comparison", angle: "Use only my receipts", why: "Verified evidence" }], visual: { cuts: 7, avgShotSec: 3.5, subtitleStyle: "Brief lower-third captions", notes: ["Cut at evidence changes", "Keep receipts readable"] } } };
window.piDesktop = { platform: "darwin", on: () => () => {}, invoke: async channel => {
  if (channel === IPC.invoke.modesRunGet) return { ok: true, data: { run: null } };
  if (channel === IPC.invoke.liveVoiceStatus) return { ok: true, data: { status: "unavailable", available: false } };
  if (channel === IPC.invoke.settingsGet) return { ok: true, data: { enterToSend: true } };
  unexpected.push("IPC:" + channel); throw Error("Unexpected IPC boundary: " + channel);
} };
// System-browser boundary: record URLs without ever opening a network window.
window.open = url => { opened.push(String(url)); return null; };
Object.assign(api, {
  saveNexcutIdeaMedia: async () => ({}), loadNexcutFactory: async () => null, saveNexcutFactory: async value => { saves.push(structuredClone(value)); },
  nexcutAccountStatus: async () => {
    if (mode === "account-hold") { mode = "ok"; await new Promise(resolve => { accountGate = resolve; }); accountReturned = true; }
    return { loggedIn: true, user: { id: owner } };
  },
  getProject: async () => ({ workspace: { path: "/fixture/work", name: "Offline topic editor" } }),
  setProject: async path => ({ workspace: { path, name: "Offline topic editor" } }),
  listNexcutStyles: async () => [], listSessions: async () => ({ sessions: sessions.map(({ messages, ...summary }) => ({ ...summary, messageCount: messages.length })) }),
  createSession: async value => { check(value.purpose === "nexcut-work-discussion", "Owned text-discussion purpose is preserved"); const session = { ...value, id: "work-session", source: "desktop", createdAt: "2026-12-01", updatedAt: "2026-12-01", messageCount: 0, messages: [] }; sessions.push(session); return { session }; },
  getSession: async id => ({ session: structuredClone(sessions.find(session => session.id === id)) }),
  configureSession: async (id, config) => { const session = sessions.find(session => session.id === id); Object.assign(session, config); return { session: structuredClone(session) }; },
  pendingPlans: async () => ({ plans: [], state: "inactive" }), pendingInteractive: async () => ({ asks: [], permissions: [] }),
  getTodos: async sessionId => ({ sessionId, todos: [], revision: 0 }), listQueuedPrompts: async () => ({ entries: [] }),
  onHostStatus: () => () => {}, backgroundTasksList: async () => ({ tasks: [] }), onBackgroundTasksChanged: () => () => {},
  onAgentEvent: listener => { hostListener = listener; return () => { hostListener = undefined; }; },
  prompt: async value => { prompts.push(structuredClone(value)); check(value.sessionId === "work-session", "Explicit write uses the real owned discussion"); return { accepted: true }; },
});

const response = data => new Response(JSON.stringify({ ok: true, data }));
const profile = { ...baselineProfile("Offline creator", "Explain real bills"), id: "profile", revision: 1, createdAt: "2026-12-01", updatedAt: "2026-12-01" };
window.fetch = async (value, init = {}) => {
  const url = new URL(String(value)), path = url.pathname, method = init.method || "GET", body = typeof init.body === "string" ? JSON.parse(init.body) : null;
  http.push({ path, method, body });
  if (path === "/api/breakdown-requests") {
    if (method === "GET") { if (mode === "bad-list") return new Response('{"items":[]}'); return new Response(JSON.stringify(requestRows)); }
    check(method === "POST", "Only existing preset request POST");
    if (mode === "hold") await new Promise(resolve => { held = resolve; });
    if (mode === "402") return new Response('{"error":"Insufficient credits"}', { status: 402 });
    const row = { ...body, id: "request-" + (++receiptSerial), status: "pending", adminNote: null, presetId: null, createdAt: "2026-12-01T00:00:00Z" };
    if (mode !== "timeout-empty") requestRows.push(row);
    if (mode.startsWith("timeout")) throw new DOMException("Controlled request timeout", "TimeoutError");
    if (mode.startsWith("malformed")) { const field = mode.slice(10) || "id"; return new Response(JSON.stringify({ ...row, [field]: field === "id" ? "" : field === "status" ? "published" : "not-the-submitted-value" })); }
    return new Response(JSON.stringify(row));
  }
  if (savedCandidate && path === "/api/cloud/content/topics/saved/feedback" && method === "PUT") { savedCandidate = false; return response({ item: { id: "saved", brief: { ...brief, recommendationId: "saved", batchId: "saved-batch" }, feedback: "selected" } }); }
  if (method !== "GET") { unexpected.push(method + ":" + path); throw Error("No paid/mutation HTTP permitted"); }
  if (path === "/api/jobs") return new Response("[]");
  if (path === "/api/presets" || path === "/api/effects") return new Response("[]");
  if (path === "/api/cloud/content/avatars") return response({ items: [] });
  if (path === "/api/cloud/content/profiles") return response({ profiles: [profile], defaultProfileId: "profile", activeProfileId: "profile" });
  if (path === "/api/cloud/content/profiles/profile/context") return response({ profileId: "profile", profileRevision: 1, boundaries: [], memory: [] });
  if (path === "/api/cloud/content/inspirations") return response({ items: sources, nextCursor: null });
  if (path === "/api/cloud/content/topics/library") return response({ items: savedCandidate ? [{ id: "saved", brief: { ...brief, recommendationId: "saved", batchId: "saved-batch" }, feedback: "saved" }] : [], nextCursor: null });
  if (path === "/api/cloud/content/calendar") return response({ items: [], workerAvailable: false });
  if (path.startsWith("/api/cloud/content/inspirations/")) return response({ inspiration: sources.find(item => item.id === decodeURIComponent(path.split("/").at(-1))) ?? null });
  unexpected.push(method + ":" + path); throw Error("Unexpected HTTP boundary " + path);
};
await i18n.use(initReactI18next).init({ lng: "en", resources: { en: { translation: catalogs.en }, "zh-CN": { translation: catalogs["zh-CN"] } }, interpolation: { escapeValue: false } });
await ensureFactoryLoaded(); await loadProfiles();
const seed = (referenceId = "ready", mode = "structure") => resetFactoryForTests({ version: 1, projects: [{ id: "work", accountId: "owner", profileId: "profile", title: brief.title, topic: brief.title, topicBrief: brief, scriptId: "draft", activeStage: "script", autoEdit: false, reference: { inspirationId: referenceId, mode }, createdAt: "2026-12-01" }], scripts: [{ id: "draft", title: "My current draft", body: "My own evidence and words must survive reference inspection.", projectId: "work", creationBrief: "Use my own evidence.", updatedAt: "2026-12-01" }] });
useAppStore.setState({ page: "inspiration", workspace: { path: "/fixture/work", name: "Offline breakdown" }, activeProjectPath: "/fixture/work", activeSessionId: undefined,
  providers: [{ id: "offline", name: "Offline fixture", enabled: true, authKind: "none", supportedThinkingLevels: ["off"], defaultModelId: "fixture-model", models: [{ id: "fixture-model", name: "Offline model", thinkingLevels: ["off"] }] }], providerModels: {}, settings: { defaultProviderId: "offline", defaultModelId: "fixture-model", enterToSend: true }, recentModels: [], messages: [], plugins: [],
});
function App() {
  const { state } = useFactory(); useTranslation();
  useEffect(() => api.onAgentEvent(event => useAppStore.getState().handleAgentEvent(event)), []);
  return visible ? <div className="fixture-shell main-pane" style={{ "--ds-main-pane-min-width": "0px" } as React.CSSProperties}><div className="main-titlebar fixture-chrome">NexCut · Offline breakdown verification</div><div className="route-surface route-page"><div className="nexcut-hub">{view === "work" ? <ProjectPage project={state.projects[0]} script={state.scripts[0]} tx={factoryText(i18n.language)} onBack={() => {}} /> : ["readonly", "detail"].includes(view) ? <div className="route-scroll"><InspirationDetail item={sources[0]} tx={factoryText(i18n.language)} hasProject={false} readOnly={view === "readonly"} onBack={() => {}} /></div> : <InspirationPage />}</div></div></div> : null;
}
const root = createRoot(document.getElementById("root"));
const render = () => flushSync(() => root.render(<App key={++generation} />));
const project = () => currentFactory().projects[0], script = () => currentFactory().scripts[0];
const start = async (items = [ready], selectedView = "library") => {
  sources = items; view = selectedView; clearPolledCache();
  if (view !== "work") resetFactoryForTests({ version: 1, projects: [], scripts: [] });
  render();
  if (view === "library") { await wait(() => document.querySelector('[data-action="open-topic-card"]'), "Source board loads"); await click('[data-action="open-topic-card"]'); }
  await wait(() => document.querySelector(view === "work" ? '[data-active-work-stage="script"]' : '[data-idea-detail="' + sources[0].id + '"]'), "Public detail/work mounted");
};
const posts = () => http.filter(r => r.method === "POST");
const openPreset = async () => {
  check(document.querySelector('[data-action="request-motion-preset"]'), "Visual Make motion preset CTA must exist");
  await click('[data-action="request-motion-preset"]');
  await wait(() => document.querySelector('[data-preset-url]'), "Explicit preset form");
};
const stable = () => JSON.stringify({ topic: project().topicBrief, reference: project().reference, body: script().body });
const guard = () => { check(!unexpected.length, "Unexpected boundaries: " + unexpected.join(",")); check(prompts.length === 0, "No model dispatch on open/inspection"); };
window.breakdownProbe = async scenario => {
  if (scenario === "saved-start") {
    savedCandidate = true; sources = []; view = "library"; clearPolledCache(); resetFactoryForTests({ version: 1, projects: [], scripts: [] }); render();
    await wait(() => document.querySelector('[data-topic-card="recommendation:saved"]'), "Saved recommendation on real board");
    await click('[data-topic-card="recommendation:saved"] [data-action="open-topic-card"]');
    check(!prompts.length && !currentFactory().projects.length, "Saved card inspection is inert");
    await click('[role="dialog"] .autoedit-dialog-foot button:last-child');
    await wait(() => useAppStore.getState().page === "projects" || document.querySelector('[role="alert"]'), "Deliberate saved topic creation");
    check(!document.querySelector('[role="alert"]'), "Saved creation error: " + document.body.innerText + JSON.stringify({ http, unexpected, projects: currentFactory().projects }));
    view = "work"; render();
    await wait(() => prompts.length === 1 && project().writeRequest?.status === "running", "Saved topic automatically starts real writing request");
    check(project().recommendationId === "saved" && project().writeRequest.buttonOwned && project().writeRequest.replyTo?.sessionId === "work-session", "Automatic writing retains button-owned actual session binding");
    render(); await sleep(); check(prompts.length === 1 && currentFactory().projects.length === 1, "Work remount does not duplicate automatic writing");
    check(!unexpected.length && !posts().length, "Automatic local writing does not start paid cloud/production tasks");
    return { scenario, realActions: true, prompts: prompts.length };
  } else if (scenario === "manual") {
    await start([{ ...ready, id: "manual", sourceType: "manual", title: "My own topic", body: "My own topic", breakdownStatus: undefined, breakdown: undefined }], "detail");
    check(!document.querySelector('[data-action="use-idea"]'), "Manual inspector has no redundant second Use gate");
    check(document.querySelector('[data-idea-detail="manual"]')?.textContent?.includes("My own topic"), "Manual source text retained");
    check(currentFactory().projects.length === 0 && !prompts.length && !posts().length, "Read-only manual inspection creates no Work or paid call");
  } else if (scenario === "header") {
    await start();
    check(document.querySelector('[data-action="use-idea"]'), "Detail header Start must exist");
    await click('[data-action="use-idea"]');
    check(document.activeElement?.hasAttribute("data-breakdown-topic-choices"), "Header Start focuses genuine topic choices");
    check(!currentFactory().projects.length && !posts().length, "Header Start is not first-topic auto-pick or paid dispatch");
    const choice = document.querySelectorAll('[data-action="start-breakdown-topic"]')[1]; choice.click(); choice.click();
    await wait(() => currentFactory().projects.length === 1, "Real chosen topic creates one Work");
    const p = project(), id = p.id;
    check(p.title === "My measured comparison" && p.topicBrief.title !== ready.title && p.reference.inspirationId === "ready" && p.reference.pickedTopicIndex === 1 && p.reference.mode === "structure", "Chosen topic/reference identity preserved");
    check(useAppStore.getState().page === "projects", "Existing flow navigates to Work");
    await click('[data-action="use-idea"]'); check(project().id === id && currentFactory().projects.length === 1, "Header Open existing preserves unique Work");
    document.querySelectorAll('[data-action="start-breakdown-topic"]')[1].click();
    await sleep(); check(currentFactory().projects.length === 1 && project().id === id, "Existing chooser uses existing deduplication flow");
    await wait(() => saves.some(s => s.projects.some(p => p.id === id && p.reference.pickedTopicIndex === 1)), "Real factory saved at host boundary");
    // Reopen with an existing local draft, preserving the real chosen reference.
    // The intentional Start marker is consumed by the real ProjectPage, not mocked.
    const draft = currentFactory().scripts[0];
    resetFactoryForTests({ ...currentFactory(), projects: [{ ...project(), writingStartedAt: "2026-12-01", activeStage: "script" }], scripts: [{ ...draft, body: "My retained own draft." }] });
    view = "work"; render(); await wait(() => document.querySelector('[data-work-breakdown-summary]'), "Chosen source follows into Work script pane");
    check(project().reference.pickedTopicIndex === 1 && script().body === "My retained own draft.", "Reference and draft survive actual ProjectPage");
  } else if (["readonly", "unready", "foreign", "malformed-source", "no-visual", "source-title"].includes(scenario)) {
    let item = structuredClone(ready);
    if (scenario === "unready") item.breakdownStatus = "failed";
    if (scenario === "foreign") { item.profileId = "foreign"; item.breakdown.profileId = "foreign"; view = "readonly"; }
    if (scenario === "malformed-source") item.breakdown = { oneLiner: "Malformed must not render" };
    if (scenario === "no-visual") delete item.breakdown.visual;
    if (scenario === "source-title") item.breakdown.topics = [{ title: item.title, angle: "Original is not a topic", why: "Untrusted" }];
    await start([item], scenario === "readonly" ? "readonly" : scenario === "foreign" ? "detail" : "library");
    if (scenario !== "no-visual") check(!document.querySelector('[data-action="use-idea"]'), "Unready/foreign/readonly/source-title cannot Start");
    if (scenario !== "source-title") check(!document.querySelector('[data-action="request-motion-preset"]'), "No visual CTA without usable owned editable evidence");
    check(!posts().length && !currentFactory().projects.length, "Guarded detail remains inert");
  } else if (scenario.startsWith("summary")) {
    const variant = scenario.slice(8); let item = structuredClone(ready);
    if (variant === "foreign") { item.profileId = "foreign"; item.breakdown.profileId = "foreign"; }
    if (variant === "malformed") item.breakdown = { oneLiner: "Malformed" };
    if (variant === "unready") item.breakdownStatus = "failed";
    seed("ready", variant === "topic" ? "topic" : variant === "close" ? "close" : "structure"); await start([item], "work");
    if (["foreign", "malformed", "unready"].includes(variant)) { await sleep(150); check(!document.querySelector('[data-work-breakdown-summary]'), "Unsafe reference summary hidden"); }
    else {
      await wait(() => document.querySelector('[data-work-breakdown-summary]'), "Script pane breakdown summary must exist");
      const summary = find('[data-work-breakdown-summary]'), editor = find('[data-work-script]');
      check(!!(summary.compareDocumentPosition(editor) & Node.DOCUMENT_POSITION_FOLLOWING), "Summary above editor");
      for (const text of [ready.breakdown.oneLiner, ready.breakdown.hook.quote, ready.breakdown.template]) check(summary.textContent.includes(text), "Reference excerpt " + text);
      const before = stable(); await click('[data-action="expand-work-breakdown"]'); await wait(() => summary.querySelector('[data-breakdown]'), "Same inspector expanded");
      check(!summary.querySelector('[data-action="start-breakdown-topic"],[data-action="save-breakdown-topic"],[data-action="request-motion-preset"],[data-action="visual-breakdown"]'), "Expanded inspector readonly");
      check(summary.querySelector("select").disabled && summary.querySelector("select").value === project().reference.mode, "Expanded reference mode stays readonly and accurate");
      await click('[data-action="expand-work-breakdown"]'); check(!summary.querySelector('[data-breakdown]') && stable() === before && !posts().length, "Expand/collapse changes no topic/reference/script or paid state");
    }
  } else if (scenario.startsWith("account-")) {
    await start(); await openPreset(); mode = "account-hold";
    await click('[data-action="submit-motion-preset"]');
    await wait(() => accountGate, "Account preflight remains pending");
    check(!posts().length, "No dispatch before account preflight completes");
    if (scenario === "account-close") await click('.autoedit-dialog-head button');
    if (scenario === "account-unmount") { visible = false; render(); }
    if (scenario === "account-item") { sources = [{ ...ready, id: "different" }]; clearPolledCache(); render(); }
    await wait(() => !document.querySelector('[data-preset-url]'), "Original request owner disposed");
    accountGate(); await wait(() => accountReturned, "Account preflight released"); await sleep();
    check(!posts().length, "Disposed preflight cannot authorize a late request");
    check(!Object.keys(localStorage).some(key => key.startsWith("nexcut.motion-preset.")), "Cancelled preflight leaves no fake unknown receipt");
  } else {
    await start(); await openPreset();
    check(!posts().length && find('[data-preset-url]').value === ready.sourceUrl && find('[data-preset-note]').value.includes("Keep receipts readable"), "Form prefill editable and opening inert");
    if (scenario === "validation") {
      for (const bad of ["javascript:alert(1)", "https://user:password@example.com", "file:///tmp/video", "https://example.com/" + "x".repeat(501)]) { await input('[data-preset-url]', bad); check(find('[data-action="submit-motion-preset"]').disabled, "Unsafe URL blocked"); }
      await input('[data-preset-url]', "https://example.com/edited"); await input('[data-preset-note]', "x".repeat(501)); check(find('[data-action="submit-motion-preset"]').disabled, "Over-limit notes blocked"); await input('[data-preset-note]', "Edited evidence");
    }
    if (["402", "timeout", "timeout-empty"].includes(scenario) || scenario.startsWith("malformed")) mode = scenario;
    if (["double", "scope", "profile", "item", "unmount", "remount"].includes(scenario)) mode = "hold";
    await click('[data-action="submit-motion-preset"]');
    await wait(() => posts().length === 1, "One explicit existing endpoint POST");
    if (mode === "hold") {
      await wait(() => held, "Held boundary");
      if (scenario === "double") document.querySelector('[data-action="submit-motion-preset"]').click();
      if (scenario === "scope") { owner = "other"; setProfileScope("other", "other", "profile"); }
      if (scenario === "profile") setProfileScope("owner", "other-profile", "profile");
      if (scenario === "item") { sources = [{ ...ready, id: "different" }]; clearPolledCache(); render(); }
      if (scenario === "unmount" || scenario === "remount") { visible = false; render(); }
      mode = "ok"; held(); await sleep(100);
      check(posts().length === 1, "Held double/scope/unmount never duplicates POST");
      if (["scope", "profile", "item", "unmount"].includes(scenario)) { check(!document.querySelector('[data-preset-receipt]'), "Late receipt detached from changed context"); guard(); return { scenario, realActions: true }; }
      if (scenario === "remount") { visible = true; await start(); await openPreset(); check(find('[data-action="submit-motion-preset"]').textContent.includes("Check request"), "Remount requires reconciliation"); await click('[data-action="submit-motion-preset"]'); }
    }
    if (["402", "timeout", "timeout-empty"].includes(scenario) || scenario.startsWith("malformed")) {
      await wait(() => document.querySelector('[role="alert"]'), "Error visible without fake success");
      check(!document.querySelector('[data-preset-receipt]'), "402/unknown/malformed not success");
      const before = posts().length;
      if (scenario === "malformed") { mode = "bad-list"; await click('[data-action="submit-motion-preset"]'); check(!document.querySelector('[data-preset-receipt]') && posts().length === before, "Malformed GET cannot authorize retry"); }
      mode = "ok"; await click('[data-action="submit-motion-preset"]');
      check(posts().length === before, "Reconciliation never POSTs automatically");
      if (["402", "timeout-empty"].includes(scenario)) { check(!document.querySelector('[data-preset-receipt]'), "No-match not fake success"); await click('[data-action="submit-motion-preset"]'); }
    }
    await wait(() => document.querySelector('[data-preset-receipt]'), "Validated pending request receipt");
    check(find('[data-preset-receipt]').textContent.includes("No preset has been produced yet"), "Pending is not fabricated preset production");
    if (scenario === "validation") check(posts()[0].body.url === "https://example.com/edited" && posts()[0].body.note === "Edited evidence", "Edited validated inputs on existing endpoint");
  }
  guard(); return { scenario, realActions: true, posts: posts().length, unexpectedBoundaries: unexpected.length };
};
window.breakdownVisual = async (language, state) => {
  await i18n.changeLanguage(language); visible = true;
  if (state === "summary") { seed(); await start([ready], "work"); await wait(() => document.querySelector('[data-work-breakdown-summary]'), "Summary visual ready"); }
  else { await start(); if (state === "request") await openPreset(); }
  const selector = state === "summary" ? '[data-action="expand-work-breakdown"]' : state === "header" ? '[data-action="use-idea"]' : state === "request" ? '[data-action="submit-motion-preset"]' : '[data-action="request-motion-preset"]';
  find(selector).scrollIntoView({ block: "center" }); await sleep(); guard(); check(!posts().length, "Visual setup never submits");
  return selector;
};
window.breakdownLayout = selector => {
  const n = find(selector), r = n.getBoundingClientRect(), target = { x: r.x+r.width/2, y: r.y+r.height/2 }, card = n.closest('[data-work-breakdown-summary],.autoedit-dialog,[data-breakdown]') || n;
  const c = card.getBoundingClientRect();
  return { width: document.documentElement.scrollWidth, target, rect: { x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height }, card: { x:c.x,right:c.right,overflow:card.scrollWidth>card.clientWidth+1 }, hit: !!document.elementFromPoint(target.x,target.y)?.closest(selector), label:n.textContent, posts:posts().length, prompts:prompts.length };
};
window.breakdownAfterClick = async state => {
  if (state === "header") check(document.activeElement?.hasAttribute('data-breakdown-topic-choices'), "Coordinate header focuses topics");
  if (state === "visual") await wait(() => document.querySelector('[role="dialog"] [data-preset-url]'), "Coordinate visual opens form");
  if (state === "request") await wait(() => document.querySelector('[data-preset-receipt]'), "Coordinate submit pending receipt");
  if (state === "summary") await wait(() => document.querySelector('[data-work-breakdown-summary] [data-breakdown]'), "Coordinate expansion inspector");
  guard();
};
