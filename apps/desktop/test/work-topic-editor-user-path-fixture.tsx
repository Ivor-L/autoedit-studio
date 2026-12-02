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
const scenario = new URLSearchParams(location.search).get("scenario") || "sentence";
const sessions = [], prompts = [], unexpected = [], http = [], saves = [], opened = [];
let owner = "owner", hostListener, visible = true, generation = 0, referenceReads = 0, detailReads = 0, pendingDetail;
const detailMode = ["402", "timeout", "malformed"].includes(scenario) ? scenario : ["owner-late", "unmount-late"].includes(scenario) ? "late" : "valid";
const brief = { version: 1, recommendationId: "", batchId: "", directionId: "profile", directionRevision: 1, title: "Check the actual bill", angle: "Compare verified costs", audience: "Renters", goal: "Help an informed choice", platform: "Douyin", format: "Spoken", reason: "A recurring bill affects everyday decisions", outline: ["Show the bill", "Compare the alternatives"], missingEvidence: ["A dated receipt", "A measured comparison"], anchor: "I checked twelve monthly bills", sources: [{ id: "bill", title: "Original bill", platform: "Web", summary: "A dated primary source", evidence: "text", sourceUrl: "https://example.com/bill" }], createdAt: "2026-12-01" };
const breakdown = { oneLiner: "Explain the hidden recurring cost", hook: { quote: "Check your bill", type: "question", why: "Makes a concrete gap visible" }, segments: [{ start: 0, end: 5, role: "Hook", summary: "Ask about the actual bill" }, { start: 5, end: 23, role: "Evidence", summary: "Show a dated receipt" }], whyViral: { reusable: ["Concrete comparison"], notReusable: ["Someone else's experience"] }, template: "Question → evidence → decision", topics: [{ title: "My own cost comparison", angle: "Read the receipt first", why: "A practical next step" }], sourceQuality: "transcript", profileId: "profile", profileRevision: 1, model: "offline", createdAt: "2026-12-01" };
const ready = { id: "ready", title: "Original reference title", body: "Original reference facts", sourceType: "link", sourceUrl: "https://example.com/reference", transcript: "Original words must not replace my draft.", profileId: "profile", breakdownStatus: "ready", breakdown };
if (scenario === "title-only") Object.assign(brief, { title: "", angle: "", audience: "", reason: "", outline: [], missingEvidence: [], anchor: "", sources: [] });
if (scenario === "unsafe") { ready.sourceUrl = "javascript:window.__unsafe=1"; brief.sources[0].sourceUrl = "javascript:window.__unsafe=1"; }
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
  if (path === "/api/cloud/content/inspirations/ready") {
    detailReads++;
    if (detailMode === "402") return new Response(JSON.stringify({ ok: false, error: { code: "INSUFFICIENT_CREDITS", message: "Controlled inspector read 402" } }), { status: 402 });
    if (detailMode === "timeout") throw new DOMException("Controlled inspector read timeout", "TimeoutError");
    if (detailMode === "malformed") return new Response("{invalid-json");
    if (detailMode === "late") return new Promise((resolve, reject) => { pendingDetail = { resolve: () => resolve(response({ inspiration: ready })), reject: () => reject(new DOMException("Controlled late inspector failure", "TimeoutError")) }; });
    return response({ inspiration: ready });
  }
  if (path === "/api/cloud/content/inspirations") {
    referenceReads++; check(url.searchParams.get("profileId") === "profile" || owner !== "owner", "Reference GET is profile scoped");
    return response({ items: referenceItems, nextCursor: null });
  }
  unexpected.push(method + ":" + path); throw Error("Unexpected HTTP boundary");
};
await i18n.use(initReactI18next).init({ lng: "en", resources: { en: { translation: catalogs.en }, "zh-CN": { translation: catalogs["zh-CN"] } }, interpolation: { escapeValue: false } });
await ensureFactoryLoaded(); await loadProfiles();
resetFactoryForTests({ version: 1, projects: [{ id: "work", accountId: "owner", profileId: "profile", title: brief.title, topic: brief.title, topicBrief: brief, scriptId: "draft", activeStage: "topic", autoEdit: false, reference: { inspirationId: "ready", mode: "structure" }, topicHistory: [{ ...structuredClone(brief), title: "Frozen earlier topic", angle: "Frozen earlier angle" }], writeDetails: { altAngles: ["Look at the hidden monthly cost"] }, createdAt: "2026-12-01" }], scripts: [{ id: "draft", title: "My current draft", body: "My current draft must survive a topic change.", projectId: "work", creationBrief: "Use my own evidence.", updatedAt: "2026-12-01", versions: [{ title: "Frozen earlier draft", script: "Keep the original version." }] }] });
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
const stable = () => JSON.stringify({ brief: project().topicBrief, reference: project().reference, history: project().topicHistory, changed: project().topicChanged, script: script() });
const hidden = () => { const { title, ...rest } = project().topicBrief; return JSON.stringify({ brief: rest, reference: project().reference, script: script() }); };
const guard = (expectedPrompts = 0) => {
  check(!unexpected.length, "Unexpected boundaries: " + unexpected.join(","));
  check(http.every(item => item.method === "GET"), "No paid/mutation network calls");
  check(prompts.length === expectedPrompts, "Only explicit writing sends a model request: " + prompts.length);
  check(!project().startWriting && (expectedPrompts || !project().writeRequest), "Entry, editing and navigation never arm writing");
  for (const [key, action] of Object.entries(originalActions)) check(useAppStore.getState()[key] === action, "Real app store action: " + key);
};
const sentenceContract = () => {
  const topic = find('[data-work-topic]'), fields = topic.querySelectorAll('[data-topic-field]'), inputs = topic.querySelectorAll('input,textarea,select,[contenteditable="true"]');
  check(fields.length === 1 && inputs.length === 1 && fields[0] === inputs[0] && inputs[0].matches('textarea[data-topic-field="title"][data-topic-sentence]'), "Topic input must be one sentence only: fields=" + fields.length + ", editable=" + inputs.length);
  check(!topic.querySelector('details,p,small,[data-topic-history],[data-topic-source-field],.work-topic-reference,[data-action="add-work-reference"]'), "No extended form, hint paragraphs, source/reference picker or history editor");
};
async function begin() {
  await wait(() => document.querySelector('.cf-project-agent-panel .composer-input'), "Owned discussion ready");
  check(sessions.length === 1 && prompts.length === 0, "Entry creates one text discussion and never sends");
  await wait(() => document.querySelector(field("title")), "Public topic sentence exists");
  sentenceContract();
  if (find('[data-work-discussion-toggle]').getAttribute("aria-pressed") === "true") await click('[data-work-discussion-toggle]');
}
async function reload() {
  await wait(() => saves.length && ["topicBrief", "reference", "topicHistory", "topicChanged"].every(key => JSON.stringify(saves.at(-1).projects[0][key]) === JSON.stringify(project()[key])) && JSON.stringify(saves.at(-1).scripts[0]) === JSON.stringify(script()), "Factory save reaches host boundary");
  const before = stable(), stored = normalizeFactory(structuredClone(saves.at(-1)));
  resetFactoryForTests(stored); render(); await sleep(200);
  check(stable() === before, "Host document normalize/reload preserves the brief, reference, history and complete script");
}
async function inspectReference() {
  const button = find('[data-topic-output] button'); check(/breakdown|拆解/i.test(button.textContent), "Existing output offers breakdown inspection");
  button.click(); await wait(() => document.querySelector('[role="dialog"] [data-breakdown="ready"]'), "Actual read-only breakdown inspector opens");
  check(!document.querySelector('[data-action="start-breakdown-topic"],[data-action="save-breakdown-topic"],[data-action="start-breakdown"],[data-action="visual-breakdown"]'), "Inspection exposes no paid/create actions");
}
window.topicEditorProbe = async () => {
  await begin();
  if (scenario === "sentence") {
    const before = hidden(), original = structuredClone(project().topicBrief), history = structuredClone(project().topicHistory);
    find(field("title")).focus(); find(field("title")).dispatchEvent(new FocusEvent("focusin", { bubbles: true })); await sleep();
    await input(field("title"), original.title); check(JSON.stringify(project().topicHistory) === JSON.stringify(history), "No-op title input never creates history");
    for (const value of ["What is on", "What is on my actual bill?"]) await input(field("title"), value);
    check(project().topicBrief.title === "What is on my actual bill?" && project().topic === "What is on my actual bill?", "One-sentence edit persists title and topic");
    check(hidden() === before, "Title editing preserves all hidden structured fields, provenance, reference and complete script");
    check(JSON.stringify(project().topicHistory) === JSON.stringify([...history, original]), "One focus edit freezes exactly the original brief, never intermediate keystrokes: " + JSON.stringify({ actual: project().topicHistory, expected: [...history, original] }));
    check(project().topicChanged, "Existing draft is flagged for deliberate rewrite"); guard(); await reload(); sentenceContract();
    check(find(field("title")).value === "What is on my actual bill?", "Sentence survives host normalize/reload");
    const frozen = JSON.stringify(project().topicHistory);
    find(field("title")).focus(); find(field("title")).dispatchEvent(new FocusEvent("focusin", { bubbles: true })); await input(field("title"), "Should I compare my own receipt?");
    check(JSON.stringify(project().topicHistory.slice(0, -1)) === frozen && project().topicHistory.at(-1).title === "What is on my actual bill?", "A new focus session freezes a new baseline without mutating old snapshots");
    check(hidden() === before, "Second title edit still preserves hidden values and complete script"); await reload(); sentenceContract();
    check(find('[data-topic-output]').textContent.includes("Should I compare my own receipt?"), "Current saved topic appears in existing output");
    await click('[data-action="work-next"]'); check(document.querySelector('[data-active-work-stage="script"]'), "One-sentence Next reaches the script workspace");
    check(script().body === "My current draft must survive a topic change.", "Next preserves the user's script");
  } else if (scenario === "title-only") {
    check(find('[data-action="work-next"]').disabled, "Empty sentence cannot continue");
    const before = hidden(); find(field("title")).focus(); await input(field("title"), "   ");
    check(find('[data-action="work-next"]').disabled && find('[data-action="project-quick-angle"]').disabled, "Whitespace cannot continue or generate");
    await input(field("title"), "Explain my actual bill"); check(hidden() === before, "A title-only Work never fabricates optional evidence");
    await reload(); sentenceContract(); check(!find('[data-action="work-next"]').disabled, "One sentence alone enables Next");
    await click('[data-action="work-next"]'); check(document.querySelector('[data-active-work-stage="script"]') && hidden() === before, "Title-only continuation retains the existing draft and empty structured values");
  } else if (scenario === "no-write") {
    const before = stable(); await sleep(200); guard();
    for (const stage of ["script", "topic"]) { await click('[data-work-stage="' + stage + '"]'); guard(); }
    sentenceContract(); await reload(); check(stable() === before, "Entry, stage switching and reload are read-only for topic/reference/history/script");
  } else if (scenario === "provenance") {
    const before = stable(), output = find('[data-topic-output]');
    for (const value of [brief.title, brief.angle, brief.audience, brief.reason, brief.anchor, ...brief.outline, ...brief.missingEvidence]) check(output.textContent.includes(value), "Saved structured output remains readable: " + value);
    check(!output.querySelector('input,textarea'), "Output is not a duplicate input form");
    output.querySelector('details').open = true; check(output.textContent.includes(brief.sources[0].title), "Saved source provenance stays in output");
    await inspectReference(); await wait(() => detailReads === 1, "Explicit inspection performs one read-only detail GET");
    const dialog = find('[role="dialog"]');
    for (const value of [breakdown.oneLiner, breakdown.template, breakdown.segments[1].summary]) check(dialog.textContent.includes(value), "Inspector retains original breakdown evidence: " + value);
    await click('[role="dialog"] .autoedit-dialog-head button'); await reload(); sentenceContract();
    check(stable() === before, "Output inspection and reload preserve hidden evidence/reference/history and script");
  } else if (scenario === "unsafe") {
    const before = stable(); await inspectReference(); await wait(() => detailReads === 1, "Unsafe upstream reference read is observed");
    for (const link of document.querySelectorAll('[data-topic-output] a,[role="dialog"] a')) link.click();
    check(!opened.length && !window.__unsafe && !document.querySelector('[data-topic-output] [href^="javascript:"],[role="dialog"] [href^="javascript:"]'), "Hidden unsafe source/reference URLs never become executable links");
    check(stable() === before, "Unsafe-reference inspection remains read-only");
  } else if (scenario === "angle") {
    const original = structuredClone(project().topicBrief), history = structuredClone(project().topicHistory), draft = JSON.stringify(script());
    await click('[data-work-stage="script"]'); find('details:has([data-action="choose-work-angle"])').open = true;
    await click('[data-action="choose-work-angle"]');
    check(project().topicBrief.angle === "Look at the hidden monthly cost" && project().topicChanged && JSON.stringify(script()) === draft, "Choosing an AI angle flags deliberate rewrite without replacing the draft");
    check(JSON.stringify(project().topicHistory) === JSON.stringify([...history, original]), "Chosen AI angle retains the complete original snapshot");
    check(find('[data-active-work-stage="script"]').textContent.includes("Topic changed. Rewrite when ready"), "Script workspace asks before rewriting"); guard();
    await click('[data-work-stage="topic"]'); sentenceContract();
    check(find('[data-topic-output]').textContent.includes("Look at the hidden monthly cost"), "Chosen AI angle appears in output, never an extra input"); await reload();
    await click('[data-work-stage="script"]'); await click('[data-action="work-write-script"]'); await wait(() => prompts.length === 1, "Only explicit Rewrite sends once through the real app store");
    check(JSON.stringify(script()) === draft && prompts[0].content.includes("Look at the hidden monthly cost") && project().writeRequest, "Explicit rewrite uses latest angle without clearing the existing script"); guard(1);
    return { scenario, realActions: true, prompts: prompts.length, referenceReads, detailReads, unexpectedBoundaries: unexpected.length };
  } else if (["402", "timeout", "malformed"].includes(scenario)) {
    const before = stable(); await inspectReference();
    await wait(() => document.querySelector('[role="dialog"] .cf-error,[role="dialog"] [role="alert"]'), "Accessible inspector detail-read error is visible: " + scenario);
    const reads = detailReads; await sleep(250);
    check(reads === 1 && detailReads === reads && stable() === before, "Failed inspector GET never retries, writes or changes saved Work");
  } else if (["owner-late", "unmount-late"].includes(scenario)) {
    const before = stable(); await inspectReference(); await wait(() => pendingDetail, "Explicit inspector detail read is pending");
    if (scenario === "owner-late") { owner = "other-owner"; setProfileScope(owner, "other-profile", "other-profile"); }
    else { visible = false; render(); }
    pendingDetail.reject(); await sleep(250);
    check(stable() === before && !document.querySelector('[role="dialog"] .cf-error,[role="dialog"] [role="alert"]'), "Old-owner/unmounted inspector read cannot surface a late error or mutate Work");
  } else throw Error("Unknown topic scenario: " + scenario);
  guard(); return { scenario, realActions: true, prompts: prompts.length, referenceReads, detailReads, unexpectedBoundaries: unexpected.length };
};
window.topicEditorVisual = async (language, state) => {
  await i18n.changeLanguage(language); document.documentElement.lang = language; await begin();
  if (state === "reference") await inspectReference(); else find(field("title")).scrollIntoView({ block: "center" });
  await sleep(100); guard();
};
window.topicEditorLayout = state => {
  const target = find(state === "reference" ? '[role="dialog"] .autoedit-dialog-head button' : field("title")), rect = target.getBoundingClientRect();
  return { rootWidth: document.documentElement.scrollWidth, rect: { x: rect.x, y: rect.y, right: rect.right, bottom: rect.bottom, width: rect.width }, hitTarget: target.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)), disabled: Boolean(target.disabled), fields: document.querySelectorAll('[data-topic-field]').length, label: target.getAttribute("aria-label") || target.closest('label')?.textContent || target.textContent, reasonRendered: find('[data-topic-output]').textContent.includes(brief.reason), evidenceRendered: find('[data-topic-output]').textContent.includes(brief.missingEvidence[0]), referenceRendered: Boolean(document.querySelector('[data-topic-output] button')), prompts: prompts.length, unexpectedBoundaries: unexpected.length };
};
