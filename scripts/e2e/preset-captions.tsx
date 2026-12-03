import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { PresetsPage } from "../../apps/desktop/src/features/autoedit/AutoeditPresets";
import type { CaptionLook, EffectItem, PresetDetail } from "../../apps/desktop/src/features/autoedit/engine";
import { useAutoeditText } from "../../apps/desktop/src/features/autoedit/text";

const image = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="480"><rect width="320" height="480" fill="#315b79"/><circle cx="160" cy="180" r="70" fill="#c7dce6"/></svg>');
const effects: EffectItem[] = [
  { id: "opening", name: "Opening example", component: "Opening", desc: "An opening effect", category: "开场", styles: ["衬线"], sources: ["Reference"], tags: [], notes: [], official: true, pending: false, image, video: null, usedBy: [] },
  { id: "keyword", name: "Keyword example", component: "Keyword", desc: "A keyword effect", category: "关键词", styles: ["科普"], sources: [], tags: [], notes: [], official: true, pending: false, image, video: null, usedBy: [] },
];
const original: CaptionLook = { font: "fixture", size: 72, color: "#FFFFFF", y: 0.72, stroke: { width: 0, color: "#000000" }, background: "none", backgroundOpacity: 0.8, shadow: true };
const preset = (id: string, official: boolean): PresetDetail => ({
  id, title: `${id} preset`, summary: "Preset example", tags: [], official, base: "serif", effectIds: effects.map(item => item.id), sampleCount: effects.length, cover: image,
  font: "fixture", palette: {}, rhythm: {}, jianying: { animations: {}, sfx: {} }, effects,
  caption: { original, value: { ...original, size: 84, y: 0.78 }, customized: true, editable: true, previewImage: "/files/caption-preview.png", fonts: [{ id: "fixture", name: "Caption fixture font", url: "/files/caption-font.ttf" }] },
});
const presets = [preset("official", true), preset("custom", false), preset("legacy", true)];
delete presets[2].caption;
const savedCaptions = JSON.stringify(presets.map(item => item.caption));
const requests: { path: string; method: string; body?: Record<string, unknown> }[] = [];
const intervals = new Map<number, () => void>();
let timerId = 0;
window.setInterval = ((fn: () => void) => { const id = ++timerId; intervals.set(id, fn); return id; }) as typeof window.setInterval;
window.clearInterval = id => { intervals.delete(id); };
window.fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
  const url = new URL(String(input));
  if (url.origin !== "http://127.0.0.1:47321") throw new Error(`Unexpected external request: ${url.origin}`);
  const path = url.pathname;
  const method = init.method ?? "GET";
  const body = typeof init.body === "string" ? JSON.parse(init.body) as Record<string, unknown> : undefined;
  requests.push({ path, method, body });
  if (method === "GET") {
    if (path === "/api/health") return Response.json({ features: { localExtract: false } });
    if (path === "/api/presets") return Response.json(presets);
    if (path === "/api/effects") return Response.json(effects);
    if (path === "/api/extractions") return Response.json([]);
    const selected = presets.find(item => path === `/api/presets/${item.id}`);
    if (selected) return Response.json(selected);
  }
  if (method === "PATCH" && path === "/api/presets/custom" && body) {
    check(Object.keys(body).sort().join(",") === "base,effects,title", "preset edit must not send caption resets or overrides");
    presets[1] = { ...presets[1], title: String(body.title), base: body.base as PresetDetail["base"], effectIds: body.effects as string[] };
    return Response.json(presets[1]);
  }
  throw new Error(`Unexpected request: ${method} ${path}`);
}) as typeof fetch;
await i18n.use(initReactI18next).init({ lng: "zh-CN", fallbackLng: "en", resources: { "zh-CN": { translation: {} }, en: { translation: {} } } });
const root = createRoot(document.getElementById("root")!);
let version = 0, tx: ReturnType<typeof useAutoeditText>;
function Fixture() { tx = useAutoeditText(); return <main style={{ display: "flex", minWidth: 0, width: "100%", height: "100vh" }}><PresetsPage key={version} /></main>; }
function render() { version++; flushSync(() => root.render(<Fixture />)); }
function check(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
async function until(predicate: () => unknown, message: string) {
  const deadline = Date.now() + 5000;
  while (!predicate()) { if (Date.now() > deadline) throw new Error(`Timeout: ${message}`); await new Promise(resolve => requestAnimationFrame(resolve)); }
}
const button = (scope: ParentNode, label: string) => [...scope.querySelectorAll<HTMLButtonElement>("button")].find(node => node.textContent?.trim() === label)!;
const click = (node: HTMLElement | undefined | null) => { check(node, "expected action exists"); flushSync(() => node.click()); };
const tiles = () => document.querySelectorAll<HTMLElement>(".autoedit-preset-tile");
const samples = () => document.querySelectorAll(".autoedit-sample");
async function open(id: string) {
  await until(() => tiles().length === presets.length, "preset list");
  click([...tiles()].find(node => node.querySelector("strong")?.textContent === presets.find(item => item.id === id)?.title));
  await until(() => samples().length === effects.length, "actual preset detail");
}
function noCaptionUi() {
  check(!document.querySelector(".autoedit-caption-panel,.autoedit-caption-preview,.autoedit-caption-controls"), "preset details must omit the entire caption preview and controls");
  check(!document.querySelector('input[type="range"],input[type="color"]'), "no leftover caption controls");
  check(!document.body.textContent?.includes(tx.captionSample), "no caption sample text");
}
render();
Object.assign(window, {
  async presetProbe() {
    for (const language of ["zh-CN", "en"]) {
      await i18n.changeLanguage(language); render();
      for (const id of ["official", "custom", "legacy"]) {
        await open(id); noCaptionUi();
        check(document.querySelector("h1")?.textContent === presets.find(item => item.id === id)?.title, "correct selected preset title");
        check(document.querySelectorAll(".autoedit-sample img").length === effects.length, "effect examples retained");
        const edit = button(document, tx.edit);
        check(Boolean(edit) === (id === "custom"), "official read-only and custom edit permissions retained");
        if (id === "custom") {
          click(edit); await until(() => document.querySelector('[role="dialog"]'), "preset editor");
          check(document.querySelectorAll(".autoedit-effect-pick button.selected").length === 2, "saved effects selected");
          click(document.querySelector(".autoedit-effect-pick button"));
          check(document.querySelectorAll(".autoedit-effect-pick button.selected").length === 1, "effect selection still responds");
          click(button(document.querySelector('[role="dialog"]')!, tx.cancel));
          await until(() => !document.querySelector('[role="dialog"]'), "cancel editor");
          click(button(document, tx.edit));
          const input = document.querySelector<HTMLInputElement>("[role='dialog'] input[maxlength='40']")!;
          check(input, "preset title input");
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, `custom ${language}`);
          flushSync(() => input.dispatchEvent(new Event("input", { bubbles: true })));
          click(button(document.querySelector('[role="dialog"]')!, tx.save));
          await until(() => !document.querySelector('[role="dialog"]'), "preset save closes editor");
          for (const fn of intervals.values()) fn();
          await until(() => document.querySelector("h1")?.textContent === `custom ${language}`, "preset save and detail refresh");
          noCaptionUi();
        }
        click(document.querySelector(".autoedit-back"));
        await until(() => tiles().length === presets.length, "return to list");
      }
      click([...document.querySelectorAll<HTMLButtonElement>('[role="tablist"] button')].find(node => node.textContent?.includes(tx.tabGroups)));
      await until(() => samples().length === effects.length, "effect library");
      click(button(document.querySelector(".autoedit-tag-filter")!, "关键词"));
      check(samples().length === 1 && document.querySelector(".autoedit-sample strong")?.textContent === "Keyword example", "effect filtering retained");
      click(button(document.querySelector(".autoedit-tag-filter")!, "关键词"));
      check(samples().length === 2, "clear filter");
    }
    for (const fn of intervals.values()) fn();
    await new Promise(resolve => requestAnimationFrame(resolve));
    check(JSON.stringify(presets.map(item => item.caption)) === savedCaptions, "all stored subtitle overrides preserved after browsing, polling and editing");
    check(requests.every(item => item.method === "GET" || item.path === "/api/presets/custom" && item.method === "PATCH"), "no subtitle writes, paid work or other mutations");
    check(!performance.getEntriesByType("resource").some(item => /caption-preview|caption-font/.test(item.name)), "no subtitle image or font requests");
    return { languages: 2, presetDetails: 3, captionsAbsent: true, examples: true, editSelectionSave: true, navigation: true, filtering: true, savedOverridesPreserved: true, noCaptionRequests: true };
  },
  async presetScreenshot(theme: string, mode: string) {
    document.documentElement.dataset.theme = theme; render();
    await until(() => tiles().length === presets.length, "screenshot list");
    if (mode === "detail") { await open("official"); noCaptionUi(); }
    await new Promise(resolve => requestAnimationFrame(resolve));
    return { width: innerWidth, scroll: document.documentElement.scrollWidth, samples: samples().length, tiles: tiles().length };
  },
});
