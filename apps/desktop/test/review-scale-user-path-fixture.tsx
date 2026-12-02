import React from "react";
import { createRoot } from "react-dom/client";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { catalogs } from "@pi-desktop/i18n";
import { api } from "../src/lib/api";
import { WorkReviewAction } from "../src/features/content-factory/WorkReviewAction";
import { InspirationPage } from "../src/features/content-factory/InspirationPage";
import { baselineProfile } from "../src/features/content-factory/profiles";
import { loadProfiles } from "../src/features/content-factory/profileStore";
import { setProfileScope } from "../src/features/content-factory/profileScope";
import { ensureFactoryLoaded, resetFactoryForTests, currentFactory } from "../src/features/content-factory/store";
import { clearPolledCache } from "../src/features/content-factory/shared";
import { useAppStore } from "../src/stores/app-store";
import type { ContentReview } from "../src/features/content-factory/publishAnalytics";
import "../src/features/content-factory/content-factory.css";
import "../src/features/content-factory/iteration.css";
import "../src/features/autoedit/autoedit.css";
const check = (value: unknown, text: string) => { if (!value) throw Error("P3.5: " + text); };
const root = createRoot(document.getElementById("root")!), i18n = createInstance();
await i18n.init({ lng: "en", resources: { en: { translation: catalogs.en }, "zh-CN": { translation: catalogs["zh-CN"] } } });
const project = { id: "work", title: "Our Work", topic: "Our series", series: "Measured series", scriptId: "script", accountId: "owner", profileId: "profile", createdAt: "2026-12-01" };
const profile = { ...baselineProfile("Owned profile", "Evidence"), id: "profile", revision: 1, createdAt: "2026-12-01", updatedAt: "2026-12-01" };
let owner = "owner", mode = "ok", visible = true, screen = "review", closed = 0, posts = 0, saves = 0, accountHold = false;
let release: (() => void) | undefined, accountRelease: (() => void) | undefined, settled = false;
let items: Array<Record<string, unknown>> = [];
const bodies: Array<Record<string, unknown>> = [], unexpected: string[] = [];
const response = (data: unknown) => new Response(JSON.stringify({ ok: true, data }));
Object.assign(api, { loadNexcutFactory: async () => null, saveNexcutFactory: async () => { saves++; }, saveNexcutIdeaMedia: async () => ({}),
 nexcutAccountStatus: async () => { if (accountHold) { await new Promise<void>(resolve => { accountRelease = resolve; }); } return { loggedIn: true, user: { id: owner } }; },
 prompt: async () => { throw Error("No model calls"); }, listNexcutStyles: async () => [],
});
window.fetch = (async (input, init = {}) => {
 const url = new URL(String(input)), path = url.pathname.replace("/api/cloud/content", ""), method = init.method || "GET";
 if (path === "/profiles" && method === "GET") return response({ profiles: [profile], defaultProfileId: "profile", activeProfileId: "profile", maxProfiles: 5 });
 if (path === "/api/jobs" && method === "GET") return new Response("[]");
 if (path === "/inspirations/text" && method === "POST") {
  posts++; const body = JSON.parse(String(init.body)); bodies.push(body); const captured = mode;
  if (captured === "hold") await new Promise<void>(resolve => { release = resolve; });
  if (captured === "402") return new Response(JSON.stringify({ ok: false, error: { code: "INSUFFICIENT_CREDITS", message: "402 controlled" } }), { status: 402 });
  if (captured === "timeout") throw new DOMException("Controlled timeout", "TimeoutError");
  const existing = items.find(item => JSON.stringify(item.origin) === JSON.stringify(body.origin));
  const idea = existing ?? { id: "saved-review-idea", accountId: "owner", profileId: "profile", sourceType: "text", body: body.text, title: body.title, origin: body.origin, topicBrief: body.topicBrief, createdAt: "2026-12-01T00:00:00Z" };
  if (!existing) items.push(idea);
  if (captured === "created-unknown") throw new DOMException("Created response lost", "TimeoutError");
  if (captured === "malformed") return response({ inspiration: { ...idea, origin: { kind: "review", id: "wrong-review" } } });
  if (captured === "missing-time") return response({ inspiration: { ...idea, createdAt: undefined } });
  if (captured === "foreign-profile") return response({ inspiration: { ...idea, profileId: "other" } });
  if (captured === "missing-series") return response({ inspiration: { ...idea, topicBrief: { ...(idea.topicBrief as object), series: null } } });
  if (captured === "bad-brief") return response({ inspiration: { ...idea, topicBrief: { ...(idea.topicBrief as object), angle: ["wrong"] } } });
  settled = true; return response({ inspiration: idea });
 }
 if (path === "/inspirations" && method === "GET") return response({ items, nextCursor: null });
 if (path.startsWith("/inspirations/") && method === "GET") return response({ inspiration: items.find(item => item.id === path.split("/").at(-1)) });
 if (path === "/topics/library") return response({ items: [], nextCursor: null });
 if (path === "/calendar") return response({ items: [], workerAvailable: false });
 if (path.endsWith("/quote")) return response({ totalCredits: 3, sufficient: true, estimateOnly: true });
 unexpected.push(method + path); throw Error("Unexpected HTTP " + path);
}) as typeof fetch;
window.piDesktop = { platform: "darwin", on: () => () => {}, invoke: async () => { throw Error("Unexpected IPC"); } } as unknown as typeof window.piDesktop;
await ensureFactoryLoaded(); await loadProfiles(true);
const review: ContentReview = { id: "scale-review", profileId: "profile", projectId: "work", conclusion: "scale", summary: "Repeat one observed experiment", memoryEligible: false, uncertain: false, experiment: null, cohorts: [] };
function App() {
 const page = useAppStore(state => state.page);
 return <I18nextProvider i18n={i18n}><main className="main-pane" style={{ "--ds-main-pane-min-width": "0px" } as React.CSSProperties}><div className="main-titlebar">NexCut · Offline review topic</div><div className="route-surface route-page">{visible ? screen === "library" || page === "inspiration" ? <InspirationPage /> : <div className="fixture-review-frame"><WorkReviewAction project={project} review={review} onPackaging={() => { throw Error("No packaging"); }} onClose={() => { closed++; }} /></div> : null}</div></main></I18nextProvider>;
}
const render = () => root.render(<App />);
const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
const wait = async (predicate: () => unknown, text: string) => { const end = performance.now() + 5000; while (!predicate()) { if (performance.now() > end) throw Error("P3.5: timeout " + text); await new Promise(resolve => setTimeout(resolve, 10)); } await frame(); };
const confirm = () => document.querySelector<HTMLButtonElement>('[data-review-action] > .work-actions > .btn-primary')!;
async function mount(preserve = false) {
 visible = false; render(); await frame(); clearPolledCache(); owner = "owner"; mode = "ok"; screen = "review"; closed = posts = saves = 0; release = undefined; settled = false; accountHold = false; accountRelease = undefined;
 if (!preserve) { items = []; bodies.length = 0; }
 setProfileScope("owner", "profile", "profile"); resetFactoryForTests({ version: 1, projects: [project], scripts: [{ id: "script", projectId: "work", title: "Original draft", body: "Keep original body", updatedAt: "2026-12-01" }] });
 useAppStore.setState({ page: "projects", navStack: [{ page: "projects" }], navIndex: 0 }); visible = true; render();
 await wait(() => confirm(), "review mounted");
}
const invariant = () => { check(!unexpected.length, "external boundary only"); check(currentFactory().projects.some(item => item.id === "work") && currentFactory().scripts.find(item => item.id === "script")?.body === "Keep original body", "original Work unchanged"); };
async function saved() {
 await wait(() => document.querySelector('[data-topic-card="inspiration:saved-review-idea"]'), "saved review topic visible in library");
 check(currentFactory().projects.length === 1 && currentFactory().scripts.length === 1, "scale saves Todo without Work/script creation");
 check(document.querySelector('[data-board-column="todo"] [data-topic-card="inspiration:saved-review-idea"]'), "saved topic is Todo");
 check(items.length === 1 && (items[0].topicBrief as { series: string }).series === "Measured series", "same series persists");
 check(bodies.every(body => JSON.stringify(body.origin) === JSON.stringify({ kind: "review", id: "scale-review" })), "stable actual review origin"); invariant();
}
async function probe(scenario: string) {
 await mount();
 if (["402", "timeout", "malformed", "created-unknown", "remount-unknown", "foreign-profile", "missing-series", "bad-brief", "missing-time"].includes(scenario)) {
  mode = scenario === "remount-unknown" ? "created-unknown" : scenario; confirm().click();
  await wait(() => document.querySelector('[role="alert"]'), "visible save error"); check(currentFactory().projects.length === 1 && closed === 0, "error never creates Work or closes");
  if (scenario === "remount-unknown") await mount(true);
  mode = "ok"; confirm().click(); await saved(); check(items.length === 1, "retry deduplicates server origin");
 } else if (["owner", "unmount", "duplicate", "work-change"].includes(scenario)) {
  mode = "hold"; confirm().click(); await wait(() => release, "held save");
  if (scenario === "duplicate") confirm().click();
  if (scenario === "owner") { owner = "other"; setProfileScope("other", "other", "other"); }
  if (scenario === "unmount") { visible = false; render(); await frame(); }
  if (scenario === "work-change") { project.series = "Changed while waiting"; }
  release!(); await wait(() => settled, "released save");
  if (scenario === "duplicate") { await saved(); check(posts === 1, "double click saves once"); }
  else check(closed === 0 && useAppStore.getState().page === "projects" && currentFactory().projects.length === 1, "stale/unmounted save cannot navigate/create");
 } else if (["preflight-unmount", "preflight-owner"].includes(scenario)) {
  accountHold = true; confirm().click(); await wait(() => accountRelease, "held account preflight");
  if (scenario === "preflight-unmount") { visible = false; render(); await frame(); } else { owner = "other"; setProfileScope("other", "other", "other"); }
  accountHold = false; accountRelease!(); await frame(); await frame(); check(posts === 0 && items.length === 0, "stale preflight never POSTs");
 } else {
  confirm().click(); await saved();
  if (scenario === "handoff") {
   document.querySelector<HTMLButtonElement>('[data-topic-card="inspiration:saved-review-idea"] [data-action="open-topic-card"]')!.click();
   await wait(() => document.querySelector('[data-idea-detail="saved-review-idea"]'), "read-only idea inspection");
   check(currentFactory().projects.length === 1, "inspection never creates Work");
   document.querySelector<HTMLButtonElement>('[data-action="use-idea"]')!.click();
   await wait(() => currentFactory().projects.length === 2, "later explicit use creates Work");
   const next = currentFactory().projects.find(item => item.id !== "work")!;
   check(next.series === "Measured series" && next.topicBrief?.origin?.kind === "review" && next.topicBrief.origin.id === "scale-review", "later Work inherits series and review origin");
   check(!next.startWriting && !next.writeRequest && currentFactory().scripts.find(s => s.id === next.scriptId)?.body === "", "no implicit writing from saved idea inspection/use");
  }
 }
 invariant(); return { scenario, posts, closed, ideas: items.length, projects: currentFactory().projects.length };
}
Object.assign(window, { reviewScaleProbe: probe,
 async reviewScaleVisual(language: string) { await i18n.changeLanguage(language); await mount(); },
 reviewScaleGeometry() { const button = confirm(), r = button.getBoundingClientRect(), card = document.querySelector('[data-review-action]')!.getBoundingClientRect(); const target = { x: r.x + r.width / 2, y: r.y + r.height / 2 }; return { rect: r.toJSON(), card: card.toJSON(), target, hit: !!document.elementFromPoint(target.x, target.y)?.closest('.work-actions > .btn-primary'), width: document.documentElement.scrollWidth }; },
 async reviewScaleAfter() {
  await saved(); const card = document.querySelector<HTMLElement>('[data-topic-card="inspiration:saved-review-idea"]')!;
  card.scrollIntoView({ block: "nearest" }); await frame();
  const rect = card.getBoundingClientRect(), button = card.querySelector('[data-action="open-topic-card"]')!.getBoundingClientRect();
  check(rect.width > 100 && rect.height > 40 && rect.x >= 0 && rect.right <= innerWidth && rect.y >= 46 && rect.bottom <= innerHeight, "saved Todo is actually in viewport " + JSON.stringify(rect.toJSON()));
  check(document.elementFromPoint(button.x + button.width / 2, button.y + button.height / 2)?.closest('[data-topic-card="inspiration:saved-review-idea"]'), "saved Todo actual hit target");
 },
});
