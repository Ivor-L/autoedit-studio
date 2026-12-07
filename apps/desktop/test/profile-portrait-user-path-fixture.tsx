import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { catalogs } from "@pi-desktop/i18n";
import { api } from "../src/lib/api";
import { ProfilesPage } from "../src/features/content-factory/ProfilesPage";
import { baselineProfile } from "../src/features/content-factory/profiles";
import { loadProfiles } from "../src/features/content-factory/profileStore";
import { PORTRAIT_DIMENSIONS } from "../src/features/content-factory/profilePortraitModel";
import "../src/features/content-factory/profiles-page.css";

const check = (value: unknown, message: string) => { if (!value) throw Error(message); };
const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
const wait = async (predicate: () => unknown, message: string) => { const end = performance.now() + 5000; while (!predicate()) { if (performance.now() > end) throw Error("Timeout " + message); await new Promise(resolve => setTimeout(resolve, 20)); } await frame(); };
const scenario = new URLSearchParams(location.search).get("scenario") || "edit";
const paragraph = (text: string, source = "inferred", evidenceRefs: string[] = []) => ({ text, source, evidenceRefs });
const block = (title: string, paragraphs: ReturnType<typeof paragraph>[]) => ({ title, paragraphs });
const portrait = {
  version: 1,
  identity: [block("我是谁与差异化", [paragraph("一位在一线做内容、同时开发创作工具的实践者。方向是把工具真正接入选题、写稿和剪辑，而不是只介绍功能。", "user", ["user:direction", "user:positioning.resources"]), paragraph("建议把真实工作流程和使用边界作为定位落点；尚未提供的效率提升数字不能当作已有成绩。")]), block("当前定位缺口", [paragraph("主栏目和变现方式尚未明确。请补充：你最愿意持续演示哪个生产环节，用户从哪一步最容易复现？", "missing")])],
  style: [block("语气与开头结构", [paragraph("干货实用，先给结果和边界，再展示操作。避免术语堆叠；开头可以用一个具体问题，而不是未经验证的收益承诺。", "user", ["user:positioning.tone"])]), block("视觉、节奏与标志元素", [paragraph("可先尝试屏幕演示配简短说明，让画面为关键操作服务。这是创作建议，不是已抓取账号的风格结论。"), paragraph("尚无可用的主页画面、更新频率和固定片头证据，待补充实际作品后确认。", "missing")])],
  audience: [block("核心人群与兴趣", [paragraph("建议先服务已经在做内容、但无法把工具拼成稳定流程的小团队。兴趣围绕选题、脚本、剪辑效率和工具成本；不是账号后台已证实的人群画像。")]), block("痛点与互动", [paragraph("围绕不会落地、缺少可复现步骤和难判断付费工具价值设计内容。可以用流程清单承接收藏需求，但互动偏好仍需真实评论和发布数据验证。")])],
  platforms: [block("小红书运营", [paragraph("用户选择小红书和短视频。主页未提供，粉丝量、账号名和已发作品表现均待补充。", "user", ["user:platforms", "user:positioning.format"]), paragraph("建议标题说明具体任务，封面聚焦单一结论。平台规则和工具边界需要在发布前再核对。")])],
  preferences: [block("要做与不做", [paragraph("保留可复现的工具实践，不做虚假宣传、不编造使用结果。", "user", ["user:boundaries"]), paragraph("用户喜欢具体演示和有成本对比的工作流，希望参考这类表达而不是照搬他人经历。", "user", ["user:creativePreferences"])])],
  memory: [block("初建状态", [paragraph("目前没有真实发布复盘、失败案例和受众反馈证据。不能把建议升级为已验证经验，后续只从明确确认的反馈沉淀。", "missing")]), block("待验证洞察", [paragraph("可先验证操作演示能否帮助用户完成同一个任务；有足够同组数据后再形成结论。")])],
};
let row = { ...baselineProfile("实践型创作者", "AI 在内容生产中的真实应用"), id: "profile", revision: 1, createdAt: "2026-12-02", updatedAt: "2026-12-02", platforms: ["小红书"], stage: "existing", creativePreferences: "喜欢真实演示、工作流拆解和成本对比", portrait,
  positioning: { ...baselineProfile().positioning, resources: { text: "一线创作者，同时开发创作工具", source: "user" }, tone: { text: "干货实用", source: "user" }, format: { text: "短视频", source: "user" } }, boundaries: [{ text: "不虚假宣传、不编造使用结果", source: "user" }] };
const requests: Array<{ path: string; method: string; body?: unknown }> = [];
let saveFailure = true, owner = "owner";
const response = (data: unknown, status = 200) => Response.json({ ok: status < 400, data, ...(status >= 400 ? { error: { code: "OFFLINE", message: "Controlled profile save failed" } } : {}) }, { status });
Object.assign(api, { nexcutAccountStatus: async () => ({ loggedIn: true, user: { id: owner }, billing: true }), loadNexcutFactory: async () => null, saveNexcutFactory: async () => {}, listNexcutStyles: async () => [] });
window.piDesktop = { platform: "darwin", on: () => () => {}, invoke: async (channel: string) => { throw Error("Unexpected IPC " + channel); } } as unknown as typeof window.piDesktop;
window.fetch = (async (input, init = {}) => {
  const path = new URL(String(input)).pathname.replace("/api/cloud/content", ""), method = init.method || "GET", body = typeof init.body === "string" ? JSON.parse(init.body) : undefined;
  requests.push({ path, method, body });
  if (path === "/profiles" && method === "GET") return response({ profiles: [row], defaultProfileId: "profile" });
  if (path === "/profiles/profile" && method === "PATCH") {
    check(body.expectedRevision === row.revision, "Real optimistic revision sent");
    if (saveFailure) return response({}, 503);
    row = { ...row, ...body.input, revision: row.revision + 1, memory: [] }; return response({ profile: row });
  }
  throw Error("No generation/collection/paid network on inspect/edit: " + method + " " + path);
}) as typeof fetch;
await i18n.use(initReactI18next).init({ lng: "zh-CN", resources: { "zh-CN": { translation: catalogs["zh-CN"] }, en: { translation: catalogs.en } } });
await loadProfiles(true);
const root = createRoot(document.getElementById("root")!);
flushSync(() => root.render(<ProfilesPage />));
const click = async (selector: string) => { const node = document.querySelector<HTMLButtonElement>(selector); check(node && !node.disabled, "Enabled " + selector); node!.click(); await frame(); };
const input = async (node: HTMLTextAreaElement, text: string) => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(node, text); node.dispatchEvent(new Event("input", { bubbles: true })); await frame(); };
const open = async () => { await click('[data-action="open-profile-detail"]'); await wait(() => document.querySelector('[data-profile-portrait]'), "rich portrait mounted"); };
window.richProfileProbe = async () => {
  await open();
  for (const key of PORTRAIT_DIMENSIONS) check(document.querySelector('[data-profile-dimension="' + key + '"]'), "six real dimensions " + key);
  check(!document.querySelector('[data-profile-original-inputs]')?.hasAttribute("open") && !document.querySelector('[data-profile-portrait] textarea'), "Generated prose primary, original fields secondary");
  check(requests.every(request => request.method === "GET"), "Opening never regenerates or charges");
  const original = structuredClone(row.portrait);
  if (scenario === "edit") {
    await click('[data-action="edit-portrait-paragraph"]');
    const editor = document.querySelector<HTMLTextAreaElement>('[data-profile-portrait] textarea')!;
    const updated = "我补充确认：只讲自己实际跑通的工作流，清楚说明成本、边界和不能复现的地方。";
    await input(editor, updated); await click('[data-action="save-portrait-paragraph"]');
    await wait(() => document.querySelector('[data-profile-portrait] [role="alert"]'), "failed save is visible");
    check(editor.value === updated && JSON.stringify(row.portrait) === JSON.stringify(original), "Failure keeps edited draft and saved portrait intact");
    saveFailure = false; await click('[data-action="save-portrait-paragraph"]');
    await wait(() => !document.querySelector('[data-profile-portrait] textarea'), "explicit retry saves paragraph");
    check(row.portrait.identity[0].paragraphs[0].text === updated && row.portrait.identity[0].paragraphs[0].source === "user" && !row.portrait.identity[0].paragraphs[0].evidenceRefs.length, "Edited paragraph becomes explicit user text");
    check(JSON.stringify(row.portrait.style) === JSON.stringify(original.style) && JSON.stringify(row.portrait.memory) === JSON.stringify(original.memory), "Unrelated dimensions preserved");
    await click('[data-action="profile-detail-close"]'); await loadProfiles(true); await open();
    check(document.querySelector('[data-profile-dimension=identity]')?.textContent?.includes(updated), "Full paragraph survives real re-read/reopen");
  } else if (scenario === "wizard") {
    saveFailure = false; await click('[data-action="edit-profile"]');
    check(document.querySelectorAll('.cf-profile-progress li').length === 4, "Four-step input preserved");
    for (let i = 0; i < 3; i++) await click('[data-action="profile-next"]');
    const pref = [...document.querySelectorAll<HTMLTextAreaElement>('[data-profile-editor] textarea')].find(node => node.getAttribute('aria-label')?.includes('对标账号'));
    check(pref?.value === row.creativePreferences, "Optional preference input preserves original text");
    await input(pref!, "喜欢实操、具体成本和失败边界，不要空泛工具测评"); await click('[data-action="save-profile"]');
    await wait(() => document.querySelector('[data-profile-portrait]'), "Original detail returns after edit");
    check(row.creativePreferences.includes("失败边界") && JSON.stringify(row.portrait) === JSON.stringify(original), "Form update never discards generated portrait");
  }
  check(requests.every(request => request.method === "GET" || request.path === "/profiles/profile" && request.method === "PATCH"), "No accidental paid action");
  check(!document.querySelector('[data-profile-portrait] [data-action="confirm-memory"]'), "Tentative experience does not become confirmed memory");
  return { scenario, dimensions: PORTRAIT_DIMENSIONS.length, revision: row.revision, paidCalls: 0, requests: requests.map(({ path, method }) => ({ path, method })) };
};
