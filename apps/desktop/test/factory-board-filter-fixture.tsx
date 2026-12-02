// Public Factory → Inspiration → TopicBoard → exact Smart edit detail. Only HTTP/host edges are replaced.
import React from "react";
import { createRoot } from "react-dom/client";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { catalogs } from "@pi-desktop/i18n";
import { IPC } from "@pi-desktop/shared";
import { ContentFactoryPage } from "../src/features/content-factory/ContentFactoryPage";
import { EditPage } from "../src/features/autoedit/AutoeditPages";
import { api } from "../src/lib/api";
import { useAppStore } from "../src/stores/app-store";
import { currentFactory, ensureFactoryLoaded, patchProject, resetFactoryForTests } from "../src/features/content-factory/store";
import { baselineProfile } from "../src/features/content-factory/profiles";
import { loadProfiles } from "../src/features/content-factory/profileStore";
import { setProfileScope } from "../src/features/content-factory/profileScope";
import { clearPolledCache } from "../src/features/content-factory/shared";
import { clearCreatorRoute } from "../src/features/creator/jobRoutes";
import { creatorNotices } from "../src/features/creator/jobNotices";

const check = (value: unknown, message: string) => { if (!value) throw Error("P2.12: " + message); };
const nativeTimeout = window.setTimeout.bind(window), nativeClear = window.clearTimeout.bind(window);
const timers = new Map<number, { fn: () => void; due: number }>();
let now = 0, timerId = 100000;
window.setTimeout = ((fn: TimerHandler, delay = 0, ...args: unknown[]) => {
  if (typeof fn === "function" && delay >= 2000 && delay <= 300000) {
    const id = ++timerId; timers.set(id, { fn: () => fn(...args), due: now + delay }); return id;
  }
  return nativeTimeout(fn, delay, ...args);
}) as typeof window.setTimeout;
window.clearTimeout = id => { timers.delete(Number(id)); nativeClear(id); };
const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
const wait = async (predicate: () => unknown, label: string) => {
  const end = performance.now() + 3500;
  while (!predicate()) { if (performance.now() > end) throw Error("P2.12: timeout " + label); await new Promise(resolve => nativeTimeout(resolve, 10)); }
  await frame();
};
const step = async (ms: number) => {
  now += ms;
  for (const [id, timer] of [...timers]) if (timer.due <= now) { timers.delete(id); timer.fn(); }
  await new Promise(resolve => nativeTimeout(resolve, 20)); await frame();
};
const i18n = createInstance();
await i18n.init({ lng: "en", resources: { en: { translation: catalogs.en }, "zh-CN": { translation: catalogs["zh-CN"] } } });
const requests: Array<{ path: string; method: string }> = [], unexpected: string[] = [];
let saves = 0, prompts = 0, owner = "owner", mode = "ok", release: (() => void) | undefined, returned = false;
const job = (id: string, status = "done", extra = {}) => ({ id, accountId: "owner", title: "Existing cut " + id + " · " + "evidence".repeat(45), status, style: "default", updatedAt: 1, progress: 0, stage: "", sceneCount: 0, duration: null, thumb: null, video: null, drafts: [], ...extra });
const jobs = [job("queued", "queued"), job("failed", "failed"), job("done"), job("done"), job("linked"), job("archived-linked", "queued"), job("profile-linked", "queued"), job("account-linked", "queued"), job("foreign", "done", { accountId: "foreign" }), job("unknown", "queued", { accountId: undefined }), job("other-profile", "queued", { profileId: "other" }), job("tagged", "done", { profileId: "default" }), job("bad-profile", "done", { profileId: null }), job("bad-status", "mystery")];
const brief = { version: 1, recommendationId: "candidate", batchId: "batch", directionId: "default", directionRevision: 1, title: "Saved candidate", angle: "A deliberate angle", audience: "Makers", goal: "Trust", platform: "douyin", format: "talk", reason: "Evidence", outline: ["Explain"], missingEvidence: [], sources: [], createdAt: "2026-12-01" };
const response = (data: unknown) => new Response(JSON.stringify({ ok: true, data }));
const profile = (id: string) => ({ ...baselineProfile("Offline creator", "Useful lessons"), id, revision: 1, createdAt: "2026-12-01", updatedAt: "2026-12-01" });
Object.assign(api, {
  nexcutAccountStatus: async () => ({ loggedIn: true, billing: false, user: { id: owner } }),
  loadNexcutFactory: async () => null, saveNexcutFactory: async () => { saves++; }, listNexcutStyles: async () => [],
  saveNexcutIdeaMedia: async () => ({}), prompt: async () => { prompts++; throw Error("Model dispatch forbidden"); },
});
window.fetch = (async (input, init = {}) => {
  const url = new URL(String(input)), path = url.pathname.replace("/api/cloud/content", ""), method = init.method || "GET";
  requests.push({ path, method }); check(method === "GET", "read-only cloud path " + path);
  if (path === "/profiles") return response({ profiles: [profile("default"), profile("other")], defaultProfileId: "default", activeProfileId: "default", maxProfiles: 5 });
  const scoped = url.searchParams.get("profileId") === "default" && owner === "owner";
  if (path === "/inspirations") return response({ items: scoped ? [{ id: "source", title: "Saved source", body: "Actual evidence", sourceType: "text", profileId: "default", accountId: "owner" }, { id: "hidden-source", title: "Other source", body: "Foreign", profileId: "other" }] : [], nextCursor: null });
  if (path === "/inspirations/source") return response({ inspiration: { id: "source", title: "Saved source", body: "Actual evidence", sourceType: "text", profileId: "default", accountId: "owner" } });
  if (path === "/topics/library") return response({ items: scoped ? [{ id: "candidate", brief, feedback: "saved" }] : [], nextCursor: null });
  if (path === "/calendar") return response({ items: scoped ? [{ id: "calendar", title: "Calendar topic", date: "2026-12-01", status: "planned", notes: "Evidence" }] : [], workerAvailable: false });
  unexpected.push(method + " " + path); throw Error("Unexpected cloud endpoint " + path);
}) as typeof fetch;
window.piDesktop = { platform: "darwin", engineBridge: true, on: () => () => {}, invoke: async (channel: string, ...args: unknown[]) => {
  if (channel === IPC.invoke.nexcutEngineCancel) return { ok: true, data: undefined };
  if (channel === IPC.invoke.nexcutEngineStatus) return { ok: true, data: { state: "ready", source: "external" } };
  check(channel === IPC.invoke.nexcutEngineRequest, "Unexpected IPC " + channel);
  const request = args[0] as { path: string; method: string };
  if (request.path.startsWith("/api/cloud/")) {
    const reply = await window.fetch("http://fixture.invalid" + request.path, { method: request.method });
    return { ok: true, data: { status: reply.status, body: await reply.text(), contentType: "application/json" } };
  }
  requests.push(request);
  check(request.method === "GET", "No mutation/paid engine calls " + request.path);
  const wire = (data: unknown, status = 200) => ({ ok: true, data: { status, body: JSON.stringify(data), contentType: "application/json" } });
  if (request.path === "/api/jobs") {
    const capturedMode = mode, snapshot = structuredClone(jobs);
    if (capturedMode === "hold") { await new Promise<void>(resolve => { release = resolve; }); returned = true; }
    if (capturedMode === "402" || capturedMode === "503") return wire({ error: "Offline read failed" }, Number(capturedMode));
    if (capturedMode === "timeout") throw new DOMException("Controlled read timeout", "TimeoutError");
    if (capturedMode === "malformed") return wire({ jobs: [] });
    if (capturedMode === "json") return { ok: true, data: { status: 200, body: "{", contentType: "application/json" } };
    return wire(snapshot);
  }
  if (request.path === "/api/presets" || request.path === "/api/effects") return wire([]);
  if (request.path.startsWith("/api/jobs/")) return wire({ ...job(request.path.split("/").at(-1)!), scenes: [], storyboard: [], review: "", log: "" });
  unexpected.push(request.path); throw Error("Unexpected engine endpoint " + request.path);
} } as unknown as typeof window.piDesktop;
await ensureFactoryLoaded(); await loadProfiles(true);
const root = createRoot(document.getElementById("root")!);
const project = (id: string, extra = {}) => ({ id, title: "Factory Work " + id, accountId: "owner", profileId: "default", createdAt: "2026-12-01", ...extra });
const documentData = { version: 1, projects: [project("todo"), project("recorded", { recordedVideo: { upload: "video", name: "Owned recording", accountId: "owner" }, editJobId: "linked", editStatus: "done" }), project("archived", { archived: true, editJobId: "archived-linked" }), project("other", { profileId: "other", editJobId: "profile-linked" }), project("foreign", { accountId: "foreign", editJobId: "account-linked" })], scripts: [] };
let initial = "", visible = true;
const stable = () => JSON.stringify({ projects: currentFactory().projects, scripts: currentFactory().scripts });
function App() {
  const page = useAppStore(state => state.page);
  return <I18nextProvider i18n={i18n}><main className="main-pane" style={{ "--ds-main-pane-min-width": "0px" } as React.CSSProperties}><div className="main-titlebar">NexCut · Library isolation verification</div><div className="route-surface route-page">{visible ? page === "edit" ? <EditPage /> : <ContentFactoryPage page="inspiration" /> : null}</div></main></I18nextProvider>;
}
const render = () => root.render(<App />);
const edits = () => document.querySelectorAll('[data-smart-edit-card]').length;
const cards = () => [...document.querySelectorAll<HTMLElement>('[data-topic-card]')].map(n => n.dataset.topicCard);
const reads = () => requests.filter(r => r.path === "/api/jobs").length;
const counts = () => [...document.querySelectorAll(".iteration-column-heading .badge")].map(n => Number(n.textContent));
const expectCounts = (expected: number[]) => check(JSON.stringify(counts()) === JSON.stringify(expected), "creator-only column counts " + JSON.stringify(counts()));
const mount = async (readMode = "ok") => {
  visible = false; render(); await frame(); timers.clear(); clearPolledCache(); clearCreatorRoute();
  mode = readMode; owner = "owner"; release = undefined; returned = false;
  setProfileScope("owner", "default", "default"); resetFactoryForTests(documentData); initial = stable();
  useAppStore.setState({ page: "inspiration", navStack: [{ page: "inspiration" }], navIndex: 0 });
  visible = true; render(); await wait(() => cards().length === 5, "factory source/candidate/calendar/Work data");
};
const invariant = () => {
  check(stable() === initial && !saves && !prompts, "library inspection never mutates Works or submits models");
  check(!unexpected.length && requests.every(r => r.method === "GET"), "only legitimate reads " + unexpected.join());
  check(!creatorNotices("owner").length && !creatorNotices("foreign").length, "no notice creation");
};
const isolated = () => {
  check(edits() === 0, "independent Smart edit task leaked into Inspiration");
  check(!document.querySelector('[data-topic-board] .iteration-board-filter,[data-topic-board] [role=radio]'), "retired type filter returned to Inspiration");
  check(reads() === 0, "Inspiration must not fetch independent Smart edit tasks");
  check(!document.querySelector('[data-smart-edit-board-error],[data-smart-edit-board-loading]'), "editing transport state must not occupy Inspiration");
};
async function probe(scenario: string) {
  if (["402", "503", "timeout", "malformed", "json", "hold"].includes(scenario)) await mount(scenario); else await mount();
  if (scenario === "automatic-state") {
    isolated();
    check(!document.querySelector('[data-action="complete-topic"],[data-action="move-back-topic"],[data-topic-card][draggable="true"]'), "manual completion control returned to Factory cards");
    const before = stable(), node = document.querySelector<HTMLElement>('[data-topic-card="project:todo"]')!, transfer = new DataTransfer();
    transfer.setData("application/x-nexcut-topic", "project:todo");
    node.dispatchEvent(new DragEvent("dragstart", { bubbles: true, cancelable: true, dataTransfer: transfer }));
    document.querySelector('[data-board-column=done]')!.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer }));
    await frame(); check(stable() === before && !saves, "dragging cannot change task state or persist manual completion");
    for (const [patch, column, status] of [
      [{ manualStatus: "done", presenterStatus: "processing" }, "doing", "running"],
      [{ presenterStatus: "failed" }, "doing", "failed"],
      [{ presenterStatus: "completed", editStatus: "running" }, "doing", "running"],
      [{ editStatus: "completed" }, "done", "done"],
    ] as const) {
      patchProject("todo", patch);
      await wait(() => { const c = document.querySelector('[data-topic-card="project:todo"]'); return c?.closest('[data-board-column]')?.getAttribute('data-board-column') === column && c.querySelector('[data-stage-status="' + status + '"]'); }, "automatic job state " + column + ":" + status);
    }
    check(currentFactory().projects.find(p => p.id === "todo")?.manualStatus === "done", "Legacy metadata is preserved, never deleted for display");
    return { scenario, automatic: true, noManualControls: true, noDragMutation: true, prompts };
  } else if (scenario === "standalone" || scenario === "controls") { isolated(); expectCounts([4,0,1]); }
  else if (scenario === "creator-records") {
    isolated(); expectCounts([4,0,1]);
    for (const key of ['project:todo','project:recorded','inspiration:source','recommendation:candidate','calendar:calendar']) check(cards().includes(key), "creator entry retained " + key);
    for (const key of ['project:archived','project:foreign','project:other']) check(!cards().includes(key), "scope/archive hidden " + key);
    check(document.querySelector('[data-board-column=done] [data-topic-card="project:recorded"]'), "a real Factory Work keeps its finished linked edit");
  } else if (scenario === "ownership") {
    isolated(); setProfileScope("owner", "other", "default");
    await wait(() => cards().length === 1 && cards()[0] === 'project:other', "profile-specific Factory data"); isolated();
    owner = "foreign"; setProfileScope(owner, "default", "default");
    await wait(() => cards().length === 1 && cards()[0] === 'project:foreign', "account-specific Factory data"); isolated();
  } else if (scenario === "source-open") {
    isolated(); document.querySelector<HTMLButtonElement>('[data-topic-card="inspiration:source"] [data-action=open-topic-card]')!.click();
    await wait(() => document.querySelector('[data-idea-detail=source]'), "saved source opens through its actual card"); isolated();
    document.querySelector<HTMLButtonElement>('[data-action=idea-back]')!.click();
    await wait(() => cards().length === 5, "source returns to creator-only board"); isolated();
  } else if (scenario === "unmount") {
    isolated(); const before = requests.length; visible = false; render(); await frame(); await step(300000);
    check(!cards().length && !edits() && reads() === 0 && requests.length === before, "unmount cannot leave a background Smart edit reader");
  } else if (["402", "503", "timeout", "malformed", "json", "hold"].includes(scenario)) {
    isolated(); await step(300000); isolated(); expectCounts([4,0,1]);
  } else if (scenario === "smart-destination") {
    isolated(); useAppStore.getState().setPage("edit");
    await wait(() => reads() > 0 && document.querySelector('.autoedit-edit-route'), "independent Smart edit destination reads its own jobs");
    check(!document.querySelector('[data-topic-board]'), "Smart edit destination remains separate from Inspiration");
  }
  invariant(); return { scenario, counts: counts(), cards: cards(), editCards: edits(), requests, saves, prompts };
}
Object.assign(window, { factoryFilterProbe: probe });
