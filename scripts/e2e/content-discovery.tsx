// Real discovery components + DTO client in an isolated renderer. Every network/IPC edge is synthetic.
import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { Button } from "../../apps/desktop/src/components/ui";
import { DirectionCompatibilityFixture as DiscoveryWorkspace, type DiscoveryView } from "./direction-compatibility-fixture";
import { discovery, type ContentDirectionInput, type DirectionState, type DiscoveryJob, type TopicBatch, type TopicBrief } from "../../apps/desktop/src/features/content-factory/discovery";
import { discoveryJobKey } from "../../apps/desktop/src/features/content-factory/useDiscoveryJob";
import { discoveryText } from "../../apps/desktop/src/features/content-factory/discoveryText";
import { collectLocalTopics, latestLocalTopicJob } from "../../apps/desktop/src/features/content-factory/localTopics";
import { localTopicsText } from "../../apps/desktop/src/features/content-factory/localTopicsText";
import { useAppStore } from "../../apps/desktop/src/stores/app-store";
import "../../apps/desktop/src/features/content-factory/content-factory.css";

type Json = Record<string, any>;
const base: ContentDirectionInput = { name: "Bakery operations", identity: "Baker", audience: "Local shop owners", platform: "抖音", valueProposition: "Practical cases", goal: "Trust", format: "Shop footage", resources: "Real shop", boundaries: "No investment advice", pillars: ["Repeat customers"], keywords: ["repeat customers"] };
const radar = { keywords: ["existing keyword"], creators: [{ id: "keep", name: "Keep me", platform: "抖音", accountRef: "real-id", enabled: false }], platforms: ["抖音"], schedule: "weekly@0@09:00" };
const brief: TopicBrief = { version: 1, recommendationId: "rec-1", batchId: "batch-1", directionId: "dir-1", directionRevision: 1, title: "Why regulars return", angle: "Compare two real loyalty offers", audience: base.audience, goal: base.goal, format: base.format, platform: base.platform, reason: "Uses your shop experience for a concrete owner decision", outline: ["Show the decision", "Compare actual offers"], missingEvidence: ["Your own repeat-customer records"], sources: [{ id: "source-1", title: "Original shop report", platform: "抖音", author: "A real synthetic author", summary: "Only the source title is available", evidence: "title_only", sourceUrl: "https://example.invalid/source" }], createdAt: "2026-11-25T08:00:00Z" };
const initialBatch: TopicBatch = { id: "batch-1", directionId: "dir-1", directionRevision: 1, createdAt: brief.createdAt, sourceCount: 3, stale: false, items: [{ id: "rec-1", brief, feedback: "none" }] };
let directionState: DirectionState, batch: TopicBatch | null, accountId = "account-a", status = 0, quoteStatus = 0, saveStatus = 0, jobHold = false, runStatus = 0;
let interruptAcceptance = false, contextStatus = 0;
let prompts: Json[] = [], createdSessions: Json[] = [], sessionMessages: Record<string, Json[]> = {};
const admitted = new Map<string, string>();
let requests: { path: string; method: string; body?: Json }[] = [], created: TopicBrief[] = [], jobs: Record<string, DiscoveryJob> = {}, mounted = 0, createCalls = 0, manualClicks = 0;
const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value));
function reset(confirmed = false, cached = false) {
  localStorage.clear(); admitted.clear(); interruptAcceptance = false; requests = []; created = []; jobs = {}; createCalls = 0; manualClicks = 0;
  contextStatus = 0; prompts = []; createdSessions = []; sessionMessages = {};
  useAppStore.setState({ workspace: { path: "/fixture-work" } as never, runningSessions: {}, activeSessionId: null, sessions: [], providers: [], providerModels: {}, recentModels: [] });
  status = quoteStatus = saveStatus = runStatus = 0; jobHold = false; accountId = "account-a";
  directionState = { direction: confirmed ? { ...clone(base), id: "dir-1", revision: 2, updatedAt: "2026-11-25" } : null, suggestedProfile: clone(base), radarConfig: clone(radar) };
  batch = cached ? clone(initialBatch) : null;
}
reset();
window.piDesktop = {
  platform: "darwin", on() { return () => {}; },
  async invoke(channel: string, payload?: unknown) {
    if (channel === "pi-desktop/session/create") { const session = { id: `topic-session-${createdSessions.length + 1}`, projectPath: "/fixture-work" }; createdSessions.push(payload as Json); return { ok: true, data: { session } }; }
    if (channel === "pi-desktop/agent/prompt") { prompts.push(payload as Json); return { ok: true, data: { accepted: true } }; }
    if (channel === "pi-desktop/session/get") { const id = (payload as Json).id; return { ok: true, data: { session: { id, projectPath: "/fixture-work", messages: sessionMessages[id] ?? [] } } }; }
    if (channel === "pi-desktop/nexcut/account/status") return { ok: true, data: { loggedIn: true, billing: true, user: { id: accountId, name: "Fixture" }, balance: 50 } };
    if (channel === "pi-desktop/nexcut/styles/list") return { ok: true, data: [{ name: "Distilled", distilled: true }, { name: "Raw samples", distilled: false }] };
    if (channel === "pi-desktop/nexcut/styles/read") return { ok: true, data: { name: "Distilled", profile: { cognitiveFramework: "x".repeat(3000), writingDna: "Concise rules", rawCorpus: "DO NOT SEND" } } };
    return { ok: false, error: { code: "UNEXPECTED", message: channel } };
  },
} as unknown as typeof window.piDesktop;
const reply = (code: number, data: unknown) => new Response(JSON.stringify(code < 400 ? { ok: true, data } : { detail: { code: code === 422 ? "NO_ELIGIBLE_SOURCES" : "FIXTURE", message: code === 409 ? "Revision conflict" : "Fixture rejection" } }), { status: code, headers: { "Content-Type": "application/json" } });
window.fetch = (async (url: RequestInfo | URL, init: RequestInit = {}) => {
  const path = String(url).split("/api/cloud/content")[1];
  if (!path) throw new Error(`Forbidden real network: ${url}`);
  const method = init.method ?? "GET", body = typeof init.body === "string" ? JSON.parse(init.body) as Json : undefined;
  requests.push({ path, method, body });
  if (path.startsWith("/automation")) throw new Error("Removed automation must not make background requests");

  if (path === "/direction") {
    if (status) return reply(status, null);
    if (method === "PUT") {
      if (saveStatus) return reply(saveStatus, null);
      const input = body!.input as ContentDirectionInput;
      directionState = { ...directionState, direction: { ...input, id: "dir-1", revision: (directionState.direction?.revision ?? 0) + 1, updatedAt: "2026-11-25" },
        radarConfig: body!.applyRadarKeywords ? { ...directionState.radarConfig, keywords: [...new Set([...directionState.radarConfig.keywords, ...input.keywords])] } : directionState.radarConfig };
    }
    return reply(200, directionState);
  }
  if (path === "/topics/recommend/context") {
    if (contextStatus) return reply(contextStatus, null);
    return reply(200, { contextId: `ctx-${requests.length}`, kind: "topic_recommend", expiresAt: "2099-11-25T08:00:00Z", directionId: "dir-1", directionRevision: 2, limit: body!.limit, direction: clone(base), sources: clone(brief.sources), excludeTopics: [], feedbackGuidance: [], profileContext: null, publishedSeries: [] });
  }
  if (path === "/topics/recommend/import") {
    const jobId = `local-import-${requests.length}`;
    jobs[jobId] = { jobId, kind: "topic_recommend", status: "completed", credits: 0, stale: false, result: { batch: clone(initialBatch) } };
    batch = clone(initialBatch);
    return reply(200, jobs[jobId]);
  }
  if (path.endsWith("/quote")) {
    if (quoteStatus) return reply(quoteStatus, null);
    return reply(200, { quoteId: `quote-${requests.length}`, totalCredits: 7, balance: 50, expiresAt: "2099-11-25T08:00:00Z", modelKey: "fixture-model" });
  }
  if (path.endsWith("/run")) {
    if (runStatus) return reply(runStatus, null);
    const kind = path.includes("plan") ? "direction_plan" : "topic_recommend";
    const admissionKey = `${body!.quoteId}:${body!.idempotencyKey}`;
    const prior = admitted.get(admissionKey);
    const jobId = prior || `${kind}-${requests.length}`;
    if (!prior) { admitted.set(admissionKey, jobId); jobs[jobId] = { jobId, kind, status: "queued", credits: 7, stale: false, result: {} }; }
    if (interruptAcceptance) { interruptAcceptance = false; throw new TypeError("Synthetic response interrupted after admission"); }
    return reply(200, jobs[jobId]);
  }
  if (path.startsWith("/discovery/jobs/")) {
    const jobId = decodeURIComponent(path.split("/").at(-1)!);
    if (!jobs[jobId]) return reply(404, null);
    if (!jobHold) {
      jobs[jobId] = { ...jobs[jobId], status: "completed", result: jobs[jobId].kind === "direction_plan" ? { plan: { ...base, name: "Generated plan", keywords: ["new keyword", "existing keyword"] } } : { batch: clone(initialBatch) } };
      if (jobs[jobId].kind === "topic_recommend") batch = jobs[jobId].result.batch!;
    }
    return reply(200, jobs[jobId]);
  }
  if (path === "/inspirations/source-1") return reply(200, { inspiration: { id: "source-1", title: "Original shop report", sourceType: "keyword", platform: "抖音", body: "Actual collected post copy", transcript: "Actual collected spoken transcript", mediaType: "video" } });
  if (path === "/topics/batches/latest") return reply(200, { batch });
  if (path.endsWith("/feedback")) {
    const item = batch!.items[0]; item.feedback = body!.state;
    return reply(200, { item });
  }
  throw new Error(`Unexpected fixture route: ${method} ${path}`);
}) as typeof window.fetch;
await i18n.use(initReactI18next).init({ lng: "en", fallbackLng: "en", resources: { en: { translation: {} } }, interpolation: { escapeValue: false } });
const root = createRoot(document.getElementById("root")!);
function Fixture() {
  const [view, setView] = useState<DiscoveryView>("projects");
  const [existing, setExisting] = useState<{ title: string; angle: string }[]>([]);
  return <div style={{ padding: 20 }}><DiscoveryWorkspace view={view} onViewChange={setView} onOpenRadar={() => setView("radar")} existingTopics={existing}
    onCreateTopic={async (value) => {
      createCalls += 1; await pause(60);
      if (!created.some((old) => old.recommendationId === value.recommendationId)) created.push(value);
      setExisting(created.map(({ title, angle }) => ({ title, angle })));
      await discovery.feedback(value.recommendationId, "selected");
    }}>
    {view === "projects" ? <div data-manual-projects><h2>Manual projects</h2><Button data-action="manual-project" onClick={() => { manualClicks += 1; }}>Manual create</Button></div> : <div data-radar>Radar source management</div>}
  </DiscoveryWorkspace></div>;
}
function mount() { flushSync(() => root.render(<Fixture key={++mounted} />)); }
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
function assert(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
async function until(predicate: () => unknown, message: string, timeout = 6000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) { if (predicate()) return; await pause(20); }
  throw new Error(`Timed out: ${message}; text=${document.body.textContent?.slice(-1500)}`);
}
const find = (selector: string) => document.querySelector<HTMLElement>(selector);
const action = (name: string) => { const node = find(`[data-action="${name}"]`); assert(node, `Missing action: ${name}`); flushSync(() => node.click()); };
const text = () => document.documentElement.textContent ?? "";
const editorOpen = () => find("[data-direction-editor]") && !find("[data-direction-editor]")!.hidden;
function button(label: string, scope: ParentNode = document) { const node = [...scope.querySelectorAll<HTMLButtonElement>("button")].find((value) => value.textContent?.trim() === label); assert(node, `Missing button: ${label}`); return node; }
const click = (node: HTMLElement) => flushSync(() => node.click());
function type(field: string, value: string) {
  const node = document.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[data-direction-field="${field}"]`)!;
  assert(node, `Missing field: ${field}`);
  const proto = node instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(node, value);
  flushSync(() => node.dispatchEvent(new Event("input", { bubbles: true })));
}
const count = (path: string) => requests.filter((item) => item.path === path).length;
const runs = () => requests.filter((item) => item.path.endsWith("/run")).length;
const tx = discoveryText("en"), lt = localTopicsText("en");
const reports: string[] = [];
(window as unknown as { discoveryProbe: () => Promise<unknown> }).discoveryProbe = async () => {
  directionState.suggestedProfile = {};
  mount();
  await until(() => find('[data-action="edit-direction"]:not(:disabled)'), "initial setup ready");
  assert(!editorOpen() && !find('[role="dialog"]'), "first visit never forces setup");
  const settings = find(".cf-workspace-actions")!;
  assert(settings.contains(find('[data-action="edit-direction"]')) && find('[data-action="edit-direction"] svg'), "preferences keep visible settings icon");
  assert(!find('[data-action="toggle-automation-details"]') && !find('[data-automation-panel]') && count("/automation") === 0, "automation removed without background loading");
  assert(find('[data-manual-projects]') && !find(".cf-workspace-preferences"), "manual content has no inline settings rows");
  action("edit-direction");
  assert(editorOpen() && [...document.querySelectorAll('[data-direction-editor] input')].filter(node => (node as HTMLElement).getClientRects().length).length === 1, "one visible first input");
  assert(!find('[data-direction-context]')!.hasAttribute("open") && !find('[data-direction-advanced]')!.hasAttribute("open"), "details collapsed");
  assert(!text().includes(tx.required), "no validation before input");
  type("name", "Practical AI tools"); action("save-direction");
  await until(() => find('[data-direction-context]')!.hasAttribute("open") && document.activeElement?.getAttribute("data-direction-field") === "identity", "missing context revealed and focused");
  assert(requests.every(item => item.method === "GET"), "missing context cannot write or run");
  type("identity", "Designer"); type("audience", "Beginners"); type("platform", "小红书");
  action("close-direction");
  assert(document.activeElement === find('[data-action="edit-direction"]'), "close restores settings trigger focus");
  action("edit-direction");
  assert((find('[data-direction-field="name"]') as HTMLInputElement).value === "Practical AI tools", "close preserves topic draft");
  const lastAction = find('[data-action="save-direction"]')!; lastAction.focus();
  lastAction.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true }));
  assert(find('[role="dialog"]')!.contains(document.activeElement), "keyboard focus stays in dialog");
  action("close-direction");
  reset(); mount(); await until(() => find('[data-action="edit-direction"]:not(:disabled)'), "prefill ready");
  assert(!editorOpen(), "prefill does not auto-open setup");
  action("edit-direction");
  assert((find('[data-direction-field="identity"]') as HTMLInputElement).value === "Baker", "creator prefill");
  assert(find("[data-manual-projects]") && document.querySelectorAll('[role="tablist"]').length === 1, "manual accessible and one tab set");
  assert(!text().includes("Raw samples"), "styles only distilled");
  assert(runs() === 0 && requests.every((item) => item.method === "GET"), "onboarding reads are free");
  action("close-direction"); action("manual-project"); assert(manualClicks === 1 && !editorOpen(), "skip leaves manual usable");
  mount(); await until(() => find('[data-action="edit-direction"]:not(:disabled)'), "reload"); assert(!editorOpen(), "dismissal persists without saving profile");
  reports.push("onboarding-skip-prefill-manual");

  action("edit-direction"); click(find("[data-direction-advanced] summary")!); type("name", "Manual direction"); type("keywords", "one, two\nthree，one"); type("pillars", "Case, Mechanics");
  action("save-direction"); await until(() => directionState.direction && !editorOpen(), "manual save");
  const manualSave = requests.find((item) => item.method === "PUT")!.body!;
  assert(manualSave.expectedRevision === null && manualSave.applyRadarKeywords === false, "manual expected revision/explicit radar default");
  assert(manualSave.input.keywords.join("|") === "one|two|three" && manualSave.input.pillars.length === 2, "split lists");
  assert(runs() === 0 && JSON.stringify(directionState.radarConfig) === JSON.stringify(radar), "manual save has no paid/radar mutations");
  reports.push("manual-save-no-paid-radar");

  action("edit-direction"); type("name", "Unlost edits"); saveStatus = 409;
  const savesBeforeReview = requests.filter(item => item.path === "/direction" && item.method === "PUT").length;
  action("save-direction"); await until(() => find('[data-direction-change-review]'), "direction diff before saving");
  assert(requests.filter(item => item.path === "/direction" && item.method === "PUT").length === savesBeforeReview, "preview writes nothing");
  assert(find('[data-changed-field="name"]')?.textContent?.includes("Manual direction") && find('[data-changed-field="name"]')?.textContent?.includes("Unlost edits"), "before and after visible");
  click(button("Back to editing", find('[role="dialog"]')!));
  assert(requests.filter(item => item.path === "/direction" && item.method === "PUT").length === savesBeforeReview, "cancel leaves direction unchanged");
  action("save-direction"); await until(() => find('[data-action="confirm-direction-change"]'), "review reopened");
  action("confirm-direction-change");
  await until(() => text().includes(tx.conflict), "revision conflict");
  click(button("Back to editing", find('[role="dialog"]')!));
  action("close-direction"); action("edit-direction"); assert((find('[data-direction-field="name"]') as HTMLInputElement).value === "Unlost edits", "failed edits survive close/reopen");
  saveStatus = 0; reports.push("revision-conflict-retains-draft");

  action("quote-direction-plan"); await until(() => find('[data-quote-total]'), "plan quote");
  assert(find('[data-quote-total]')!.textContent === "7" && text().includes("50"), "real quote price/balance");
  assert(runs() === 0, "quote not run"); click(button(tx.cancel, find('[role="dialog"]')!));
  assert(!find("[data-quote-total]") && editorOpen() && runs() === 0, "cancel returns to editor without a run");
  action("quote-direction-plan"); await until(() => find('[data-quote-total]'), "second plan quote");
  const confirmPlan = find('[data-action="confirm-discovery"]')!;
  flushSync(() => { confirmPlan.click(); confirmPlan.click(); });
  await until(() => text().includes(tx.draft), "draft from plan");
  assert(runs() === 1 && directionState.direction!.name === "Manual direction", "plan not applied until save");
  assert((find('[data-direction-field="name"]') as HTMLInputElement).value === "Generated plan", "generated draft editable");
  click(find("[data-direction-advanced] summary")!);
  assert(text().includes("new keyword"), "radar additions available on demand");
  action("apply-direction-radar"); type("name", "Reviewed plan"); action("save-direction");
  await until(() => find('[data-direction-change-review]'), "review radar consequences");
  assert(text().includes("existing keyword") && text().includes("new keyword") && text().includes("Existing works"), "retained radar and immutable project impact visible");
  const confirmDirection = find('[data-action="confirm-direction-change"]')!;
  flushSync(() => { confirmDirection.click(); confirmDirection.click(); });
  await until(() => directionState.direction?.name === "Reviewed plan", "review save");
  const save = requests.filter((item) => item.method === "PUT").at(-1)!.body!;
  assert(save.applyRadarKeywords === true && save.expectedRevision === 1, "save explicit radar/revision");
  assert(directionState.radarConfig.keywords.join("|") === "existing keyword|new keyword" && JSON.stringify(directionState.radarConfig.creators) === JSON.stringify(radar.creators) && directionState.radarConfig.schedule === radar.schedule, "radar merge preserves sources and schedule");
  assert(!requests.some((item) => item.path.includes("/radar")), "no collection/schedule dispatch");
  reports.push("plan-quote-cancel-confirm-review-radar-merge");

  batch = clone(initialBatch); click(button(tx.recommendations)); await until(() => find('[data-topic="rec-1"]'), "cached recommendations");
  assert(runs() === 1 && text().includes(tx.stale), "cached free and stale still visible");
  assert(!find('[data-topic-batch]') && !text().includes("Sources considered:") && !text().includes("Revision:"), "batch metadata stays absent");
  const refresh = find('[data-action="generate-recommendations"]')!;
  assert(refresh.querySelector('svg') && refresh.textContent?.trim() === tx.refresh && !/[….]/.test(refresh.textContent ?? ""), "full refresh label and icon");
  click(find('[data-topic-source-link="source-1"]')!);
  await until(() => find('[data-idea-detail="source-1"]'), "exact source note");
  assert(text().includes("Actual collected spoken transcript") && text().includes("Actual collected post copy") && !find('[data-action="use-idea"]'), "read-only source body and transcript");
  click(button(tx.close, find('[role="dialog"]')!));
  const cacheReads = count("/topics/batches/latest");
  assert(!find('[data-action="save-topic"]') && !find('[data-action="topic-details"]'), "removed actions stay absent");
  action("dismiss-topic"); await until(() => find('[data-action="dismiss-no-reason"]'), "optional dismissal reason");
  assert(batch!.items[0].feedback === "none", "opening feedback writes nothing");
  action("dismiss-no-reason"); await until(() => batch!.items[0].feedback === "dismissed", "dismiss feedback");
  await until(() => !(find('[data-action="create-topic"]') as HTMLButtonElement).disabled, "feedback unlock");
  assert(count("/topics/batches/latest") === cacheReads && runs() === 1, "feedback free without refetch/model");
  const create = find('[data-action="create-topic"]')!;
  flushSync(() => { create.click(); create.click(); });
  await until(() => created.length === 1 && text().includes(tx.existing), "project created once");
  assert(createCalls === 1 && JSON.stringify(created[0]) === JSON.stringify(brief), "exact brief once");
  assert(!requests.some((item) => /script|presenter/.test(item.path)), "no script/presenter call");
  reports.push("cached-stale-sources-feedback-create-once");

  contextStatus = 503; action("generate-recommendations"); await until(() => text().includes(tx.serviceError), "503");
  contextStatus = 422; action("generate-recommendations"); await until(() => text().includes(tx.noSources), "no sources");
  assert(find('[data-topic="rec-1"]') && runs() === 1 && prompts.length === 0 && createdSessions.length === 0, "failure keeps cached work and starts no agent");
  reports.push("503-422-preserve-cache-no-agent");

  contextStatus = 0; directionState.direction!.styleName = "Distilled";
  mount(); await until(() => find('[data-action="edit-direction"]:not(:disabled)'), "remount confirmed direction");
  click(button(tx.recommendations)); await until(() => find('[data-topic="rec-1"]'), "cache reread free");
  action("generate-recommendations"); await until(() => prompts.length === 1, "local agent prompt");
  const contextBody = requests.filter((item) => item.path === "/topics/recommend/context").at(-1)!.body!;
  assert(contextBody.styleName === "Distilled" && contextBody.style.cognitiveFramework.length === 1200 && !contextBody.style.rawCorpus, "bounded local rules only");
  assert(String(prompts[0].content).includes("nexcut.creator/nexcut-topics") && !String(prompts[0].content).includes("ctx-"), "skill prompt without internal ids");
  assert(createdSessions[0].purpose === "nexcut-work-discussion", "topic session keeps the read-only Work tool policy");
  await until(() => (find('[data-action="generate-recommendations"]') as HTMLButtonElement).disabled && text().includes(lt.running), "running locks repeat");
  assert(!requests.some((item) => item.path.startsWith("/topics/recommend/") && /\/(quote|run)$/.test(item.path)), "no cloud model run or charge");
  const localJob = latestLocalTopicJob(accountId, "topic_recommend")!;
  assert(localJob?.status === "running" && localJob.sessionId === "topic-session-1", "job persisted before the prompt");
  mount(); await until(() => find('[data-action="edit-direction"]:not(:disabled)'), "restart while running");
  click(button(tx.recommendations)); await until(() => text().includes(lt.running), "restart keeps the running job");
  assert(prompts.length === 1 && createdSessions.length === 1, "restart never resends the prompt");
  reports.push("local-agent-bounded-style-durable-restart");

  sessionMessages[localJob.sessionId] = [{ id: "answer", role: "assistant", status: "complete", content: "Done.\n\n```nexcut-topics\n" + JSON.stringify({ requestId: localJob.id, items: [
    { title: "Repeat customers follow records, not discounts", angle: "For owners opening a second shop", reason: "Uses real shop records", audience: "Second-shop owners", outline: ["Show the record"], sourceIds: ["source-1"] },
    { title: "Invented source topic", angle: "No real material", reason: "x", outline: ["x"], sourceIds: [] },
  ] }) + "\n```" }];
  await collectLocalTopics(accountId);
  await until(() => count("/topics/recommend/import") === 1 && find('[data-topic="rec-1"]') && !text().includes(lt.running), "imported batch shown");
  const imported = requests.find((item) => item.path === "/topics/recommend/import")!.body!;
  assert(String(imported.contextId).startsWith("ctx-") && imported.idempotencyKey === localJob.id && imported.items.length === 1 && imported.items[0].audience === "Second-shop owners", "exact import of topics citing real material");
  await collectLocalTopics(accountId);
  assert(count("/topics/recommend/import") === 1 && latestLocalTopicJob(accountId, "topic_recommend")!.status === "completed", "collected once");
  reports.push("collect-import-once");


  click(button(tx.projects)); action("edit-direction"); action("quote-direction-plan");
  await until(() => find('[data-quote-total]'), "recoverable plan quote");
  jobHold = true; action("confirm-discovery");
  await until(() => localStorage.getItem(discoveryJobKey(accountId, "direction_plan")), "persist plan job");
  const planJobId = localStorage.getItem(discoveryJobKey(accountId, "direction_plan"))!;
  const planRuns = runs();
  mount(); await until(() => count(`/discovery/jobs/${planJobId}`) >= 2, "restart observes plan");
  jobHold = false; await until(() => jobs[planJobId].status === "completed", "plan completes after restart");
  action("edit-direction"); await until(() => text().includes(tx.draft), "recover plan draft");
  assert((find('[data-direction-field="name"]') as HTMLInputElement).value === "Generated plan" && runs() === planRuns, "plan restart is observation only");
  assert(localStorage.getItem(discoveryJobKey(accountId, "direction_plan")) === planJobId, "completed unsaved plan remains recoverable");
  action("save-direction"); await until(() => find('[data-action="confirm-direction-change"]'), "recovered plan diff");
  action("confirm-direction-change");
  await until(() => localStorage.getItem(discoveryJobKey(accountId, "direction_plan")) === null, "save consumes recovered draft");
  reports.push("plan-draft-restart-observation-until-explicit-save");

  localStorage.setItem(discoveryJobKey("account-a", "topic_recommend"), "other-account-private-job");
  const directionReads = count("/direction");
  accountId = "account-b"; window.dispatchEvent(new Event("nexcut-account-changed"));
  await until(() => count("/direction") > directionReads && find('[data-action="edit-direction"]:not(:disabled)'), "new account direction");
  click(button(tx.recommendations)); await until(() => find('[data-topic="rec-1"]'), "new account recommendations");
  assert(!requests.some((item) => item.path.endsWith("other-account-private-job")), "account-scoped job cannot leak");
  assert(localStorage.getItem(discoveryJobKey("account-a", "topic_recommend")) === "other-account-private-job", "account change preserves account A handle for later observation");
  reports.push("account-isolation");

  reset(); status = 404; mount(); await until(() => text().includes(tx.unavailable), "old server fallback");
  action("manual-project"); assert(manualClicks === 1 && find('[data-manual-projects]') && runs() === 0, "old server manual fallback");
  reset(); mount(); await until(() => find('[data-action="edit-direction"]:not(:disabled)'), "missing preferences ready");
  click(button(tx.recommendations)); await until(() => find('[data-action="discovery-edit-direction"]'), "single preference empty action");
  const emptyTopics = find("[data-topic-recommendations]")!;
  assert(!emptyTopics.textContent?.includes(tx.styleDisclosure) && !emptyTopics.textContent?.includes(tx.excludeDisclosure) && !emptyTopics.textContent?.includes(tx.feedbackHint), "no standing recommendation disclaimers");
  assert(emptyTopics.querySelectorAll(".cf-discovery-empty").length === 1 && !emptyTopics.textContent?.includes(tx.empty), "only one empty state");
  action("discovery-edit-direction"); assert(editorOpen() && runs() === 0, "empty preference action opens real editor without work"); action("close-direction");
  reset(true); mount(); await until(() => find('[data-action="edit-direction"]:not(:disabled)'), "empty confirmed direction");
  click(button(tx.recommendations)); await until(() => text().includes(tx.empty), "empty cache"); action("discovery-open-radar");
  assert(find('[data-radar]') && runs() === 0, "empty page opens radar without model");
  reports.push("old-server-empty-manual-radar");
  assert(!requests.some(item => item.path.startsWith("/automation")), "manual workspace never loads or modifies automation");
  return { scenarios: reports, requests: requests.length, noRealNetwork: true };
};
(window as unknown as { discoveryScreenshot: (mode?: string) => Promise<void> }).discoveryScreenshot = async (mode) => {
  const empty = mode === "empty" || mode === "empty-zh";
  reset(!empty, !empty); await i18n.changeLanguage(mode === "empty-zh" ? "zh-CN" : "en");
  mount(); await until(() => find('[data-action="edit-direction"]:not(:disabled)'), "screenshot direction");
  if (mode === "editor") { action("edit-direction"); await until(() => editorOpen(), "screenshot editor"); }
  else if (empty) { click(button(discoveryText(mode === "empty-zh" ? "zh-CN" : "en").recommendations)); await until(() => find(".cf-discovery-empty"), "empty screenshot"); }
  else if (mode !== "home") { click(button(tx.recommendations)); await until(() => find('[data-topic="rec-1"]'), "screenshot topics"); }
};
