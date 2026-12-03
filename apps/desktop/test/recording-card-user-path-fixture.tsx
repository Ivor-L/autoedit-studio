import React from "react";
import { createRoot } from "react-dom/client";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { IPC, type Result } from "@pi-desktop/shared";
import { Textarea } from "../src/components/ui";
import { RecordingTranscriptionCard } from "../src/features/content-factory/RecordingTranscriptionCard";
import { WorkRecordingObserver } from "../src/features/content-factory/WorkRecordingObserver";
import { loadProfiles, activeCreatorProfile } from "../src/features/content-factory/profileStore";
import { baselineProfile, type CreatorProfile } from "../src/features/content-factory/profiles";
import { setProfileScope } from "../src/features/content-factory/profileScope";
import { currentFactory, ensureFactoryLoaded, flushFactory, upsertProject, upsertScript, useFactory, type FactoryState } from "../src/features/content-factory/store";
import type { RecordingTranscript } from "../src/features/content-factory/recordingTranscription";
import "../src/styles/tokens.css";
import "../src/styles/base.css";
import "../src/styles/ui-kit.css";
import "../src/features/content-factory/work-workspace.css";

type Status = RecordingTranscript["status"];
type WireRequest = { id: string; path: string; method: string; body?: string };
type Admission = { projectId: string; operationId: string; upload: string };
const check: (value: unknown, message: string) => asserts value = (value, message) => { if (!value) throw new Error(message); };
const root = createRoot(document.getElementById("root")!);
const i18n = createInstance();
await i18n.init({ lng: "en", resources: { en: { translation: {} }, "zh-CN": { translation: {} } } });
let durable: FactoryState = { version: 1, projects: [], scripts: [] };
let workId = "", quoteMode: "ok" | "unavailable" | "insufficient" = "ok", admission: Status | "lost-ack" = "queued";
let receipt: Status = "completed", holdSave = false, holdRead = false;
let releaseSave: (() => void) | undefined, releaseRead: (() => void) | undefined;
const calls: WireRequest[] = [], admissions: Admission[] = [], ordering: string[] = [];
let ownerProfile: CreatorProfile = { ...baselineProfile("Owner", "Useful facts"), id: "profile", revision: 1, createdAt: "2026-12-01", updatedAt: "2026-12-01" };
const transcript = "These are the actual spoken words, not a storyboard or generated plan.";
const project = () => currentFactory().projects.find(item => item.id === workId)!;
const script = () => currentFactory().scripts.find(item => item.id === project().scriptId)!;
const posts = () => calls.filter(item => item.path === "/api/recordings/transcriptions" && item.method === "POST");
const quoteCalls = () => calls.filter(item => item.path === "/api/recordings/quote");
const reads = () => calls.filter(item => item.path.startsWith("/api/recordings/transcriptions/") && item.method === "GET");
const wait = async (fn: () => unknown, message: string) => {
  const end = performance.now() + 8000;
  while (!fn()) { if (performance.now() > end) throw new Error("Timed out: " + message); await new Promise(resolve => setTimeout(resolve, 10)); }
};
const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
const button = () => document.querySelector<HTMLButtonElement>('[data-action="transcribe-recording"]');
const click = async (selector: string) => {
  await wait(() => { const node = document.querySelector<HTMLButtonElement>(selector); return node && !node.disabled; }, selector);
  document.querySelector<HTMLButtonElement>(selector)!.click();
};
const confirm = () => click('[data-action="transcribe-recording"]');
const wireReply = (body: unknown, status = 200) => ({ status, body: JSON.stringify(body), contentType: "application/json" });
async function invoke(channel: string, ...args: unknown[]): Promise<unknown> {
  if (channel === IPC.invoke.nexcutFactoryLoad) return structuredClone(durable);
  if (channel === IPC.invoke.nexcutFactorySave) {
    const document = structuredClone(args[0]) as FactoryState;
    if (holdSave) await new Promise<void>(resolve => { releaseSave = resolve; });
    durable = document;
    ordering.push("durable:" + (document.projects.find(item => item.id === workId)?.recordedVideo?.transcriptionOperationId ?? "none"));
    return undefined;
  }
  if (channel === IPC.invoke.nexcutAccountStatus) return { loggedIn: true, user: { id: "owner" } };
  if (channel === IPC.invoke.nexcutEngineCancel) return undefined;
  check(channel === IPC.invoke.nexcutEngineRequest, "Unexpected IPC: " + channel);
  const request = args[0] as WireRequest;
  check(typeof request.id === "string" && request.id.length >= 16, "Real bridge request identifier");
  calls.push(structuredClone(request));
  const url = new URL(request.path, "http://fixture"), path = url.pathname;
  if (path === "/api/cloud/content/profiles") return wireReply({ ok: true, data: { profiles: [ownerProfile], defaultProfileId: "profile" } });
  if (path === "/api/cloud/content/profiles/profile" && request.method === "PATCH") {
    const body = JSON.parse(request.body!); check(body.expectedRevision === ownerProfile.revision, "Measured rate saves with current revision");
    ownerProfile = { ...ownerProfile, ...body.input, memory: [], revision: ownerProfile.revision + 1 };
    return wireReply({ ok: true, data: { profile: ownerProfile } });
  }
  const upload = project().recordedVideo!.upload;
  if (request.path === "/api/recordings/quote" && request.method === "POST") {
    check(JSON.parse(request.body!).upload === upload, "Quote is for this recording");
    if (quoteMode === "unavailable") return wireReply({ error: "Quote service temporarily unavailable; recording is safe." }, 503);
    return wireReply({ upload, execution: "cloud", durationSeconds: 28, maxDurationSeconds: 300, credits: 2, sufficient: quoteMode !== "insufficient" });
  }
  if (request.path === "/api/recordings/transcriptions" && request.method === "POST") {
    const body = JSON.parse(request.body!) as { upload: string; operationId: string; confirmed: boolean };
    const saved = durable.projects.find(item => item.id === workId)?.recordedVideo;
    check(body.confirmed === true && body.upload === upload && body.operationId.length >= 16, "Explicit confirmed and idempotent admission");
    check(saved?.transcriptionOperationId === body.operationId && saved.scriptAtSubmit === project().recordedVideo!.scriptAtSubmit, "Durable operation and script baseline BEFORE POST");
    const previous = admissions.find(item => item.projectId === workId);
    check(!previous || previous.operationId === body.operationId, "Explicit recovery must reuse the original operation");
    admissions.push({ projectId: workId, operationId: body.operationId, upload }); ordering.push("post:" + body.operationId);
    if (admission === "lost-ack") return wireReply({ error: "Acknowledgement lost. Check the original operation explicitly." }, 503);
    return wireReply({ id: "asr-" + workId, upload, status: admission, provenance: { kind: "asr", jobId: "asr-" + workId, upload } });
  }
  check(request.path === "/api/recordings/transcriptions/asr-" + workId && request.method === "GET", "Exact receipt-only GET, no editing or paid fallback: " + request.path);
  if (holdRead) await new Promise<void>(resolve => { releaseRead = resolve; });
  ordering.push("get:" + workId);
  return wireReply({ id: "asr-" + workId, upload, durationSeconds: 28, status: receipt, ...(receipt === "completed" ? { text: transcript } : {}), provenance: { kind: "asr", jobId: "asr-" + workId, upload } });
}
// Mock only the external preload boundary, leaving api, engine-client, service and store real.
window.piDesktop = {
  invoke: async <T,>(channel: string, ...args: unknown[]): Promise<Result<T>> => ({ ok: true, data: await invoke(channel, ...args) as T }),
  on: () => () => {}, channels: IPC, platform: "darwin", engineBridge: true,
};
window.fetch = async () => { throw new Error("Unexpected HTTP: all engine traffic must use real IPC wiring"); };
setProfileScope("owner", "profile", "profile");
await ensureFactoryLoaded();
await loadProfiles();
function Fixture() {
  const { state } = useFactory(), value = state.projects.find(item => item.id === workId);
  if (!value) return null;
  const draft = state.scripts.find(item => item.id === value.scriptId)!;
  return <main style={{ maxWidth: 860, margin: "24px auto", padding: 16 }}>
    <h1>{i18n.language.startsWith("zh") ? "本人录制原片" : "My original recording"}</h1>
    <RecordingTranscriptionCard project={value} accountId="owner" />
    <WorkRecordingObserver project={value} />
    <Textarea aria-label={i18n.language.startsWith("zh") ? "本人文案" : "My script"} value={draft.body} onChange={event => upsertScript({ ...draft, body: event.target.value })} />
    <output data-asr-candidate>{draft.versions?.at(-1)?.script ?? ""}</output>
  </main>;
}
const render = () => root.render(<I18nextProvider i18n={i18n}><Fixture /></I18nextProvider>);
async function mount(id: string, mode: typeof quoteMode = "ok") {
  root.render(null); await wait(() => !document.querySelector("main"), "Unmount prior Work");
  await flushFactory();
  workId = id; quoteMode = mode; admission = "queued"; receipt = "completed"; holdSave = holdRead = false;
  upsertScript({ id: id + "-script", projectId: id, title: "My recording", body: "", updatedAt: "2026-12-01" });
  upsertProject({ id, title: "My original recording", accountId: "owner", profileId: "profile", scriptId: id + "-script", createdAt: "2026-12-01", presenterMode: "recorded", recordedVideo: { upload: "assets/uploads/" + id + ".mp4", name: id + ".mp4", accountId: "owner" } });
  await flushFactory(); render();
  await wait(() => document.querySelector("[data-recording-transcription]"), "Actual transcription card mounted");
  if (mode === "unavailable") await wait(() => document.querySelector('[role="alert"]'), "Visible quote failure");
  else await wait(() => document.querySelector("[data-recording-transcription] small"), "Quote rendered");
}
function edit(value: string) {
  const node = document.querySelector<HTMLTextAreaElement>("textarea")!;
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(node, value);
  node.dispatchEvent(new Event("input", { bubbles: true }));
}
async function completed() {
  await wait(() => project().recordedVideo?.transcriptImported && button()?.textContent?.includes("imported"), "Real observer imported ASR");
  check(script().versions?.at(-1)?.script === transcript, "ASR candidate is visible in actual store");
  check(project().steps?.some(item => item.stage === "script" && item.status === "done" && item.outputRef === "asr-" + workId), "Imported script has receipt provenance");
  await flushFactory();
  check(durable.projects.find(item => item.id === workId)?.recordedVideo?.transcriptImported, "Completed ASR import is durable");
}
let quietPosts = 0, quietReads = 0, quietCase = "";
const probe = {
  async success() {
    await mount("success"); const before = posts().length;
    await frame();
    check(posts().length === before && !project().recordedVideo?.transcriptionOperationId, "Quote/render does not submit or admit work");
    holdSave = true; await confirm();
    await wait(() => releaseSave, "Admission write is waiting at IPC");
    check(posts().length === before, "POST is blocked until actual save acknowledgement");
    button()!.click(); // A rapid second click must not admit a second task.
    holdSave = false; releaseSave!(); releaseSave = undefined;
    await completed();
    check(posts().length === before + 1 && script().body === transcript && script().mode === "own", "One confirmation, one ASR import into own script");
    check(!activeCreatorProfile()?.defaults.charsPerSecond, "ASR alone never changes profile rate");
    await click('[data-action="confirm-speaking-rate"]');
    await wait(() => activeCreatorProfile()?.defaults.charsPerSecond === project().recordedVideo?.measuredCharsPerSecond, "Explicit rate confirmation updates the profile");
    const operation = project().recordedVideo!.transcriptionOperationId!;
    check(ordering.indexOf("durable:" + operation) < ordering.indexOf("post:" + operation) && ordering.indexOf("post:" + operation) < ordering.indexOf("get:success"), "Durable -> POST -> GET ordering");
    return { operation, body: script().body, posts: posts().length - before };
  },
  async concurrentEdit() {
    await mount("edited"); holdRead = true; const before = posts().length;
    await confirm(); await wait(() => releaseRead, "Receipt GET paused at external edge");
    edit("My manual correction must survive.");
    await wait(() => script().body === "My manual correction must survive.", "User edit reached real store");
    holdRead = false; releaseRead!(); releaseRead = undefined;
    await completed();
    check(script().body === "My manual correction must survive." && script().versions?.length === 1, "Manual body preserved and real ASR retained once as candidate");
    check(document.querySelector("[data-asr-candidate]")?.textContent === transcript && posts().length === before + 1, "Candidate visible; no extra paid admission");
  },
  async terminal(status: "failed" | "needs_confirmation" | "lost-ack" | "observed-failed" | "observed-needs_confirmation") {
    await mount(status);
    const observed = status.startsWith("observed-"), terminalStatus = observed ? status.slice(9) as "failed" | "needs_confirmation" : status as "failed" | "needs_confirmation" | "lost-ack";
    admission = observed ? "queued" : terminalStatus;
    if (observed) receipt = terminalStatus as "failed" | "needs_confirmation";
    const before = posts().length; await confirm();
    await wait(() => terminalStatus === "lost-ack" ? document.querySelector('[role="alert"]')?.textContent?.includes("Acknowledgement lost") : project().recordedVideo?.transcriptionStatus === terminalStatus, "Visible failure/uncertainty");
    await wait(() => button() && !button()!.disabled, "Explicit recovery remains usable");
    check(posts().length === before + 1 && !project().recordedVideo?.transcriptImported && script().body === "", "Terminal receipt preserves original recording/script");
    check(document.querySelector(terminalStatus === "needs_confirmation" ? '[role="status"]' : '[role="alert"]'), "Recovery reason is visible");
    await flushFactory();
    root.render(null); await wait(() => !document.querySelector("main"), "Reload Work surface"); render();
    await wait(() => button() && !button()!.disabled, "Recovery after reopening");
    quietPosts = posts().length; quietReads = reads().length; quietCase = status;
    return { status, operation: project().recordedVideo!.transcriptionOperationId };
  },
  quiet() {
    check(posts().length === quietPosts, "No background paid retry after terminal receipt/reopen/20s: " + quietCase);
    check(reads().length === quietReads, "Terminal/uncertain receipt does not background-reconcile: " + quietCase);
  },
  async recover() {
    admission = "queued"; receipt = "completed";
    await confirm(); await completed();
    check(posts().length === quietPosts + 1 && script().body === transcript, "Only explicit recovery replays original operation then imports real ASR");
    check(new Set(admissions.filter(item => item.projectId === workId).map(item => item.operationId)).size === 1, "Recovery never creates a second billing operation");
  },
  async quoteFailure() {
    await mount("quote-error", "unavailable");
    check(button()?.disabled && posts().filter(item => JSON.parse(item.body!).upload.includes("quote-error")).length === 0, "Quote error blocks paid submission");
    const retry = document.querySelector<HTMLButtonElement>('[data-action="refresh-recording-quote"]');
    check(retry && !retry.disabled, "Transient quote failure needs an explicit usable refresh action");
    quoteMode = "ok"; await click('[data-action="refresh-recording-quote"]');
    await wait(() => button() && !button()!.disabled, "Quote refresh restores confirmation without remount");
    check(!document.querySelector('[role="alert"]'), "Successful refresh clears stale visible error");
    await confirm(); await completed();
  },
  async insufficientQuote() {
    await mount("insufficient", "insufficient"); const before = posts().length;
    check(button()?.disabled, "Insufficient quote blocks paid admission");
    quoteMode = "ok"; await click('[data-action="refresh-recording-quote"]');
    await wait(() => button() && !button()!.disabled, "Refresh sees topped-up balance");
    check(posts().length === before, "Refreshing affordability never submits");
  },
  async screenshot(language: string) {
    await mount("screenshot"); await i18n.changeLanguage(language); render(); await frame();
    check(button()?.textContent?.includes(language.startsWith("zh") ? "确认仅转写" : "Confirm transcription only"), "Localized actual card");
    check(document.querySelector('[data-action="refresh-recording-quote"]')?.textContent?.includes(language.startsWith("zh") ? "刷新转写报价" : "Refresh transcription quote"), "Localized explicit quote recovery");
    return { language, quote: document.querySelector("[data-recording-transcription] small")?.textContent };
  },
  result: () => ({ scenarios: 10, quotes: quoteCalls().length, posts: posts().length, receiptReads: reads().length, operations: new Set(admissions.map(item => item.operationId)).size, realNetwork: false }),
};
declare global { interface Window { recordingProbe: typeof probe } }
window.recordingProbe = probe;
