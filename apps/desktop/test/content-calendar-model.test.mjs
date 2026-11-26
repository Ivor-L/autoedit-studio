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
  assert.deepEqual(m.parseCalendarDrag('{"kind":"idea","id":"owned-id"}'), { kind: "idea", id: "owned-id" });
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
