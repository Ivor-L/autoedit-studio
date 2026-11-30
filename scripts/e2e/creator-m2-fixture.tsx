import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { catalogs } from "@pi-desktop/i18n";
import { WorkArtifactCards } from "../../apps/desktop/src/features/creator/WorkArtifactCards";
import { ChatEditProposal } from "../../apps/desktop/src/features/creator/ChatEditProposal";
import { SlotSessionProvider } from "../../apps/desktop/src/plugins/renderer-slots/use-slots";
import { useConfiguredQuote, quotedLabel } from "../../apps/desktop/src/features/creator/useConfiguredQuote";
import { api } from "../../apps/desktop/src/lib/api";
import { useAppStore } from "../../apps/desktop/src/stores/app-store";
import { ensureFactoryLoaded, currentFactory, flushFactory, upsertProject } from "../../apps/desktop/src/features/content-factory/store";
import { scopeCreatorJobs, rememberCreatorJob } from "../../apps/desktop/src/features/creator/jobStatus";
import { createCreatorJobObserver, readCreatorStatus } from "../../apps/desktop/src/features/creator/jobObserver";
import { openCreatorNoticeTarget } from "../../apps/desktop/src/features/creator/jobRoutes";
import { AutoeditNav } from "../../apps/desktop/src/features/autoedit/AutoeditNav";
import { EditPage } from "../../apps/desktop/src/features/autoedit/AutoeditPages";
import { ScriptEditor } from "../../apps/desktop/src/features/content-factory/ScriptEditor";
import { factoryText } from "../../apps/desktop/src/features/content-factory/text";
import { upsertScript } from "../../apps/desktop/src/features/content-factory/store";
import { Button } from "../../apps/desktop/src/components/ui";
import { ACCOUNT_EVENT } from "../../apps/desktop/src/features/autoedit/AutoeditAccount";
import type { UiMessage } from "@pi-desktop/shared";
import "../../apps/desktop/src/features/content-factory/content-factory.css";
import "../../apps/desktop/src/features/creator/creator.css";

declare const __VIDEO_BASE64__: string;
const bytes = Uint8Array.from(atob(__VIDEO_BASE64__), value => value.charCodeAt(0));
const video = URL.createObjectURL(new Blob([bytes], { type: "video/webm" }));
const errors: string[] = [], calls: { path: string; method: string; body?: Record<string, unknown> }[] = [];
window.addEventListener("error", event => errors.push(event.message));
window.addEventListener("unhandledrejection", event => errors.push(String(event.reason)));
let user = "account", failSave = false, writes = 0, failQuote = false, version = 0;
let holdQuote = false, releaseQuote: (() => void) | null = null;
const notices: Parameters<typeof openCreatorNoticeTarget>[] = [];
const base = { title: "Local final cut", style: "preset", status: "done", progress: 1, stage: "", updatedAt: 1, sceneCount: 0, duration: 20, thumb: null, video, drafts: [], scenes: [] };
let editStatus = "running";
let holdScript = false, releaseScript: (() => void) | null = null, scriptRequests = 0;
Object.assign(api, {
  loadNexcutFactory: async () => null,
  saveNexcutFactory: async () => { if (failSave) throw new Error("Controlled disk failure"); writes++; },
  nexcutAccountStatus: async () => ({ loggedIn: !!user, billing: true, user: user ? { id: user, name: "Creator" } : null, balance: 100 }),
  dismissCreatorNotification: async () => {},
});
window.fetch = (async (url: RequestInfo | URL, init: RequestInit = {}) => {
  const path = new URL(String(url)).pathname, method = init.method ?? "GET", body = init.body ? JSON.parse(String(init.body)) : undefined;
  calls.push({ path, method, body });
  if (path.endsWith("/quote")) {
    if (holdQuote) await new Promise<void>(resolve => { releaseQuote = resolve; });
    if (failQuote) return Response.json({ error: "Controlled estimate outage" }, { status: 503 });
    return Response.json({ totalCredits: body?.output === "video" ? 7 : Number(body?.versions ?? 1) * 3, requiredCredits: 20, estimateOnly: true, sufficient: true, excludes: ["model_usage", "ai_images"] });
  }
  if (path.endsWith("/scripts/capabilities")) return Response.json({ ok: true, data: { outputFormats: [], materials: true } });
  if (path.endsWith("/scripts/generate")) {
    scriptRequests++; const held = holdScript;
    if (held) await new Promise<void>(resolve => { releaseScript = resolve; });
    return Response.json({ ok: true, data: { versions: [{ title: held ? "Stale generation" : "Fresh generation", script: held ? "Old result" : "New result" }] } });
  }
  if (path.endsWith("/presenter/jobs/presenter")) return Response.json({ ok: true, data: { jobId: "presenter", status: "completed", videoUrl: video } });
  if (path === "/api/effects") return Response.json([]);
  if (path === "/api/uploads/from-url") return Response.json({ upload: "upload" });
  if (path === "/api/presets") return Response.json([{ id: "preset", title: "Fixture preset", hooks: [], tags: [] }]);
  if (path === "/api/jobs" && method === "POST") return Response.json({ ...base, id: "submitted", status: "queued" });
  if (path === "/api/jobs") return Response.json([{ ...base, id: "local" }]);
  if (path === "/api/jobs/observed") return Response.json({ ...base, id: "observed", status: editStatus });
  if (path === "/api/jobs/local") return Response.json({ ...base, id: "local" });
  if (path === "/api/jobs/submitted") return Response.json({ ...base, id: "submitted", status: "queued" });
  if (path.includes("calendar") || path.includes("automation")) return Response.json({ ok: true, data: { items: [] } });
  throw new Error(`Unexpected fixture request ${method} ${path}`);
}) as typeof fetch;
await i18n.use(initReactI18next).init({ lng: "en", resources: { en: { translation: catalogs.en }, "zh-CN": { translation: catalogs["zh-CN"] } }, interpolation: { escapeValue: false } });
useAppStore.setState({ sessions: [{ id: "chat", source: "desktop", title: "Creator discussion" } as never], activeSessionId: "chat", page: "chat" });
await ensureFactoryLoaded(); scopeCreatorJobs("account");
const script = { id: "script-reply", role: "assistant", status: "complete", content: '```nexcut-script\n{"title":"A useful story","script":"A complete script for a creator. Keep the user in control."}\n```' } as UiMessage;
const presenter = { id: "presenter-reply", role: "tool", toolStatus: "success", toolName: "plugin_autoedit_studio_autoedit_engine_get_presenter", toolResult: { job_id: "presenter" } } as UiMessage;
const proposal = { id: "edit-proposal", role: "assistant", status: "complete", content: '```nexcut-edit\n{"presenterJobId":"presenter","title":"My confirmed cut","durationSeconds":20}\n```' } as UiMessage;
const root = createRoot(document.getElementById("root")!);
let mode = "cards", quoteVersions = 1, now = Date.now();
const observer = createCreatorJobObserver("account", { read: readCreatorStatus, now: () => now,
  notify: async notice => { notices.push([notice.accountId, notice.id, notice.target]); }, onError: (_kind, error) => { errors.push(String(error)); } });
function QuoteProbe() {
  const result = useConfiguredQuote("/api/cloud/content/scripts/quote", { versions: quoteVersions });
  return <div data-quote-probe><Button onClick={() => { quoteVersions++; render(); }}>Change versions</Button><span data-quote-value>{result.quote ? quotedLabel("Generate", result.quote, i18n.language) : result.error ? "Unavailable" : "Waiting"}</span></div>;
}
function Surface() {
  return <div className="m2-fixture"><aside><AutoeditNav page={mode === "edit" ? "edit" : "chat"} onNavigate={() => {}} /></aside><main>
    {mode === "cards" ? <><h1>{i18n.language.startsWith("zh") ? "对话产物与作品" : "Conversation to Work"}</h1><WorkArtifactCards message={script} sessionId="chat" /><WorkArtifactCards message={presenter} sessionId="chat" /><SlotSessionProvider sessionId="chat"><ChatEditProposal message={proposal} /></SlotSessionProvider></>
      : mode === "quote" ? <QuoteProbe /> : mode === "script" ? <ScriptEditor draft={{ id: "refresh-script", title: "Refresh", body: "", updatedAt: "now" }} topic="A creator topic" styleNames={[]} tx={factoryText(i18n.language)} /> : <EditPage key={version} />}
  </main></div>;
}
function render() { flushSync(() => root.render(<Surface />)); }
const until = async (predicate: () => unknown, note: string) => { const end = Date.now() + 6000; while (!predicate()) { if (Date.now() > end) throw new Error(`Timeout: ${note}`); await new Promise(requestAnimationFrame); } };
const check = (value: unknown, note: string) => { if (!value) throw new Error(note); };
const click = (selector: string) => { const node = document.querySelector<HTMLButtonElement>(selector); if (!node) throw new Error(`Missing ${selector}: ${document.body.innerText.slice(0, 2500)}`); node.click(); };
const drain = async () => { for (let i = 0; i < 6; i++) { observer.tick(); await until(() => !observer.pending(), "observer settled"); } };
render();
Object.assign(window, {
  m2: {
    async probe() {
      await until(() => document.querySelectorAll('[data-action="save-work"]').length === 2, "artifact cards");
      check(currentFactory().projects.length === 0 && writes === 0, "rendering must not create a Work");
      failSave = true; click('[data-work-artifact="script"] [data-action="save-work"]');
      await until(() => document.querySelector(".creator-error"), "save failure visible");
      check(!document.querySelector('[data-work-artifact="script"]')?.textContent?.includes("Open Work"), "failure is not saved");
      failSave = false; click('[data-work-artifact="script"] [data-action="save-work"]');
      await until(() => document.querySelector('[data-work-artifact="script"]')?.textContent?.includes("Open Work"), "acknowledged save retry");
      check(currentFactory().projects.length === 1, "save retries deduplicate");
      click('[data-work-artifact="presenter"] [data-action="save-work"]');
      await until(() => document.querySelector('[data-work-artifact="presenter"]')?.textContent?.includes("Open Work"), "presenter save");
      await drain(); await until(() => document.querySelector<HTMLVideoElement>('.work-artifact-video')?.videoWidth, "authoritative media decode");
      const confirm = () => document.querySelector<HTMLButtonElement>('[data-action="confirm-chat-edit"]');
      await until(() => confirm() && !confirm()!.disabled, "configured edit quote");
      check(confirm()!.textContent?.includes("3"), "initial configured quote");
      const output = [...document.querySelectorAll<HTMLButtonElement>('[data-chat-edit-proposal] .settings-segment button')].find(node => node.textContent?.trim() === "Video");
      check(output, "shared output option"); output!.click();
      await until(() => confirm()?.textContent?.includes("7"), "quote follows shared output");
      confirm()!.click(); confirm()?.click();
      await until(() => !!currentFactory().projects.find(project => project.editJobId === "submitted"), "confirmed edit saved");
      check(calls.filter(call => call.path === "/api/jobs" && call.method === "POST").length === 1, "one explicit submit");
      check(calls.find(call => call.path === "/api/jobs" && call.method === "POST")?.body?.output === "video", "shared serializer selected output");
      await flushFactory();
      mode = "quote"; render(); await until(() => document.querySelector('[data-quote-value]')?.textContent?.includes("3"), "quote loaded");
      holdQuote = true; click('[data-quote-probe] button');
      check(!document.querySelector('[data-quote-value]')?.textContent?.includes("3"), "old quote hidden synchronously");
      await until(() => releaseQuote, "pending quote");
      user = "other"; window.dispatchEvent(new Event(ACCOUNT_EVENT)); releaseQuote!(); holdQuote = false; releaseQuote = null;
      await until(() => document.querySelector('[data-quote-value]')?.textContent?.includes("6"), "new account quote");
      failQuote = true; click('[data-quote-probe] button');
      await until(() => document.querySelector('[data-quote-value]')?.textContent === "Unavailable", "outage truthful");
      failQuote = false; user = "account"; window.dispatchEvent(new Event(ACCOUNT_EVENT));
      upsertProject({ id: "observed-work", title: "Observed Work", createdAt: "now", artifactAccountId: "account", editJobId: "observed", editStatus: "running" });
      rememberCreatorJob("account", { kind: "edit", id: "observed", title: "Observed Work", target: { kind: "work", projectId: "observed-work" }, initialStatus: "running" });
      await drain(); editStatus = "done"; now += 5000; await drain();
      check(notices.length === 0, "background editing completion is silent");
      check(!document.querySelector(".creator-nav-unread"), "editing completion does not create unread attention");
      mode = "edit"; version++; render();
      await until(() => document.querySelector(".autoedit-job"), "local task card loaded");
      check(!document.querySelector('[data-action="save-edit-work"],.autoedit-job-credits'), "task grid omits save-to-work and spent-credit rows");
      check(!currentFactory().projects.some(project => project.editJobId === "local"), "viewing local tasks never creates a Work");
      openCreatorNoticeTarget("account", "route-fixture", { kind: "edit", jobId: "local" });
      await until(() => document.querySelector(".autoedit-job-detail"), "exact task detail opens");
      check(document.querySelector("h1")?.textContent === "Local final cut", "correct task opened");
      mode = "script"; upsertScript({ id: "refresh-script", title: "Refresh", body: "", updatedAt: "now" }); render();
      window.dispatchEvent(new Event(ACCOUNT_EVENT));
      holdScript = true; click('[data-action="generate-script"]');
      await until(() => releaseScript, "script request pending");
      window.dispatchEvent(new Event(ACCOUNT_EVENT));
      await until(() => !document.querySelector<HTMLButtonElement>('[data-action="generate-script"]')?.disabled, "same-account refresh unlocks editor");
      holdScript = false; releaseScript!(); releaseScript = null;
      click('[data-action="generate-script"]');
      await until(() => document.querySelector('[data-script-options]')?.textContent?.includes("Fresh generation"), "subsequent explicit generation works");
      check(!document.querySelector('[data-script-options]')?.textContent?.includes("Stale generation") && scriptRequests === 2, "stale result rejected without automatic replay");
      mode = "cards"; render();
      check(errors.length === 0, errors.join("\n"));
      return { projects: currentFactory().projects.length, writes, submissions: calls.filter(call => call.path === "/api/jobs" && call.method === "POST").length, notices: notices.length, errors };
    },
    async show(language: string) { await i18n.changeLanguage(language); mode = "cards"; render(); await until(() => document.querySelector('[data-work-artifact="script"]'), "cards visible"); },
    state: () => ({ errors, calls, notices, projects: currentFactory().projects.length }),
  },
});
