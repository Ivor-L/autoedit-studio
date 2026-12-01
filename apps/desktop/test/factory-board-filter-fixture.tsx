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
import { currentFactory, ensureFactoryLoaded, resetFactoryForTests } from "../src/features/content-factory/store";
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
  return <I18nextProvider i18n={i18n}><main className="main-pane" style={{ "--ds-main-pane-min-width": "0px" } as React.CSSProperties}><div className="main-titlebar">NexCut · Offline filter verification</div><div className="route-surface route-page">{visible ? page === "edit" ? <EditPage /> : <ContentFactoryPage page="inspiration" /> : null}</div></main></I18nextProvider>;
}
const render = () => root.render(<App />);
const edits = () => [...document.querySelectorAll<HTMLElement>("[data-smart-edit-card]")].map(node => node.dataset.smartEditCard).join();
const factoryCards = () => document.querySelectorAll("[data-topic-card]").length;
const filters = () => [...document.querySelectorAll<HTMLButtonElement>('[data-topic-board] [role="radio"]')];
const reads = () => requests.filter(r => r.path === "/api/jobs").length;
const counts = () => [...document.querySelectorAll(".iteration-column-heading .badge")].map(n => Number(n.textContent));
const expectCounts = (expected: number[]) => check(JSON.stringify(counts()) === JSON.stringify(expected), "filtered column counts " + JSON.stringify(counts()));
const choose = async (index: number) => { check(filters().length === 3, "missing All / Avatar / Smart edit filter"); filters()[index].click(); await frame(); check(filters()[index].getAttribute("aria-checked") === "true", "selected filter state"); };
const boardReady = async () => { await wait(() => factoryCards() === 5, "factory source/candidate/calendar/Work data"); };
const readyEdits = async () => { await wait(() => edits() === "queued,failed,done,tagged", "standalone jobs integrated into production board"); };
const mount = async (readMode = "ok") => {
  visible = false; render(); await frame(); timers.clear(); clearPolledCache(); clearCreatorRoute();
  mode = readMode; owner = "owner"; release = undefined; returned = false;
  setProfileScope("owner", "default", "default"); resetFactoryForTests(documentData); initial = stable();
  useAppStore.setState({ page: "inspiration", navStack: [{ page: "inspiration" }], navIndex: 0 });
  visible = true; render(); await boardReady();
};
const invariant = () => {
  check(stable() === initial && !saves && !prompts, "filter/inspect never mutates Works or submits models");
  check(!unexpected.length && requests.every(r => r.method === "GET"), "only legitimate reads " + unexpected.join());
  check(!creatorNotices("owner").length && !creatorNotices("foreign").length, "no notice creation");
};
async function probe(scenario: string) {
  await mount();
  if (scenario === "controls") {
    check(filters().length === 3, "missing All / Avatar / Smart edit filter");
    check(filters().map(n => n.textContent).join() === "All,Avatar,Smart edit" && filters()[0].getAttribute("aria-checked") === "true", "localized default All");
  } else if (scenario === "standalone") {
    // Wait only for independent factory reads; old code has no edit reader and must fail behaviorally.
    await frame(); check(edits() === "queued,failed,done,tagged", "standalone jobs missing from production board");
  } else if (scenario === "partition") {
    await readyEdits(); expectCounts([4, 2, 3]);
    check(document.querySelector('[data-board-column="doing"] [data-smart-edit-card="failed"]')?.textContent?.includes("Failed"), "failed stays inspectable in Doing");
    await choose(1); check(factoryCards() === 5 && !edits(), "Avatar keeps all creator records including recorded Work"); expectCounts([4, 0, 1]);
    await choose(2); check(factoryCards() === 0 && edits() === "queued,failed,done,tagged", "Smart edit includes only proven independent edits"); expectCounts([0, 2, 2]);
    await choose(0); check(factoryCards() === 5 && edits().split(",").length === 4 && document.querySelectorAll(".iteration-board").length === 1, "All is one deduplicated union"); expectCounts([4, 2, 3]);
    const before = reads(); await choose(1); await choose(2); await choose(0); check(reads() === before, "filter clicks cause no network admission or refresh");
  } else if (scenario === "ownership") {
    await readyEdits();
    const stale = document.querySelector<HTMLButtonElement>('[data-smart-edit-card="done"] button')!;
    setProfileScope("owner", "other", "default"); stale.click(); check(useAppStore.getState().page === "inspiration", "stale scope click blocked");
    await wait(() => edits() === "other-profile", "tagged nondefault only; all links still win"); check(!document.querySelector('[data-smart-edit-card="profile-linked"]'), "other-profile link never duplicated");
    owner = "foreign"; setProfileScope(owner, "default", "default"); await wait(() => edits() === "foreign", "actual foreign owner only");
    owner = "owner"; setProfileScope(owner, "default", "default"); await readyEdits();
    for (const id of ["unknown", "foreign", "bad-profile", "bad-status", "linked", "archived-linked", "profile-linked", "account-linked"]) check(!document.querySelector('[data-smart-edit-card="' + id + '"]'), "unsafe/deduplicated job hidden " + id);
  } else if (scenario === "statuses") {
    for (const status of ["review", "planned", "draft", "running"]) jobs.push(job("status-" + status, status));
    await mount(); await wait(() => edits().split(",").length === 8, "all valid status cards"); expectCounts([4, 6, 3]);
    for (const status of ["review", "planned", "draft", "running"]) check(document.querySelector('[data-board-column="doing"] [data-smart-edit-card="status-' + status + '"]'), "non-done status stays Doing " + status);
  } else if (scenario === "bounded") {
    jobs.splice(0, jobs.length, ...Array.from({ length: 600 }, (_, index) => job("bounded-" + index)));
    await mount(); await wait(() => edits().split(",").length === 500, "bounded public projection"); expectCounts([4, 0, 501]);
    await choose(2); expectCounts([0, 0, 500]); check(!document.querySelector('[data-smart-edit-card="bounded-500"]'), "never exceeds 500 input jobs");
  } else if (scenario === "route") {
    await readyEdits(); await choose(2); document.querySelector<HTMLButtonElement>('[data-smart-edit-card="done"] button')!.click();
    await wait(() => useAppStore.getState().page === "edit" && requests.some(r => r.path === "/api/jobs/done") && document.querySelector("h1")?.textContent?.startsWith("Existing cut done"), "real existing Smart edit detail route");
    check(requests.filter(r => /^\/api\/jobs\//.test(r.path)).every(r => r.path === "/api/jobs/done"), "exact job detail not another task");
  } else if (scenario === "poll") {
    await readyEdits(); jobs[0].status = "done"; await step(4000);
    await wait(() => document.querySelector('[data-board-column="done"] [data-smart-edit-card="queued"]'), "active read moves job to Done"); expectCounts([4, 1, 4]);
    const before = reads(); await step(30000); check(reads() === before, "terminal-only response stops polling including failed jobs");
  } else if (["402", "503", "timeout", "malformed", "json", "deadline"].includes(scenario)) {
    await mount(scenario === "deadline" ? "hold" : scenario);
    if (scenario === "deadline") { await wait(() => release, "held request"); check(document.querySelector('[data-smart-edit-board-loading]') && factoryCards() === 5, "loading never hides available Factory data"); await step(15000); }
    await wait(() => document.querySelector('[data-smart-edit-board-error]'), "read failure shown"); check(factoryCards() === 5, "failed read preserves available Factory data");
    await choose(2); expectCounts([0, 0, 0]); check(document.querySelector('[data-smart-edit-board-error]'), "failure/retry visible inside edit filter");
    const before = reads(); await step(300000); check(reads() === before, "failed reads stop automatic polling");
    if (release) { release(); await wait(() => returned, "late deadline response"); check(!edits(), "late timed-out response not applied"); }
    mode = "ok"; document.querySelector<HTMLButtonElement>('[data-smart-edit-board-error] button')!.click(); await readyEdits();
    check(reads() === before + 1 && factoryCards() === 0, "only explicit GET retry, retained edit selection"); expectCounts([0, 2, 2]);
  } else if (scenario === "poll-error") {
    await readyEdits(); mode = "503"; await step(4000); await wait(() => document.querySelector('[data-smart-edit-board-error]'), "active poll fails visibly");
    const before = reads(); await step(300000); check(reads() === before && factoryCards() === 5, "poll error stops without hiding creator data");
  } else if (scenario === "late-profile" || scenario === "late-owner") {
    await mount("hold"); await wait(() => release, "held old owner read"); const resolve = release!; mode = "ok";
    if (scenario === "late-profile") setProfileScope("owner", "other", "default"); else { owner = "foreign"; setProfileScope(owner, "default", "default"); }
    const expected = scenario === "late-profile" ? "other-profile" : "foreign";
    await wait(() => edits() === expected, "new scoped response"); resolve(); await wait(() => returned, "old owner response released"); check(edits() === expected, "late old owner result discarded");
  } else if (scenario === "unmount") {
    await mount("hold"); await wait(() => release, "held unmount request"); const resolve = release!; visible = false; render(); await frame();
    const before = reads(); resolve(); await wait(() => returned, "unmounted reply returns"); await step(300000); check(!edits() && reads() === before, "unmount cancels reads/timers and discards late data");
    await mount(); await readyEdits(); const stale = document.querySelector<HTMLButtonElement>('[data-smart-edit-card="done"] button')!; visible = false; render(); await frame(); stale.click(); check(useAppStore.getState().page === "inspiration", "unmounted card cannot navigate");
  }
  invariant(); return { scenario, counts: counts(), requests, saves, prompts, notices: creatorNotices("owner").length };
}
function geometry(index: number) {
  const node = filters()[index]; check(node, "filter exists"); node.scrollIntoView({ block: "center" });
  const r = node.getBoundingClientRect(), target = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  const bounds = [...document.querySelectorAll<HTMLElement>("[data-topic-card],[data-smart-edit-card]")].map(n => { const b = n.getBoundingClientRect(); return { x: b.x, right: b.right, overflow: n.scrollWidth > n.clientWidth }; });
  return { target, label: node.textContent, rect: r.toJSON(), hit: document.elementFromPoint(target.x, target.y) === node, bounds, width: document.documentElement.scrollWidth, selected: filters().findIndex(n => n.getAttribute("aria-checked") === "true"), counts: counts(), factory: factoryCards(), edits: edits() };
}
Object.assign(window, { factoryFilterProbe: probe, factoryFilterGeometry: geometry,
  async factoryFilterVisual(language: string) { await i18n.changeLanguage(language); await mount(); await readyEdits(); await frame(); },
  async factoryFilterCutTarget() {
    const node = document.querySelector<HTMLButtonElement>('[data-smart-edit-card="done"] button')!;
    check(node, "existing cut target"); node.scrollIntoView({ block: "center" }); await frame();
    const r = node.getBoundingClientRect(), target = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    check(r.left >= 0 && r.right <= innerWidth && r.top >= 46 && r.bottom <= innerHeight && r.height >= 44 && node.contains(document.elementFromPoint(target.x, target.y)), "cut bounds, clipping and hit area");
    return target;
  },
  async factoryFilterCutOpened() {
    await wait(() => useAppStore.getState().page === "edit" && requests.some(r => r.path === "/api/jobs/done") && document.querySelector("h1")?.textContent?.startsWith("Existing cut done"), "coordinate cut opens exact existing detail"); invariant();
  },
  async factoryFilterAfter(index: number) { await frame(); check(filters()[index].getAttribute("aria-checked") === "true", "coordinate or keyboard selects filter"); const expected = index === 0 ? [4, 2, 3] : index === 1 ? [4, 0, 1] : [0, 2, 2]; expectCounts(expected); invariant(); },
});
