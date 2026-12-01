// Production Factory page with actual absolute shell chrome. Only HTTP/IPC edges are fixtures.
import React from "react";
import { createRoot } from "react-dom/client";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { catalogs } from "@pi-desktop/i18n";
import { ContentFactoryPage } from "../src/features/content-factory/ContentFactoryPage";
import { api } from "../src/lib/api";
import { useAppStore } from "../src/stores/app-store";
import { currentFactory, ensureFactoryLoaded, patchProject, resetFactoryForTests, takeFactoryFocus } from "../src/features/content-factory/store";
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
const brief: TopicBrief = { version: 1, recommendationId: "candidate", batchId: "batch", directionId: "default", directionRevision: 1, title: "Demo: saved recommendation", angle: "A deliberate angle", audience: "Makers", goal: "Trust", platform: "douyin", format: "talk", reason: "Actual evidence", outline: ["Explain the decision"], missingEvidence: ["Our example"], sources: [{ id: "reference", title: "Original source", platform: "douyin", summary: "Actual evidence", evidence: "text" }], createdAt: "2026-12-01" };
const response = (data: unknown) => new Response(JSON.stringify({ ok: true, data }), { headers: { "content-type": "application/json" } });
Object.assign(api, {
  nexcutAccountStatus: async () => ({ loggedIn: true, billing: false, user: { id: "owner" } }),
  loadNexcutFactory: async () => null, saveNexcutFactory: async () => { saves++; }, listNexcutStyles: async () => [],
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
  if (path === "/topics/candidate/feedback") { check(method === "PUT", "Explicit feedback only"); candidates = []; return response({ item: { id: "candidate", brief, feedback: "selected" } }); }
  if (path === "/calendar") { const from = Date.parse(url.searchParams.get("from") || ""), to = Date.parse(url.searchParams.get("to") || ""); check(Number.isFinite(from) && to >= from && (to - from) / 86400000 <= 93, "Actual calendar window"); return response({ items, workerAvailable: false }); }
  if (path === "/calendar/scheduled") return response({ item: items[0] });
  if (path === "/avatars") return response({ avatars: [], items: [] });
  if (path === "/api/presets") return new Response("[]");
  if (path === "/api/jobs") { unexpected.push("standalone job listing"); return new Response(JSON.stringify([{ id: "engine-only", title: "Standalone smart edit MUST NOT show", accountId: "owner", status: "done" }])); }
  unexpected.push(method + " " + path); throw Error("Unexpected network " + path);
}) as typeof fetch;
await ensureFactoryLoaded(); await loadProfiles(true);
const root = createRoot(document.getElementById("root")!);
function App() { return <I18nextProvider i18n={i18n}><main className="main-pane" style={{ "--ds-main-pane-min-width": "0px" } as React.CSSProperties}><div className="main-titlebar">NexCut · Offline demo</div><div className="route-surface route-page"><ContentFactoryPage page="inspiration" /></div></main></I18nextProvider>; }
const render = () => root.render(<App />);
const card = (key: string) => document.querySelector<HTMLButtonElement>('[data-topic-card="' + key + '"]');
const count = () => document.querySelectorAll("[data-topic-card]").length;
const stable = () => JSON.stringify({ projects: currentFactory().projects, scripts: currentFactory().scripts });
let original = "";
const project = (id: string, extra: Partial<ContentProject> = {}): ContentProject => ({ id, title: "Demo: the practical decision behind a better creative workflow with real evidence · " + id, topic: "Compare real trade-offs with unusually-long-unbroken-reference-" + "evidence".repeat(10), accountId: "owner", profileId: "default", scriptId: "script-" + id, createdAt: "2026-12-01", ...extra });
const recording = { upload: "video", name: "Own recording", accountId: "owner" };
const setup = async (language: string, theme: string, noCards = false) => {
  root.render(null); await frame(); empty = noCards;
  document.documentElement.dataset.theme = theme; document.documentElement.lang = language; await i18n.changeLanguage(language);
  setProfileScope("owner", "default", "default"); clearPolledCache();
  const projects: ContentProject[] = noCards ? [] : [project("pending", { manualStatus: "done", activeStage: "publish", inspirationId: "linked-source", recommendationId: "linked", calendarEntryId: "linked-calendar" }), project("writing", { writeRequest: { id: "write", status: "running", durationSeconds: 60, platforms: [], requestedAt: "2026-12-01" } }), project("presenter"), project("editing", { recordedVideo: recording, editStatus: "rendering", editJobId: "linked-engine" }), project("failed", { presenterStatus: "done", editStatus: "failed" }), project("cover", { recordedVideo: recording, editStatus: "done" }), project("publish", { recordedVideo: recording, editSkipped: true, coverSkipped: true }), project("completed", { recordedVideo: recording, editStatus: "done", coverSkipped: true, publishRecords: [{ id: "pub", platform: "douyin", publishedAt: "2026-12-01" }] }), project("archived", { archived: true }), project("foreign", { accountId: "foreign" }), project("other-profile", { profileId: "other" })];
  const scripts: ScriptDraft[] = projects.map(p => ({ id: p.scriptId!, title: p.title, body: ["pending", "writing", "archived"].includes(p.id) ? "" : "Our actual script", updatedAt: "2026-12-01" }));
  resetFactoryForTests({ version: 1, projects, scripts });
  sources = noCards ? [] : [{ id: "source", title: "Demo: saved source", body: "Actual evidence", sourceType: "text", profileId: "default" }, { id: "linked-source", title: "Deduplicated source", body: "Evidence", profileId: "default" }];
  candidates = noCards ? [] : [{ id: "candidate", brief, feedback: "saved" }, { id: "linked", brief: { ...brief, recommendationId: "linked" }, feedback: "saved" }];
  const date = new Date().toISOString().slice(0, 10);
  items = noCards ? [] : [{ id: "scheduled", title: "Demo: calendar work", date, time: "12:00", timezone: "UTC", platform: "douyin", notes: "Scheduled evidence", locked: false, autoGenerate: false, leadHours: 24, revision: 1, directionId: "default", directionRevision: 1, createdAt: date, updatedAt: date, productionAt: null, status: "planned" }, { id: "linked-calendar", title: "Linked", projectId: "pending" } as CalendarItem];
  useAppStore.setState({ page: "inspiration", navStack: [{ page: "inspiration" }], navIndex: 0 }); render();
  await wait(() => count() === (noCards ? 0 : 11) && document.querySelectorAll(".iteration-column-empty").length === (noCards ? 3 : 0), "real Factory board");
  await frame(); original = stable(); return layout();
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
  if (document.querySelector('[data-smart-edit-card], .iteration-board-controls, .iteration-topic-actions, [data-local-video-intake], input[type="file"], [data-topic-board] input, [data-topic-board] [role="group"]')) violations.push("removed UI returned");
  for (const key of ["project:archived", "project:foreign", "project:other-profile", "inspiration:linked-source", "recommendation:linked", "calendar:linked-calendar"]) if (card(key)) violations.push("scope/dedup: " + key);
  for (const node of document.querySelectorAll<HTMLElement>("[data-topic-card]")) {
    const r = node.getBoundingClientRect();
    if (node.tagName !== "BUTTON" || node.querySelector('button,a,input,[tabindex]') || node.draggable || !node.getAttribute("aria-label")) violations.push("card is not a single native accessible button");
    if (r.left < 0 || r.right > innerWidth || node.scrollWidth > node.clientWidth) violations.push("card overflow " + JSON.stringify({ left: r.left, right: r.right, client: node.clientWidth, scroll: node.scrollWidth, children: [...node.children].map(n => ({ width: n.getBoundingClientRect().width, scroll: n.scrollWidth })) }));
    for (const label of node.querySelectorAll<HTMLElement>(".iteration-topic-title, .iteration-topic-angle")) { const cs = getComputedStyle(label); if (!Number.isFinite(parseFloat(cs.lineHeight)) || parseFloat(cs.fontSize) < 12 || label.getBoundingClientRect().height > parseFloat(cs.lineHeight) * 2 + 1) violations.push("unresolved typography or unclamped text"); }
    if (node.querySelectorAll(".badge").length !== 1) violations.push("unexpected type badge");
    const stage = node.querySelector('[data-board-stage]')!, title = node.querySelector('.iteration-topic-title')!;
    if (node.lastElementChild !== stage || stage.getBoundingClientRect().top < title.getBoundingClientRect().bottom) violations.push("stage label is not at the bottom");
  }
  return { violations, width: innerWidth, height: innerHeight, scrollRect: sr.toJSON(), dockRect: dr.toJSON(), cardCount: count(), dockHeight: dr.height, headingTop: heading.top, chromeBottom: chrome.bottom, mutations: requests.filter(r => r.method !== "GET").length, columns: [...document.querySelectorAll("[data-board-column]")].map(n => n.getAttribute("data-board-column")) };
}
Object.assign(window, { factoryBoardProbe: {
  setup, layout,
  async expand() { const input = document.querySelector<HTMLTextAreaElement>(".cf-composer-input")!; Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(input, Array.from({ length: 20 }, (_, i) => "Demo composer line " + i).join("\n")); input.dispatchEvent(new Event("input", { bubbles: true })); await frame(); return layout(); },
  async bottom() { const node = document.querySelector(".cf-library-scroll")!; node.scrollTop = node.scrollHeight; await frame(); return layout(); },
  async target(key: string) { const node = card(key); check(node, "Missing " + key); node!.scrollIntoView({ block: "center" }); await frame(); const r = node!.getBoundingClientRect(); return { x: r.left + r.width - 10, y: r.top + r.height / 2 }; },
  focus(key: string) { card(key)?.focus(); },
  async expectProject(id: string) { await wait(() => useAppStore.getState().page === "projects", "project safe route"); check(takeFactoryFocus().projectId === id, "Exact Work detail entry"); check(stable() === original, "Opening mutates no data"); check(!takeTopicStart(id), "Opening must never request auto-write"); return useAppStore.getState().page; },
  async expectSource() { await wait(() => document.querySelector('[data-idea-detail="source"]'), "actual source inspector"); check(stable() === original, "Source inspection creates no Work"); },
  async expectCandidate() { await wait(() => document.querySelector('[role="dialog"]')?.textContent?.includes("Actual evidence"), "candidate inspector"); check(stable() === original && requests.every(r => r.method === "GET"), "Candidate inspection is inert"); },
  async expectCalendar() { await wait(() => requests.some(r => r.path === "/calendar/scheduled"), "calendar exact focus"); check(stable() === original, "Calendar inspection creates no Work"); },
  async candidateCreated() { await wait(() => currentFactory().projects.some(p => p.recommendationId === "candidate") || document.querySelector("[role=alert]"), "deliberate create"); check(!document.querySelector("[role=alert]"), "Create error: " + document.querySelector("[role=alert]")?.textContent + JSON.stringify(unexpected)); await wait(() => useAppStore.getState().page === "projects", "created Work safe route"); const created = currentFactory().projects.find(p => p.recommendationId === "candidate")!; check(!takeTopicStart(created.id) && !created.writeRequest && !created.startWriting, "Deliberate create is not model admission"); return { count: currentFactory().projects.length, requests: requests.filter(r => r.method !== "GET") }; },
  async progression() {
    const steps: Array<{ extra: Partial<ContentProject>; stage: string; status: string; column: string }> = [
      { extra: { writeRequest: { id: "write", status: "running", requestedAt: "now", durationSeconds: 60, platforms: [] } }, stage: "script", status: "running", column: "doing" },
      { extra: { writeRequest: undefined, scriptSkipped: true }, stage: "presenter", status: "idle", column: "doing" },
      { extra: { presenterStatus: "failed" }, stage: "presenter", status: "failed", column: "doing" },
      { extra: { presenterStatus: "done" }, stage: "edit", status: "idle", column: "doing" },
      { extra: { editStatus: "failed" }, stage: "edit", status: "failed", column: "doing" },
      { extra: { editStatus: "done" }, stage: "cover", status: "idle", column: "doing" },
      { extra: { coverSkipped: true }, stage: "publish", status: "idle", column: "doing" },
      { extra: { publishRecords: [{ id: "pub", platform: "douyin", publishedAt: "2026-12-01" }] }, stage: "completed", status: "done", column: "done" },
    ];
    const results = [];
    for (const step of steps) { patchProject("pending", step.extra); await wait(() => { const n = card("project:pending"); return n?.querySelector('[data-board-stage="' + step.stage + '"][data-stage-status="' + step.status + '"]') && n.closest("[data-board-column]")?.getAttribute("data-board-column") === step.column; }, "automatic " + step.stage + ":" + step.status); results.push({ stage: step.stage, status: step.status, column: step.column }); }
    return results;
  },
  async guards() {
    const stale = card("project:pending")!; setProfileScope("owner", "other", "default"); stale.click(); check(useAppStore.getState().page === "inspiration", "Stale scoped card cannot navigate");
    await frame(); check(!card("project:pending"), "Profile scoped work hidden");
    setProfileScope("owner", "default", "default"); await wait(() => card("project:pending"), "scope restored");
    const before = stable(), transfer = new DataTransfer(); transfer.setData("application/x-nexcut-topic", "project:pending");
    document.querySelector('[data-board-column="done"]')!.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer }));
    await frame(); check(stable() === before && card("project:pending")?.closest('[data-board-column="todo"]'), "Legacy drag payload cannot mutate status");
    return { staleClickBlocked: true, dragCannotMutate: true };
  },
  result() { check(!unexpected.length && !prompts, "No engine-only reads, IPC, or models: " + JSON.stringify(unexpected)); return { requests, unexpected, prompts, saves, empty }; },
} });
