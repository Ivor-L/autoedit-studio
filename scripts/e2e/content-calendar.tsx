// Production calendar components; fake only preload/network and explicit external outcomes.
import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { useCalendarPlan } from "../../apps/desktop/src/features/content-factory/useCalendarPlan";
import { calendarText } from "../../apps/desktop/src/features/content-factory/calendarText";
import { CalendarWorkspace } from "../../apps/desktop/src/features/content-factory/CalendarWorkspace";
import { localDate, addDays, CALENDAR_DRAG } from "../../apps/desktop/src/features/content-factory/calendarModel";
import type { CalendarInput, CalendarItem, CalendarPlanInput } from "../../apps/desktop/src/features/content-factory/calendar";
import type { ContentDirection } from "../../apps/desktop/src/features/content-factory/discovery";

const date = localDate(), other = addDays(date, 1), planned = addDays(date, 2);
const direction: ContentDirection = { id: "direction", revision: 2, updatedAt: date, name: "Bakery", identity: "Baker", audience: "Shop owners", valueProposition: "Useful stories", goal: "Trust", platform: "抖音", format: "口播", resources: "Shop", boundaries: "No invented metrics", pillars: ["Costs"], keywords: ["Bakery"] };
let account = "owner-a", worker = true, productionAvailable = true, hardMaximum = true, serial = 0, failUpdate = false, loseCreate = false, losePlan = false, loseProduce = false, rejectCreate = false, mount = 0;
let entries: CalendarItem[] = [];
const byKey = new Map<string, CalendarItem>();
const calls: { path: string; method: string; body: Record<string, unknown>; account: string }[] = [];
const ideas = [{ id: "idea-a", title: "A real bakery question", body: "Why repeat customers matter", sourceType: "text", platform: "抖音" }];
const brief = { version: 1, recommendationId: "topic-a", batchId: "batch", directionId: "direction", directionRevision: 2, title: "A distinct topic angle", angle: "Repeat custom", audience: "Shop owners", goal: "Trust", platform: "抖音", format: "口播", reason: "Relevant", outline: ["Compare costs"], missingEvidence: [], sources: [], createdAt: date };
let planInput: CalendarPlanInput | null = null;
const item = (input: CalendarInput): CalendarItem => ({ ...input, id: `entry-${++serial}`, revision: 1, createdAt: date, updatedAt: date, directionId: "direction", directionRevision: 2, status: "planned", productionAt: null });
const respond = (status: number, data: unknown) => new Response(JSON.stringify(status >= 400 ? { detail: { code: "FIXTURE", message: "Controlled rejection" } } : { ok: true, data }), { status, headers: { "Content-Type": "application/json" } });
window.piDesktop = { platform: "darwin", on() { return () => {}; }, async invoke() { throw new Error("No native operations expected"); } } as unknown as typeof window.piDesktop;
window.fetch = (async (url: RequestInfo | URL, init: RequestInit = {}) => {
  const path = String(url).split("/api/cloud/content")[1];
  if (!path) throw new Error(`Forbidden network: ${url}`);
  const method = init.method || "GET", body = typeof init.body === "string" ? JSON.parse(init.body) : {};
  calls.push({ path, method, body, account });
  if (path.startsWith("/inspirations?")) return respond(200, { items: ideas });
  if (path === "/inspirations/text") { const value = { id: `idea-${ideas.length}`, title: body.text, body: body.text, sourceType: "text", platform: "抖音" }; ideas.push(value); return respond(200, { inspiration: value }); }
  if (path === "/topics/batches/latest") return respond(200, { batch: { items: [{ id: "topic-a", brief, feedback: "none" }] } });
  if (path.startsWith("/topics/library?")) return respond(200, { items: [], nextCursor: null });
  if (path === "/avatars") return respond(200, { items: [{ id: "avatar-a", name: "My avatar", sourceType: "IMAGE", voiceUrl: "https://fixtures.invalid/voice.wav", imageUrl: "https://fixtures.invalid/avatar.jpg" }, { id: "avatar-video", name: "Legacy video avatar", sourceType: "VIDEO", voiceUrl: "https://fixtures.invalid/voice.wav", imageUrl: "https://fixtures.invalid/avatar.jpg", videoUrl: "https://fixtures.invalid/avatar.mp4" }] });
  if (path.startsWith("/calendar?") && method === "GET") return respond(200, { items: account === "owner-a" ? entries : [], workerAvailable: worker, productionAvailable });
  if (path === "/calendar" && method === "POST") {
    if (rejectCreate) return respond(401, null);
    const existing = byKey.get(body.idempotencyKey);
    if (existing) return respond(200, { item: existing });
    const made = item(body.input); entries.push(made); byKey.set(body.idempotencyKey, made);
    if (loseCreate) { loseCreate = false; throw new TypeError("Lost acceptance response"); }
    return respond(200, { item: made });
  }
  if (path === "/calendar/preview") return respond(200, { previewId: "preview-a", expiresAt: "2099-01-01T00:00:00Z", totalCredits: 8, scriptCredits: 3, videoCredits: 5, balance: 100, workerAvailable: worker, productionAvailable, estimateOnly: !productionAvailable, consentAvailable: productionAvailable, durationIsHardMaximum: productionAvailable && hardMaximum, supportedAvatarTypes: ["IMAGE"] });
  if (path === "/calendar/plan/quote") { planInput = body.input; return respond(200, { quoteId: "plan-quote", totalCredits: 3, balance: 100, expiresAt: "2099-01-01T00:00:00Z", modelKey: "fixture" }); }
  if (path === "/calendar/plan/run") { if (losePlan) { losePlan = false; throw new TypeError("Lost plan acceptance"); } return respond(200, { jobId: "plan-job", status: "queued", credits: 3 }); }
  if (path === "/calendar/plans/plan-job") return respond(200, { jobId: "plan-job", status: "completed", credits: 3, result: { draftId: "draft-a", directionRevision: 2, items: [{ title: "Agent proposal", date: planned, time: "18:00", timezone: planInput?.timezone || "UTC", platform: "抖音", notes: "Uses the existing direction", locked: true, autoGenerate: false, leadHours: 24, recommendationId: "topic-a" }], warnings: [] } });
  if (path === "/calendar/plans/draft-a/confirm") { const made = item({ title: "Agent proposal", date: planned, time: "18:00", timezone: "UTC", platform: "抖音", notes: "", locked: true, autoGenerate: false, leadHours: 24 }); entries.push(made); return respond(200, { items: [made] }); }
  const match = /^\/calendar\/([^/?]+)(\/produce|\/link)?/.exec(path);
  if (match) {
    const index = entries.findIndex((entry) => entry.id === decodeURIComponent(match[1]));
    if (index < 0) return respond(404, null);
    const old = entries[index];
    if (method === "GET") return respond(200, { item: old });
    if (method === "DELETE") { entries.splice(index, 1); return respond(200, {}); }
    if (failUpdate) return respond(409, null);
    if (match[2] === "/produce" && byKey.has(body.idempotencyKey)) return respond(200, { item: byKey.get(body.idempotencyKey) });
    if (body.expectedRevision !== old.revision) return respond(409, null);
    const next = match[2] === "/produce" ? { ...old, status: "generating" as const, activeRunId: "run-a", revision: old.revision + 1 }
      : { ...old, ...(body.input || {}), revision: old.revision + 1 };
    entries[index] = next;
    if (match[2] === "/produce") {
      byKey.set(body.idempotencyKey, next);
      if (loseProduce) { loseProduce = false; throw new TypeError("Lost production acceptance"); }
    }
    return respond(200, { item: next });
  }
  throw new Error(`Unexpected API: ${method} ${path}`);
}) as typeof fetch;
await i18n.use(initReactI18next).init({ lng: "en", resources: { en: { translation: {} }, "zh-CN": { translation: {} } }, interpolation: { escapeValue: false } });
const root = createRoot(document.getElementById("root")!);
const render = () => flushSync(() => root.render(<div className="route-scroll"><div className="page-frame" style={{ maxWidth: "none" }}><CalendarWorkspace key={mount} accountId={account} direction={direction} /></div></div>));
render();
function assert(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
const until = async (check: () => unknown, message: string) => {
  const deadline = Date.now() + 10000;
  while (!check()) { if (Date.now() > deadline) throw new Error(`Timeout: ${message}; ${document.body.innerText.slice(-2000)}`); await new Promise((resolve) => requestAnimationFrame(resolve)); }
};
const click = (selector: string) => { const element = document.querySelector<HTMLButtonElement>(selector); assert(element && !element.disabled, `Enabled control: ${selector}`); flushSync(() => element.click()); };
const field = (selector: string, value: string) => { const input = document.querySelector<HTMLInputElement>(selector)!; assert(input, selector); const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!; flushSync(() => { setter.call(input, value); input.dispatchEvent(new Event("input", { bubbles: true })); }); };
const drop = (kind: string, id: string, day: string) => {
  const target = document.querySelector(`[data-calendar-date="${day}"]`)!; assert(target, `drop date ${day}`);
  const dataTransfer = new DataTransfer(); dataTransfer.setData(CALENDAR_DRAG, JSON.stringify({ kind, id }));
  flushSync(() => target.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer })));
};
const close = () => click('[role="dialog"] .autoedit-dialog-foot button:first-child');
const count = (path: string) => calls.filter((call) => call.path === path && call.method === "POST").length;
Object.assign(window, {
  async calendarProbe() {
    await until(() => document.querySelector('[data-calendar-source="idea-a"]'), "idea pool");
    assert(calls.every((call) => call.method === "GET"), "opening never dispatches work");
    // External drag requires explicit saving, keeps source, and defaults production off.
    drop("idea", "idea-a", date);
    assert(document.querySelector("[data-calendar-editor]"), "drop opens editor");
    assert(count("/calendar") === 0, "drop does not silently create");
    click('[data-action="save-calendar-entry"]');
    await until(() => document.querySelector('[data-calendar-item="entry-1"]'), "saved event");
    assert(entries[0].inspirationId === "idea-a" && !entries[0].autoGenerate, "canonical source and disabled default");
    assert(document.querySelector('[data-calendar-source="idea-a"]'), "source retained");
    // Server rejection leaves the original day. Successful move updates the saved date.
    failUpdate = true; drop("entry", "entry-1", other);
    await until(() => document.querySelector('[role="alert"]'), "revision rejection");
    assert(entries[0].date === date, "failed move preserves original");
    failUpdate = false; drop("entry", "entry-1", other);
    await until(() => document.querySelector(`[data-calendar-date="${other}"] [data-calendar-item="entry-1"]`), "move");
    click('[data-calendar-item="entry-1"]');
    click('[data-action="remove-calendar-entry"]'); assert(entries.length === 1, "cancellation requires second click");
    click('[data-action="remove-calendar-entry"]'); await until(() => !document.querySelector('[data-calendar-item="entry-1"]'), "cancel");
    assert(ideas.length === 1, "cancel preserves source");
    // Lost create response replays same key and cannot change input into a duplicate.
    click('[data-action="add-calendar-entry"]'); field('[data-field="calendar-title"]', "Manual retry topic"); loseCreate = true;
    click('[data-action="save-calendar-entry"]'); await until(() => document.querySelector('[role="dialog"] [role="alert"]'), "lost response");
    assert(document.querySelector<HTMLInputElement>('[data-field="calendar-title"]')!.disabled || document.querySelector('[data-calendar-editor] fieldset')!.hasAttribute("disabled"), "uncertain input locked");
    rejectCreate = true; click('[data-action="save-calendar-entry"]');
    await until(() => document.querySelector('[role="dialog"] .autoedit-dialog-foot button:first-child')?.hasAttribute("disabled") && !document.querySelector('[data-action="save-calendar-entry"]')?.hasAttribute("disabled"), "rejected replay settled");
    assert(localStorage.getItem("nexcut.calendar.mutation.owner-a"), "401 replay cannot discard original uncertain creation");
    assert(document.querySelector('[data-calendar-editor] fieldset')?.hasAttribute("disabled"), "rejected replay retains locked input");
    rejectCreate = false;
    const beforeRecovery = calls.filter((call) => call.method !== "GET").length;
    account = "owner-b"; render(); await until(() => !document.querySelector('[data-calendar-editor]'), "other account has no recovery record");
    account = "owner-a"; mount += 1; render();
    await until(() => document.querySelector('[data-calendar-editor] fieldset')?.hasAttribute("disabled"), "reopened create recovery");
    assert(calls.filter((call) => call.method !== "GET").length === beforeRecovery, "recovery never dispatches automatically");
    click('[data-action="save-calendar-entry"]'); await until(() => !document.querySelector('[role="dialog"]'), "same request replay");
    assert(entries.length === 1, "one saved retry item");
    const creates = calls.filter((call) => call.path === "/calendar" && call.method === "POST");
    assert(creates.at(-1)!.body.idempotencyKey === creates.at(-2)!.body.idempotencyKey, "stable create key");
    // Planning quotes and lost-response recovery are separate from draft application.
    click('[data-action="open-calendar-planner"]'); assert(count("/calendar/plan/run") === 0, "no automatic AI");
    click('[data-action="quote-calendar-plan"]'); await until(() => document.querySelector('[data-action="confirm-calendar-plan-cost"]'), "plan quote");
    losePlan = true; click('[data-action="confirm-calendar-plan-cost"]'); await until(() => document.querySelector('[data-calendar-planner] [role="alert"]'), "lost plan response");
    click('[data-action="confirm-calendar-plan-cost"]'); await until(() => document.querySelector('[data-calendar-draft]'), "AI draft");
    assert(entries.length === 1, "draft is not persisted schedule");
    const planCalls = calls.filter((call) => call.path === "/calendar/plan/run"); assert(planCalls[0].body.idempotencyKey === planCalls[1].body.idempotencyKey, "stable AI request key");
    click('[data-action="apply-calendar-plan"]'); await until(() => !document.querySelector('[data-calendar-planner]'), "apply draft");
    assert(entries.length === 2 && entries.every((entry) => !entry.autoGenerate), "apply separate from production consent");
    // Manual cloud production also requires a quote and exact confirmation.
    click(`[data-calendar-item="${entries[0].id}"]`); click('[data-action="configure-calendar-production"]');
    await until(() => document.querySelector('[data-calendar-editor] select option[value="avatar-a"]'), "avatars");
    assert(document.querySelector<HTMLOptionElement>('[data-calendar-editor] option[value="avatar-video"]')!.disabled, "unsupported video avatar cannot be selected");
    assert(document.querySelector("[data-calendar-editor]")!.textContent!.includes("hard audio limit"), "duration cap is not merely an estimate");
    const select = document.querySelector<HTMLSelectElement>('[data-calendar-editor] select option[value="avatar-a"]')!.parentElement as HTMLSelectElement;
    flushSync(() => { select.value = "avatar-a"; select.dispatchEvent(new Event("change", { bubbles: true })); });
    click('[data-action="save-calendar-entry"]'); await until(() => !document.querySelector('[data-calendar-editor]'), "save preset free");
    assert(!calls.some((call) => call.path.endsWith("/produce")), "preset save does not produce");
    click(`[data-calendar-item="${entries[0].id}"]`);
    click('[data-calendar-editor] [role="switch"]');
    click('[data-action="save-calendar-entry"]'); await until(() => document.querySelector('[data-calendar-preview]'), "automatic consent quote");
    assert(document.querySelector('[data-calendar-preview]')!.textContent!.includes("no credits are reserved now"), "saving consent is distinct from admission");
    click('[data-action="confirm-calendar-production"]'); await until(() => !document.querySelector('[data-calendar-editor]'), "auto consent save");
    assert(entries[0].autoGenerate && !calls.some((call) => call.path.endsWith("/produce")), "consent save never dispatches production");
    worker = false; click('[data-action="refresh-calendar"]');
    await until(() => !document.querySelector('[data-action="add-calendar-entry"]')?.hasAttribute("disabled"), "manual production with worker disabled");
    hardMaximum = false;
    click(`[data-calendar-item="${entries[0].id}"]`); click('[data-action="produce-calendar-entry"]');
    await until(() => document.querySelector('[data-calendar-preview]') && !document.querySelector('[role="dialog"] .autoedit-dialog-foot button:first-child')?.hasAttribute("disabled"), "legacy quote settled");
    assert(document.querySelector('[data-action="confirm-calendar-production"]')?.hasAttribute("disabled"), "legacy quote without hard duration cannot authorize");
    assert(!calls.some((call) => call.path.endsWith("/produce")), "legacy quote cannot dispatch");
    close(); hardMaximum = true;
    click(`[data-calendar-item="${entries[0].id}"]`); click('[data-action="produce-calendar-entry"]');
    await until(() => document.querySelector('[data-calendar-preview]'), "production quote");
    assert(!document.querySelector('[data-action="confirm-calendar-production"]')?.hasAttribute("disabled"), "worker off cannot disable explicitly requested manual generation");
    assert(document.querySelector('[data-calendar-preview]')!.textContent!.includes("No second presenter charge"), "single billing owner explained");
    loseProduce = true; click('[data-action="confirm-calendar-production"]');
    await until(() => document.querySelector('[data-calendar-editor] [role="alert"]'), "lost production response");
    const productionCount = calls.filter((call) => call.path.endsWith("/produce")).length;
    mount += 1; render(); await until(() => document.querySelector('[data-calendar-editor] fieldset')?.hasAttribute("disabled"), "production recovery on remount");
    assert(calls.filter((call) => call.path.endsWith("/produce")).length === productionCount, "reopen does not dispatch production");
    click('[data-action="confirm-calendar-production"]'); await until(() => !document.querySelector('[data-calendar-editor]'), "produce admitted");
    const productionCalls = calls.filter((call) => call.path.endsWith("/produce"));
    assert(productionCalls[0].body.idempotencyKey === productionCalls[1].body.idempotencyKey, "production reuses persisted key after remount");
    assert(!localStorage.getItem("nexcut.calendar.mutation.owner-a"), "settled recovery cleared");
    // Failure to persist admission blocks the request before dispatch.
    click('[data-action="add-calendar-entry"]'); field('[data-field="calendar-title"]', "Blocked storage topic");
    const setItem = Storage.prototype.setItem, beforeBlocked = count("/calendar");
    Storage.prototype.setItem = () => { throw new Error("Controlled storage failure"); };
    try {
      click('[data-action="save-calendar-entry"]'); await until(() => document.querySelector('[data-calendar-editor] [role="alert"]'), "storage blocked");
      assert(count("/calendar") === beforeBlocked, "storage failure cannot dispatch");
    } finally { Storage.prototype.setItem = setItem; }
    await until(() => !document.querySelector('[role="dialog"] .autoedit-dialog-foot button:first-child')?.hasAttribute("disabled"), "storage error settled");
    close();
    assert(entries[0].status === "generating", "one production accepted");
    // Account switch remounts all calendar and idea state.
    account = "owner-b"; render(); await until(() => !document.querySelector('[data-calendar-item]') && !document.querySelector('[data-action="add-calendar-entry"]')!.hasAttribute("disabled"), "account switch");
    assert(!document.body.innerText.includes("Manual retry topic"), "old account calendar cleared");
    account = "owner-a"; render(); await until(() => document.querySelector('[data-calendar-item]'), "account restore");
    // Unconfigured/unsupported backend capability still exposes no accepted production consent.
    productionAvailable = false; worker = false; click('[data-action="refresh-calendar"]');
    await until(() => !document.querySelector('[data-action="add-calendar-entry"]')?.hasAttribute("disabled"), "capability refresh");
    entries[0] = { ...entries[0], status: "planned", activeRunId: undefined };
    click('[data-action="refresh-calendar"]'); await until(() => !document.querySelector('[data-action="add-calendar-entry"]')?.hasAttribute("disabled"), "estimate readiness");
    click(`[data-calendar-item="${entries[0].id}"]`);
    click('[data-action="produce-calendar-entry"]'); await until(() => document.querySelector('[data-calendar-preview]'), "estimate preview");
    assert(document.querySelector('[data-action="confirm-calendar-production"]')?.hasAttribute("disabled"), "estimate cannot authorize");
    assert(document.querySelector("[data-calendar-preview]")?.textContent?.includes("not a guaranteed maximum"), "estimate not a guaranteed price");
    assert(calls.filter((call) => call.path.endsWith("/produce")).length === productionCount + 1, "estimate cannot submit production");
    assert(!document.querySelector('[data-calendar-editor] [role="switch"]')?.hasAttribute("disabled"), "existing auto consent can be disabled while server unavailable");
    assert(document.querySelector("[data-calendar-editor]")?.textContent?.includes("Calendar video generation is unavailable"), "capability limitation visible");
    close();
    return { scenarios: 16, noRealNetwork: true, created: entries.length, productionCalls: calls.filter((call) => call.path.endsWith("/produce")).length };
  },
  async calendarLifecycleProbe() {
    type Flow = ReturnType<typeof useCalendarPlan>;
    let flow: Flow | null = null, applied = 0;
    function Probe() { flow = useCalendarPlan("lifecycle-owner", calendarText("en"), () => { applied += 1; }); return null; }
    const storage = "nexcut.calendar.plan.lifecycle-owner";
    const originalFetch = window.fetch;
    let mode = "lost", release: ((value: Response) => void) | null = null;
    const request = { startDate: date, days: 7, perWeek: 1, weekdays: [0, 1, 2, 3, 4, 5, 6], time: "18:00", timezone: "UTC", instruction: "" };
    const admission = { jobId: "lifecycle-job", status: "queued", credits: 3 };
    const completed = { ...admission, status: "completed", result: { draftId: "lifecycle-draft", directionRevision: 2, items: [], warnings: [] } };
    window.fetch = (async (url: RequestInfo | URL) => {
      const path = String(url);
      if (path.endsWith("/calendar/plan/quote")) return respond(200, { quoteId: "lifecycle-quote", expiresAt: "2099-01-01T00:00:00Z", totalCredits: 3, balance: 100, modelKey: "fixture" });
      if (path.endsWith("/calendar/plan/run")) {
        if (mode === "lost") throw new TypeError("Lost original response");
        if (mode === "unauthorized") return respond(401, null);
        return new Promise<Response>((resolve) => { release = resolve; });
      }
      if (path.endsWith("/calendar/plans/lifecycle-job")) return respond(200, completed);
      if (path.endsWith("/calendar/plans/lifecycle-draft/confirm")) return new Promise<Response>((resolve) => { release = resolve; });
      throw new Error("Forbidden lifecycle network " + path);
    }) as typeof fetch;
    try {
      flushSync(() => root.render(<Probe />));
      await flow!.quote(request); await until(() => flow!.state.pending, "lifecycle quote");
      await flow!.confirm(); await until(() => flow!.state.pending?.attempted, "uncertain planner admission");
      mode = "unauthorized"; await flow!.confirm();
      flow!.clear();
      assert(JSON.parse(localStorage.getItem(storage)!).pending.attempted, "401 replay cannot discard original planner identity");
      mode = "delayed";
      const oldAdmission = flow!.confirm(); await until(() => release, "delayed admission dispatched");
      flushSync(() => root.render(null));
      const sentinel = JSON.stringify({ pending: null, jobId: "newer-job", confirmKey: "newer-confirm" });
      localStorage.setItem(storage, sentinel);
      release!(respond(200, admission)); release = null; await oldAdmission;
      assert(localStorage.getItem(storage) === sentinel, "unmounted admission cannot overwrite newer recovery");
      localStorage.setItem(storage, JSON.stringify({ pending: null, jobId: "lifecycle-job", confirmKey: "original-confirm" }));
      flushSync(() => root.render(<Probe />)); await until(() => flow!.job?.status === "completed", "lifecycle draft observation");
      const oldApply = flow!.apply(); await until(() => release, "delayed apply dispatched");
      flushSync(() => root.render(null)); localStorage.setItem(storage, sentinel);
      release!(respond(200, { items: [] })); release = null; await oldApply;
      assert(localStorage.getItem(storage) === sentinel && applied === 0, "unmounted draft apply cannot clear or navigate newer state");
      return { scenarios: 3 };
    } finally { window.fetch = originalFetch; localStorage.removeItem(storage); render(); }
  },
  async calendarScreenshot(mode: string) {
    if (document.querySelector('[data-calendar-editor]')) close();
    if (mode === "zh" || mode.endsWith("-zh")) { await i18n.changeLanguage("zh-CN"); render(); }
    else { await i18n.changeLanguage("en"); render(); }
    productionAvailable = mode.startsWith("production"); worker = false;
    click('[data-action="refresh-calendar"]');
    await until(() => !document.querySelector('[data-action="add-calendar-entry"]')?.hasAttribute("disabled"), "screenshot capability refreshed");
    await until(() => document.querySelector('[data-calendar-item]'), "screenshot readiness");
    if (mode.startsWith("estimate") || mode.startsWith("production")) {
      click(`[data-calendar-item="${entries[0].id}"]`); click('[data-action="produce-calendar-entry"]');
      await until(() => document.querySelector('[data-calendar-preview]') && !document.querySelector('[role="dialog"] .autoedit-dialog-foot button:first-child')?.hasAttribute("disabled"), "estimate screenshot readiness");
    }
  },
});
