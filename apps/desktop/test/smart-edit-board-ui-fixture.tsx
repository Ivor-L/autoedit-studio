import React from "react";
import { createRoot } from "react-dom/client";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { IPC } from "@pi-desktop/shared";
import { SmartEditBoard, SmartEditBoardError, useSmartEditBoardJobs } from "../src/features/content-factory/SmartEditBoard";
import { buildSmartEditBoard } from "../src/features/content-factory/smartEditBoard.ts";
import { useProfileScope } from "../src/features/content-factory/profileStore";
import "../src/features/content-factory/iteration.css";
import { EditPage } from "../src/features/autoedit/AutoeditPages";
import { api } from "../src/lib/api";
import { useAppStore } from "../src/stores/app-store";
import { currentFactory, ensureFactoryLoaded, resetFactoryForTests } from "../src/features/content-factory/store";
import { setProfileScope } from "../src/features/content-factory/profileScope";
import { creatorNotices } from "../src/features/creator/jobNotices";
import { clearCreatorRoute } from "../src/features/creator/jobRoutes";
import "../src/styles/tokens.css";
import "../src/styles/base.css";
import "../src/styles/ui-kit.css";

const check: (value: unknown, message: string) => asserts value = (value, message) => { if (!value) throw new Error(message); };
const i18n = createInstance();
await i18n.init({ lng: "en", resources: { en: { translation: {} }, "zh-CN": { translation: {} } } });
const root = createRoot(document.getElementById("root")!);
let mount = 0, failure = false, hold = false, release: (() => void) | undefined;
const calls: Array<{ path: string; method: string }> = [], ipc: string[] = [];
const summary = (id: string, status: string, extra = {}) => ({ id, accountId: "owner", title: `Existing ${id} cut`, status, style: "default", updatedAt: 1, progress: 0, stage: "", sceneCount: 0, duration: null, thumb: null, video: null, drafts: [], ...extra });
const jobs = [summary("queued", "queued"), summary("failed", "failed"), summary("done", "done"), summary("linked", "done"), summary("foreign", "done", { accountId: "foreign" }), summary("unknown", "done", { accountId: undefined }), summary("profile", "done", { profileId: "other" })];
const wire = (body: unknown, status = 200) => ({ status, body: JSON.stringify(body), contentType: "application/json" });
window.piDesktop = { platform: "darwin", engineBridge: true, on: () => () => {}, invoke: async (channel: string, ...args: unknown[]) => {
  ipc.push(channel);
  if (channel === IPC.invoke.nexcutEngineCancel) return { ok: true, data: undefined };
  if (channel === IPC.invoke.nexcutEngineStatus) return { ok: true, data: { state: "ready", source: "external" } };
  check(channel === IPC.invoke.nexcutEngineRequest, "Unexpected IPC " + channel);
  const request = args[0] as { path: string; method: string };
  calls.push(request); check(request.method === "GET", "No mutation/paid calls: " + request.path);
  const path = new URL(request.path, "http://fixture.invalid").pathname;
  if (path === "/api/jobs") {
    if (hold) { hold = false; await new Promise<void>(resolve => { release = resolve; }); }
    return { ok: true, data: failure ? wire({ error: "unavailable" }, 503) : wire(jobs) };
  }
  if (path.startsWith("/api/jobs/")) {
    const id = path.split("/").at(-1)!;
    return { ok: true, data: wire({ ...summary(id, "done"), scenes: [], storyboard: [], review: "", log: "" }) };
  }
  if (path === "/api/presets") return { ok: true, data: wire([]) };
  if (path.endsWith("/calendar")) {
    const url = new URL(request.path, "http://fixture.invalid");
    const from = Date.parse(url.searchParams.get("from") ?? ""), to = Date.parse(url.searchParams.get("to") ?? "");
    check(Number.isFinite(from) && Number.isFinite(to) && to >= from && (to - from) / 86400000 <= 93, "Board calendar range must fit the real 93-day server contract");
    return { ok: true, data: wire({ ok: true, data: { items: [] } }) };
  }
  if (path.endsWith("/topics/library")) return { ok: true, data: wire({ ok: true, data: { items: [] } }) };
  throw new Error("Unexpected endpoint " + path);
} } as unknown as typeof window.piDesktop;
Object.assign(api, {
  loadNexcutFactory: async () => null, saveNexcutFactory: async () => {},
  nexcutAccountStatus: async () => ({ loggedIn: true, billing: false, user: { id: "owner" } }),
  listNexcutStyles: async () => [],
});
window.fetch = async () => { throw new Error("Fetch bypassed engine bridge"); };
await ensureFactoryLoaded();
resetFactoryForTests({ version: 1, projects: [{ id: "work", title: "Linked work", scriptId: "script", editJobId: "linked", editStatus: "done", createdAt: "2026-12-01" }], scripts: [{ id: "script", title: "Actual", body: "Actual script is unchanged", updatedAt: "2026-12-01" }] });
const original = JSON.stringify({ projects: currentFactory().projects, scripts: currentFactory().scripts });
const scoped = (account = "owner", profile = "default") => setProfileScope(account, profile, "default");
scoped();
useAppStore.setState({ page: "inspiration" });
// Projection safety remains tested independently; Factory never mounts these components.
function ProjectionHarness() {
  const scope = useProfileScope(), observed = useSmartEditBoardJobs(scope);
  const cards = buildSmartEditBoard(observed.jobs, currentFactory().projects, scope, { filter: "all", search: "", archived: false });
  return <section data-topic-board>{observed.error && <SmartEditBoardError reload={observed.reload} />}<div className="iteration-board">{(["todo", "doing", "done"] as const).map(column => <section key={column} data-board-column={column} className="iteration-column">{cards.filter(card => card.column === column).map(card => <SmartEditBoard key={card.key} card={card} />)}</section>)}</div></section>;
}
function App() {
  const page = useAppStore(state => state.page);
  return <I18nextProvider i18n={i18n}>{page === "edit" ? <EditPage /> : <ProjectionHarness key={mount} />}</I18nextProvider>;
}
const render = () => root.render(<App />);
render();
const wait = async (fn: () => unknown, name: string) => {
  const end = performance.now() + 7000;
  while (!fn()) { if (performance.now() > end) throw new Error("Timeout: " + name); await new Promise(resolve => setTimeout(resolve, 10)); }
};
const settle = () => new Promise(resolve => setTimeout(resolve, 80));
const cards = () => [...document.querySelectorAll("[data-smart-edit-card]")].map(node => node.getAttribute("data-smart-edit-card"));
const remount = async () => { mount++; clearCreatorRoute(); scoped(); useAppStore.setState({ page: "inspiration" }); render(); await settle(); };
(window as unknown as { smartEditProbe: unknown }).smartEditProbe = {
  async scenario() {
    await wait(() => cards().length === 3, "owned cards");
    check(cards().join() === "queued,failed,done", "Unknown/foreign/linked jobs excluded");
    check(document.querySelector('[data-board-column="doing"] [data-smart-edit-card="queued"]'), "Queued is Doing");
    check(document.querySelector('[data-board-column="doing"] [data-smart-edit-card="failed"]')?.textContent?.includes("Failed"), "Failed visible, not retried or marked done");
    check(document.querySelector('[data-board-column="done"] [data-smart-edit-card="done"]'), "Done in existing Done column");
    check(document.querySelectorAll(".iteration-board").length === 1, "Single controlled board");
    check(!document.querySelector('.iteration-board-controls, [data-topic-board] input, [data-topic-board] [role="group"]'), "Works search, type filters and Archived toggle removed");
    const staleButton = document.querySelector<HTMLButtonElement>('[data-smart-edit-card="done"] button')!;
    scoped("owner", "other"); staleButton.click();
    check(useAppStore.getState().page === "inspiration", "Stale card cannot navigate after scope switch");
    await wait(() => cards().join() === "profile", "profile isolation");
    scoped("foreign"); await wait(() => cards().join() === "foreign", "account isolation");
    scoped(); await wait(() => cards().length === 3, "default restored");
    check(JSON.stringify({ projects: currentFactory().projects, scripts: currentFactory().scripts }) === original, "Mount never create projects/scripts");
    check(creatorNotices("owner").length === 0, "No synthesized notices");
    document.querySelector<HTMLButtonElement>('[data-smart-edit-card="done"] button')!.click();
    await wait(() => calls.some(call => call.path === "/api/jobs/done"), "exact existing detail read");
    await wait(() => document.querySelector("h1")?.textContent === "Existing done cut", "real Smart edit detail mounted");
    check(useAppStore.getState().page === "edit", "Uses existing edit route");
    check(creatorNotices("owner").length === 0, "Detail does not require stored notice");
    check(calls.every(call => call.method === "GET"), "No paid mutation on mount or click");
    check(JSON.stringify({ projects: currentFactory().projects, scripts: currentFactory().scripts }) === original, "Detail preserves source content");
    await remount(); await wait(() => cards().length === 3, "board returned");
    hold = true; await remount(); await wait(() => release, "held old read");
    scoped("owner", "other"); await wait(() => cards().join() === "profile", "new profile response");
    release!(); release = undefined; await settle(); check(cards().join() === "profile", "Late old-profile response discarded");
    await remount(); await wait(() => cards().length === 3, "default restored again");
    jobs.find(job => job.id === "queued")!.status = "done";
    await wait(() => document.querySelector('[data-board-column="done"] [data-smart-edit-card="queued"]'), "GET observation moves terminal job to Done");
    jobs.find(job => job.id === "queued")!.status = "queued";
    await remount(); await wait(() => document.querySelector('[data-board-column="doing"] [data-smart-edit-card="queued"]'), "responsive fixture restored");
    return { ownerIsolation: true, profileIsolation: true, linkedDedupe: true, oneBoard: true, removedControls: true, exactExistingDetail: true, noPaidCalls: true, noNoticeCreation: true, staleReadDiscarded: true, staleClickBlocked: true, liveTerminalTransition: true };
  },
  async screenshot(language: string, theme: string) { document.documentElement.dataset.theme = theme; await i18n.changeLanguage(language); await settle(); },
  async error() { failure = true; await remount(); await wait(() => document.querySelector("[data-smart-edit-board-error]"), "read error"); return calls.filter(call => call.path === "/api/jobs").length; },
  errorCount() { return calls.filter(call => call.path === "/api/jobs").length; },
  result() { return { calls: calls.length, mutations: calls.filter(call => call.method !== "GET").length, notices: creatorNotices("owner").length, unexpectedNative: ipc.filter(channel => channel !== IPC.invoke.nexcutEngineRequest && channel !== IPC.invoke.nexcutEngineCancel && channel !== IPC.invoke.nexcutEngineStatus) }; },
};
