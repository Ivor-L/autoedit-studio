import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

// Load actual scoped client and its context module; replace only IPC and HTTP edges.
function load(relative, imports) {
  const source = readFileSync(new URL(relative, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const module = { exports: {} };
  new Function("require", "exports", "module", outputText)((id) => {
    assert.ok(Object.hasOwn(imports, id), `unexpected import ${id}`);
    return imports[id];
  }, module.exports, module);
  return module.exports;
}

const ENGINE = "http://engine.test";
const scopeModule = load("../src/features/content-factory/profileScope.ts", {});
const reviewIdeaModel = load("../src/features/content-factory/reviewIdeaModel.ts", {});
const ideasModule = load("../src/features/content-factory/topicBoardIdeas.ts", { "./reviewIdeaModel": reviewIdeaModel, "./cloud": { cloudRequest: (...args) => cloudModule.cloudRequest(...args) }, "./breakdown": { topicFromBreakdown: () => { throw Error("Not used by cloud hydration tests"); } } });
const cloudModule = load("../src/features/content-factory/cloud.ts", { "../autoedit/engine": { ENGINE }, "../autoedit/engine-client": { engineFetch: (...args) => fetch(...args) }, "./profileScope": scopeModule, "./topicBoardIdeas": ideasModule, "../../lib/api": { api: { nexcutAccountStatus: async () => ({ loggedIn: true, user: { id: "owner" } }) } } });
const { CloudError, classifyStatus, cloud, cloudErrorText, cloudRequest, readCloudResponse, CLOUD_BASE } = cloudModule;

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function rejection(promise) {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  assert.fail("expected the promise to reject");
}

test("the cloud base goes through the local engine", () => {
  assert.equal(CLOUD_BASE, `${ENGINE}/api/cloud/content`);
});

test("a success envelope is unwrapped to its data, a bare body is returned as is", async () => {
  assert.deepEqual(await readCloudResponse(json(200, { ok: true, data: { id: "a" } })), { id: "a" });
  assert.deepEqual(await readCloudResponse(json(200, { items: [{ id: "b" }] })), { items: [{ id: "b" }] });
});

test("{ok:false,error} is a failure even with HTTP 200", async () => {
  const error = await rejection(readCloudResponse(json(200, { ok: false, error: { code: "BUSY", message: "稍后再试" } })));
  assert.ok(error instanceof CloudError);
  assert.equal(error.kind, "server");
  assert.equal(error.code, "BUSY");
  assert.equal(error.message, "稍后再试");
  assert.equal(error.status, 200);
});

test("FastAPI detail objects, strings and validation arrays become readable errors", async () => {
  const credits = await rejection(readCloudResponse(json(402, { detail: { code: "INSUFFICIENT_CREDITS", message: "余额不足" } })));
  assert.equal(credits.kind, "credits");
  assert.equal(credits.code, "INSUFFICIENT_CREDITS");
  assert.equal(credits.message, "余额不足");

  const missing = await rejection(readCloudResponse(json(404, { detail: "Inspiration not found" })));
  assert.equal(missing.kind, "missing");
  assert.equal(missing.message, "Inspiration not found");

  const invalid = await rejection(readCloudResponse(json(422, { detail: [{ loc: ["body", "url"], msg: "field required" }] })));
  assert.equal(invalid.kind, "invalid");
  assert.equal(invalid.code, "VALIDATION");
  assert.equal(invalid.message, "输入不符合要求");
  const rule = await rejection(readCloudResponse(json(422, { detail: [{ type: "value_error", loc: ["body"], msg: "Value error, inspirationId 和 topic 只能二选一" }] })));
  assert.equal(rule.message, "inspirationId 和 topic 只能二选一");
});

test("statuses map to the kinds a page can act on", async () => {
  const table = { 400: "invalid", 401: "login", 402: "credits", 403: "login", 404: "missing", 409: "invalid", 422: "invalid", 500: "server", 503: "server" };
  for (const [status, kind] of Object.entries(table)) assert.equal(classifyStatus(Number(status)), kind, status);

  const login = await rejection(readCloudResponse(json(401, { detail: "Not authenticated" })));
  assert.equal(login.kind, "login");
  const crash = await rejection(readCloudResponse(new Response("<html>bad gateway</html>", { status: 500 })));
  assert.equal(crash.kind, "server");
  assert.equal(crash.message, "HTTP 500");
});

test("cloudRequest sends JSON bodies with a content type and FormData without one", async () => {
  const calls = [];
  const fake = async (url, init) => { calls.push({ url, init }); return json(200, { ok: true, data: { ok: 1 } }); };
  await cloudRequest("/inspirations/text", { method: "POST", body: { text: "hi" } }, fake);
  assert.equal(calls[0].url, `${ENGINE}/api/cloud/content/inspirations/text`);
  assert.equal(calls[0].init.method, "POST");
  assert.deepEqual(calls[0].init.headers, { "Content-Type": "application/json" });
  assert.equal(calls[0].init.body, JSON.stringify({ text: "hi" }));

  const form = new FormData();
  form.append("kind", "image");
  await cloudRequest("/uploads", { method: "POST", form }, fake);
  assert.deepEqual(calls[1].init.headers, {}, "the browser sets the multipart boundary itself");
  assert.strictEqual(calls[1].init.body, form);

  await cloudRequest("/radar", {}, fake);
  assert.equal(calls[2].init.method, "GET");
  assert.equal(calls[2].init.body, undefined);
});

test("an unreachable engine is kind engine; an aborted request stays an abort", async () => {
  const down = await rejection(cloudRequest("/radar", {}, async () => { throw new TypeError("fetch failed"); }));
  assert.ok(down instanceof CloudError);
  assert.equal(down.kind, "engine");
  assert.equal(cloudErrorText(down), "剪辑引擎没在运行");

  const abort = Object.assign(new Error("aborted"), { name: "AbortError" });
  const aborted = await rejection(cloudRequest("/radar", {}, async () => { throw abort; }));
  assert.strictEqual(aborted, abort);
});

test("cloudErrorText explains every kind in one line", () => {
  assert.equal(cloudErrorText(new CloudError("login", "x")), "请先登录 NexCut 账号");
  assert.equal(cloudErrorText(new CloudError("credits", "x")), "积分不足，请先充值");
  assert.equal(cloudErrorText(new CloudError("missing", "x")), "内容不存在或已删除");
  assert.equal(cloudErrorText(new CloudError("invalid", "标题太长")), "标题太长");
  assert.equal(cloudErrorText(new CloudError("server", "")), "服务暂时不可用");
  assert.equal(cloudErrorText(new Error("plain")), "plain");
});

test("typed endpoints unwrap pages and single items", async (t) => {
  const responses = [
    json(200, { ok: true, data: { items: [{ id: "1" }] } }),
    json(200, { items: [] }),
    json(200, { ok: true, data: { inspiration: { id: "t1" }, created: true } }),
    json(200, { ok: true, data: { jobId: "pj-1", jobIds: ["pj-1"], segmentCount: 1 } }),
  ];
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, init) => { calls.push({ url, init }); return responses.shift(); });
  assert.deepEqual(await cloud.listInspirations("radar"), [{ id: "1" }]);
  assert.deepEqual(await cloud.listAvatars(), []);
  assert.deepEqual(await cloud.createTextInspiration("一个想法"), { id: "t1" });
  assert.equal((await cloud.submitPresenterJob({ avatarId: "a1", script: "台词", language: "yue", idempotencyKey: "k1" })).jobId, "pj-1");
  assert.equal(calls[0].url, `${ENGINE}/api/cloud/content/inspirations?limit=100&cursor=0&source=radar`);
  assert.deepEqual(JSON.parse(calls[3].init.body), { avatarId: "a1", script: "台词", language: "yue", idempotencyKey: "k1" });
});

test("the idea list reads every page, up to the cap", async (t) => {
  const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  const page = (from, next) => json(200, { ok: true, data: { items: Array.from({ length: 100 }, (_, i) => ({ id: String(from + i) })), nextCursor: next } });
  const replies = [page(0, "100"), json(200, { ok: true, data: { items: [{ id: "100" }, { id: "101" }], nextCursor: null } })];
  const urls = [];
  t.mock.method(globalThis, "fetch", async (url) => { urls.push(url); return replies.shift(); });
  const list = await cloud.listInspirations();
  assert.equal(list.length, 102);
  assert.deepEqual(urls.map((url) => new URL(url).search), ["?limit=100&cursor=0", "?limit=100&cursor=100"]);

  let served = 0;
  t.mock.method(globalThis, "fetch", async () => { served += 1; return page(served * 100, String(served * 100)); });
  assert.equal((await cloud.listInspirations()).length, cloudModule.MAX_INSPIRATIONS, "stops at the cap");
});

test("a script that outlasts the gateway (524) is asked for again with the same key until it is done", async (t) => {
  const { generateScriptsUntilDone, stillGenerating } = cloudModule;
  const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  const replies = [
    new Response("<html>timeout</html>", { status: 524 }),
    json(409, { detail: { code: "NEXCUT_SCRIPT_RUNNING", message: "该请求仍在生成中" } }),
    json(200, { ok: true, data: { versions: [{ title: "版本一", script: "大家好" }] } }),
  ];
  const bodies = [];
  t.mock.method(globalThis, "fetch", async (_url, init) => { bodies.push(init.body); return replies.shift(); });
  const waits = [];
  const result = await generateScriptsUntilDone(
    { topic: "三秒开头", durationSeconds: 60, versions: 1, idempotencyKey: "key-0123456789abcdef" },
    { sleep: async (ms) => { waits.push(ms); } },
  );
  assert.equal(result.versions[0].title, "版本一");
  assert.equal(bodies.length, 3);
  assert.ok(bodies.every((body) => body === bodies[0]), "every retry is the same request, so it is charged once");
  assert.deepEqual(waits, [5000, 5000]);

  assert.equal(stillGenerating(new CloudError("server", "HTTP 524", 524)), true);
  assert.equal(stillGenerating(new CloudError("server", "x", 502, "NEXCUT_SCRIPT_FAILED")), false, "a real failure is not retried");
  assert.equal(stillGenerating(new CloudError("invalid", "x", 409, "ERR_IDEMPOTENCY_CONFLICT")), false);
  assert.equal(stillGenerating(new CloudError("credits", "x", 402)), false);
  assert.match(cloudErrorText(new CloudError("server", "HTTP 524", 524)), /还在生成/);
});

test("waiting for a script gives up at the deadline with the last error", async (t) => {
  const { generateScriptsUntilDone } = cloudModule;
  t.mock.method(globalThis, "fetch", async () => new Response("", { status: 524 }));
  let clock = 0;
  const error = await generateScriptsUntilDone(
    { topic: "三秒开头", durationSeconds: 60, versions: 1, idempotencyKey: "key-0123456789abcdef" },
    { pollMs: 5000, timeoutMs: 12_000, now: () => clock, sleep: async (ms) => { clock += ms; } },
  ).then(() => null, (err) => err);
  assert.equal(error.status, 524);
  assert.equal(clock, 10_000);
});


test("bounded reads time out and abort even when transport ignores cancellation", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let signal;
  t.mock.method(globalThis, "fetch", async (_url, init) => { signal = init.signal; return new Promise(() => {}); });
  const pending = cloudModule.cloudRead("/automation", { timeoutMs: 100 });
  const result = pending.catch(error => error);
  t.mock.timers.tick(100);
  const error = await result;
  assert.equal(error.code, "READ_TIMEOUT"); assert.equal(signal.aborted, true);
});

test("bounded read cancellation rejects immediately and pre-abort never sends", async (t) => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => { calls += 1; return new Promise(() => {}); });
  const controller = new AbortController();
  const pending = cloudModule.cloudRead("/automation", { signal: controller.signal }).catch(error => error);
  controller.abort(); assert.equal((await pending).name, "AbortError");
  await assert.rejects(cloudModule.cloudRead("/automation", { signal: controller.signal }), { name: "AbortError" });
  assert.equal(calls, 1);
});

test("source pages publish before later reads finish and preserve partial progress on failure", async (t) => {
  let release, entered;
  const second = new Promise(resolve => { entered = resolve; });
  const snapshots = [];
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    calls += 1;
    if (calls === 1) return json(200, { items: [{ id: "first" }], nextCursor: "next" });
    entered(); return new Promise(resolve => { release = () => resolve(json(503, { detail: "later page" })); });
  });
  const pending = cloud.listInspirations(undefined, { onPage: items => snapshots.push(items) });
  const failed = pending.catch(error => error);
  await second;
  assert.deepEqual(snapshots, [[{ id: "first" }]]);
  release(); assert.equal((await failed).status, 503);
  assert.deepEqual(snapshots, [[{ id: "first" }]]);
});

test("source pagination does not loop on a repeated cursor", async (t) => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => { calls += 1; return json(200, { items: [{ id: String(calls) }], nextCursor: "0" }); });
  assert.equal((await cloud.listInspirations()).length, 1); assert.equal(calls, 1);
});


test("script capabilities fall back only on absent endpoint and preserve errors without mutation", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (_url, init) => { calls.push(init); return json(404, { detail: "Not found" }); });
  assert.deepEqual(await cloud.scriptCapabilities(), { outputFormats: [], materials: false });
  assert.ok(calls.every(item => item.method === "GET" && !item.body));
  globalThis.fetch = async () => json(503, { detail: "Unavailable" });
  await assert.rejects(cloud.scriptCapabilities(), error => error instanceof CloudError && error.status === 503);
});


test("radar suggestions normalize structured creators and legacy names without object coercion", async t => {
  t.mock.method(globalThis, "fetch", async () => json(200, { ok: true, data: {
    keywords: ["AI剪辑", " AI剪辑 ", {}, null, "一键成片"],
    creators: [{ platform: "抖音", name: "剪辑工具测评", reason: "真实产品体验" }, "旧版搜索词", null, {}, { name: { wrong: true } }],
  } }));
  assert.deepEqual(await cloud.suggestRadar("A sufficiently long creator introduction"), {
    keywords: ["AI剪辑", "一键成片"],
    creators: [{ platform: "抖音", name: "剪辑工具测评", reason: "真实产品体验" }, { name: "旧版搜索词" }],
  });
});

test("radar config editing does not require ASR availability or start paid work", async t => {
  const calls = [], config = { keywords: [], creators: [{ id: "creator", name: "Kept account", platform: "小红书", accountRef: "owner" }], platforms: ["小红书"], schedule: "manual" };
  t.mock.method(globalThis, "fetch", async (url, init = {}) => {
    calls.push({ path: new URL(String(url)).pathname, method: init.method, body: init.body });
    if (String(url).endsWith("/radar")) return json(200, { ok: true, data: { config, serviceAvailable: true, nextRunAt: null } });
    return json(503, { detail: "ASR unavailable" });
  });
  assert.deepEqual((await cloud.saveRadar(config)).config, config);
  assert.equal(calls.length, 1); assert.equal(calls[0].method, "PUT");
  assert.deepEqual(JSON.parse(calls[0].body), config);
});
