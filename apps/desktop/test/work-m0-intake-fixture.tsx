import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { catalogs } from "@pi-desktop/i18n";
import { LocalVideoIntake } from "../src/features/content-factory/LocalVideoIntake";
import { registerWorkVideoHandoff } from "../src/features/content-factory/WorkVideoHandoff";
import { WorkReferenceEditPrefill } from "../src/features/content-factory/WorkReferenceEditPrefill";
import { referenceSegmentsKey } from "../src/features/content-factory/WorkSegmentMappings";
import { WorkReferenceCorrespondence } from "../src/features/content-factory/WorkReferenceCorrespondence";
import { useEditChoices } from "../src/features/autoedit/EditOptions";
import { Button } from "../src/components/ui";
import { api } from "../src/lib/api";
import { ensureFactoryLoaded, currentFactory, resetFactoryForTests, useFactory } from "../src/features/content-factory/store";
import { setProfileScope } from "../src/features/content-factory/profileScope";
import { useAppStore } from "../src/stores/app-store";

window.piDesktop = { platform: "darwin", on: () => () => {}, invoke: async () => { throw new Error("Unexpected IPC"); } } as unknown as typeof window.piDesktop;
Object.assign(api, { loadNexcutFactory: async () => null, saveNexcutFactory: async () => {}, nexcutAccountStatus: async () => ({ loggedIn: true, user: { id: "account" } }) });
let uploads = 0, completes = 0;
const pendingUploads: Array<() => void> = [], requests: string[] = [];
class Upload {
  upload = { onprogress: null as null | ((event: { lengthComputable: boolean; loaded: number; total: number }) => void) };
  responseText = ""; status = 0; onload?: () => void;
  open(method: string, url: string) { if (method !== "POST" || !url.includes("/api/uploads?name=")) throw new Error("Unexpected upload endpoint"); }
  send(file: File) {
    uploads++;
    this.upload.onprogress?.({ lengthComputable: true, loaded: file.size / 2, total: file.size });
    pendingUploads.push(() => { this.status = 200; this.responseText = JSON.stringify({ upload: `assets/uploads/${uploads}-recording.mp4` }); this.onload?.(); });
  }
}
window.XMLHttpRequest = Upload as unknown as typeof XMLHttpRequest;
const preset = (id: string, rate: number, font: string, color: string) => ({ id, title: id, summary: "", tags: [], official: true, base: "default", hooks: [], effectIds: [], sampleCount: 0, cover: null,
  rhythm: { changesPerMinute: rate }, jianying: { captionFont: font }, caption: { value: { font, color, stroke: { width: 2 } } } });
const presets = [preset("slow-serif", 5, "宋体", "#ffffff"), preset("fast-sans", 30, "黑体", "#ffff00")];
window.fetch = async (input, init) => {
  const url = String(input); requests.push(`${init?.method ?? "GET"} ${url}`);
  if (init?.method && init.method !== "GET") throw new Error("No paid request or preset mutation is allowed");
  if (url.endsWith("/api/presets")) return new Response(JSON.stringify(presets));
  const chosen = presets.find(item => url.endsWith(`/api/presets/${item.id}`));
  if (chosen) return new Response(JSON.stringify(chosen));
  if (url.includes("/inspirations/ref")) return new Response(JSON.stringify({ ok: true, data: { inspiration: { id: "ref", title: "Reference", breakdownStatus: "ready", breakdown: { visual: { avgShotSec: 2, cuts: 5, subtitleStyle: "黄色黑体描边", notes: [] } } } } }));
  throw new Error("Unexpected request " + url);
};
await i18n.use(initReactI18next).init({ lng: "en", resources: { en: { translation: catalogs.en } }, interpolation: { escapeValue: false } });
await ensureFactoryLoaded(); resetFactoryForTests({ version: 1, projects: [], scripts: [] });
setProfileScope("account", "profile", "profile");
useAppStore.setState({ page: "inspiration" });
registerWorkVideoHandoff();
const script = "A result first.\n\nEvidence explains it.";
const segments = [{ role: "Hook", summary: "Lead with a result", start: 0, end: 2 }, { role: "Evidence", summary: "Prove the claim", start: 2, end: 12 }];
function App() {
  const factory = useFactory();
  const edit = useEditChoices({ preset: "slow-serif" });
  const [changed, setChanged] = useState(false);
  const project = { id: "preview", title: "preview", createdAt: "now", reference: { inspirationId: "ref", mode: "structure" as const } };
  return <main style={{width:"100%",maxWidth:900,margin:"auto",padding:12}}>
    <LocalVideoIntake onComplete={() => completes++} />
    <output data-work-count>{factory.state.projects.length}</output>
    <WorkReferenceEditPrefill project={project} edit={edit} />
    <output data-selected-preset>{edit.choices.preset}</output>
    <Button data-action="explicit-preset" onClick={() => edit.change({ preset: "slow-serif" })}>My edit choice</Button>
    <WorkReferenceCorrespondence script={changed ? script + " Changed" : script} referenceId="ref" segments={segments}
      output={{ script, referenceId: "ref", referenceSegmentsKey: referenceSegmentsKey(segments), segmentMappings: [{ paragraphIndex: 0, referenceSegmentIndex: 0, reason: "Result before detail" }, { paragraphIndex: 1, referenceSegmentIndex: 1, reason: "Evidence follows" }] }} />
    <Button data-action="edit-body" onClick={() => setChanged(true)}>Edit body</Button>
  </main>;
}
flushSync(() => createRoot(document.getElementById("root")!).render(<App />));
const wait = (ms = 120) => new Promise(resolve => setTimeout(resolve, ms));
const check = (value: unknown, message: string) => { if (!value) throw new Error(message); };
const click = async (selector: string) => { const node = document.querySelector<HTMLButtonElement>(selector); check(node, "Missing " + selector); node!.click(); await wait(); };
const drop = (file: File) => { const data = new DataTransfer(); data.items.add(file); document.querySelector("[data-local-video-intake]")!.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: data })); };
(window as unknown as { probe: () => Promise<unknown> }).probe = async () => {
  await wait(500);
  check(uploads === 0 && currentFactory().projects.length === 0, "Mount is inert");
  const button = document.querySelector<HTMLButtonElement>('[data-action="intake-select-video"]')!;
  check(!button.disabled && document.querySelector('input[type="file"]')?.getAttribute("aria-label") === "Choose my recorded video", "Visible accessible chooser");
  drop(new File(["bad"], "note.txt", { type: "text/plain" })); await wait();
  check(uploads === 0 && document.querySelector('[role="alert"]')?.textContent?.includes("video file"), "Invalid drop never uploads");
  const file = new File(["video bytes"], "My recording.mp4", { type: "video/mp4" });
  const data = new DataTransfer(); data.items.add(file);
  const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
  input.files = data.files; input.dispatchEvent(new Event("change", { bubbles: true }));
  drop(file); await wait();
  check(uploads === 1 && button.disabled, "File and concurrent drop share one admission");
  check(document.querySelector('progress')?.getAttribute("value") === "0.5", "Actual upload progress is shown");
  pendingUploads.shift()!(); await wait(350);
  check(currentFactory().projects.length === 1 && completes === 1, "Shared upload registry creates one work");
  check(currentFactory().projects[0].presenterMode === "recorded" && currentFactory().projects[0].activeStage === "presenter", "Handoff lands in recording workspace");
  check(currentFactory().scripts[0].body === "" && !currentFactory().projects[0].autoEdit, "No fake transcript or paid auto-edit");
  check(document.querySelector('[data-selected-preset]')?.textContent === "slow-serif", "Reference read does not overwrite explicit edits");
  await click('[data-action="apply-reference-edit"]');
  check(document.querySelector('[data-selected-preset]')?.textContent === "fast-sans", "Explicit reference action applies actual supported preset");
  await click('[data-action="explicit-preset"]'); await wait();
  check(document.querySelector('[data-selected-preset]')?.textContent === "slow-serif", "Later user choice wins");
  const detail = document.querySelector<HTMLDetailsElement>('[data-reference-correspondence]')!; detail.open = true;
  check(detail.textContent?.includes("Result before detail") && detail.textContent?.includes("Evidence follows"), "Exact mappings are visible");
  await click('[data-action="edit-body"]');
  check(!detail.textContent?.includes("Result before detail") && detail.textContent?.includes("old correspondence no longer applies"), "Manual body edit invalidates stale map");
  await click('[data-action="show-structure-guide"]');
  check(detail.textContent?.includes("not a model judgement") && detail.querySelectorAll("blockquote").length === 2, "Deterministic guide honestly labels proportional mapping");
  drop(file); await wait(); check(uploads === 2, "Second deliberate upload admitted");
  setProfileScope("account", "other-profile", "profile"); pendingUploads.shift()!(); await wait(250);
  check(currentFactory().projects.length === 1, "Profile switch invalidates pending upload before work creation");
  check(requests.every(value => value.startsWith("GET ")), "No paid call or shared preset mutation");
  return { chooser: true, drop: true, validation: true, oneUpload: true, registryHandoff: true, profileFence: true, realPreset: true, exactCorrespondence: true, honestGuide: true };
};
