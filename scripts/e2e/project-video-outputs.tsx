import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { useProjectProgress } from "../../apps/desktop/src/features/content-factory/projectProgress";
import { ProjectVideoOutputs } from "../../apps/desktop/src/features/content-factory/ProjectVideoOutputs";
import { GenerationOverlay, generationFlowStyle } from "../../apps/desktop/src/components/GenerationOverlay";
import { DEFAULT_EDIT_CHOICES } from "../../apps/desktop/src/features/autoedit/EditOptions";
import { factoryText } from "../../apps/desktop/src/features/content-factory/text";
import { resetFactoryForTests } from "../../apps/desktop/src/features/content-factory/store";
import { clearPolledCache } from "../../apps/desktop/src/features/content-factory/shared";
import type { ProjectProgress } from "../../apps/desktop/src/features/content-factory/projectProgress";
import type { ContentProject, ScriptDraft } from "../../apps/desktop/src/features/content-factory/store";
import "../../apps/desktop/src/features/content-factory/content-factory.css";

declare const __VIDEO_BASE64__: string;
const bytes = Uint8Array.from(atob(__VIDEO_BASE64__), value => value.charCodeAt(0));
const presenterUrl = URL.createObjectURL(new Blob([bytes], { type: "video/webm" }));
const finalUrl = URL.createObjectURL(new Blob([bytes], { type: "video/webm" }));
const brokenUrl = URL.createObjectURL(new Blob([new Uint8Array([1, 2, 3])], { type: "video/webm" }));
const requests: string[] = [], opened: string[] = [];
const nativePlay = HTMLMediaElement.prototype.play;
let playCalls = 0;
HTMLMediaElement.prototype.play = function() { playCalls++; return nativePlay.call(this); };
window.open = ((url: string) => { opened.push(url); return null; }) as typeof window.open;
window.piDesktop = { platform: "darwin", on() { return () => {}; }, async invoke(channel: string) {
  if (channel === "pi-desktop/nexcut/account/status") return { ok: true, data: { loggedIn: true, billing: true, user: { id: "fixture" } } };
  if (channel === "pi-desktop/nexcut/factory/load") return { ok: true, data: null };
  if (channel === "pi-desktop/nexcut/factory/save") return { ok: true, data: null };
  if (channel === "pi-desktop/nexcut/styles/list") return { ok: true, data: [] };
  throw new Error(`Forbidden IPC ${channel}`);
} } as unknown as typeof window.piDesktop;
window.fetch = (async (url: RequestInfo | URL, init: RequestInit = {}) => {
  const path = String(url).replace("http://127.0.0.1:47321", "");
  requests.push(`${init.method ?? "GET"} ${path}`);
  if (init.method && init.method !== "GET") throw new Error("Paid/network writes forbidden");
  if (path === "/api/effects") return Response.json([]);
  if (path === "/api/cloud/content/avatars") return new Response(JSON.stringify({ ok: true, data: { items: [] } }));
  if (path === "/api/presets" || path === "/api/material-folders" || path === "/api/hooks") return new Response("[]");
  if (path === "/api/cloud/content/presenter/jobs/presenter") return new Response(JSON.stringify({ ok: true, data: { jobId: "presenter", status: pageMode === "generating" ? "processing" : "completed", progress: pageMode === "generating" ? 34 : 100, videoUrl: pageMode === "generating" ? null : presenterUrl } }));
  if (path === "/api/jobs/edit") return new Response(JSON.stringify({ ...job, status: pageMode === "done" ? "done" : "running", video: pageMode === "done" ? finalUrl : null }));
  throw new Error(`Unexpected read ${path}`);
}) as typeof fetch;
await i18n.use(initReactI18next).init({ lng: "zh-CN", resources: { "zh-CN": { translation: {} }, en: { translation: {} } } });
const tx = factoryText("zh-CN");
const project: ContentProject = { id: "video-project", title: "两阶段视频输出", topic: "两阶段视频输出", createdAt: "2026-11-27", scriptId: "script", presenterJobId: "presenter", editJobId: "edit" };
const script: ScriptDraft = { id: "script", title: "示例", body: "本地测试文案。", mode: "ai", projectId: project.id, updatedAt: "2026-11-27" };
const job = { id: "edit", title: project.title, style: "fixture", status: "running" as const, progress: 0.62, stage: "render", updatedAt: 1, sceneCount: 1, duration: 1, thumb: null, video: null, drafts: [] };
const base: ProjectProgress = { stages: { inspiration: "done", script: "done", presenter: "missing", edit: "missing" }, presenterProgress: null, presenterError: null, presenterVideo: null, presenterCover: null, edit: null, finalVideo: null, thumb: null, error: null };
let pageMode = "generating";
const root = createRoot(document.getElementById("root")!);
function PageFixture({ value }: { value: ContentProject }) {
  const [version] = useState(0);
  const progress = useProjectProgress(value, script, true);
  return <main style={{ display: "flex", minWidth: 0, width: "100%", height: "100vh" }} data-fixture={version}><div className="cf-output-column"><ProjectVideoOutputs project={value} progress={progress} choices={DEFAULT_EDIT_CHOICES} tx={tx} /></div></main>;
}
function output(progress: ProjectProgress, value = project) { flushSync(() => root.render(<main style={{ maxWidth: 420, padding: 16 }}><ProjectVideoOutputs project={value} progress={progress} choices={DEFAULT_EDIT_CHOICES} tx={tx} /></main>)); }
function assert(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
async function until(check: () => unknown, message: string) { const end = Date.now() + 6000; while (!check()) { if (Date.now() > end) throw new Error(`Timeout ${message}`); await new Promise(resolve => requestAnimationFrame(resolve)); } }
const panel = (kind: string) => document.querySelector<HTMLElement>(`[data-output="${kind}"]`)!;
const overlay = (kind: string) => panel(kind).querySelector<HTMLElement>("[data-generation-state]")!;
Object.assign(window, {
  async videoOutputsProbe() {
    output(base);
    assert(document.querySelectorAll("[data-output]").length === 2 && !document.querySelector(".cf-generation-flow"), "two idle panels without perpetual motion");
    const generating = { ...base, stages: { ...base.stages, presenter: "running" as const }, presenterProgress: 34 };
    output(generating);
    assert(overlay("presenter").getAttribute("aria-busy") === "true" && panel("presenter").textContent?.includes("34%") && !panel("edit").querySelector(".cf-generation-flow"), "presenter motion and exact progress belong only to presenter");
    assert([...document.querySelectorAll(".cf-generation-flow")].every(node => node.getAttribute("aria-hidden") === "true"), "decorative flow hidden from accessibility tree");
    const handoff = { ...base, stages: { ...base.stages, presenter: "done" as const }, presenterVideo: presenterUrl };
    output(handoff, { ...project, editJobId: undefined, editChoices: DEFAULT_EDIT_CHOICES });
    assert(panel("edit").textContent?.includes(tx.preparingEdit) && overlay("edit").getAttribute("aria-busy") === "true", "automatic handoff uses only the lower pending surface");
    output({ ...generating, presenterProgress: Number.NaN });
    assert(!panel("presenter").textContent?.includes("%"), "unknown progress is not invented");
    const ready = { ...base, stages: { ...base.stages, presenter: "done" as const }, presenterVideo: presenterUrl };
    output(ready, { ...project, editJobId: undefined, editHandoffError: "unsupported" });
    const first = panel("presenter").querySelector<HTMLVideoElement>("video")!;
    assert(overlay("presenter").dataset.generationState === "loading" && first.parentElement!.inert, "undecoded video stays hidden/inert");
    first.dispatchEvent(new Event("loadedmetadata"));
    assert(overlay("presenter").dataset.generationState === "loading", "metadata alone cannot reveal a video");
    await until(() => overlay("presenter").dataset.generationState === "ready", "actual local video decoded");
    assert(first.videoWidth === 160 && first.videoHeight === 240 && first.paused && !first.autoplay && first.controls && !first.parentElement!.inert, "decoded original video is playable without autoplay");
    panel("presenter").querySelector<HTMLButtonElement>("[data-action=download-presenter]")!.click();
    assert(opened[0] === presenterUrl, "presenter download uses exact original source");
    const editing = { ...ready, stages: { ...ready.stages, edit: "running" as const }, edit: job };
    output(editing);
    assert(panel("presenter").querySelector("video") === first && overlay("presenter").dataset.generationState === "ready", "editing does not remount or hide presenter");
    assert(panel("edit").textContent?.includes("62%") && overlay("edit").dataset.generationState === "loading", "editing has its own exact progress and flow");
    const edited = { ...editing, stages: { ...editing.stages, edit: "done" as const }, finalVideo: finalUrl, edit: { ...job, status: "done" as const, video: finalUrl } };
    output(edited);
    await until(() => overlay("edit").dataset.generationState === "ready", "separate edited source decoded");
    const final = panel("edit").querySelector<HTMLVideoElement>("video")!;
    assert(first.src !== final.src && first.controls && final.controls && playCalls === 0, "both sources independent; no implicit playback");
    await first.play(); first.pause(); await final.play(); final.pause();
    assert(playCalls === 2, "both real local videos can be played explicitly");
    output({ ...editing, stages: { ...editing.stages, edit: "failed" as const }, edit: { ...job, status: "failed", error: "Controlled editing failure" } });
    assert(!panel("edit").querySelector(".cf-generation-flow") && panel("edit").querySelector('[role="alert"]')?.textContent === "Controlled editing failure", "edit failure stops flow and exposes alert");
    assert(overlay("presenter").dataset.generationState === "ready" && panel("edit").textContent?.includes(tx.retryEdit), "presenter remains available and original edit retry remains reachable");
    output({ ...base, stages: { ...base.stages, presenter: "failed" }, presenterError: "Controlled presenter failure" });
    assert(!document.querySelector(".cf-generation-flow") && panel("presenter").querySelector('[role="alert"]')?.textContent === "Controlled presenter failure", "presenter failure belongs to upper panel only");
    const renderOverlay = (src: string) => flushSync(() => root.render(<div style={{ width: 320, height: 200 }}><GenerationOverlay seed="replacement" pending={false} mediaSrc={src} label="Loading" failureLabel="Decode failed"><video key={src} src={src} preload="auto" controls /></GenerationOverlay></div>));
    renderOverlay(presenterUrl); await until(() => document.querySelector("[data-generation-state=ready]"), "first replacement source decoded");
    const old = document.querySelector("video")!;
    renderOverlay(brokenUrl); old.dispatchEvent(new Event("loadeddata"));
    assert(!document.querySelector("[data-generation-state=ready]"), "old detached loadeddata cannot reveal replacement");
    await until(() => document.querySelector("[data-generation-state=failed]"), "corrupt media failure");
    assert(!document.querySelector(".cf-generation-flow") && document.querySelector('[role="alert"]')?.textContent === "Decode failed", "decode failure stops all motion");
    renderOverlay(finalUrl); await until(() => document.querySelector("[data-generation-state=ready]"), "valid replacement recovers");
    // Control only the timeout edge; no real wait and no fabricated decode-success event.
    const nativeTimeout = window.setTimeout.bind(window), nativeClear = window.clearTimeout.bind(window);
    const deadlines: { id: number; expire: () => void }[] = [], cleared: number[] = [];
    window.setTimeout = ((callback: TimerHandler, delay?: number, ...args: unknown[]) => {
      const id = nativeTimeout(callback, delay, ...args);
      if (delay === 20000 && typeof callback === "function") deadlines.push({ id, expire: () => callback() });
      return id;
    }) as typeof window.setTimeout;
    window.clearTimeout = (id?: number) => { if (id !== undefined) cleared.push(id); nativeClear(id); };
    try {
      flushSync(() => root.render(<div><GenerationOverlay seed="timeout" pending={false} mediaSrc="unresolved" label="Loading" failureLabel="Decode timed out" /></div>));
      assert(deadlines.length > 0 && document.querySelector("[data-generation-state=loading]"), "decoder deadline is bounded while result unresolved");
      flushSync(() => deadlines.at(-1)!.expire());
      assert(document.querySelector('[role="alert"]')?.textContent === "Decode timed out" && !document.querySelector(".cf-generation-flow"), "timeout settles as unavailable, never as a fake completed frame");
      flushSync(() => root.render(<div><GenerationOverlay seed="cancel" pending={false} mediaSrc="pending-unmount" label="Loading" failureLabel="Failed" /></div>));
      const last = deadlines.at(-1)!;
      flushSync(() => root.render(null));
      assert(cleared.includes(last.id), "unmount releases outstanding decode deadline");
    } finally { window.setTimeout = nativeTimeout; window.clearTimeout = nativeClear; }
    assert(JSON.stringify(generationFlowStyle("seed")) === JSON.stringify(generationFlowStyle("seed")) && JSON.stringify(generationFlowStyle("seed")) !== JSON.stringify(generationFlowStyle("other")), "stable independent flow seeds");
    assert(requests.every(value => value.startsWith("GET")), "view/play never triggers generation or upload");
    return { independent: true, realDecode: true, playable: true, failure: true, replacement: true, noPaidWork: true };
  },
  async videoOutputPage(mode: string, theme: string) {
    pageMode = mode; document.documentElement.dataset.theme = theme; clearPolledCache();
    const value = { ...project, presenterStatus: mode === "generating" ? "processing" : "completed", presenterVideo: mode === "generating" ? undefined : presenterUrl, editStatus: mode === "done" ? "done" : mode === "editing" ? "running" : undefined, editVideo: mode === "done" ? finalUrl : undefined, editJobId: mode === "generating" ? undefined : "edit" };
    resetFactoryForTests({ version: 1, scripts: [script], projects: [value] });
    flushSync(() => root.render(<PageFixture key={`${mode}-${theme}`} value={value} />));
    await until(() => document.querySelectorAll("[data-output]").length === 2, "actual video output components");
    if (mode !== "generating") await until(() => overlay("presenter").dataset.generationState === "ready", "page presenter decode");
    if (mode === "done") await until(() => overlay("edit").dataset.generationState === "ready", "page edit decode");
    assert(!requests.some(value => value.startsWith("POST") && !/^POST \/api\/cloud\/content\/(presenter|scripts)\/quote$/.test(value) && value !== "POST /api/jobs/quote"), "opening project performs no paid work");
  },
});
