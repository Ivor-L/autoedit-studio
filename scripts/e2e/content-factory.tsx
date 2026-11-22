import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { catalogs, flattenCatalog } from "@pi-desktop/i18n";
import { ContentFactoryPage } from "../../apps/desktop/src/features/content-factory/ContentFactoryPage";
import { isContentFactoryPage } from "../../apps/desktop/src/features/content-factory/pages";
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

window.piDesktop = {
  platform: "darwin",
  on() { return () => {}; },
  async invoke(channel: string, ...args: unknown[]) {
    if (channel === "pi-desktop/nexcut/factory/load") return { ok: true, data: null };
    if (channel === "pi-desktop/nexcut/factory/save") { saved.push(args[0] as Json); return { ok: true, data: undefined }; }
    if (channel === "pi-desktop/nexcut/styles/list") {
      return { ok: true, data: [{ name: "公众号", sampleCount: 24, distilled: true, summary: "冷静克制，短句多", updatedAt: null }, { name: "朋友圈", sampleCount: 3, distilled: false, summary: "", updatedAt: null }] };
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
const card = (title: string) => [...document.querySelectorAll<HTMLElement>(".cf-card")].find((node) => node.textContent?.includes(title));
const page = () => useAppStore.getState().page;

(window as unknown as { setFactoryPage: (value: string) => void }).setFactoryPage = (value) => {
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
  click(card("三秒开头")!.querySelector<HTMLButtonElement>(".cf-idea-open")!);
  await until(() => page() === "projects" && document.querySelector<HTMLInputElement>('input[aria-label="项目名"]')?.value === "三秒开头", "project opened from the idea");
  const step = (id: string) => document.querySelector<HTMLElement>(`[data-step="${id}"]`)!;
  await until(() => step("inspiration")?.textContent?.includes("开头先抛问题"), "the idea is summarized on the project page");
  await until(() => [...step("script").querySelectorAll("option")].some((node) => node.textContent === "公众号"), "distilled styles offered");
  assert(![...document.querySelectorAll("option")].some((node) => node.textContent === "朋友圈"), "undistilled styles are not offered");
  assert(step("presenter").classList.contains("locked"), "presenter waits for a script");
  const script = "大家好，今天讲讲口播开头怎么写。";
  type(step("script").querySelector<HTMLTextAreaElement>('textarea[aria-label="正文"]')!, script);
  await until(() => text().includes("16 字 · 约 4 秒"), "length estimate");
  await until(() => !step("presenter").classList.contains("locked"), "presenter opens once there is a script");

  // 4. The presenter step on the same page: an avatar without a voice blocks submit.
  await until(() => step("presenter").textContent?.includes("无声"), "avatars listed");
  const submitButton = () => step("presenter").querySelector<HTMLButtonElement>('[data-action="submit-presenter"]')!;
  click(buttonWith("无声", step("presenter")));
  assert(step("presenter").textContent!.includes("这个形象还没有声音，请上传一段声音"), "voice hint for a silent avatar");
  assert(submitButton().disabled, "submit blocked without a voice");
  click(buttonWith("小林", step("presenter")));
  assert(!submitButton().disabled, "submit enabled with the avatar's voice");
  click(submitButton());
  await until(() => requests.some((item) => item.method === "POST" && item.path.endsWith("/presenter/jobs")), "presenter submitted");
  const submitted = requests.find((item) => item.method === "POST" && item.path.endsWith("/presenter/jobs"))!.body!;
  await until(() => step("presenter").classList.contains("done") && step("presenter").querySelector("video"), "presenter video shown in the project", 8000);

  // 5. The edit step opens; 送去剪辑 on an engine without the import endpoint offers the download.
  await until(() => !step("edit").classList.contains("locked"), "edit opens once the presenter video is ready");
  click(buttonWith("送去剪辑", step("edit")));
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
