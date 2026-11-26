// Real discovery components + DTO client in an isolated renderer. Every network/IPC edge is synthetic.
import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { Button } from "../../apps/desktop/src/components/ui";
import { DiscoveryWorkspace, type DiscoveryView } from "../../apps/desktop/src/features/content-factory/DiscoveryWorkspace";
import { discovery, type ContentDirectionInput, type DirectionState, type DiscoveryJob, type TopicBatch, type TopicBrief } from "../../apps/desktop/src/features/content-factory/discovery";
import { discoveryJobKey } from "../../apps/desktop/src/features/content-factory/useDiscoveryJob";
import { discoveryText } from "../../apps/desktop/src/features/content-factory/discoveryText";
import "../../apps/desktop/src/features/content-factory/content-factory.css";

type Json = Record<string, any>;
const base: ContentDirectionInput = { name: "Bakery operations", identity: "Baker", audience: "Local shop owners", platform: "抖音", valueProposition: "Practical cases", goal: "Trust", format: "Shop footage", resources: "Real shop", boundaries: "No investment advice", pillars: ["Repeat customers"], keywords: ["repeat customers"] };
const radar = { keywords: ["existing keyword"], creators: [{ id: "keep", name: "Keep me", platform: "抖音", accountRef: "real-id", enabled: false }], platforms: ["抖音"], schedule: "weekly@0@09:00" };
const brief: TopicBrief = { version: 1, recommendationId: "rec-1", batchId: "batch-1", directionId: "dir-1", directionRevision: 1, title: "Why regulars return", angle: "Compare two real loyalty offers", audience: base.audience, goal: base.goal, format: base.format, platform: base.platform, reason: "Uses your shop experience for a concrete owner decision", outline: ["Show the decision", "Compare actual offers"], missingEvidence: ["Your own repeat-customer records"], sources: [{ id: "source-1", title: "Original shop report", platform: "抖音", author: "A real synthetic author", summary: "Only the source title is available", evidence: "title_only", sourceUrl: "https://example.invalid/source" }], createdAt: "2026-11-25T08:00:00Z" };
const initialBatch: TopicBatch = { id: "batch-1", directionId: "dir-1", directionRevision: 1, createdAt: brief.createdAt, sourceCount: 3, stale: false, items: [{ id: "rec-1", brief, feedback: "none" }] };
let directionState: DirectionState, batch: TopicBatch | null, accountId = "account-a", status = 0, quoteStatus = 0, saveStatus = 0, jobHold = false, runStatus = 0;
let interruptAcceptance = false;
const admitted = new Map<string, string>();
let requests: { path: string; method: string; body?: Json }[] = [], created: TopicBrief[] = [], jobs: Record<string, DiscoveryJob> = {}, mounted = 0, createCalls = 0, manualClicks = 0;
const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value));
function reset(confirmed = false, cached = false) {
  localStorage.clear(); admitted.clear(); interruptAcceptance = false; requests = []; created = []; jobs = {}; createCalls = 0; manualClicks = 0;
  status = quoteStatus = saveStatus = runStatus = 0; jobHold = false; accountId = "account-a";
  directionState = { direction: confirmed ? { ...clone(base), id: "dir-1", revision: 2, updatedAt: "2026-11-25" } : null, suggestedProfile: clone(base), radarConfig: clone(radar) };
  batch = cached ? clone(initialBatch) : null;
}
reset();
window.piDesktop = {
  platform: "darwin", on() { return () => {}; },
  async invoke(channel: string) {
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
  if (path === "/automation") return reply(200, { config: null, usage: { dayCredits: 0, monthCredits: 0, dayRequests: 0, monthRequests: 0 }, workerAvailable: false, legacyScheduleActive: false, unreadCount: 0 });
  if (path.startsWith("/automation/notices")) return reply(200, { items: [], nextCursor: null });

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
const tx = discoveryText("en");
const reports: string[] = [];
(window as unknown as { discoveryProbe: () => Promise<unknown> }).discoveryProbe = async () => {
  mount();
  await until(() => editorOpen(), "onboarding prefilled");
  assert((find('[data-direction-field="identity"]') as HTMLInputElement).value === "Baker", "creator prefill");
  assert(find("[data-manual-projects]") && document.querySelectorAll('[role="tablist"]').length === 1, "manual accessible and one tab set");
  assert(!text().includes("Raw samples"), "styles only distilled");
  assert(runs() === 0 && requests.every((item) => item.method === "GET"), "onboarding reads are free");
  action("skip-direction"); action("manual-project"); assert(manualClicks === 1 && !editorOpen(), "skip leaves manual usable");
  mount(); await until(() => find('[data-action="edit-direction"]'), "reload"); assert(!editorOpen(), "dismissal persists without saving profile");
  reports.push("onboarding-skip-prefill-manual");

  action("edit-direction"); type("name", "Manual direction"); type("keywords", "one, two\nthree，one"); type("pillars", "Case, Mechanics");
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
  click(button(tx.close)); action("edit-direction"); assert((find('[data-direction-field="name"]') as HTMLInputElement).value === "Unlost edits", "failed edits survive close/reopen");
  saveStatus = 0; reports.push("revision-conflict-retains-draft");

  action("quote-direction-plan"); await until(() => find('[data-quote-total]'), "plan quote");
  assert(find('[data-quote-total]')!.textContent === "7" && text().includes("50"), "real quote price/balance");
  assert(runs() === 0, "quote not run"); click(button(tx.cancel, find('[role="dialog"]')!));
  assert(!find('[role="dialog"]') && runs() === 0, "cancel no run");
  action("quote-direction-plan"); await until(() => find('[data-quote-total]'), "second plan quote");
  const confirmPlan = find('[data-action="confirm-discovery"]')!;
  flushSync(() => { confirmPlan.click(); confirmPlan.click(); });
  await until(() => text().includes(tx.draft), "draft from plan");
  assert(runs() === 1 && directionState.direction!.name === "Manual direction", "plan not applied until save");
  assert((find('[data-direction-field="name"]') as HTMLInputElement).value === "Generated plan", "generated draft editable");
  assert(text().includes("new keyword"), "radar additions visible");
  action("apply-direction-radar"); type("name", "Reviewed plan"); action("save-direction");
  await until(() => find('[data-direction-change-review]'), "review radar consequences");
  assert(text().includes("existing keyword") && text().includes("new keyword") && text().includes("Existing projects"), "retained radar and immutable project impact visible");
  const confirmDirection = find('[data-action="confirm-direction-change"]')!;
  flushSync(() => { confirmDirection.click(); confirmDirection.click(); });
  await until(() => directionState.direction?.name === "Reviewed plan", "review save");
  const save = requests.filter((item) => item.method === "PUT").at(-1)!.body!;
  assert(save.applyRadarKeywords === true && save.expectedRevision === 1, "save explicit radar/revision");
  assert(directionState.radarConfig.keywords.join("|") === "existing keyword|new keyword" && JSON.stringify(directionState.radarConfig.creators) === JSON.stringify(radar.creators) && directionState.radarConfig.schedule === radar.schedule, "radar merge preserves sources and schedule");
  assert(!requests.some((item) => item.path.includes("/radar")), "no collection/schedule dispatch");
  reports.push("plan-quote-cancel-confirm-review-radar-merge");

  batch = clone(initialBatch); click(button(tx.recommendations)); await until(() => find('[data-topic="rec-1"]'), "cached recommendations");
  assert(runs() === 1 && text().includes(tx.stale) && text().includes("Sources considered: 3"), "cached free, stale and provenance");
  action("topic-details"); assert(find('[data-topic-source="source-1"]') && text().includes(tx.titleOnly) && text().includes(brief.outline[0]), "source modal exact evidence");
  click(button(tx.close, find('[role="dialog"]')!));
  const cacheReads = count("/topics/batches/latest");
  action("save-topic"); await until(() => batch!.items[0].feedback === "saved", "save feedback");
  await until(() => !(find('[data-action="dismiss-topic"]') as HTMLButtonElement).disabled, "feedback unlock");
  action("dismiss-topic"); await until(() => find('[data-action="dismiss-no-reason"]'), "optional dismissal reason");
  assert(batch!.items[0].feedback === "saved", "opening feedback writes nothing");
  action("dismiss-no-reason"); await until(() => batch!.items[0].feedback === "dismissed", "dismiss feedback");
  await until(() => !(find('[data-action="create-topic"]') as HTMLButtonElement).disabled, "feedback unlock");
  assert(count("/topics/batches/latest") === cacheReads && runs() === 1, "feedback free without refetch/model");
  const create = find('[data-action="create-topic"]')!;
  flushSync(() => { create.click(); create.click(); });
  await until(() => created.length === 1 && text().includes(tx.existing), "project created once");
  assert(createCalls === 1 && JSON.stringify(created[0]) === JSON.stringify(brief), "exact brief once");
  assert(!requests.some((item) => /script|presenter/.test(item.path)), "no script/presenter call");
  reports.push("cached-stale-sources-feedback-create-once");

  quoteStatus = 402; action("quote-recommendations"); await until(() => text().includes(tx.creditsError), "402");
  quoteStatus = 503; action("quote-recommendations"); await until(() => text().includes(tx.serviceError), "503");
  quoteStatus = 422; action("quote-recommendations"); await until(() => text().includes(tx.noSources), "no sources");
  assert(find('[data-topic="rec-1"]') && runs() === 1, "failure keeps cached work");
  reports.push("402-503-422-preserve-cache");

  quoteStatus = 0; directionState.direction!.styleName = "Distilled";
  mount(); await until(() => find('[data-action="edit-direction"]'), "remount confirmed direction");
  click(button(tx.recommendations)); await until(() => find('[data-topic="rec-1"]'), "cache reread free");
  action("quote-recommendations"); await until(() => find('[data-quote-total]'), "recommendation quote");
  assert(runs() === 1, "recommendation quote precedes run");
  const quoted = requests.filter((item) => item.path === "/topics/recommend/quote").at(-1)!.body!;
  assert(quoted.styleName === "Distilled" && quoted.style.cognitiveFramework.length === 1200 && !quoted.style.rawCorpus, "bounded local rules only");
  runStatus = 402; action("confirm-discovery"); await until(() => find('[role="dialog"]')!.textContent?.includes(tx.creditsError), "run 402");
  click(button(tx.cancel, find('[role="dialog"]')!)); runStatus = 0;
  action("quote-recommendations"); await until(() => find('[data-quote-total]'), "retry quote");
  jobHold = true; action("confirm-discovery"); await until(() => localStorage.getItem(discoveryJobKey(accountId, "topic_recommend")), "durable job handle");
  assert((find('[data-action="quote-recommendations"]') as HTMLButtonElement).disabled, "accepted job locks repeat quotes");
  const acceptedRuns = runs(); const savedJob = localStorage.getItem(discoveryJobKey(accountId, "topic_recommend"))!;
  mount(); await until(() => find('[data-action="edit-direction"]'), "restart direction");
  click(button(tx.recommendations)); await until(() => count(`/discovery/jobs/${savedJob}`) >= 2, "restart observes stored job");
  assert(runs() === acceptedRuns, "no resubmit on restart");
  jobHold = false; await until(() => localStorage.getItem(discoveryJobKey(accountId, "topic_recommend")) === null, "completed batch clears observation id");
  assert(runs() === acceptedRuns && find('[data-topic="rec-1"]'), "resume result without charge");
  reports.push("quoted-bounded-style-run-rejection-durable-resume");
  action("quote-recommendations"); await until(() => find('[data-quote-total]'), "interrupted admission quote");
  interruptAcceptance = true; action("confirm-discovery");
  await until(() => text().includes(tx.interrupted), "interrupted acceptance is recoverable");
  const interruptedBody = requests.filter(item => item.path === "/topics/recommend/run").at(-1)!.body!;
  const beforeRestart = admitted.size;
  const quoteRequests = count("/topics/recommend/quote");
  mount(); await until(() => find('[data-action="edit-direction"]'), "interrupted page reopened");
  click(button(tx.recommendations)); await until(() => find('[data-quote-total]'), "original admission request restored");
  assert(count("/topics/recommend/quote") === quoteRequests, "reopen does not create a replacement quote");
  action("confirm-discovery"); await until(() => !find('[role="dialog"]'), "original request accepted by replay");
  assert(admitted.size === beforeRestart, "replay did not create a new charged job");
  assert(JSON.stringify(requests.filter(item => item.path === "/topics/recommend/run").at(-1)!.body) === JSON.stringify(interruptedBody), "reopen preserves quote and idempotency key exactly");
  await until(() => localStorage.getItem(discoveryJobKey(accountId, "topic_recommend")) === null, "replayed job observed to completion");
  reports.push("interrupted-admission-restored-without-new-quote-or-job");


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
  await until(() => count("/direction") > directionReads && find('[data-action="edit-direction"]'), "new account direction");
  click(button(tx.recommendations)); await until(() => find('[data-topic="rec-1"]'), "new account recommendations");
  assert(!requests.some((item) => item.path.endsWith("other-account-private-job")), "account-scoped job cannot leak");
  assert(localStorage.getItem(discoveryJobKey("account-a", "topic_recommend")) === "other-account-private-job", "account change preserves account A handle for later observation");
  reports.push("account-isolation");

  reset(); status = 404; mount(); await until(() => text().includes(tx.unavailable), "old server fallback");
  action("manual-project"); assert(manualClicks === 1 && find('[data-manual-projects]') && runs() === 0, "old server manual fallback");
  reset(true); mount(); await until(() => find('[data-action="edit-direction"]'), "empty confirmed direction");
  click(button(tx.recommendations)); await until(() => text().includes(tx.empty), "empty cache"); action("discovery-open-radar");
  assert(find('[data-radar]') && runs() === 0, "empty page opens radar without model");
  reports.push("old-server-empty-manual-radar");
  return { scenarios: reports, requests: requests.length, noRealNetwork: true };
};
(window as unknown as { discoveryScreenshot: (mode?: string) => Promise<void> }).discoveryScreenshot = async (mode) => {
  reset(true, true); mount(); await until(() => find('[data-action="edit-direction"]'), "screenshot direction");
  if (mode === "editor") { action("edit-direction"); await until(() => editorOpen(), "screenshot editor"); }
  else { click(button(tx.recommendations)); await until(() => find('[data-topic="rec-1"]'), "screenshot topics"); }
};
