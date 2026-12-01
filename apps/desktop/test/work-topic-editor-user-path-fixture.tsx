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
import { setProfileScope } from "../src/features/content-factory/profileScope";
import { loadProfiles } from "../src/features/content-factory/profileStore";
import { baselineProfile } from "../src/features/content-factory/profiles";
import { factoryText } from "../src/features/content-factory/text";
import { Button } from "../src/components/ui";
import { toggleWorkDiscussion, useWorkDiscussion } from "../src/features/content-factory/workDiscussion";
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
const scenario = new URLSearchParams(location.search).get("scenario") || "fields";
const sessions = [], prompts = [], unexpected = [], http = [], saves = [], opened = [];
let owner = "owner", hostListener, visible = true, generation = 0, referenceReads = 0, pendingReference;
let referenceMode = ["402", "timeout", "malformed"].includes(scenario) ? scenario : ["owner-late", "unmount-late"].includes(scenario) ? "late" : "valid";
const brief = { version: 1, recommendationId: "", batchId: "", directionId: "profile", directionRevision: 1, title: "Check the actual bill", angle: "Compare verified costs", audience: "Renters", goal: "Help an informed choice", platform: "Douyin", format: "Spoken", reason: "A recurring bill affects everyday decisions", outline: ["Show the bill", "Compare the alternatives"], missingEvidence: ["A dated receipt", "A measured comparison"], anchor: "I checked twelve monthly bills", sources: [{ id: "bill", title: "Original bill", platform: "Web", summary: "A dated primary source", evidence: "text", sourceUrl: "https://example.com/bill" }], createdAt: "2026-12-01" };
const breakdown = { oneLiner: "Explain the hidden recurring cost", hook: { quote: "Check your bill", type: "question", why: "Makes a concrete gap visible" }, segments: [{ start: 0, end: 5, role: "Hook", summary: "Ask about the actual bill" }, { start: 5, end: 23, role: "Evidence", summary: "Show a dated receipt" }], whyViral: { reusable: ["Concrete comparison"], notReusable: ["Someone else's experience"] }, template: "Question → evidence → decision", topics: [{ title: "My own cost comparison", angle: "Read the receipt first", why: "A practical next step" }], sourceQuality: "transcript", profileId: "profile", profileRevision: 1, model: "offline", createdAt: "2026-12-01" };
const ready = { id: "ready", title: "Original reference title", body: "Original reference facts", sourceType: "link", sourceUrl: "https://example.com/reference", transcript: "Original words must not replace my draft.", profileId: "profile", breakdownStatus: "ready", breakdown };
const referenceItems = [ready,
  { ...ready, id: "unready", title: "Not ready", breakdownStatus: "analyzing" },
  { ...ready, id: "stale", title: "Other profile", profileId: "other", breakdown: { ...breakdown, profileId: "other" } },
  { ...ready, id: "malformed-item", title: "Invalid ready item", breakdown: { oneLiner: "Not a breakdown" } },
];
window.piDesktop = { platform: "darwin", on: () => () => {}, invoke: async channel => {
  if (channel === IPC.invoke.modesRunGet) return { ok: true, data: { run: null } };
  if (channel === IPC.invoke.liveVoiceStatus) return { ok: true, data: { status: "unavailable", available: false } };
  if (channel === IPC.invoke.settingsGet) return { ok: true, data: { enterToSend: true } };
  unexpected.push("IPC:" + channel); throw Error("Unexpected IPC boundary: " + channel);
} };
// System-browser boundary: record URLs without ever opening a network window.
window.open = url => { opened.push(String(url)); return null; };
Object.assign(api, {
  loadNexcutFactory: async () => null, saveNexcutFactory: async value => { saves.push(structuredClone(value)); },
  nexcutAccountStatus: async () => ({ loggedIn: true, user: { id: owner } }),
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
  const url = new URL(String(value)), path = url.pathname, method = init.method || "GET"; http.push({ path, method });
  if (method !== "GET") { unexpected.push(method + ":" + path); throw Error("No mutation/paid HTTP permitted"); }
  if (path === "/api/presets") return new Response("[]");
  if (path === "/api/effects") return new Response("[]");
  if (path === "/api/cloud/content/avatars") return response({ items: [] });
  if (path === "/api/cloud/content/profiles") return response({ profiles: [profile], defaultProfileId: "profile" });
  if (path === "/api/cloud/content/profiles/profile/context") return response({ profileId: "profile", profileRevision: 1, boundaries: [], memory: [] });
  if (path === "/api/cloud/content/inspirations/ready") return response({ inspiration: ready });
  if (path === "/api/cloud/content/inspirations") {
    referenceReads++; check(url.searchParams.get("profileId") === "profile" || owner !== "owner", "Reference GET is profile scoped");
    if (referenceMode === "402") return new Response(JSON.stringify({ ok: false, error: { code: "INSUFFICIENT_CREDITS", message: "Controlled read 402" } }), { status: 402 });
    if (referenceMode === "timeout") throw new DOMException("Controlled deferred read timeout", "TimeoutError");
    if (referenceMode === "malformed") return response({ items: "not-an-array" });
    if (referenceMode === "late") return new Promise((resolve, reject) => { pendingReference = { resolve: () => resolve(response({ items: referenceItems, nextCursor: null })), reject: () => reject(new DOMException("Controlled late read failure", "TimeoutError")) }; });
    return response({ items: referenceItems, nextCursor: null });
  }
  unexpected.push(method + ":" + path); throw Error("Unexpected HTTP boundary");
};
await i18n.use(initReactI18next).init({ lng: "en", resources: { en: { translation: catalogs.en }, "zh-CN": { translation: catalogs["zh-CN"] } }, interpolation: { escapeValue: false } });
await ensureFactoryLoaded(); await loadProfiles();
resetFactoryForTests({ version: 1, projects: [{ id: "work", accountId: "owner", profileId: "profile", title: brief.title, topic: brief.title, topicBrief: brief, scriptId: "draft", activeStage: "topic", autoEdit: false, reference: scenario === "reference" || scenario === "visual" || scenario === "unsafe" ? { inspirationId: "ready", mode: "structure" } : undefined, writeDetails: { altAngles: ["Look at the hidden monthly cost"] }, createdAt: "2026-12-01" }], scripts: [{ id: "draft", title: "My current draft", body: "My current draft must survive a topic change.", projectId: "work", creationBrief: "Use my own evidence.", updatedAt: "2026-12-01" }] });
useAppStore.setState({ page: "projects", workspace: { path: "/fixture/work", name: "Offline topic editor" }, activeProjectPath: "/fixture/work", activeSessionId: undefined,
  providers: [{ id: "offline", name: "Offline fixture", enabled: true, authKind: "none", supportedThinkingLevels: ["off"], defaultModelId: "fixture-model", models: [{ id: "fixture-model", name: "Offline model", thinkingLevels: ["off"] }] }],
  providerModels: {}, settings: { defaultProviderId: "offline", defaultModelId: "fixture-model", enterToSend: true }, recentModels: [], messages: [], plugins: [],
});
const originalActions = Object.fromEntries(["sendPrompt", "selectSession", "refreshSessions", "handleAgentEvent"].map(key => [key, useAppStore.getState()[key]]));
function App() {
  const { state } = useFactory(), discussion = useWorkDiscussion(); useTranslation();
  useEffect(() => api.onAgentEvent(event => useAppStore.getState().handleAgentEvent(event)), []);
  return visible ? <div className="fixture-shell main-pane"><div className="main-titlebar fixture-chrome" /><Button className="app-work-panel-toggle no-drag" data-work-discussion-toggle aria-label="Toggle work discussion" aria-pressed={discussion.open} onClick={toggleWorkDiscussion}>◧</Button><div className="route-surface route-page"><div className="nexcut-hub"><ProjectPage project={state.projects[0]} script={state.scripts[0]} tx={factoryText(i18n.language)} onBack={() => {}} /></div></div></div> : null;
}
const root = createRoot(document.getElementById("root")); flushSync(() => root.render(<App />));
const project = () => currentFactory().projects[0], script = () => currentFactory().scripts[0];
const render = () => flushSync(() => root.render(<App key={++generation} />));
const field = key => '[data-topic-field="' + key + '"]';
const sourceField = (index, key) => '[data-topic-source-index="' + index + '"] [data-topic-source-field="' + key + '"]';
const stable = () => JSON.stringify({ brief: project().topicBrief, reference: project().reference, history: project().topicHistory, changed: project().topicChanged, body: script().body });
const guard = (expectedPrompts = 0) => {
  check(!unexpected.length, "Unexpected boundaries: " + unexpected.join(","));
  check(http.every(item => item.method === "GET"), "No paid/mutation network calls");
  check(prompts.length === expectedPrompts, "Only explicit writing sends a model request: " + prompts.length);
  for (const [key, action] of Object.entries(originalActions)) check(useAppStore.getState()[key] === action, "Real app store action: " + key);
};
async function begin() {
  await wait(() => document.querySelector('.cf-project-agent-panel .composer-input'), "Owned discussion ready");
  check(sessions.length === 1 && prompts.length === 0, "Entry creates one text discussion and never sends");
  if (scenario !== "reference") await wait(() => document.querySelector(field("angle")), "Public structured topic fields must exist");
  if (find('[data-work-discussion-toggle]').getAttribute("aria-pressed") === "true") await click('[data-work-discussion-toggle]');
}
async function reload() {
  await wait(() => saves.length && ["topicBrief", "reference", "topicHistory", "topicChanged"].every(key => JSON.stringify(saves.at(-1).projects[0][key]) === JSON.stringify(project()[key])), "Factory save reaches host boundary");
  const before = stable(), stored = normalizeFactory(structuredClone(saves.at(-1)));
  resetFactoryForTests(stored); render(); await sleep(200);
  check(stable() === before, "Host document normalize/reload preserves the brief, reference, history and body");
}
async function chooseReference() {
  await click('[data-action="add-work-reference"]');
  await wait(() => document.querySelector('[data-action="select-work-reference"]'), "Reference selector populated by real GET");
}
window.topicEditorProbe = async () => {
  await begin();
  if (scenario === "fields") {
    const edits = { title: "What is on my actual bill?", angle: "Compare my own verified receipt", audience: "First-time renters", reason: "Avoid an unsupported cost claim", outline: "Read the receipt\nCompare verified prices", missingEvidence: "A dated invoice\nThe alternative price", anchor: "I audited twelve bills myself" };
    for (const [key, value] of Object.entries(edits)) {
      await input(field(key), value);
      const expected = ["outline", "missingEvidence"].includes(key) ? value.split("\n") : value;
      check(JSON.stringify(project().topicBrief[key]) === JSON.stringify(expected), "Field persists immediately: " + key); guard(); await reload();
      check(find(field(key)).value === value, "Edited field survives reload: " + key);
    }
    const output = find('[data-topic-output]');
    check(output.textContent.includes(edits.reason) && output.textContent.includes("A dated invoice"), "Complete reason and missing evidence render in public output");
    check(!output.querySelector('input,textarea'), "Output is not a duplicate form");
    for (const key of ["angle", "audience", "reason", "outline", "missingEvidence", "anchor"]) await input(field(key), "");
    check(!find('[data-action="work-next"]').disabled, "A title alone still permits Next with empty optional fields");
    await click('[data-action="work-next"]'); check(find('[data-active-work-stage="script"]'), "Title-only Next reaches the script workspace");
  } else if (scenario === "sources") {
    for (const [key, value] of Object.entries({ title: "Edited primary bill", summary: "Verified with the receipt", sourceUrl: "https://example.com/edited" })) {
      await input(sourceField(0, key), value); check(project().topicBrief.sources[0][key] === value, "Editable source persists: " + key); await reload();
      check(find(sourceField(0, key)).value === value, "Source edit survives normalize/reload: " + key);
    }
    await click('[data-action="add-topic-source"]'); check(project().topicBrief.sources.length === 2, "Add source creates a local editable source");
    await input(sourceField(1, "title"), "Second receipt"); await input(sourceField(1, "summary"), "Independent comparison"); await reload();
    await click('[data-topic-source-index="1"] [data-action="remove-topic-source"]'); check(project().topicBrief.sources.length === 1, "Remove only the chosen source"); await reload();
    await input(sourceField(0, "sourceUrl"), "javascript:window.__unsafe=1");
    check(!document.querySelector('[data-topic-output] a[href^="javascript:"], [data-topic-output] a[href^="data:"]'), "Unsafe source URL has no executable link");
    const links = [...document.querySelectorAll('[data-topic-output] a')]; for (const link of links) link.click();
    check(!window.__unsafe && opened.every(url => /^https?:\/\//.test(url)), "Unsafe source URL fails closed at the browser boundary"); await reload();
  } else if (scenario === "reference" || scenario === "unsafe") {
    await wait(() => document.querySelector('[data-work-reference] [data-reference-timeline]'), "Reference card and timeline from real listInspirations");
    const card = find('[data-work-reference]'); check(card.textContent.includes(ready.title) && card.textContent.includes(breakdown.oneLiner) && card.textContent.includes("Evidence"), "Reference preserves original title, one-liner and segment roles");
    const body = script().body, originalBrief = JSON.stringify(project().topicBrief);
    if (scenario === "unsafe") {
      ready.sourceUrl = "javascript:window.__unsafe=1";
      // Reload the real GET with an unsafe upstream URL, without replacing components.
      visible = false; render(); await sleep(); visible = true; render(); await sleep(200);
      const open = document.querySelector('[data-action="open-work-reference"]'); if (open && !open.disabled) open.click();
      check(!opened.length && !window.__unsafe && !document.querySelector('[data-work-reference] a[href^="javascript:"]'), "Unsafe original reference URL cannot open");
    } else {
      await click('[data-action="open-work-reference"]'); check(opened.length === 1 && opened[0] === ready.sourceUrl, "Open original uses its safe source URL");
      for (const mode of ["topic", "structure", "close"]) {
        find('[data-action="work-reference-mode"]').closest('[data-form-select]').querySelector('button').click(); await sleep(); await click('[data-menu-value="' + mode + '"]');
        check(project().reference.mode === mode, "Reference mode persists: " + mode); guard(); await reload();
      }
      await click('[data-action="inspect-work-reference"]'); await wait(() => document.querySelector('[role="dialog"]'), "Actual breakdown inspector opens");
      check(find('[role="dialog"]').textContent.includes(breakdown.template), "Inspector contains the original breakdown");
      await click('[role="dialog"] .autoedit-dialog-head button');
      await click('[data-action="remove-work-reference"]'); check(!project().reference, "Remove reference changes local Work only");
      await chooseReference();
      const select = find('[data-action="select-work-reference"]'), options = [...select.options].filter(option => option.value);
      check(options.length === 1 && options[0].value === "ready", "Only valid ready current-profile inspiration is selectable; stale/unready/malformed are rejected");
      select.closest('[data-form-select]').querySelector('button').click(); await sleep(); await click('[data-menu-value="ready"]'); await click('[data-action="attach-work-reference"]');
      check(project().reference.inspirationId === "ready" && project().reference.mode === "structure", "Explicit attach defaults to structure"); await reload();
    }
    check(script().body === body && JSON.stringify(project().topicBrief) === originalBrief, "Reference actions preserve my own brief/body");
  } else if (scenario === "angle") {
    const body = script().body, oldAngle = project().topicBrief.angle, oldTitle = project().topicBrief.title;
    await click('[data-work-stage="script"]'); find('details:has([data-action="choose-work-angle"])').open = true;
    await click('[data-action="choose-work-angle"]');
    check(project().topicBrief.angle === "Look at the hidden monthly cost" && project().topicChanged && script().body === body, "Choosing an angle preserves body and flags the changed topic");
    check(project().topicHistory.some(item => item.angle === oldAngle && item.title === oldTitle), "Previous angle and title are retained");
    check(find('[data-active-work-stage="script"]').textContent.includes("Topic changed. Rewrite when ready"), "Script workspace asks before rewriting"); guard();
    await click('[data-work-stage="topic"]'); check(find('[data-topic-history]').textContent.includes(oldAngle) && find('[data-topic-history]').textContent.includes(oldTitle), "History is rendered to the user"); await reload();
    await click('[data-work-stage="script"]'); await click('[data-action="work-write-script"]'); await wait(() => prompts.length === 1, "Explicit Write still sends once through the real app store");
    check(script().body === body && prompts[0].content.includes("Look at the hidden monthly cost") && project().writeRequest, "Explicit write uses latest angle without clearing existing body"); guard(1);
    return { scenario, realActions: true, prompts: prompts.length, referenceReads, unexpectedBoundaries: unexpected.length };
  } else if (["402", "timeout", "malformed"].includes(scenario)) {
    const before = stable(); await click('[data-action="add-work-reference"]');
    await wait(() => document.querySelector('.cf-error,[role="alert"]'), "Reference list error is visible: " + scenario);
    check(![...find('[data-action="select-work-reference"]').options].some(option => option.value) && find('[data-action="attach-work-reference"]').disabled, "Failed reference read cannot attach an item");
    const reads = referenceReads; await sleep(250); check(referenceReads === reads && stable() === before, "Read failure never retries automatically or mutates Work"); guard();
    referenceMode = "valid";
    const retry = [...document.querySelectorAll('button')].find(node => /retry|reload|重试|重新加载/i.test(node.textContent)); check(retry && !retry.disabled, "Reference read offers explicit retry"); retry.click();
    await wait(() => document.querySelector('[data-action="select-work-reference"] option[value="ready"]'), "Explicit retry recovers valid ready references");
    check(referenceReads > reads && stable() === before, "Recovery remains read-only until explicit attach");
  } else if (["owner-late", "unmount-late"].includes(scenario)) {
    await click('[data-action="add-work-reference"]'); await wait(() => pendingReference, "Deferred reference read is pending");
    const before = stable();
    if (scenario === "owner-late") { owner = "other-owner"; referenceMode = "valid"; setProfileScope(owner, "other-profile", "other-profile"); }
    else { visible = false; render(); }
    pendingReference.reject(); await sleep(250);
    check(stable() === before && !document.querySelector('[data-action="select-work-reference"] option[value="ready"]') && !document.querySelector('[role="dialog"]'), "Late old-owner/unmounted read cannot revive selection, mutate or send");
  }
  guard(); return { scenario, realActions: true, prompts: prompts.length, referenceReads, unexpectedBoundaries: unexpected.length };
};
window.topicEditorVisual = async (language, state) => {
  await i18n.changeLanguage(language); document.documentElement.lang = language; await begin();
  if (state === "reference") {
    await wait(() => document.querySelector('[data-work-reference] [data-reference-timeline]'), "Visual reference timeline");
    find('[data-work-reference]').scrollIntoView({ block: "center" });
  } else find(field("reason")).scrollIntoView({ block: "center" });
  await sleep(100); guard();
};
window.topicEditorLayout = state => {
  const target = find(state === "reference" ? '[data-action="inspect-work-reference"]' : field("reason")), rect = target.getBoundingClientRect();
  return { rootWidth: document.documentElement.scrollWidth, rect: { x: rect.x, y: rect.y, right: rect.right, bottom: rect.bottom, width: rect.width }, hitTarget: target.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)), disabled: Boolean(target.disabled), fields: document.querySelectorAll('[data-topic-field]').length, label: target.getAttribute("aria-label") || target.closest('label')?.textContent || target.textContent, reasonRendered: find('[data-topic-output]').textContent.includes(brief.reason), evidenceRendered: find('[data-topic-output]').textContent.includes(brief.missingEvidence[0]), referenceRendered: Boolean(document.querySelector('[data-work-reference] [data-reference-timeline]')), prompts: prompts.length, unexpectedBoundaries: unexpected.length };
};
