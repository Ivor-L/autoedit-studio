import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { EditPage } from "../../apps/desktop/src/features/autoedit/AutoeditPages";
declare const __VIDEO_BASE64__: string;
const videoBytes = Uint8Array.from(atob(__VIDEO_BASE64__), (c) => c.charCodeAt(0));
const urls: string[] = [], released: string[] = [], writes: string[] = [];
const create = URL.createObjectURL.bind(URL), revoke = URL.revokeObjectURL.bind(URL);
URL.createObjectURL = (blob) => { const url = create(blob); urls.push(url); return url; };
URL.revokeObjectURL = (url) => { released.push(url); revoke(url); };
window.piDesktop = { platform: "darwin", on() { return () => {}; }, async invoke(channel: string) {
  if (channel === "pi-desktop/nexcut/account/status") return { ok: true, data: { billing: true, loggedIn: true, balance: 100 } };
  throw new Error(`Unexpected IPC: ${channel}`);
} } as unknown as typeof window.piDesktop;
window.fetch = (async (url: RequestInfo | URL, init: RequestInit = {}) => {
  if (init.method && init.method !== "GET") { writes.push(String(url)); throw new Error("Paid task forbidden in preview test"); }
  const path = String(url).replace("http://127.0.0.1:47321", "");
  if (path === "/api/jobs") return new Response("[]");
  if (path === "/api/presets") return new Response(JSON.stringify([{ id: "fixture", title: "Fixture", tags: [], cover: null, hooks: [] }]));
  throw new Error(`Unexpected HTTP: ${url}`);
}) as typeof fetch;
await i18n.use(initReactI18next).init({ lng: "zh-CN", fallbackLng: "en", resources: { en: { translation: {} }, "zh-CN": { translation: {} } }, interpolation: { escapeValue: false } });
const root = createRoot(document.getElementById("root")!);
let renderKey = 0;
const mount = () => flushSync(() => root.render(<main style={{ height: "100%", display: "flex", minWidth: 0 }}><EditPage key={++renderKey} /></main>));
mount();
async function until(predicate: () => unknown, message: string) { const end = Date.now() + 5000; while(Date.now() < end) { if(predicate()) return; await new Promise(resolve => setTimeout(resolve, 10)); } throw new Error(`Timed out: ${message}`); }
function assert(value: unknown, message: string): asserts value { if(!value) throw new Error(message); }
function drop(name: string, content: Uint8Array = videoBytes) { const transfer = new DataTransfer(); transfer.items.add(new File([content], name, { type: "video/webm" })); flushSync(() => document.querySelector(".autoedit-setup .autoedit-drop")!.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer }))); }
const preview = () => document.querySelector<HTMLElement>("[data-video-preview]");
(window as unknown as { previewProbe: () => Promise<unknown> }).previewProbe = async () => {
  await until(() => document.querySelector(".autoedit-pick-current"), "preset loaded");
  assert(!preview(), "empty selection has no thumbnail");
  drop("selected-original.webm"); await until(() => preview()?.dataset.videoPreview === "ready", "real first frame decoded");
  const first = document.querySelector<HTMLVideoElement>(".autoedit-selected-preview video")!;
  assert(first.videoWidth === 160 && first.videoHeight === 240, "actual video pixels decoded");
  assert(first.paused && first.muted && !first.autoplay && !first.controls, "preview is a silent still, not autoplay");
  assert(document.querySelector(".autoedit-drop.has-file")?.textContent?.includes("已选择视频"), "selected state is explicit");
  assert(!document.querySelector<HTMLButtonElement>(".autoedit-start-btn")?.disabled, "preview does not gate explicit start");
  const firstUrl = first.src;
  drop("replacement.webm"); await until(() => preview()?.dataset.videoPreview === "ready", "replacement decoded");
  assert(released.includes(firstUrl), "old source released");
  const second = document.querySelector<HTMLVideoElement>(".autoedit-selected-preview video")!;
  assert(second.src !== firstUrl, "new file has its own source");
  drop("unpreviewable.webm", new Uint8Array([1, 2, 3])); await until(() => preview()?.dataset.videoPreview === "failed", "decode failure fallback");
  assert(document.querySelector(".autoedit-drop.has-file")?.textContent?.includes("unpreviewable.webm"), "failed preview preserves selected file");
  assert(!document.querySelector<HTMLButtonElement>(".autoedit-start-btn")?.disabled, "preview failure does not silently discard input");
  drop("recovered.webm"); await until(() => preview()?.dataset.videoPreview === "ready", "recovery decoded");
  flushSync(() => root.render(null));
  assert(urls.every(url => released.includes(url)), "all blob URLs released on unmount");
  mount(); await until(() => document.querySelector(".autoedit-pick-current"), "remount");
  drop("原片.webm"); await until(() => preview()?.dataset.videoPreview === "ready", "screenshot frame");
  assert(writes.length === 0, "no upload or task from preview");
  return { decoded: true, still: true, replacement: true, fallback: true, cleanup: true, noPaidWork: true };
};
(window as unknown as { previewLanguage: (lng: string) => Promise<void> }).previewLanguage = async lng => { await i18n.changeLanguage(lng); };
