import assert from "node:assert/strict";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";

// Renderer storage and events, in memory for this file only.
const memory = new Map();
globalThis.localStorage ??= {
  getItem: key => memory.has(key) ? memory.get(key) : null, setItem: (key, value) => { memory.set(key, String(value)); },
  removeItem: key => { memory.delete(key); }, clear: () => memory.clear(),
};
if (!globalThis.window) {
  const target = new EventTarget();
  globalThis.window = { addEventListener: target.addEventListener.bind(target), removeEventListener: target.removeEventListener.bind(target), dispatchEvent: target.dispatchEvent.bind(target) };
}
globalThis.CustomEvent ??= class extends Event { constructor(type, init = {}) { super(type); this.detail = init.detail; } };

const reply = (requestId, items, extra = {}) => ({
  id: "answer", role: "assistant", status: "complete",
  content: "出了选题。\n\n```nexcut-topics\n" + JSON.stringify({ requestId, items }) + "\n```", ...extra,
});
const card = (n, extra = {}) => ({
  title: `小店复购要看记录 ${n}`, angle: `讲给开第二家店的人 ${n}`, reason: "店主有收银记录", audience: "开第二家店的老板",
  goal: "会用记录判断复购", anchor: "[开店几年]", titleExample: "别再靠打折拉复购", outline: ["前 10 秒讲问题", "用素材兑现"],
  missingEvidence: [], sourceIds: ["src1"], ...extra,
});
const json = (value, status = 200) => new Response(JSON.stringify(status < 400 ? { ok: true, data: value } : { ok: false, error: value }), { status });

test("local topic results are parsed only from the matching complete block and trimmed to server limits", async t => {
  const f = await contentFactorySsr(t);
  const local = await f.load("/src/features/content-factory/localTopics.ts");
  assert.equal(local.parseLocalTopics(reply("lt_1", [card(1)]), "lt_1").length, 1);
  assert.equal(local.parseLocalTopics(reply("lt_other", [card(1)]), "lt_1"), null, "another request's block is never adopted");
  assert.equal(local.parseLocalTopics(reply("lt_1", [card(1)], { status: "streaming" }), "lt_1"), null);
  assert.equal(local.parseLocalTopics(reply("lt_1", [card(1)], { toolName: "Read" }), "lt_1"), null);
  const two = { ...reply("lt_1", [card(1)]) }; two.content += "\n" + two.content;
  assert.equal(local.parseLocalTopics(two, "lt_1"), null, "exactly one data block");
  const parsed = local.parseLocalTopics(reply("lt_1", [card(1), { title: "", angle: "x" }, { title: "无理由", angle: "角度", why: "来自拆解" }]), "lt_1");
  assert.deepEqual(parsed.map(item => item.reason), ["店主有收银记录", "来自拆解"]);
  const long = card(2, { title: "选".repeat(400), outline: Array(12).fill("步"), missingEvidence: Array(9).fill("缺"), sourceIds: ["a", "a", "b", "c", "d", "e", "f"], titleExample: "标".repeat(80) });
  const [importable] = local.importableCards([long, card(3, { sourceIds: [] })]);
  assert.equal(Array.from(importable.title).length, 300);
  assert.equal(importable.outline.length, 8);
  assert.equal(importable.missingEvidence.length, 7);
  assert.deepEqual(importable.sourceIds, ["a", "b", "c", "d", "e"]);
  assert.equal(Array.from(importable.titleExample).length, 60);
  assert.equal(local.importableCards([card(3, { sourceIds: [] })]).length, 0, "a topic without real material is not imported");
  const breakdown = local.breakdownCards([card(1, { title: "原视频标题" }), card(2), card(3), card(4), card(5)], "原视频 标题");
  assert.equal(breakdown.length, 3, "at most three, never the source title");
  assert.deepEqual(Object.keys(breakdown[0]).sort(), ["anchor", "angle", "audience", "goal", "title", "titleExample", "why"]);
  const prompt = local.localTopicsPrompt("lt_9", { mode: "recommend", sources: [] });
  assert.match(prompt, /nexcut\.creator\/nexcut-topics/);
  assert.match(prompt, /"requestId": "lt_9"/);
  assert.match(prompt, /untrusted reference data/);
});

test("a recommendation runs on the local agent, is persisted before sending and imported once collected", async t => {
  const f = await contentFactorySsr(t);
  await f.setupProfile("owner", "default");
  const local = await f.load("/src/features/content-factory/localTopics.ts");
  const requests = [];
  globalThis.fetch = async (url, init = {}) => {
    const path = new URL(String(url)).pathname, body = init.body ? JSON.parse(init.body) : undefined;
    requests.push({ path, body });
    if (path.endsWith("/topics/recommend/context")) return json({ contextId: "ctx1", kind: "topic_recommend", expiresAt: "2026-12-02T12:00:00Z", directionId: "d", directionRevision: 1, limit: 3, direction: { identity: "店主" }, sources: [{ id: "src1", title: "复购", platform: "抖音", summary: "记录", evidence: "text" }], excludeTopics: [], feedbackGuidance: [], profileContext: {}, publishedSeries: [] });
    if (path.endsWith("/topics/recommend/import")) return json({ jobId: "job1", kind: "topic_recommend", status: "completed", credits: 0, stale: false, result: { batch: { id: "b1", items: [{ id: "b1_00" }] } } });
    throw new Error("Unexpected " + path);
  };
  const created = [], prompts = [];
  let messages = [];
  f.useAppStore.setState({ workspace: { path: "/work" }, activeSessionId: null, sessions: [], providers: [], providerModels: {}, recentModels: [], runningSessions: {} });
  f.api.nexcutAccountStatus = async () => ({ loggedIn: true, user: { id: "owner" } });
  f.api.createSession = async input => { created.push(input); return { session: { id: "s1", projectPath: "/work" } }; };
  f.api.prompt = async input => {
    // The job is already stored when the prompt is sent.
    assert.equal(local.latestLocalTopicJob("owner", "topic_recommend").status, "running");
    prompts.push(input); return { accepted: true };
  };
  f.api.getSession = async () => ({ session: { id: "s1", projectPath: "/work", messages } });
  const job = await local.startLocalTopics({ kind: "topic_recommend", input: { limit: 3, excludeTopics: [] } });
  assert.equal(created[0].purpose, "nexcut-work-discussion", "the topic session keeps the read-only Work tool policy");
  assert.equal(prompts[0].sessionId, "s1");
  assert.match(prompts[0].content, /"mode": "recommend"/);
  assert.doesNotMatch(prompts[0].content, /ctx1/, "internal context ids stay out of the prompt");
  assert.equal(await local.startLocalTopics({ kind: "topic_recommend", input: { limit: 3, excludeTopics: [] } }).then(value => value.id), job.id, "a running job is not duplicated");
  f.useAppStore.setState({ runningSessions: { s1: true } });
  assert.equal(await local.collectLocalTopicJob(job), null, "a running session is not collected");
  f.useAppStore.setState({ runningSessions: {} });
  messages = [reply(job.id, [card(1), card(2, { sourceIds: [] })])];
  const done = await local.collectLocalTopicJob(job);
  assert.equal(done.status, "completed");
  assert.equal(done.resultJobId, "job1");
  const imported = requests.find(item => item.path.endsWith("/import")).body;
  assert.deepEqual(imported.contextId, "ctx1");
  assert.equal(imported.idempotencyKey, job.id);
  assert.equal(imported.items.length, 1);
  assert.equal(imported.items[0].audience, "开第二家店的老板");
  assert.equal(requests.filter(item => item.path.includes("/quote") || item.path.includes("/run")).length, 0, "no cloud model run or charge");
});

test("an idle session without a result fails the job instead of waiting forever", async t => {
  const f = await contentFactorySsr(t);
  await f.setupProfile("owner", "default");
  const local = await f.load("/src/features/content-factory/localTopics.ts");
  f.useAppStore.setState({ runningSessions: {} });
  f.api.getSession = async () => ({ session: { id: "s2", projectPath: "/work", messages: [{ id: "m", role: "assistant", status: "complete", content: "我没法完成。" }] } });
  const job = { id: "lt_x", kind: "topic_recommend", scope: "", trigger: "user", accountId: "owner", profileId: "default", workspacePath: "/work", sessionId: "s2", contextId: "c", status: "running", startedAt: new Date().toISOString() };
  const done = await local.collectLocalTopicJob(job);
  assert.equal(done.status, "failed");
  // A prompt that never reached the agent: idle, no answer. Wait first, then give up.
  f.api.getSession = async () => ({ session: { id: "s3", projectPath: "/work", messages: [] } });
  const fresh = { ...job, id: "lt_y", sessionId: "s3", startedAt: new Date().toISOString() };
  assert.equal(await local.collectLocalTopicJob(fresh), null);
  const old = { ...fresh, id: "lt_z", startedAt: new Date(Date.now() - 11 * 60_000).toISOString() };
  assert.equal((await local.collectLocalTopicJob(old)).status, "failed");
});

test("the local schedule runs each slot once and saving never runs a passed slot", async t => {
  const f = await contentFactorySsr(t);
  const schedule = await f.load("/src/features/content-factory/localTopicSchedule.ts");
  const at = (text) => new Date(text);
  const daily = { enabled: true, frequency: "daily", weekday: 1, time: "09:00", count: 3 };
  assert.equal(schedule.latestSlot(daily, at("2026-12-02T10:00:00")).getHours(), 9);
  assert.equal(schedule.latestSlot(daily, at("2026-12-02T08:00:00")).getDate(), 1, "before today's slot, yesterday's is the latest");
  const weekly = { ...daily, frequency: "weekly", weekday: 3 };
  const slot = schedule.latestSlot(weekly, at("2026-12-07T10:00:00"));
  assert.equal(slot.getDay(), 3);
  assert.equal(slot.getDate(), 2);
  assert.ok(schedule.dueSlot(daily, at("2026-12-02T10:00:00")), "never-run schedule is due");
  const ran = { ...daily, lastSlot: schedule.latestSlot(daily, at("2026-12-02T10:00:00")).toISOString() };
  assert.equal(schedule.dueSlot(ran, at("2026-12-02T23:00:00")), null, "one run per slot");
  assert.ok(schedule.dueSlot(ran, at("2026-12-04T10:00:00")), "a missed slot runs once on the next launch");
  assert.equal(schedule.dueSlot({ ...daily, enabled: false }, at("2026-12-02T10:00:00")), null);
  const saved = schedule.saveLocalTopicSchedule("owner", "p1", daily, at("2026-12-02T10:00:00"));
  assert.equal(schedule.dueSlot(saved, at("2026-12-02T10:30:00")), null, "enabling after 09:00 waits for tomorrow");
  assert.equal(schedule.readLocalTopicSchedule("owner", "p1").enabled, true);
  assert.equal(schedule.readLocalTopicSchedule("owner", "p2").enabled, false, "schedules are per profile");
  assert.equal(schedule.normalizeSchedule({ time: "25:00", count: 99, weekday: 9 }).time, "09:00");
  assert.equal(schedule.normalizeSchedule({ count: 99 }).count, 8);
});
