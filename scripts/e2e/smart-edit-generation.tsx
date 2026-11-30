import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { EditPage } from "../../apps/desktop/src/features/autoedit/AutoeditPages";
import type { JobDetail, JobSummary } from "../../apps/desktop/src/features/autoedit/engine";
import { useAutoeditText } from "../../apps/desktop/src/features/autoedit/text";

declare const __VIDEO_BASE64__: string;
const bytes = Uint8Array.from(atob(__VIDEO_BASE64__), value => value.charCodeAt(0));
const video = URL.createObjectURL(new Blob([bytes], { type: "video/webm" }));
const intervals = new Map<number, { fn: () => void; ms: number }>();
let timerId = 0;
window.setInterval = ((fn: () => void, ms: number) => { const id = ++timerId; intervals.set(id, { fn, ms }); return id; }) as typeof window.setInterval;
window.clearInterval = id => { intervals.delete(id); };
const requests: { path: string; method: string }[] = [];
const thumbnail = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="240"><rect width="160" height="240" fill="#e94720"/></svg>');
const base: JobSummary = { id: "render", title: "Smart edit task", style: "fixture", status: "running", progress: 0.37, stage: "Render scenes", updatedAt: 1, sceneCount: 1, duration: 20, thumb: thumbnail, video: null, drafts: [] };
const initialJobs = (): JobSummary[] => [{ ...base, id: "queued", title: "Queued", status: "queued", progress: 0 }, base, { ...base, id: "unknown", title: "Unknown", progress: NaN }, { ...base, id: "planned", title: "Planned", status: "planned" }, { ...base, id: "draft", title: "Draft", status: "draft" }, { ...base, id: "review", title: "Review", status: "review" }, { ...base, id: "failed", title: "Failed", status: "failed", error: "Controlled failure" }, { ...base, id: "done", title: "Done", status: "done", progress: 1, video }];
let jobs = initialJobs();
const hookModes = ["frame", "circle", "blur", "tear", "spot"];
let missingPreviews = false;
let releaseEffects: (() => void) | null = null, holdEffects = true;
let detail: JobDetail = { ...base, scenes: [], review: "", log: "", storyboard: [] };
const scene = { id: "scene-1", component: "caption", name: "Existing scene", start: 0, end: 2, said: "Saved spoken words", shown: ["Existing visual"], note: "", variant: { key: "look", value: "one", options: ["one", "two"] }, thumbs: [] };
let failDelete = false, holdDelete = false;
let releaseDelete: (() => void) | null = null;
window.piDesktop = { platform: "darwin", on() { return () => {}; }, async invoke(channel: string) {
  if (channel === "pi-desktop/nexcut/account/status") return { ok: true, data: { loggedIn: true, billing: true, balance: 100 } };
  throw new Error(`Unexpected IPC ${channel}`);
} } as unknown as typeof window.piDesktop;
window.fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
  const path = String(input).replace("http://127.0.0.1:47321", ""); requests.push({ path, method: init.method ?? "GET" });
  if (init.method === "DELETE" && /^\/api\/jobs\/[a-z-]+$/.test(path)) {
    const id = path.split("/").at(-1)!;
    if (holdDelete) await new Promise<void>(resolve => { releaseDelete = resolve; });
    if (failDelete) return new Response(JSON.stringify({ error: "Controlled delete conflict" }), { status: 409 });
    jobs = jobs.filter(item => item.id !== id);
    return new Response(JSON.stringify({ deleted: id, removed: [`productions/${id}`] }));
  }
  if (init.method === "POST" && path === "/api/jobs/review/render") {
    jobs = jobs.map(item => item.id === "review" ? { ...item, status: "queued" } : item);
    return new Response(JSON.stringify({ id: "review", status: "queued" }));
  }
  if (init.method && init.method !== "GET") throw new Error("Unexpected mutation/model work forbidden");
  if (path === "/api/jobs") return new Response(JSON.stringify(jobs));
  if (path.startsWith("/api/jobs/")) return new Response(JSON.stringify(detail));
  if (path === "/api/effects") {
    if (holdEffects) await new Promise<void>(resolve => { releaseEffects = resolve; });
    return Response.json(missingPreviews ? [] : hookModes.map(mode => ({ id: `hook-${mode}`, image: thumbnail, video })));
  }
  if (path === "/api/presets") return new Response(JSON.stringify([{ id: "fixture", title: "Fixture preset", cover: null, hooks: hookModes, tags: [] }]));
  throw new Error(`Unexpected read ${path}`);
}) as typeof fetch;
await i18n.use(initReactI18next).init({ lng: "zh-CN", fallbackLng: "en", resources: { "zh-CN": { translation: {} }, en: { translation: {} } } });
const root = createRoot(document.getElementById("root")!);
let version = 0, tx: ReturnType<typeof useAutoeditText>;
function Fixture() { tx = useAutoeditText(); return <main style={{ display: "flex", minWidth: 0, width: "100%", height: "100vh" }}><EditPage key={version} /></main>; }
const render = () => { version++; flushSync(() => root.render(<Fixture />)); };
render();
const check = (value: unknown, message: string) => { if (!value) throw new Error(message); };
async function until(predicate: () => unknown, message: string) { const end = Date.now() + 5000; while (!predicate()) { if (Date.now() > end) throw new Error(`Timeout ${message}`); await new Promise(resolve => requestAnimationFrame(resolve)); } }
const cards = () => [...document.querySelectorAll<HTMLElement>(".autoedit-job")];
const card = (title: string) => cards().find(node => node.querySelector(".autoedit-job-title")?.textContent === title)!;
const button = (scope: ParentNode, label: string) => [...scope.querySelectorAll<HTMLButtonElement>("button")].find(node => node.textContent?.trim() === label)!;
const refresh = async () => { [...intervals.values()].filter(timer => timer.ms === 4000).forEach(timer => timer.fn()); await new Promise(resolve => requestAnimationFrame(resolve)); };
Object.assign(window, {
  async hookPreviewProbe() {
    await until(() => releaseEffects && document.querySelector('[data-hook="tear"]'), "effect catalog requested by shared options");
    const tear = document.querySelector<HTMLButtonElement>('[data-hook="tear"]')!;
    flushSync(() => tear.click());
    check(tear.getAttribute("aria-checked") === "true", "opening selectable before preview response");
    holdEffects = false; releaseEffects!(); releaseEffects = null;
    await until(() => document.querySelectorAll(".autoedit-hook-thumb video").length === 5, "all five authoritative previews loaded");
    const tearSelected = () => document.querySelector('[data-hook="tear"]')?.getAttribute("aria-checked") === "true";
    check(tearSelected(), "late catalog never changes user opening");
    check(!document.querySelector('[data-hook="none"] video,[data-hook="none"] img,[data-hook="auto"] video,[data-hook="auto"] img'), "none and auto always show glyphs");
    check(requests.filter(r => r.path === "/api/effects").length === 1, "shared options read the catalog once, not per tile");
    for (const mode of hookModes) {
      const tile = document.querySelector<HTMLButtonElement>(`[data-hook="${mode}"]`)!;
      const clip = tile.querySelector<HTMLVideoElement>("video")!;
      check(clip.getAttribute("src") === video && clip.getAttribute("poster") === thumbnail, "catalog media used, no synthesized filenames");
      tile.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
      await until(() => clip.videoWidth === 160 && !clip.paused, "actual hover video decoded and playing");
      tile.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: document.body }));
      check(clip.paused && clip.currentTime === 0, "leave pauses and resets clip");
      check(tearSelected(), "hover never changes selection");
    }
    const lateTile = document.querySelector('[data-hook="frame"]')!;
    const lateClip = lateTile.querySelector<HTMLVideoElement>("video")!;
    const nativePlay = lateClip.play;
    let resolvePlay: (() => void) | undefined;
    lateClip.play = () => new Promise<void>(resolve => { resolvePlay = resolve; });
    try {
      lateTile.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
      check(resolvePlay, "hover requested playback at the media boundary");
      lateTile.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: document.body }));
      await nativePlay.call(lateClip);
      lateClip.currentTime = 0.2;
      resolvePlay!();
      await until(() => lateClip.paused && lateClip.currentTime === 0, "late play resolution after pointer leave is stopped and reset");
    } finally {
      lateClip.play = nativePlay;
      lateClip.pause(); lateClip.currentTime = 0;
    }
    const blur = document.querySelector('[data-hook="blur"]')!;
    flushSync(() => blur.querySelector("video")!.dispatchEvent(new Event("error")));
    check(!blur.querySelector("video") && blur.querySelector("img"), "broken clip retains catalog poster");
    flushSync(() => blur.querySelector("img")!.dispatchEvent(new Event("error")));
    check(!blur.querySelector("video,img") && blur.querySelector("svg"), "unavailable media has honest glyph fallback");
    missingPreviews = true; render();
    await until(() => document.querySelector('[data-hook="spot"]') && requests.filter(r => r.path === "/api/effects").length >= 2, "missing preview catalog read");
    await new Promise(resolve => requestAnimationFrame(resolve));
    check(!document.querySelector(".autoedit-hook-thumb video,.autoedit-hook-thumb img"), "missing media never requests legacy paths");
    const missing = document.querySelector<HTMLButtonElement>('[data-hook="spot"]')!;
    flushSync(() => missing.click());
    check(missing.getAttribute("aria-checked") === "true" && !missing.disabled, "preview absence does not disable or reselect effect");
    check(requests.every(r => r.method === "GET"), "preview reads perform no paid mutation");
    missingPreviews = false; render();
    await until(() => document.querySelectorAll(".autoedit-hook-thumb video").length === 5, "restore preview fixture");
    return { fiveModes: true, catalogUrls: true, hoverDecoded: true, latePlayFence: true, preservesChoice: true, mediaFallback: true, missingCatalog: true, getOnly: true };
  },
  async generationProbe() {
    await until(() => cards().length === jobs.length, "job cards loaded");
    check(!document.querySelector('[data-action="save-edit-work"],.autoedit-job-credits'), "task grid has no save-to-work or spend rows");
    check(!document.querySelector(".autoedit-setup > .cf-note"), "submit has no standing fee/disclosure notes");
    check(card("Smart edit task").querySelector(".cf-generation-flow"), "running smart-edit cover uses the shared generation overlay");
    check(card("Queued").querySelector(".cf-generation-flow"), "queued task uses shared pending background");
    for (const title of ["Queued", "Smart edit task", "Unknown"]) check(!card(title).querySelector(".autoedit-job-thumb > img, .autoedit-job-thumb > video"), `${title} must not load a source thumbnail while generating`);
    check(card("Smart edit task").textContent?.includes("37%"), "real 37 percent retained");
    check(!card("Unknown").textContent?.includes("%"), "unknown progress not fabricated");
    for (const title of ["Done", "Failed", "Review", "Planned", "Draft"]) check(!card(title).querySelector(".cf-generation-flow"), `${title} has no perpetual flow`);
    check(button(card("Failed"), tx.viewReason) && button(card("Review"), tx.reviewStoryboard) && button(card("Done"), tx.play), "original failure/review/play controls remain reachable");
    check(button(card("Planned"), tx.viewStoryboard) && button(card("Planned"), tx.delete), "planned historical tasks expose view and delete actions");
    check(button(card("Draft"), tx.delete), "incomplete historical drafts remain deletable");
    jobs = jobs.map(item => item.id === "render" ? { ...item, status: "done", progress: 1, video } : item);
    await refresh(); await until(() => !card("Smart edit task").querySelector(".cf-generation-flow"), "completion removes flow");
    check(button(card("Smart edit task"), tx.play), "completed play action restored");
    check(card("Smart edit task").querySelector(".autoedit-job-thumb > img")?.getAttribute("src") === thumbnail, "completion restores the real thumbnail");
    flushSync(() => button(card("Failed"), tx.viewReason).click());
    await until(() => document.querySelector(".autoedit-player .cf-generation-flow"), "detail pending uses same overlay");
    check(document.querySelector(".autoedit-player")?.textContent?.includes("37%"), "detail retains real progress");
    detail = { ...detail, status: "done", progress: 1, video };
    await refresh(); await until(() => document.querySelector('.autoedit-player [data-generation-state="ready"]'), "detail actual video decoded");
    const result = document.querySelector<HTMLVideoElement>(".autoedit-player video")!;
    check(result.videoWidth === 160 && result.paused && !result.autoplay && result.controls, "actual decoded result has controls, no autoplay");
    check(!document.querySelector(".autoedit-player .cf-generation-flow"), "done detail stops motion");
    check([...intervals.values()].filter(timer => timer.ms === 4000).length === 1, "finished detail releases its polling and leaves original list refresh");
    render(); await until(() => cards().length === jobs.length, "return to list before failure path");
    detail = { ...detail, status: "running", progress: 0.37, video: null };
    flushSync(() => button(card("Failed"), tx.viewReason).click());
    await until(() => document.querySelector(".autoedit-player .cf-generation-flow"), "running detail before failure");
    detail = { ...detail, status: "failed", error: "Controlled detail failure" } as typeof detail;
    await refresh(); await until(() => document.querySelector(".autoedit-failed"), "failed task exposes its original failure panel");
    check(!document.querySelector(".cf-generation-flow") && document.querySelector(".autoedit-error")?.textContent === "Controlled detail failure", "failure stops motion and preserves exact error");
    check([...intervals.values()].filter(timer => timer.ms === 4000).length === 1, "failed detail releases its polling and leaves original list refresh");
    render(); await until(() => cards().length === jobs.length, "return to list before review path");
    detail = { ...detail, status: "review", error: undefined } as typeof detail;
    flushSync(() => button(card("Review"), tx.reviewStoryboard).click());
    await until(() => document.querySelector(".autoedit-storyboard"), "existing storyboard review surface");
    check(!document.querySelector(".cf-generation-flow"), "review does not animate or falsely report generation");
    check(requests.every(item => item.method === "GET"), "viewing and refreshing never create paid work");
    return { cards: true, states: true, detail: true, decode: true, noPaidWork: true };
  },
  async recoveryProbe() {
    const click = (node: HTMLButtonElement | undefined) => { check(node, "expected action exists"); flushSync(() => node!.click()); };
    const deletions = () => requests.filter(item => item.method === "DELETE").length;
    const allWrites = () => requests.filter(item => item.method !== "GET");
    const reset = async () => { jobs = initialJobs(); render(); await until(() => cards().length === jobs.length, "recovery list ready"); };
    for (const language of ["zh-CN", "en"]) {
      await i18n.changeLanguage(language); await reset();
      check(button(card("Planned"), tx.viewStoryboard) && button(card("Draft"), tx.delete), "both languages expose legacy actions");
      check(!card("Queued").querySelector('[data-action="delete-edit-job"]') && !card("Smart edit task").querySelector('[data-action="delete-edit-job"]'), "active tasks cannot be deleted");
      const before = allWrites().length;
      detail = { ...jobs.find(item => item.id === "planned")!, scenes: [], review: "", storyboard: [scene] };
      click(button(card("Planned"), tx.viewStoryboard));
      await until(() => document.querySelector(".autoedit-legacy-plan") && document.querySelector(".autoedit-sb-said"), "legacy storyboard opened");
      check(document.querySelector(".autoedit-sb-said")?.textContent === scene.said, "actual saved scene is displayed");
      check(!document.querySelector(".autoedit-storyboard-actions, .autoedit-sb-tools, .cf-generation-flow"), "legacy plan offers no unsupported render/replan/edit or fake running motion");
      check(document.querySelector(".autoedit-legacy-plan")?.textContent === tx.legacyPlan, "exact localized compatibility reason");
      check(allWrites().length === before, "legacy inspection makes no writes");
      click(document.querySelector<HTMLButtonElement>(".autoedit-back")!);
      await until(() => cards().length === jobs.length, "return from legacy plan");
    }
    await reset();
    let before = deletions();
    click(button(card("Planned"), tx.delete));
    check(deletions() === before && button(card("Planned"), tx.confirmDelete), "first delete only arms confirmation");
    failDelete = true; click(button(card("Planned"), tx.confirmDelete));
    await until(() => card("Planned")?.querySelector('[role="status"]'), "delete conflict surfaced");
    check(card("Planned").textContent?.includes("Controlled delete conflict") && jobs.some(item => item.id === "planned"), "delete rejection retains task and exact error");
    flushSync(() => card("Planned").dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: document.body })));
    check(card("Planned").textContent?.includes("Controlled delete conflict"), "leaving the card does not erase the failure");
    failDelete = false; holdDelete = true; before = deletions();
    click(button(card("Planned"), tx.delete));
    const confirm = button(card("Planned"), tx.confirmDelete);
    flushSync(() => { confirm.click(); confirm.click(); });
    check(deletions() === before + 1 && [...card("Planned").querySelectorAll<HTMLButtonElement>("button")].every(node => node.disabled), "pending duplicate deletion is singleflight and disables card actions");
    releaseDelete!(); holdDelete = false;
    await until(() => !card("Planned"), "successful delete removes only confirmed card");
    check(jobs.some(item => item.id === "draft") && jobs.some(item => item.id === "render"), "other historical and active jobs remain");
    before = deletions(); click(button(card("Draft"), tx.delete)); click(button(card("Draft"), tx.confirmDelete));
    await until(() => !card("Draft"), "legacy draft can also be removed");
    check(deletions() === before + 1, "draft deletion targets one job");
    await reset(); holdDelete = true;
    click(button(card("Planned"), tx.delete)); click(button(card("Planned"), tx.confirmDelete));
    const beforeUnmountReads = requests.filter(item => item.path === "/api/jobs" && item.method === "GET").length;
    flushSync(() => root.render(null)); releaseDelete!(); holdDelete = false;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    check(requests.filter(item => item.path === "/api/jobs" && item.method === "GET").length === beforeUnmountReads, "late unmounted deletion cannot reload another page");
    await reset();
    detail = { ...jobs.find(item => item.id === "review")!, scenes: [], review: "", storyboard: [scene] };
    const beforeReview = allWrites().length;
    click(button(card("Review"), tx.reviewStoryboard));
    await until(() => document.querySelector(".autoedit-storyboard-actions"), "normal review remains actionable");
    check(!document.querySelector(".autoedit-legacy-plan") && allWrites().length === beforeReview, "viewing a normal review still does not dispatch");
    click(button(document, tx.startRender));
    await until(() => cards().length === jobs.length && document.querySelector(".autoedit-job.queued"), "explicit review render returns to refreshed list");
    check(requests.filter(item => item.path === "/api/jobs/review/render" && item.method === "POST").length === 1, "review continues the same job once");
    check(!allWrites().some(item => item.path === "/api/jobs" || item.path.endsWith("/replan") || item.path === "/api/uploads"), "no replacement task, replan, model or upload dispatch");
    jobs = initialJobs(); render(); await until(() => cards().length === jobs.length, "recovery final list");
    return { legacyReadOnly: true, deleteConfirmation: true, deleteFailure: true, duplicateGuard: true, unmountFence: true, reviewRender: true, mockOnly: true };
  },
  async recoveryScreenshot(theme: string, language: string, mode: string) {
    document.documentElement.dataset.theme = theme; await i18n.changeLanguage(language); jobs = initialJobs(); render();
    await until(() => cards().length === jobs.length, "legacy screenshot list");
    if (mode === "detail") {
      detail = { ...jobs.find(item => item.id === "planned")!, scenes: [], review: "", storyboard: [scene] };
      flushSync(() => button(card("Planned"), tx.viewStoryboard).click());
      await until(() => document.querySelector(".autoedit-sb-said"), "legacy screenshot storyboard");
    } else document.querySelector('.autoedit-job.planned')?.scrollIntoView({ block: "center" });
  },
  async generationScreenshot(theme: string) { document.documentElement.dataset.theme = theme; jobs = jobs.map(item => item.id === "render" ? base : item); render(); await until(() => cards().length === jobs.length, "screenshot task cards"); },
  async generationDetailScreenshot(theme: string) {
    document.documentElement.dataset.theme = theme; detail = { ...base, scenes: [], review: "", log: "", storyboard: [] };
    render(); await until(() => cards().length === jobs.length, "detail screenshot list");
    flushSync(() => button(card("Failed"), tx.viewReason).click());
    await until(() => document.querySelector(".autoedit-player .cf-generation-flow"), "detail screenshot flow");
  },
});
