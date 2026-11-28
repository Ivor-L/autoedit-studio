import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";

test("calendar grids use Monday, real dates, leap years and UTC-safe month/week arithmetic", async (t) => {
  const ssr = await contentFactorySsr(t);
  const m = await ssr.load("/src/features/content-factory/calendarModel.ts");
  assert.equal(m.parseDate("2026-02-30"), null);
  assert.equal(m.parseDate("2025-02-29"), null);
  assert.ok(m.parseDate("2024-02-29"));
  assert.equal(m.parseDate("not-a-date"), null);
  assert.equal(m.weekStart("2026-11-01"), "2026-10-26");
  const month = m.calendarDays("2026-11-25", "month");
  assert.equal(month.length, 42); assert.equal(month[0], "2026-10-26"); assert.equal(month.at(-1), "2026-12-06");
  assert.deepEqual(m.calendarDays("2026-12-31", "week"), ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"]);
  assert.equal(m.shiftCalendar("2026-12-31", "month", 1), "2027-01-01");
  assert.equal(m.addDays("2026-03-08", 1), "2026-03-09");
  assert.equal(m.addDays("2024-02-28", 1), "2024-02-29");
  assert.equal(m.validTimezone("Mars/Invalid"), false); assert.equal(m.validTimezone("Asia/Shanghai"), true);
});

test("calendar validates unattended budgets, external drag payloads and canonical editable fields", async (t) => {
  const ssr = await contentFactorySsr(t);
  const m = await ssr.load("/src/features/content-factory/calendarModel.ts");
  const { calendarInput } = await ssr.load("/src/features/content-factory/calendar.ts");
  const input = { ...m.defaultCalendarInput("2026-11-25"), title: "A topic" };
  assert.equal(input.autoGenerate, false); assert.equal(input.locked, true); assert.ok(m.validCalendarInput(input));
  for (const patch of [{ time: "24:00" }, { leadHours: NaN }, { timezone: "" }, { date: "2026-02-30" }, { autoGenerate: true }, { inspirationId: "one", recommendationId: "two" }]) assert.equal(m.validCalendarInput({ ...input, ...patch }), false);
  const generation = { avatarId: "a", language: "zh-CN", durationSeconds: 60, requirement: "", maxCredits: 10, dailyCredits: 20, monthlyCredits: 100 };
  assert.ok(m.validCalendarInput({ ...input, autoGenerate: true, generation }));
  for (const patch of [{ maxCredits: 0 }, { maxCredits: 21 }, { dailyCredits: 101 }, { monthlyCredits: Infinity }, { durationSeconds: 14 }]) assert.equal(m.validCalendarInput({ ...input, generation: { ...generation, ...patch } }), false);
  for (const raw of ["{}", "null", "[]", "{", JSON.stringify({ kind: "shell", id: "run" }), JSON.stringify({ kind: "idea", id: "x".repeat(501) })]) assert.equal(m.parseCalendarDrag(raw), null);
  assert.deepEqual(m.parseCalendarDrag('{"kind":"project","id":"owned-id"}'), { kind: "project", id: "owned-id" });
  assert.equal(m.parseCalendarDrag('{"kind":"idea","id":"raw-collected-source"}'), null);
  assert.deepEqual(calendarInput({ ...input, id: "server", status: "ready", videoUrl: "private", authorization: "never" }), input);
  assert.equal(m.canMoveCalendarItem({ status: "generating" }), false); assert.equal(m.canMoveCalendarItem({ status: "uncertain" }), false);
});

test("calendar client separates free reads, quoted admission, draft apply and revisions", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { calendar } = await ssr.load("/src/features/content-factory/calendar.ts");
  const seen = [];
  t.mock.method(globalThis, "fetch", async (url, init) => { seen.push({ url: String(url), ...init, body: init.body ? JSON.parse(init.body) : undefined }); return new Response(JSON.stringify({ ok: true, data: { items: [], item: { id: "entry" } } })); });
  await calendar.list("2026-11-01", "2026-11-30"); await calendar.get("entry/owned");
  assert.ok(seen.every((item) => item.method === "GET" && !item.body));
  await calendar.create({ title: "Manual", autoGenerate: false }, "same-key");
  await calendar.update("entry", { title: "Moved" }, 4);
  await calendar.preview({ title: "Manual" }, { id: "entry", revision: 5 });
  await calendar.produce("entry", 5, "preview", "stable-production-key");
  await calendar.confirmPlan("draft/id", "stable-confirm-key");
  await calendar.remove("entry", 6);
  assert.deepEqual(seen[2].body, { input: { title: "Manual", autoGenerate: false }, idempotencyKey: "same-key" });
  assert.equal(seen[3].body.expectedRevision, 4);
  assert.deepEqual(seen[4].body, { input: { title: "Manual" }, entryId: "entry", expectedRevision: 5 });
  assert.deepEqual(seen[5].body, { expectedRevision: 5, previewId: "preview", idempotencyKey: "stable-production-key" });
  assert.ok(seen[6].url.endsWith("/calendar/plans/draft%2Fid/confirm"));
  assert.ok(seen[7].url.endsWith("/calendar/entry?expectedRevision=6"));
});

test("calendar first frame is localized, manual-safe and does not synchronously dispatch work", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { CalendarWorkspace } = await ssr.load("/src/features/content-factory/CalendarWorkspace.tsx");
  const { calendarText } = await ssr.load("/src/features/content-factory/calendarText.ts");
  let calls = 0; t.mock.method(globalThis, "fetch", async () => { calls += 1; throw new Error("forbidden"); });
  for (const language of ["en", "zh-CN"]) {
    const tx = calendarText(language);
    const html = ssr.render(createElement(CalendarWorkspace, { accountId: null, direction: null }), language);
    assert.ok(html.includes(tx.title)); assert.ok(html.includes(tx.login)); assert.ok(html.includes(tx.add));
    assert.ok(!html.includes('data-action="refresh-calendar"'));
    assert.match(html, /cf-calendar-actions[\s\S]*data-action="open-calendar-planner"[\s\S]*data-action="add-calendar-entry"/);
    assert.equal((html.match(/data-calendar-date=/g) || []).length, 42);
    assert.ok(!html.includes("data-calendar-editor")); assert.ok(!html.includes("data-calendar-planner"));
  }
  assert.equal(calls, 0);
});


test("calendar capped-production errors distinguish limits, stale consent and unsupported capability", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { calendarError, calendarText } = await ssr.load("/src/features/content-factory/calendarText.ts");
  const { CloudError } = await ssr.load("/src/features/content-factory/cloud.ts");
  for (const language of ["en", "zh-CN"]) {
    const tx = calendarText(language);
    for (const [code, status, expected] of [
      ["CALENDAR_BUDGET", 409, tx.budgetExceeded],
      ["CALENDAR_CONSENT_CHANGED", 409, tx.consentChanged],
      ["CALENDAR_AVATAR_UNSUPPORTED", 422, tx.supportedPreset],
      ["CALENDAR_PROVIDER_UNAVAILABLE", 503, tx.productionUnavailable],
      ["CALENDAR_SCRIPT_PROVIDER_UNAVAILABLE", 503, tx.productionUnavailable],
    ]) assert.equal(calendarError(new CloudError("invalid", "Server detail", status, code), tx), expected);
  }
});

test("calendar candidates are projects and recommendations with canonical identity, deduplication and scheduled badges", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { calendarCandidates, calendarCandidateScheduled } = await ssr.load("/src/features/content-factory/calendarCandidates.ts");
  const topic = (id, feedback = "none") => ({ id, feedback, brief: { title: `Topic ${id}`, platform: "小红书" } });
  const projects = [
    { id: "manual", title: "My project", inspirationId: "chosen-source", createdAt: "2026-11-27" },
    { id: "recommended", title: "Chosen recommendation", recommendationId: "linked", inspirationId: "must-not-win", createdAt: "2026-11-27" },
    { id: "local", title: "", topic: "Local topic", createdAt: "2026-11-27" },
    { id: "foreign", title: "Other account", calendarAccountId: "owner-b", createdAt: "2026-11-27" },
  ];
  const sources = calendarCandidates(projects, [topic("linked"), topic("latest"), topic("latest"), topic("dismissed", "dismissed")], "owner-a", "抖音", "Untitled");
  assert.deepEqual(sources.map(({ kind, id }) => ({ kind, id })), [{ kind: "project", id: "manual" }, { kind: "project", id: "recommended" }, { kind: "project", id: "local" }, { kind: "topic", id: "latest" }]);
  assert.deepEqual(sources[0].source, { title: "My project", platform: "抖音", projectId: "manual", inspirationId: "chosen-source" });
  assert.deepEqual(sources[1].source, { title: "Chosen recommendation", platform: "抖音", projectId: "recommended", recommendationId: "linked" });
  assert.equal(sources[2].title, "Local topic"); assert.equal(sources[2].source.inspirationId, undefined);
  assert.equal(sources[3].source.recommendationId, "latest");
  assert.equal(calendarCandidateScheduled(sources[0], [{ projectId: "manual" }]), true);
  assert.equal(calendarCandidateScheduled(sources[0], [{ inspirationId: "chosen-source" }]), true);
  assert.equal(calendarCandidateScheduled(sources[1], [{ recommendationId: "linked" }]), true);
  assert.equal(calendarCandidateScheduled(sources[3], [{ recommendationId: "unrelated" }]), false);
  assert.deepEqual(calendarCandidates([], [], "owner-a", "抖音", "Untitled"), []);
});

test("calendar project pool is drag-only and localized without per-source schedule buttons", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { CalendarIdeas } = await ssr.load("/src/features/content-factory/CalendarIdeas.tsx");
  const { calendarText } = await ssr.load("/src/features/content-factory/calendarText.ts");
  const source = { kind: "project", id: "manual", title: "Intentional project", platform: "抖音", source: { title: "Intentional project", projectId: "manual", platform: "抖音" } };
  for (const language of ["en", "zh-CN"]) {
    const tx = calendarText(language);
    const html = ssr.render(createElement(CalendarIdeas, { sources: [source], tx, busy: false }), language);
    assert.ok(html.includes(tx.ideas));
    const card = html.match(/<article[\s\S]*?<\/article>/)[0];
    assert.ok(card.includes('draggable="true"')); assert.ok(!card.includes("<button"));
    assert.ok(card.includes("Intentional project"));
    assert.ok(!html.includes("cf-calendar-new-idea") && !html.includes("<textarea"), "candidate pool has no duplicate add-project form");
    for (const removed of [source.platform, tx.project, tx.savedTopic, tx.scheduled, 'class="badge', 'class="cf-calendar-muted"']) assert.ok(!card.includes(removed), `quiet candidate: ${removed}`);
    const disabled = ssr.render(createElement(CalendarIdeas, { sources: [source], tx, busy: true }), language);
    assert.ok(disabled.includes('draggable="false"'));
    const empty = ssr.render(createElement(CalendarIdeas, { sources: [], tx, busy: false }), language);
    assert.ok(empty.includes(tx.emptyIdeas));
  }
});

test("calendar compact editor omits nonessential fields and keeps only title plus contextual date", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { CalendarEditor } = await ssr.load("/src/features/content-factory/CalendarEditor.tsx");
  const { calendarText } = await ssr.load("/src/features/content-factory/calendarText.ts");
  const { defaultCalendarInput } = await ssr.load("/src/features/content-factory/calendarModel.ts");
  for (const language of ["en", "zh-CN"]) {
    const tx = calendarText(language);
    const initial = { ...defaultCalendarInput("2026-11-27"), title: "Known project", notes: "Keep historical notes", timezone: "America/New_York", time: "09:45", leadHours: 12, locked: false };
    const html = ssr.render(createElement(CalendarEditor, { initial, accountId: "owner-a", tx, workerAvailable: false, productionAvailable: false, onClose() {}, onSaved() {}, onDeleted() {}, onProject: async () => {} }), language);
    assert.equal((html.match(/<input/g) ?? []).length, 1);
    assert.ok(html.includes('dateTime="2026-11-27"') || html.includes('datetime="2026-11-27"'));
    for (const value of [tx.targetDate, tx.targetTime, tx.timezone, tx.platform, tx.notes, tx.locked, tx.workerOff, tx.savingOnly, tx.autoHint]) assert.ok(!html.includes(value), value);
    assert.ok(html.includes(tx.configure));
  }
});

test("calendar avatar picker shows thumbnails, selection and disabled unsupported options in both languages", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { CalendarAvatarPicker, supportsCalendarAvatar } = await ssr.load("/src/features/content-factory/CalendarAvatarPicker.tsx");
  const { calendarText } = await ssr.load("/src/features/content-factory/calendarText.ts");
  const avatars = [
    { id: "photo", name: "Photo avatar", sourceType: "IMAGE", imageUrl: "https://fixtures.invalid/photo.jpg", voiceUrl: "voice" },
    { id: "video", name: "Video avatar", sourceType: "VIDEO", imageUrl: "https://fixtures.invalid/video.jpg", voiceUrl: "voice" },
    { id: "silent", name: "Silent avatar", sourceType: "IMAGE", avatar: "https://fixtures.invalid/silent.jpg" },
  ];
  assert.equal(supportsCalendarAvatar(avatars[0]), true); assert.equal(supportsCalendarAvatar(avatars[1]), false); assert.equal(supportsCalendarAvatar(avatars[2]), false);
  for (const language of ["en", "zh-CN"]) {
    const tx = calendarText(language), props = { avatars, value: "photo", disabled: false, loading: false, error: null, tx, onChange() {}, onRetry() {} };
    const html = ssr.render(createElement(CalendarAvatarPicker, props), language);
    assert.ok(html.includes('src="https://fixtures.invalid/photo.jpg"'));
    assert.match(html, /id="calendar-avatar-photo"[^>]*aria-checked="true"/);
    assert.match(html, /id="calendar-avatar-video"[^>]*disabled=""/);
    assert.ok(html.includes(tx.avatarNeedsVoice));
    const missing = ssr.render(createElement(CalendarAvatarPicker, { ...props, value: "gone" }), language);
    assert.ok(missing.includes(tx.avatarUnavailable));
    const error = ssr.render(createElement(CalendarAvatarPicker, { ...props, error: "Read failed" }), language);
    assert.ok(error.includes(tx.retry));
    const empty = ssr.render(createElement(CalendarAvatarPicker, { ...props, avatars: [], value: "" }), language);
    assert.ok(empty.includes(tx.noAvatars));
  }
});


test("calendar cards show time/title without platform or planned badge while actionable states remain", async t => {
  const f = await contentFactorySsr(t);
  const { CalendarGrid } = await f.load("/src/features/content-factory/CalendarGrid.tsx");
  const { calendarText } = await f.load("/src/features/content-factory/calendarText.ts");
  const item = { id: "quiet", title: "My scheduled topic", date: "2026-11-27", time: "18:00", platform: "小红书", status: "planned", autoGenerate: false };
  for (const lng of ["zh-CN", "en"]) {
    const tx = calendarText(lng);
    const render = status => f.render(createElement(CalendarGrid, { days: [item.date], selected: item.date, today: item.date, anchor: item.date,
      items: [{ ...item, status }], tx, locale: lng, busy: false, onSelect() {}, onOpen() {}, onDrop() {} }), lng);
    const planned = render("planned");
    assert.ok(planned.includes("18:00") && planned.includes(item.title) && planned.includes('draggable="true"'));
    assert.ok(!planned.includes(item.platform) && !planned.includes('class="badge'), "planned event has no visible platform/status row");
    for (const status of ["generating", "failed", "blocked", "uncertain", "ready"]) {
      const html = render(status);
      assert.ok(html.includes('class="badge') && html.includes(tx.statuses[status]), `keep actionable state ${status}`);
    }
  }
});


test("calendar editor keeps destructive cancellation in the footer with readable optional production time", async t => {
  const f = await contentFactorySsr(t);
  const { CalendarEditor } = await f.load("/src/features/content-factory/CalendarEditor.tsx");
  const { calendarText } = await f.load("/src/features/content-factory/calendarText.ts");
  const { defaultCalendarInput } = await f.load("/src/features/content-factory/calendarModel.ts");
  const initial = { ...defaultCalendarInput("2026-11-27"), title: "Topic", timezone: "America/New_York" };
  const item = { ...initial, id: "entry", revision: 1, status: "planned", productionAt: "2026-11-26T10:00:00+00:00" };
  for (const lng of ["en", "zh-CN"]) {
    const tx = calendarText(lng);
    const html = f.render(createElement(CalendarEditor, { initial, item, accountId: "owner", tx, workerAvailable: false, productionAvailable: false, onClose() {}, onSaved() {}, onDeleted() {}, onProject: async () => {} }), lng);
    const footer = html.split('class="autoedit-dialog-foot"')[1];
    assert.ok(footer.includes('data-action="remove-calendar-entry"') && footer.includes('data-action="close-calendar-editor"'), "cancel schedule and close belong in footer");
    assert.match(footer, /cf-calendar-remove/);
    assert.match(html, /data-calendar-production-details/);
    assert.ok(!html.includes(">" + item.productionAt + "<"), "no raw ISO timestamp shown");
    assert.ok(html.includes('datetime="' + item.productionAt + '"') || html.includes('dateTime="' + item.productionAt + '"'), "machine-readable original time is preserved");
  }
});
