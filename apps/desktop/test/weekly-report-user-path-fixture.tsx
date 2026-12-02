import React from "react";
import { createRoot } from "react-dom/client";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { catalogs } from "@pi-desktop/i18n";
import { api } from "../src/lib/api";
import { WeeklyReportPanel } from "../src/features/content-factory/WeeklyReportPanel";
import { ContentFactoryPage } from "../src/features/content-factory/ContentFactoryPage";
import { baselineProfile } from "../src/features/content-factory/profiles";
import { activeCreatorProfile, loadProfiles } from "../src/features/content-factory/profileStore";
import { setProfileScope } from "../src/features/content-factory/profileScope";
import { ensureFactoryLoaded, resetFactoryForTests, currentFactory, flushFactory } from "../src/features/content-factory/store";
import { clearPolledCache } from "../src/features/content-factory/shared";
import { useAppStore } from "../src/stores/app-store";
import { pollIterationNotices } from "../src/features/content-factory/iterationNotices";
import { persistCreatorNotice, creatorNotices } from "../src/features/creator/jobNotices";
import { openCreatorNoticeTarget, clearCreatorRoute } from "../src/features/creator/jobRoutes";
import { cloudRead } from "../src/features/content-factory/cloud";
import "../src/features/content-factory/content-factory.css";
import "../src/features/content-factory/iteration.css";
import "../src/features/autoedit/autoedit.css";
const check = (value: unknown, text: string) => { if (!value) throw Error("P3.8: " + text); };
const root = createRoot(document.getElementById("root")!), i18n = createInstance();
await i18n.init({ lng: "en", resources: { en: { translation: catalogs.en }, "zh-CN": { translation: catalogs["zh-CN"] } } });
let profile = { ...baselineProfile("Owned profile", "Evidence"), id: "profile", revision: 1, createdAt: "2026-12-01", updatedAt: "2026-12-01" };
let owner = "owner", mode = "ok", visible = true, route = false, week = "2026-11-23", posts = 0, memories = 0, notifications = 0;
let accountRelease: (() => void) | undefined, holdAccount = false;
let release: (() => void) | undefined, settled = false, memoryResult: Record<string, unknown> | null = null;
const requests: Array<{ path: string; method: string; body?: Record<string, unknown> }> = [], paidIds: string[] = [], unexpected: string[] = [];
const response = (data: unknown) => new Response(JSON.stringify({ ok: true, data }));
let lastSaved: unknown;
Object.assign(api, { loadNexcutFactory: async () => null, saveNexcutFactory: async (value: unknown) => { lastSaved = structuredClone(value); }, saveNexcutIdeaMedia: async () => ({}), listNexcutStyles: async () => [],
 nexcutAccountStatus: async () => { if (holdAccount) await new Promise<void>(resolve => { accountRelease = resolve; }); return { loggedIn: true, user: { id: owner } }; }, prompt: async () => { throw Error("No local model"); } });
const cohort = { platform: "抖音", contentType: "presenter", series: null, isSponsored: false, window: "72h", sampleCount: 4, stats: { views: { n: 4, median: 100, p75: 150 } }, members: [{ recordId: "record", projectId: "work", metrics: { views: 100 }, uncertain: false }] };
const review = () => ({ id: "weekly-review", profileId: "profile", cohorts: [cohort], conclusion: "scale", summary: "Keep one measured weekly experiment", memoryEligible: true, uncertain: false, experiment: { variable: "opening", hypothesis: "Lead with actual results", successCriterion: "Compare within this cohort", window: "72h" } });
window.fetch = (async (input, init = {}) => {
 const url = new URL(String(input)), path = url.pathname.replace("/api/cloud/content", ""), method = init.method || "GET";
 const body = typeof init.body === "string" ? JSON.parse(init.body) : undefined; requests.push({ path, method, body });
 if (path === "/profiles") return response({ profiles: [profile], defaultProfileId: "profile", activeProfileId: "profile", maxProfiles: 5 });
 if (path.endsWith("/quote")) return response({ totalCredits: 3, sufficient: true, estimateOnly: true });
 if (path === "/reviews/weekly" && method === "GET") {
  if (mode === "read-error") throw Error("Controlled read error");
  return response({ profileId: "profile", weekStart: url.searchParams.get("weekStart"), publishedCount: 7, completedCount: 4, productionSeconds: 300,
   strongestContent: { projectId: "strongest-work", metrics: { views: 400 }, attribution: { title: "Actual strongest publication" } }, strongestBasis: "views_relative_to_cohort_median", strongestScore: 2, cohorts: [cohort], experiment: null,
   ...(["cached", "cached-small", "cached-foreign"].includes(mode) ? { review: { ...review(), ...(mode === "cached-foreign" ? { profileId: "other" } : {}), ...(mode === "cached-small" ? { cohorts: [{ ...cohort, sampleCount: 3, stats: { views: { n: 3, median: 100, p75: 150 } } }] } : {}) } } : {}) });
 }
 if (path === "/reviews" && method === "POST") {
  posts++; paidIds.push(body.operationId); const captured = mode;
  if (captured === "hold") await new Promise<void>(resolve => { release = resolve; });
  if (captured === "402") return new Response(JSON.stringify({ ok: false, error: { code: "INSUFFICIENT_CREDITS", message: "Controlled402" } }), { status: 402 });
  if (captured === "timeout") throw new DOMException("Controlled timeout", "TimeoutError");
  if (captured === "malformed") return response({ profileId: "other", id: "invalid" });
  if (captured === "insufficient") return response({ ...review(), conclusion: "insufficient_samples", summary: undefined, memoryEligible: false, credits: 0, experiment: null });
  if (captured === "failed") return response({ status: "failed", jobId: "failed-weekly", error: "Refunded failure" });
  settled = true; return response(review());
 }
 if (path === "/profiles/profile/memory/actions" && method === "POST") {
  memories++; const captured = mode;
  if (captured === "memory-402") return new Response(JSON.stringify({ ok: false, error: { code: "INSUFFICIENT_CREDITS", message: "Controlled memory402" } }), { status: 402 });
  if (captured === "memory-timeout") throw new DOMException("Controlled memory timeout", "TimeoutError");
  if (captured === "memory-malformed") return response({ memory: null });
  check(body.confirmed === true && body.refId === "weekly-review" && body.id === "weekly-weekly-review", "memory confirmation/evidence");
  memoryResult = { id: body.id, kind: body.kind, text: body.text, stage: body.stage, confirmedByUser: true, evidence: [] };
  profile = { ...profile, revision: profile.revision + 1, memory: [memoryResult] } as typeof profile; return response({ memory: memoryResult });
 }
 if (path === "/notices") return response({ items: [] });
 if (path === "/metrics/reminders") return response({ items: [] });
 if (path === "/reviews/weekly/reminders") return response({ items: [{ id: "durable-weekly", kind: "profile_weekly", profileId: "profile", weekStart: "2026-11-23", dueAt: "2026-11-30T00:00:00Z" }] });
 if (path === "/inspirations") return response({ items: [], nextCursor: null });
 if (path === "/topics/library") return response({ items: [], nextCursor: null });
 if (path === "/calendar") return response({ items: [], workerAvailable: false });
 if (path === "/api/jobs") return new Response("[]");
 unexpected.push(method + path); throw Error("Unexpected HTTP " + path);
}) as typeof fetch;
window.piDesktop = { platform: "darwin", on: () => () => {}, invoke: async () => { throw Error("Unexpected IPC"); } } as unknown as typeof window.piDesktop;
await ensureFactoryLoaded(); await loadProfiles(true);
const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
const wait = async (predicate: () => unknown, text: string) => { const end = performance.now() + 5000; while (!predicate()) { if (performance.now() > end) throw Error("P3.8: timeout " + text); await new Promise(resolve => setTimeout(resolve, 10)); } await frame(); };
function App() { const page = useAppStore(state => state.page); return <I18nextProvider i18n={i18n}><main className="main-pane" style={{ "--ds-main-pane-min-width": "0px" } as React.CSSProperties}><div className="main-titlebar">NexCut · Offline weekly report</div><div className="route-surface route-page">{visible ? route && page === "inspiration" ? <ContentFactoryPage page="inspiration" /> : <div className="fixture-weekly-frame"><WeeklyReportPanel key={week} profileId="profile" weekStart={week} initiallyOpen /></div> : null}</div></main></I18nextProvider>; }
const render = () => root.render(<App />), ai = () => document.querySelector<HTMLButtonElement>('[data-action="weekly-ai-review"]')!, memory = () => document.querySelector<HTMLButtonElement>('[data-action="weekly-memory-confirm"]')!;
async function mount(readMode = "ok") {
 visible = false; render(); await frame(); clearPolledCache(); clearCreatorRoute(); owner = "owner"; mode = readMode; week = "2026-11-23"; route = false; release = undefined; accountRelease = undefined; holdAccount = false; settled = false; posts = memories = notifications = 0; paidIds.length = 0; requests.length = 0;
 setProfileScope("owner", "profile", "profile"); resetFactoryForTests({ version: 1, projects: [], scripts: [] });
 useAppStore.setState({ page: "projects", navStack: [{ page: "projects" }], navIndex: 0 }); visible = true; render(); await wait(() => document.querySelector('[data-weekly-report]') && (ai() || document.querySelector('[role="alert"]')), "panel");
}
async function interpret() { await wait(() => ai() && !ai().disabled, "quote"); ai().click(); await wait(() => memory() || document.querySelector('[role="alert"]'), "interpretation"); }
async function probe(scenario: string) {
 await mount(scenario.startsWith("cached") ? scenario : scenario === "read-error" ? "read-error" : "ok");
 if (scenario === "read") { check(!posts && !memories && document.querySelector('[data-weekly-strongest]')?.textContent?.includes("Actual strongest publication"), "read is free and strongest shown"); }
 else if (scenario === "cached") { await wait(() => memory(), "cached own review"); check(posts === 0 && memories === 0, "cached interpretation never auto-confirms"); }
 else if (scenario === "cached-small" || scenario === "cached-foreign") { await frame(); check(!memory() && !posts && !memories, "ineligible or foreign cached result cannot write memory"); }
 else if (scenario === "read-error") { check(posts === 0 && memories === 0, "read failure no paidtask"); mode = "ok"; document.querySelector<HTMLButtonElement>('[role="alert"] button')!.click(); await wait(() => ai(), "read retry"); }
 else if (scenario === "insufficient") {
  mode = "insufficient"; await wait(() => ai() && !ai().disabled, "quote"); ai().click();
  await wait(() => document.querySelector('[data-weekly-interpretation]'), "free insufficient result");
  check(!memory() && memories === 0 && !document.querySelector('[role="alert"]') && document.querySelector('[data-weekly-interpretation]')?.textContent?.includes("Insufficient samples"), "insufficient data stays readable and cannot promote memory");
 }
 else if (scenario === "confirm") {
  await interpret(); check(posts === 1 && memories === 0, "paid review not memory confirmation"); memory().click(); await wait(() => memory()?.disabled, "confirmed memory");
  check(memories === 1 && activeCreatorProfile()?.memory.some(item => item.id === "weekly-weekly-review"), "explicit memory persisted with refreshed profile");
 }
 else if (["402", "timeout", "malformed", "failed"].includes(scenario)) {
  mode = scenario; await interpret(); check(posts === 1 && !memory() && memories === 0, "error preserves no-memory state"); mode = "ok"; await interpret();
  check(posts === 2 && memories === 0, "explicit interpretation retry"); check(["402", "failed"].includes(scenario) ? paidIds[0] !== paidIds[1] : paidIds[0] === paidIds[1], "safe weekly retry identity");
 }
 else if (scenario.startsWith("memory-")) {
  await interpret(); mode = scenario; memory().click(); await wait(() => document.querySelector('[role="alert"]') && !memory().disabled, "memory error");
  mode = "ok"; memory().click(); await wait(() => memory().disabled, "memory explicit retry"); check(posts === 1 && memories === 2, "memory retry never reruns paid review");
 }
 else if (scenario === "preflight-unmount" || scenario === "preflight-week") {
  await wait(() => ai() && !ai().disabled, "quote"); holdAccount = true; ai().click(); await wait(() => accountRelease, "held account preflight");
  if (scenario === "preflight-unmount") { visible = false; render(); await frame(); } else { week = "2026-11-16"; render(); await frame(); }
  holdAccount = false; accountRelease!(); await frame(); await frame(); check(posts === 0 && memories === 0, "leaving during account preflight cannot charge");
 }
 else if (["owner", "week", "unmount", "duplicate"].includes(scenario)) {
  mode = "hold"; await wait(() => ai() && !ai().disabled, "quote"); ai().click(); await wait(() => release, "held interpretation");
  if (scenario === "duplicate") ai().click();
  if (scenario === "owner") { owner = "other"; setProfileScope("other", "other", "other"); }
  if (scenario === "week") { week = "2026-11-16"; render(); await frame(); }
  if (scenario === "unmount") { visible = false; render(); await frame(); }
  release!(); await wait(() => settled, "late reply");
  if (scenario === "duplicate") { await wait(() => memory(), "single reply"); check(posts === 1, "doubleclickonepaid"); } else check(!memory() && memories === 0, "late report cannot apply to another scope/week");
 }
 else if (scenario === "route") {
  const deps = { now: () => new Date("2026-12-02"), read: (path: string, signal: AbortSignal) => cloudRead(path, { signal }), save: persistCreatorNotice, notify: async () => { notifications++; } };
  await pollIterationNotices("owner", deps, new AbortController().signal); await pollIterationNotices("owner", deps, new AbortController().signal); await flushFactory();
  check(creatorNotices("owner").length === 1 && notifications === 1 && !!lastSaved, "weekly notice durably stored/deduplicated");
  const notice = creatorNotices("owner")[0]; check(!notice.readAt, "unopened notice unread");
  route = true; render(); openCreatorNoticeTarget("owner", notice.id, notice.target);
  await wait(() => document.querySelector('[role="dialog"] [data-weekly-report="2026-11-23"]'), "exact notice week opened");
  await wait(() => creatorNotices("owner")[0].readAt, "mark read only visible loaded report"); check(posts === 0 && memories === 0, "notice opening no paid or memory action");
 }
 check(!unexpected.length, "external boundary only " + unexpected); return { scenario, posts, memories, paidIds, notifications, revision: profile.revision };
}
Object.assign(window, { weeklyReportProbe: probe,
 async weeklyReportVisual(language: string) { await i18n.changeLanguage(language); await mount(); await interpret(); },
 weeklyReportGeometry() { const node = memory(); node.scrollIntoView({ block: "center" }); const r = node.getBoundingClientRect(), card = document.querySelector('[data-weekly-report]')!.getBoundingClientRect(); const target = { x: r.x + r.width / 2, y: r.y + r.height / 2 }; return { rect: r.toJSON(), card: card.toJSON(), target, hit: !!document.elementFromPoint(target.x,target.y)?.closest('[data-action="weekly-memory-confirm"]'), width: document.documentElement.scrollWidth, posts, memories }; },
 async weeklyReportAfter() { await wait(() => memory().disabled, "coordinate memory confirmation"); check(posts === 1 && memories === 1, "separate one paid one memory"); },
});
