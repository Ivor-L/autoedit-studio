import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { catalogs, flattenCatalog } from "@pi-desktop/i18n";
import { ContentFactoryPage } from "../../apps/desktop/src/features/content-factory/ContentFactoryPage";
import { EditPage } from "../../apps/desktop/src/features/autoedit/AutoeditPages";
import { isContentFactoryPage } from "../../apps/desktop/src/features/content-factory/pages";
import { createProject } from "../../apps/desktop/src/features/content-factory/flows";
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
const backend = {
  loginRequired: false,
  linkPolls: 0,
  radarSaveFailures: 0,
  radarRuns: 0,
  radarPolls: 0,
  radarFailJob: false,
  radarConfig: { keywords: ["口播"], creators: [{ id: "c-old", name: "老王", platform: "抖音", accountRef: "sec-123", enabled: false }], platforms: ["抖音"], schedule: "weekly@0@09:00" },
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
    if (method === "GET" && path === "/automation") return ok({ config: null, usage: { dayCredits: 0, monthCredits: 0, dayRequests: 0, monthRequests: 0 }, workerAvailable: false, legacyScheduleActive: false, unreadCount: 1 });
    if (method === "GET" && path.startsWith("/automation/notices")) return ok({ items: [{ id: "notice-ready", runId: "automation-run", kind: "ready", message: "新的个性化选题已准备好", createdAt: chosenBrief.createdAt, readAt: null, batchId: "batch-bakery" }], nextCursor: null });
    if (method === "PUT" && path === "/automation/notices/notice-ready/read") return ok({ item: { id: "notice-ready", runId: "automation-run", kind: "ready", message: "新的个性化选题已准备好", createdAt: chosenBrief.createdAt, readAt: "2026-11-25T09:00:00Z", batchId: "batch-bakery" } });

    if (method === "GET" && path === "/direction") return ok({ direction: directionFixture, suggestedProfile: {}, radarConfig: backend.radarConfig });
    if (method === "GET" && path === "/topics/batches/latest") return ok({ batch: { id: "batch-bakery", directionId: "dir-bakery", directionRevision: 1, createdAt: chosenBrief.createdAt, sourceCount: 1, stale: false, items: [{ id: "rec-bakery", brief: chosenBrief, feedback: "none" }] } });
    if (method === "PUT" && path === "/topics/rec-bakery/feedback") return ok({ item: { id: "rec-bakery", brief: chosenBrief, feedback: body?.state } });
    if (method === "POST" && path === "/topics/angles/quote") return ok({ quoteId: "angle-quote", totalCredits: 4, balance: 100, modelKey: "fixture-model", expiresAt: "2099-11-25T08:00:00Z" });
    if (method === "POST" && path === "/topics/angles/run") return ok({ jobId: "angle-job", kind: "topic_reangle", status: "queued", credits: 4, stale: false, result: {} });
    if (method === "GET" && path === "/discovery/jobs/angle-job") return ok({ jobId: "angle-job", kind: "topic_reangle", status: "completed", credits: 4, stale: false, result: { batch: { id: "batch-bakery-angle", directionId: "dir-bakery", directionRevision: 1, createdAt: chosenBrief.createdAt, sourceCount: 1, stale: false, items: [{ id: alternativeBrief.recommendationId, parentRecommendationId: chosenBrief.recommendationId, brief: alternativeBrief, feedback: "none" }] } } });
    if (method === "PUT" && path === "/topics/rec-bakery-angle/feedback") return ok({ item: { id: alternativeBrief.recommendationId, parentRecommendationId: chosenBrief.recommendationId, brief: alternativeBrief, feedback: body?.state } });
    if (method === "POST" && path === "/scripts/generate") return ok({ versions: [{ title: "团购成本", script: "先算清成本，再看复购。" }] });

    if (method === "GET" && path.startsWith("/inspirations") && !path.includes("link-jobs")) return ok({ items: backend.inspirations });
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
    if (path === "/radar/suggest") return ok({ keywords: ["表达"], creators: [] });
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
  if (url === `${ENGINE}/api/jobs`) return reply(200, []);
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
    <section className="main-pane" data-page={page}>
      {page === "edit" ? <EditPage /> : isContentFactoryPage(page) ? <ContentFactoryPage page={page} /> : <h1 data-other-page={page}>{page}</h1>}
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
  if (["radar", "radar-add", "radar-settings"].includes(value)) {
    flushSync(() => useAppStore.getState().setPage("styles"));
    flushSync(() => useAppStore.getState().setPage("inspiration"));
    return until(() => document.querySelector('[data-action="edit-direction"]'), "radar account and direction ready").then(async () => {
      click(buttonWith("爆款雷达"));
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
    return until(() => buttonWith("爆款雷达"), "factory loaded").then(async () => {
      click(buttonWith("爆款雷达"));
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

(window as unknown as { uiProbe: () => Promise<Json> }).uiProbe = async () => {
  // 1. One manual input and one project grid; adding text/links associates a project directly.
  await until(() => card("三秒开头"), "idea list loaded");
  const composer = () => document.querySelector<HTMLTextAreaElement>(".cf-composer-input")!;
  const addButton = () => document.querySelector<HTMLButtonElement>('[data-action="add-idea"]')!;
  assert(!dialog(), "projects start inline, without another create-project dialog");
  assert(!document.querySelector('[data-action="new-project"]') && !document.querySelector(".cf-filters"), "no extra create action or lower idea list");
  assert(document.querySelectorAll("[data-project-grid]").length === 1, "one unified project grid");
  assert(addButton().disabled, "an empty box cannot be submitted");
  type(composer(), "讲开头");
  assert(!addButton().disabled, "a few words are enough");
  const firstAdd = addButton();
  flushSync(() => { firstAdd.click(); firstAdd.click(); });
  await until(() => card("讲开头") && composer().value === "", "a short idea is added and the box cleared");
  const shortProject = currentFactory().projects.find((item) => item.inspirationTitle === "讲开头");
  assert(shortProject && card("讲开头")!.getAttribute("data-project") === shortProject.id, "manual text is already a project");
  assert(requests.filter((item) => item.path === "/api/cloud/content/inspirations/text" && item.body?.text === "讲开头").length === 1, "double add creates one source");
  assert([...document.querySelectorAll('[data-project]')].filter((node) => node.getAttribute("data-project") === shortProject.id).length === 1, "manual item appears once");
  type(composer(), "做一期讲开头的口播，先抛问题再给答案，最后留个钩子");
  click(addButton());
  await until(() => card("做一期讲开头的口播") && composer().value === "", "text idea added and the box cleared");
  type(composer(), "https://v.douyin.com/abc");
  click(addButton());
  await until(() => document.querySelector('[data-link-job="lj1"]')?.textContent?.includes("正在解析链接") && composer().value === "", "link parses in the background as a pending card");
  await until(() => !document.querySelector('[data-link-job="lj1"]') && card("链接里的爆款"), "link idea parsed", 8000);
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
  await until(() => page() === "projects" && document.querySelector<HTMLInputElement>('input[aria-label="项目名"]')?.value === "三秒开头", "manual idea opens its project directly");
  assert(!document.querySelector("[data-idea-detail]"), "manual projects skip read-before-use");
  const step = (id: string) => document.querySelector<HTMLElement>(`[data-step="${id}"]`)!;
  await until(() => step("inspiration")?.textContent?.includes("开头先抛问题"), "the idea is summarized on the project page");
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
  assert(step("script").querySelector('[data-script-mode="ai"]')!.getAttribute("aria-checked") === "true", "an empty script starts as AI 生成");
  click(step("script").querySelector<HTMLButtonElement>('[data-script-mode="own"]')!);
  assert(!step("script").textContent!.includes("写作风格") && !step("script").textContent!.includes("在对话里写"), "我有文案 is just the text");
  click(step("script").querySelector<HTMLButtonElement>('[data-script-mode="ai"]')!);
  assert(step("script").textContent!.includes("写作风格"), "AI 生成 brings the controls back");
  const script = "大家好，今天讲讲口播开头怎么写。";
  type(step("script").querySelector<HTMLTextAreaElement>('textarea[aria-label="正文"]')!, script);
  await until(() => text().includes("16 字 · 约 4 秒"), "length estimate");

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
  await until(() => step("presenter").querySelector('[data-hook="frame"] video'), "openings offered with previews");
  assert(step("presenter").querySelector('[data-hook="frame"] video')!.getAttribute("poster")!.endsWith("/files/library/effects/hook-frame.jpg"), "an opening shows its preview picture");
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
    return choices?.hook === "circle" && choices.preset === "kepu" && choices.output === "both";
  }), "the edit options are kept with the job (an MP4 and the draft by default)");
  assert(!step("edit").querySelector("video"), "the final column waits for the edited cut, not the presenter video");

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
    { id: "radar-keyword", title: "雷达关键词结果", body: "关键词正文", sourceType: "keyword", sourceLabel: "口播", platform: "抖音" },
    { id: "radar-creator", title: "雷达博主结果", body: "完整正文", transcript: "完整逐字稿", analysis: { hook: "用问题开头", structure: ["问题", "答案"] }, sourceType: "creator", sourceLabel: "老王", platform: "抖音" },
  );
  flushSync(() => useAppStore.getState().setPage("styles"));
  flushSync(() => useAppStore.getState().setPage("inspiration"));
  await until(() => card("三秒开头"), "project list loaded");
  assert(!card("雷达博主结果") && !card("雷达关键词结果"), "unselected radar ideas do not enter the project grid");
  const openRadar = () => click(buttonWith("爆款雷达"));
  const sourceCard = (kind: string, label: string) => document.querySelector<HTMLElement>(`[data-radar-kind="${kind}"][data-radar-label="${label}"]`);
  openRadar();
  await until(() => sourceCard("creator", "老王") && card("雷达博主结果"), "radar management and sources loaded");
  assert(!dialog() && !document.querySelector(".cf-radar-manager textarea"), "radar starts with cards, not a flat form");
  assert(sourceCard("creator", "老王")!.textContent!.includes("已采集 1 条"), "creator count uses source attribution");
  assert(sourceCard("keyword", "口播")!.textContent!.includes("已采集 1 条"), "keyword count uses source attribution");
  click(sourceCard("creator", "老王")!.querySelector<HTMLButtonElement>(".cf-radar-open")!);
  await until(() => document.querySelector('[data-action="clear-radar-filter"]'), "creator drill-down shown");
  assert(card("雷达博主结果") && !card("雷达关键词结果") && !card("三秒开头"), "drill-down only shows this source");
  click(card("雷达博主结果")!.querySelector<HTMLButtonElement>(".cf-idea-open")!);
  await until(() => document.querySelector('[data-idea-detail="radar-creator"]'), "radar idea opens read-only details");
  assert(text().includes("完整正文") && text().includes("用问题开头"), "full copy and breakdown are readable");
  assert(!currentFactory().projects.some((item) => item.inspirationId === "radar-creator"), "reading creates no project");
  click(document.querySelector<HTMLButtonElement>('[data-action="idea-back"]')!);
  await until(() => document.querySelector('[data-action="edit-direction"]'), "workspace account and direction restored");
  click(document.querySelector<HTMLButtonElement>('[data-action="clear-radar-filter"]')!);
  await until(() => card("雷达关键词结果") && card("雷达博主结果"), "clear source filter restores collected ideas");
  assert(!card("三秒开头"), "manual projects are not listed below radar results");
  await until(() => sourceCard("keyword", "口播"), "radar reopened");
  click(document.querySelector<HTMLButtonElement>('[data-action="radar-add"]')!);
  await until(() => dialog()?.querySelector('textarea[aria-label="关键词"]'), "add dialog opens on request");
  const keywordInput = () => dialog()!.querySelector<HTMLTextAreaElement>('textarea[aria-label="关键词"]')!;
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
  click(buttonWith("对标博主", dialog()!));
  type(dialog()!.querySelector<HTMLInputElement>('input[aria-label="博主名"]')!, "新博主");
  assert(document.querySelector<HTMLButtonElement>('[data-action="save-radar-add"]')!.disabled, "creator requires a usable account reference");
  type(dialog()!.querySelector<HTMLInputElement>('input[aria-label="主页链接"]')!, "https://xhslink.com/profile");
  click(document.querySelector<HTMLButtonElement>('[data-action="save-radar-add"]')!);
  await until(() => !dialog() && sourceCard("creator", "新博主"), "creator added");
  assert(backend.radarConfig.creators[1].id && backend.radarConfig.creators[1].accountRef === "https://xhslink.com/profile", "creator wire contract complete");
  click(document.querySelector<HTMLButtonElement>('[data-action="radar-settings"]')!);
  await until(() => dialog()?.querySelector('select[aria-label="更新频率"]'), "settings dialog shown");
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
  click(recommendationStep.querySelector<HTMLButtonElement>('[data-action="generate-script"]')!);
  await until(() => requests.some((item) => item.path.endsWith("/scripts/generate")), "script generated from selected brief");
  const writing = requests.find((item) => item.path.endsWith("/scripts/generate"))!.body!;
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

  // 10. Automation notices only open saved recommendations; never create/charge work.
  click(document.querySelector<HTMLButtonElement>('[data-action="project-back"]')!);
  await until(() => document.querySelector('[data-action="open-automation-notices"]'), "default-off automation header ready");
  const projectsBeforeNotice = currentFactory().projects.length;
  const writingBeforeNotice = requests.filter((item) => item.path.endsWith("/scripts/generate")).length;
  const dispatchesBeforeNotice = requests.filter((item) => item.path.endsWith("/run")).length;
  const readsBeforeNotice = requests.filter((item) => item.path.endsWith("/topics/batches/latest")).length;
  click(document.querySelector<HTMLButtonElement>('[data-action="open-automation-notices"]')!);
  await until(() => document.querySelector('[data-automation-notice="notice-ready"]'), "owned automation notice shown");
  click(document.querySelector<HTMLButtonElement>('[data-automation-notice="notice-ready"] [data-action="read-automation-notice"]')!);
  await until(() => document.querySelector<HTMLButtonElement>('[data-automation-notice="notice-ready"] [data-action="read-automation-notice"]')?.disabled, "notice explicitly acknowledged");
  click(document.querySelector<HTMLButtonElement>('[data-automation-notice="notice-ready"] [data-action="open-automation-notice"]')!);
  await until(() => document.querySelector('[data-topic="rec-bakery"]') && requests.filter((item) => item.path.endsWith("/topics/batches/latest")).length > readsBeforeNotice, "notice refreshes saved recommendation entry");
  assert(currentFactory().projects.length === projectsBeforeNotice, "notice creates no project");
  assert(requests.filter((item) => item.path.endsWith("/scripts/generate")).length === writingBeforeNotice, "notice writes no script");
  assert(requests.filter((item) => item.path.endsWith("/run")).length === dispatchesBeforeNotice, "notice starts no paid job");

  // 11. A signed-out account degrades to one inline hint.



  backend.loginRequired = true;
  flushSync(() => useAppStore.getState().setPage("avatars"));
  await until(() => text().includes("NexCut 登录已失效"), "login hint");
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
