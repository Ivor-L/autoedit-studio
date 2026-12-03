// Isolated real React/client user paths. Only HTTP, preload IPC and the timer boundary are synthetic.
import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { AutomationPanel } from "../../apps/desktop/src/features/content-factory/AutomationPanel";
import { automationText } from "../../apps/desktop/src/features/content-factory/automationText";
import type { AutomationConfig, AutomationInput, AutomationNotice, AutomationRun, AutomationState, RecommendationSchedule } from "../../apps/desktop/src/features/content-factory/automation";
import type { ContentDirection } from "../../apps/desktop/src/features/content-factory/discovery";

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value));
const direction: ContentDirection = { id: "direction-a", revision: 1, updatedAt: "2026-11-25", name: "Bakery", identity: "Baker", audience: "Shop owners", valueProposition: "Real cases", goal: "Trust", platform: "抖音", format: "Shop footage", resources: "Shop", boundaries: "No invented metrics", pillars: [], keywords: [], styleName: "Distilled" };
const baseInput: AutomationInput = { enabled: false, collect: true, recommend: true, frequency: "daily", weekday: 0, time: "09:00", timezone: "Asia/Shanghai", maxRequestsPerRun: 4, perRunCredits: 20, dailyCredits: 40, monthlyCredits: 100, dailyRequests: 8, monthlyRequests: 30, topicLimit: 3, notify: true };
const config = (input: AutomationInput, revision = 1): AutomationConfig => ({ ...input, id: "cfg", revision, nextRunAt: input.enabled ? "2026-11-26T01:00:00Z" : null, lastRunAt: null, directionRevision: direction.revision, recommendationOnlyAuthorized: !input.collect, updatedAt: "2026-11-25T08:00:00Z" });
const initialState = (): AutomationState => ({ config: config(baseInput), usage: { dayCredits: 3, monthCredits: 13, dayRequests: 1, monthRequests: 5 }, workerAvailable: false, recommendationOnlyAvailable: true, legacyScheduleActive: true, unreadCount: 2 });
const makeRun = (id: string): AutomationRun => ({ id, configRevision: 2, directionRevision: 1, scheduledAt: "2026-11-25T01:00:00Z", startedAt: "2026-11-25T01:00:01Z", completedAt: "2026-11-25T01:00:10Z", status: id === "run-2" ? "uncertain" : "completed", requestCount: 2, chargedCredits: 7, reservedCredits: 3, collectionJobId: `collect-${id}`, recommendationJobId: `recommend-${id}`, batchId: id === "run-1" ? "batch-a" : null, itemCount: 3, reason: id === "run-2" ? "External outcome uncertain; no resubmission" : null });
const makeNotice = (id: string, batchId: string | null): AutomationNotice => ({ id, runId: "run-2", kind: batchId ? "ready" : "review", message: batchId ? "Useful recommendations are ready" : "Review uncertain settlement", createdAt: "2026-11-25T01:00:10Z", readAt: null, batchId });
type Body = { schedule?: RecommendationSchedule; input?: AutomationInput; expectedRevision?: number | null; previewId?: string; style?: Record<string, string>; styleName?: string };
type RequestLog = { account: string | null; path: string; method: string; body: Body };
let account: string | null = "account-a", state = initialState(), revision = 1, styleReads = 0, recommendationsOpened = 0, materialsOpened = 0;
let requests: RequestLog[] = [], statuses: Record<string, number> = {}, noticeItems: AutomationNotice[] = [];
let heldPath: string | null = null, release: (() => void) | null = null, expiry = "2099-11-25T08:00:00Z", previewRevision: number | null = null;
let estimatedCredits: number | null = null;
let frozenProposal: AutomationInput | null = null, invalidProposal = false;
let deadlineCallback: (() => void) | null = null;
const nativeTimeout = window.setTimeout.bind(window);
window.setTimeout = ((handler: TimerHandler, timeout?: number, ...args: unknown[]) => {
  if (timeout === 10000 && typeof handler === "function") { deadlineCallback = () => handler(...args); }
  return nativeTimeout(handler, timeout, ...args);
}) as typeof window.setTimeout;
let timerId = 0;
const intervals = new Map<number, () => void>();
const originalInterval = window.setInterval.bind(window), originalClearInterval = window.clearInterval.bind(window);
window.setInterval = ((handler: TimerHandler, timeout?: number, ...args: unknown[]) => {
  if (timeout === 60000 && typeof handler === "function") { const id = --timerId; intervals.set(id, () => handler(...args)); return id; }
  return originalInterval(handler, timeout, ...args);
}) as typeof window.setInterval;
window.clearInterval = ((id?: number) => { if (id !== undefined && intervals.delete(id)) return; originalClearInterval(id); }) as typeof window.clearInterval;
const tickPoll = () => { for (const callback of intervals.values()) callback(); };
function reset() {
  account = "account-a"; revision = 1; estimatedCredits = null; frozenProposal = null; invalidProposal = false; state = initialState(); styleReads = recommendationsOpened = materialsOpened = 0; requests = []; statuses = {};
  noticeItems = [makeNotice("notice-ready", "batch-a"), makeNotice("notice-review", null)]; heldPath = null; release = null; expiry = "2099-11-25T08:00:00Z"; previewRevision = null;
}
reset();
window.piDesktop = { platform: "darwin", on() { return () => {}; }, async invoke(channel: string) {
  if (channel === "pi-desktop/nexcut/styles/read") { styleReads += 1; return { ok: true, data: { name: "Distilled", profile: { cognitiveFramework: "x".repeat(3000), writingDna: "Concise", rawCorpus: "NEVER SEND" } } }; }
  throw new Error(`Unexpected IPC: ${channel}`);
} } as unknown as typeof window.piDesktop;
const reply = (status: number, data: unknown) => new Response(JSON.stringify(status < 400 ? { ok: true, data } : { detail: { code: "FIXTURE", message: "Synthetic rejection" } }), { status, headers: { "Content-Type": "application/json" } });
window.fetch = (async (url: RequestInfo | URL, init: RequestInit = {}) => {
  const path = String(url).split("/api/cloud/content")[1];
  if (!path?.startsWith("/automation")) throw new Error(`Forbidden HTTP: ${url}`);
  const method = init.method ?? "GET", body: Body = typeof init.body === "string" ? JSON.parse(init.body) : {};
  const owner = account, snapshot = clone(state);
  requests.push({ account: owner, path, method, body });
  if (heldPath === `${method} ${path}`) await new Promise<void>((resolve) => { release = resolve; });
  const status = statuses[`${method} ${path}`] ?? 200;
  if (status >= 400) return reply(status, null);
  if (path === "/automation" && method === "GET") return reply(200, owner === "account-b" ? { ...initialState(), usage: { dayCredits: 0, monthCredits: 0, dayRequests: 0, monthRequests: 0 }, unreadCount: 0 } : snapshot);
  if (path === "/automation/recommendation/preview") {
    assert(body.schedule && !body.input, "pure preview sends only schedule and revision, not hardcoded credits or collection inputs");
    const price = estimatedCredits ?? 4;
    frozenProposal = { ...baseInput, ...body.schedule, enabled: true, collect: invalidProposal, recommend: true,
      perRunCredits: price, dailyCredits: price, monthlyCredits: price * (body.schedule.frequency === "daily" ? 31 : 5),
      maxRequestsPerRun: 1, dailyRequests: 1, monthlyRequests: 1 };
    const previousLimits = state.config ? { perRunCredits: state.config.perRunCredits, dailyCredits: state.config.dailyCredits, monthlyCredits: state.config.monthlyCredits } : null;
    return reply(200, { previewId: `preview-${requests.length}`, expiresAt: expiry, collectionRequests: 0, collectionCredits: 0,
      recommendationCredits: price, maxCredits: price, balance: 61, directionRevision: previewRevision ?? revision,
      workerAvailable: state.recommendationOnlyAvailable, input: clone(frozenProposal), previousLimits, limitsChanged: Boolean(previousLimits) });
  }
  if (path === "/automation/recommendation" && method === "PUT") {
    if (body.expectedRevision !== (state.config?.revision ?? null)) return reply(409, null);
    state = { ...state, config: config(body.input!, (state.config?.revision ?? 0) + 1) }; return reply(200, clone(state));
  }
  if (path === "/automation/pause") { state = { ...state, config: config({ ...state.config!, enabled: false }, state.config!.revision + 1) }; return reply(200, clone(state)); }
  if (path.startsWith("/automation/runs?")) {
    if (owner === "account-b") return reply(200, { items: [], nextCursor: null });
    const more = new URLSearchParams(path.split("?")[1]).has("cursor");
    return reply(200, { items: more ? [makeRun("run-2"), makeRun("run-3")] : [makeRun("run-1"), makeRun("run-2")], nextCursor: more ? null : "page:2/owned" });
  }
  if (path.startsWith("/automation/runs/")) return reply(200, makeRun(decodeURIComponent(path.split("/").at(-1)!)));
  if (path.startsWith("/automation/notices?")) return reply(200, { items: owner === "account-b" ? [] : clone(noticeItems), nextCursor: null });
  if (path.endsWith("/read")) {
    const id = decodeURIComponent(path.split("/")[3]);
    const item = noticeItems.find((value) => value.id === id)!; item.readAt = "2026-11-25T02:00:00Z";
    state.unreadCount = Math.max(0, state.unreadCount - 1); return reply(200, { item: clone(item) });
  }
  throw new Error(`Unexpected HTTP: ${method} ${path}`);
}) as typeof window.fetch;
await i18n.use(initReactI18next).init({ lng: "en", fallbackLng: "en", resources: { en: { translation: {} }, "zh-CN": { translation: {} } }, interpolation: { escapeValue: false } });
const root = createRoot(document.getElementById("root")!);
let mounted = 0;
function Fixture() { return <div className="route-scroll" data-automation-scroll style={{ height: "100%" }}><main style={{ padding: 16, maxWidth: 1100, margin: "auto" }}><h1>Content discovery</h1><AutomationPanel accountId={account} direction={{ ...direction, revision }} onOpenRecommendations={() => { recommendationsOpened += 1; }} onOpenMaterials={() => { materialsOpened += 1; }} /></main></div>; }
const mount = () => flushSync(() => root.render(<Fixture key={++mounted} />));
const rerender = () => flushSync(() => root.render(<Fixture key={mounted} />));
const unmount = () => flushSync(() => root.render(null));
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
function assert(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
const find = (selector: string, scope: ParentNode = document) => scope.querySelector<HTMLElement>(selector);
function action(name: string, scope: ParentNode = document) {
  if (name !== "toggle-automation-details" && !find("[data-automation-details]")) {
    const disclosure = find('[data-action="toggle-automation-details"]');
    assert(disclosure, "Missing automation disclosure"); flushSync(() => disclosure.click());
  }
  const node = find(`[data-action="${name}"]`, scope); assert(node, `Missing action ${name}`); flushSync(() => node.click()); }
function input(key: string, value: string) {
  const node = find(`[data-automation-field="${key}"]`) as HTMLInputElement | HTMLSelectElement; assert(node, `Missing input ${key}`);
  const proto = node instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(node, value);
  flushSync(() => node.dispatchEvent(new Event(node instanceof HTMLSelectElement ? "change" : "input", { bubbles: true })));
}
function toggle(key: string) { const node = find(`[data-automation-field="${key}"]`); assert(node, `Missing toggle ${key}`); flushSync(() => node.click()); }
function enable() { const node = find('[role="switch"]'); assert(node, "Missing enable switch"); flushSync(() => node.click()); }
const text = () => document.documentElement.textContent ?? "";
const count = (path: string, method?: string) => requests.filter((request) => request.path === path && (!method || request.method === method)).length;
const writes = () => requests.filter((request) => request.method !== "GET");
const tx = automationText("en");
async function until(predicate: () => unknown, label: string) {
  const end = Date.now() + 6000;
  while (Date.now() < end) { if (predicate()) return; await pause(15); }
  throw new Error(`Timed out ${label}: ${text().slice(-1800)}`);
}
async function ready() { await until(() => find('[data-action="toggle-automation-details"]')?.getAttribute("aria-busy") === "false", "state loaded"); }
async function editEnabled() { action("open-automation"); enable(); }
async function preview() { action("preview-automation"); await until(() => find("[data-automation-preview]"), "preview"); }
const reports: string[] = [];
(window as unknown as { phase3Probe: () => Promise<unknown> }).phase3Probe = async () => {
  account = null; mount(); action("toggle-automation-details"); await pause(25); assert(requests.length === 0 && text().includes(tx.login), "signed-out panel makes no reads or writes");
  account = "account-a"; rerender(); await ready(); assert(count("/automation") === 1 && writes().length === 0 && styleReads === 0, "default state only reads, no opt-in or style read");
  assert(!find("[data-automation-details]") && !find('[role="dialog"]'), "toolbar does not mount settings until requested");
  action("toggle-automation-details"); assert(find('[role="dialog"]') && writes().length === 0, "header opens management without consent");
  assert(text().includes(tx.purpose) && text().includes(tx.description), "purpose before statistics");
  const usage = find("[data-automation-usage]") as HTMLDetailsElement;
  assert(usage && !usage.open && !find("[data-automation-overview]")!.textContent?.includes(tx.utc), "usage and UTC not in overview");
  assert(!find("[data-automation-overview]")!.textContent?.includes(tx.usageHint), "no standing request accounting help");
  const beforeUsage = writes().length;
  flushSync(() => usage.querySelector("summary")!.click());
  assert(usage.open && writes().length === beforeUsage, "usage opens read-only");
  flushSync(() => usage.querySelector("summary")!.click());
  action("close-automation-details"); assert(!find("[data-automation-details]") && document.activeElement === find('[data-action="toggle-automation-details"]'), "close restores header focus");
  assert(!find("[data-automation-editor]"), "no forced automation editor");
  tickPoll(); tickPoll(); await until(() => count("/automation") === 2, "bounded poll single in-flight"); assert(writes().length === 0 && styleReads === 0, "polling free");
  assert(!requests.some((request) => /runs|notices/.test(request.path)), "history and notices lazy");
  action("automation-open-materials"); assert(materialsOpened === 1 && recommendationsOpened === 0 && !find("[data-automation-details]") && writes().length === 0, "manual material route closes overview without work");
  action("automation-open-recommendations"); assert(recommendationsOpened === 1, "manual callback"); reports.push("signed-out-default-disabled-free-bounded-poll-lazy-manual");

  await editEnabled(); input("frequency", "weekly"); input("weekday", "4"); input("time", "16:25");
  await preview(); const quoted = requests.at(-1)!.body;
  assert(quoted.schedule?.frequency === "weekly" && quoted.schedule.weekday === 4 && quoted.schedule.time === "16:25" && quoted.schedule.timezone === baseInput.timezone && quoted.expectedRevision === 1, "exact schedule input/revision");
  assert(!quoted.input && frozenProposal?.collect === false && frozenProposal?.recommend === true, "pure mode supplied by server, never inherited from combined plan");
  assert(find("[data-automation-mode-change]") && find("[data-automation-previous-limits]") && find("[data-automation-consent-limits]")?.textContent?.includes("20"), "explicit conversion, old limits and proposed weekly caps visible");
  assert(quoted.style?.cognitiveFramework.length === 1200 && !quoted.style.rawCorpus && quoted.styleName === "Distilled", "bounded local rules only on explicit preview");
  assert(find('[data-automation-quote="maxCredits"]')?.textContent === "4" && find('[data-automation-quote="balance"]')?.textContent === "61", "server quote and balance visible");
  assert((find("fieldset") as HTMLFieldSetElement).disabled, "form frozen during preview");
  action("cancel-automation-preview"); assert(count("/automation/recommendation", "PUT") === 0, "cancel saves nothing");
  await preview(); const frozenPreview = clone(frozenProposal);
  const confirm = find('[data-action="confirm-automation"]')!; flushSync(() => { confirm.click(); confirm.click(); });
  await until(() => !find("[data-automation-editor]"), "enable saved");
  const saved = requests.find((request) => request.method === "PUT")!;
  assert(JSON.stringify(saved.body.input) === JSON.stringify(frozenPreview) && saved.body.expectedRevision === 1 && saved.body.previewId, "exact frozen input revision and preview consent");
  assert(count("/automation/recommendation", "PUT") === 1 && !requests.some((request) => /execute|\/run$/.test(request.path)), "single save and no execute endpoint");
  assert(state.config?.enabled && text().includes("2026-11-26T01:00:00Z"), "saved nextRun shown");
  action("open-automation"); input("time", "10:20"); assert(find('[data-action="preview-automation"]'), "enabled changes require new preview"); action("close-automation");
  state.recommendationOnlyAvailable = false; tickPoll(); await until(() => find("[data-automation-worker-off]"), "worker off state");
  action("pause-automation"); await until(() => state.config?.enabled === false && !find('[data-action="pause-automation"]'), "free pause");
  assert(requests.find((request) => request.path === "/automation/pause")!.body.expectedRevision === 2, "pause exact revision, no paid consent");
  reports.push("quote-cancel-bounded-style-exact-consent-dedup-no-run-enabled-repreview-pause-worker-off");

  action("open-automation"); const before = count("/automation/recommendation/preview");
  assert((find('[role="switch"]') as HTMLButtonElement).disabled, "worker off blocks enabling"); input("time", "12:34"); action("save-disabled-automation");
  await until(() => !find("[data-automation-editor]"), "disabled save"); assert(count("/automation/recommendation/preview") === before && requests.at(-1)!.body.input?.enabled === false && !requests.at(-1)!.body.previewId, "disabled save no preview or cost");
  state.recommendationOnlyAvailable = true; state.legacyScheduleActive = true; tickPoll(); await until(() => !find("[data-automation-worker-off]"), "pure executor available beside collection schedule");
  action("open-automation"); assert(!(find('[role="switch"]') as HTMLButtonElement).disabled && !text().includes(tx.legacy), "independent collection does not block pure recommendations");
  enable(); await preview(); assert(frozenProposal?.collect === false && count("/automation/preview") === 0, "pure preview with independent collection never uses combined endpoint"); action("cancel-automation-preview"); action("close-automation");
  reports.push("saved-settings-worker-off-free-disabled-save-legacy-coexistence");

  reset(); state.config = null; mount(); await ready(); await editEnabled(); await preview();
  assert(frozenProposal?.perRunCredits === 4 && frozenProposal?.monthlyCredits === 124 && !find("[data-automation-previous-limits]"), "new plan gets configured price and daily/month caps, not the old one-credit placeholder");
  assert(count("/automation/recommendation", "PUT") === 0, "new plan quote does not save or enable"); action("cancel-automation-preview"); action("close-automation");
  reset(); mount(); await ready(); await editEnabled();
  invalidProposal = true; action("preview-automation"); await until(() => text().includes(tx.invalidPreview), "combined server response rejected");
  assert(!find("[data-automation-preview]"), "invalid combined quote cannot be confirmed"); invalidProposal = false;
  assert(!find('[data-automation-editor] input[type="number"]'), "no numeric cap settings");
  for (const key of ["timezone", "maxRequestsPerRun", "perRunCredits", "dailyCredits", "monthlyCredits", "dailyRequests", "monthlyRequests", "topicLimit", "collect", "recommend"]) assert(!find(`[data-automation-field="${key}"]`), `no complex setting: ${key}`);
  input("time", ""); assert((find('[data-action="preview-automation"]') as HTMLButtonElement).disabled, "empty time blocked"); input("time", "09:00");
  statuses["POST /automation/recommendation/preview"] = 422; action("preview-automation"); await until(() => text().includes(tx.invalid), "server validates schedule");
  assert((find('[data-automation-field="time"]') as HTMLInputElement).value === "09:00", "invalid retains time");
  for (const status of [402, 409, 503]) {
    statuses["POST /automation/recommendation/preview"] = status; action("preview-automation"); await until(() => text().includes(status === 402 ? tx.creditsError : status === 409 ? tx.conflict : tx.serviceError), `preview ${status}`);
    assert((find('[data-automation-field="time"]') as HTMLInputElement).value === "09:00", "preview errors retain form");
  }
  statuses["POST /automation/recommendation/preview"] = 200; await preview(); statuses["PUT /automation/recommendation"] = 409; action("confirm-automation"); await until(() => text().includes(tx.conflict) && !find("[data-automation-preview]"), "save409 consumes local preview");
  assert(find('[data-action="preview-automation"]') && !find('[data-action="confirm-automation"]'), "409 requires fresh preview");
  await preview(); statuses["PUT /automation/recommendation"] = 402; action("confirm-automation"); await until(() => text().includes(tx.creditsError) && !find("[data-automation-preview]"), "save402 blocked");
  await preview(); statuses["PUT /automation/recommendation"] = 503; action("confirm-automation"); await until(() => text().includes(tx.serviceError) && !find("[data-automation-preview]"), "save503 retained");
  assert(!state.config?.enabled && (find('[data-automation-field="time"]') as HTMLInputElement).value === "09:00", "failed save no opt-in and retained");
  reports.push("stage-positive-integer-budget-topic-timezone-validation-422-402-409-503-retention-new-preview");

  statuses["PUT /automation/recommendation"] = 200; await preview(); revision = 2; rerender();
  assert(text().includes(tx.stale) && (find('[data-action="confirm-automation"]') as HTMLButtonElement).disabled, "changed direction cannot confirm"); action("cancel-automation-preview");
  previewRevision = 1; action("preview-automation"); await until(() => text().includes(tx.stale), "stale quote direction rejected"); assert(!find("[data-automation-preview]"), "stale quote not consentable");
  previewRevision = null; expiry = "2000-01-01T00:00:00Z"; await preview(); await until(() => (find('[data-action="confirm-automation"]') as HTMLButtonElement).disabled, "expired disabled"); action("cancel-automation-preview");
  expiry = "2099-11-25T08:00:00Z"; estimatedCredits = 100; await preview(); assert(text().includes(tx.overBudget) && (find('[data-action="confirm-automation"]') as HTMLButtonElement).disabled, "quote exceeds caps blocks"); action("cancel-automation-preview");
  action("close-automation"); estimatedCredits = null; reports.push("stale-direction-revision-expiry-real-estimate-cap-guard");

  statuses["GET /automation/runs?limit=20"] = 503; action("open-automation-history"); await until(() => find('[data-action="retry-automation-history"]'), "history error");
  statuses["GET /automation/runs?limit=20"] = 200; action("retry-automation-history"); await until(() => find('[data-automation-run="run-1"]'), "history retry");
  action("more-automation-runs"); await until(() => find('[data-automation-run="run-3"]'), "history cursor"); assert(document.querySelectorAll('[data-automation-run="run-2"]').length === 1 && requests.some((request) => request.path.includes("cursor=page%3A2%2Fowned")), "history dedup owned encoded cursor");
  statuses["GET /automation/runs/run-2"] = 503; action("automation-run-detail", find('[data-automation-run="run-2"]')!); await until(() => find('[data-action="retry-automation-run"]'), "detail error"); statuses["GET /automation/runs/run-2"] = 200; action("retry-automation-run");
  await until(() => text().includes("collect-run-2"), "detail handles"); assert(text().includes("recommend-run-2") && text().includes(tx.uncertain) && text().includes(tx.reservedCredits) && text().includes("External outcome uncertain"), "actual stages settlement times and reason");
  action("automation-run-detail", find('[data-automation-run="run-1"]')!); await until(() => find('[data-action="automation-run-recommendations"]'), "batch detail"); action("automation-run-recommendations"); assert(recommendationsOpened === 1, "history opens recommendations only");
  reports.push("history-lazy-error-retry-owned-cursor-dedup-detail-handles-settlement-reason-batch-navigation");

  statuses["GET /automation/notices?limit=20"] = 503; action("open-automation-notices"); await until(() => find('[data-action="retry-automation-notices"]'), "notice error"); statuses["GET /automation/notices?limit=20"] = 200; action("retry-automation-notices"); await until(() => find('[data-automation-notice="notice-ready"]'), "notice retry");
  let notice = find('[data-automation-notice="notice-ready"]')!; action("open-automation-notice", notice); assert(Number(recommendationsOpened) === 2 && !noticeItems[0].readAt, "notice open navigation no implicit write");
  assert(!find("[data-automation-details]"), "recommendation navigation closes settings");
  action("toggle-automation-details"); await until(() => find('[data-automation-notice="notice-ready"]'), "notices reopen in new dialog");
  notice = find('[data-automation-notice="notice-ready"]')!;
  statuses["PUT /automation/notices/notice-ready/read"] = 503; action("read-automation-notice", notice); await until(() => text().includes(tx.serviceError), "mark read error"); assert(find("[data-automation-unread]")?.textContent?.endsWith("2") && !noticeItems[0].readAt, "unread unchanged after failure");
  statuses["PUT /automation/notices/notice-ready/read"] = 200; action("read-automation-notice", notice); await until(() => find("[data-automation-unread]")?.textContent?.endsWith("1"), "read success decrements");
  action("open-automation-notice", find('[data-automation-notice="notice-review"]')!); await until(() => find('[data-automation-run-detail="run-2"]') && text().includes("collect-run-2"), "notice opens owned run");
  action("close-automation-run"); assert(!find("[data-automation-run-detail]"), "detail closes");
  action("open-automation-notice", find('[data-automation-notice="notice-review"]')!); await until(() => find('[data-automation-run-detail="run-2"]') && text().includes("collect-run-2"), "same notice reopens detail");
  reports.push("notice-lazy-read-retry-explicit-ack-unread-after-success-navigation-no-project");

  // Delayed ownership tests keep real component/client code and release only the external response.
  reset(); heldPath = "GET /automation"; mount(); await until(() => release, "held state"); const oldState = release!; account = "account-b"; heldPath = null; rerender(); await ready(); oldState(); await pause(30);
  assert(!text().includes("13") && find("[data-automation-unread]")?.textContent?.endsWith("0"), "old account state response cannot leak");
  account = "account-a"; rerender(); await ready(); await editEnabled(); heldPath = "POST /automation/recommendation/preview"; action("preview-automation"); await until(() => release !== oldState, "held preview"); const oldPreview = release!;
  account = "account-b"; heldPath = null; rerender(); await ready(); oldPreview(); await pause(30); assert(!find("[data-automation-preview]") && !find("[data-automation-editor]"), "account switch clears pending consent");
  account = "account-a"; rerender(); await ready(); heldPath = "GET /automation/runs?limit=20"; const beforeRelease = release; action("open-automation-history"); await until(() => release !== beforeRelease, "held history"); const oldHistory = release!;
  account = "account-b"; heldPath = null; rerender(); await ready(); oldHistory(); await pause(30); assert(!find("[data-automation-history]") && !find('[data-automation-run="run-1"]'), "old account history hidden");
  account = "account-a"; rerender(); await ready(); heldPath = "GET /automation/notices?limit=20"; const prev = release; action("open-automation-notices"); await until(() => release !== prev, "held notices"); const oldNotices = release!;
  account = "account-b"; heldPath = null; rerender(); await ready(); oldNotices(); await pause(30); assert(!find('[data-automation-notice="notice-ready"]'), "old notices cannot leak");
  account = "account-a"; rerender(); await ready(); await editEnabled(); await preview(); heldPath = "PUT /automation/recommendation"; const priorSave = release; action("confirm-automation"); await until(() => release !== priorSave, "held save"); const oldSave = release!;
  account = "account-b"; heldPath = null; rerender(); await ready(); oldSave(); await pause(30); assert(!find("[data-automation-editor]") && !find('[data-action="pause-automation"]') && find("[data-automation-unread]")?.textContent?.endsWith("0"), "old save response cannot enable another account UI");
  account = "account-a"; rerender(); await ready(); action("open-automation-notices"); await until(() => find('[data-automation-notice="notice-ready"]'), "notices before held ack"); heldPath = "PUT /automation/notices/notice-ready/read"; const priorAck = release; action("read-automation-notice", find('[data-automation-notice="notice-ready"]')!); await until(() => release !== priorAck, "held notice ack"); const oldAck = release!;
  account = "account-b"; heldPath = null; rerender(); await ready(); oldAck(); await pause(30); assert(find("[data-automation-unread]")?.textContent?.endsWith("0") && !find('[data-automation-notice="notice-ready"]'), "old ack cannot leak notice or unread updates");
  const beforeUnmount = requests.length; unmount(); tickPoll(); await pause(20); assert(intervals.size === 0 && requests.length === beforeUnmount, "unmount cleans read timers");
  reports.push("account-switch-delayed-state-preview-history-notices-invalidated-unmount-poll-cleanup");

  reset(); state.config = config(baseInput, 7); mount(); await ready(); action("open-automation");
  heldPath = "PUT /automation/recommendation"; action("save-disabled-automation"); await until(() => release, "held free save");
  const disabledBody = requests.at(-1)!.body;
  assert(Object.keys(disabledBody.input!).length === Object.keys(baseInput).length && disabledBody.expectedRevision === 7, "saved-config form only sends exact input DTO, not metadata");
  assert((find('[data-action="toggle-automation-details"]') as HTMLButtonElement).disabled && (find('[data-action="open-automation"]') as HTMLButtonElement).disabled && (find('[data-action="close-automation"]') as HTMLButtonElement).disabled, "cannot dismiss saving editor through alternate header");
  const releaseDisabled = release!; heldPath = null; unmount(); releaseDisabled(); await pause(30); assert(!find("[data-automation-panel]") && intervals.size === 0, "save after unmount cannot restore UI");
  reports.push("saved-config-exact-input-no-metadata-save-dialog-lock-unmount-response");

  reset(); state.config = { ...config({ ...baseInput, enabled: true, collect: false }), recommendationOnlyAuthorized: false }; mount(); await ready(); action("toggle-automation-details");
  assert(find("[data-automation-confirmation-required]") && text().includes(tx.needsConfirmation), "old pure authorization does not appear active with the new worker");
  reset(); delete state.recommendationOnlyAvailable; mount(); await ready(); action("open-automation");
  assert((find('[role="switch"]') as HTMLButtonElement).disabled, "older server without scoped capability cannot enable new mode"); action("close-automation");
  reset(); statuses["GET /automation"] = 404; mount(); action("toggle-automation-details"); await until(() => text().includes(tx.missing), "unsupported server"); action("automation-open-recommendations"); assert(recommendationsOpened === 1 && writes().length === 0, "404 graceful manual remains");
  statuses["GET /automation"] = 200; action("retry-automation-state"); await ready();
  reset(); heldPath = "GET /automation"; mount(); action("toggle-automation-details"); await until(() => release && deadlineCallback, "held state deadline");
  const lateRead = release!; flushSync(() => deadlineCallback!());
  await until(() => text().includes(tx.readTimeout) && find('[data-action="toggle-automation-details"]')?.getAttribute("aria-busy") === "false", "timeout ends loading");
  heldPath = null; state.unreadCount = 0; action("retry-automation-state"); await ready(); lateRead(); await pause(20);
  assert(find("[data-automation-unread]")?.textContent === "0" && writes().length === 0, "retry is read-only and stale reply cannot overwrite it");
  reports.push("missing-server-graceful-manual-retry");
  return { scenarios: reports, noRealNetwork: true, writes: writes().length };
};
(window as unknown as { phase3Screenshot: (mode: string) => Promise<void> }).phase3Screenshot = async (mode) => {
  reset(); await i18n.changeLanguage(mode === "zh" || mode === "unavailable-zh" ? "zh-CN" : "en");
  if (mode === "worker-off") { state.config = config({ ...baseInput, enabled: true }); state.recommendationOnlyAvailable = false; }
  if (mode === "unavailable-zh") { state.recommendationOnlyAvailable = false; state.usage = { dayCredits: 0, monthCredits: 0, dayRequests: 0, monthRequests: 0 }; }
  mount(); await ready();
  if (["default", "worker-off", "unavailable-zh"].includes(mode)) action("toggle-automation-details");
  if (mode === "preview" || mode === "zh") { await editEnabled(); await preview(); }
  if (mode === "history") { action("open-automation-history"); await until(() => find('[data-automation-run="run-1"]'), "screenshot history"); action("automation-run-detail", find('[data-automation-run="run-2"]')!); await until(() => text().includes("collect-run-2"), "screenshot detail"); action("open-automation-notices"); await until(() => find('[data-automation-notice="notice-ready"]'), "screenshot notices"); }
};
