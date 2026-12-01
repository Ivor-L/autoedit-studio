import React from "react";
import { createRoot } from "react-dom/client";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { catalogs } from "@pi-desktop/i18n";
import { api } from "../src/lib/api";
import { InspirationPage } from "../src/features/content-factory/InspirationPage";
import { baselineProfile } from "../src/features/content-factory/profiles";
import { loadProfiles } from "../src/features/content-factory/profileStore";
import { setProfileScope } from "../src/features/content-factory/profileScope";
import { clearPolledCache } from "../src/features/content-factory/shared";
import { ensureFactoryLoaded } from "../src/features/content-factory/store";
import type { Inspiration } from "../src/features/content-factory/cloud";
import "../src/features/content-factory/content-factory.css";
import "../src/features/content-factory/iteration.css";
import "../src/features/autoedit/autoedit.css";

const check = (value: unknown, message: string) => { if (!value) throw Error("P2.7: " + message); };
const nativeTimeout = window.setTimeout.bind(window), nativeClear = window.clearTimeout.bind(window);
const scheduled = new Map<number, { fn: () => void; due: number; interval: number }>();
let now = 0, timerId = 100000, offset = 0;
const originalNow = Date.now; Date.now = () => originalNow() + offset;
window.setTimeout = ((handler: TimerHandler, delay = 0, ...args: unknown[]) => {
  if (typeof handler === "function" && delay >= 2000 && delay <= 300000) { const id = ++timerId; scheduled.set(id, { fn: () => handler(...args), due: now + delay, interval: 0 }); return id; }
  return nativeTimeout(handler, delay, ...args);
}) as typeof window.setTimeout;
window.clearTimeout = id => { scheduled.delete(Number(id)); nativeClear(id); };
window.setInterval = ((handler: TimerHandler, delay = 0) => { const id = ++timerId; scheduled.set(id, { fn: () => { if (typeof handler === "function") handler(); }, due: now + delay, interval: delay }); return id; }) as typeof window.setInterval;
window.clearInterval = id => { scheduled.delete(Number(id)); };
const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
const wait = async (fn: () => unknown, message: string) => { const end = performance.now() + 5000; while (!fn()) { if (performance.now() > end) throw Error("P2.7: timeout " + message); await new Promise(resolve => nativeTimeout(resolve, 10)); } await frame(); };
const step = async (ms: number) => { now += ms; offset += ms; for (const [id, entry] of [...scheduled]) if (entry.due <= now) { if (entry.interval) entry.due = now + entry.interval; else scheduled.delete(id); entry.fn(); } await new Promise(resolve => nativeTimeout(resolve, 30)); await frame(); };
const requests: Array<{ path: string; method: string; body: unknown }> = [], unexpected: string[] = [], opened: string[] = [];
let sources: Inspiration[] = [], mode = "ok", held: (() => void) | undefined, owner = "owner", listFails = false;
const source = (id: string, status: NonNullable<Inspiration["breakdownStatus"]>): Inspiration => ({ id, title: "Source " + id, body: "Real source evidence", sourceUrl: "https://www.douyin.com/video/" + id, sourceType: "link", profileId: "default", breakdownStatus: status, ...(status === "failed" ? { breakdownError: "视频太长，请补充较短内容" } : {}) });
const response = (data: unknown) => new Response(JSON.stringify({ ok: true, data }), { headers: { "content-type": "application/json" } });
Object.assign(api, { nexcutAccountStatus: async () => ({ loggedIn: true, user: { id: owner }, rechargeUrl: "https://billing.invalid/topup" }), loadNexcutFactory: async () => null, saveNexcutFactory: async () => {}, saveNexcutIdeaMedia: async () => ({}), listNexcutStyles: async () => [], prompt: async () => { throw Error("Paid/model dispatch forbidden"); } });
window.open = ((url: string | URL | undefined) => { opened.push(String(url)); return null; }) as typeof window.open;
window.fetch = (async (input, init = {}) => {
  const url = new URL(String(input)), path = url.pathname.replace("/api/cloud/content", ""), method = init.method || "GET", body = typeof init.body === "string" ? JSON.parse(init.body) : null;
  requests.push({ path, method, body });
  if (path === "/profiles") return response({ profiles: [{ ...baselineProfile("Offline", "Evidence"), id: "default", revision: 1, createdAt: "2026-12-01", updatedAt: "2026-12-01" }], defaultProfileId: "default", activeProfileId: "default", maxProfiles: 5 });
  if (path === "/inspirations" && method === "GET") { if (listFails) throw Error("Offline read"); return response({ items: sources, nextCursor: null }); }
  if (path === "/api/jobs" && method === "GET") return new Response("[]");
  if (path === "/topics/library") return response({ items: [], nextCursor: null });
  if (path === "/calendar") return response({ items: [], workerAvailable: false });
  const id = path.split("/")[2];
  if (path === "/inspirations/link" || path.endsWith("/breakdown") || path.endsWith("/content")) {
    if (mode === "hold") await new Promise<void>(resolve => { held = resolve; });
    if (mode === "402") return new Response(JSON.stringify({ ok: false, error: { code: "INSUFFICIENT_CREDITS", message: "Insufficient credits" } }), { status: 402 });
    if (mode === "timeout") throw new DOMException("Offline timeout", "TimeoutError");
    if (mode === "malformed") return response({ status: "queued" });
    if (mode === "uncertain") return response({ jobId: "retained-topic-receipt", status: "uncertain", credits: 7, result: {}, inspirationIds: [id], inspiration: sources.find(s => s.id === id) });
    if (path === "/inspirations/link") {
      const item = { ...source("new", "fetching"), sourceUrl: body.url };
      sources = [item, ...sources.filter(s => s.id !== item.id)];
      return response({ jobId: "job", status: "queued", inspirationIds: [item.id], inspiration: { ...item, body: null } });
    }
    check(sources.some(s => s.id === id), "unknown source mutation");
    const item = { ...sources.find(s => s.id === id)!, breakdownStatus: method === "DELETE" ? "failed" as const : "analyzing" as const };
    if (path.endsWith("/content")) { check(body.text === "Supplemented real evidence", "supplement wire input"); item.body = body.text; }
    else check(body === null, "admission/cancel sends no invented JSON");
    sources = sources.map(s => s.id === id ? item : s);
    return response(method === "DELETE" ? { inspiration: item } : { jobId: "job-" + id, status: "queued", inspirationIds: [id], inspiration: item });
  }
  if (path.startsWith("/inspirations/") && method === "GET") return response({ inspiration: sources.find(s => s.id === id) ?? null });
  unexpected.push(method + " " + path); throw Error("Unexpected HTTP " + path);
}) as typeof fetch;
window.piDesktop = { platform: "darwin", on: () => () => {}, invoke: async (channel: string) => { unexpected.push(channel); throw Error("Unexpected IPC " + channel); } } as unknown as typeof window.piDesktop;
const i18n = createInstance(); await i18n.init({ lng: "en", resources: { en: { translation: catalogs.en }, "zh-CN": { translation: catalogs["zh-CN"] } } });
await ensureFactoryLoaded(); await loadProfiles(true);
const root = createRoot(document.getElementById("root")!);
const cards = () => document.querySelectorAll("[data-topic-card]");
const card = (id: string) => document.querySelector<HTMLElement>('[data-topic-card="inspiration:' + id + '"]');
const button = (id: string, action: string) => card(id)?.querySelector<HTMLButtonElement>('[data-action="' + action + '"]');
const setInput = async (node: HTMLTextAreaElement, value: string) => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(node, value); node.dispatchEvent(new Event("input", { bubbles: true })); await frame(); };
const click = async (node: HTMLButtonElement | null | undefined) => { check(node && !node.disabled, "enabled public action"); node!.click(); await frame(); };
const render = async (items: Inspiration[]) => {
  root.render(null); await frame(); scheduled.clear(); sources = items; mode = "ok"; held = undefined; listFails = false; clearPolledCache();
  root.render(<I18nextProvider i18n={i18n}><main className="main-pane" style={{ "--ds-main-pane-min-width": "0px" } as React.CSSProperties}><div className="main-titlebar">NexCut · Offline source verification</div><div className="route-surface route-page"><InspirationPage /></div></main></I18nextProvider>);
  await wait(() => document.querySelector(".cf-composer-input") && cards().length === items.length, "authoritative board mount");
};
const add = async (url = "https://www.douyin.com/video/new") => { await setInput(document.querySelector<HTMLTextAreaElement>(".cf-composer-input")!, url); await click(document.querySelector('[data-action="add-idea"]')); };
const mutations = () => requests.filter(r => r.method !== "GET");
async function probe(scenario: string) {
  if (scenario === "labels") {
    await i18n.changeLanguage("zh-CN"); await render(["fetching", "transcribing", "analyzing", "credits", "no_content", "failed", "ready"].map(s => source(s, s as NonNullable<Inspiration["breakdownStatus"]>)));
    for (const [id, label] of Object.entries({ fetching: "解析中", transcribing: "转写中", analyzing: "拆解中", credits: "积分不足", no_content: "没取到内容", failed: "拆解失败", ready: "拆好" })) check(card(id)?.innerText.includes(label), "distinct authoritative stage " + label);
    check(document.querySelectorAll('[data-action="cancel-source"]').length === 3, "active cards expose cancel");
    check(button("failed", "retry-source") && button("no_content", "supplement-source"), "explicit retry/supplement");
  } else if (scenario === "capture-filter" || scenario === "new-filter") {
    await render(scenario === "capture-filter" ? [source("new", "fetching")] : []);
    await click(document.querySelectorAll<HTMLButtonElement>('[data-topic-board] [role="radio"]')[2]);
    check(cards().length === 0, "Smart edit hides creator sources");
    const before = mutations().length; await add();
    await wait(() => !!card("new"), "explicit link capture reveals source through type filter");
    check(document.querySelectorAll('[data-topic-board] [role="radio"]')[0]?.getAttribute("aria-checked") === "true", "capture resets type to All");
    check(mutations().length === before + (scenario === "capture-filter" ? 0 : 1), "capture retains authoritative admission count");
    check(document.activeElement?.closest("[data-topic-card]") === card("new"), "captured source focused after filter reset");
    await click(document.querySelectorAll<HTMLButtonElement>('[data-topic-board] [role="radio"]')[2]);
    check(!card("new") && document.querySelectorAll('[data-topic-board] [role="radio"]')[2]?.getAttribute("aria-checked") === "true", "handled capture cannot override later manual filter");
  } else if (scenario === "capture") {
    await render([]); await add(); await wait(() => !!card("new"), "link immediately inserts authoritative source");
    check(!document.querySelector("[data-link-job]"), "no duplicate pending job card");
    await step(4000); check(cards().length === 1, "list plus submit is one card");
    const before = mutations().length; await add(); await frame();
    check(mutations().length === before && cards().length === 1, "repost focuses existing without new admission");
    check(document.activeElement?.closest("[data-topic-card]") === card("new"), "repost focus target");
  } else if (scenario.startsWith("capture-")) {
    await render([]); mode = scenario.slice(8); await add();
    await wait(() => document.querySelector('[role="alert"]'), "capture failure visible");
    check(cards().length === 0 && document.querySelector<HTMLTextAreaElement>(".cf-composer-input")!.value.includes("/video/new"), "capture failure retains entered link without fake card");
    const before = mutations().length; await step(300001); check(mutations().length === before, "unknown capture never auto-replays");
    mode = "ok"; await click(document.querySelector('[data-action="add-idea"]')); await wait(() => !!card("new"), "explicit capture retry");
    check(cards().length === 1 && !document.querySelector("[data-link-job]"), "retry retains only authoritative source");
  } else if (scenario === "detail-poll") {
    await render([source("active", "fetching")]);
    await click(card("active")?.querySelector('[data-action="open-topic-card"]')); await wait(() => document.querySelector('[data-breakdown="active"]'), "public detail opened");
    await step(300001); const before = requests.filter(r => r.path === "/inspirations/active" && r.method === "GET").length;
    await step(2000); check(requests.filter(r => r.path === "/inspirations/active" && r.method === "GET").length > before, "detail keeps observing beyond five minutes");
    check(mutations().length === 0, "detail mount/observation never admits work");
  } else if (scenario === "poll") {
    await render([source("active", "fetching")]); await step(300001);
    let before = requests.filter(r => r.path === "/inspirations").length; await step(4000);
    check(requests.filter(r => r.path === "/inspirations").length > before, "active list keeps polling beyond five minutes");
    check(!document.body.innerText.includes("link failed"), "elapsed time never fails link");
    listFails = true; await step(4000); listFails = false; sources = [source("active", "transcribing")]; await step(4000);
    await wait(() => card("active")?.dataset.sourceStatus === "transcribing", "read failure recovers actual stage");
    sources = [source("active", "ready")]; await step(4000); await wait(() => card("active")?.dataset.sourceStatus === "ready", "terminal read");
    before = requests.filter(r => r.path === "/inspirations").length; await step(8000); check(requests.filter(r => r.path === "/inspirations").length === before, "terminal stops timer");
  } else if (scenario === "actions") {
    await render([source("active", "fetching"), source("failed", "failed"), source("empty", "no_content"), source("credits", "credits")]);
    const before = mutations().length; await click(button("active", "cancel-source")); await wait(() => mutations().length === before + 1, "one cancel");
    await wait(() => card("active")?.dataset.sourceStatus === "failed", "cancel reload");
    await click(button("empty", "supplement-source")); await wait(() => document.querySelector("[role=dialog] textarea"), "supplement modal");
    await setInput(document.querySelector<HTMLTextAreaElement>("[role=dialog] textarea")!, "Supplemented real evidence"); await click(document.querySelector('[data-action="submit-source-supplement"]'));
    await wait(() => card("empty")?.dataset.sourceStatus === "analyzing", "supplement reload");
    const creditsBefore = mutations().length; await click(button("credits", "recharge-link")); check(opened[0] === "https://billing.invalid/topup" && mutations().length === creditsBefore, "topup never admits");
    await click(button("failed", "retry-source")); await wait(() => card("failed")?.dataset.sourceStatus === "analyzing", "explicit retry reload");
  } else if (scenario === "uncertain") {
    await render([source("failed", "failed")]); mode = "uncertain";
    const reads = requests.filter(r => r.path === "/inspirations" && r.method === "GET").length;
    await click(button("failed", "retry-source"));
    await wait(() => requests.filter(r => r.path === "/inspirations" && r.method === "GET").length > reads, "uncertain receipt refreshes observation");
    check(!document.querySelector('[role="alert"]') && card("failed")?.dataset.sourceStatus === "failed", "uncertain is valid observation, not fake running or malformed");
    const before = mutations().length; await step(300001);
    check(mutations().length === before, "uncertain observation never auto-retries");
  } else if (["402", "timeout", "malformed"].includes(scenario)) {
    await render([source("failed", "failed")]); mode = scenario; await click(button("failed", "retry-source"));
    await wait(() => document.querySelector('[role="alert"]'), "visible rejected receipt"); check(card("failed")?.dataset.sourceStatus === "failed", "error retains source state");
    const before = mutations().length; await step(300001); check(mutations().length === before, "failure never auto-retries");
    mode = "ok"; await click(button("failed", "retry-source")); await wait(() => card("failed")?.dataset.sourceStatus === "analyzing", "explicit retry succeeds");
  } else if (["late-owner", "unmount", "duplicate"].includes(scenario)) {
    await render([source("failed", "failed")]); mode = "hold"; const before = mutations().length;
    await click(button("failed", "retry-source")); await wait(() => held, "pending external edge");
    if (scenario === "duplicate") { button("failed", "retry-source")!.click(); check(mutations().length === before + 1, "double click is one admission"); }
    if (scenario === "late-owner") { owner = "other"; setProfileScope("other", "other", "default"); }
    if (scenario === "unmount") { root.render(null); await frame(); }
    mode = "ok"; held!(); await frame();
    if (scenario === "late-owner") check(!card("failed"), "late response cannot cross owner");
    if (scenario === "unmount") check(cards().length === 0, "late unmount response stays detached");
    if (scenario === "duplicate") await wait(() => card("failed")?.dataset.sourceStatus === "analyzing", "one ack reload");
  } else throw Error("Unknown scenario");
  check(unexpected.length === 0, "unexpected external edges " + unexpected.join(","));
  return { scenario, realActions: true, mutations: mutations().length };
}
const visual = async (language: string) => { await i18n.changeLanguage(language); await render([source("fetching", "fetching"), source("transcribing", "transcribing"), source("analyzing", "analyzing"), source("credits", "credits"), source("empty", "no_content"), source("failed", "failed")]); };
const layout = () => { const n = button("fetching", "cancel-source")!, r = n.getBoundingClientRect(); const overflow = [...document.querySelectorAll<HTMLElement>("[data-topic-card]")].filter(n => n.scrollWidth > n.clientWidth + 1 || n.getBoundingClientRect().left < -1 || n.getBoundingClientRect().right > innerWidth + 1).length; return { width: document.documentElement.scrollWidth, overflow, target: { x: r.x + r.width/2, y: r.y+r.height/2 }, visible: getComputedStyle(n.parentElement!).pointerEvents !== "none", failed: card("failed")?.innerText.includes("视频太长") }; };
Object.assign(window, { sourceBoardProbe: probe, sourceBoardVisual: visual, sourceBoardLayout: layout });
