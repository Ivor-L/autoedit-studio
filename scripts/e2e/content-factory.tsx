// Production board/source/services with mocked IPC/HTTP only. Local-agent workspaces have their own M0 suite.
import React from "react";
import { createRoot } from "react-dom/client";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { api } from "../../apps/desktop/src/lib/api";
import { ContentFactoryPage } from "../../apps/desktop/src/features/content-factory/ContentFactoryPage";
import { InspirationDetail } from "../../apps/desktop/src/features/content-factory/InspirationDetail";
import { IdeaComposer } from "../../apps/desktop/src/features/content-factory/InspirationPage";
import { EditOptions, useEditChoices } from "../../apps/desktop/src/features/autoedit/EditOptions";
import { useAutoeditText } from "../../apps/desktop/src/features/autoedit/text";
import { useAppStore } from "../../apps/desktop/src/stores/app-store";
import type { Inspiration, RadarConfig, RadarState } from "../../apps/desktop/src/features/content-factory/cloud";
import type { NexcutLocalStyle, StyleLearningState, WritingDnaProfile } from "@pi-desktop/shared";
import { RadarPanel } from "../../apps/desktop/src/features/content-factory/RadarPanel";
import { factoryText } from "../../apps/desktop/src/features/content-factory/text";
import { baselineProfile } from "../../apps/desktop/src/features/content-factory/profiles";
import { loadProfiles } from "../../apps/desktop/src/features/content-factory/profileStore";
import { cloud } from "../../apps/desktop/src/features/content-factory/cloud";
import { discovery, type TopicBrief } from "../../apps/desktop/src/features/content-factory/discovery";
import { projectForRecommendation, projectForInspiration, sendProjectToEdit, deleteContentProject } from "../../apps/desktop/src/features/content-factory/flows";
import { currentFactory, resetFactoryForTests } from "../../apps/desktop/src/features/content-factory/store";
import type { IterationProject } from "../../apps/desktop/src/features/content-factory/iterationProject";
import { setProfileScope } from "../../apps/desktop/src/features/content-factory/profileScope";
import { clearPolledCache } from "../../apps/desktop/src/features/content-factory/shared";
import "../../apps/desktop/src/styles/tokens.css";
import "../../apps/desktop/src/styles/base.css";
import "../../apps/desktop/src/styles/ui-kit.css";
import "../../apps/desktop/src/styles/chat-shell.css";
import "../../apps/desktop/src/features/autoedit/autoedit.css";
import "../../apps/desktop/src/features/content-factory/content-factory.css";
declare global { interface Window { uiProbe: () => Promise<{ scenarios: string[]; noRealNetwork: boolean }>; factoryScreenshot: (page: string, theme: string) => Promise<void>; } }
type RequestRow = { path: string; method: string; body: Record<string, unknown> };
const object = (value: unknown): Record<string, unknown> => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
const check = (v: unknown, message: string) => { if (!v) throw Error(message); };
let loginRequired = false, held = false, release: (() => void) | undefined, collectionRuns = 0;
let sources: Inspiration[] = [{ id: "idea", title: "My original idea", body: "Teach a useful lesson", sourceType: "text", profileId: "default" }];
const requests: RequestRow[] = [];
const brief: TopicBrief = { version: 1, recommendationId: "recommended", batchId: "batch", directionId: "direction", directionRevision: 1, title: "Our selected topic", angle: "Show practical evidence", audience: "Makers", goal: "Trust", platform: "抖音", format: "口播", reason: "Practical expertise", outline: ["Explain the decision"], missingEvidence: ["Add our real example"], sources: [{ id: "radar", title: "Original reference", platform: "抖音", summary: "Source evidence", evidence: "text" }], createdAt: "2026-12-01" };
const radar: RadarState = { config: { keywords: ["useful"], creators: [], platforms: ["抖音"], schedule: "manual" }, serviceAvailable: true, nextRunAt: null };
const response = (data: unknown, status = 200) => new Response(JSON.stringify(status < 400 ? { ok: true, data } : { detail: data }), { status, headers: { "content-type": "application/json" } });
let owner = "fixture-user", radarSaveFailures = 0, creatorHold = false, releaseCreator: (() => void) | undefined;
const revealed: Array<string | undefined> = [], prompts: string[] = [];
let localStyles: NexcutLocalStyle[] = [{ name: "Fixture style", sampleCount: 1, distilled: true, summary: "Concise", updatedAt: null }];
const dna: WritingDnaProfile = { languageDna: "1. Explain plainly", structurePatterns: "1. Evidence then lesson", cognitiveFramework: "1. Practical evidence", writingDna: "1. Be concrete", visualStyleGuide: "1. Simple", materialStrategy: "1. Own examples" };
const learning: StyleLearningState = { version: 1, adjustments: [], corpus: [], editSignals: [], acknowledgedProjects: [], lastDistilledAt: null, distilledCorpusIds: [], candidate: null, versions: [] };
Object.assign(api, {
  nexcutAccountStatus: async () => ({ loggedIn: true, billing: true, user: { id: owner } }), loadNexcutFactory: async () => null, saveNexcutFactory: async () => {},
  listNexcutStyles: async () => localStyles,
  readNexcutStyle: async (name: string) => ({ ...localStyles.find(style => style.name === name), name, profile: dna }),
  nexcutStyleLearning: async () => learning,
  revealNexcutStyles: async (name?: string) => { revealed.push(name); },
  createNexcutStyle: async (name: string) => { if (!localStyles.some(style => style.name === name)) localStyles.push({ name, sampleCount: 0, distilled: false, summary: "", updatedAt: null }); return name; },
  addNexcutStyleText: async (name: string, _title: string, text: string) => { check(text.length >= 80, "Real sample minimum"); localStyles = localStyles.map(style => style.name === name ? { ...style, sampleCount: style.sampleCount + 1 } : style); return "sample.md"; },
  createSession: async (input: { providerId?: string; modelId?: string; projectPath?: string }) => ({ session: { id: `session-${prompts.length}`, title: "Fixture discussion", messages: [], projectPath: input.projectPath, providerId: input.providerId, modelId: input.modelId, mode: "agent", source: "pi" } }),
  prompt: async (input: { content: string }) => { prompts.push(input.content); return { accepted: true }; },
  deriveSessionTitle: async () => ({}), listSessions: async () => ({ sessions: [] }), listQueuedPrompts: async () => ({ entries: [] }),
});
useAppStore.setState({ workspace: { path: "/fixture/local", name: "Fixture" }, sessions: [], runningSessions: {}, providers: [{ id: "fixture", name: "Fixture", vendorKey: "fixture", createdAt: "2026-12-01", updatedAt: "2026-12-01", type: "custom", protocol: "openai", enabled: true, authKind: "none", hasSecret: false, supportsReasoning: false, supportedThinkingLevels: [], models: [{ id: "current", contextWindow: 32000, maxTokens: 4000, thinkingLevels: [], defaultThinkingLevel: "off" }] }], providerModels: {}, recentModels: [], settings: { ...useAppStore.getState().settings!, defaultProviderId: "fixture", defaultModelId: "current" }, navStack: [{ page: "inspiration" }], navIndex: 0 });
window.fetch = (async (input, init = {}) => {
  const url = new URL(String(input)), path = url.pathname.replace("/api/cloud/content", ""), body = object(typeof init.body === "string" ? JSON.parse(init.body) as unknown : undefined);
  requests.push({ path, body, method: init.method || "GET" });
  if (loginRequired && path.startsWith("/inspirations")) return response({ code: "LOGIN_REQUIRED", message: "Sign in" }, 401);
  if (path === "/profiles") return response({ profiles: [{ ...baselineProfile("Fixture", "Useful lessons"), id: "default", revision: 1, createdAt: "2026-12-01", updatedAt: "2026-12-01" }], defaultProfileId: "default", activeProfileId: "default", maxProfiles: 5 });
  if (path === "/calendar") return response({ items: [], workerAvailable: false });
  if (path === "/topics/library") return response({ items: [], nextCursor: null });
  if (path.endsWith("/feedback")) return response({ item: { id: brief.recommendationId, brief, feedback: body.state } });
  if (path === "/inspirations" && (init.method || "GET") === "GET") { if (held) await new Promise<void>(resolve => { release = resolve; }); return response({ items: sources, nextCursor: null }); }
  if (path === "/inspirations/text") { check(Object.keys(body).every(k => ["text", "title"].includes(k)), "Strict text input"); const item: Inspiration = { id: `saved-idea-${sources.length}`, title: String(body.title || body.text), body: String(body.text), sourceType: "text", profileId: "default" }; sources.push(item); return response({ inspiration: item, created: true }, 201); }
  if (path === "/inspirations/link") { check(Object.keys(body).join() === "url", "Explicit link request"); const item: Inspiration = { id: "link", title: "Source is not our topic", body: "Evidence", sourceType: "link", profileId: "default", breakdownStatus: "analyzing" }; sources.push(item); return response({ jobId: "link-job", status: "queued", inspirationIds: [item.id], inspiration: item, error: null }, 202); }
  if (path === "/inspirations/link-jobs/link-job") return response({ jobId: "link-job", status: "completed", inspirationIds: ["link"], inspiration: sources.find(s => s.id === "link"), error: null });
  if (path.startsWith("/inspirations/") && init.method === "DELETE") { sources = sources.filter(s => s.id !== path.split("/").at(-1)); return response(null); }
  if (path.startsWith("/inspirations/")) return response({ inspiration: sources.find(s => s.id === path.split("/").at(-1)) || null });
  if (path === "/avatars") return response({ items: [] });
  if (path === "/asr/capabilities") return response({ version: 1, execution: "cloud", model: "qwen3-asr-flash-filetrans" });
  if (path === "/radar") {
    if (init.method === "PUT") { if (radarSaveFailures-- > 0) return response({ message: "Controlled save failure" }, 503); radar.config = body as unknown as RadarConfig; }
    return response(radar);
  }
  if (path === "/radar/creators/resolve") {
    if (creatorHold) await new Promise<void>(resolve => { releaseCreator = resolve; });
    return response({ jobId: "lookup", status: "completed", credits: 2, result: { creator: { id: "actual-xhs", name: "Verified creator", platform: "小红书", accountRef: "64abc1234567890123456789", profileUrl: String(body.url), enabled: true } } });
  }
  if (path === "/api/jobs") return new Response("[]");
  if (path === "/api/presets") return new Response(JSON.stringify([{ id: "one", title: "One", tags: [], hooks: ["frame", "circle", "blur", "tear", "spot"], cover: null, sampleCount: 1, official: true }, { id: "two", title: "Two", tags: [], hooks: [], cover: null, sampleCount: 1, official: true }]));
  if (path === "/radar/run") { if (body.confirm) collectionRuns++; return response(body.confirm ? { requestCount: 1, credits: 3, jobId: "radar-job", status: "queued" } : { requestCount: 1, totalCredits: 3, enabled: true }); }
  if (path === "/radar/jobs/radar-job") return response({ jobId: "radar-job", status: "completed", inspirationIds: [] });
  if (path === "/api/effects" || path === "/api/materials/folders") return new Response("[]");
  if (path === "/api/uploads/from-url") return response({ error: "Old engine" }, 404);
  throw Error("Forbidden real network " + input);
}) as typeof fetch;
await i18n.use(initReactI18next).init({ lng: "en", resources: {}, fallbackLng: "en" });
const root = createRoot(document.getElementById("root")!);
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const wait = async (predicate: () => unknown, message: string) => { const until = Date.now() + 6500; while (!predicate()) { if (Date.now() > until) throw Error("Timed out " + message); await sleep(15); } };
const render = async (element: React.ReactNode) => { root.render(element); await sleep(50); };
const click = async (selector: string) => { const node = document.querySelector<HTMLButtonElement>(selector); check(node && !node.disabled, selector); node!.click(); await sleep(30); };
window.uiProbe = async () => {
  const scenarios = [];
  await loadProfiles(); await render(<ContentFactoryPage page="inspiration" />); await wait(() => document.querySelector('[data-topic-card="inspiration:idea"]'), "board idea");
  const before = currentFactory().projects.length;
  await click('[data-topic-card="inspiration:idea"] [data-action="open-topic-card"]');
  check(currentFactory().projects.length === before && document.querySelector('[data-idea-detail="idea"]'), "Inspecting never creates a project");
  await click('[data-action="idea-back"]'); scenarios.push("inspect-before-create");
  const saved = await cloud.createTextInspiration("My deliberate saved idea"); check(currentFactory().projects.length === before, "Saving does not create");
  const id = await projectForInspiration(saved); check(currentFactory().projects.length === before + 1, "Explicit start creates"); check(await projectForInspiration(saved) === id, "One origin owns one project"); scenarios.push("saved-versus-started");
  const [recommended, duplicate] = await Promise.all([projectForRecommendation(brief), projectForRecommendation(brief)]); check(recommended === duplicate, "Recommendation dedupe");
  await discovery.feedback(brief.recommendationId, "selected"); const alternative = await projectForRecommendation({ ...brief, recommendationId: "alternative", angle: "Other real angle" }); check(alternative !== recommended, "Angles are independent"); scenarios.push("recommendation-identities");
  const link = await cloud.createLinkInspiration("https://v.douyin.com/example"); const job = await cloud.linkJob(link.jobId!); check(job.inspirationIds[0] === "link" && !currentFactory().projects.some(p => p.inspirationId === "link"), "Durable link observation never writes script from original title"); scenarios.push("durable-link-no-implicit-project");
  await render(<RadarPanel tx={factoryText("en")} onRan={() => {}} />); await wait(() => !document.querySelector<HTMLButtonElement>('[data-action="radar-plan"]')?.disabled, "radar read"); await click('[data-action="radar-plan"]'); check(collectionRuns === 0, "Quote is free"); await click('[data-action="radar-confirm"]'); await wait(() => collectionRuns === 1, "confirmed collection"); scenarios.push("confirmed-radar");
  await render(<ContentFactoryPage page="styles" />); await wait(() => document.body.textContent?.includes("Fixture style"), "local asset list"); check(!requests.some(r => r.path === "/styles"), "Writing assets stay local"); scenarios.push("local-style-assets");
  const manualProject = currentFactory().projects.find(p => p.id === id)!; await deleteContentProject(manualProject, saved); check(!currentFactory().projects.some(p => p.id === id) && !sources.some(s => s.id === saved.id), "Manual deletion removes source and draft");
  await sendProjectToEdit(recommended, "https://fixture.invalid/video", "Title").then(() => { throw Error("Must reject old engine"); }, error => check(error.kind === "unsupported", "Old engine remains explicit")); scenarios.push("delete-and-degraded-edit");
  loginRequired = true; await cloud.listInspirations().then(() => { throw Error("Must require login"); }, error => check(error.kind === "login", "Sign-in error preserved")); loginRequired = false;
  clearPolledCache(); held = true; await render(<ContentFactoryPage page="inspiration" />); await wait(() => release, "held sources"); check(document.querySelector('[data-topic-card="project:' + recommended + '"]'), "Existing local projects stay visible during cloud refresh"); held = false; release!(); await wait(() => document.querySelector('[data-topic-card="inspiration:idea"]'), "refresh settled"); scenarios.push("login-and-cached-projects");
  await retainedCoverage(scenarios);
  return { scenarios, noRealNetwork: true };
};
window.factoryScreenshot = async (page: string, theme: string) => {
  document.documentElement.dataset.theme = theme;
  if (page === "edit-options") await render(<EditFixture />);
  else if (page === "composer") { await render(<IdeaComposer tx={factoryText("en")} onText={async () => {}} onLink={() => {}} />); await fill('.cf-composer-input', Array.from({ length: 20 }, (_, i) => "Long line " + i).join("\n")); }
  else if (page === "radar") await render(<RadarPanel tx={factoryText("en")} onRan={() => {}} />);
  else if (page === "detail") await render(<InspirationDetail item={sources[0]} tx={factoryText("en")} hasProject={false} onBack={() => {}} readOnly />);
  else await render(<ContentFactoryPage page={page === "assets" ? "styles" : "inspiration"} />);
};

function EditFixture() { const state = useEditChoices({ preset: "one" }), tx = useAutoeditText(); return <section data-edit-fixture className="page-frame"><EditOptions state={state} tx={tx} compact /><output data-edit-values>{JSON.stringify(state.choices)}</output></section>; }
async function fill(selector: string, value: string) {
  const node = document.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector); check(node, selector);
  Object.getOwnPropertyDescriptor(node!.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, "value")!.set!.call(node, value);
  node!.dispatchEvent(new Event("input", { bubbles: true })); node!.dispatchEvent(new Event("change", { bubbles: true })); await sleep(30);
}
async function clickText(text: string, scope: ParentNode = document) { const node = [...scope.querySelectorAll<HTMLButtonElement>("button")].find(button => button.textContent?.trim() === text); check(node && !node.disabled, text); node!.click(); await sleep(30); }
async function retainedCoverage(scenarios: string[]) {
  // Real local assets: inspect/read, reveal, use, and explicit create/distill without model side effects from observation.
  clearPolledCache(); await render(<ContentFactoryPage page="styles" />); await wait(() => document.querySelector('[data-action="view-style"]'), "style list");
  const promptBefore = prompts.length; await click('[data-action="view-style"]'); await wait(() => document.querySelector('[data-dna="languageDna"]'), "actual DNA detail");
  check(prompts.length === promptBefore, "Style inspection never distills"); await click('[data-action="style-folder"]'); check(revealed.at(-1) === "Fixture style", "Reveal correct style");
  await click('[data-action="use-style"]'); await wait(() => currentFactory().scripts.some(script => script.styleName === "Fixture style"), "style use creates bound draft");
  await render(null); clearPolledCache(); await render(<ContentFactoryPage page="styles" />); await clickText(factoryText("en").newStyle);
  await fill('[role="dialog"] input', "New owned style"); await fill('[role="dialog"] label:last-of-type textarea', "Actual original sample. ".repeat(8));
  const create = document.querySelector<HTMLButtonElement>('[role="dialog"] .autoedit-dialog-foot button:last-child'); check(create, "Create style"); create!.click();
  await wait(() => prompts.length === promptBefore + 1, "create explicitly admits real local-agent prompt"); check(localStyles.find(style => style.name === "New owned style")?.sampleCount === 1, "Owned sample saved once");
  useAppStore.setState({ runningSessions: {}, isRunning: false });
  await render(null); clearPolledCache(); await render(<ContentFactoryPage page="styles" />); await wait(() => document.querySelector('[aria-label="Fixture style"]'), "reopen style"); await click('[aria-label="Fixture style"]'); await click('[data-action="distill-style"]'); await wait(() => prompts.length === promptBefore + 2, "explicit redistillation prompt"); scenarios.push("local-style-create-detail-reveal-use-distill");

  // Retain the single-homepage field, paste/no-charge, failed-save replay and stale-owner UI gates.
  await render(<RadarPanel tx={factoryText("en")} onRan={() => {}} />); await wait(() => document.querySelector('[data-action="radar-add"]'), "radar available"); await click('[data-action="radar-add"]');
  const tx = factoryText("en"); await clickText(tx.radarCreators, document.querySelector('[role="dialog"]')!);
  check(document.querySelectorAll('[data-creator-homepage-only] input').length === 1 && !document.querySelector('[data-creator-homepage-only] select'), "One homepage field only");
  const lookups = () => requests.filter(request => request.path === "/radar/creators/resolve").length;
  const beforePaste = lookups(); await fill('[data-creator-homepage]', "https://www.xiaohongshu.com/user/profile/64abc1234567890123456789"); check(lookups() === beforePaste, "Pasting never bills lookup");
  radarSaveFailures = 1; await click('[data-action="save-radar-add"]'); await wait(() => document.querySelector('[role="alert"]'), "failed config save"); const once = lookups();
  await click('[data-action="save-radar-add"]'); await wait(() => !document.querySelector('[role="dialog"]'), "retry config save"); check(lookups() === once && radar.config.creators.length === 1, "Save retry reuses verified lookup without duplicate billing");
  await click('[data-action="radar-add"]'); await clickText(tx.radarCreators, document.querySelector('[role="dialog"]')!); creatorHold = true;
  await fill('[data-creator-homepage]', "https://www.xiaohongshu.com/user/profile/64abc1234567890123456788"); await click('[data-action="save-radar-add"]'); await wait(() => releaseCreator, "lookup held");
  const savesBefore = requests.filter(r => r.path === "/radar" && r.method === "PUT").length; owner = "changed-owner"; window.dispatchEvent(new Event("nexcut-account-changed")); creatorHold = false; releaseCreator!(); await sleep(100);
  check(requests.filter(r => r.path === "/radar" && r.method === "PUT").length === savesBefore && !document.querySelector('[role="dialog"]'), "Stale account lookup cannot write config");
  owner = "fixture-user"; window.dispatchEvent(new Event("nexcut-account-changed")); await loadProfiles(true); scenarios.push("creator-homepage-idempotent-save-stale-owner");
  await render(null); clearPolledCache(); await render(<RadarPanel tx={tx} onRan={() => {}} />); await wait(() => document.querySelector('[data-action="radar-settings"]'), "radar settings");
  await click('[data-action="radar-add"]'); await fill('[role="dialog"] textarea', "new keyword"); await click('[data-action="save-radar-add"]'); await wait(() => !document.querySelector('[role="dialog"]'), "keyword added");
  const keyword = document.querySelector('[data-radar-kind="keyword"][data-radar-label="new keyword"]'); check(keyword, "Keyword rendered");
  const remove = keyword!.querySelector<HTMLButtonElement>('.danger')!; remove.click(); await sleep(30); check(radar.config.keywords.includes("new keyword"), "First delete click only arms"); remove.click(); await wait(() => !radar.config.keywords.includes("new keyword"), "confirmed keyword deletion");
  await click('[data-action="radar-settings"]'); const platform = [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] .cf-radar-platforms button')].find(button => button.textContent?.trim() === tx.platforms["小红书"]);
  check(platform, "Platform checkbox"); const wasSelected = platform!.getAttribute("aria-pressed") === "true"; platform!.click(); await sleep(30); await click('[data-action="save-radar-settings"]'); await wait(() => !document.querySelector('[role="dialog"]'), "platform saved"); check(radar.config.platforms.includes("小红书") !== wasSelected, "Platform choice persisted"); scenarios.push("keyword-platform-confirmed-delete");

  await render(<IdeaComposer tx={tx} onText={async () => {}} onLink={() => {}} />); await fill('.cf-composer-input', "An IME input"); const input = document.querySelector<HTMLTextAreaElement>('.cf-composer-input')!;
  const count = () => requests.filter(r => r.path === "/inspirations/text").length; const before = count();
  const ime = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, isComposing: true }); input.dispatchEvent(ime); const shift = new KeyboardEvent("keydown", { key: "Enter", shiftKey: true, bubbles: true, cancelable: true }); input.dispatchEvent(shift); await sleep(30); check(count() === before && !ime.defaultPrevented && !shift.defaultPrevented, "IME and Shift+Enter do not submit");
  input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })); await wait(() => count() === before + 1, "Enter submits once");
  await fill('.cf-composer-input', Array.from({ length: 20 }, (_, i) => "Long composer line " + i).join("\n")); const cs = getComputedStyle(input), limit = parseFloat(cs.lineHeight) * 7 + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
  check(input.getBoundingClientRect().height <= limit + 2 && cs.overflowY === "auto", "Composer bounds seven lines with inner scrolling"); scenarios.push("composer-ime-shift-enter-bounded-overflow");

  await render(<EditFixture />); await wait(() => document.querySelector('.autoedit-pick-current'), "edit options presets");
  for (const group of [...document.querySelectorAll<HTMLElement>('[role="radiogroup"]')]) {
    const options = [...group.querySelectorAll<HTMLButtonElement>('[role="radio"]')]; check(options.length >= 2, "Choice group options");
    for (const option of options) { option.click(); await sleep(15); check(option.getAttribute("aria-checked") === "true", "Every editing option is selectable"); }
  }
  await click('.autoedit-pick-current'); await click('.autoedit-preset-choice:last-child'); check(document.querySelector('[data-edit-values]')?.textContent?.includes('"preset":"two"'), "Preset modal changes shared edit choice");
  check(document.querySelectorAll('[role="radiogroup"]').length === 5, "Trim/material/hook/output/music groups retained"); scenarios.push("shared-edit-options-all-values-and-preset");
}

// Bounded visual regression entry: production page, stores and actions; only IPC/HTTP are fixtures.
const layoutTitles = {
  en: { title: "Demo: the practical decision behind a better creative workflow with evidence", angle: "Compare real trade-offs with an unusually-long-unbroken-reference-" + "evidence".repeat(12) },
  "zh-CN": { title: "演示：用真实案例说明创作流程中的关键取舍与具体方法", angle: "通过真实证据讲清楚方案取舍，不把参考素材的原始标题当成自己的选题。".repeat(3) },
};
const layoutFrame = () => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
let layoutBaseMutations = 0;
Object.assign(window, { libraryLayoutProbe: {
  async setup(language: "en" | "zh-CN", theme: string, empty = false) {
    await render(null); document.documentElement.dataset.theme = theme; document.documentElement.lang = language; await i18n.changeLanguage(language);
    await loadProfiles(); setProfileScope(owner, "default", "default"); clearPolledCache();
    const copy = layoutTitles[language];
    const projects: IterationProject[] = empty ? [] : Array.from({ length: 18 }, (_, index) => ({ id: "layout-" + index, accountId: owner, profileId: "default", title: copy.title + " " + (index + 1), topic: copy.angle, scriptId: "layout-script-" + index, createdAt: "2026-12-01", ...(index % 3 === 2 ? { manualStatus: "done" as const } : {}) }));
    if (!empty) projects.push({ ...projects[0], id: "layout-archived", archived: true });
    resetFactoryForTests({ version: 1, projects, scripts: projects.map((project, index) => ({ id: project.scriptId, title: project.title, body: index % 3 === 1 ? "Real owned script" : "", updatedAt: "2026-12-01" })) });
    sources = empty ? [] : [{ id: "layout-idea", title: language === "en" ? "Demo: a saved idea" : "演示：已保存的想法", body: "Fixture idea", sourceType: "text", profileId: "default" }];
    layoutBaseMutations = requests.filter(row => row.method !== "GET").length;
    await render(<ContentFactoryPage page="inspiration" />);
    await wait(() => document.querySelector("[data-topic-board]") && (empty ? document.querySelectorAll(".iteration-column-empty").length === 3 : document.querySelectorAll("[data-topic-card]").length === 19), "real library layout");
    await layoutFrame(); return this.layout();
  },
  async expand() { await fill(".cf-composer-input", Array.from({length:20}, (_,index) => "Demo composer line " + index).join("\n")); await layoutFrame(); const input = document.querySelector<HTMLTextAreaElement>(".cf-composer-input")!; check(input.value.split("\n").length === 20 && input.getBoundingClientRect().height > 100 && getComputedStyle(input).overflowY === "auto", "Expanded composer actually reaches seven-line bound"); return this.layout(); },
  async bottom() { const scroll = document.querySelector<HTMLElement>(".cf-library-scroll")!; scroll.scrollTop = scroll.scrollHeight; await layoutFrame(); return this.layout(); },
  async actions() {
    const before = JSON.stringify(currentFactory());
    check(!document.querySelector('.iteration-topic-actions'), "No manual status actions");
    await click('[data-topic-card="project:layout-0"]');
    check(useAppStore.getState().page === "projects", "Whole-card opens Work detail");
    check(JSON.stringify(currentFactory()) === before && requests.filter(row => row.method !== "GET").length === layoutBaseMutations, "Opening never starts production");
    return { wholeCard: true, automaticStatus: true, noPaidCalls: true };
  },
  layout() {
    const surface = document.querySelector<HTMLElement>(".cf-library-surface")!, scroll = surface.querySelector<HTMLElement>(".cf-library-scroll")!, dock = surface.querySelector<HTMLElement>(".cf-library-dock")!;
    const sr = scroll.getBoundingClientRect(), dr = dock.getBoundingClientRect();
    const cards = [...document.querySelectorAll<HTMLElement>("[data-topic-card], [data-smart-edit-card]")];
    const violations: string[] = [];
    if (document.documentElement.scrollWidth > innerWidth || surface.scrollWidth > surface.clientWidth || scroll.scrollWidth > scroll.clientWidth) violations.push("horizontal overflow");
    if (sr.bottom > dr.top + 1 || dr.bottom > innerHeight + 1 || sr.height < 200) violations.push("footer overlaps scrollport or consumes content");
    if (surface.querySelector('.iteration-board-controls, [data-topic-board] input, [data-topic-board] [role="group"], [data-local-video-intake], input[type="file"]')) violations.push("removed controls returned");
    if (document.querySelector('[data-topic-card="project:layout-archived"]')) violations.push("archived card returned");
    for (const card of cards) {
      const title = card.querySelector<HTMLElement>(".iteration-topic-title")!; if (!Number.isFinite(parseFloat(getComputedStyle(title).lineHeight)) || parseFloat(getComputedStyle(title).fontSize) < 12) violations.push("typography tokens unresolved");
      const rect = card.getBoundingClientRect();
      if (rect.left < 0 || rect.right > innerWidth || card.scrollWidth > card.clientWidth) violations.push("card overflow");
      for (const label of card.querySelectorAll<HTMLElement>(".iteration-topic-title, .iteration-topic-angle")) if (label.getBoundingClientRect().height > parseFloat(getComputedStyle(label).lineHeight) * 2 + 1) violations.push("title/angle exceeds two lines");
      for (const badge of card.querySelectorAll<HTMLElement>(".iteration-topic-meta .badge")) if (badge.getBoundingClientRect().width >= rect.width - 26) violations.push("badge stretched");
      for (const button of card.querySelectorAll<HTMLButtonElement>("button")) {
        const br = button.getBoundingClientRect();
        if (br.top >= sr.top && br.bottom <= sr.bottom && br.bottom > dr.top) violations.push("action under footer");
      }
    }
    return { violations, width: innerWidth, documentWidth: document.documentElement.scrollWidth, cardCount: cards.length, scrollBottom: sr.bottom, dockTop: dr.top, dockBottom: dr.bottom, dockHeight: dr.height, columns: [...document.querySelectorAll("[data-board-column]")].map(node => node.getAttribute("data-board-column")), mutations: requests.filter(row => row.method !== "GET").length - layoutBaseMutations };
  },
} });
