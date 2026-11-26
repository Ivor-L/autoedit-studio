import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../src/features/content-factory/discovery.ts", import.meta.url), "utf8");
const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const calls = [];
const module = { exports: {} };
new Function("require", "exports", "module", output)((name) => {
  assert.equal(name, "./cloud");
  return { cloudRequest: async (path, init) => { calls.push({ path, init }); return { path }; } };
}, module.exports, module);
const { discovery } = module.exports;
const input = { name: "门店经营", identity: "烘焙店主", audience: "小店老板", valueProposition: "用真实案例少走弯路", goal: "建立信任", platform: "抖音", format: "口播", resources: "门店实拍", boundaries: "不编造经营数据", pillars: ["复购"], keywords: ["门店复购"] };

test("direction reads/saves are explicit and do not dispatch generation or radar collection", async () => {
  calls.length = 0;
  await discovery.direction();
  await discovery.saveDirection(input, null, false);
  await discovery.saveDirection({ ...input, keywords: ["定价"] }, 1, true);
  assert.equal(calls[0].path, "/direction");
  assert.equal(calls[0].init, undefined);
  assert.deepEqual(calls[1], { path: "/direction", init: { method: "PUT", body: { input, expectedRevision: null, applyRadarKeywords: false } } });
  assert.equal(calls[2].init.body.expectedRevision, 1);
  assert.equal(calls[2].init.body.applyRadarKeywords, true);
  assert.ok(!calls.some((call) => call.path.includes("/run")));
});

test("AI plan quote and run are separate contracts; run only sends frozen quote identity", async () => {
  calls.length = 0;
  const style = { cognitiveFramework: "看毛利与复购" };
  await discovery.quotePlan(input, style);
  await discovery.runPlan("quote-1", "idempotency-1");
  assert.deepEqual(calls[0], { path: "/direction/plan/quote", init: { method: "POST", body: { input, style } } });
  assert.deepEqual(calls[1], { path: "/direction/plan/run", init: { method: "POST", body: { quoteId: "quote-1", idempotencyKey: "idempotency-1" } } });
});

test("recommendation reads/feedback are free read and mutation routes, never a model refresh", async () => {
  calls.length = 0;
  await discovery.latestBatch();
  await discovery.job("job/one");
  await discovery.feedback("topic/one", "dismissed", "已经做过");
  assert.deepEqual(calls.map((call) => call.path), ["/topics/batches/latest", "/discovery/jobs/job%2Fone", "/topics/topic%2Fone/feedback"]);
  assert.deepEqual(calls[2].init, { method: "PUT", body: { state: "dismissed", reason: "已经做过" } });
  assert.ok(!calls.some((call) => /quote|run/.test(call.path)));
});

test("recommendation quote includes bounded caller context and run reuses only the quote", async () => {
  calls.length = 0;
  const request = { limit: 6, styleName: "真实经营", style: { cognitiveFramework: "先讲成本" }, excludeTopics: [{ title: "旧选题", angle: "旧角度" }] };
  await discovery.quoteRecommendations(request);
  await discovery.runRecommendations("topic-quote", "topic-key-001");
  assert.equal(calls[0].path, "/topics/recommend/quote");
  assert.deepEqual(calls[0].init.body, request);
  assert.deepEqual(calls[1].init.body, { quoteId: "topic-quote", idempotencyKey: "topic-key-001" });
});


test("phase two library paging is a free owned read and preserves the requested cursor", async () => {
  calls.length = 0;
  await discovery.topicLibrary("saved");
  await discovery.topicLibrary("dismissed", "candidate/with?reserved=chars");
  await discovery.topicLibrary("selected");
  assert.deepEqual(calls.map(({ path }) => path), [
    "/topics/library?state=saved&limit=20", "/topics/library?state=dismissed&limit=20&cursor=candidate%2Fwith%3Freserved%3Dchars", "/topics/library?state=selected&limit=20",
  ]);
  assert.ok(calls.every(({ init }) => init === undefined));
});

test("alternative angles use a distinct frozen quote/run contract without mutating the parent", async () => {
  calls.length = 0;
  const request = { candidateId: "parent-topic", instruction: "从成本而非销量切入", limit: 2, excludeTopics: [{ title: "已做", angle: "原角度" }] };
  const original = structuredClone(request);
  await discovery.quoteAngles(request);
  await discovery.runAngles("angle-quote", "angle-idempotency-key");
  assert.deepEqual(calls[0], { path: "/topics/angles/quote", init: { method: "POST", body: request } });
  assert.deepEqual(calls[1], { path: "/topics/angles/run", init: { method: "POST", body: { quoteId: "angle-quote", idempotencyKey: "angle-idempotency-key" } } });
  assert.deepEqual(request, original);
});

test("reasoned feedback writes the bounded reason once without requesting a quote", async () => {
  calls.length = 0;
  await discovery.feedback("topic-one", "dismissed", "missing_resources");
  await discovery.feedback("topic-one", "none");
  assert.deepEqual(calls[0].init.body, { state: "dismissed", reason: "missing_resources" });
  assert.deepEqual(calls[1].init.body, { state: "none" });
  assert.ok(!calls.some(({ path }) => /quote|run/.test(path)));
});
