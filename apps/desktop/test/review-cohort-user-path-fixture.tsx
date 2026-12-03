import React from "react";
import { createRoot } from "react-dom/client";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { catalogs } from "@pi-desktop/i18n";
import { api } from "../src/lib/api";
import { WorkReviewAction } from "../src/features/content-factory/WorkReviewAction";
import { baselineProfile } from "../src/features/content-factory/profiles";
import { activeCreatorProfile, loadProfiles } from "../src/features/content-factory/profileStore";
import { setProfileScope } from "../src/features/content-factory/profileScope";
import { ensureFactoryLoaded, resetFactoryForTests, currentFactory } from "../src/features/content-factory/store";
import type { ContentReview, MetricCohort } from "../src/features/content-factory/publishAnalytics";
import "../src/features/content-factory/publish-analytics.css";
const check = (value: unknown, text: string) => { if (!value) throw Error("P3.2: " + text); };
const root = createRoot(document.getElementById("root")!), i18n = createInstance();
await i18n.init({ lng: "en", resources: { en: { translation: catalogs.en }, "zh-CN": { translation: catalogs["zh-CN"] } } });
const project = { id: "work", title: "Our Work", accountId: "owner", profileId: "profile", createdAt: "2026-12-01" };
let profile = { ...baselineProfile("Owned profile", "Evidence"), id: "profile", revision: 1, createdAt: "2026-12-01", updatedAt: "2026-12-01" };
let owner = "owner", mode = "ok", visible = true, closed = 0, posts = 0, release: (() => void) | undefined;
const unexpected: string[] = [];
const response = (data: unknown) => new Response(JSON.stringify({ ok: true, data }));
Object.assign(api, { loadNexcutFactory: async () => null, saveNexcutFactory: async () => {}, nexcutAccountStatus: async () => ({ loggedIn: true, user: { id: owner } }), prompt: async () => { throw Error("No model calls"); } });
window.fetch = (async (input, init = {}) => {
 const path = new URL(String(input)).pathname.replace("/api/cloud/content", "");
 if (path === "/profiles" && (!init.method || init.method === "GET")) return response({ profiles: [profile], defaultProfileId: "profile", activeProfileId: "profile", maxProfiles: 5 });
 if (path === "/profiles/profile" && init.method === "PATCH") {
  posts++; const body = JSON.parse(String(init.body)); const captured = mode;
  if (captured === "hold") await new Promise<void>(resolve => { release = resolve; });
  if (captured === "402") return new Response(JSON.stringify({ ok: false, error: { code: "INSUFFICIENT_CREDITS", message: "402 controlled" } }), { status: 402 });
  if (captured === "timeout") throw new DOMException("Controlled timeout", "TimeoutError");
  if (captured === "malformed") return response({ profile: null });
  check(body.expectedRevision === profile.revision, "real revision precondition");
  profile = { ...profile, ...body.input, revision: profile.revision + 1 }; return response({ profile });
 }
 unexpected.push(path); throw Error("Unexpected HTTP " + path);
}) as typeof fetch;
window.piDesktop = { platform: "darwin", on: () => () => {}, invoke: async () => { throw Error("Unexpected IPC"); } } as unknown as typeof window.piDesktop;
await ensureFactoryLoaded(); await loadProfiles(true);
const group = (sampleCount: number, platform = "抖音"): MetricCohort => ({ platform, contentType: "presenter", series: null, isSponsored: false, window: "72h", sampleCount, evidenceLevel: sampleCount >= 4 ? "eligible_for_confirmation" : "preliminary", memoryEligible: sampleCount >= 4, stats: { views: { n: sampleCount, median: 100, p75: 150 } }, members: [{ recordId: "record", projectId: "work", metrics: { views: 100 }, uncertain: false }] });
const identity = (g: MetricCohort) => ({ platform: g.platform, contentType: g.contentType, series: g.series ?? null, isSponsored: g.isSponsored, window: g.window });
let review: ContentReview;
const render = () => root.render(<I18nextProvider i18n={i18n}><main className="fixture-review-frame">{visible ? <WorkReviewAction key={review.id} project={project} review={review} onPackaging={() => { throw Error("No packaging"); }} onClose={() => { closed++; }} /> : null}</main></I18nextProvider>);
const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
const wait = async (predicate: () => unknown, text: string) => { const end = performance.now() + 4000; while (!predicate()) { if (performance.now() > end) throw Error("P3.2: timeout " + text); await new Promise(resolve => setTimeout(resolve, 10)); } await frame(); };
const confirm = () => document.querySelector<HTMLButtonElement>('[data-review-action] .btn-primary')!;
const input = async (value: string) => { const node = document.querySelector<HTMLInputElement>(".field-input")!; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(node, value); node.dispatchEvent(new Event("input", { bubbles: true })); await frame(); };
let serial = 0;
async function mount(kind = "small") {
 visible = false; render(); await frame(); owner = "owner"; mode = "ok"; closed = posts = 0; release = undefined;
 setProfileScope("owner", "profile", "profile"); resetFactoryForTests({ version: 1, projects: [project], scripts: [] });
 const small = group(3), large = group(4, "小红书");
 review = { id: "review-" + ++serial, profileId: "profile", projectId: "work", conclusion: "change_series", summary: "Evidence-backed recommendation", memoryEligible: true, uncertain: false, experiment: null,
  cohorts: kind === "eligible" ? [large] : kind === "ambiguous" || kind === "selected-small" ? [small, large] : [small],
  ...(kind === "selected-small" ? { conclusionCohort: identity(small) } : kind === "eligible" ? { conclusionCohort: identity(large) } : {}) };
 visible = true; render(); await wait(() => document.querySelector('[data-review-action]'), "mount"); await input("Measured experiments");
}
async function probe(scenario: string) {
 await mount(["small", "ambiguous", "selected-small"].includes(scenario) ? scenario : "eligible");
 if (["small", "ambiguous", "selected-small"].includes(scenario)) {
  check(confirm().disabled && document.querySelector("[data-review-samples-required]"), "insufficient conclusion cohort blocks confirmation");
  confirm().click(); await frame(); check(posts === 0 && closed === 0, "blocked action never patches profile");
 } else if (["402", "timeout", "malformed"].includes(scenario)) {
  mode = scenario; confirm().click(); await wait(() => document.querySelector('[role="alert"]'), "visible error"); check(closed === 0 && posts === 1, "failure leaves proposal open");
  mode = "ok"; confirm().click(); await wait(() => closed === 1, "explicit retry"); check(posts === 2, "retry only on click");
 } else if (["duplicate", "owner", "unmount"].includes(scenario)) {
  mode = "hold"; confirm().click(); await wait(() => release, "held patch");
  if (scenario === "duplicate") confirm().click();
  if (scenario === "owner") { owner = "other"; setProfileScope("other", "other", "other"); }
  if (scenario === "unmount") { visible = false; render(); await frame(); }
  release!(); await wait(() => scenario === "duplicate" ? closed === 1 : posts === 1, "late result"); await frame();
  check(posts === 1, "one patch"); if (scenario !== "duplicate") check(closed === 0, "late context cannot close another proposal");
 } else {
  confirm().click(); await wait(() => closed === 1, "actual profile patch"); check(posts === 1 && activeCreatorProfile()?.positioning.pillars.includes("Measured experiments"), "four-sample confirmation updates owned profile");
 }
 check(!unexpected.length && currentFactory().projects.length === 1, "no unrelated side effects"); return { scenario, posts, closed };
}
Object.assign(window, { reviewCohortProbe: probe,
 async reviewCohortVisual(language: string, eligible: boolean) { await i18n.changeLanguage(language); await mount(eligible ? "eligible" : "small"); },
 reviewCohortGeometry() { const button = confirm(), r = button.getBoundingClientRect(), card = document.querySelector('[data-review-action]')!.getBoundingClientRect(); const target = { x: r.x + r.width / 2, y: r.y + r.height / 2 }; return { rect: r.toJSON(), card: card.toJSON(), target, hit: !!document.elementFromPoint(target.x, target.y)?.closest('.btn-primary'), width: document.documentElement.scrollWidth, disabled: button.disabled, posts, closed }; },
 async reviewCohortAfter(eligible: boolean) { if (eligible) await wait(() => closed === 1, "coordinate submit"); else { await frame(); check(!posts && !closed, "disabled coordinate is inert"); } },
});
