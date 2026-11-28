// Real local component/store path. Only IPC, network and controlled file-read timing are fixtures.
import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { ProjectMaterials } from "../../apps/desktop/src/features/content-factory/ProjectMaterials";
import { currentFactory, patchProject, resetFactoryForTests, type ContentProject } from "../../apps/desktop/src/features/content-factory/store";
import { createProjectMaterial, materialText } from "../../apps/desktop/src/features/content-factory/projectMaterials.ts";

let network = 0, modelCalls = 0, localSaves = 0;
window.fetch = (async () => { network++; throw new Error("Forbidden network"); }) as typeof fetch;
window.open = (() => { network++; throw new Error("Forbidden external URL"); }) as typeof window.open;
window.piDesktop = { platform: "darwin", on() { return () => {}; }, async invoke(channel: string) {
  if (channel === "pi-desktop/nexcut/factory/load") return { ok: true, data: null };
  if (channel === "pi-desktop/nexcut/factory/save") { localSaves++; return { ok: true, data: null }; }
  modelCalls++; throw new Error(`Unexpected IPC: ${channel}`);
} } as unknown as typeof window.piDesktop;
await i18n.use(initReactI18next).init({ lng: "en", fallbackLng: "en", resources: { en: { translation: {} }, "zh-CN": { translation: {} } }, interpolation: { escapeValue: false } });
const root = createRoot(document.getElementById("root")!);
const date = "2026-11-26T12:00:00.000Z";
const p: ContentProject = { id: "materials-a", title: "Materials project", createdAt: date, scriptId: "script-a" };
const b: ContentProject = { id: "materials-b", title: "Other project", createdAt: date };
function assert(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
const query = <T extends HTMLElement = HTMLElement>(selector: string) => { const node = document.querySelector<T>(selector); assert(node, selector); return node; };
const click = (action: string) => flushSync(() => query<HTMLButtonElement>(`[data-action="${action}"]`).click());
const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
async function until(check: () => unknown, message: string) {
  const end = Date.now() + 5000;
  while (!check()) { if (Date.now() > end) throw new Error(`Timeout ${message}: ${document.body.textContent}`); await frame(); }
}
function input(selector: string, value: string) {
  const node = query<HTMLInputElement | HTMLTextAreaElement>(selector);
  const prototype = node instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(prototype, "value")!.set!.call(node, value);
  flushSync(() => node.dispatchEvent(new Event("input", { bubbles: true })));
}
function render(project = p) { flushSync(() => root.render(<main style={{ padding: 16, maxWidth: 700 }}><ProjectMaterials project={project} /></main>)); }
function reset(project = p) {
  flushSync(() => root.render(null));
  resetFactoryForTests({ version: 1, projects: [project, b], scripts: [{ id: "script-a", title: "Selected", body: "Do not alter", updatedAt: date, projectId: p.id }] });
  render(project);
}
const materials = (id = p.id) => currentFactory().projects.find(item => item.id === id)?.materials ?? [];
function drop(files: File[]) {
  const dataTransfer = new DataTransfer(); files.forEach(file => dataTransfer.items.add(file));
  flushSync(() => query("[data-material-drop]").dispatchEvent(new DragEvent("drop", { dataTransfer, bubbles: true, cancelable: true })));
}
async function errorFile(files: File[], key: string) {
  const count = materials().length; drop(files);
  await until(() => document.querySelector(`[data-material-error="${key}"]`) && query("[data-material-drop]").getAttribute("aria-busy") === "false", key);
  assert(materials().length === count, `${key} atomic failure`);
}
function delayed() {
  const file = new File(["late"], "late.txt"); let release!: (buffer: ArrayBuffer) => void;
  const promise = new Promise<ArrayBuffer>(resolve => { release = resolve; });
  Object.defineProperty(file, "arrayBuffer", { value: () => promise });
  return { file, release: () => release(new TextEncoder().encode("late result").buffer) };
}
(window as unknown as { materialsProbe: () => Promise<unknown> }).materialsProbe = async () => {
  reset();
  assert(query("[data-material-count]").textContent === "", "empty count stays quiet");
  assert(!document.body.textContent?.includes("UTF-8") && !document.querySelector("select"), "no permanent limits or role form");
  assert(query("[data-material-dropzone]").getBoundingClientRect().height >= 90, "visible file drop target");
  assert(!document.querySelector('[data-action="toggle-materials"]'), "materials always visible without collapse controls");
  const entries = query(".project-materials-entry-actions"), buttons = [...entries.querySelectorAll<HTMLButtonElement>("button")];
  assert(buttons.length === 3 && buttons.every(button => button.querySelector("svg")), "all three add entries have leading icons");
  const bounds = buttons.map(button => button.getBoundingClientRect());
  assert(Math.max(...bounds.map(rect => rect.top)) - Math.min(...bounds.map(rect => rect.top)) < 1, "three entries stay in one row");
  assert(Math.max(...bounds.map(rect => rect.width)) - Math.min(...bounds.map(rect => rect.width)) < 1 && Math.abs(bounds.at(-1)!.right - entries.getBoundingClientRect().right) < 1, "equal entries fill the row");
  const drag = new DataTransfer(); drag.items.add(new File(["test"], "test.txt"));
  flushSync(() => query("[data-material-drop]").dispatchEvent(new DragEvent("dragenter", { dataTransfer: drag, bubbles: true, cancelable: true })));
  await until(() => query("[data-project-materials]").classList.contains("is-dragging"), "drag highlights the whole material panel");
  let picker = false; query<HTMLInputElement>('input[type="file"]').addEventListener("click", event => { picker = true; event.preventDefault(); });
  click("upload-material"); assert(picker, "upload button opens file picker");
  click("paste-material");
  assert(!document.querySelector("[data-material-dropzone]"), "text paste hides the file drop zone");
  assert(document.querySelectorAll("[data-material-form] textarea").length === 1 && !document.querySelector("[data-material-form] input") && !document.querySelector("[data-material-form] select"), "text paste needs one field only");
  click("save-material"); assert(document.querySelector('[data-material-error="empty"]'), "empty content error");
  input("[data-material-form] textarea", "Pasted facts\nSecond line"); click("save-material");
  assert(materials().length === 1 && materials()[0].title === "Pasted facts" && document.querySelector(".project-materials-file-icon svg") && !document.querySelector("[data-material-preview]"), "auto-named material icon card appears immediately");
  click("preview-material"); assert(query("[data-material-preview]").textContent?.includes("Pasted facts"), "card opens preview");
  click("edit-material"); input("[data-material-form] textarea", "Edited notes"); click("save-material");
  assert(materials()[0].text === "Edited notes", "single field edits saved");
  click("remove-material"); assert(!materials().length && !document.querySelector("[data-material-id]"), "explicit remove only item");
  assert(currentFactory().scripts[0].body === "Do not alter" && currentFactory().projects[0].scriptId === "script-a", "selected script untouched");
  drop([new File(["name,value\nA,1"], "table.csv")]); await until(() => materials().length === 1, "successful drop");
  assert(materials()[0].kind === "file" && materials()[0].text.includes("A,1"), "extracted local text");
  const dataTransfer = new DataTransfer(); dataTransfer.items.add(new File(["# Markdown"], "note.md"));
  const pickerInput = query<HTMLInputElement>('input[type="file"]'); pickerInput.files = dataTransfer.files; flushSync(() => pickerInput.dispatchEvent(new Event("change", { bubbles: true })));
  await until(() => materials().length === 2, "picker import");
  await errorFile([new File([new Uint8Array([0xc3, 0x28])], "bad.txt")], "invalidText");
  await errorFile([new File(["binary\0data"], "nul.md")], "invalidText");
  await errorFile([new File(["x"], "notes.pdf")], "unsupported");
  await errorFile([new File(["a".repeat(20_001)], "long.txt")], "tooLong");
  await errorFile([new File(["valid"], "valid.txt"), new File([new Uint8Array(262_145)], "large.csv")], "oversize");
  const broken = new File(["x"], "broken.txt"); Object.defineProperty(broken, "arrayBuffer", { value: () => Promise.reject(new Error("fixture read error")) });
  await errorFile([broken], "readFailed");
  click("link-material"); assert(!document.querySelector("[data-material-dropzone]"), "link paste hides the file drop zone"); input('[data-material-form] input[aria-label="Link URL"]', "https://user:password@example.invalid/"); click("save-material");
  assert(document.querySelector('[data-material-error="invalidLink"]') && materials().length === 2, "invalid link rejection");
  input('[data-material-form] input[aria-label="Link URL"]', "https://example.invalid/reference"); click("save-material");
  assert(materials()[2].kind === "link" && materials()[2].role === "reference" && materials()[2].text === "" && !document.querySelector("a[href]"), "link reference-only no remote ingestion or automatic opening");
  assert(materials()[2].title === "example.invalid" && !document.querySelector('[data-material-form]'), "link automatically named without extra fields");
  await i18n.changeLanguage("zh-CN"); await until(() => document.body.textContent?.includes("上传文件"), "localized labels");
  click("link-material"); input('[data-material-form] input[aria-label="链接地址"]', "javascript:alert(1)"); click("save-material");
  assert(query('[role="alert"]').textContent === materialText("zh-CN").invalidLink, "localized error");
  await i18n.changeLanguage("en");
  reset();
  const gate = delayed(); drop([gate.file]); drop([gate.file]);
  const concurrent = createProjectMaterial({ kind: "text", title: "Concurrent", role: "fact", text: "other edit" }, "concurrent", date);
  flushSync(() => patchProject(p.id, { title: "Concurrent title", materials: [concurrent] }));
  gate.release(); await until(() => materials().length === 2, "locked import completes once against latest project");
  assert(currentFactory().projects[0].title === "Concurrent title" && materials()[0].id === "concurrent", "no stale patch spread");
  reset(); const switched = delayed(); drop([switched.file]); render(b); switched.release(); await frame(); await frame();
  assert(!materials().length && !materials(b.id).length, "project switch cancels late file completion");
  reset(); const unmounted = delayed(); drop([unmounted.file]); flushSync(() => root.render(null)); unmounted.release(); await frame(); await frame();
  assert(!materials().length, "unmount cancels late read");
  reset(); const account = delayed(); drop([account.file]); window.dispatchEvent(new Event("nexcut-account-changed")); account.release(); await frame(); await frame();
  assert(!materials().length, "account change cancels late read");
  reset(); await errorFile(Array.from({ length: 9 }, (_, i) => new File(["x"], `${i}.txt`)), "limit");
  const inherited = { ...p, inspirationId: "original", topicBrief: { sources: [{ id: "source" }] } } as ContentProject;
  reset(inherited); assert(query("[data-material-count]").textContent === "" && !document.querySelector('[data-action="remove-material"]'), "inspiration remains separate from added materials");
  assert(!network && !modelCalls, "no network/model/paid writes");
  return { network, modelCalls, localSaves, scenarios: 26 };
};
(window as unknown as { materialsScreenshot: () => void }).materialsScreenshot = () => { reset(); click("paste-material"); input("[data-material-form] textarea", "Research notes\nLocal text for this project only."); click("save-material"); click("preview-material"); };
