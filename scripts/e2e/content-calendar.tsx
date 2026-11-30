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
import { currentFactory, resetFactoryForTests } from "../../apps/desktop/src/features/content-factory/store";
import type { ContentDirection } from "../../apps/desktop/src/features/content-factory/discovery";

const date = localDate(), other = addDays(date, 1), planned = addDays(date, 2);
const direction: ContentDirection = { id: "direction", revision: 2, updatedAt: date, name: "Bakery", identity: "Baker", audience: "Shop owners", valueProposition: "Useful stories", goal: "Trust", platform: "抖音", format: "口播", resources: "Shop", boundaries: "No invented metrics", pillars: ["Costs"], keywords: ["Bakery"] };
let account = "owner-a", worker = true, productionAvailable = true, hardMaximum = true, serial = 0, failUpdate = false, failDelete = false, loseCreate = false, losePlan = false, loseProduce = false, rejectCreate = false, mount = 0;
let entries: CalendarItem[] = [];
let screenshotEntries: CalendarItem[] = [];
let holdDelete = false, releaseDelete: (() => void) | null = null;
const byKey = new Map<string, CalendarItem>();
const calls: { path: string; method: string; body: Record<string, unknown>; account: string }[] = [];
const ideas = [{ id: "idea-a", title: "A real bakery question", body: "Why repeat customers matter", sourceType: "text", platform: "抖音" },
  ...Array.from({ length: 200 }, (_, index) => ({ id: `radar-${index}`, title: `Collected material ${index}`, body: "Unreviewed raw source", sourceType: "keyword", platform: "抖音" }))];
resetFactoryForTests({ version: 1, scripts: [], projects: [
  { id: "project-a", title: "A real bakery question", inspirationId: "idea-a", createdAt: date },
  { id: "project-recommended", title: "Chosen recommendation project", recommendationId: "topic-linked", createdAt: date },
  { id: "project-foreign", title: "Other account calendar project", calendarAccountId: "owner-b", createdAt: date },
] });
const brief = { version: 1, recommendationId: "topic-a", batchId: "batch", directionId: "direction", directionRevision: 2, title: "A distinct topic angle", angle: "Repeat custom", audience: "Shop owners", goal: "Trust", platform: "抖音", format: "口播", reason: "Relevant", outline: ["Compare costs"], missingEvidence: [], sources: [], createdAt: date };
let planInput: CalendarPlanInput | null = null;
let avatarFailure = false, calendarReadFailure = false;
const avatarImage = (color: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="120" height="160"><rect width="120" height="160" fill="${color}"/><circle cx="60" cy="55" r="25" fill="#dedede"/><path d="M20 160v-35a40 40 0 0 1 80 0v35" fill="#dedede"/></svg>`)}`;
const item = (input: CalendarInput): CalendarItem => ({ ...input, id: `entry-${++serial}`, revision: 1, createdAt: date, updatedAt: date, directionId: "direction", directionRevision: 2, status: "planned", productionAt: null });
const respond = (status: number, data: unknown) => new Response(JSON.stringify(status >= 400 ? { detail: { code: "FIXTURE", message: "Controlled rejection" } } : { ok: true, data }), { status, headers: { "Content-Type": "application/json" } });
window.piDesktop = { platform: "darwin", on() { return () => {}; }, async invoke(channel: string) { if (channel === "pi-desktop/nexcut/factory/save") return { ok: true }; throw new Error("No other native operations expected"); } } as unknown as typeof window.piDesktop;
window.fetch = (async (url: RequestInfo | URL, init: RequestInit = {}) => {
  const path = String(url).split("/api/cloud/content")[1];
  if (!path) throw new Error(`Forbidden network: ${url}`);
  const method = init.method || "GET", body = typeof init.body === "string" ? JSON.parse(init.body) : {};
  calls.push({ path, method, body, account });
  if (path.startsWith("/inspirations?")) return respond(200, { items: ideas });
  if (path === "/inspirations/text") { const value = { id: `idea-${ideas.length}`, title: body.text, body: body.text, sourceType: "text", platform: "抖音" }; ideas.push(value); return respond(200, { inspiration: value }); }
  if (path === "/topics/batches/latest") return respond(200, { batch: { items: [{ id: "topic-a", brief, feedback: "none" }, { id: "topic-linked", brief: { ...brief, recommendationId: "topic-linked" }, feedback: "selected" }, { id: "topic-dismissed", brief: { ...brief, recommendationId: "topic-dismissed" }, feedback: "dismissed" }] } });
  if (path.startsWith("/topics/library?")) return respond(200, { items: [], nextCursor: null });
  if (path === "/avatars") {
    if (avatarFailure) return respond(503, null);
    return respond(200, { items: [
      { id: "avatar-a", name: "My avatar", sourceType: "IMAGE", voiceUrl: "https://fixtures.invalid/voice.wav", imageUrl: avatarImage("#536276") },
      { id: "avatar-b", name: "Second avatar", sourceType: "IMAGE", voiceUrl: "https://fixtures.invalid/voice.wav", imageUrl: avatarImage("#75615a") },
      { id: "avatar-video", name: "Video avatar", sourceType: "VIDEO", voiceUrl: "https://fixtures.invalid/voice.wav", imageUrl: avatarImage("#595a65") },
      { id: "avatar-silent", name: "Unvoiced avatar", sourceType: "IMAGE", imageUrl: avatarImage("#62705b") },
    ] });
  }
  if (path.startsWith("/calendar?") && method === "GET" && calendarReadFailure) return respond(503, null);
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
    if (method === "DELETE") {
      if (holdDelete) await new Promise<void>(resolve => { releaseDelete = resolve; });
      if (failDelete || new URL(`https://fixture.invalid${path}`).searchParams.get("expectedRevision") !== String(old.revision)) return respond(409, null);
      entries.splice(index, 1); return respond(200, {});
    }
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
const close = () => click('[data-action="close-calendar-editor"]');
const beginEntryDrag = (id: string) => {
  const node = document.querySelector<HTMLElement>(`[data-calendar-item="${id}"]`)!; assert(node, `entry drag ${id}`);
  const transfer = new DataTransfer();
  flushSync(() => node.dispatchEvent(new DragEvent("dragstart", { bubbles: true, cancelable: true, dataTransfer: transfer })));
  return { node, transfer };
};
const finishEntryDrag = ({ node, transfer }: ReturnType<typeof beginEntryDrag>) => flushSync(() => node.dispatchEvent(new DragEvent("dragend", { bubbles: true, dataTransfer: transfer })));
const dragEntryTo = (id: string, day: string) => {
  const drag = beginEntryDrag(id), target = document.querySelector(`[data-calendar-date="${day}"]`)!;
  flushSync(() => target.dispatchEvent(new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer: drag.transfer })));
  flushSync(() => target.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: drag.transfer })));
  finishEntryDrag(drag);
};
const dropOutsideIfPresent = (transfer: DataTransfer) => { document.body.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer })); };
const dropOutside = (transfer: DataTransfer) => {
  const target = document.querySelector(".cf-calendar-ideas")!;
  flushSync(() => target.dispatchEvent(new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer: transfer })));
  flushSync(() => target.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer })));
};
const count = (path: string) => calls.filter((call) => call.path === path && call.method === "POST").length;
const reloadCalendar = async () => {
  mount += 1; render();
  await until(() => document.querySelector<HTMLButtonElement>('[data-action="add-calendar-entry"]')?.disabled === false, "calendar remount read settles");
};
Object.assign(window, {
  async calendarProbe() {
    await until(() => document.querySelector('[data-calendar-source="project-a"]')?.getAttribute("draggable") === "true" && document.querySelector('[data-calendar-source="topic-a"]'), "project and recommendation pool");
    assert(calls.every((call) => call.method === "GET"), "opening never dispatches work");
    assert(!document.querySelector(".cf-calendar-header h2") && !document.body.innerText.includes("Times use each entry") && !document.body.innerText.includes("Automatic production is off"), "quiet calendar without duplicate heading or status prose");
    assert(!calls.some((call) => call.path.startsWith("/inspirations?")), "calendar does not read raw collection library");
    assert(document.querySelectorAll("[data-calendar-source]").length === 3, "projects and recommendations without duplicates or foreign links");
    assert(!document.querySelector('[data-calendar-source="topic-linked"], [data-calendar-source="topic-dismissed"], [data-calendar-source="project-foreign"]'), "duplicate/dismissed/foreign candidates excluded");
    assert(!document.body.innerText.includes("Collected material"), "200 raw collected sources never enter the pool");
    assert(!document.querySelector('[data-action="add-selected-calendar"], .cf-calendar-idea button'), "selected-date and per-source add buttons removed");
    assert(!document.querySelector(".cf-calendar-new-idea") && !document.querySelector(".cf-calendar-ideas textarea"), "sidebar has no duplicate add-project form");
    calendarReadFailure = true; mount += 1; render();
    await until(() => document.querySelector('[data-action="retry-calendar"]'), "read failure offers retry only on error");
    assert(!document.querySelector('[data-action="refresh-calendar"]'), "no ordinary refresh action during failure");
    calendarReadFailure = false; click('[data-action="retry-calendar"]');
    await until(() => !document.querySelector('[data-action="retry-calendar"]') && document.querySelector<HTMLButtonElement>('[data-action="add-calendar-entry"]')?.disabled === false && document.querySelector('[data-calendar-source="topic-a"]'), "error retry restores safe calendar reads");
    assert(calls.every(call => call.method === "GET"), "error retry never dispatches paid or mutation work");
    drop("idea", "radar-1", date); drop("project", "radar-1", date);
    assert(!document.querySelector("[data-calendar-editor]"), "raw and unknown project drops do nothing");
    const card = document.querySelector('[data-calendar-source="project-a"]')!;
    const transfer = new DataTransfer();
    flushSync(() => card.dispatchEvent(new DragEvent("dragstart", { bubbles: true, cancelable: true, dataTransfer: transfer })));
    assert(transfer.getData(CALENDAR_DRAG) === JSON.stringify({ kind: "project", id: "project-a" }), "real card drag exports stable project identity");
    flushSync(() => document.querySelector(`[data-calendar-date="${date}"]`)!.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer })));
    assert(document.querySelector("[data-calendar-editor]"), "drop opens editor");
    assert(count("/calendar") === 0, "drop does not silently create");
    click('[data-action="save-calendar-entry"]');
    await until(() => document.querySelector('[data-calendar-item="entry-1"]'), "saved event");
    assert(entries[0].projectId === "project-a" && entries[0].inspirationId === "idea-a" && !entries[0].autoGenerate, "existing project association, canonical source and disabled default");
    const scheduledCandidate = document.querySelector<HTMLElement>('[data-calendar-source="project-a"]')!;
    assert(scheduledCandidate && !scheduledCandidate.querySelector(".badge,.cf-calendar-muted") && scheduledCandidate.textContent?.trim() === "A real bakery question", "candidate retains draggable title without origin/platform/scheduled metadata");
    const scheduledEvent = document.querySelector<HTMLElement>('[data-calendar-item="entry-1"]')!;
    assert(scheduledEvent.textContent?.includes(entries[0].time) && scheduledEvent.querySelector("strong")?.textContent === entries[0].title, "calendar retains exact time and title");
    assert(!scheduledEvent.querySelector(".badge") && !scheduledEvent.textContent?.includes(entries[0].platform), "planned event omits platform and scheduled badge");
    assert(!document.querySelector(".cf-calendar-day-items .badge"), "selected-date planned row also stays quiet");
    const beforeNoops = calls.filter(call => call.method === "DELETE" || call.method === "PUT").length;
    const foreign = new DataTransfer(); foreign.setData(CALENDAR_DRAG, JSON.stringify({ kind: "entry", id: "entry-1" }));
    dropOutside(foreign);
    const ended = beginEntryDrag("entry-1"); finishEntryDrag(ended); dropOutside(ended.transfer);
    const escaped = beginEntryDrag("entry-1");
    flushSync(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    dropOutside(escaped.transfer); finishEntryDrag(escaped);
    dragEntryTo("entry-1", date);
    assert(calls.filter(call => call.method === "DELETE" || call.method === "PUT").length === beforeNoops && entries.length === 1, "foreign drop, dragend, Escape and same-day drop never change an entry");
    // Server rejection leaves the original day. Successful native move preserves its identity.
    failUpdate = true; dragEntryTo("entry-1", other);
    await until(() => document.querySelector('[role="alert"]'), "revision rejection");
    assert(entries[0].date === date, "failed move preserves original");
    failUpdate = false; dragEntryTo("entry-1", other);
    await until(() => document.querySelector(`[data-calendar-date="${other}"] [data-calendar-item="entry-1"]`), "move");
    assert(entries[0].projectId === "project-a" && entries[0].inspirationId === "idea-a", "rescheduling preserves underlying project/source");
    click('[data-calendar-item="entry-1"]');
    assert(document.querySelector('[data-action="remove-calendar-entry"]')?.closest('.autoedit-dialog-foot') && !document.querySelector('[data-calendar-editor] [data-action="remove-calendar-entry"]'), "red cancellation is separated into footer");
    close();
    failDelete = true; const rejected = beginEntryDrag("entry-1"); dropOutside(rejected.transfer); finishEntryDrag(rejected);
    await until(() => document.querySelector('[role="alert"]'), "outside cancellation conflict visible");
    assert(entries.length === 1 && document.querySelector('[data-calendar-item="entry-1"]'), "failed cancellation retains card for retry");
    failDelete = false;
    const cancelledRevision = entries[0].revision, beforeDelete = calls.filter(call => call.method === "DELETE").length;
    const cancelled = beginEntryDrag("entry-1"); dropOutside(cancelled.transfer); dropOutside(cancelled.transfer); finishEntryDrag(cancelled);
    await until(() => !document.querySelector('[data-calendar-item="entry-1"]'), "outside drop cancels without opening modal");
    assert(calls.filter(call => call.method === "DELETE").length === beforeDelete + 1 && calls.filter(call => call.method === "DELETE").at(-1)!.path.endsWith(`expectedRevision=${cancelledRevision}`), "outside cancellation is revision-fenced and duplicate-drop safe");
    assert(ideas.length === 201 && currentFactory().projects.some((project) => project.id === "project-a"), "cancel preserves source and project");
    drop("topic", "topic-a", date);
    assert(document.querySelector('[data-field="calendar-title"]')?.getAttribute("value") === brief.title, "recommendation drop opens its canonical topic");
    click('[data-action="save-calendar-entry"]'); await until(() => entries.length === 1 && !document.querySelector('[data-calendar-editor]'), "recommended schedule saved");
    assert(entries[0].recommendationId === "topic-a" && !entries[0].inspirationId && !entries[0].autoGenerate, "recommendation identity and no generation");
    click(`[data-calendar-item="${entries[0].id}"]`); click('[data-action="remove-calendar-entry"]'); click('[data-action="remove-calendar-entry"]');
    await until(() => entries.length === 0 && !document.querySelector('[data-calendar-editor]'), "recommendation cancellation preserves pool");
    const search = '.cf-calendar-ideas input';
    field(search, "no matching project"); assert(!document.querySelector("[data-calendar-source]") && document.body.innerText.includes("No matching works or recommendations."), "search empty state");
    field(search, "bakery"); assert(document.querySelectorAll("[data-calendar-source]").length === 1, "project search"); field(search, "");
    assert(!document.querySelector(".cf-calendar-new-idea"), "only the existing header adds topics");
    assert(!calls.some((call) => call.path === "/inspirations/text"), "no sidebar source/project creation");
    // Lost create response replays same key and cannot change input into a duplicate.
    click('[data-action="add-calendar-entry"]'); field('[data-field="calendar-title"]', "Manual retry topic"); loseCreate = true;
    click('[data-action="save-calendar-entry"]'); await until(() => document.querySelector('[role="dialog"] [role="alert"]'), "lost response");
    assert(document.querySelector<HTMLInputElement>('[data-field="calendar-title"]')!.disabled || document.querySelector('[data-calendar-editor] fieldset')!.hasAttribute("disabled"), "uncertain input locked");
    rejectCreate = true; click('[data-action="save-calendar-entry"]');
    await until(() => document.querySelector('[data-action="close-calendar-editor"]')?.hasAttribute("disabled") && !document.querySelector('[data-action="save-calendar-entry"]')?.hasAttribute("disabled"), "rejected replay settled");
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
    // Hidden legacy values must survive a title/production configuration edit unchanged.
    entries[0] = { ...entries[0], time: "09:45", timezone: "America/New_York", notes: "Existing user note", platform: "小红书", locked: false, leadHours: 12, productionAt: "2026-11-26T10:00:00+00:00" };
    await reloadCalendar(); await until(() => document.querySelector(`[data-calendar-item="${entries[0].id}"] time`)?.textContent === "09:45" && !document.querySelector<HTMLButtonElement>('[data-action="add-calendar-entry"]')?.disabled, "historical schedule refresh");
    // Manual cloud production also requires a quote and exact confirmation.
    click(`[data-calendar-item="${entries[0].id}"]`); avatarFailure = true; click('[data-action="configure-calendar-production"]');
    await until(() => document.querySelector('.cf-calendar-avatar-field [role="alert"]'), "avatar read failure");
    avatarFailure = false; click('.cf-calendar-avatar-field button');
    await until(() => document.querySelector('#calendar-avatar-avatar-a') && !document.querySelector('.cf-calendar-avatar-field [role="alert"]'), "avatar retry cards");
    assert(document.querySelector<HTMLButtonElement>('#calendar-avatar-avatar-video')!.disabled && document.querySelector<HTMLButtonElement>('#calendar-avatar-avatar-silent')!.disabled, "unsupported/unvoiced avatars cannot be selected");
    const editor = document.querySelector('[data-calendar-editor]')!;
    assert(!editor.querySelector('input[type="date"], input[type="time"], textarea, input[type="checkbox"]'), "removed schedule fields are absent");
    assert(editor.querySelectorAll('input[type="number"]').length === 1, "only duration remains numeric; no lead/budget inputs");
    assert(!editor.textContent!.includes("hard audio limit") && !editor.textContent!.includes("Automatic production is off"), "removed explanations absent from main form");
    await until(() => [...document.querySelectorAll<HTMLImageElement>('.cf-calendar-avatar-thumb img')].every((image) => image.complete && image.naturalWidth > 0), "avatar thumbnail images loaded");
    click('#calendar-avatar-avatar-b'); assert(document.querySelector('#calendar-avatar-avatar-b')!.getAttribute("aria-checked") === "true", "picture selection updates");
    const broken = document.querySelector<HTMLImageElement>('#calendar-avatar-avatar-b img')!;
    flushSync(() => broken.dispatchEvent(new Event("error")));
    assert(!document.querySelector('#calendar-avatar-avatar-b img') && document.querySelector('#calendar-avatar-avatar-b svg'), "broken thumbnail falls back to icon without losing selection");
    click('#calendar-avatar-avatar-a');
    click('[data-action="save-calendar-entry"]'); await until(() => !document.querySelector('[data-calendar-editor]'), "save preset free");
    assert(!calls.some((call) => call.path.endsWith("/produce")), "preset save does not produce");
    assert(entries[0].time === "09:45" && entries[0].timezone === "America/New_York" && entries[0].notes === "Existing user note" && entries[0].platform === "小红书" && !entries[0].locked && entries[0].leadHours === 12, "hidden historical fields preserved exactly");
    assert(entries[0].generation?.avatarId === "avatar-a", "selected image identity saved");
    click(`[data-calendar-item="${entries[0].id}"]`);
    await until(() => document.querySelector('#calendar-avatar-avatar-a'), "avatar identity before auto consent");
    click('[data-calendar-editor] [role="switch"]');
    click('[data-action="save-calendar-entry"]'); await until(() => document.querySelector('[data-calendar-preview]'), "automatic consent quote");
    assert(document.querySelector('.cf-calendar-consent-limits')?.textContent?.includes("1000"), "automatic caps visible during explicit authorization");
    click('.cf-calendar-consent-details summary');
    assert(document.querySelector('[data-calendar-preview]')!.textContent!.includes("no credits are reserved now"), "saving consent is distinct from admission");
    click('[data-action="confirm-calendar-production"]'); await until(() => !document.querySelector('[data-calendar-editor]'), "auto consent save");
    assert(entries[0].autoGenerate && !calls.some((call) => call.path.endsWith("/produce")), "consent save never dispatches production");
    worker = false; await reloadCalendar();
    await until(() => !document.querySelector('[data-action="add-calendar-entry"]')?.hasAttribute("disabled"), "manual production with worker disabled");
    hardMaximum = false;
    click(`[data-calendar-item="${entries[0].id}"]`); await until(() => document.querySelector<HTMLButtonElement>('[data-action="produce-calendar-entry"]')?.disabled === false, "avatar identity before production"); click('[data-action="produce-calendar-entry"]');
    await until(() => document.querySelector('[data-calendar-preview]') && !document.querySelector('[data-action="close-calendar-editor"]')?.hasAttribute("disabled"), "legacy quote settled");
    assert(document.querySelector('[data-action="confirm-calendar-production"]')?.hasAttribute("disabled"), "legacy quote without hard duration cannot authorize");
    assert(!calls.some((call) => call.path.endsWith("/produce")), "legacy quote cannot dispatch");
    close(); hardMaximum = true;
    click(`[data-calendar-item="${entries[0].id}"]`); await until(() => document.querySelector<HTMLButtonElement>('[data-action="produce-calendar-entry"]')?.disabled === false, "avatar identity before production"); click('[data-action="produce-calendar-entry"]');
    await until(() => document.querySelector('[data-calendar-preview]'), "production quote");
    assert(!document.querySelector('[data-action="confirm-calendar-production"]')?.hasAttribute("disabled"), "worker off cannot disable explicitly requested manual generation");
    click('.cf-calendar-consent-details summary');
    assert(document.querySelector('[data-calendar-preview]')!.textContent!.includes("No second presenter charge"), "single billing owner explained on demand");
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
    await until(() => !document.querySelector('[data-action="close-calendar-editor"]')?.hasAttribute("disabled"), "storage error settled");
    close();
    assert(entries[0].status === "generating", "one production accepted");
    const beforeBlockedDrag = calls.filter(call => call.method === "DELETE" || call.method === "PUT").length;
    const protectedDrag = beginEntryDrag(entries[0].id); dropOutside(protectedDrag.transfer); finishEntryDrag(protectedDrag);
    drop("entry", entries[0].id, other);
    assert(calls.filter(call => call.method === "DELETE" || call.method === "PUT").length === beforeBlockedDrag && document.querySelector(`[data-calendar-item="${entries[0].id}"]`)?.getAttribute("draggable") === "false", "generating/active-run entries cannot move or cancel");
    // Account switch remounts all calendar and idea state.
    account = "owner-b"; render(); await until(() => !document.querySelector('[data-calendar-item]') && !document.querySelector('[data-action="add-calendar-entry"]')!.hasAttribute("disabled"), "account switch");
    assert(!document.body.innerText.includes("Manual retry topic") && Boolean(document.querySelector('[data-calendar-source="project-foreign"]')), "old account calendar cleared and current-account linked project visible");
    account = "owner-a"; render(); await until(() => document.querySelector('[data-calendar-item]'), "account restore");
    // Unconfigured/unsupported backend capability still exposes no accepted production consent.
    productionAvailable = false; worker = false; await reloadCalendar();
    await until(() => !document.querySelector('[data-action="add-calendar-entry"]')?.hasAttribute("disabled"), "capability refresh");
    entries[0] = { ...entries[0], status: "planned", activeRunId: undefined };
    await reloadCalendar(); await until(() => !document.querySelector('[data-action="add-calendar-entry"]')?.hasAttribute("disabled"), "estimate readiness");
    click(`[data-calendar-item="${entries[0].id}"]`);
    await until(() => document.querySelector<HTMLButtonElement>('[data-action="produce-calendar-entry"]')?.disabled === false, "avatar before estimate");
    click('[data-action="produce-calendar-entry"]'); await until(() => document.querySelector('[data-calendar-preview]'), "estimate preview");
    assert(document.querySelector('[data-action="confirm-calendar-production"]')?.hasAttribute("disabled"), "estimate cannot authorize");
    assert(document.querySelector("[data-calendar-preview]")?.textContent?.includes("not a guaranteed maximum"), "estimate not a guaranteed price");
    assert(calls.filter((call) => call.path.endsWith("/produce")).length === productionCount + 1, "estimate cannot submit production");
    assert(!document.querySelector('[data-calendar-editor] [role="switch"]')?.hasAttribute("disabled"), "existing auto consent can be disabled while server unavailable");
    click('.cf-calendar-consent-details summary');
    assert(document.querySelector("[data-calendar-preview]")?.textContent?.includes("Calendar video generation is unavailable"), "capability limitation visible at explicit quote");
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
  async calendarDragScopeProbe() {
    const originalEntries = entries.map(value => ({ ...value }));
    const candidate = item({ title: "Scope cancellation", date, time: "18:00", timezone: "UTC", platform: "抖音", notes: "", locked: true, autoGenerate: false, leadHours: 24 });
    const deletes = () => calls.filter(call => call.method === "DELETE").length;
    account = "owner-a"; entries = [candidate]; await reloadCalendar();
    const stale = beginEntryDrag(candidate.id), beforeStale = deletes();
    account = "owner-b"; render();
    await until(() => document.querySelector<HTMLButtonElement>('[data-action="add-calendar-entry"]')?.disabled === false && !document.querySelector('[data-calendar-item]'), "new account cleared previous calendar");
    dropOutside(stale.transfer); finishEntryDrag(stale);
    assert(deletes() === beforeStale, "stale old-account drag cannot issue cancellation");
    account = "owner-a"; await reloadCalendar();
    holdDelete = true; releaseDelete = null;
    const pending = beginEntryDrag(candidate.id); dropOutside(pending.transfer); finishEntryDrag(pending);
    await until(() => releaseDelete, "cancellation response held");
    account = "owner-b"; render();
    await until(() => document.querySelector<HTMLButtonElement>('[data-action="add-calendar-entry"]')?.disabled === false && !document.querySelector('[data-calendar-item]'), "account changes during cancellation");
    holdDelete = false; releaseDelete!(); releaseDelete = null;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    assert(!document.querySelector('[data-calendar-item]') && !document.querySelector('[data-calendar-workspace] [role="status"]'), "late cancellation result cannot update the new account UI");
    account = "owner-a"; entries = originalEntries; await reloadCalendar();
    const beforeUnmount = deletes(), unmounted = beginEntryDrag(entries[0].id);
    flushSync(() => root.render(null)); dropOutsideIfPresent(unmounted.transfer); finishEntryDrag(unmounted);
    assert(deletes() === beforeUnmount, "unmounted drag listeners cannot cancel");
    render(); await until(() => document.querySelector('[data-calendar-item]'), "calendar restored after scope checks");
    return { scenarios: 3 };
  },
  async calendarNativeDragSetup() {
    if (document.querySelector('[data-calendar-editor]')) close();
    screenshotEntries = entries.map(value => ({ ...value }));
    account = "owner-a"; worker = false; productionAvailable = false;
    const native = item({ title: "Native draggable schedule", date, time: "18:00", timezone: "UTC", platform: "抖音", notes: "", locked: true, autoGenerate: false, leadHours: 24 });
    entries = [native]; await reloadCalendar();
    const week = [...document.querySelectorAll<HTMLButtonElement>('.cf-calendar-toolbar .settings-segment button')].find(node => node.textContent === calendarText(i18n.language).week)!;
    const beforeWeekRead = calls.filter(call => call.path.startsWith("/calendar?")).length;
    flushSync(() => week.click());
    await until(() => calls.filter(call => call.path.startsWith("/calendar?")).length > beforeWeekRead && document.querySelectorAll('[data-calendar-date]').length === 7 && document.querySelector('[data-calendar-item]')?.getAttribute("draggable") === "true" && document.querySelector<HTMLButtonElement>('[data-action="add-calendar-entry"]')?.disabled === false, "native week layout and data ready");
    document.querySelector('[data-calendar-item]')!.scrollIntoView({ block: "center" });
    return { id: native.id, date, targetDate: [...document.querySelectorAll<HTMLElement>('[data-calendar-date]')].map(node => node.dataset.calendarDate!).find(value => value !== date)!, outside: ".cf-calendar-ideas" };
  },
  async calendarRestoreScreenshots() { entries = screenshotEntries; await reloadCalendar(); },
  calendarNativeDragResult() { return { entries: entries.map(value => ({ id: value.id, date: value.date })), deletes: calls.filter(call => call.method === "DELETE").length }; },
  async calendarScreenshot(mode: string) {
    if (document.querySelector('[data-calendar-editor]')) close();
    if (mode === "zh" || mode.endsWith("-zh")) { await i18n.changeLanguage("zh-CN"); render(); }
    else { await i18n.changeLanguage("en"); render(); }
    productionAvailable = mode.startsWith("production") || mode.startsWith("editor"); worker = false;
    await reloadCalendar();
    await until(() => !document.querySelector('[data-action="add-calendar-entry"]')?.hasAttribute("disabled"), "screenshot capability refreshed");
    await until(() => document.querySelector('[data-calendar-item]'), "screenshot readiness");
    if (mode.startsWith("editor")) {
      click(`[data-calendar-item="${entries[0].id}"]`);
      await until(() => document.querySelector<HTMLImageElement>('#calendar-avatar-avatar-a img')?.naturalWidth, "editor picture ready");
    }
    if (mode.startsWith("estimate") || mode.startsWith("production")) {
      click(`[data-calendar-item="${entries[0].id}"]`); await until(() => !document.querySelector<HTMLButtonElement>('[data-action="produce-calendar-entry"]')?.disabled, "avatar verified before quote"); click('[data-action="produce-calendar-entry"]');
      await until(() => document.querySelector('[data-calendar-preview]') && !document.querySelector('[data-action="close-calendar-editor"]')?.hasAttribute("disabled"), "estimate screenshot readiness");
    }
  },
});
