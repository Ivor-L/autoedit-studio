import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { EditPage } from "../../apps/desktop/src/features/autoedit/AutoeditPages";
declare const __VIDEO_FIXTURES__: Record<string, string>;
const fixtures = Object.fromEntries(Object.entries(__VIDEO_FIXTURES__).map(([name, base64]) => [name, Uint8Array.from(atob(base64), c => c.charCodeAt(0))]));
const videoBytes = fixtures.color;
const urls: string[] = [], released: string[] = [], writes: string[] = [], quotes: string[] = [];
let presetFailures = 1;
let presetReads = 0;
let jobReads = 0;
const create = URL.createObjectURL.bind(URL), revoke = URL.revokeObjectURL.bind(URL);
URL.createObjectURL = (blob) => { const url = create(blob); urls.push(url); return url; };
URL.revokeObjectURL = (url) => { released.push(url); revoke(url); };
window.piDesktop = { platform: "darwin", on() { return () => {}; }, async invoke(channel: string) {
  if (channel === "pi-desktop/nexcut/account/status") return { ok: true, data: { billing: true, loggedIn: true, balance: 100 } };
  throw new Error(`Unexpected IPC: ${channel}`);
} } as unknown as typeof window.piDesktop;
window.fetch = (async (url: RequestInfo | URL, init: RequestInit = {}) => {
  const path = String(url).replace("http://127.0.0.1:47321", "");
  // Only this POST is a read-only configured estimate; uploads and job creation stay forbidden.
  if (path === "/api/jobs/quote" && init.method === "POST") {
    const input = JSON.parse(String(init.body));
    assert(Number.isFinite(input.durationSeconds) && input.durationSeconds > 0, "quote uses real local video duration");
    quotes.push(path);
    return Response.json({ totalCredits: 2, requiredCredits: 2, estimateOnly: true, sufficient: true });
  }
  if (init.method && init.method !== "GET") { writes.push(String(url)); throw new Error("Paid task forbidden in preview test"); }
  if (path === "/api/effects") return Response.json([]);
  if (path === "/api/jobs") { jobReads += 1; return new Response("[]"); }
  if (path === "/api/presets") {
    presetReads += 1;
    if (presetFailures-- > 0) return new Response("{}", { status: 503 });
    return new Response(JSON.stringify([{ id: "fixture", title: "Fixture", tags: [], cover: null, hooks: [] }]));
  }
  throw new Error(`Unexpected HTTP: ${url}`);
}) as typeof fetch;
await i18n.use(initReactI18next).init({ lng: "zh-CN", fallbackLng: "en", resources: { en: { translation: {} }, "zh-CN": { translation: {} } }, interpolation: { escapeValue: false } });
const root = createRoot(document.getElementById("root")!);
let renderKey = 0;
const mount = () => flushSync(() => root.render(<main style={{ height: "100%", display: "flex", minWidth: 0 }}><EditPage key={++renderKey} /></main>));
mount();
async function until(predicate: () => unknown, message: string, timeout = 5000) { const end = Date.now() + timeout; while(Date.now() < end) { if(predicate()) return; await new Promise(resolve => setTimeout(resolve, 10)); } throw new Error(`Timed out: ${message}`); }
function assert(value: unknown, message: string): asserts value { if(!value) throw new Error(message); }
function drop(name: string, content: Uint8Array<ArrayBuffer> = videoBytes) { const transfer = new DataTransfer(); transfer.items.add(new File([content], name, { type: "video/webm" })); flushSync(() => document.querySelector(".autoedit-setup .autoedit-drop")!.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer }))); }
const preview = () => document.querySelector<HTMLElement>("[data-video-preview]");
const selectedVideo = () => document.querySelector<HTMLVideoElement>(".autoedit-selected-preview video")!;
function frame(video: HTMLVideoElement) {
  const canvas = document.createElement("canvas"); canvas.width = 32; canvas.height = 24;
  const context = canvas.getContext("2d")!;
  context.drawImage(video, 0, 0, canvas.width, canvas.height);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
  let bright = 0, peak = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const value = Math.max(pixels[i], pixels[i + 1], pixels[i + 2]);
    if (value > 40) bright++;
    peak = Math.max(peak, value);
  }
  return { bright, peak };
}
// Hold only the browser media boundary: the real component still owns effects,
// timers, listeners, File identity and URL cleanup. Never mock component internals.
const pendingTimers = new Set<number>();
const nativeTimeout = window.setTimeout.bind(window), nativeClearTimeout = window.clearTimeout.bind(window);
window.setTimeout = ((handler: TimerHandler, timeout?: number, ...args: unknown[]) => {
  if (typeof handler !== "function" || !timeout || timeout < 1000) return nativeTimeout(handler, timeout, ...args);
  const id = nativeTimeout((...values: unknown[]) => { pendingTimers.delete(id); handler(...values); }, timeout, ...args);
  pendingTimers.add(id); return id;
}) as typeof window.setTimeout;
window.clearTimeout = id => { if (id !== undefined) pendingTimers.delete(id); nativeClearTimeout(id); };
const mediaPrototype = HTMLMediaElement.prototype;
const nativeSrc = Object.getOwnPropertyDescriptor(mediaPrototype, "src")!;
const nativeTime = Object.getOwnPropertyDescriptor(mediaPrototype, "currentTime")!;
let playCalls = 0;
mediaPrototype.play = () => { playCalls++; return Promise.reject(new Error("Preview playback forbidden")); };
let holdSource = false, holdSeek = false;
const heldSources = new WeakSet<HTMLMediaElement>();
const heldSeeks: HTMLMediaElement[] = [];
Object.defineProperty(mediaPrototype, "src", { ...nativeSrc, set(this: HTMLMediaElement, value: string) {
  if (holdSource) { heldSources.add(this); return; }
  nativeSrc.set!.call(this, value);
} });
Object.defineProperty(mediaPrototype, "currentTime", { ...nativeTime, set(this: HTMLMediaElement, value: number) {
  if (holdSeek) { heldSeeks.push(this); return; }
  nativeTime.set!.call(this, value);
} });
const activeListeners = new WeakMap<HTMLMediaElement, Set<EventListenerOrEventListenerObject>>();
const nativeAdd = mediaPrototype.addEventListener, nativeRemove = mediaPrototype.removeEventListener;
mediaPrototype.addEventListener = function(this: HTMLMediaElement, type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | AddEventListenerOptions) {
  // React installs its delegated media listeners before insertion; track resource-owned listeners.
  if (this.isConnected && ["loadeddata", "seeked", "error"].includes(type) && listener) {
    const listeners = activeListeners.get(this) ?? new Set(); listeners.add(listener); activeListeners.set(this, listeners);
  }
  if (listener) nativeAdd.call(this, type, listener, options);
};
mediaPrototype.removeEventListener = function(this: HTMLMediaElement, type: string, listener: EventListenerOrEventListenerObject | null, options?: boolean | EventListenerOptions) {
  if (listener) activeListeners.get(this)?.delete(listener);
  if (listener) nativeRemove.call(this, type, listener, options);
};
function releasedMedia(video: HTMLVideoElement) {
  assert(!video.getAttribute("src") && video.readyState === 0 && video.paused, "removed media aborts decoding/seeks and drops its source");
  assert(!activeListeners.get(video)?.size, "removed media has no preview listeners");
}

(window as unknown as { previewProbe: () => Promise<unknown> }).previewProbe = async () => {
  await until(() => presetReads === 1 && jobReads >= 1 && document.querySelector(".autoedit-jobs")?.textContent?.includes("还没有任务"), "jobs ready while presets failed");
  await until(() => document.querySelector(".autoedit-engine-down button"), "retry remains reachable after partial recovery");
  const errorCopy = document.querySelector(".autoedit-engine-down")?.textContent ?? "";
  assert(errorCopy.includes("读取失败") && !errorCopy.includes("python3"), "failure copy does not misdiagnose or ask for a manual server start");
  const beforeRetry = { presets: presetReads, jobs: jobReads };
  flushSync(() => document.querySelector<HTMLButtonElement>(".autoedit-engine-down button")!.click());
  await until(() => document.querySelector(".autoedit-pick-current"), "presets recovered after Retry");
  assert(presetReads === beforeRetry.presets + 1 && jobReads > beforeRetry.jobs, "Retry reloads both safe reads");
  assert(!document.querySelector(".autoedit-engine-down"), "readiness error clears after recovery");
  assert(!preview(), "empty selection has no thumbnail");
  drop("selected-original.webm"); await until(() => preview()?.dataset.videoPreview === "ready", "real first frame decoded");
  const first = document.querySelector<HTMLVideoElement>(".autoedit-selected-preview video")!;
  assert(first.videoWidth === 160 && first.videoHeight === 240, "actual video pixels decoded");
  assert(first.paused && first.muted && !first.autoplay && !first.controls, "preview is a silent still, not autoplay");
  assert(document.querySelector(".autoedit-drop.has-file")?.textContent?.includes("已选择视频"), "selected state is explicit");
  assert(!document.querySelector<HTMLButtonElement>(".autoedit-start-btn")?.disabled, "preview does not gate explicit start");
  // This must fail on the original loadeddata-at-zero implementation.
  drop("black-opening.webm", fixtures.opening);
  await until(() => preview()?.dataset.videoPreview === "ready", "black opening resolved to a real later frame");
  const later = document.querySelector<HTMLVideoElement>(".autoedit-selected-preview video")!;
  const { bright } = frame(later);
  assert(later.currentTime >= 1 && bright > 32 * 24 / 4, `black-opening preview must decode colorful pixels after the intro, not merely mark time zero ready: time=${later.currentTime}, bright=${bright}`);
  const openingTime = later.currentTime;
  assert(later.paused && later.muted && !later.autoplay && !later.controls && !later.poster, "later frame remains the original silent video, not a poster");
  const firstUrl = later.src;
  drop("replacement.webm"); await until(() => preview()?.dataset.videoPreview === "ready", "replacement decoded");
  assert(released.includes(firstUrl), "old source released");
  const second = document.querySelector<HTMLVideoElement>(".autoedit-selected-preview video")!;
  assert(second.src !== firstUrl, "new file has its own source");
  drop("short-opening.webm", fixtures.short);
  await until(() => preview()?.dataset.videoPreview === "ready", "subsecond opening decoded");
  const short = selectedVideo();
  assert(short.currentTime >= 0.1 && short.currentTime < short.duration && frame(short).bright > 32 * 24 / 4 && short.paused, "short clips seek within their real duration");
  drop("dim-real-footage.webm", fixtures.dim);
  await until(() => preview()?.dataset.videoPreview === "ready", "dim footage decoded");
  assert(selectedVideo().currentTime === 0 && frame(selectedVideo()).peak > 12, "dim but real footage is not rejected or skipped");
  let samples = 0;
  const read = CanvasRenderingContext2D.prototype.getImageData;
  CanvasRenderingContext2D.prototype.getImageData = function(...args: Parameters<typeof read>) {
    samples++; assert(this.canvas.width <= 32 && this.canvas.height <= 18, "preview samples stay tiny");
    return read.apply(this, args);
  };
  try {
    drop("all-black-valid.webm", fixtures.black);
    await until(() => preview()?.dataset.videoPreview === "ready", "all-black valid still fallback");
  } finally { CanvasRenderingContext2D.prototype.getImageData = read; }
  const black = selectedVideo();
  assert(black.videoWidth === 160 && black.paused && black.currentTime > 0 && !black.hidden && frame(black).peak <= 12, "valid all-black media remains a real visible still, not unavailable");
  assert(samples > 1 && samples <= 4, `black search is bounded: ${samples} tiny samples`);
  drop("unpreviewable.webm", new Uint8Array([1, 2, 3])); await until(() => preview()?.dataset.videoPreview === "failed", "decode failure fallback");
  assert(document.querySelector(".autoedit-drop.has-file")?.textContent?.includes("unpreviewable.webm"), "failed preview preserves selected file");
  assert(!document.querySelector<HTMLButtonElement>(".autoedit-start-btn")?.disabled, "preview failure does not silently discard input");
  // A stalled native seek must not become ready just because currentTime was set.
  holdSeek = true;
  let stalled: HTMLVideoElement;
  try {
    drop("stalled-seek.webm", fixtures.opening);
    await until(() => heldSeeks.includes(selectedVideo()), "first black frame requests native seek");
    stalled = selectedVideo();
    assert(preview()?.dataset.videoPreview === "loading", "seek assignment alone never marks preview ready");
    await until(() => preview()?.dataset.videoPreview === "failed", "bounded seek timeout", 10000);
    assert(preview()?.dataset.videoPreview === "failed", "stalled decoder reaches unavailable within total budget");
    releasedMedia(stalled);
    assert(document.querySelector(".autoedit-drop.has-file")?.textContent?.includes("stalled-seek.webm") && !document.querySelector<HTMLButtonElement>(".autoedit-start-btn")?.disabled, "timeout retains selection and explicit Start");
  } finally { holdSeek = false; }
  drop("recovered.webm"); await until(() => preview()?.dataset.videoPreview === "ready", "recovery decoded");
  stalled.dispatchEvent(new Event("seeked")); stalled.dispatchEvent(new Event("loadeddata"));
  assert(preview()?.dataset.videoPreview === "ready", "late timeout result cannot affect replacement");
  // Replace/unmount while native media is unresolved, then deliver its stale events.
  holdSource = true;
  try {
    drop("pending-a.webm");
    await until(() => heldSources.has(selectedVideo()), "native source held for deterministic replacement");
    const old = selectedVideo(), oldUrl = urls.at(-1)!;
    const oldTimers = [...pendingTimers];
    drop("pending-b.webm");
    await until(() => selectedVideo() !== old && heldSources.has(selectedVideo()), "replacement native source held");
    const pending = selectedVideo();
    releasedMedia(old);
    assert(oldTimers.length > 0 && oldTimers.every(id => !pendingTimers.has(id)), "replacement cancels pending deadlines");
    assert(released.includes(oldUrl) && old !== pending, "rapid replacement releases old File URL");
    for (const type of ["loadeddata", "seeked", "error"]) old.dispatchEvent(new Event(type));
    assert(preview()?.dataset.videoPreview === "loading" && selectedVideo() === pending, "old decode/error cannot paint the new selection");
    const pendingDeadlines = [...pendingTimers];
    flushSync(() => root.render(null));
    releasedMedia(pending);
    assert(pendingDeadlines.length > 0 && pendingDeadlines.every(id => !pendingTimers.has(id)), "unmount cancels pending deadlines");
    for (const type of ["loadeddata", "seeked", "error"]) pending.dispatchEvent(new Event(type));
    assert(!preview(), "late unmounted media cannot restore a preview");
  } finally { holdSource = false; }
  mount(); await until(() => document.querySelector(".autoedit-pick-current"), "mount for pending seek disposal");
  holdSeek = true;
  try {
    drop("unmount-during-seek.webm", fixtures.opening);
    await until(() => heldSeeks.includes(selectedVideo()), "pending native seek before unmount");
    const pending = selectedVideo(), deadlines = [...pendingTimers];
    flushSync(() => root.render(null));
    releasedMedia(pending);
    assert(deadlines.length > 0 && deadlines.every(id => !pendingTimers.has(id)), "unmount during seek cancels deadline");
    pending.dispatchEvent(new Event("seeked"));
    assert(!preview(), "seek completion after unmount is inert");
  } finally { holdSeek = false; }
  assert(urls.every(url => released.includes(url)), "all blob URLs released on unmount");
  mount(); await until(() => document.querySelector(".autoedit-pick-current"), "remount");
  drop("原片.webm"); await until(() => preview()?.dataset.videoPreview === "ready", "screenshot frame");
  assert(quotes.length > 0, "preview obtains read-only configured estimates");
  assert(writes.length === 0, "no upload or task from preview");
  assert(playCalls === 0, "no preview path ever invokes play");
  return { partialRecovery: true, decoded: true, openingTime, bright, short: true, dimPreserved: true, blackFallback: true, samples, seekTimeout: true, still: true, replacement: true, fallback: true, cleanup: true, noPaidWork: true };
};
(window as unknown as { editSurfaceProbe: (theme: string) => Promise<unknown> }).editSurfaceProbe = async theme => {
  document.documentElement.dataset.theme = theme;
  mount(); await until(() => document.querySelector(".autoedit-pick-current"), "empty upload surface ready");
  const badge = document.querySelector<HTMLElement>(".autoedit-drop .ae-badge")!;
  const style = getComputedStyle(badge);
  if (theme === "light") {
    assert(style.backgroundImage === "none" && style.boxShadow === "none", "light upload badge is flat, without glass highlight or inset shadow");
    assert(style.getPropertyValue("--ae-glyph-top").trim() === style.getPropertyValue("--ae-glyph-bottom").trim(), "light badge uses solid glyph ink");
  } else {
    assert(style.backgroundImage.startsWith("radial-gradient") && style.boxShadow.includes("inset"), "dark glass badge is unchanged");
  }
  for (const selector of [".autoedit-output-pick", ".autoedit-bgm-pick"]) {
    const group = document.querySelector<HTMLElement>(selector)!;
    const rect = group.getBoundingClientRect(), parent = group.parentElement!;
    const parentStyle = getComputedStyle(group.parentElement!);
    const expected = parent.clientWidth - parseFloat(parentStyle.paddingLeft) - parseFloat(parentStyle.paddingRight);
    assert(Math.abs(rect.width - expected) < 2, `full-column selector ${selector}: ${rect.width}/${expected}`);
    const items = [...group.querySelectorAll<HTMLButtonElement>("button")];
    const widths = items.map(button => button.getBoundingClientRect().width);
    assert(Math.max(...widths) - Math.min(...widths) < 1, `equal-width options ${selector}: ${widths}`);
    assert(items.every(button => button.getBoundingClientRect().height >= 30 && button.scrollWidth <= button.clientWidth + 1), "option text stays inside its hit area");
    for (const element of [group, ...items]) {
      const bounds = element.getBoundingClientRect(), computed = getComputedStyle(element);
      const corners = [computed.borderTopLeftRadius, computed.borderTopRightRadius, computed.borderBottomRightRadius, computed.borderBottomLeftRadius].map(corner => {
        const parts = corner.split(/\s+/);
        const radius = (value: string, size: number) => parseFloat(value) * (value.endsWith("%") ? size / 100 : 1);
        return [radius(parts[0], bounds.width), radius(parts[1] ?? parts[0], bounds.height)];
      });
      // CSS scales overlapping radii together. Check the actual circular end caps,
      // not merely a large declared value (or 50% elliptical rounded rectangle).
      const scale = Math.min(1, bounds.width / (corners[0][0] + corners[1][0]), bounds.width / (corners[3][0] + corners[2][0]), bounds.height / (corners[0][1] + corners[3][1]), bounds.height / (corners[1][1] + corners[2][1]));
      const cap = Math.min(bounds.width, bounds.height) / 2;
      assert(corners.every(corner => corner.every(radius => Math.abs(radius * scale - cap) < 0.5)), `true capsule radius ${selector} ${element === group ? "track" : "button"} (${theme}): ${JSON.stringify(corners)}, ${bounds.width}x${bounds.height}`);
    }
    for (const button of items) {
      assert(Number(getComputedStyle(button).fontWeight) <= 500, "option labels retain ordinary font weight");
      flushSync(() => button.click());
      assert(button.getAttribute("aria-checked") === "true" && items.filter(item => item.getAttribute("aria-checked") === "true").length === 1, "selection updates exactly one option");
    }
  }
  assert(writes.length === 0, "surface changes do not submit paid work");
  return { theme, badge: { background: style.backgroundImage, shadow: style.boxShadow }, fullWidth: true, equalWidths: true, capsules: true, ordinaryWeight: true };
};
(window as unknown as { previewLanguage: (lng: string) => Promise<void> }).previewLanguage = async lng => { await i18n.changeLanguage(lng); };
