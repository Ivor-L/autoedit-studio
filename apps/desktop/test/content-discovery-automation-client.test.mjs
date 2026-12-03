import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../src/features/content-factory/automation.ts", import.meta.url), "utf8");
const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const calls = [], module = { exports: {} };
new Function("require", "exports", "module", output)((name) => {
  assert.equal(name, "./cloud");
  return { cloudRequest: async (path, init) => { calls.push({ path, init }); return { path }; }, cloudRead: async (path, options) => { calls.push({ path, init: undefined, signal: options?.signal }); return { path }; } };
}, module.exports, module);
const { automation } = module.exports;
const input = { enabled: false, collect: true, recommend: true, frequency: "daily", weekday: 0, time: "09:00", timezone: "Asia/Shanghai", maxRequestsPerRun: 3, perRunCredits: 12, dailyCredits: 20, monthlyCredits: 200, dailyRequests: 6, monthlyRequests: 50, topicLimit: 6, notify: true };

test("automation state/history/notice reads never enable or dispatch paid work", async () => {
  calls.length = 0;
  await automation.state(); await automation.runs(); await automation.notices(); await automation.run("run/one");
  assert.deepEqual(calls.map(call => call.path), ["/automation", "/automation/runs?limit=20", "/automation/notices?limit=20", "/automation/runs/run%2Fone"]);
  assert.ok(calls.every(call => call.init === undefined));
});

test("automation preview and enable are separate; authorization binds exact frozen inputs/revision", async () => {
  calls.length = 0;
  const style = { cognitiveFramework: "先看真实成本" };
  const enabled = { ...input, enabled: true };
  await automation.preview(enabled, style, "真实经营");
  assert.deepEqual(calls[0], { path: "/automation/preview", init: { method: "POST", body: { input: enabled, style, styleName: "真实经营" } } });
  await automation.save(enabled, 2, "preview-123");
  assert.deepEqual(calls[1], { path: "/automation", init: { method: "PUT", body: { input: enabled, expectedRevision: 2, previewId: "preview-123" } } });
  assert.ok(!calls.some(call => /\/run$/.test(call.path)), "saving does not run now");
});

test("disabled saves and dedicated pause do not reuse payment preview or silently run a stage", async () => {
  calls.length = 0;
  await automation.save(input, null);
  await automation.pause(3);
  assert.deepEqual(calls[0].init.body, { input, expectedRevision: null });
  assert.deepEqual(calls[1], { path: "/automation/pause", init: { method: "POST", body: { expectedRevision: 3 } } });
});

test("recommendation-only preview derives prices on server and saves the exact confirmed input", async () => {
  calls.length = 0;
  const schedule = { frequency: "weekly", weekday: 2, time: "16:00", timezone: "Asia/Shanghai", topicLimit: 3, notify: true };
  const style = { writingDna: "Concise" };
  await automation.recommendationPreview(schedule, 3, style, "My style");
  assert.deepEqual(calls[0], { path: "/automation/recommendation/preview", init: { method: "POST", body: { schedule, expectedRevision: 3, style, styleName: "My style" } } });
  const normalized = { ...input, enabled: true, collect: false, recommend: true, perRunCredits: 3, dailyCredits: 3, monthlyCredits: 15 };
  await automation.saveRecommendation(normalized, 3, "pure-preview");
  assert.deepEqual(calls[1], { path: "/automation/recommendation", init: { method: "PUT", body: { input: normalized, expectedRevision: 3, previewId: "pure-preview" } } });
  assert.ok(!calls.some(call => /\/run$/.test(call.path)));
});

test("owned paging and explicit read acknowledgement preserve ids without external push", async () => {
  calls.length = 0;
  await automation.runs("signed/cursor?x=1"); await automation.notices("notice/cursor"); await automation.markRead("notice/one");
  assert.equal(calls[0].path, "/automation/runs?limit=20&cursor=signed%2Fcursor%3Fx%3D1");
  assert.equal(calls[1].path, "/automation/notices?limit=20&cursor=notice%2Fcursor");
  assert.deepEqual(calls[2], { path: "/automation/notices/notice%2Fone/read", init: { method: "PUT" } });
});


test("automation status forwards cancellation only to its read boundary", async () => {
  calls.length = 0;
  const controller = new AbortController();
  await automation.state(controller.signal);
  assert.equal(calls[0].path, "/automation");
  assert.equal(calls[0].signal, controller.signal);
  assert.equal(calls[0].init, undefined);
});
