import assert from "node:assert/strict";
import { createElement } from "react";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";

const creator = { id: "creator-xhs-real", name: "真实昵称", platform: "小红书", accountRef: "64abc1234567890123456789", enabled: true, avatarUrl: "https://cdn.invalid/avatar.jpg", profileUrl: "https://www.xiaohongshu.com/user/profile/64abc1234567890123456789", followerCount: 0 };
const json = (body, status = 200) => new Response(JSON.stringify({ ok: status < 400, data: body }), { status });

test("profile input accepts supported homepages/share text, never bare IDs, post links or unsafe hosts", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { creatorProfileUrl } = await ssr.load("/src/features/content-factory/creatorLookup.ts");
  for (const input of [creator.profileUrl, "主页分享 https://xhslink.com/a/AbCd", "https://v.douyin.com/AbCd/", "https://www.douyin.com/user/MS4wLjABAAAA-real"]) assert.ok(creatorProfileUrl(input), input);
  for (const input of ["nickname", "123456789", "MS4wLjABAAAA-real", "https://localhost/user/x", "http://127.0.0.1/user/x", "https://xiaohongshu.com.evil.test/user/profile/x", "https://www.douyin.com/video/123", "https://www.xiaohongshu.com/explore/123", "https://user:pass@www.douyin.com/user/x", "https://www.douyin.com:8888/user/x", "https://www.douyin.com/user/x https://v.douyin.com/y", "https://channels.weixin.qq.com/profile?username=fake@finder", "https://www.douyin.com/user/MS4wLjAB-real?modal_id=123", "https://www.douyin.com/user/x\n"]) assert.equal(creatorProfileUrl(input), null, input);
});

test("profile lookup uses one direct idempotent billed request and caches genuine results for save retry", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { lookupRadarCreator } = await ssr.load("/src/features/content-factory/creatorLookup.ts");
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, init) => { calls.push({ url, body: JSON.parse(init.body) }); return json({ jobId: "lookup-1", status: "completed", credits: 2, result: { creator } }); });
  const values = await Promise.all([lookupRadarCreator("owner-a", creator.profileUrl), lookupRadarCreator("owner-a", creator.profileUrl)]);
  assert.deepEqual(values, [creator, creator]);
  assert.equal(calls.length, 1);
  assert.ok(calls[0].url.endsWith("/radar/creators/resolve"));
  assert.deepEqual(Object.keys(calls[0].body).sort(), ["idempotencyKey", "url"]);
  assert.match(calls[0].body.idempotencyKey, /^[A-Za-z0-9_-]{16,80}$/);
  assert.deepEqual(await lookupRadarCreator("owner-a", creator.profileUrl), creator);
  assert.equal(calls.length, 1, "config save retries must not query/charge again");
  await lookupRadarCreator("owner-b", creator.profileUrl);
  assert.equal(calls.length, 2, "account results never cross owner scope");
  assert.notEqual(calls[0].body.idempotencyKey, calls[1].body.idempotencyKey);
});

test("transport interruption and processing resume the same key; failed lookup never manufactures an account", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { lookupRadarCreator } = await ssr.load("/src/features/content-factory/creatorLookup.ts");
  const keys = []; let attempt = 0;
  t.mock.method(globalThis, "fetch", async (_url, init) => {
    keys.push(JSON.parse(init.body).idempotencyKey);
    attempt += 1;
    if (attempt === 1) throw new TypeError("Interrupted transport");
    if (attempt === 2) return json({ jobId: "running", status: "processing", credits: 2, result: {} }, 202);
    return json({ jobId: "running", status: "completed", credits: 2, result: { creator } });
  });
  await assert.rejects(lookupRadarCreator("retry-owner", creator.profileUrl));
  await assert.rejects(lookupRadarCreator("retry-owner", creator.profileUrl), error => error.code === "CREATOR_LOOKUP_RUNNING");
  assert.deepEqual(await lookupRadarCreator("retry-owner", creator.profileUrl), creator);
  assert.equal(new Set(keys).size, 1, "all observations use the original submission");
  t.mock.method(globalThis, "fetch", async () => json({ jobId: "failed", status: "failed", credits: 2, result: {}, error: "未识别到博主，积分已退回" }));
  await assert.rejects(lookupRadarCreator("failure-owner", creator.profileUrl), error => error.code === "CREATOR_LOOKUP_FAILED");
  t.mock.method(globalThis, "fetch", async () => json({ jobId: "bad", status: "completed", credits: 2, result: { creator: { ...creator, accountRef: "https://xhslink.com/fake-id" } } }));
  await assert.rejects(lookupRadarCreator("malformed-owner", creator.profileUrl), error => error.code === "CREATOR_LOOKUP_INVALID");
});

test("profile metadata survives ordinary settings saves; add control is explicitly compact", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { radarConfig, appendCreator } = await ssr.load("/src/features/content-factory/radarModel.ts");
  const { RadarAddDialog } = await ssr.load("/src/features/content-factory/RadarDialogs.tsx");
  const { factoryText } = await ssr.load("/src/features/content-factory/text.ts");
  const config = { keywords: [], creators: [creator], platforms: ["小红书"], schedule: "manual" };
  assert.deepEqual(radarConfig(config).creators[0], creator);
  assert.equal(appendCreator(config, { ...creator, name: "名称更新" }).creators.length, 1);
  const html = ssr.render(createElement(RadarAddDialog, { tx: factoryText("zh-CN"), config, onSave: async () => true, onClose() {}, unavailable: false, saveError: null }));
  assert.match(html, /cf-radar-add-kind/);
});


test("lookup deadline preserves the original request handle for explicit retry", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { lookupRadarCreator } = await ssr.load("/src/features/content-factory/creatorLookup.ts");
  const originalTimer = globalThis.setTimeout;
  let expire;
  let signal;
  const keys = [];
  t.mock.method(globalThis, "setTimeout", (callback, delay, ...args) => {
    if (delay === 45000) { expire = callback; return 987654; }
    return originalTimer(callback, delay, ...args);
  });
  t.mock.method(globalThis, "fetch", async (_url, init) => {
    keys.push(JSON.parse(init.body).idempotencyKey); signal = init.signal;
    return new Promise(() => {});
  });
  const pending = lookupRadarCreator("timeout-owner", creator.profileUrl);
  const rejected = assert.rejects(pending, error => error.code === "CREATOR_LOOKUP_RUNNING");
  assert.ok(expire);
  expire(); await rejected;
  assert.equal(signal.aborted, true);
  t.mock.method(globalThis, "fetch", async (_url, init) => {
    keys.push(JSON.parse(init.body).idempotencyKey);
    return json({ jobId: "deadline-result", status: "completed", credits: 2, result: { creator } });
  });
  assert.deepEqual(await lookupRadarCreator("timeout-owner", creator.profileUrl), creator);
  assert.equal(new Set(keys).size, 1);
});
