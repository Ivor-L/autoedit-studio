import assert from "node:assert/strict";
import { createElement } from "react";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";

const at = "2026-11-25T08:00:00Z";
const brief = (id = "recommendation-1") => ({
  version: 1, recommendationId: id, batchId: "batch-1", directionId: "direction-1", directionRevision: 2,
  title: "团购来了很多人为什么还不赚钱", angle: "从毛利和复购区分客流与有效获客", audience: "小店老板", goal: "建立信任",
  platform: "抖音", format: "口播", reason: "适合用户的门店经营经历", outline: ["说明成本", "分析复购"],
  missingEvidence: ["补充真实团购成本"], sources: [{ id: "same-source", title: "团购获客", platform: "抖音", sourceUrl: "https://example.invalid/source", summary: "一个门店案例", evidence: "text" }],
  styleName: "我的风格", createdAt: at,
});

test("recommendation identity, not source identity, deduplicates projects and snapshots their brief", async (t) => {
  const ssr = await contentFactorySsr(t);
  const flows = await ssr.load("/src/features/content-factory/flows.ts");
  ssr.store.resetFactoryForTests();
  const selected = brief();
  const [a, duplicate] = await Promise.all([flows.projectForRecommendation(selected), flows.projectForRecommendation(selected)]);
  assert.equal(a, duplicate);
  selected.angle = "用户之后修改了方向";
  selected.sources[0].summary = "之后的素材变更";
  const stored = ssr.snapshot().state.projects[0];
  assert.equal(stored.topicBrief.angle, "从毛利和复购区分客流与有效获客");
  assert.equal(stored.topicBrief.sources[0].summary, "一个门店案例");
  assert.equal(stored.inspirationId, undefined, "the raw-source route cannot replace the chosen angle");
  assert.equal(ssr.snapshot().state.scripts[0].styleName, "我的风格");
  const second = brief("recommendation-2"); second.angle = "分析不做低价团购的适用条件";
  const b = await flows.projectForRecommendation(second);
  assert.notEqual(a, b, "one source can support two genuine angles");
  assert.equal(ssr.snapshot().state.projects.length, 2);
  assert.equal(await flows.projectForRecommendation(brief()), a, "reopening reuses the existing project");
});

test("brief validation preserves old projects and quarantines malformed snapshots", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { isTopicBrief, snapshotTopicBrief } = await ssr.load("/src/features/content-factory/topicBrief.ts");
  assert.equal(isTopicBrief(brief()), true);
  assert.equal(isTopicBrief({ ...brief(), sources: [{ ...brief().sources[0], sourceUrl: "file:///private/file" }] }), false);
  assert.equal(isTopicBrief({ ...brief(), directionRevision: 0 }), false);
  assert.equal(isTopicBrief({ ...brief(), sources: [] }), false);
  assert.throws(() => snapshotTopicBrief({ version: 1 }), /Invalid recommendation brief/);
  const state = ssr.store.normalizeFactory({ version: 1, scripts: [], projects: [
    { id: "old", title: "existing", createdAt: at },
    { id: "valid", title: "recommendation", createdAt: at, recommendationId: brief().recommendationId, topicBrief: brief() },
    { id: "bad", title: "keep project", createdAt: at, recommendationId: "bad", topicBrief: { version: 999 } },
  ] });
  assert.equal(state.projects.length, 3);
  assert.equal(state.projects[1].topicBrief.angle, brief().angle);
  assert.equal(state.projects[2].topicBrief, undefined);
  assert.equal(state.projects[2].recommendationId, undefined);
});

test("both script paths preserve the chosen angle ahead of inspiration precedence", async (t) => {
  const ssr = await contentFactorySsr(t);
  const model = await ssr.load("/src/features/content-factory/contentModel.ts");
  const { cloud } = await ssr.load("/src/features/content-factory/cloud.ts");
  const source = model.scriptSubject("raw-source", "我调整过的项目标题", brief());
  assert.equal(source.inspirationId, undefined);
  assert.equal(source.topic, "我调整过的项目标题");
  assert.equal(source.topicBrief.angle, brief().angle);
  let body;
  t.mock.method(globalThis, "fetch", async (_url, init) => { body = JSON.parse(init.body); return new Response(JSON.stringify({ ok: true, data: { versions: [] } }), { status: 200 }); });
  await cloud.generateScripts({ ...source, versions: 1, idempotencyKey: "recommendation-key-001" });
  assert.deepEqual(body.topicBrief, brief());
  assert.ok(!("inspirationId" in body));
  const prompt = model.chatScriptPrompt({ title: brief().title, topicBrief: brief(), durationSeconds: 60 });
  assert.ok(prompt.includes(brief().angle) && prompt.includes("补充真实团购成本"));
  assert.ok(prompt.includes("不把原素材当作用户亲身经历"));
});

test("the project renders its immutable topic brief and missing evidence", async (t) => {
  const ssr = await contentFactorySsr(t);
  const flows = await ssr.load("/src/features/content-factory/flows.ts");
  const { ContentFactoryPage } = await ssr.load("/src/features/content-factory/ContentFactoryPage.tsx");
  ssr.store.resetFactoryForTests();
  await ssr.setupProfile();
  const id = await flows.projectForRecommendation(brief()); ssr.store.setFactoryFocus({ projectId: id });
  ssr.store.patchProject(id, { activeStage: "topic" });
  const html = ssr.render(createElement(ContentFactoryPage, { page: "projects" }));
  assert.match(html, /data-active-work-stage="topic"/);
  for (const value of [brief().angle, brief().reason, "补充真实团购成本"]) assert.ok(html.includes(value), value);
  const stored = ssr.snapshot().state.projects.find(p => p.id === id);
  assert.equal(stored.topicBrief.angle, brief().angle);
  assert.deepEqual(stored.topicBrief.missingEvidence, ["补充真实团购成本"]);
  assert.match(html, /data-workspace=/);
});

test("radar quotes normalize actual totalCredits and block absent/disabled pricing", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { cloud } = await ssr.load("/src/features/content-factory/cloud.ts");
  let data = { requestCount: 2, totalCredits: 8, enabled: true, balance: 20 };
  t.mock.method(globalThis, "fetch", async (url) => new Response(JSON.stringify({ ok: true, data: String(url).endsWith("/asr/capabilities") ? { version: 1, execution: "cloud", model: "qwen3-asr-flash-filetrans", available: true } : data }), { status: 200 }));
  assert.equal((await cloud.planRadarRun()).credits, 8);
  data = { requestCount: 2, totalCredits: null, enabled: false };
  await assert.rejects(cloud.planRadarRun(), /积分配置未开放/);
  data = { requestCount: 2 };
  await assert.rejects(cloud.planRadarRun(), /积分配置未开放/);
});


test("a reangled candidate creates an independent project while its parent brief remains unchanged", async (t) => {
  const ssr = await contentFactorySsr(t);
  const flows = await ssr.load("/src/features/content-factory/flows.ts");
  ssr.store.resetFactoryForTests();
  const parent = brief("parent-recommendation");
  const first = await flows.projectForRecommendation(parent);
  const original = structuredClone(ssr.snapshot().state.projects.find((item) => item.id === first));
  const alternative = { ...brief("alternative-recommendation"), batchId: "angle-batch", title: "什么时候不该用低价团购", angle: "按履约成本和产能限制判断适用边界" };
  const [second, duplicate] = await Promise.all([flows.projectForRecommendation(alternative), flows.projectForRecommendation(alternative)]);
  assert.equal(second, duplicate);
  assert.notEqual(first, second);
  assert.equal(ssr.snapshot().state.projects.length, 2);
  assert.deepEqual(ssr.snapshot().state.projects.find((item) => item.id === first), original);
  const next = ssr.snapshot().state.projects.find((item) => item.id === second);
  assert.equal(next.topicBrief.angle, alternative.angle);
  assert.deepEqual(next.topicBrief.sources, parent.sources, "the angle changes, not its frozen evidence");
  const normalized = ssr.store.normalizeFactory(structuredClone(ssr.snapshot().state));
  assert.equal(normalized.projects.find((item) => item.id === second).topicBrief.angle, alternative.angle);
  assert.equal(normalized.projects.find((item) => item.id === first).topicBrief.angle, parent.angle);
});
