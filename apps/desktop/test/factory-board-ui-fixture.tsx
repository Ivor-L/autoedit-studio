// Production Factory page with actual absolute shell chrome. Only HTTP/IPC edges are fixtures.
import React from "react";
import { createRoot } from "react-dom/client";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { catalogs } from "@pi-desktop/i18n";
import type { NexcutFactoryDocument } from "@pi-desktop/shared";
import { WorkTopicStep } from "../src/features/content-factory/WorkTopicStep";
import { workStageStatus } from "../src/features/content-factory/WorkModel";
import { ContentFactoryPage } from "../src/features/content-factory/ContentFactoryPage";
import { api } from "../src/lib/api";
import { useAppStore } from "../src/stores/app-store";
import { currentFactory, ensureFactoryLoaded, patchProject, resetFactoryForTests, takeFactoryFocus, useFactory } from "../src/features/content-factory/store";
import { baselineProfile } from "../src/features/content-factory/profiles";
import { loadProfiles } from "../src/features/content-factory/profileStore";
import { setProfileScope } from "../src/features/content-factory/profileScope";
import { clearPolledCache } from "../src/features/content-factory/shared";
import { takeTopicStart } from "../src/features/content-factory/flows";
import type { ContentProject, ScriptDraft } from "../src/features/content-factory/store";
import type { TopicBrief, TopicCandidate } from "../src/features/content-factory/discovery";
import type { Inspiration } from "../src/features/content-factory/cloud";
import type { CalendarItem } from "../src/features/content-factory/calendar";

const check = (value: unknown, message: string) => { if (!value) throw Error(message); };
const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
const wait = async (fn: () => unknown, message: string) => { const end = performance.now() + 6500; while (!fn()) { if (performance.now() > end) throw Error("Timeout: " + message); await new Promise(resolve => setTimeout(resolve, 10)); } };
const i18n = createInstance();
await i18n.init({ lng: "en", resources: { en: { translation: catalogs.en }, "zh-CN": { translation: catalogs["zh-CN"] } } });
const requests: Array<{ path: string; method: string }> = [], unexpected: string[] = [];
let sources: Inspiration[] = [], candidates: TopicCandidate[] = [], items: CalendarItem[] = [], saves = 0, prompts = 0, empty = false;
let persisted: NexcutFactoryDocument | null = null, editorId: string | null = null;
let feedbackMode = "ok";
let accountMode: "owner" | "foreign" | "signed-out" | "failure" = "owner", accountChecks = 0;

const pendingSources: NonNullable<Inspiration["breakdownStatus"]>[] = ["fetching", "transcribing", "analyzing", "failed", "credits", "no_content"];
const brief: TopicBrief = { version: 1, recommendationId: "candidate", batchId: "batch", directionId: "default", directionRevision: 1, title: "Demo: saved recommendation", angle: "A deliberate angle", audience: "Makers", goal: "Trust", platform: "douyin", format: "talk", reason: "Actual evidence", outline: ["Explain the decision"], missingEvidence: ["Our example"], sources: [{ id: "reference", title: "Original source", platform: "douyin", summary: "Actual evidence", evidence: "text" }], createdAt: "2026-12-01" };
const response = (data: unknown) => new Response(JSON.stringify({ ok: true, data }), { headers: { "content-type": "application/json" } });
Object.assign(api, {
  nexcutAccountStatus: async () => {
    accountChecks++;
    if (accountMode === "failure") throw Error("Offline account check failed");
    return { loggedIn: accountMode !== "signed-out", billing: false, user: { id: accountMode === "foreign" ? "foreign" : "owner" } };
  },
  loadNexcutFactory: async () => persisted, saveNexcutFactory: async (document: NexcutFactoryDocument) => { persisted = structuredClone(document); saves++; }, listNexcutStyles: async () => [],
  saveNexcutIdeaMedia: async () => ({}),
  prompt: async () => { prompts++; throw Error("No model admission allowed"); },
});
window.piDesktop = { platform: "darwin", on: () => () => {}, invoke: async (channel: string) => { unexpected.push(channel); throw Error("Unexpected IPC " + channel); } } as unknown as typeof window.piDesktop;
window.fetch = (async (input, init = {}) => {
  const url = new URL(String(input)), path = url.pathname.replace("/api/cloud/content", ""), method = init.method || "GET";
  requests.push({ path, method });
  if (path === "/profiles") return response({ profiles: [{ ...baselineProfile("Offline demo", "Useful lessons"), id: "default", revision: 1, createdAt: "2026-12-01", updatedAt: "2026-12-01" }], defaultProfileId: "default", activeProfileId: "default", maxProfiles: 5 });
  if (path === "/inspirations") return response({ items: sources, nextCursor: null });
  if (path === "/inspirations/reference") return response({ inspiration: null });
  if (path === "/topics/batches/latest") return response({ batch: null });
  if (path === "/topics/library") return response({ items: candidates, nextCursor: null });
  if (path === "/topics/candidate/feedback") {
    check(method === "PUT", "Explicit feedback only");
    if (feedbackMode === "402") return new Response(JSON.stringify({ ok: false, error: { code: "INSUFFICIENT_CREDITS", message: "Insufficient credits" } }), { status: 402 });
    if (feedbackMode === "timeout") throw new DOMException("Offline selection timeout", "TimeoutError");
    if (feedbackMode === "malformed") return response({ item: { id: "foreign", feedback: "selected" } });
    candidates = []; return response({ item: { id: "candidate", brief, feedback: "selected" } });
  }
  if (path === "/calendar") { const from = Date.parse(url.searchParams.get("from") || ""), to = Date.parse(url.searchParams.get("to") || ""); check(Number.isFinite(from) && to >= from && (to - from) / 86400000 <= 93, "Actual calendar window"); return response({ items, workerAvailable: false }); }
  if (path === "/calendar/scheduled") return response({ item: items[0] });
  if (path === "/avatars") return response({ avatars: [], items: [] });
  if (path === "/api/presets") return new Response("[]");
  if (path === "/api/jobs") return new Response(JSON.stringify(empty ? [] : [{ id: "engine-only", title: "Standalone owned smart edit", accountId: "owner", profileId: "default", status: "done" }]));
  unexpected.push(method + " " + path); throw Error("Unexpected network " + path);
}) as typeof fetch;
await ensureFactoryLoaded(); await loadProfiles(true);
const root = createRoot(document.getElementById("root")!);
function App() { const { state } = useFactory(); const editing = state.projects.find(p => p.id === editorId); return <I18nextProvider i18n={i18n}><main className="main-pane" style={{ "--ds-main-pane-min-width": "0px" } as React.CSSProperties}><div className="main-titlebar">NexCut · Offline demo</div><div className="route-surface route-page">{editing ? <WorkTopicStep project={editing} /> : <ContentFactoryPage page="inspiration" />}</div></main></I18nextProvider>; }
const render = () => root.render(<App />);
const card = (key: string) => document.querySelector<HTMLElement>('[data-topic-card="' + key + '"]');
const openButton = (key: string) => card(key)?.querySelector<HTMLButtonElement>('button[data-action="open-topic-card"]');
const action = (key: string, name: string) => card(key)?.querySelector<HTMLButtonElement>('button[data-action="' + name + '"]');
const column = (key: string) => card(key)?.closest("[data-board-column]")?.getAttribute("data-board-column");
const savedProject = (id: string) => (persisted?.projects as ContentProject[] | undefined)?.find(p => p.id === id);
const snapshotProject = (id: string) => currentFactory().projects.find(p => p.id === id)!;
const doneColumn = () => document.querySelector<HTMLElement>('[data-board-column="done"]')!;
const dragStart = (key: string) => { const transfer = new DataTransfer(); const node = card(key); check(node?.draggable, "Owned project draggable"); check(node!.dispatchEvent(new DragEvent("dragstart", { bubbles: true, cancelable: true, dataTransfer: transfer })), "Owned drag accepted"); check(transfer.getData("application/x-nexcut-topic") === key, "Scoped topic MIME"); return transfer; };
const drop = (transfer: DataTransfer, target = doneColumn()) => { target.dispatchEvent(new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer: transfer })); target.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer })); };
const count = () => document.querySelectorAll("[data-topic-card]").length;
const stable = () => JSON.stringify({ projects: currentFactory().projects, scripts: currentFactory().scripts });
let original = "", requestBaseline = 0;
const project = (id: string, extra: Partial<ContentProject> = {}): ContentProject => ({ id, title: "Demo: the practical decision behind a better creative workflow with real evidence · " + id, topic: "Compare real trade-offs with unusually-long-unbroken-reference-" + "evidence".repeat(10), accountId: "owner", profileId: "default", scriptId: "script-" + id, createdAt: "2026-12-01", ...extra });
const recording = { upload: "video", name: "Own recording", accountId: "owner" };
const setup = async (language: string, theme: string, noCards = false) => {
  root.render(null); await frame(); empty = noCards; editorId = null; accountMode = "owner";
  document.documentElement.dataset.theme = theme; document.documentElement.lang = language; await i18n.changeLanguage(language);
  setProfileScope("owner", "default", "default"); clearPolledCache();
  const projects: ContentProject[] = noCards ? [] : [project("pending", { activeStage: "publish", inspirationId: "linked-source", recommendationId: "linked", calendarEntryId: "linked-calendar" }), project("writing", { writeRequest: { id: "write", status: "running", durationSeconds: 60, platforms: [], requestedAt: "2026-12-01" } }), project("presenter"), project("editing", { recordedVideo: recording, editStatus: "rendering", editJobId: "linked-engine" }), project("failed", { presenterStatus: "done", editStatus: "failed" }), project("cover", { recordedVideo: recording, editStatus: "done" }), project("publish", { recordedVideo: recording, editSkipped: true, coverSkipped: true }), project("completed", { recordedVideo: recording, editStatus: "done", coverSkipped: true, publishRecords: [{ id: "pub", platform: "douyin", publishedAt: "2026-12-01" }] }), project("manual-edit-completed", { editStatus: "completed", manualStatus: "done", completedAt: "2026-12-01T00:00:00.000Z" }), project("archived", { archived: true }), project("foreign", { accountId: "foreign" }), project("other-profile", { profileId: "other" })];
  const scripts: ScriptDraft[] = projects.map(p => ({ id: p.scriptId!, title: p.title, body: ["pending", "writing", "archived"].includes(p.id) ? "" : "Our actual script", updatedAt: "2026-12-01" }));
  resetFactoryForTests({ version: 1, projects, scripts });
  sources = noCards ? [] : [{ id: "source", title: "Demo: saved source", body: "Actual evidence", sourceType: "text", profileId: "default" }, { id: "linked-source", title: "Deduplicated source", body: "Evidence", profileId: "default" }, ...pendingSources.map(breakdownStatus => ({ id: "source-" + breakdownStatus, title: "Demo: " + breakdownStatus, body: "Pending source evidence", sourceType: "link", profileId: "default", breakdownStatus }))];
  candidates = noCards ? [] : [{ id: "candidate", brief, feedback: "saved" }, { id: "linked", brief: { ...brief, recommendationId: "linked" }, feedback: "saved" }];
  const date = new Date().toISOString().slice(0, 10);
  items = noCards ? [] : [{ id: "scheduled", title: "Demo: calendar work", date, time: "12:00", timezone: "UTC", platform: "douyin", notes: "Scheduled evidence", locked: false, autoGenerate: false, leadHours: 24, revision: 1, directionId: "default", directionRevision: 1, createdAt: date, updatedAt: date, productionAt: null, status: "planned" }, { id: "linked-calendar", title: "Linked", projectId: "pending" } as CalendarItem];
  useAppStore.setState({ page: "inspiration", navStack: [{ page: "inspiration" }], navIndex: 0 }); render();
  await wait(() => count() === (noCards ? 0 : 18) && document.querySelectorAll(".iteration-column-empty").length === (noCards ? 3 : 0), "real Factory board");
  await frame(); original = stable(); requestBaseline = requests.length; return layout();
};
function layout() {
  const surface = document.querySelector<HTMLElement>(".cf-library-surface")!, scroll = document.querySelector<HTMLElement>(".cf-library-scroll")!, dock = document.querySelector<HTMLElement>(".cf-library-dock")!;
  const sr = scroll.getBoundingClientRect(), dr = dock.getBoundingClientRect(), chrome = document.querySelector(".main-titlebar")!.getBoundingClientRect(), heading = document.querySelector(".cf-workspace-heading")!.getBoundingClientRect();
  const violations: string[] = [];
  if ((!scroll.scrollTop && heading.top < chrome.bottom) || chrome.height !== 46) violations.push("heading hidden by actual absolute shell chrome");
  if (document.documentElement.scrollWidth > innerWidth || surface.scrollWidth > surface.clientWidth || scroll.scrollWidth > scroll.clientWidth) violations.push("horizontal overflow");
  const reserved = parseFloat(getComputedStyle(scroll.querySelector(".page-frame")!).paddingBottom);
  if (dr.bottom > innerHeight + 1 || sr.height < 200 || (sr.bottom > dr.top + 1 && reserved < dr.height + 20)) violations.push("footer lacks reserved content space");
  if (scroll.scrollTop + scroll.clientHeight >= scroll.scrollHeight - 1) for (const node of document.querySelectorAll("[data-topic-card]")) if (node.getBoundingClientRect().bottom > dr.top) violations.push("last card hidden under footer");
  if (document.querySelector('.iteration-board-controls, [data-local-video-intake], input[type="file"], [data-topic-board] input, [data-topic-board] [role="group"]')) violations.push("removed UI returned");
  if (document.querySelector('[data-smart-edit-card],.iteration-board-filter') || requests.some(request => request.path === "/api/jobs")) violations.push("independent editing tasks or controls leaked into Inspiration");
  for (const key of ["project:archived", "project:foreign", "project:other-profile", "inspiration:linked-source", "recommendation:linked", "calendar:linked-calendar"]) if (card(key)) violations.push("scope/dedup: " + key);
  for (const node of document.querySelectorAll<HTMLElement>("[data-topic-card]")) {
    const r = node.getBoundingClientRect();
    const key = node.dataset.topicCard!, open = openButton(key), project = key.startsWith("project:") ? snapshotProject(key.slice(8)) : undefined;
    if (node.tagName !== "ARTICLE" || !open || open.parentElement !== node || !open.getAttribute("aria-label") || open.querySelector('button,a,input,[tabindex]') || node.querySelector("button button")) violations.push("card needs a native accessible main-content button without nested controls");
    if (node.draggable !== !!project) violations.push("only owned projects are draggable: " + key);
    const actions = node.querySelector('[data-action="complete-topic"],[data-action="move-back-topic"]')?.parentElement, expectedAction = project?.manualStatus === "done" ? "move-back-topic" : project && column(key) !== "done" ? "complete-topic" : null;
    if (expectedAction ? !action(key, expectedAction) || actions?.parentElement !== node || (!!actions && open?.contains(actions)) || actions?.querySelectorAll("button").length !== 1 : !!actions) violations.push("separate project-only completion actions: " + key);
    if (r.left < 0 || r.right > innerWidth || node.scrollWidth > node.clientWidth) violations.push("card overflow " + JSON.stringify({ left: r.left, right: r.right, client: node.clientWidth, scroll: node.scrollWidth, children: [...node.children].map(n => ({ width: n.getBoundingClientRect().width, scroll: n.scrollWidth })) }));
    for (const label of node.querySelectorAll<HTMLElement>(".iteration-topic-title, .iteration-topic-angle")) { const cs = getComputedStyle(label); if (!Number.isFinite(parseFloat(cs.lineHeight)) || parseFloat(cs.fontSize) < 12 || label.getBoundingClientRect().height > parseFloat(cs.lineHeight) * 2 + 1) violations.push("unresolved typography or unclamped text"); }
    if (node.querySelectorAll(".badge").length !== 1) violations.push("unexpected type badge");
    const stage = node.querySelector('[data-board-stage]')!, title = node.querySelector('.iteration-topic-title')!;
    if (open?.lastElementChild !== stage || stage.getBoundingClientRect().top < title.getBoundingClientRect().bottom) violations.push("stage label is not at the bottom");
  }
  if (!empty) {
    for (const key of ["project:cover", "project:completed", "project:manual-edit-completed"]) if (column(key) !== "done") violations.push("edit completion does not require cover/publication: " + key);
    for (const status of pendingSources) { const key = "inspiration:source-" + status, stage = card(key)?.querySelector('[data-board-stage="source"]'); if (column(key) !== "todo" || card(key)?.draggable || !stage || stage.getAttribute("data-stage-status") !== (["failed", "credits", "no_content"].includes(status) ? "failed" : "running")) violations.push("pending/failed source must stay Todo: " + status); }
  }
  return { violations, width: innerWidth, height: innerHeight, scrollRect: sr.toJSON(), dockRect: dr.toJSON(), cardCount: count(), dockHeight: dr.height, headingTop: heading.top, chromeBottom: chrome.bottom, mutations: requests.filter(r => r.method !== "GET").length, columns: [...document.querySelectorAll("[data-board-column]")].map(n => n.getAttribute("data-board-column")) };
}
Object.assign(window, { factoryBoardProbe: {
  setup, layout,
  async expand() { const input = document.querySelector<HTMLTextAreaElement>(".cf-composer-input")!; Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(input, Array.from({ length: 20 }, (_, i) => "Demo composer line " + i).join("\n")); input.dispatchEvent(new Event("input", { bubbles: true })); await frame(); return layout(); },
  async bottom() { const node = document.querySelector(".cf-library-scroll")!; node.scrollTop = node.scrollHeight; await frame(); return layout(); },
  async target(key: string) { const node = openButton(key); check(node, "Missing open button " + key); node!.scrollIntoView({ block: "center" }); await frame(); const r = node!.getBoundingClientRect(); return { x: r.left + r.width - 10, y: r.top + r.height / 2 }; },
  focus(key: string) { openButton(key)?.focus(); },
  async actionTarget(key: string, name: string) {
    const node = action(key, name); check(node, "Missing " + name + " for " + key); node!.scrollIntoView({ block: "center" }); await frame(); const r = node!.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  },
  actionVisible(key: string, name: string) {
    const node = action(key, name), actions = node?.closest(".iteration-topic-actions"); check(node && actions, "Completion action exists"); const style = getComputedStyle(actions!); check(style.opacity === "1" && style.pointerEvents !== "none", "Completion action reachable on hover/focus"); check(!!node!.getAttribute("aria-label") || !!node!.textContent?.trim(), "Completion action accessible name"); return true;
  },
  async expectManual(id: string, done: boolean, derivedColumn: string) {
    await wait(() => (snapshotProject(id).manualStatus === "done") === done && column("project:" + id) === derivedColumn && !action("project:" + id, done ? "move-back-topic" : "complete-topic")?.disabled, "manual status and board transition " + id);
    const project = snapshotProject(id), actual = stable();
    check(useAppStore.getState().page === "inspiration" && !takeTopicStart(id), "Completion neither opens Work nor admits auto-write");
    check(derivedColumn === "done" ? Number.isFinite(Date.parse(project.completedAt || "")) : project.completedAt === undefined, "Completion timestamp follows effective completion");
    if (id === "manual-edit-completed") check(project.completedAt === "2026-12-01T00:00:00.000Z", "Clearing manual flag preserves actual completion timestamp");
    await wait(() => JSON.stringify(savedProject(id)) === JSON.stringify(project), "actual Main document persistence");
    render(); await frame(); check(stable() === actual && column("project:" + id) === derivedColumn, "Completion survives rerender");
    return { id, done, column: derivedColumn, completedAt: project.completedAt ?? null, persisted: true };
  },
  async ownedDrag(id: string) {
    const before = snapshotProject(id), transfer = dragStart("project:" + id); drop(transfer);
    await wait(() => snapshotProject(id).manualStatus === "done" && column("project:" + id) === "done", "owned drag completes project");
    card("project:" + id)?.dispatchEvent(new DragEvent("dragend", { bubbles: true, dataTransfer: transfer }));
    check(before.manualStatus !== "done", "Drag began from unfinished project"); return transfer.getData("application/x-nexcut-topic");
  },
  async rejectCompletion(mode: "foreign" | "signed-out" | "failure", viaDrag = false) {
    accountMode = mode; const before = stable(), checked = accountChecks;
    try {
      if (viaDrag) drop(dragStart("project:pending")); else { const node = action("project:pending", "complete-topic"); check(node, "Completion entry exists"); node!.click(); }
      await wait(() => accountChecks > checked, "actual account IPC boundary reached");
      await wait(() => !action("project:pending", "complete-topic")?.disabled && !!document.querySelector('[data-topic-board] [role="alert"]'), "observable rejected account/owner check");
      check(accountChecks > checked && stable() === before && column("project:pending") === "todo", "Rejected account/owner boundary cannot mutate");
      return { mode, viaDrag, unchanged: true };
    } finally { accountMode = "owner"; }
  },
  async topicEditor(id: string) { editorId = id; render(); await wait(() => document.querySelector("[data-topic-sentence]"), "actual Work title editor"); },
  async expectTopicEdited(id: string, title: string) {
    await wait(() => snapshotProject(id).topicBrief?.title === title, "actual Work title input");
    const project = snapshotProject(id), states = workStageStatus(project, currentFactory().scripts.find(s => s.id === project.scriptId));
    check(states.topic === "done" && ["done", "completed"].includes(project.editStatus || ""), "Title edit preserves topic and actual edit completion");
    editorId = null; render(); await wait(() => column("project:" + id) === "done", "edited completed Work stays Done");
    return { id, topic: states.topic, editStatus: project.editStatus, column: column("project:" + id) };
  },
  async expectProject(id: string) { await wait(() => useAppStore.getState().page === "projects", "project safe route"); check(takeFactoryFocus().projectId === id, "Exact Work detail entry"); check(stable() === original, "Opening mutates no data"); check(!takeTopicStart(id), "Opening must never request auto-write"); return useAppStore.getState().page; },
  async expectSource() { await wait(() => document.querySelector('[data-idea-detail="source"]'), "actual source inspector"); check(stable() === original, "Source inspection creates no Work"); },
  async expectCandidate() { await wait(() => document.querySelector('[role="dialog"]')?.textContent?.includes("Actual evidence"), "candidate inspector"); check(stable() === original && requests.slice(requestBaseline).every(r => r.method === "GET"), "Candidate inspection is inert"); },
  async expectCalendar() { await wait(() => requests.some(r => r.path === "/calendar/scheduled"), "calendar exact focus"); check(stable() === original, "Calendar inspection creates no Work"); },
  setFeedbackMode(mode: string) { feedbackMode = mode; },
  async rejectedSelection() {
    await wait(() => !!document.querySelector('[role="dialog"] [role="alert"]'), "Failed selection remains retryable");
    const created = currentFactory().projects.filter(p => p.recommendationId === "candidate");
    check(created.length === 1 && !takeTopicStart(created[0].id) && !created[0].writeRequest && !created[0].startWriting, "Rejected selection never authorizes writing");
    check(useAppStore.getState().page === "inspiration" && !prompts, "Failed selection does not navigate or dispatch");
    return created[0].id;
  },
  async retrySelection(id: string) {
    feedbackMode = "ok";
    const node = document.querySelector<HTMLButtonElement>('[role="dialog"] .autoedit-dialog-foot button:last-child');
    check(node && !node.disabled, "Explicit selection retry available"); node!.click(); node!.click();
    await wait(() => useAppStore.getState().page === "projects", "Successful retry opens Work");
    const created = currentFactory().projects.filter(p => p.recommendationId === "candidate");
    check(created.length === 1 && created[0].id === id && takeTopicStart(id) && !takeTopicStart(id), "Retry reuses one Work and one automatic writing handoff");
  },
  async candidateCreated() { await wait(() => currentFactory().projects.some(p => p.recommendationId === "candidate") || document.querySelector("[role=alert]"), "deliberate create"); check(!document.querySelector("[role=alert]"), "Create error: " + document.querySelector("[role=alert]")?.textContent + JSON.stringify(unexpected)); await wait(() => useAppStore.getState().page === "projects", "created Work safe route"); const created = currentFactory().projects.find(p => p.recommendationId === "candidate")!; check(takeTopicStart(created.id) && !takeTopicStart(created.id) && !created.writeRequest && !created.startWriting, "P2.11 deliberate create requests automatic writing exactly once"); return { count: currentFactory().projects.length, requests: requests.filter(r => r.method !== "GET") }; },
  async progression() {
    const steps: Array<{ extra: Partial<ContentProject>; stage: string; status: string; column: string }> = [
      { extra: { writeRequest: { id: "write", status: "running", requestedAt: "now", durationSeconds: 60, platforms: [] } }, stage: "script", status: "running", column: "doing" },
      { extra: { writeRequest: undefined, scriptSkipped: true }, stage: "presenter", status: "idle", column: "doing" },
      { extra: { presenterStatus: "failed" }, stage: "presenter", status: "failed", column: "doing" },
      { extra: { presenterStatus: "done" }, stage: "edit", status: "idle", column: "doing" },
      { extra: { editStatus: "failed" }, stage: "edit", status: "failed", column: "doing" },
      { extra: { editStatus: "done" }, stage: "completed", status: "done", column: "done" },
      { extra: { coverSkipped: true }, stage: "completed", status: "done", column: "done" },
      { extra: { publishRecords: [{ id: "pub", platform: "douyin", publishedAt: "2026-12-01" }] }, stage: "completed", status: "done", column: "done" },
    ];
    const results = [];
    for (const step of steps) { patchProject("pending", step.extra); await wait(() => { const n = card("project:pending"); return n?.querySelector('[data-board-stage="' + step.stage + '"][data-stage-status="' + step.status + '"]') && n.closest("[data-board-column]")?.getAttribute("data-board-column") === step.column; }, "automatic " + step.stage + ":" + step.status); results.push({ stage: step.stage, status: step.status, column: step.column }); }
    return results;
  },
  async guards() {
    const stale = openButton("project:pending")!, staleComplete = action("project:pending", "complete-topic")!, before = stable(); setProfileScope("owner", "other", "default"); stale.click(); staleComplete.click(); check(stable() === before, "Stale scoped action cannot mutate"); check(useAppStore.getState().page === "inspiration", "Stale scoped card cannot navigate");
    await frame(); check(!card("project:pending"), "Profile scoped work hidden");
    setProfileScope("owner", "default", "default"); await wait(() => card("project:pending"), "scope restored");
    for (const key of ["project:pending", "project:foreign", "inspiration:source", "inspiration:source-analyzing"]) {
      const forged = new DataTransfer(); forged.setData("application/x-nexcut-topic", key); drop(forged); await frame(); check(stable() === before, "External forged MIME cannot mutate: " + key);
    }
    const ended = dragStart("project:pending"); card("project:pending")!.dispatchEvent(new DragEvent("dragend", { bubbles: true, dataTransfer: ended })); drop(ended); await frame(); check(stable() === before, "Ended drag cannot be replayed");
    const staleDrag = dragStart("project:pending"), staleDrop = doneColumn(); setProfileScope("owner", "other", "default"); drop(staleDrag, staleDrop); await frame(); check(stable() === before, "Stale scope drag cannot mutate");
    setProfileScope("owner", "default", "default"); await wait(() => card("project:pending"), "scope restored after drag"); drop(staleDrag); await frame(); check(stable() === before, "Restoring scope cannot revive stale drag");
    const mismatch = dragStart("project:pending"); mismatch.setData("application/x-nexcut-topic", "project:writing"); drop(mismatch); await frame(); check(stable() === before, "Forged identity cannot redirect active drag");
    const notDone = dragStart("project:pending"); drop(notDone, document.querySelector('[data-board-column="doing"]')!); await frame(); check(stable() === before, "Non-Done drop is inert");
    check(column("project:pending") === "todo", "Safety checks preserve derived Todo");
    return { staleClickBlocked: true, staleActionBlocked: true, forgedDropBlocked: true, endedDragBlocked: true, staleDragBlocked: true, mismatchedDragBlocked: true, nonDoneDropBlocked: true };
  },
  result() { check(!unexpected.length && !prompts, "Only expected reads, no unexpected IPC or models: " + JSON.stringify(unexpected)); return { requests, unexpected, prompts, saves, empty }; },
} });
