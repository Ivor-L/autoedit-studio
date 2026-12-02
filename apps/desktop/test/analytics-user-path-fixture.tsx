import React from "react";
import { createRoot } from "react-dom/client";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { api } from "../src/lib/api";
import { AnalyticsWorkspace } from "../src/features/content-factory/AnalyticsWorkspace";
import { WorkStyleSuggestions } from "../src/features/content-factory/WorkStyleSuggestions";
import type { StyleLearningState, StyleLearningCommand, ChatMessage } from "@pi-desktop/shared";
import type { PublishRecord, MetricSnapshot, Metrics, ReviewConclusion, ContentReview } from "../src/features/content-factory/publishAnalytics";
import { setProfileScope } from "../src/features/content-factory/profileScope";
import { ensureFactoryLoaded, resetFactoryForTests } from "../src/features/content-factory/store";
import "../src/styles/tokens.css";
import "../src/styles/ui-kit.css";
import "../src/features/content-factory/publish-analytics.css";
const check = (value: unknown, message: string) => { if (!value) throw new Error(message); };
const root = createRoot(document.getElementById("root")!);
const i18n = createInstance();
await i18n.init({ lng: "en", resources: { en: { translation: {} }, "zh-CN": { translation: {} } } });
let account = "owner", records: PublishRecord[] = [], snapshots: MetricSnapshot[] = [], mode: ReviewConclusion = "insufficient_samples";
const writes: Array<{ path: string; body: Record<string, unknown> }> = [], actions: Array<{ action: string; review: ContentReview }> = [], styleWrites: StyleLearningCommand[] = [];
const project = { id: "work", title: "Original work", createdAt: "2026-12-01", profileId: "profile", accountId: "owner", scriptId: "selected-script", avatarId: "selected-avatar", editChoices: { preset: "serif" }, writeDetails: { opening: "Old unused opening" }, publishCopy: { platforms: [{ platform: "抖音", titles: ["Unselected title"], covers: [], openings: ["Unselected opening"] }] }, steps: [] };
const style: StyleLearningState = { version: 1, adjustments: [], corpus: [], editSignals: [], acknowledgedProjects: [], lastDistilledAt: null, distilledCorpusIds: [], candidate: null, versions: [] };
const proposal: ChatMessage = { createdAt: "2026-12-01", id: "proposal", role: "assistant", status: "complete", content: '```nexcut-style\n{"rule":"State the result first","kind":"structure","example":{"before":"Long preface","after":"The result"}}\n```' };
Object.assign(api, {
  loadNexcutFactory: async () => null, saveNexcutFactory: async () => {},
  nexcutAccountStatus: async () => ({ loggedIn: true, user: { id: account } }),
  nexcutStyleLearning: async (_name: string, command?: StyleLearningCommand) => { if (command) { styleWrites.push(command); if (command.action === "propose-adjustment") style.adjustments = [{ ...command.input, id: "rule", stage: "observed", evidence: [], createdAt: "2026-12-01", updatedAt: "2026-12-01" }]; if (command.action === "set-adjustment") style.adjustments[0].stage = command.stage; } return style; },
});
setProfileScope("owner", "profile", "profile");
await ensureFactoryLoaded();
resetFactoryForTests({ version: 1, projects: [project], scripts: [{ id: "selected-script", title: "Selected publication title", body: "Actual first paragraph.\nStill the opening.\n\nSecond paragraph is not the opening.", updatedAt: "2026-12-01" }] });
let holdPublic: (() => void) | undefined, paused = false;
let publicationMode = "ok", publicationCalls = 0;
let paidMode = "ok"; const paidBodies: Array<{ path: string; operationId: string }> = [];
window.fetch = async (input: RequestInfo | URL, init: RequestInit = {}) => {
  const url = new URL(String(input)), path = url.pathname.replace("/api/cloud/content", "");
  check(url.searchParams.get("profileId") === "profile", "Every analytics call carries profile query");
  const body = typeof init.body === "string" ? JSON.parse(init.body) : null;
  let data: unknown;
  if (["/metrics/public", "/metrics/ocr", "/reviews"].includes(path)) {
    const operationId = init.body instanceof FormData ? String(init.body.get("operationId")) : body.operationId;
    paidBodies.push({ path, operationId });
    if (paidMode === "402") return new Response(JSON.stringify({ ok: false, error: { code: "INSUFFICIENT_CREDITS", message: "Controlled paid402" } }), { status: 402 });
    if (paidMode === "timeout") throw new DOMException("Controlled paid timeout", "TimeoutError");
    if (paidMode === "malformed") return new Response("{");
    if (paidMode === "failed") return new Response(JSON.stringify({ ok: true, data: { status: "failed", jobId: "failed-job", result: {}, credits: 2, error: "Controlled terminal failure" } }));
  }
  if (path.endsWith("/quote")) data = { totalCredits: 2, sufficient: true, estimateOnly: true };
  else if (path === "/publish-records" && init.method === "POST") { publicationCalls++;
    if (publicationMode === "402") return new Response(JSON.stringify({ ok: false, error: { code: "INSUFFICIENT_CREDITS", message: "Controlled402" } }), { status: 402 });
    if (publicationMode === "timeout") throw new DOMException("Controlled publication timeout", "TimeoutError");
    if (publicationMode === "malformed") return new Response("{");
    check(body.publishedAt.endsWith("Z"), "Timestamp is UTC wire format"); const known = records.find(row => row.platform === body.platform && row.url === body.url && row.publishedAt === body.publishedAt);
    const row = known ?? { ...body, id: records.length ? "record-" + (records.length + 1) : "record", profileId: "profile" };
    if (!known) records = [...records, row]; writes.push({ path, body }); data = { record: row }; }
  else if (path === "/publish-records") data = { items: records };
  else if (path === "/metrics/snapshots" && init.method === "POST") { check(body.confirmed && body.operationId.length >= 16, "Confirmed/idempotent snapshot"); if (body.source === "screenshot") check(body.ocrJobId === "ocr-job", "Screenshot receipt attached"); writes.push({ path, body }); const snapshot = { ...body, id: "snapshot-" + snapshots.length, profileId: "profile", projectId: "work", platform: "抖音", capturedAt: "2026-12-01T00:00:00Z", derived: {} }; snapshots.push(snapshot); data = { snapshot }; }
  else if (path === "/metrics/snapshots") data = { items: snapshots };
  else if (path === "/metrics/reminders") data = { items: [{ recordId: "record", projectId: "work", profileId: "profile", platform: "抖音", window: "24h", dueAt: "2026-12-01" }] };
  else if (path === "/reviews/weekly") data = { profileId: "profile", weekStart: "2026-11-30", publishedCount: records.length, completedCount: null, productionSeconds: null, strongestContent: null, cohorts: [], experiment: null };
  else if (path === "/metrics/ocr") { check(init.body instanceof FormData && init.body.get("file") instanceof File, "Actual screenshot form"); data = { status: "completed", jobId: "ocr-job", result: { metrics: { views: 800, completion: .6 } }, credits: 2 }; }
  else if (path === "/metrics/public") { if (paused) await new Promise<void>(resolve => { holdPublic = resolve; }); snapshots.push({ id: "public-snapshot", recordId: "record", projectId: "work", profileId: "profile", platform: "抖音", window: body.window, source: "public", metrics: { likes: 5 }, capturedAt: "2026-12-01T00:00:00Z", derived: {} }); data = { status: "completed", jobId: "fetch-job", result: { metrics: { likes: 5 } }, credits: 2 }; }
  else if (path === "/reviews/preview" || path === "/reviews") data = { id: path === "/reviews" ? "review" : undefined, profileId: "profile", projectId: "work", cohorts: [{ platform: "抖音", contentType: "presenter", isSponsored: false, window: "72h", sampleCount: mode === "scale" ? 4 : 1, stats: { likes: { n: 1, median: 5, p75: 5 }, views: { n: 0, median: null, p75: null }, interactions: { n: mode === "scale" ? 4 : 1, median: 20, p75: 30 }, interactionsRelativeToProfileMedian: { n: mode === "scale" ? 4 : 0, median: mode === "scale" ? 1.5 : null, p75: mode === "scale" ? 2 : null } }, members: [{ recordId: "record", projectId: "work", metrics: { views: 100 }, uncertain: false }], memoryEligible: mode === "scale" }], conclusion: mode, summary: mode === "scale" ? "Continue this evidence-backed series" : "Data only", memoryEligible: mode === "scale", uncertain: false, experiment: mode === "scale" ? { variable: "opening", hypothesis: "Lead with the result", successCriterion: "Exceed the median", window: "72h" } : null };
  else if (path.endsWith("/memory/actions")) { check(body.confirmed === true && body.refId === "review", "Memory is explicit and evidence-linked"); writes.push({ path, body }); data = { memory: [] }; }
  else throw new Error("Unexpected fixture request: " + path);
  return new Response(JSON.stringify({ ok: true, data }), { status: 200 });
};
const render = () => root.render(<I18nextProvider i18n={i18n}><AnalyticsWorkspace key={account} project={project} profileId="profile" onRecords={items => { check(items.every(item => item.projectId === "work"), "Synced records belong to this Work"); }} onAction={(action, review) => actions.push({ action, review })} /><WorkStyleSuggestions key={account + "style"} name="voice" projectId="work" accountId={account} messages={[proposal]} /></I18nextProvider>);
const wait = async (fn: () => unknown) => { const end = performance.now() + 8000; while (!fn()) { if (performance.now() > end) throw new Error("Timed out: " + fn); await new Promise(resolve => setTimeout(resolve, 20)); } };
const input = (node: HTMLInputElement, value: string) => { check(node, "Input exists"); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(node, value); node.dispatchEvent(new Event("input", { bubbles: true })); node.dispatchEvent(new Event("change", { bubbles: true })); };
const button = (text: string) => [...document.querySelectorAll<HTMLButtonElement>("button")].find(node => node.textContent?.startsWith(text));
const click = async (text: string) => { await wait(() => button(text) && !button(text)!.disabled); button(text)!.click(); };
(window as unknown as { probe: () => Promise<unknown> }).probe = async () => {
  render(); await wait(() => document.querySelector("[data-analytics-workspace]"));
  check(styleWrites.length === 0, "Rendering a preference never adopts it");
  input(document.querySelector<HTMLInputElement>('[aria-label="Published URL"]')!, "https://www.douyin.com/video/1234567890");
  await click("Mark published"); await wait(() => records.length === 1 && document.body.textContent?.includes("Data snapshots") || document.querySelector(".cf-metrics-inputs"));
  check(records[0].attribution.opening === "Actual first paragraph.\nStill the opening.", "P3.4 publication freezes actual selected opening");
  check(records[0].attribution.title === "Selected publication title" && records[0].attribution.avatarId === "selected-avatar" && records[0].attribution.presetId === "serif", "P3.4 actual selected title/avatar/preset frozen");
  check((records[0].attribution.topic as { title: string }).title === project.title && !JSON.stringify(records[0].attribution.opening).includes("Unselected"), "P3.4 own topic and actual opening not unadopted candidates");
  await wait(() => document.querySelector(".cf-metrics-inputs input"));
  const count = document.querySelectorAll<HTMLInputElement>(".cf-metrics-inputs input"); input(count[2], "0");
  await click("Save metrics"); await wait(() => snapshots.length === 1);
  check(Object.keys(snapshots[0].metrics).join() === "likes" && snapshots[0].metrics.likes === 0, "Missing remains absent, zero remains zero");
  const file = new File([new Uint8Array([137, 80, 78, 71])], "dashboard.png", { type: "image/png" });
  const transfer = new DataTransfer(); transfer.items.add(file); const fileInput = document.querySelector<HTMLInputElement>('input[type="file"]')!; fileInput.files = transfer.files; fileInput.dispatchEvent(new Event("change", { bubbles: true }));
  await click("Read dashboard screenshot"); await wait(() => button("Confirm & save"));
  check(snapshots.length === 1, "OCR never saves before confirmation");
  await click("Confirm & save"); await wait(() => snapshots.length === 2);
  check(snapshots[1].source === "screenshot" && snapshots[1].metrics.completion === .6, "Confirmed OCR units/provenance");
  await click("Fetch public metrics"); await wait(() => document.querySelector(".cf-metric-history")?.textContent?.includes("Public"));
  check(snapshots.length === 3 && snapshots[2].source === "public", "Public result stays public, no manual duplicate");
  await click("Comparable baseline"); await wait(() => document.body.textContent?.includes("Insufficient samples; data only"));
  check(!button("Apply suggestion"), "No action with insufficient data");
  mode = "scale"; await click("AI review"); await wait(() => button("Apply suggestion"));
  check(document.querySelector(".cf-cohort-stats")?.textContent?.includes("Interactions relative to profile median") && document.querySelector(".cf-cohort-stats")?.textContent?.includes("1.5×"), "P3.6 missing-view comparison has localized relative-interaction label and multiplier");
  await click("Apply suggestion"); check(actions[0].action === "new-series", "Executable outcome passed to Work");
  await click("Confirm profile memory"); await wait(() => writes.some(item => item.path.endsWith("/memory/actions")));
  await click("Save as a lasting style preference"); await wait(() => styleWrites.length === 2);
  check(styleWrites[0].action === "propose-adjustment" && styleWrites[1].confirmed && style.adjustments[0].stage === "kept", "Explicit preference confirmation activates rule");
  const snapshotIds = snapshots.map(item => item.id);
  input(document.querySelector<HTMLInputElement>('[aria-label="Published URL"]')!, "https://www.douyin.com/video/2234567890");
  await click("Mark published"); await wait(() => records.length === 2);
  check(records[0].platform === records[1].platform && records[0].id !== records[1].id && records[0].url !== records[1].url, "Two actual same-platform publications retain distinct identities");
  const platform = document.querySelector<HTMLButtonElement>('button[aria-label="Platform"]')!;
  check(platform, "Shared platform menu exists"); platform.click();
  await wait(() => [...document.querySelectorAll<HTMLElement>('[role="option"],[role="menuitemradio"],.settings-menu-select-option')].some(node => node.textContent?.trim() === "B站"));
  [...document.querySelectorAll<HTMLElement>('[role="option"],[role="menuitemradio"],.settings-menu-select-option')].find(node => node.textContent?.trim() === "B站")!.click();
  input(document.querySelector<HTMLInputElement>('[aria-label="Published URL"]')!, "https://www.bilibili.com/video/BV1xx411c7mD");
  await click("Mark published"); await wait(() => records.length === 3);
  check(records[2].platform === "B站" && records[2].url.includes("bilibili.com/video/"), "Bilibili option reaches publication API unchanged");
  check(snapshots.map(item => item.id).join() === snapshotIds.join() && snapshots.every(item => item.recordId === "record"), "Repeat publication never moves original metric evidence");
  await wait(() => document.querySelectorAll(".cf-publish-record").length === 3);
  check(new Set([...document.querySelectorAll<HTMLAnchorElement>(".cf-publish-record a")].map(node => node.href)).size === 3, "All publication links remain independently inspectable");
  return { records: records.length, snapshots: snapshots.length, scenarios: 10, realNetwork: false };
};
(window as unknown as { language: (value: string) => Promise<void> }).language = async (language: string) => {
  await i18n.changeLanguage(language);
  await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  const ratio = document.querySelector('[data-stat-field="interactionsRelativeToProfileMedian"]');
  check(ratio?.textContent?.includes(language.startsWith("zh") ? "互动量相对本画像中位数" : "Interactions relative to profile median") && ratio?.textContent?.includes("1.5×"), "P3.6 localized multiplier remains truthful");
};

(window as unknown as { publicationFailureProbe: () => Promise<unknown> }).publicationFailureProbe = async () => {
  // Stay on the real mounted form; failed submission retains identical frozen attribution.
  for (const failure of ["402", "timeout", "malformed"]) {
    await wait(() => document.querySelector<HTMLInputElement>('[aria-label="Published URL"]')!.value === "");
    const before = records.length, count = publicationCalls;
    input(document.querySelector<HTMLInputElement>('[aria-label="Published URL"]')!, "https://www.bilibili.com/video/BV1xx411c7mD?retry=" + failure);
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    publicationMode = failure; await click("Mark published"); await wait(() => document.querySelector('[role="alert"]'));
    check(records.length === before && publicationCalls === count + 1, "Publication failure has no extra write");
    publicationMode = "ok"; await click("Mark published"); await wait(() => records.length === before + 1);
    const saved = records.at(-1)!;
    check(saved.attribution.opening === "Actual first paragraph.\nStill the opening." && saved.attribution.title === "Selected publication title", "Explicit retry retains actual frozen publication evidence");
    check(publicationCalls === count + 2, "Only explicit retry dispatched");
    await wait(() => document.querySelector<HTMLInputElement>('[aria-label="Published URL"]')!.value === "" && !document.querySelector('[role="alert"]'));
  }
  return { retries: 3, records: records.length };
};

(window as unknown as { paidRetryProbe: () => Promise<unknown> }).paidRetryProbe = async () => {
  const actions = [["/metrics/public", "Fetch public metrics"], ["/metrics/ocr", "Read dashboard screenshot"], ["/reviews", "AI review"]];
  for (const [path, action] of actions) {
    const before = paidBodies.filter(row => row.path === path).length;
    paidMode = "failed"; await click(action);
    await wait(() => paidBodies.filter(row => row.path === path).length === before + 1 && !button(action)!.disabled);
    const first = paidBodies.filter(row => row.path === path).at(-1)!.operationId;
    paidMode = "ok"; await click(action);
    await wait(() => paidBodies.filter(row => row.path === path).length === before + 2 && !button(action)!.disabled);
    const second = paidBodies.filter(row => row.path === path).at(-1)!.operationId;
    check(first !== second, "P3.7 explicit retry after terminal failure uses new operation: " + path);
    for (const failure of ["402", "timeout", "malformed"]) {
      const start = paidBodies.filter(row => row.path === path).length;
      paidMode = failure; await click(action);
      await wait(() => paidBodies.filter(row => row.path === path).length === start + 1 && !button(action)!.disabled);
      const rejected = paidBodies.filter(row => row.path === path).at(-1)!.operationId;
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      check(paidBodies.filter(row => row.path === path).length === start + 1, "No automatic retry after error");
      paidMode = "ok"; await click(action);
      await wait(() => paidBodies.filter(row => row.path === path).length === start + 2 && !button(action)!.disabled);
      const retried = paidBodies.filter(row => row.path === path).at(-1)!.operationId;
      check(failure === "402" ? rejected !== retried : rejected === retried, "P3.7 known rejection renews but unknown retains paid identity: " + path + failure);
    }
  }
  return { retries: 3 };
};

(window as unknown as { weeklyReportProbe: () => Promise<unknown> }).weeklyReportProbe = async () => {
 const details = document.querySelector<HTMLDetailsElement>("[data-weekly-review]")!;
 check(details, "Weekly report is available"); details.open = true;
 await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
 check(document.querySelector('[data-action="weekly-ai-review"]'), "P3.8 weekly report exposes explicit paid interpretation");
 return { available: true };
};
