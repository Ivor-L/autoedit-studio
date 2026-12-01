import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { catalogs, flattenCatalog } from "@pi-desktop/i18n";
import { ContentFactoryPage } from "../../apps/desktop/src/features/content-factory/ContentFactoryPage";
import { EditPage } from "../../apps/desktop/src/features/autoedit/AutoeditPages";
import { PresetsPage } from "../../apps/desktop/src/features/autoedit/AutoeditPresets";
import { isContentFactoryPage } from "../../apps/desktop/src/features/content-factory/pages";
import { createProject } from "../../apps/desktop/src/features/content-factory/flows";
import { clearPolledCache, primePolledCache, usePolled } from "../../apps/desktop/src/features/content-factory/shared";
import type { TopicBrief } from "../../apps/desktop/src/features/content-factory/discovery";
import { currentFactory, setFactoryFocus } from "../../apps/desktop/src/features/content-factory/store";
import { useAppStore } from "../../apps/desktop/src/stores/app-store";

// Content-factory user path in a real renderer: real pages, store, cloud client and engine
// hand-off; only the edges are faked — the preload IPC bridge and the network (fetch).

type Json = Record<string, unknown>;
const ENGINE = "http://127.0.0.1:47321";
const CLOUD = `${ENGINE}/api/cloud/content`;
const saved: Json[] = [];
const opened: string[] = [];
const revealedStyles: unknown[] = [];
const requests: { method: string; path: string; body?: Json }[] = [];
let sourceMode: "normal" | "held" | "paged" = "normal";
let releaseSource: (() => void) | null = null;
let scriptFailure = false;
let creatorMode: "success" | "failed" | "held" = "success";
let releaseCreator: (() => void) | null = null;
const backend = {
  loginRequired: false,
  linkPolls: 0,
  radarSaveFailures: 0,
  radarRuns: 0,
  radarPolls: 0,
  radarFailJob: false,
  radarConfig: { keywords: ["口播"], creators: [{ id: "c-old", name: "老王", platform: "抖音", accountRef: "sec-123", enabled: false, followerCount: 12800 }], platforms: ["抖音"], schedule: "weekly@0@09:00" },
  inspirations: [
    { id: "i1", title: "三秒开头", body: "开头先抛一个反常识的问题", sourceType: "MANUAL", platform: "抖音", author: "老王", summary: "开头先抛问题" },
  ] as Json[],
  presenterJobs: [] as Json[],
};
const chosenBrief: TopicBrief = {
  version: 1, recommendationId: "rec-bakery", batchId: "batch-bakery", directionId: "dir-bakery", directionRevision: 1,
  title: "团购来了很多客为什么还不赚钱", angle: "从毛利和复购区分客流与有效获客", audience: "小店老板", goal: "建立信任", platform: "抖音", format: "口播",
  reason: "符合门店经营经验，可以展示真实成本", outline: ["拆解成本", "说明复购"], missingEvidence: ["补充一次真实团购的成本"],
  sources: [{ id: "radar-creator", title: "雷达博主结果", platform: "抖音", summary: "一个门店案例", evidence: "text" }], createdAt: "2026-11-25T08:00:00Z",
};
const alternativeBrief: TopicBrief = { ...chosenBrief, recommendationId: "rec-bakery-angle", batchId: "batch-bakery-angle", title: "什么时候不适合做低价团购", angle: "从产能与履约成本判断适用边界" };
const directionFixture = { id: "dir-bakery", revision: 1, updatedAt: "2026-11-25T08:00:00Z", name: "门店经营", identity: "烘焙店老板", audience: "小店老板", valueProposition: "少走弯路", goal: "建立信任", platform: "抖音", format: "口播", resources: "门店实拍", boundaries: "不编造数据", pillars: ["复购"], keywords: ["门店复购"] };
const engineCalls: string[] = [];

window.piDesktop = {
  platform: "darwin",
  on() { return () => {}; },
  async invoke(channel: string, ...args: unknown[]) {
    if (channel === "pi-desktop/nexcut/account/status") return { ok: true, data: { billing: true, loggedIn: true, balance: 100, user: { id: "fixture-user", name: "Fixture" } } };
    if (channel === "pi-desktop/nexcut/factory/load") return { ok: true, data: null };
    if (channel === "pi-desktop/nexcut/factory/save") { saved.push(args[0] as Json); return { ok: true, data: undefined }; }
    if (channel === "pi-desktop/nexcut/styles/reveal") { revealedStyles.push(args[0]); return { ok: true, data: undefined }; }
    if (channel === "pi-desktop/nexcut/styles/read") {
      const text = (title: string) => `${title}：\n人称：以"你"为主轴，直接对观众说话。\n1. 第一句就抛出和钱包有关的钩子。\n2. 术语后面马上翻成大白话。\n示例（自编）："通胀，说白了就是钱不经花了。"\n写之前自查：\n□ 第一句能让人停下来吗？\n□ 每个术语都解释了吗？`;
      return { ok: true, data: { name: args[0], summary: "从你的钱包切入，用数据和比喻把财经讲成大白话", sampleCount: 0, profile: {
        languageDna: text("语气"), structurePatterns: text("开头三秒钩子"), cognitiveFramework: text("选题"),
        materialStrategy: text("数据"), visualStyleGuide: text("画面"), writingDna: text("核心要点"),
      } } };
    }
    if (channel === "pi-desktop/nexcut/styles/list") {
      return { ok: true, data: [{ name: "公众号", sampleCount: 24, distilled: true, summary: "冷静克制，短句多", updatedAt: null }, { name: "朋友圈", sampleCount: 3, distilled: false, summary: "", updatedAt: null }, { name: "财经博主", sampleCount: 0, distilled: true, summary: "从你的钱包切入，用数据和比喻把财经讲成大白话", updatedAt: "2026-11-25", builtin: true }] };
    }
    return { ok: false, error: { code: "UNEXPECTED", message: `Unexpected fixture IPC: ${channel}` } };
  },
} as unknown as typeof window.piDesktop;
window.open = ((url: string) => { opened.push(url); return null; }) as typeof window.open;

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const ok = (data: unknown) => reply(200, { ok: true, data });

window.fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
  const url = String(input);
  const method = init.method ?? "GET";
  const body = typeof init.body === "string" ? (JSON.parse(init.body) as Json) : undefined;
  requests.push({ method, path: url.replace(ENGINE, ""), body });
  if (url.startsWith(CLOUD)) {
    if (backend.loginRequired) return reply(401, { detail: "Not authenticated" });
    const path = url.slice(CLOUD.length);
    if (path === "/transcriptions/capabilities") return ok({ version: 1, execution: "local", available: true });
    if (method === "GET" && path === "/automation") return ok({ config: null, usage: { dayCredits: 0, monthCredits: 0, dayRequests: 0, monthRequests: 0 }, workerAvailable: false, legacyScheduleActive: false, unreadCount: 1 });
    if (method === "GET" && path.startsWith("/automation/notices")) return ok({ items: [{ id: "notice-ready", runId: "automation-run", kind: "ready", message: "新的个性化选题已准备好", createdAt: chosenBrief.createdAt, readAt: null, batchId: "batch-bakery" }], nextCursor: null });
    if (method === "PUT" && path === "/automation/notices/notice-ready/read") return ok({ item: { id: "notice-ready", runId: "automation-run", kind: "ready", message: "新的个性化选题已准备好", createdAt: chosenBrief.createdAt, readAt: "2026-11-25T09:00:00Z", batchId: "batch-bakery" } });

    if (method === "GET" && path.startsWith("/calendar?")) return ok({ items: [], workerAvailable: false, productionAvailable: false });
    if (method === "GET" && path.startsWith("/topics/library?")) return ok({ items: [], nextCursor: null });
    if (method === "GET" && path === "/direction") return ok({ direction: directionFixture, suggestedProfile: {}, radarConfig: backend.radarConfig });
    if (method === "GET" && path === "/topics/batches/latest") return ok({ batch: { id: "batch-bakery", directionId: "dir-bakery", directionRevision: 1, createdAt: chosenBrief.createdAt, sourceCount: 1, stale: false, items: [{ id: "rec-bakery", brief: chosenBrief, feedback: "none" }] } });
    if (method === "PUT" && path === "/topics/rec-bakery/feedback") return ok({ item: { id: "rec-bakery", brief: chosenBrief, feedback: body?.state } });
    if (method === "POST" && path === "/topics/angles/quote") return ok({ quoteId: "angle-quote", totalCredits: 4, balance: 100, modelKey: "fixture-model", expiresAt: "2099-11-25T08:00:00Z" });
    if (method === "POST" && path === "/topics/angles/run") return ok({ jobId: "angle-job", kind: "topic_reangle", status: "queued", credits: 4, stale: false, result: {} });
    if (method === "GET" && path === "/discovery/jobs/angle-job") return ok({ jobId: "angle-job", kind: "topic_reangle", status: "completed", credits: 4, stale: false, result: { batch: { id: "batch-bakery-angle", directionId: "dir-bakery", directionRevision: 1, createdAt: chosenBrief.createdAt, sourceCount: 1, stale: false, items: [{ id: alternativeBrief.recommendationId, parentRecommendationId: chosenBrief.recommendationId, brief: alternativeBrief, feedback: "none" }] } } });
    if (method === "PUT" && path === "/topics/rec-bakery-angle/feedback") return ok({ item: { id: alternativeBrief.recommendationId, parentRecommendationId: chosenBrief.recommendationId, brief: alternativeBrief, feedback: body?.state } });
    if (method === "GET" && path === "/scripts/capabilities") return ok({ outputFormats: ["titles_v1"], materials: true });
    if (method === "POST" && path === "/scripts/generate" && scriptFailure) return reply(503, { detail: "Controlled script failure" });
    if (method === "POST" && path === "/scripts/generate") return ok({ versions: body?.topicBrief ? [{ title: "团购成本", titles: ["团购成本", "团购来了人为什么没利润", "低价团购该怎么算账", "客流多不等于赚得多", "先算毛利再做团购"], script: "先算清成本。\n\n再看复购。" }]
      : [{ title: "问题开场", titles: ["问题开场", "观众的问题决定开头", "口播先讲哪个问题", "开头先回答观众", "让观众愿意听下去"], script: "第一种方案，先从观众的问题讲起。\n\n给出具体例子，再说明答案。" }, { title: "案例开场", titles: ["案例开场", "口播开头怎么写", "先用一个例子开场", "开头别急着介绍自己", "用真实案例讲清问题"], script: "大家好，今天讲讲口播开头怎么写。\n\n先讲一个真实的问题。" }] });

    if (method === "GET" && path.startsWith("/inspirations") && !path.includes("link-jobs")) {
      if (sourceMode === "held") await new Promise<void>((resolve) => { releaseSource = resolve; });
      if (sourceMode === "paged") {
        if (path.includes("cursor=100")) { await new Promise<void>((resolve) => { releaseSource = resolve; }); return reply(503, { detail: "Synthetic later page failed" }); }
        return ok({ items: backend.inspirations, nextCursor: "100" });
      }
      return ok({ items: backend.inspirations });
    }
    if (path === "/inspirations/text") {
      if (!String(body?.text ?? "").trim()) return reply(422, { detail: { code: "ERR_TEXT_EMPTY", message: "请输入灵感内容" } });
      const item = { id: `i-text-${backend.inspirations.length}`, title: String(body?.text).slice(0, 12), body: body?.text, sourceType: "MANUAL" };
      backend.inspirations.unshift(item);
      return ok({ inspiration: item, created: true });
    }
    if (path === "/inspirations/link") return ok({ jobId: "lj1", status: "queued" });
    if (path === "/inspirations/link-jobs/lj1") {
      backend.linkPolls += 1;
      if (backend.linkPolls < 2) return ok({ jobId: "lj1", status: "processing", inspirationIds: [] });
      if (!backend.inspirations.some((item) => item.id === "i-link")) {
        backend.inspirations.unshift({ id: "i-link", title: "链接里的爆款", body: "", sourceType: "LINK", sourceUrl: "https://v.douyin.com/abc", platform: "抖音" });
      }
      return ok({ jobId: "lj1", status: "completed", inspirationIds: ["i-link"] });
    }
    if (method === "DELETE" && path.startsWith("/inspirations/")) {
      backend.inspirations = backend.inspirations.filter((item) => `/inspirations/${item.id}` !== path);
      return ok(null);
    }
    if (path === "/avatars") {
      return ok({ items: [{ id: "a1", name: "小林", sourceType: "IMAGE", voiceUrl: "https://cdn.invalid/voice.mp3" }, { id: "a2", name: "无声", sourceType: "IMAGE" }] });
    }
    if (method === "GET" && path.startsWith("/presenter/jobs?")) return ok({ items: backend.presenterJobs });
    if (method === "POST" && path === "/presenter/jobs") {
      backend.presenterJobs.unshift({ jobId: "pj1", status: "completed", videoUrl: "https://cdn.invalid/pj1.mp4", createdAt: "2026-11-21T08:00:00Z" });
      return ok({ jobId: "pj1", jobIds: ["pj1"], segmentCount: 1 });
    }
    if (path === "/presenter/jobs/pj1") return ok(backend.presenterJobs[0]);
    if (path === "/radar") {
      if (method === "PUT") {
        if (backend.radarSaveFailures-- > 0) return reply(503, { detail: "Fixture save unavailable" });
        backend.radarConfig = body as unknown as typeof backend.radarConfig;
      }
      return ok({ config: backend.radarConfig, nextRunAt: null, serviceAvailable: true });
    }
    if (path === "/radar/creators/resolve" && creatorMode === "failed") return ok({ jobId: "creator-failed", status: "failed", credits: 2, result: {}, error: "未识别到博主，积分已退回" });
    if (path === "/radar/creators/resolve" && creatorMode === "held") await new Promise<void>(resolve => { releaseCreator = resolve; });
    if (path === "/radar/creators/resolve") return ok({ jobId: "creator-lookup-1", status: "completed", credits: 2, result: { creator: { id: "creator-xhs-canonical", name: "新博主", platform: "小红书", accountRef: "64abc1234567890123456789", enabled: true, avatarUrl: "https://cdn.invalid/creator.jpg", profileUrl: "https://www.xiaohongshu.com/user/profile/64abc1234567890123456789", followerCount: 0 } } });
    if (path === "/radar/suggest") return ok({ keywords: ["AI剪辑", "一键成片"], creators: [{ platform: "抖音", name: "剪辑工具测评", reason: "真实产品体验" }, { platform: "小红书", name: "AI效率工具", reason: "工具教程" }] });
    if (path === "/radar/run") {
      if (!body?.confirm) return ok({ requestCount: 2, totalCredits: 8, enabled: true, balance: 100, requiresConfirmation: true });
      backend.radarRuns += 1; backend.radarPolls = 0;
      return ok({ requestCount: 2, credits: 8, jobId: "radar-job", status: "queued" });
    }
    if (path === "/radar/jobs/radar-job") {
      backend.radarPolls += 1;
      if (backend.radarFailJob) return ok({ jobId: "radar-job", status: "failed", error: "Fixture collection failed", inspirationIds: [] });
      if (!backend.inspirations.some((item) => item.id === "radar-new")) backend.inspirations.unshift({ id: "radar-new", title: "采集完成的新灵感", body: "采集正文", sourceType: "keyword", sourceLabel: "口播", platform: "抖音" });
      return ok({ jobId: "radar-job", status: "completed", completedRequests: 2, requestCount: 2, inspirationIds: ["radar-new"] });
    }
  }
  if (url.startsWith(ENGINE)) engineCalls.push(url.slice(ENGINE.length));
  if (url === `${ENGINE}/api/effects`) return reply(200, ["frame", "circle", "blur", "tear", "spot"].map(mode => ({ id: `hook-${mode}`, name: mode, component: "Hook", desc: "", category: "开场", styles: ["财经", "科普"], sources: [], tags: [], notes: [], official: true, pending: false, usedBy: [], image: "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="90" height="160"><rect width="90" height="160" fill="gray"/></svg>'), video: null })));
  if ([`${ENGINE}/api/jobs`, `${ENGINE}/api/extractions`].includes(url)) return reply(200, []);
  if (url === `${ENGINE}/api/health`) return reply(200, { features: { localExtract: false } });
  if (url === `${ENGINE}/api/materials/folders`) return reply(200, [{ id: "samples", name: "样片", count: 2 }]);
  if (url === `${ENGINE}/api/presets`) {
    return reply(200, [
      { id: "kepu", title: "科普", summary: "", tags: ["科普"], official: true, base: "kepu", hooks: ["frame", "circle"], effectIds: [], sampleCount: 3, cover: null, synced: false },
      { id: "ai", title: "AI博主", summary: "", tags: ["AI"], official: true, base: "default", hooks: ["blur", "tear"], effectIds: [], sampleCount: 3, cover: null, synced: false },
    ]);
  }
  // An engine without the import endpoint (older auto-edit-lab).
  if (url === `${ENGINE}/api/uploads/from-url`) return reply(404, { error: "not found" });
  return reply(404, { error: "unknown fixture route" });
}) as typeof window.fetch;

await i18n.use(initReactI18next).init({
  lng: "zh-CN", fallbackLng: "en", keySeparator: false,
  resources: { "zh-CN": { translation: flattenCatalog(catalogs["zh-CN"]) } },
  interpolation: { escapeValue: false },
});
useAppStore.setState({ page: "inspiration", navStack: [{ page: "inspiration" }], navIndex: 0, sessions: [] });

function Fixture() {
  const page = useAppStore((s) => s.page);
  return <div className="app-shell" style={{ width: "100vw", height: "100vh" }}>
    <section className="main-pane" data-page={page} style={{ minWidth: 0 }}>
      {page === "edit" ? <EditPage /> : page === "presets" ? <PresetsPage /> : isContentFactoryPage(page) ? <ContentFactoryPage page={page} /> : <h1 data-other-page={page}>{page}</h1>}
    </section>
  </div>;
}
flushSync(() => createRoot(document.getElementById("root")!).render(<Fixture />));

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(predicate: () => unknown, message: string, timeout = 6000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) { if (predicate()) return; await pause(25); }
  throw new Error(`Timed out: ${message}`);
}
function assert(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
const text = () => document.body.textContent ?? "";
const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');
function buttonWith(label: string, scope: ParentNode = document): HTMLButtonElement {
  const found = [...scope.querySelectorAll<HTMLButtonElement>("button")].find((node) => node.textContent?.trim() === label || node.getAttribute("aria-label") === label);
  assert(found, `Missing button ${label}`);
  return found;
}
function click(node: HTMLElement) { flushSync(() => node.click()); }
function type(node: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = node instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(node, value);
  flushSync(() => node.dispatchEvent(new Event("input", { bubbles: true })));
}
// Manual projects and radar source cards are separate views, never duplicate lists.
const card = (title: string) => [...document.querySelectorAll<HTMLElement>(".cf-card.cf-idea")].find((node) => node.textContent?.includes(title));
const page = () => useAppStore.getState().page;

(window as unknown as { setFactoryPage: (value: string) => Promise<void> | void }).setFactoryPage = (value) => {
  if (value === "quiet-summary") {
    flushSync(() => useAppStore.getState().setPage("styles"));
    const title = "AI真的可以剪视频吗";
    const source = { id: "quiet-summary-source", title, body: title, sourceType: "text", platform: "文本" };
    backend.inspirations = [source, ...backend.inspirations.filter(item => item.id !== source.id)];
    primePolledCache("inspirations", backend.inspirations);
    return createProject({ inspirationId: source.id, inspirationTitle: title }).then(async (id) => {
      setFactoryFocus({ projectId: id }); flushSync(() => useAppStore.getState().setPage("projects"));
      await until(() => document.querySelector('[data-creation-reference] .cf-idea-summary'), "quiet source summary");
    });
  }
  if (value === "composer-focus") {
    flushSync(() => useAppStore.getState().setPage("styles"));
    flushSync(() => useAppStore.getState().setPage("inspiration"));
    return until(() => document.querySelector(".cf-composer-input"), "composer focus entry");
  }
  if (value === "script-setup") return createProject({ topic: "让口播开头更吸引人的三个方法" }).then(async (id) => {
    setFactoryFocus({ projectId: id }); flushSync(() => useAppStore.getState().setPage("projects"));
    await until(() => document.querySelector('[data-action="generate-script"]'), "compact script setup entry");
  });
  if (value === "script-options") return createProject({ topic: "让口播开头更吸引人的三个方法" }).then(async (id) => {
    setFactoryFocus({ projectId: id }); flushSync(() => useAppStore.getState().setPage("projects"));
    await until(() => document.querySelector('[data-action="generate-script"]'), "script options entry");
    click(document.querySelector<HTMLButtonElement>('[data-action="generate-script"]')!);
    await until(() => document.querySelectorAll("[data-script-version]").length === 2, "screenshot options ready");
    click(document.querySelector<HTMLButtonElement>('[data-script-version="1"]')!);
  });
  if (["radar", "radar-add", "radar-settings"].includes(value)) {
    flushSync(() => useAppStore.getState().setPage("styles"));
    flushSync(() => useAppStore.getState().setPage("inspiration"));
    return until(() => document.querySelector('[data-action="edit-direction"]'), "radar account and direction ready").then(async () => {
      click(buttonWith("找灵感"));
      await until(() => document.querySelector("[data-radar-kind]"), "radar cards ready");
      if (value !== "radar") {
        click(document.querySelector<HTMLButtonElement>(`[data-action="${value}"]`)!);
        await until(() => dialog(), "radar dialog ready");
      }
    });
  }
  // Radar results retain the read-before-use detail view.
  if (value === "idea-detail") {
    flushSync(() => useAppStore.getState().setPage("styles"));
    flushSync(() => useAppStore.getState().setPage("inspiration"));
    return until(() => buttonWith("找灵感"), "factory loaded").then(async () => {
      click(buttonWith("找灵感"));
      await until(() => card("雷达博主结果"), "radar results listed");
      click(card("雷达博主结果")!.querySelector<HTMLButtonElement>(".cf-idea-open")!);
      await until(() => document.querySelector("[data-idea-detail]"), "radar idea detail shown");
    });
  }
  // "style-detail" opens a built-in writing style.
  if (value === "style-detail") {
    flushSync(() => useAppStore.getState().setPage("styles" as never));
    return until(() => [...document.querySelectorAll<HTMLElement>(".cf-style")].some((node) => node.textContent?.includes("财经博主")), "styles listed")
      .then(() => {
        const card = [...document.querySelectorAll<HTMLElement>(".cf-style")].find((node) => node.textContent?.includes("财经博主"))!;
        click(card.querySelector<HTMLButtonElement>('[data-action="view-style"]')!);
        return until(() => document.querySelector('[data-style-detail="财经博主"] [data-dna="languageDna"] .cf-dna-item'), "style detail shown");
      });
  }
  // "project-new" opens a fresh project: the avatar picked last is already selected.
  if (value === "project-new") {
    return createProject({ topic: "新的一条口播" }).then((id) => {
      setFactoryFocus({ projectId: id });
      flushSync(() => useAppStore.getState().setPage("projects"));
    });
  }
  // "project" shows the first project's page (for the screenshot of the whole flow on one page).
  if (value === "project") {
    const first = currentFactory().projects[0];
    if (first) setFactoryFocus({ projectId: first.id });
    flushSync(() => useAppStore.getState().setPage("projects"));
    return;
  }
  flushSync(() => useAppStore.getState().setPage(value as never));
};


async function checkSelection(scope: ParentNode = document) {
  const groups = [...scope.querySelectorAll<HTMLElement>(".settings-segment-contrast")];
  assert(groups.length, "visible selection groups exist");
  const selectedSelector = '[aria-checked="true"], [aria-selected="true"], [aria-pressed="true"]';
  for (const group of groups) {
    const token = document.createElement("span");
    token.style.background = "var(--ds-text-primary)";
    token.style.color = "var(--ds-bg-primary)";
    token.style.fontWeight = "var(--font-weight-normal)";
    group.append(token);
    const expected = getComputedStyle(token);
    const fill = expected.backgroundColor, ink = expected.color, weight = expected.fontWeight;
    token.remove();
    const selected = [...group.querySelectorAll<HTMLButtonElement>(selectedSelector)];
    assert(selected.length > 0, "group retains a selected value");
    for (const button of selected) {
      await until(() => {
        const style = getComputedStyle(button);
        return style.backgroundColor === fill && style.color === ink && style.fontWeight === weight;
      }, `selected contrast: ${button.textContent}; expected ${fill}/${ink}`);
    }
    for (const button of group.querySelectorAll<HTMLButtonElement>("button")) {
      if (!button.matches(selectedSelector)) await until(() => { const style = getComputedStyle(button); return style.backgroundColor === "rgba(0, 0, 0, 0)" && style.fontWeight === weight; }, "unselected remains transparent with the same normal weight");
    }
  }
  return groups.length;
}
(window as unknown as { selectionPaintProbe: () => Promise<number> }).selectionPaintProbe = checkSelection;
(window as unknown as { selectionProbe: () => Promise<number> }).selectionProbe = async () => {
  const setPage = (window as unknown as { setFactoryPage: (page: string) => Promise<void> }).setFactoryPage;
  let checked = 0;
  await setPage("composer-focus");
  checked += await checkSelection();
  click(buttonWith("为你推荐"));
  await until(() => document.querySelector(".cf-topic-segments"), "recommendation filters shown");
  checked += await checkSelection();
  const filters = document.querySelectorAll<HTMLButtonElement>(".cf-topic-segments button");
  for (const button of filters) { click(button); assert(button.getAttribute("aria-checked") === "true", "filter aria updates"); checked += await checkSelection(); }
  await setPage("project-new");
  await until(() => document.querySelector("#cf-script-mode-ai"), "script selectors ready");
  checked += await checkSelection();
  click(document.querySelector<HTMLButtonElement>("#cf-script-mode-own")!);
  assert(document.querySelector("#cf-script-mode-own")?.getAttribute("aria-checked") === "true", "manual selection updates");
  checked += await checkSelection();
  click(document.querySelector<HTMLButtonElement>("#cf-script-mode-ai")!);
  for (const group of document.querySelectorAll<HTMLElement>('[data-ai-script-editor] .settings-segment-contrast:not(.cf-step-switch), .autoedit-text-pick, .autoedit-source-pick')) {
    const button = group.querySelector<HTMLButtonElement>('button[aria-checked="false"]');
    if (button) { click(button); assert(button.getAttribute("aria-checked") === "true", `option aria follows click: ${group.getAttribute("aria-label")} / ${button.textContent} / connected=${button.isConnected}`); checked += await checkSelection(); }
  }
  await setPage("radar-add");
  const kind = dialog()!.querySelector<HTMLButtonElement>('.settings-segment-contrast button[aria-checked="false"]')!;
  click(kind); assert(kind.getAttribute("aria-checked") === "true", "creator kind updates"); checked += await checkSelection();
  click(buttonWith("取消", dialog()!));
  await setPage("avatars");
  await until(() => document.querySelector("#nexcut-hub-tab-avatars"), "avatar entry ready");
  checked += await checkSelection();
  click(buttonWith("新建形象"));
  await until(() => dialog(), "avatar dialog ready");
  const type = dialog()!.querySelector<HTMLButtonElement>('.settings-segment-contrast button[aria-checked="false"]')!;
  click(type); assert(type.getAttribute("aria-checked") === "true", "avatar type updates"); checked += await checkSelection();
  click(buttonWith("取消", dialog()!));
  click(document.querySelector<HTMLButtonElement>("#nexcut-hub-tab-styles")!);
  await until(() => document.querySelector('#nexcut-hub-tab-styles[aria-selected="true"]'), "asset navigation updates");
  checked += await checkSelection();
  click(document.querySelector<HTMLButtonElement>("#nexcut-hub-tab-presets")!);
  await until(() => document.querySelector(".autoedit-tabs"), "preset filters ready");
  checked += await checkSelection();
  const effectTab = document.querySelector<HTMLButtonElement>('.autoedit-tabs button[aria-selected="false"]')!;
  click(effectTab); assert(effectTab.getAttribute("aria-selected") === "true", "preset filter updates"); checked += await checkSelection();
  await setPage("composer-focus");
  click(buttonWith("日历排期"));
  await until(() => document.querySelector<HTMLButtonElement>('[data-action="add-calendar-entry"]')?.disabled === false, "calendar account and data ready");
  checked += await checkSelection();
  const week = document.querySelector<HTMLButtonElement>('.cf-calendar-toolbar button[aria-checked="false"]')!;
  click(week); assert(week.getAttribute("aria-checked") === "true", "week selection updates"); checked += await checkSelection();
  await setPage("composer-focus");
  return checked + await checkSelection();
};

(window as unknown as { uiProbe: () => Promise<Json> }).uiProbe = async () => {
  // Exercise the real hook with a deferred read boundary, not mocked state internals.
  const host = document.createElement("div"); document.body.append(host);
  const hookRoot = createRoot(host);
  let observed: ReturnType<typeof usePolled<string[]>> | undefined;
  const pendingReads: { signal: AbortSignal; publish: (items: string[]) => void; resolve: (items: string[]) => void }[] = [];
  function ReadProbe() {
    observed = usePolled<string[]>((signal, publish) => new Promise((resolve) => { pendingReads.push({ signal, publish, resolve }); }), 0, "read-lifecycle-fixture");
    return null;
  }
  primePolledCache("read-lifecycle-fixture", ["cached"]);
  flushSync(() => hookRoot.render(<ReadProbe />));
  await until(() => pendingReads.length === 1, "hook read starts");
  assert(observed!.data?.[0] === "cached" && !observed!.loading, "cache appears before deferred refresh");
  const sameRead = observed!.reload(); const coalescedRead = observed!.reload();
  assert(sameRead === coalescedRead && pendingReads.length === 1, "refresh coalesces in flight");
  flushSync(() => observed!.setData(["local edit"])); pendingReads[0].resolve(["old server value"]);
  await until(() => pendingReads.length === 2, "local edit and explicit reload queue one trailing read");
  assert(observed!.data?.[0] === "local edit", "stale refresh cannot overwrite local edit");
  pendingReads[1].resolve(["local edit", "remaining sources"]); await sameRead;
  await until(() => observed!.data?.length === 2, "trailing refresh retains complete server library");
  const partialRead = observed!.reload(); await until(() => pendingReads.length === 3, "partial refresh starts");
  flushSync(() => pendingReads[2].publish(["first page"])); assert(observed!.data?.[0] === "first page", "page publishes before completion");
  pendingReads[2].resolve(["first page", "second page"]); await partialRead;
  await until(() => observed!.data?.length === 2, "complete result merges pages");
  const leaving = observed!.reload(); await until(() => pendingReads.length === 4, "read before unmount");
  flushSync(() => hookRoot.unmount()); await leaving;
  assert(pendingReads[3].signal.aborted, "unmount aborts read"); pendingReads[3].resolve(["late after unmount"]);
  let remounted: ReturnType<typeof usePolled<string[]>> | undefined;
  const remountRoot = createRoot(host);
  function CachedProbe() { remounted = usePolled<string[]>(null, 0, "read-lifecycle-fixture"); return null; }
  flushSync(() => remountRoot.render(<CachedProbe />));
  assert(remounted!.data?.join("|") === "first page|second page", "late unmounted result does not enter cache");
  flushSync(() => remountRoot.unmount()); host.remove();

  // 1. One manual input and one project grid; adding text/links associates a project directly.
  await until(() => card("三秒开头"), "idea list loaded");
  const composer = () => document.querySelector<HTMLTextAreaElement>(".cf-composer-input")!;
  composer().focus();
  const focusedInput = getComputedStyle(composer()), focusShell = getComputedStyle(document.querySelector(".cf-composer-box")!);
  assert(focusedInput.boxShadow === "none" && focusedInput.borderTopWidth === "0px" && focusShell.borderTopWidth === "1px", "composer has one outer focus boundary only");
  const addButton = () => document.querySelector<HTMLButtonElement>('[data-action="add-idea"]')!;
  assert(!dialog(), "projects start inline, without another create-project dialog");
  assert(!document.querySelector('[data-action="focus-project-input"],[data-add-project-card]') && !document.querySelector(".cf-filters"), "no add-work tile or duplicate lower idea list");
  assert(document.querySelectorAll("[data-project-grid]").length === 1, "one unified project grid");
  assert(addButton().disabled, "an empty box cannot be submitted");
  type(composer(), "讲开头");
  assert(!addButton().disabled, "a few words are enough");
  const firstAdd = addButton();
  flushSync(() => { firstAdd.click(); firstAdd.click(); });
  await until(() => page() === "projects" && document.querySelector<HTMLInputElement>('input[aria-label="作品名"]')?.value === "讲开头", "submitted idea opens its own project immediately");
  const shortProject = currentFactory().projects.find((item) => item.inspirationTitle === "讲开头");
  assert(shortProject && currentFactory().projects.filter(item => item.inspirationTitle === "讲开头").length === 1, "double submit owns exactly one project");
  click(document.querySelector<HTMLButtonElement>('[data-action="project-back"]')!);
  await until(() => card("讲开头") && composer().value === "", "Back returns to library with cleared input");
  sourceMode = "held"; releaseSource = null; clearPolledCache();
  flushSync(() => useAppStore.getState().setPage("styles")); flushSync(() => useAppStore.getState().setPage("inspiration"));
  assert(card("讲开头") && !document.querySelector(".cf-skel-card"), "local project appears before held source request");
  await until(() => releaseSource, "source read held"); sourceMode = "normal"; releaseSource!(); await until(() => card("三秒开头"), "source read finishes");
  sourceMode = "paged"; releaseSource = null; clearPolledCache();
  flushSync(() => useAppStore.getState().setPage("styles")); flushSync(() => useAppStore.getState().setPage("inspiration"));
  await until(() => releaseSource && card("三秒开头"), "first page appears before second completes");
  assert(!document.querySelector(".cf-skel-card"), "partial source page never stacks skeletons");
  releaseSource!(); await until(() => document.querySelector('[data-action="retry-inspirations"]'), "later page failure offers retry");
  assert(card("三秒开头") && card("讲开头"), "partial failure retains source and local cards");
  sourceMode = "normal"; click(document.querySelector<HTMLButtonElement>('[data-action="retry-inspirations"]')!);
  await until(() => !document.querySelector('[data-action="retry-inspirations"]'), "retry refresh succeeds without data loss");
  assert(requests.filter((item) => item.path === "/api/cloud/content/inspirations/text" && item.body?.text === "讲开头").length === 1, "double add creates one source");
  assert([...document.querySelectorAll('[data-project]')].filter((node) => node.getAttribute("data-project") === shortProject.id).length === 1, "manual item appears once");
  type(composer(), "做一期讲开头的口播，先抛问题再给答案，最后留个钩子");
  flushSync(() => composer().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })));
  await until(() => page() === "projects" && document.querySelector<HTMLInputElement>('input[aria-label="作品名"]')?.value?.startsWith("做一期讲开头的口播"), "Enter opens the submitted idea project");
  click(document.querySelector<HTMLButtonElement>('[data-action="project-back"]')!);
  await until(() => card("做一期讲开头的口播") && composer().value === "", "Back restores library after Enter");
  type(composer(), "https://v.douyin.com/abc");
  click(addButton());
  await until(() => document.querySelector('[data-link-job="lj1"]')?.textContent?.includes("正在解析链接") && composer().value === "", "link parses in the background as a pending card");
  await until(() => page() === "projects" && document.querySelector<HTMLInputElement>('input[aria-label="作品名"]')?.value === "链接里的爆款", "parsed link opens its corresponding project", 8000);
  click(document.querySelector<HTMLButtonElement>('[data-action="project-back"]')!);
  await until(() => card("链接里的爆款"), "parsed link project retained on Back");
  const linkRequests = requests.filter((item) => item.path.includes("link-jobs")).length;
  assert(currentFactory().projects.some((item) => item.inspirationId === "i-link"), "parsed links become projects without a Use action");

  // 2. Card hover actions: open the source, delete with confirmation.
  click(buttonWith("原链接", card("链接里的爆款")!));
  assert(opened.includes("https://v.douyin.com/abc"), "source link opened externally");
  const remove = buttonWith("删除", card("链接里的爆款")!);
  click(remove);
  assert(remove.getAttribute("aria-label") === "确认删除", "first click only arms delete");
  assert(!requests.some((item) => item.method === "DELETE"), "nothing deleted before confirming");
  click(remove);
  await until(() => !card("链接里的爆款"), "idea deleted after confirming");

  // 3. A historical manual source opens its project directly, without a detail/Use stop.
  click(card("三秒开头")!.querySelector<HTMLButtonElement>(".cf-idea-open")!);
  await until(() => page() === "projects" && document.querySelector<HTMLInputElement>('input[aria-label="作品名"]')?.value === "三秒开头", "manual idea opens its project directly");
  assert(!document.querySelector("[data-idea-detail]"), "manual projects skip read-before-use");
  const step = (id: string) => document.querySelector<HTMLElement>(`[data-step="${id}"]`)!;
  await until(() => document.querySelector('[data-creation-reference]')?.textContent?.includes("开头先抛问题"), "original idea stays in optional reference details");
  assert(!document.querySelector('[data-step="inspiration"]'), "no separate topic plate");
  const briefInput = () => step("script").querySelector<HTMLTextAreaElement>("[data-script-requirement]")!;
  await until(() => briefInput()?.value.includes("开头先抛一个反常识的问题"), "full source text prefills merged creative brief");
  assert(briefInput().getAttribute("aria-label") === "灵感/创作要求", "exact user-specified title");
  const requestedBrief = "围绕口播开头，先给结论，再举例，口语一点。";
  type(briefInput(), requestedBrief);
  assert(currentFactory().scripts.some(item => item.creationBrief === requestedBrief), "editing persists merged creative brief");
  await until(() => [...step("script").querySelectorAll("option")].some((node) => node.textContent === "公众号"), "distilled styles offered");
  assert(![...document.querySelectorAll("option")].some((node) => node.textContent === "朋友圈"), "undistilled styles are not offered");
  assert([...step("script").querySelectorAll("option")].some((node) => node.textContent === "财经博主"), "built-in styles are offered like the user's own");
  // The avatar column is open from the start (pick first, write later); only submit waits for a script.
  assert(!step("presenter").classList.contains("locked"), "the avatar can be picked before the script");
  assert(step("presenter").querySelector('[data-action="new-avatar"]'), "a new avatar can be added from the project");
  await until(() => step("presenter").textContent?.includes("无声"), "avatars listed");
  const submitButton = () => step("presenter").querySelector<HTMLButtonElement>('[data-action="submit-presenter"]')!;
  assert(submitButton().disabled, "presenter waits for a script");
  // AI 生成 / 我有文案: pasting your own script hides the generation controls.
  assert(step("script").querySelector('#cf-script-mode-ai')!.getAttribute("aria-checked") === "true", "an empty script starts as AI 生成");
  click(step("script").querySelector<HTMLButtonElement>('#cf-script-mode-own')!);
  assert(!step("script").textContent!.includes("写作风格") && !step("script").textContent!.includes("在对话里写"), "我有文案 is just the text");
  click(step("script").querySelector<HTMLButtonElement>('#cf-script-mode-ai')!);
  assert(step("script").textContent!.includes("写作风格"), "AI 生成 brings the controls back");
  assert(!step("script").textContent!.includes("在对话里写"), "no redundant script chat shortcut");
  assert(!step("script").querySelector('textarea[aria-label="正文"]'), "AI mode has no editable body");
  const materialArea = step("script").querySelector<HTMLElement>("[data-project-materials]")!;
  assert(materialArea && !materialArea.contains(briefInput()), "materials stay independent from idea/creative brief input");
  assert(briefInput().value === requestedBrief, "mode toggle preserves merged creative brief");
  const beforeLongBrief = requests.filter(item => item.path.endsWith("/scripts/generate")).length;
  type(briefInput(), "长".repeat(1001));
  assert((step("script").querySelector('[data-action="generate-script"]') as HTMLButtonElement).disabled && step("script").querySelector('[role="alert"]'), "over-limit brief blocked explicitly without truncation");
  assert(requests.filter(item => item.path.endsWith("/scripts/generate")).length === beforeLongBrief, "brief validation does not dispatch");
  type(briefInput(), requestedBrief);
  assert(!materialArea.querySelector('[data-action="toggle-materials"]'), "no material collapse/expand controls");
  click(materialArea.querySelector<HTMLButtonElement>('[data-action="paste-material"]')!);
  assert(!materialArea.querySelector("[data-material-dropzone]"), "paste mode has no file-drop panel below it");
  type(materialArea.querySelector<HTMLTextAreaElement>("[data-material-form] textarea")!, "My verified product facts: editing keeps the original file unchanged.");
  const requestsBeforeMaterial = requests.filter(item => item.method === "POST").length;
  click(materialArea.querySelector<HTMLButtonElement>('[data-action="save-material"]')!);
  assert(materialArea.querySelector(".project-materials-file-icon") && !materialArea.querySelector("[data-material-form]"), "paste creates a named material tile without extra fields");
  assert(requests.filter(item => item.method === "POST").length === requestsBeforeMaterial, "adding material causes no model/paid work");
  const beforeGenerate = requests.filter(item => item.path.endsWith("/scripts/generate")).length;
  const generate = step("script").querySelector<HTMLButtonElement>('[data-action="generate-script"]')!;
  flushSync(() => { generate.click(); generate.click(); });
  await until(() => step("script").querySelectorAll("[data-script-version]").length === 2, "two generated options");
  assert(requests.filter(item => item.path.endsWith("/scripts/generate")).length === beforeGenerate + 1, "double generate sends one job");
  assert(requests.filter(item => item.path.endsWith("/scripts/generate")).at(-1)?.body?.outputFormat === "titles_v1", "new service receives structured format");
  const written = requests.filter(item => item.path.endsWith("/scripts/generate")).at(-1)!.body!;
  assert(written.inspirationId === "i1" && !written.topic && written.requirement === requestedBrief, "merged requirements preserve original linked source identity");
  const submittedMaterials = requests.filter(item => item.path.endsWith("/scripts/generate")).at(-1)?.body?.materials as { text: string }[];
  assert(submittedMaterials.length === 1 && submittedMaterials[0].text.includes("original file unchanged"), "project materials actually accompany the same writing request");
  const results = step("script").querySelector<HTMLElement>("[data-script-options]")!;
  const setup = step("script").querySelector<HTMLElement>(".cf-script-settings")!;
  assert(results && !setup.contains(results) && results.classList.contains("cf-form-panel"), "results have their own plate below setup");
  assert(step("script").querySelector('[data-script-step="choose"]') && !briefInput(), "after generating, the card moves to step two (挑方案) and folds the request");
  assert(setup.querySelector(".cf-script-request-text")?.textContent === requestedBrief, "step two still shows the request it answered");
  assert(step("script").querySelectorAll("[data-script-title]").length === 10 && step("script").querySelectorAll(".cf-version-copy p").length === 4, "five titles precede readable paragraphs in each version");
  click(step("script").querySelector<HTMLButtonElement>('[data-script-card="1"] [data-script-title="1"]')!);
  assert(submitButton().disabled, "choosing a headline alone never chooses a script");
  assert(!step("script").querySelector('[data-script-version][aria-pressed="true"]') && submitButton().disabled, "generation does not auto-select a script");
  click(step("script").querySelector<HTMLButtonElement>('[data-script-version="1"]')!);
  await until(() => submitButton().title !== "先写好文案", "selected option feeds presenter script");
  const script = "大家好，今天讲讲口播开头怎么写。\n\n先讲一个真实的问题。";
  assert(step("script").querySelector('[data-script-version="1"]')?.getAttribute("aria-pressed") === "true", "chosen option marked");
  assert(currentFactory().scripts.some(item => item.body === script && item.mode === "ai"), "chosen script persists");
  const openedProjectId = currentFactory().projects.find(item => item.inspirationId === "i1")!.id;
  click(document.querySelector<HTMLButtonElement>('[data-action="project-back"]')!);
  await until(() => card("三秒开头"), "return before merged brief persistence check");
  click(card("三秒开头")!.querySelector<HTMLButtonElement>(".cf-idea-open")!);
  await until(() => step("script").querySelector('[data-script-step="choose"]'), "a Work with options reopens on step two");
  click(step("script").querySelector<HTMLButtonElement>('[data-action="edit-script-request"]')!);
  await until(() => briefInput()?.value === requestedBrief, "merged creative brief survives project reopening");
  assert(step("script").querySelector('[data-action="view-script-options"]')?.textContent === "查看方案（2）", "step one can return to the existing options without regenerating");
  assert(currentFactory().projects.find(item => item.inspirationId === "i1")!.id === openedProjectId, "reopen preserves exact project/source identity");
  type(step("script").querySelector<HTMLTextAreaElement>("[data-script-requirement]")!, "换一个开场角度");
  click(step("script").querySelector<HTMLButtonElement>('[data-action="generate-script"]')!);
  await until(() => step("script").querySelector('[data-script-step="choose"]'), "regeneration returns to step two");
  assert(currentFactory().scripts.some(item => item.body === script && item.mode === "ai"), "regeneration preserves selection");
  assert(step("script").querySelector(".cf-script-request-text")?.textContent === "换一个开场角度" && currentFactory().scripts.some(item => item.body === script && item.creationBrief === "换一个开场角度"), "regeneration retains merged brief and selected body independently");
  click(step("script").querySelector<HTMLButtonElement>('[data-action="edit-script-request"]')!);
  scriptFailure = true; click(step("script").querySelector<HTMLButtonElement>('[data-action="generate-script"]')!);
  await until(() => step("script").querySelector('[role="alert"]'), "generation failure is visible");
  assert(step("script").querySelector('[data-script-step="request"]'), "a failed generation stays on step one with its error");
  click(step("script").querySelector<HTMLButtonElement>('[data-action="view-script-options"]')!);
  assert(step("script").querySelector('[data-script-version][aria-pressed="true"]') && currentFactory().scripts.some(item => item.body === script), "generation failure retains chosen option");
  scriptFailure = false;
  click(step("script").querySelector<HTMLButtonElement>('[data-action="edit-selected-script"]')!);
  assert(step("script").querySelector('#cf-script-mode-own')?.getAttribute("aria-checked") === "true", "edit selected enters manual mode");
  type(step("script").querySelector<HTMLTextAreaElement>('textarea[aria-label="正文"]')!, script);
  const spokenChars = script.replace(/\s+/g, "").length;
  await until(() => text().includes(`${spokenChars} 字 · 约 ${Math.round(spokenChars / 4.5)} 秒`), "length estimate");

  // 4. The middle column: avatar (its own voice) and the smart-edit options, then one 生成成片.
  for (const [label, defaultIndex, nextIndex] of [["粗剪", 0, 1], ["素材来源", 1, 2]] as const) {
    const group = () => step("presenter").querySelector<HTMLElement>(`[role="radiogroup"][aria-label="${label}"]`)!;
    const choices = () => [...group().querySelectorAll<HTMLButtonElement>('[role="radio"]')];
    assert(!group().querySelector("svg"), `${label} is text-only`);
    assert(choices()[defaultIndex].getAttribute("aria-checked") === "true", `${label} keeps its default`);
    click(choices()[nextIndex]);
    assert(choices()[nextIndex].getAttribute("aria-checked") === "true", `${label} changes selection`);
    assert(group().querySelectorAll('[aria-checked="true"]').length === 1, `${label} remains single-select`);
    click(choices()[defaultIndex]);
  }
  assert(!step("presenter").textContent!.includes("免费图库的实拍图"), "material explanation is removed");
  assert(!step("presenter").textContent!.includes("普通话") && !step("presenter").textContent!.includes("上传一段声音"), "no language or voice choice");
  await until(() => step("presenter").querySelector('[data-hook="frame"] img'), "openings offered with previews");
  assert(step("presenter").querySelector('[data-hook="frame"] img')!.getAttribute("src")!.startsWith("data:image/svg+xml,"), "an opening shows its preview picture");
  click(step("presenter").querySelector<HTMLButtonElement>('[data-hook="circle"]')!);
  assert(step("presenter").querySelector('[data-hook="circle"]')!.getAttribute("aria-checked") === "true", "an opening is picked by its preview");
  click(buttonWith("无声", step("presenter")));
  assert(step("presenter").textContent!.includes("这个形象没有声音，换一个形象"), "voice hint for a silent avatar");
  assert(submitButton().disabled, "submit blocked without a voice");
  click(buttonWith("小林", step("presenter")));
  assert(!submitButton().disabled, "submit enabled with the avatar's voice");
  assert(submitButton().textContent!.includes("生成成片"), "one button makes the video");
  await until(() => saved.at(-1)?.lastAvatarId === "a1", "the picked avatar is remembered for the next project");
  click(submitButton());
  await until(() => requests.some((item) => item.method === "POST" && item.path.endsWith("/presenter/jobs")), "presenter submitted");
  const submitted = requests.find((item) => item.method === "POST" && item.path.endsWith("/presenter/jobs"))!.body!;
  assert(submitted.language === "zh-CN" && !("voiceUrl" in submitted), "Mandarin with the avatar's own voice");
  await until(() => (saved.at(-1)?.projects as Json[] | undefined)?.some((item) => {
    const choices = item.editChoices as Json | undefined;
    return choices?.hook === "circle" && choices.preset === "kepu" && choices.output === "draft";
  }), "the edit options are kept with the job using the shared draft default");
  await until(() => step("edit").querySelector('[data-output="presenter"] video'), "generated presenter video stays visible in its own output panel");
  assert(step("edit").querySelector('[data-output="presenter"] video')!.getAttribute("src") === "https://cdn.invalid/pj1.mp4", "presenter output uses the real generated source");
  assert(!step("edit").querySelector('[data-output="edit"] video'), "edited output never substitutes the presenter source");

  // 5. The ready presenter video goes to smart edit by itself; an engine without the import endpoint
  // is explained, with 重试剪辑 and the download as the fallback.
  await until(() => engineCalls.includes("/api/uploads/from-url"), "handed to smart edit without another click");
  await until(() => text().includes("剪辑引擎版本过旧，暂不支持直接导入口播视频"), "a failed automatic hand-off is explained");
  assert(![...step("edit").querySelectorAll("button")].some((node) => node.textContent?.includes("送去剪辑")), "nothing to send: the options were chosen already");
  click(buttonWith("重试剪辑", step("edit")));
  await until(() => text().includes("剪辑引擎版本过旧，暂不支持直接导入口播视频"), "old engine explained");
  click(buttonWith("下载视频", step("edit")));
  assert(opened.includes("https://cdn.invalid/pj1.mp4"), "video download offered");
  await until(() => (saved.at(-1)?.projects as Json[] | undefined)?.some((item) => item.presenterJobId === "pj1"), "project saved with its presenter job");

  // Back returns to the idea list, where the card now shows the project's progress.
  click(document.querySelector<HTMLButtonElement>('[data-action="project-back"]')!);
  await until(() => page() === "inspiration" && card("三秒开头")?.querySelector("video"), "project card shows its presenter video");
  assert(document.querySelectorAll('[data-inspiration="i1"]').length === 1, "returning shows one card, not project plus source");
  assert(card("三秒开头")!.querySelector("video")?.getAttribute("src") === "https://cdn.invalid/pj1.mp4", "the card previews the presenter video");

  // 6. Radar management: forms open on request; configuration persists atomically;
  // source cards drill into ideas without creating projects or dispatching paid work.
  backend.inspirations.push(
    { id: "radar-keyword", title: "雷达关键词结果", body: "关键词正文", sourceType: "keyword", sourceLabel: "口播", platform: "抖音", author: "关键词作者", likes: 500, collects: 100, comments: 0, shares: 20, publishedAt: "2026-11-24T12:00:00Z" },
    { id: "radar-creator", title: "雷达博主结果", body: "完整正文\n" + "这是用于验证长内容滚动时返回按钮的真实页面测试段落。\n".repeat(100), transcript: "完整逐字稿", analysis: { hook: "用问题开头", structure: ["问题", "答案"] }, sourceType: "creator", sourceLabel: "老王", platform: "抖音", author: "老王", likes: 12000, collects: 2000, comments: 300, shares: 60, publishedAt: "2026-11-25T12:00:00Z" },
  );
  flushSync(() => useAppStore.getState().setPage("styles"));
  flushSync(() => useAppStore.getState().setPage("inspiration"));
  await until(() => card("三秒开头"), "project list loaded");
  assert(!card("雷达博主结果") && !card("雷达关键词结果"), "unselected radar ideas do not enter the project grid");
  const openRadar = () => click(buttonWith("找灵感"));
  const sourceCard = (kind: string, label: string) => document.querySelector<HTMLElement>(`[data-radar-kind="${kind}"][data-radar-label="${label}"]`);
  openRadar();
  await until(() => sourceCard("creator", "老王") && card("雷达博主结果"), "radar management and sources loaded");
  assert(!dialog() && !document.querySelector(".cf-radar-manager textarea"), "radar starts with cards, not a flat form");
  assert(!document.querySelector("[data-radar-results] h2") && !document.body.innerText.includes("统计当前灵感库"), "no redundant material heading or scope prose");
  assert(sourceCard("creator", "老王")!.textContent!.includes("已采集 1 条"), "creator count uses source attribution");
  assert(sourceCard("creator", "老王")!.querySelector("[data-creator-followers]")!.textContent!.includes("1.3万"), "creator followers come from metadata");
  assert(card("雷达博主结果")!.querySelectorAll("[data-source-metric]").length === 4, "list card shows all interactions");
  assert(card("雷达博主结果")!.querySelector("time[data-published-at]")?.getAttribute("datetime")?.startsWith("2026-11-25"), "list card has original publication date");
  const search = document.querySelector<HTMLInputElement>("[data-source-search]")!;
  type(search, "关键词作者"); assert(card("雷达关键词结果") && !card("雷达博主结果"), "author search narrows source cards"); type(search, "");
  const order = document.querySelector<HTMLSelectElement>("[data-source-order]")!;
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(order, "likes");
  flushSync(() => order.dispatchEvent(new Event("change", { bubbles: true })));
  assert(document.querySelector("[data-radar-results] [data-inspiration]")!.getAttribute("data-inspiration") === "radar-creator", "likes order puts strongest source first");
  const keywordChip = sourceCard("keyword", "口播")!;
  assert(keywordChip.querySelector('[data-radar-count="1"]') && !keywordChip.querySelector(".cf-radar-keyword-open svg"), "compact keyword shows attributed count without an icon");
  const keywordHeight = keywordChip.getBoundingClientRect().height;
  assert(keywordHeight <= 48, `keyword must remain compact, height=${keywordHeight}`);
  click(keywordChip.querySelector<HTMLButtonElement>(".cf-radar-keyword-open")!);
  await until(() => document.querySelector('[data-action="clear-radar-filter"]'), "keyword filter opens");
  assert(card("雷达关键词结果") && !card("雷达博主结果"), "keyword filter keeps only matching material");
  click(document.querySelector<HTMLButtonElement>('[data-action="clear-radar-filter"]')!);
  click(sourceCard("creator", "老王")!.querySelector<HTMLButtonElement>(".cf-radar-open")!);
  await until(() => document.querySelector('[data-action="clear-radar-filter"]'), "creator drill-down shown");
  assert(card("雷达博主结果") && !card("雷达关键词结果") && !card("三秒开头"), "drill-down only shows this source");
  click(card("雷达博主结果")!.querySelector<HTMLButtonElement>(".cf-idea-open")!);
  await until(() => document.querySelector('[data-idea-detail="radar-creator"]'), "radar idea opens read-only details");
  assert(text().includes("完整正文") && text().includes("用问题开头"), "full copy and breakdown are readable");
  const detailScroll = document.querySelector<HTMLElement>("[data-idea-detail]")!.closest<HTMLElement>(".route-scroll")!;
  assert(detailScroll.scrollTop === 0, "opening detail resets inherited list scroll");
  detailScroll.scrollTop = 500;
  const back = document.querySelector<HTMLButtonElement>('[data-action="idea-back"]')!;
  const backRect = back.getBoundingClientRect(), scrollRect = detailScroll.getBoundingClientRect();
  assert(back.textContent?.includes("返回") && backRect.top >= scrollRect.top - 1 && backRect.bottom <= scrollRect.bottom, "text back stays visible while scrolling");
  assert(!currentFactory().projects.some((item) => item.inspirationId === "radar-creator"), "reading creates no project");
  click(document.querySelector<HTMLButtonElement>('[data-action="idea-back"]')!);
  await until(() => document.querySelector('[data-action="edit-direction"]'), "workspace account and direction restored");
  assert((document.querySelector("[data-source-order]") as HTMLSelectElement).value === "likes", "return preserves source ordering");
  click(document.querySelector<HTMLButtonElement>('[data-action="clear-radar-filter"]')!);
  await until(() => card("雷达关键词结果") && card("雷达博主结果"), "clear source filter restores collected ideas");
  assert(!card("三秒开头"), "manual projects are not listed below radar results");
  await until(() => sourceCard("keyword", "口播"), "radar reopened");
  click(document.querySelector<HTMLButtonElement>('[data-action="radar-add"]')!);
  await until(() => dialog()?.querySelector('textarea[aria-label="关注的话题"]'), "add dialog opens on request");
  assert(!dialog()!.querySelector("details")!.open, "AI keyword help starts collapsed");
  const keywordInput = () => dialog()!.querySelector<HTMLTextAreaElement>('textarea[aria-label="关注的话题"]')!;
  dialog()!.querySelector("details")!.open = true;
  type(dialog()!.querySelector<HTMLTextAreaElement>('textarea[aria-label="你想找什么内容？"]')!, "我是剪辑工具开发者，希望分享AI自动剪辑的使用方法和真实效果。");
  click(buttonWith("AI 生成关键词", dialog()!));
  await until(() => dialog()?.querySelector(".cf-radar-suggestions"), "structured suggestion response shown");
  assert(!dialog()!.textContent!.includes("[object Object]") && dialog()!.textContent!.includes("剪辑工具测评") && dialog()!.textContent!.includes("真实产品体验"), "creator suggestions show real fields, never object coercion");
  assert(document.querySelector<HTMLButtonElement>('[data-action="save-radar-add"]')!.disabled && dialog()!.textContent!.includes("选择关键词"), "unselected suggestions explain why Save is disabled");
  click(document.querySelector<HTMLButtonElement>('[data-action="select-radar-keywords"]')!);
  assert(keywordInput().value.includes("AI剪辑") && keywordInput().value.includes("一键成片"), "select-all fills explicit keyword choices");
  assert(!document.querySelector<HTMLButtonElement>('[data-action="save-radar-add"]')!.disabled, "explicit selection enables save");
  type(keywordInput(), "开头，口播\nAI");
  backend.radarSaveFailures = 1;
  click(document.querySelector<HTMLButtonElement>('[data-action="save-radar-add"]')!);
  await until(() => dialog()?.querySelector('[role="alert"]'), "save failure stays in the dialog");
  assert(keywordInput().value.includes("开头"), "failed save retains input");
  click(document.querySelector<HTMLButtonElement>('[data-action="save-radar-add"]')!);
  await until(() => !dialog() && sourceCard("keyword", "开头"), "retry saved keywords");
  assert(backend.radarConfig.keywords.join("|") === "口播|开头|AI", "duplicates are not saved twice");
  assert(backend.radarConfig.creators[0].id === "c-old" && backend.radarConfig.creators[0].enabled === false, "existing creator metadata survives saving keywords");
  click(document.querySelector<HTMLButtonElement>('[data-action="radar-add"]')!);
  click(buttonWith("关注的账号", dialog()!));
  assert(!dialog()!.querySelector('input[aria-label="博主名"]') && !dialog()!.querySelector('select[aria-label="平台"]'), "creator only needs a homepage");
  const homepage = dialog()!.querySelector<HTMLInputElement>('[data-creator-homepage]')!;
  assert(homepage && dialog()!.querySelectorAll("input").length === 1, "one homepage field, no account ID");
  type(homepage, "64abc1234567890123456789");
  assert(document.querySelector<HTMLButtonElement>('[data-action="save-radar-add"]')!.disabled, "bare account ID cannot be saved");
  type(homepage, "https://www.xiaohongshu.com/user/profile/64abc1234567890123456789");
  const lookupReads = () => requests.filter(item => item.path.endsWith("/radar/creators/resolve")).length;
  assert(lookupReads() === 0, "pasting a homepage does not charge or query");
  backend.radarSaveFailures = 1;
  const saveCreator = document.querySelector<HTMLButtonElement>('[data-action="save-radar-add"]')!;
  flushSync(() => { saveCreator.click(); saveCreator.click(); });
  await until(() => dialog()?.querySelector('[role="alert"]') && !saveCreator.disabled, "save failure preserves resolved profile");
  assert(lookupReads() === 1 && !document.querySelector('[data-quote-total]'), `direct save resolves once with no confirmation popup: lookups=${lookupReads()}, dialog=${dialog()?.textContent}, recent=${JSON.stringify(requests.slice(-4))}`);
  click(document.querySelector<HTMLButtonElement>('[data-action="save-radar-add"]')!);
  await until(() => !dialog() && sourceCard("creator", "新博主"), "profile name is added automatically");
  assert(lookupReads() === 1, "config save retry does not charge another profile lookup");
  const savedCreator = backend.radarConfig.creators[1] as typeof backend.radarConfig.creators[0] & { avatarUrl?: string; profileUrl?: string };
  assert(savedCreator.id === "creator-xhs-canonical" && savedCreator.accountRef === "64abc1234567890123456789" && savedCreator.platform === "小红书", "verified canonical user ID, not link/display handle");
  assert(savedCreator.followerCount === 0 && savedCreator.avatarUrl && savedCreator.profileUrl, "real profile metadata retained");
  click(document.querySelector<HTMLButtonElement>('[data-action="radar-add"]')!); click(buttonWith("关注的账号", dialog()!));
  const failedHomepage = "https://www.xiaohongshu.com/user/profile/64abc1234567890123456790";
  type(dialog()!.querySelector<HTMLInputElement>('[data-creator-homepage]')!, failedHomepage);
  const creatorsBeforeFailure = backend.radarConfig.creators.length;
  creatorMode = "failed"; click(document.querySelector<HTMLButtonElement>('[data-action="save-radar-add"]')!);
  await until(() => dialog()?.textContent?.includes("积分已退回"), "profile failure is visible without guessed account");
  assert(backend.radarConfig.creators.length === creatorsBeforeFailure && (dialog()!.querySelector('[data-creator-homepage]') as HTMLInputElement).value === failedHomepage, "failed lookup preserves input and config");
  creatorMode = "held";
  type(dialog()!.querySelector<HTMLInputElement>('[data-creator-homepage]')!, "https://www.xiaohongshu.com/user/profile/64abc1234567890123456791");
  const putCount = () => requests.filter(item => item.method === "PUT" && item.path.endsWith("/radar")).length;
  const putsBeforeSwitch = putCount(); click(document.querySelector<HTMLButtonElement>('[data-action="save-radar-add"]')!);
  await until(() => releaseCreator, "lookup pending at account switch");
  flushSync(() => window.dispatchEvent(new Event("nexcut-account-changed")));
  await until(() => !dialog(), "account switch closes old creator form");
  releaseCreator!(); releaseCreator = null; creatorMode = "success";
  await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  assert(putCount() === putsBeforeSwitch && backend.radarConfig.creators.length === creatorsBeforeFailure, "late profile cannot save into a different account scope");
  await until(() => document.querySelector('[data-action="radar-settings"]'), "collection workspace remains usable");
  click(document.querySelector<HTMLButtonElement>('[data-action="radar-settings"]')!);
  await until(() => dialog()?.querySelector('select[aria-label="更新频率"]'), "settings dialog shown");
  const platforms = dialog()!.querySelector<HTMLElement>(".cf-radar-platforms")!;
  const chosenPlatform = platforms.querySelector<HTMLButtonElement>('[aria-pressed="true"]')!;
  const unchosenPlatform = platforms.querySelector<HTMLButtonElement>('[aria-pressed="false"]')!;
  assert(getComputedStyle(chosenPlatform).backgroundColor !== getComputedStyle(unchosenPlatform).backgroundColor, "platform selected fill is visibly different");
  assert(getComputedStyle(chosenPlatform.querySelector(".cf-radar-platform-check")!).opacity === "1" && getComputedStyle(unchosenPlatform.querySelector(".cf-radar-platform-check")!).opacity === "0", "platform check mirrors selection");
  const oldPlatformState = unchosenPlatform.getAttribute("aria-pressed"); click(unchosenPlatform);
  assert(unchosenPlatform.getAttribute("aria-pressed") !== oldPlatformState, "platform toggles explicitly"); click(unchosenPlatform);
  const schedule = dialog()!.querySelector<HTMLSelectElement>('select[aria-label="更新频率"]')!;
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(schedule, "daily");
  flushSync(() => schedule.dispatchEvent(new Event("change", { bubbles: true })));
  type(dialog()!.querySelector<HTMLInputElement>('input[aria-label="更新时间"]')!, "20:30");
  click(document.querySelector<HTMLButtonElement>('[data-action="save-radar-settings"]')!);
  await until(() => !dialog() && backend.radarConfig.schedule === "daily@20:30", "schedule saved canonically");
  // Remove requires the second click, and never deletes any collected idea.
  const deleteKeyword = buttonWith("删除", sourceCard("keyword", "AI")!);
  click(deleteKeyword); assert(backend.radarConfig.keywords.includes("AI"), "first click does not delete config");
  click(deleteKeyword); await until(() => !sourceCard("keyword", "AI"), "confirmed source removed");
  for (const label of ["口播", "开头"]) {
    const chip = sourceCard("keyword", label)!;
    const remove = chip.querySelector<HTMLButtonElement>(".cf-radar-keyword-delete button")!;
    assert(getComputedStyle(remove).opacity === "1", "keyword delete stays visible without hover");
    const beforeWidth = chip.getBoundingClientRect().width;
    click(remove);
    assert(Math.abs(chip.getBoundingClientRect().width - beforeWidth) < 1, "arming deletion never moves/wraps the chip");
    click(remove); await until(() => !sourceCard("keyword", label), "last keyword deletion acknowledged");
  }
  assert(backend.radarConfig.keywords.length === 0 && backend.radarConfig.creators.length === 2, "zero keywords persists without deleting followed accounts");
  await (window as unknown as { setFactoryPage(value: string): Promise<void> }).setFactoryPage("radar");
  assert(!document.querySelector('[data-radar-kind="keyword"]'), "deleted final keyword stays gone after remount");
  click(document.querySelector<HTMLButtonElement>('[data-action="radar-add"]')!);
  await until(() => dialog()?.querySelector('textarea[aria-label="关注的话题"]'), "restore test keyword via explicit form");
  type(dialog()!.querySelector<HTMLTextAreaElement>('textarea[aria-label="关注的话题"]')!, "口播");
  click(document.querySelector<HTMLButtonElement>('[data-action="save-radar-add"]')!);
  await until(() => !dialog() && sourceCard("keyword", "口播"), "fixture ready for run checks");
  click(document.querySelector<HTMLButtonElement>('[data-action="radar-plan"]')!);
  await until(() => dialog()?.textContent?.includes("8 积分"), "backend quote shown before running");
  assert(backend.radarRuns === 0, "quote incurs no run");
  click(buttonWith("取消", dialog()!));
  assert(backend.radarRuns === 0, "cancel never starts collection");
  backend.radarFailJob = true;
  click(document.querySelector<HTMLButtonElement>('[data-action="radar-plan"]')!);
  await until(() => document.querySelector('[data-action="radar-confirm"]'), "confirmation available");
  click(document.querySelector<HTMLButtonElement>('[data-action="radar-confirm"]')!);
  await until(() => text().includes("Fixture collection failed"), "collection failure is visible", 8000);
  assert(backend.radarRuns === 1, "one run after one confirmation");
  backend.radarFailJob = false;
  click(document.querySelector<HTMLButtonElement>('[data-action="radar-plan"]')!);
  await until(() => document.querySelector('[data-action="radar-confirm"]'), "retry is quoted again");
  const confirmRun = document.querySelector<HTMLButtonElement>('[data-action="radar-confirm"]')!;
  flushSync(() => { confirmRun.click(); confirmRun.click(); });
  await until(() => card("采集完成的新灵感"), "completed run refreshes ideas", 8000);
  assert(backend.radarRuns === 2, "double click cannot dispatch another paid run");
  assert(!card("三秒开头"), "completion shows radar results");

  // 7. Styles are native whole-card detail entries with local actions in the header only.
  flushSync(() => useAppStore.getState().setPage("styles"));
  await until(() => document.querySelector('.cf-style-open[aria-label="财经博主"]'), "style cards loaded");
  assert(!document.querySelector(".cf-style .cf-card-actions") && !text().includes("同步到小程序"), "no hover actions or mini-program sync");
  const styleCard = document.querySelector<HTMLButtonElement>('.cf-style-open[aria-label="财经博主"]')!;
  assert(styleCard.tagName === "BUTTON" && styleCard.tabIndex === 0, "whole card is keyboard-accessible");
  click(styleCard);
  await until(() => document.querySelector('[data-style-detail="财经博主"] [data-dna="languageDna"]'), "click goes directly to detail");
  assert(document.querySelector('.cf-style-detail-actions [data-action="use-style"]'), "use action lives in top-right detail toolbar");
  assert(!text().includes("同步到小程序"), "detail has no sync action");
  click(document.querySelector<HTMLButtonElement>('[data-action="style-back"]')!);
  await until(() => document.querySelector('.cf-style-open[aria-label="公众号"]'), "back to styles");
  click(document.querySelector<HTMLButtonElement>('.cf-style-open[aria-label="公众号"]')!);
  await until(() => document.querySelector('[data-style-detail="公众号"] [data-action="style-folder"]'), "user style detail has local tools");
  click(document.querySelector<HTMLButtonElement>('[data-action="style-folder"]')!);
  await until(() => revealedStyles.includes("公众号"), "folder action uses local IPC");
  assert(document.querySelector('.cf-style-detail-actions [data-action="distill-style"]'), "distill remains in detail toolbar");
  assert(!requests.some((item) => /\/styles/.test(item.path) && ["POST", "PUT"].includes(item.method)), "no explicit style sync network writes");

  // 8. A cached recommendation becomes a real project; its chosen angle reaches writing.
  flushSync(() => useAppStore.getState().setPage("inspiration"));
  await until(() => buttonWith("为你推荐"), "discovery workspace mounted");
  click(buttonWith("为你推荐"));
  await until(() => document.querySelector('[data-topic="rec-bakery"]'), "cached personalized topic shown");
  assert(!requests.some((item) => /topics\/recommend\/run/.test(item.path)), "viewing cached recommendations starts no paid job");
  const choose = document.querySelector<HTMLButtonElement>('[data-topic="rec-bakery"] [data-action="create-topic"]')!;
  flushSync(() => { choose.click(); choose.click(); });
  await until(() => document.querySelector('[data-topic-brief="rec-bakery"]'), "chosen brief shown in the real project");
  assert(currentFactory().projects.filter((item) => item.recommendationId === "rec-bakery").length === 1, "double click creates one recommendation project");
  assert(text().includes(chosenBrief.angle) && text().includes("补充一次真实团购的成本"), "angle and missing proof stay visible");
  const recommendationStep = document.querySelector<HTMLElement>('[data-step="script"]')!;
  await until(() => recommendationStep.querySelector('[data-action="generate-script"]'), "recommendation script controls ready");
  const writingCount = requests.filter(item => item.path.endsWith("/scripts/generate")).length;
  click(recommendationStep.querySelector<HTMLButtonElement>('[data-action="generate-script"]')!);
  await until(() => requests.filter(item => item.path.endsWith("/scripts/generate")).length > writingCount, "script generated from selected brief");
  const writing = requests.filter((item) => item.path.endsWith("/scripts/generate")).at(-1)!.body!;
  assert((writing.topicBrief as TopicBrief).angle === chosenBrief.angle && !writing.inspirationId, "raw-source precedence cannot erase selected angle");
  assert((writing.topicBrief as TopicBrief).sources[0].id === "radar-creator", "script keeps real source provenance");

  // 9. Alternative angle -> independent real project; parent and its evidence stay unchanged.
  const parentProject = currentFactory().projects.find((item) => item.recommendationId === chosenBrief.recommendationId)!;
  const parentSnapshot = JSON.stringify(parentProject.topicBrief);
  click(document.querySelector<HTMLButtonElement>('[data-action="project-back"]')!);
  await until(() => document.querySelector('[data-action="edit-direction"]'), "direction loaded before alternative path");
  click(buttonWith("为你推荐"));
  await until(() => document.querySelector('[data-topic="rec-bakery"]'), "parent topic visible");
  click(document.querySelector<HTMLButtonElement>('[data-topic="rec-bakery"] [data-action="reangle-topic"]')!);
  await until(() => document.querySelector('[data-topic-reangle="rec-bakery"]'), "reangle editor ready");
  assert(!requests.some((item) => item.path === "/api/cloud/content/topics/angles/run"), "opening reangle does not dispatch");
  click(document.querySelector<HTMLButtonElement>('[data-action="quote-angles"]')!);
  await until(() => document.querySelector('[data-action="confirm-discovery"]'), "angle quote ready");
  click(document.querySelector<HTMLButtonElement>('[data-action="confirm-discovery"]')!);
  await until(() => document.querySelector('[data-topic="rec-bakery-angle"]'), "alternative candidate ready");
  click(document.querySelector<HTMLButtonElement>('[data-topic="rec-bakery-angle"] [data-action="create-topic"]')!);
  await until(() => document.querySelector('[data-topic-brief="rec-bakery-angle"]'), "alternative opens a real project");
  const alternativeProject = currentFactory().projects.find((item) => item.recommendationId === alternativeBrief.recommendationId)!;
  assert(alternativeProject.id !== parentProject.id && alternativeProject.topicBrief!.angle === alternativeBrief.angle, "new angle has an independent project");
  assert(JSON.stringify(currentFactory().projects.find((item) => item.id === parentProject.id)!.topicBrief) === parentSnapshot, "original project brief unchanged");
  assert(JSON.stringify(alternativeProject.topicBrief!.sources) === JSON.stringify(chosenBrief.sources), "new project retains original frozen evidence");

  // 10. The manual-only workspace has no automation entry or background reads.
  click(document.querySelector<HTMLButtonElement>('[data-action="project-back"]')!);
  await until(() => document.querySelector('[data-action="edit-direction"]'), "manual workspace header ready");
  assert(!document.querySelector('[data-action="toggle-automation-details"]') && !document.querySelector('[data-automation-panel]'), "automation entry stays removed");
  assert(!requests.some((item) => item.path.startsWith("/automation")), "workspace never reads or mutates automation");

  // 11. A signed-out account degrades to one inline hint.



  backend.loginRequired = true;
  flushSync(() => useAppStore.getState().setPage("avatars"));
  await until(() => text().includes("请先登录后继续。"), "login hint");
  assert(buttonWith("新建形象"), "page still usable");
  backend.loginRequired = false;

  // The other consumer: smart edit keeps exactly one selected text-only radio per group.
  flushSync(() => useAppStore.getState().setPage("edit"));
  await until(() => document.querySelector('[role="radiogroup"][aria-label="粗剪"]'), "smart edit options");
  for (const label of ["粗剪", "素材来源"]) {
    const group = () => document.querySelector<HTMLElement>(`[role="radiogroup"][aria-label="${label}"]`)!;
    assert(!group().querySelector("svg"), `${label} is also text-only in smart edit`);
    for (let index = 0; index < group().querySelectorAll("button").length; index += 1) {
      click(group().querySelectorAll<HTMLButtonElement>("button")[index]);
      assert(group().querySelectorAll<HTMLButtonElement>("button")[index].getAttribute("aria-checked") === "true", `${label} selects item ${index}`);
      assert(group().querySelectorAll('[aria-checked="true"]').length === 1, `${label} selects one item`);
    }
  }
  await until(() => document.querySelector(".autoedit-source-folder option[value=samples]"), "own material folders remain available");
  assert(!text().includes("免费图库的实拍图"), "smart edit drops material hints");
  assert(document.querySelector('[aria-label="产出"] svg'), "other option groups keep their glyphs");

  return {
    ideas: true,
    radarManagement: true,
    manualProjects: true,
    localStyleDetails: true,
    recommendationProject: true,
    alternativeProject: true,
    automationNotice: true,
    linkPolled: linkRequests >= 2,
    confirmDelete: true,
    projectFlow: true,
    presenterBody: { avatarId: submitted.avatarId, script: submitted.script, language: submitted.language, voiceUrl: submitted.voiceUrl ?? null, keyed: typeof submitted.idempotencyKey === "string" },
    oldEngine: true,
    loginHint: true,
  };
};

Object.assign(window, {
  async ideaComposerLayoutProbe(theme: string) {
    document.documentElement.dataset.theme = theme;
    await (window as unknown as { setFactoryPage(value: string): Promise<void> }).setFactoryPage("composer-focus");
    const input = document.querySelector<HTMLTextAreaElement>(".cf-composer-input")!;
    const shell = document.querySelector<HTMLElement>(".cf-composer-box")!;
    const dock = document.querySelector<HTMLElement>(".cf-library-dock");
    assert(dock, "composer floats in a content-owned bottom dock");
    const surface = document.querySelector<HTMLElement>(".cf-library-surface")!, route = surface.querySelector<HTMLElement>(".cf-library-scroll")!;
    const firstTile = document.querySelector<HTMLElement>("[data-project-grid]")!.firstElementChild!;
    assert(firstTile.matches(".cf-project-card"), "the grid starts with an existing work, not an add tile");
    assert(!document.querySelector("[data-add-project-card],[data-action=focus-project-input]"), "add-work tile is removed");
    const beforeFocus = currentFactory().projects.length;
    input.focus();
    assert(document.activeElement === input && currentFactory().projects.length === beforeFocus, "bottom draft input remains usable without creating an empty work");
    for (const card of document.querySelectorAll<HTMLElement>(".cf-project-card")) {
      const body = card.querySelector<HTMLElement>(".cf-card-body")!, dots = body.querySelector<HTMLElement>(".cf-stage-states")!;
      assert(getComputedStyle(body).minHeight === "0px" && body.getBoundingClientRect().bottom - dots.getBoundingClientRect().bottom < 20, "project card has no forced empty footer");
    }
    route.scrollTop = route.scrollHeight;
    const dockBefore = dock.getBoundingClientRect();
    assert(Math.abs(surface.getBoundingClientRect().bottom - dockBefore.bottom - 16) < 2, "dock sits at content bottom");
    await new Promise(resolve => requestAnimationFrame(resolve));
    assert(Math.abs(dock.getBoundingClientRect().top - dockBefore.top) < 1, "library scrolling does not move input dock");
    const cards = document.querySelectorAll<HTMLElement>(".cf-project-card");
    if (cards.length) assert(cards[cards.length - 1].getBoundingClientRect().bottom <= dockBefore.top - 8, "last project card scrolls clear of floating input");
    route.scrollTop = 0;
    const button = shell.querySelector<HTMLButtonElement>("[data-action=add-idea]")!;
    const rect = shell.getBoundingClientRect(), field = input.getBoundingClientRect(), action = button.getBoundingClientRect();
    const token = document.createElement("span"); token.style.fontSize = "var(--text-base)"; shell.append(token);
    const font = getComputedStyle(token).fontSize; token.remove();
    assert(rect.height >= 44 && rect.height <= 60, `single-row chat bar: ${rect.height}`);
    assert(getComputedStyle(input).fontSize === font, "idea text shares the chat body size");
    assert(input.rows === 1 && action.left >= field.right && Math.abs(action.width - action.height) < 1, "inline round add action");
    assert(button.getAttribute("aria-label") === "添加" && button.disabled, "icon add retains accessible name and empty-state guard");
    assert(rect.width <= 770 && rect.left >= 0 && rect.right <= innerWidth, "chat-width centered bar stays contained");
    assert(field.left - rect.left >= 12 && rect.right - action.right >= 5 && rect.right - action.right <= 12, "chat-like inner spacing");
    const parent = dock.getBoundingClientRect();
    assert(Math.abs((rect.left + rect.right) / 2 - (parent.left + parent.right) / 2) < 2, "bar is centered in the content column");
    const before = requests.filter(item => item.method === "POST").length;
    const multiline = "第一行想法\n第二行补充\n第三行事实\n第四行结尾";
    type(input, multiline);
    await until(() => input.getBoundingClientRect().height > field.height + 30, "textarea grows for multiline text");
    assert(input.value === multiline && shell.getBoundingClientRect().height <= 210, "multiline content retained with bounded growth");
    const longText = "更长的资料需要保留而不是被截断。\n".repeat(30);
    type(input, longText);
    await until(() => getComputedStyle(input).overflowY === "auto", "long input scrolls at its height cap");
    assert(input.value === longText && shell.getBoundingClientRect().height <= 210, "long text stays editable inside bounded composer");
    await until(() => parseFloat(getComputedStyle(route.querySelector(".page-frame")!).paddingBottom) >= dock.getBoundingClientRect().height + 43, "multiline dock measurement reserves bottom space");
    route.scrollTop = route.scrollHeight;
    const lastCard = cards[cards.length - 1];
    if (lastCard) await until(() => lastCard.getBoundingClientRect().bottom <= dock.getBoundingClientRect().top - 8, "multiline dock reserves enough scrolling space");
    type(input, "测试换行");
    const shift = new KeyboardEvent("keydown", { key: "Enter", shiftKey: true, bubbles: true, cancelable: true }); input.dispatchEvent(shift);
    const composing = new KeyboardEvent("keydown", { key: "Enter", isComposing: true, bubbles: true, cancelable: true }); input.dispatchEvent(composing);
    assert(!shift.defaultPrevented && !composing.defaultPrevented && requests.filter(item => item.method === "POST").length === before, "Shift+Enter and IME never submit");
    type(input, ""); input.focus();
    await Promise.all(document.getAnimations().map(animation => animation.finished.catch(() => {})));
    assert(getComputedStyle(input).boxShadow === "none", "one outer focus surface only");
    assert(shell.getBoundingClientRect().height <= 60 && document.documentElement.scrollWidth <= innerWidth, "clearing restores compact bar without overflow");
    return { theme, height: rect.height, width: rect.width, font };
  },
  async projectAuthoringLayoutProbe(theme: string) {
    document.documentElement.dataset.theme = theme;
    await (window as unknown as { setFactoryPage(value: string): Promise<void> }).setFactoryPage("script-setup");
    const setup = document.querySelector<HTMLElement>(".cf-script-settings")!;
    const generate = setup.querySelector<HTMLElement>("[data-action=generate-script]")!;
    assert(!document.querySelector("[data-script-options]"), "no empty result plate");
    assert(!setup.textContent?.includes("在对话里写"), "no duplicate chat action");
    const s = setup.getBoundingClientRect(), g = generate.getBoundingClientRect();
    assert(s.bottom - g.bottom < 30, `setup does not stretch below action: ${s.bottom - g.bottom}`);
    const field = setup.querySelector<HTMLTextAreaElement>("[data-script-requirement]")!;
    field.focus();
    await Promise.all(document.getAnimations().map(animation => animation.finished.catch(() => {})));
    assert(getComputedStyle(field).boxShadow === "none" && getComputedStyle(field).outlineStyle === "none" && getComputedStyle(field).borderTopWidth === "0px", "combined brief focus adds no black border, outline or shadow");
    assert(field.getAttribute("aria-label") === "灵感/创作要求", "combined brief has exact label");
    assert(field.getBoundingClientRect().left >= s.left && field.getBoundingClientRect().right <= s.right, "requirement bounds contained");
    click(document.querySelector<HTMLButtonElement>("#cf-script-mode-own")!);
    const manual = document.querySelector<HTMLTextAreaElement>(".cf-body-input")!;
    manual.focus();
    await Promise.all(document.getAnimations().map(animation => animation.finished.catch(() => {})));
    assert(getComputedStyle(manual).boxShadow === "none" && getComputedStyle(manual).outlineStyle === "none" && manual.getBoundingClientRect().height >= 300 && manual.getBoundingClientRect().height <= innerHeight * 0.7 + 1, "manual body is tall enough to read, bounded by the window, without focus stroke");
    assert(document.documentElement.scrollWidth <= innerWidth, "authoring has no horizontal overflow");
    return { compact: true, focus: true, theme };
  },
});
