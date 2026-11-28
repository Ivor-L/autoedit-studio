import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { catalogs, flattenCatalog } from "@pi-desktop/i18n";
import { ContentFactoryPage } from "../../apps/desktop/src/features/content-factory/ContentFactoryPage";
import { isContentFactoryPage } from "../../apps/desktop/src/features/content-factory/pages";
import { createProject } from "../../apps/desktop/src/features/content-factory/flows";
import { currentFactory, setFactoryFocus } from "../../apps/desktop/src/features/content-factory/store";
import { useAppStore } from "../../apps/desktop/src/stores/app-store";

// Content-factory user path in a real renderer: real pages, store, cloud client and engine
// hand-off; only the edges are faked — the preload IPC bridge and the network (fetch).

type Json = Record<string, unknown>;
const ENGINE = "http://127.0.0.1:47321";
const CLOUD = `${ENGINE}/api/cloud/content`;
const saved: Json[] = [];
const opened: string[] = [];
const requests: { method: string; path: string; body?: Json }[] = [];
const backend = {
  loginRequired: false,
  linkPolls: 0,
  inspirations: [
    { id: "i1", title: "三秒开头", body: "开头先抛一个反常识的问题", sourceType: "MANUAL", platform: "抖音", author: "老王", summary: "开头先抛问题" },
  ] as Json[],
  presenterJobs: [] as Json[],
};
const engineCalls: string[] = [];

window.piDesktop = {
  platform: "darwin",
  on() { return () => {}; },
  async invoke(channel: string, ...args: unknown[]) {
    if (channel === "pi-desktop/nexcut/factory/load") return { ok: true, data: null };
    if (channel === "pi-desktop/nexcut/factory/save") { saved.push(args[0] as Json); return { ok: true, data: undefined }; }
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
    if (method === "GET" && path.startsWith("/inspirations") && !path.includes("link-jobs")) return ok({ items: backend.inspirations });
    if (path === "/inspirations/text") {
      if (!String(body?.text ?? "").trim()) return reply(422, { detail: { code: "ERR_TEXT_EMPTY", message: "请输入灵感内容" } });
      const item = { id: "i-text", title: String(body?.text).slice(0, 12), body: body?.text, sourceType: "MANUAL" };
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
      return ok({ config: { keywords: ["口播"], creators: [{ name: "老王" }], platforms: ["douyin"], schedule: "weekly-mon" }, nextRunAt: null, serviceAvailable: true });
    }
  }
  if (url.startsWith(ENGINE)) engineCalls.push(url.slice(ENGINE.length));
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
      {isContentFactoryPage(page) ? <ContentFactoryPage page={page} /> : <h1 data-other-page={page}>{page}</h1>}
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
// Idea cards only: project cards on the same page share the card style.
const card = (title: string) => [...document.querySelectorAll<HTMLElement>(".cf-card:not(.cf-project-card)")].find((node) => node.textContent?.includes(title));
const page = () => useAppStore.getState().page;

(window as unknown as { setFactoryPage: (value: string) => Promise<void> | void }).setFactoryPage = (value) => {
  // "idea-detail" opens the first idea on the idea page.
  if (value === "idea-detail") {
    flushSync(() => useAppStore.getState().setPage("inspiration"));
    return until(() => card("三秒开头"), "ideas listed").then(() => {
      click(card("三秒开头")!.querySelector<HTMLButtonElement>(".cf-idea-open")!);
      return until(() => document.querySelector("[data-idea-detail]"), "idea detail shown");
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
  // 1. Ideas: the list loads; a text idea and a link idea are added from the top-right modal.
  await until(() => card("三秒开头"), "idea list loaded");
  const composer = () => document.querySelector<HTMLTextAreaElement>(".cf-composer-input")!;
  const addButton = () => document.querySelector<HTMLButtonElement>('[data-action="add-idea"]')!;
  assert(!dialog(), "ideas are added inline, without a dialog");
  assert(addButton().disabled, "an empty box cannot be submitted");
  type(composer(), "讲开头");
  assert(!addButton().disabled, "a few words are enough");
  click(addButton());
  await until(() => card("讲开头") && composer().value === "", "a short idea is added and the box cleared");
  type(composer(), "做一期讲开头的口播，先抛问题再给答案，最后留个钩子");
  click(addButton());
  await until(() => card("做一期讲开头的口播") && composer().value === "", "text idea added and the box cleared");
  type(composer(), "https://v.douyin.com/abc");
  click(addButton());
  await until(() => document.querySelector('[data-link-job="lj1"]')?.textContent?.includes("正在解析链接") && composer().value === "", "link parses in the background as a pending card");
  await until(() => !document.querySelector('[data-link-job="lj1"]') && card("链接里的爆款"), "link idea parsed", 8000);
  const linkRequests = requests.filter((item) => item.path.includes("link-jobs")).length;

  // 2. Card hover actions: open the source, delete with confirmation.
  click(buttonWith("原链接", card("链接里的爆款")!));
  assert(opened.includes("https://v.douyin.com/abc"), "source link opened externally");
  const remove = buttonWith("删除", card("链接里的爆款")!);
  click(remove);
  assert(remove.getAttribute("aria-label") === "确认删除", "first click only arms delete");
  assert(!requests.some((item) => item.method === "DELETE"), "nothing deleted before confirming");
  click(remove);
  await until(() => !card("链接里的爆款"), "idea deleted after confirming");

  // 3. Clicking the idea card opens its project; the script is written on the project page.
  // Clicking an idea opens its detail; nothing is created until it is chosen there.
  click(card("三秒开头")!.querySelector<HTMLButtonElement>(".cf-idea-open")!);
  await until(() => document.querySelector('[data-idea-detail="i1"]'), "the idea opens its detail");
  const detail = document.querySelector<HTMLElement>('[data-idea-detail="i1"]')!;
  assert(detail.querySelector(".cf-idea-detail-title")?.textContent === "三秒开头", "the full title");
  assert(detail.textContent!.includes("开头先抛一个反常识的问题"), "the copy");
  assert(!(saved.at(-1)?.projects as Json[] | undefined)?.some((item) => item.inspirationId === "i1"), "opening an idea creates no project");
  click(detail.querySelector<HTMLButtonElement>('[data-action="use-idea"]')!);
  await until(() => page() === "projects" && document.querySelector<HTMLInputElement>('input[aria-label="项目名"]')?.value === "三秒开头", "project opened from the idea");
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
  await until(() => page() === "inspiration" && card("三秒开头")?.querySelector('[data-idea-status="presenterReady"]'), "idea card shows its presenter video is ready");
  assert(card("三秒开头")!.querySelector("video")?.getAttribute("src") === "https://cdn.invalid/pj1.mp4", "the card previews the presenter video");

  // 6. A signed-out account degrades to one inline hint.
  backend.loginRequired = true;
  flushSync(() => useAppStore.getState().setPage("avatars"));
  await until(() => text().includes("NexCut 登录已失效"), "login hint");
  assert(buttonWith("新建形象"), "page still usable");
  backend.loginRequired = false;

  return {
    ideas: true,
    linkPolled: linkRequests >= 2,
    confirmDelete: true,
    projectFlow: true,
    presenterBody: { avatarId: submitted.avatarId, script: submitted.script, language: submitted.language, voiceUrl: submitted.voiceUrl ?? null, keyed: typeof submitted.idempotencyKey === "string" },
    oldEngine: true,
    loginHint: true,
  };
};
