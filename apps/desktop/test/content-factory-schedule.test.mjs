import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../src/features/content-factory/radarSchedule.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
const module = { exports: {} };
new Function("require", "exports", "module", outputText)(() => assert.fail("radarSchedule has no imports"), module.exports, module);
const { normalizeTime, parseSchedule, serializeSchedule } = module.exports;

test("schedules serialize to manual, daily@HH:MM and weekly@<0-6>@HH:MM", () => {
  assert.equal(serializeSchedule({ mode: "manual" }), "manual");
  assert.equal(serializeSchedule({ mode: "daily", time: "7:5" }), "daily@07:05");
  assert.equal(serializeSchedule({ mode: "weekly", weekday: 0, time: "20:30" }), "weekly@0@20:30");
  assert.equal(serializeSchedule({ mode: "weekly", weekday: 6, time: "09:00" }), "weekly@6@09:00");
});

test("invalid parts fall back to safe defaults instead of producing a bad string", () => {
  assert.equal(serializeSchedule({ mode: "daily", time: "" }), "daily@09:00");
  assert.equal(serializeSchedule({ mode: "daily", time: "25:00" }), "daily@09:00");
  assert.equal(serializeSchedule({ mode: "weekly", weekday: 9, time: "10:00" }), "weekly@0@10:00");
  assert.equal(serializeSchedule({ mode: "weekly", weekday: 1.5, time: "10:00" }), "weekly@0@10:00");
});

test("every serialized schedule parses back to itself", () => {
  const cases = [
    { mode: "manual" },
    { mode: "daily", time: "00:00" },
    { mode: "daily", time: "23:59" },
    ...[0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ mode: "weekly", weekday, time: "08:15" })),
  ];
  for (const schedule of cases) assert.deepEqual(parseSchedule(serializeSchedule(schedule)), schedule);
});

test("legacy presets still read as the schedules they meant", () => {
  assert.deepEqual(parseSchedule("daily-09"), { mode: "daily", time: "09:00" });
  assert.deepEqual(parseSchedule("daily-20"), { mode: "daily", time: "20:00" });
  assert.deepEqual(parseSchedule("weekly-mon"), { mode: "weekly", weekday: 0, time: "09:00" });
  assert.deepEqual(parseSchedule("weekly-sun"), { mode: "weekly", weekday: 6, time: "09:00" });
  assert.deepEqual(parseSchedule(" DAILY@9:30 "), { mode: "daily", time: "09:30" });
});

test("unknown or malformed values are manual", () => {
  for (const value of [null, undefined, "", "hourly", "daily@", "daily@24:00", "weekly@7@09:00", "weekly@1", "weekly@x@09:00", "daily-99", "weekly-xyz"]) {
    assert.deepEqual(parseSchedule(value), { mode: "manual" }, String(value));
  }
});

test("times are normalized to HH:MM within range", () => {
  assert.equal(normalizeTime("9:05"), "09:05");
  assert.equal(normalizeTime("23:59"), "23:59");
  assert.equal(normalizeTime("24:00"), null);
  assert.equal(normalizeTime("12:60"), null);
  assert.equal(normalizeTime("noon"), null);
});
