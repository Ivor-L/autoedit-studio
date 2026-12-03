// Real page loading states; only preload reads and HTTP responses are synthetic.
import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { ContentFactoryPage } from "../../apps/desktop/src/features/content-factory/ContentFactoryPage";
import { CalendarWorkspace } from "../../apps/desktop/src/features/content-factory/CalendarWorkspace";
import { TopicRecommendations } from "../../apps/desktop/src/features/content-factory/TopicRecommendations";
import { AutomationPanel } from "../../apps/desktop/src/features/content-factory/AutomationPanel";
import { AutomationHistory } from "../../apps/desktop/src/features/content-factory/AutomationHistory";
import { AutomationNotices } from "../../apps/desktop/src/features/content-factory/AutomationNotices";
import { StyleDetail } from "../../apps/desktop/src/features/content-factory/StyleDetail";
import { FactorySkeleton, showInitialSkeleton } from "../../apps/desktop/src/features/content-factory/FactorySkeleton";
import { clearPolledCache, primePolledCache } from "../../apps/desktop/src/features/content-factory/shared";
import { resetFactoryForTests } from "../../apps/desktop/src/features/content-factory/store";
import { loadProfiles } from "../../apps/desktop/src/features/content-factory/profileStore";
import { baselineProfile } from "../../apps/desktop/src/features/content-factory/profiles";
import { factoryText } from "../../apps/desktop/src/features/content-factory/text";
import "../../apps/desktop/src/features/autoedit/autoedit.css";
import "../../apps/desktop/src/features/content-factory/content-factory.css";

const style = { name: "Fixture style", sampleCount: 1, summary: "Fixture", distilled: true, updatedAt: "2026-11-26" };
const rows: Record<string, unknown> = {
  profiles: { profiles: [{ ...baselineProfile("Fixture", "Useful content"), id: "default", revision: 1, createdAt: "2026-12-01", updatedAt: "2026-12-01" }], defaultProfileId: "default", activeProfileId: "default", maxProfiles: 5 },
  sources: { items: [{ id: "source", title: "First source", body: "Body", sourceType: "text" }] },
  avatars: { items: [{ id: "avatar", name: "Fixture avatar", sourceType: "IMAGE", voiceUrl: "https://fixtures.invalid/voice.wav" }] },
  radar: { config: { keywords: [], creators: [], platforms: ["抖音"], schedule: "manual" }, serviceAvailable: true },
  topics: { batch: null }, library: { items: [], nextCursor: null },
  calendar: { items: [], workerAvailable: false, productionAvailable: false },
  automation: { config: null, usage: { dayCredits: 0, monthCredits: 0, dayRequests: 0, monthRequests: 0 }, workerAvailable: false, legacyScheduleActive: false, unreadCount: 0 },
  history: { items: [], nextCursor: null }, notices: { items: [], nextCursor: null },
  styles: [style], detail: { ...style, profile: { writingDna: "Real loaded style", languageDna: "Language", structurePatterns: "Structure", cognitiveFramework: "Framework", materialStrategy: "Material", visualStyleGuide: "Visual" } },
};
type Gate = { key: string; resolve: (value: unknown) => void; reject: (reason: Error) => void };
let blocked = "", gates: Gate[] = [], requests = 0, writes = 0, renderId = 0;
const hold = (key: string) => key === blocked ? new Promise((resolve, reject) => { gates.push({ key, resolve, reject }); }) : Promise.resolve(rows[key]);
window.piDesktop = { platform: "darwin", on() { return () => {}; }, async invoke(channel: string) {
  if (channel === "pi-desktop/nexcut/account/status") return { ok: true, data: { loggedIn: true, user: { id: "loading-fixture" } } };
  if (channel === "pi-desktop/nexcut/factory/load") return { ok: true, data: null };
  if (channel === "pi-desktop/nexcut/factory/save") throw new Error("Unexpected factory write");
  if (channel === "pi-desktop/nexcut/styles/list") return { ok: true, data: await hold("styles") };
  if (channel === "pi-desktop/nexcut/styles/read") return { ok: true, data: await hold("detail") };
  if (channel === "pi-desktop/nexcut/idea-media/save") return { ok: true, data: {} };
  throw new Error(`Unexpected IPC: ${channel}`);
} } as unknown as typeof window.piDesktop;
window.fetch = (async (url: RequestInfo | URL, init: RequestInit = {}) => {
  const scoped = String(url).split("/api/cloud/content")[1];
  const path = scoped?.split("?")[0];
  if (!path) throw new Error("Forbidden real HTTP");
  requests += 1; if (init.method && init.method !== "GET") { writes += 1; throw new Error("Unexpected mutation"); }
  const key = path === "/profiles" ? "profiles" : path === "/inspirations" ? "sources" : path === "/avatars" ? "avatars" : path === "/radar" ? "radar"
    : path === "/topics/batches/latest" ? "topics" : path === "/topics/library" ? "library" : path === "/calendar" ? "calendar"
      : path === "/automation" ? "automation" : path === "/automation/runs" ? "history" : path === "/automation/notices" ? "notices" : null;
  if (!key) throw new Error(`Unexpected route: ${path}`);
  const data = await hold(key);
  return new Response(JSON.stringify({ ok: true, data }), { status: 200, headers: { "content-type": "application/json" } });
}) as typeof fetch;
await i18n.use(initReactI18next).init({ lng: "en", fallbackLng: "en", resources: { en: { translation: {} }, "zh-CN": { translation: {} } }, interpolation: { escapeValue: false } });
const root = createRoot(document.getElementById("root")!);
function assert(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
async function until(check: () => unknown, message: string) {
  const end = Date.now() + 6000;
  while (!check()) { if (Date.now() > end) throw new Error(`Timeout ${message}: ${document.documentElement.textContent?.slice(-1000)}`); await new Promise(resolve => requestAnimationFrame(resolve)); }
}
const click = (selector: string) => { const node = document.querySelector<HTMLButtonElement>(selector); assert(node, selector); flushSync(() => node.click()); };
const skeletons = () => [...document.querySelectorAll<HTMLElement>("[data-factory-skeleton]")].filter(node => node.getClientRects().length);
function Page({ name }: { name: string }) {
  const tx = factoryText(i18n.language);
  if (name === "topics") return <TopicRecommendations accountId="loading-fixture" direction={null} existingTopics={[]} onOpenRadar={() => {}} onCreateTopic={async () => {}} />;
  if (name === "calendar") return <CalendarWorkspace accountId="loading-fixture" direction={null} />;
  if (name === "automation") return <AutomationPanel accountId="loading-fixture" direction={null} onOpenRecommendations={() => {}} />;
  if (name === "history") return <AutomationHistory initialRunId={null} onClearRun={() => {}} onOpenRecommendations={() => {}} onClose={() => {}} />;
  if (name === "notices") return <AutomationNotices onRead={() => {}} onOpenRun={() => {}} onOpenRecommendations={() => {}} onClose={() => {}} />;
  if (name === "detail") return <StyleDetail style={style} tx={tx} onBack={() => {}} onUse={() => {}} onDistill={() => {}} onReveal={() => {}} />;
  return <ContentFactoryPage page={name === "sources" || name === "radar" ? "inspiration" : name as "avatars" | "styles"} />;
}
function mount(name: string, cache = false) {
  flushSync(() => root.render(null));
  blocked = name === "radar" ? "sources" : name; gates = []; clearPolledCache(); resetFactoryForTests();
  if (cache && name === "avatars") primePolledCache("avatars", [{ id: "cached", name: "Cached avatar", sourceType: "IMAGE" }]);
  flushSync(() => root.render(<div key={++renderId} className="route-scroll" style={{ height: "100vh" }}><div className="page-frame" style={{ maxWidth: "none" }}><Page name={name} /></div></div>));
  if (name === "automation") click('[data-action="toggle-automation-details"]');
  if (name === "radar") {
    const tab = [...document.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find(node => node.textContent?.trim() === "Find material" || node.textContent?.trim() === "找素材");
    assert(tab, "radar tab"); flushSync(() => tab.click());
  }
}
async function releaseAll(ok: boolean) {
  const current = gates; gates = []; blocked = "";
  for (const gate of current) ok ? gate.resolve(rows[gate.key]) : gate.reject(new Error("Controlled read error"));
  await until(() => skeletons().length === 0, "skeleton settles");
}
(window as unknown as { loadingProbe: () => Promise<unknown> }).loadingProbe = async () => {
  assert(showInitialSkeleton(true, false, null) && !showInitialSkeleton(true, true, null) && !showInitialSkeleton(true, false, new Error("failed")), "first load predicate");
  await loadProfiles();
  const cases = ["sources", "radar", "avatars", "styles", "topics", "calendar", "automation", "history", "notices", "detail"];
  for (const name of cases) {
    mount(name); await until(() => gates.length && skeletons().length, `${name} initial skeleton`);
    const loading = skeletons()[0];
    assert(loading.getAttribute("role") === "status" && loading.getAttribute("aria-label") && !loading.querySelector("button,input,select,textarea"), `${name} accessible non-interactive skeleton`);
    await releaseAll(true);
    mount(name); await until(() => gates.length && skeletons().length, `${name} error path skeleton`);
    await releaseAll(false);
  }
  mount("avatars", true); await until(() => gates.length, "cached read held");
  assert(skeletons().length === 0 && document.body.textContent?.includes("Cached avatar"), "warm content is not hidden");
  await releaseAll(false);
  assert(document.body.textContent?.includes("Cached avatar"), "failed refresh retains cached content");
  assert(writes === 0, "no mutation or paid work");
  return { cases: cases.length, writes, noRealNetwork: true, requests };
};
(window as unknown as { loadingScreenshot: (variant: string) => Promise<void> }).loadingScreenshot = async (variant) => {
  flushSync(() => root.render(null)); blocked = ""; gates = [];
  flushSync(() => root.render(<div style={{ padding: 20 }}><FactorySkeleton variant={variant as "grid" | "topics" | "calendar" | "detail" | "compact"} /></div>));
};
