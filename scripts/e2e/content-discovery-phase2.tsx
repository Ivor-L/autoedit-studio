// Real React components, cloud DTOs and the local topic runner; only HTTP and preload IPC are synthetic.
import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { TopicRecommendations } from "../../apps/desktop/src/features/content-factory/TopicRecommendations";
import { discovery, type ContentDirection, type DiscoveryJob, type TopicBatch, type TopicBrief, type TopicCandidate } from "../../apps/desktop/src/features/content-factory/discovery";
import { collectLocalTopics, latestLocalTopicJob } from "../../apps/desktop/src/features/content-factory/localTopics";
import { localTopicsText } from "../../apps/desktop/src/features/content-factory/localTopicsText";
import { useAppStore } from "../../apps/desktop/src/stores/app-store";
import { discoveryText } from "../../apps/desktop/src/features/content-factory/discoveryText";
import { discoveryPhase2Text } from "../../apps/desktop/src/features/content-factory/discoveryPhase2Text";
import { reangleCacheKey } from "../../apps/desktop/src/features/content-factory/TopicReangle";
import "../../apps/desktop/src/features/content-factory/content-factory.css";
import "../../apps/desktop/src/features/content-factory/discovery.css";

type Json = Record<string, any>;
const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value));
const direction: ContentDirection = { id: "dir", revision: 1, updatedAt: "2026-11-25", name: "Bakery", identity: "Baker", audience: "Shop owners", goal: "Trust", platform: "抖音", valueProposition: "Real cases", format: "Shop footage", resources: "Shop", boundaries: "No invented metrics", pillars: [], keywords: [], styleName: "Distilled" };
const brief: TopicBrief = { version: 1, recommendationId: "parent", batchId: "latest", directionId: "dir", directionRevision: 1, title: "Why regulars return", angle: "Compare actual offers", audience: "Shop owners", goal: "Trust", platform: "抖音", format: "Shop footage", reason: "Grounded in a real owner decision", outline: ["Show the decision", "Compare offers"], missingEvidence: ["Your own customer records"], sources: [{ id: "source", title: "Original source", platform: "抖音", author: "Fixture", evidence: "title_only", summary: "Title evidence, no transcript", sourceUrl: "https://example.invalid/original" }], createdAt: "2026-11-25T08:00:00Z" };
function candidate(id: string, feedback: TopicCandidate["feedback"], batchId = "older"): TopicCandidate { return { id, feedback, brief: { ...clone(brief), recommendationId: id, title: id === "parent" ? brief.title : `Topic ${id}`, batchId } }; }
function batch(items: TopicCandidate[], id = "latest"): TopicBatch { return { id, items, directionId: "dir", directionRevision: 1, stale: false, sourceCount: 3, createdAt: brief.createdAt }; }
let account = "account-a", revision = 1, feedbackStatus = 0, libraryStatus = 0, contextStatus = 0, jobStatus = 0;
let prompts: Json[] = [], sessions: Json[] = [], messages: Record<string, Json[]> = {};
let hold = false, interrupted = false, generation = 0, deferFeedback = false;
let releaseFeedback: (() => void) | null = null;
let candidates: Record<string, TopicCandidate>, latest: TopicBatch, jobs: Record<string, DiscoveryJob>, requests: { account: string; path: string; method: string; body?: Json }[], projects: TopicBrief[], admitted: Map<string, string>;
let styleReads = 0, createCalls = 0;
function reset() {
  localStorage.clear(); account = "account-a"; revision = 1; feedbackStatus = libraryStatus = contextStatus = jobStatus = 0; hold = interrupted = false;
  prompts = []; sessions = []; messages = {};
  useAppStore.setState({ workspace: { path: "/fixture-work" } as never, runningSessions: {}, activeSessionId: null, sessions: [], providers: [], providerModels: {}, recentModels: [] });
  generation = styleReads = createCalls = 0; deferFeedback = false; releaseFeedback = null; requests = []; projects = []; jobs = {}; admitted = new Map();
  candidates = Object.fromEntries([candidate("parent", "none", "latest"), candidate("older-1", "saved"), candidate("older-2", "saved"), candidate("older-3", "saved"), { ...candidate("legacy", "dismissed"), feedbackReason: "A legacy free-text reason" }, candidate("prior-selected", "selected")].map((item) => [item.id, item]));
  latest = batch([candidates.parent]);
}
reset();
window.piDesktop = { platform: "darwin", on() { return () => {}; }, async invoke(channel: string, payload?: unknown) {
  if (channel === "pi-desktop/nexcut/account/status") return { ok: true, data: { loggedIn: true, billing: true, user: { id: account, name: "Fixture" } } };
  if (channel === "pi-desktop/session/create") { const session = { id: `angle-session-${sessions.length + 1}`, projectPath: "/fixture-work" }; sessions.push(payload as Json); return { ok: true, data: { session } }; }
  if (channel === "pi-desktop/agent/prompt") { prompts.push(payload as Json); return { ok: true, data: { accepted: true } }; }
  if (channel === "pi-desktop/session/get") { const id = (payload as Json).id; return { ok: true, data: { session: { id, projectPath: "/fixture-work", messages: messages[id] ?? [] } } }; }
  if (channel === "pi-desktop/nexcut/styles/read") { styleReads += 1; return { ok: true, data: { name: "Distilled", profile: { cognitiveFramework: "x".repeat(3000), writingDna: "Concise", rawCorpus: "NEVER SEND" } } }; }
  throw new Error(`Unexpected IPC: ${channel}`);
} } as unknown as typeof window.piDesktop;
const reply = (code: number, data: unknown) => new Response(JSON.stringify(code < 400 ? { ok: true, data } : { detail: { code: "FIXTURE", message: "Synthetic rejection" } }), { status: code, headers: { "Content-Type": "application/json" } });
window.fetch = (async (url: RequestInfo | URL, init: RequestInit = {}) => {
  const path = String(url).split("/api/cloud/content")[1]; if (!path) throw new Error(`Forbidden real HTTP: ${url}`);
  const method = init.method ?? "GET", body = typeof init.body === "string" ? JSON.parse(init.body) as Json : undefined;
  requests.push({ account, path, method, body });
  if (path === "/inspirations/source") return reply(200, { inspiration: { id: "source", title: "Original source", sourceType: "keyword", platform: "抖音", body: "Collected caption", transcript: "Collected original transcript", mediaType: "video" } });
  if (path === "/topics/batches/latest") return reply(200, { batch: account === "account-b" ? batch([]) : latest });
  if (path.startsWith("/topics/library?")) {
    if (libraryStatus) return reply(libraryStatus, null);
    const params = new URLSearchParams(path.split("?")[1]), state = params.get("state");
    const items = account === "account-b" ? [] : Object.values(candidates).filter((item) => item.feedback === state);
    // Deliberate cross-page overlap exercises stable unique merging.
    return reply(200, { items: params.has("cursor") ? items.slice(1) : items.slice(0, 2), nextCursor: !params.has("cursor") && items.length > 2 ? "page:2/owned" : null });
  }
  if (path.endsWith("/feedback")) {
    if (feedbackStatus) return reply(feedbackStatus, null);
    if (deferFeedback) await new Promise<void>((resolve) => { releaseFeedback = resolve; });
    const id = decodeURIComponent(path.split("/")[2]);
    candidates[id] = { ...candidates[id], feedback: body!.state, feedbackReason: body!.reason ?? null };
    latest.items = latest.items.map((item) => candidates[item.id]);
    return reply(200, { item: candidates[id] });
  }
  if (path === "/topics/angles/context") {
    if (contextStatus) return reply(contextStatus, null);
    return reply(200, { contextId: `ctx-${requests.length}`, kind: "topic_reangle", expiresAt: "2099-11-25T08:00:00Z", directionId: "dir", directionRevision: revision, limit: body!.limit, instruction: body!.instruction, direction: clone(direction), sources: clone(brief.sources), excludeTopics: [], feedbackGuidance: [], profileContext: null, publishedSeries: [], originalBrief: clone(candidates[body!.candidateId].brief), parentRecommendationId: body!.candidateId });
  }
  if (path === "/topics/angles/import") {
    const id = `angles-${++generation}`;
    const item = { ...candidate(`alt-${generation}`, "none", `angles-batch-${generation}`), parentRecommendationId: "parent" };
    item.brief.angle = `Distinct angle ${generation}`; candidates[item.id] = item;
    jobs[id] = { jobId: id, kind: "topic_reangle", status: "completed", credits: 0, stale: false, result: { batch: batch([item], item.brief.batchId) } };
    return reply(200, jobs[id]);
  }
  if (path.startsWith("/discovery/jobs/")) {
    if (jobStatus) return reply(jobStatus, null);
    const id = decodeURIComponent(path.split("/").at(-1)!);
    if (!jobs[id]) return reply(404, null);
    if (!hold) jobs[id].status = "completed";
    return reply(200, jobs[id]);
  }
  throw new Error(`Unexpected HTTP: ${method} ${path}`);
}) as typeof window.fetch;
await i18n.use(initReactI18next).init({ lng: "en", fallbackLng: "en", resources: { en: { translation: {} }, "zh-CN": { translation: {} } }, interpolation: { escapeValue: false } });
const root = createRoot(document.getElementById("root")!);
function Fixture() {
  const [existing, setExisting] = useState([{ title: "Old project", angle: "" }, ...Array.from({ length: 55 }, (_, i) => ({ title: `${i}${"t".repeat(210)}`, angle: "a".repeat(320) }))]);
  return <main style={{ padding: 20 }}><h1>For you</h1><TopicRecommendations accountId={account} direction={{ ...direction, revision }} onOpenRadar={() => {}}
    existingTopics={existing} onCreateTopic={async (value) => {
      createCalls += 1; await pause(40);
      if (!projects.some((item) => item.recommendationId === value.recommendationId)) projects.push(clone(value));
      setExisting(projects.map(({ title, angle }) => ({ title, angle })));
      await discovery.feedback(value.recommendationId, "selected");
    }} /></main>;
}
let mounted = 0;
const mount = () => flushSync(() => root.render(<Fixture key={++mounted} />));
const rerender = () => flushSync(() => root.render(<Fixture key={mounted} />));
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
function assert(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
const visible = (node: HTMLElement) => !node.closest("[hidden]");
const find = (selector: string, scope: ParentNode = document) => [...scope.querySelectorAll<HTMLElement>(selector)].find(visible);
const click = (node: HTMLElement) => flushSync(() => node.click());
function action(name: string, scope: ParentNode = document) { const node = find(`[data-action="${name}"]`, scope); assert(node, `Missing action ${name}`); click(node); }
function button(label: string, scope: ParentNode = document) { const node = [...scope.querySelectorAll<HTMLButtonElement>("button")].find((item) => visible(item) && item.textContent?.trim() === label); assert(node, `Missing button ${label}`); click(node); }
async function input(selector: string, value: string) {
  const backing = document.querySelector<HTMLSelectElement>(`select${selector}`);
  if (backing?.hidden) {
    const trigger = backing.closest("[data-form-select]")!.querySelector<HTMLButtonElement>('[aria-haspopup="listbox"]')!;
    click(trigger); await until(() => find(".form-select-menu.is-open"), "select menu opens");
    const option = [...document.querySelectorAll<HTMLButtonElement>('.form-select-menu.is-open [role="option"]')].find(node => node.dataset.menuValue === value);
    assert(option && !option.disabled, `Selectable option ${value}`); click(option); return;
  }
  const node = find(selector) as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement; assert(node, `Missing input ${selector}`);
  const proto = node instanceof HTMLSelectElement ? HTMLSelectElement.prototype : node instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(node, value);
  flushSync(() => node.dispatchEvent(new Event(node instanceof HTMLSelectElement ? "change" : "input", { bubbles: true })));
}
async function until(predicate: () => unknown, message: string) {
  const end = Date.now() + 8000;
  while (Date.now() < end) { if (predicate()) { await pause(30); return; } await pause(20); }
  throw new Error(`Timed out ${message}: ${document.body.textContent?.slice(-1800)}`);
}
const common = discoveryText("en"), tx = discoveryPhase2Text("en");
const text = () => document.documentElement.textContent ?? "";
const count = (path: string) => requests.filter((item) => item.path === path).length;
const runs = () => count("/topics/angles/run") + count("/topics/angles/quote");
const contexts = () => count("/topics/angles/context"), imports = () => count("/topics/angles/import");
const lt = localTopicsText("en");
const libraryReads = () => requests.filter((item) => item.path.startsWith("/topics/library?")).length;
const card = (id: string) => { const value = find(`[data-topic="${id}"]`); assert(value, `Missing card ${id}`); return value; };
const close = () => button(common.close, find('[role="dialog"]')!);
async function openParent() { action("reangle-topic", card("parent")); await until(() => find('[data-topic-reangle="parent"]'), "reangle opened"); }
async function generate() { const before = prompts.length; action("generate-angles"); await until(() => prompts.length === before + 1, "angle prompt"); }
/** The local agent answers; the app-level observer is simulated by one collection pass. */
async function answer() {
  const job = latestLocalTopicJob(account, "topic_reangle", "parent")!;
  messages[job.sessionId] = [{ id: "answer", role: "assistant", status: "complete", content: "```nexcut-topics\n" + JSON.stringify({ requestId: job.id, items: [{ title: "For first-time owners", angle: "Who it is for changes", reason: "Real offers", outline: ["Compare"], sourceIds: ["source"] }] }) + "\n```" }];
  await collectLocalTopics(account);
}
const reports: string[] = [];
(window as unknown as { phase2Probe: () => Promise<unknown> }).phase2Probe = async () => {
  mount(); await until(() => find('[data-topic="parent"]'), "latest");
  assert(requests.length === 1 && libraryReads() === 0 && runs() === 0 && styleReads === 0, "default latest only reads latestBatch");
  click(card("parent").querySelector<HTMLElement>('[data-topic-source-link="source"]')!);
  await until(() => find('[data-idea-detail="source"]'), "source note opened");
  assert(text().includes("Collected original transcript") && !find('[data-action="use-idea"]'), "read-only original note"); close();
  button(tx.saved); await until(() => find('[data-topic="older-1"]'), "cross batch saved");
  action("more-library"); await until(() => find('[data-topic="older-3"]'), "second page");
  assert(find('[data-topic-library="saved"]')!.querySelectorAll('[data-topic="older-2"]').length === 1, "overlap deduplicated");
  assert(requests.some((item) => item.path.includes("cursor=page%3A2%2Fowned")), "encoded cursor");
  const reads = libraryReads(); button(tx.latest); button(tx.saved); assert(libraryReads() === reads, "tab cache free without repeat GET");
  mount(); await until(() => find('[data-topic="parent"]'), "reload latest"); button(tx.saved); await until(() => find('[data-topic="older-1"]'), "backend saved persists reload");
  reports.push("lazy-crossbatch-cursor-dedup-cache-reload");

  button(tx.latest); const latestReads = count("/topics/batches/latest");
  action("dismiss-topic", card("parent")); assert(candidates.parent.feedback === "none", "no dismissal before confirmation");
  button(common.cancel); assert(candidates.parent.feedback === "none", "cancel no mutation");
  action("dismiss-topic", card("parent")); await input('[data-feedback-reason]', "other"); await input('[data-feedback-text]', "Need an actual customer example");
  feedbackStatus = 503; action("confirm-dismiss-topic"); await until(() => text().includes(common.serviceError), "feedback failure");
  assert((find('[data-feedback-text]') as HTMLTextAreaElement).value === "Need an actual customer example" && candidates.parent.feedback === "none", "failure preserves reason");
  feedbackStatus = 0; action("confirm-dismiss-topic"); await until(() => !find('[role="dialog"]'), "dismiss confirmed");
  assert(candidates.parent.feedbackReason === "other: Need an actual customer example" && text().includes("Other: Need an actual customer example"), "reason human readable");
  assert(count("/topics/batches/latest") === latestReads && runs() === 0, "feedback no refetch or model");
  mount(); await until(() => find('[data-topic="parent"]'), "dismissal reload latest");
  button(tx.dismissed); await until(() => find('[data-topic-library="dismissed"] [data-topic="parent"]'), "dismissed persists across reload");
  await until(() => text().includes("A legacy free-text reason"), "legacy reason preserved");
  action("dismiss-topic", card("parent")); await until(() => candidates.parent.feedback === "none", "restore");
  await until(() => !find('[data-topic-library="dismissed"] [data-topic="parent"]'), "removed from loaded dismissed list");
  button(tx.saved); await until(() => find('[data-topic="older-1"]'), "preload saved before mutation");
  button(tx.latest); action("dismiss-topic", card("parent")); action("dismiss-no-reason");
  await until(() => candidates.parent.feedback === "dismissed" && !find('[role="dialog"]'), "explicit skip reason");
  assert(candidates.parent.feedbackReason === null, "optional reason omitted");
  action("dismiss-topic", card("parent")); await until(() => candidates.parent.feedback === "none", "restore skip");
  assert(!card("parent").querySelector('[data-action="save-topic"]') && !card("parent").querySelector('[data-action="topic-details"]'), "only three footer actions remain");
  button(tx.saved); assert(find('[data-topic="older-1"]'), "historically saved topics remain readable"); button(tx.latest);
  reports.push("optional-reason-cancel-failure-retention-legacy-restore-loaded-lists");

  libraryStatus = 503; button(tx.selected); await until(() => find('[data-action="retry-library"]'), "library retry");
  libraryStatus = 0; action("retry-library"); await until(() => find('[data-topic="prior-selected"]'), "retry succeeds"); button(tx.latest);
  reports.push("library-error-explicit-retry");

  const original = JSON.stringify(candidates.parent.brief);
  await openParent(); assert(contexts() === 0 && prompts.length === 0, "opening reangle is free");
  await input('[data-reangle-instruction]', "Show a low-resource alternative"); await input('[data-reangle-count]', "3");
  await generate();
  const asked = requests.filter((item) => item.path === "/topics/angles/context").at(-1)!.body!;
  assert(asked.candidateId === "parent" && asked.limit === 3 && asked.instruction === "Show a low-resource alternative", "candidate instruction count");
  assert(asked.style.cognitiveFramework.length === 1200 && !asked.style.rawCorpus && asked.styleName === "Distilled", "only bounded selected style");
  assert(asked.excludeTopics.length === 50 && asked.excludeTopics[0].angle === "" && asked.excludeTopics[1].title.length === 200 && asked.excludeTopics[1].angle.length === 300, "bounded exclusions old empty angle allowed");
  assert(String(prompts[0].content).includes('"mode": "reangle"') && String(prompts[0].content).includes("nexcut.creator/nexcut-topics") && sessions[0].purpose === "nexcut-work-discussion", "local skill run with read-only Work policy");
  await until(() => (find('[data-action="generate-angles"]') as HTMLButtonElement).disabled && text().includes(lt.running), "running locks repeat");
  await answer(); await until(() => find('[data-angle-batch]') && find('[data-topic="alt-1"]'), "alternative result");
  await collectLocalTopics(account); assert(imports() === 1 && runs() === 0, "imported once, no cloud model run");
  assert(JSON.stringify(candidates.parent.brief) === original && find('[data-topic-latest] [data-topic="parent"]'), "original latest untouched");
  click(card("alt-1").querySelector<HTMLElement>('[data-topic-source-link="source"]')!);
  await until(() => find('[data-idea-detail="source"]'), "alternative original source");
  assert(text().includes("Collected original transcript"), "alternative preserves original source identity");
  flushSync(() => document.querySelector('[data-topic-source]')!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
  assert(!find('[data-topic-source]') && find('[data-topic-reangle="parent"]'), "Escape closes only nested source inspection");
  await openParent(); assert(find('[data-topic="alt-1"]') && prompts.length === 1, "mounted alternatives reopen free");
  const create = find('[data-action="create-topic"]', card("alt-1"))!; flushSync(() => { create.click(); create.click(); });
  await until(() => projects.length === 1 && candidates["alt-1"].feedback === "selected", "new independent project");
  assert(createCalls === 1 && JSON.stringify(projects[0]) === JSON.stringify(candidates["alt-1"].brief) && JSON.stringify(candidates.parent.brief) === original && candidates.parent.feedback === "none", "exact alternative brief and parent unchanged");
  close(); mount(); await until(() => find('[data-topic="parent"]'), "reopen app"); await openParent();
  await until(() => find('[data-topic="alt-1"]'), "backend cached result reopens");
  assert(prompts.length === 1 && localStorage.getItem(reangleCacheKey(account, "parent")) === "angles-1", "only completed job handle persisted");
  assert(!Object.values(localStorage).some((value) => String(value).includes("Title evidence")), "no private full brief cache");
  reports.push("reangle-local-bounds-import-once-independent-project-free-reopen");

  contextStatus = 409; action("generate-angles"); await until(() => text().includes(tx.conflict), "context 409 actionable");
  contextStatus = 503; action("generate-angles"); await until(() => text().includes(common.serviceError), "context 503");
  assert(prompts.length === 1, "failed context starts no agent");
  contextStatus = 0; close(); revision = 2; rerender(); await openParent();
  assert((find('[data-action="generate-angles"]') as HTMLButtonElement).disabled && text().includes(tx.stale), "stale has no run");
  close(); revision = 1; rerender(); await openParent();
  reports.push("409-503-stale-guards-keep-original");

  await generate(); const running = latestLocalTopicJob(account, "topic_reangle", "parent")!;
  mount(); await until(() => find('[data-topic="parent"]'), "restart latest"); await openParent();
  await until(() => text().includes(lt.running), "restart keeps the running job");
  assert(prompts.length === 2 && sessions.length === 2 && running.status === "running", "reload never resends");
  await answer(); await until(() => find('[data-topic="alt-2"]'), "completion after restart");
  await collectLocalTopics(account); assert(imports() === 2, "each run imported once");
  reports.push("running-restart-collect-once");

  close(); mount(); await until(() => find('[data-topic="parent"]'), "cache retry mount"); jobStatus = 503; await openParent();
  await until(() => find('[data-action="retry-angles-cache"]'), "cache read failure");
  const cachedPrompts = prompts.length; jobStatus = 0; action("retry-angles-cache");
  await until(() => find('[data-topic="alt-2"]'), "cache read retry"); assert(prompts.length === cachedPrompts && runs() === 0, "cache retry never dispatches");
  reports.push("cached-backend-read-failure-free-retry");

  close(); const protectedKey = reangleCacheKey("account-a", "parent"); localStorage.setItem(protectedKey, "private-a-job");
  localStorage.setItem(reangleCacheKey("account-a", "older-1"), "private-other-candidate-job");
  button(tx.saved); await until(() => find('[data-topic="older-1"]'), "other candidate"); action("reangle-topic", card("older-1"));
  await until(() => requests.some((item) => item.path.endsWith("private-other-candidate-job")), "candidate scoped observation");
  assert(!requests.some((item) => item.path.endsWith("private-a-job")), "candidate handles isolated"); close();
  button(tx.latest); action("dismiss-topic", card("parent")); await input('[data-feedback-reason]', "other"); await input('[data-feedback-text]', "Private pending account A reason");
  deferFeedback = true; action("confirm-dismiss-topic"); await until(() => releaseFeedback, "in-flight feedback");
  account = "account-b"; rerender(); await until(() => text().includes(common.empty), "account switched clears prior cache");
  releaseFeedback!(); deferFeedback = false; await pause(50);
  assert(!find('[role="dialog"]') && !text().includes("Private pending account A reason"), "late feedback cannot leak dialog/data into new account");
  button(tx.saved);
  await until(() => find('[data-topic-library="saved"]') && !find('[data-topic="older-1"]'), "new account list empty");
  assert(!find('[data-topic="parent"]') && localStorage.getItem(protectedKey) === "private-a-job" && !requests.some((item) => item.account === "account-b" && /private-/.test(item.path)), "no account leakage");
  reports.push("candidate-account-scoping");
  return { scenarios: reports, noRealNetwork: true, projects: projects.length };
};
(window as unknown as { phase2Screenshot: (mode: string) => Promise<void> }).phase2Screenshot = async (mode) => {
  reset(); mount(); await until(() => find('[data-topic="parent"]'), "screenshot latest");
  if (mode === "library") { button(tx.saved); await until(() => find('[data-topic="older-1"]'), "screenshot library"); }
  if (mode === "reangle") { await openParent(); await generate(); await answer(); await until(() => find('[data-angle-batch]'), "screenshot alternative"); }
  if (mode === "feedback") action("dismiss-topic", card("parent"));
  if (mode === "zh") {
    candidates.parent.brief = { ...candidates.parent.brief, title: "先做好内容，再选 AI 工具", angle: "从实际交付出发，判断工具能否带来内容效率和转化", reason: "面向内容创作者，用工作流中的真实问题取代追逐新工具。", audience: "内容创作者", platform: "小红书", format: "口播视频", missingEvidence: ["准备一组实际使用前后的对比案例"], sources: [{ ...candidates.parent.brief.sources[0], title: "内容团队如何选择 AI 工具", platform: "小红书" }] };
    latest = batch([candidates.parent, { ...candidate("visual-second", "none", "latest"), brief: { ...candidates.parent.brief, recommendationId: "visual-second", title: "把 AI 从单点尝鲜变成固定工作流", angle: "只看一个完整任务：选题、写稿、校对和发布", reason: "把重点放在可重复的内容生产，而不是工具清单。" } }, { ...candidate("visual-third", "none", "latest"), brief: { ...candidates.parent.brief, recommendationId: "visual-third", title: "用分镜预演改善口播视频节奏", angle: "先定镜头和信息节奏，再进入正式剪辑", reason: "用明确的镜头计划，减少后期重复返工。" } }]);
    await i18n.changeLanguage("zh-CN"); mount(); await until(() => document.querySelectorAll('[data-topic]').length === 3, "Chinese recommendation grid");
  }
};
