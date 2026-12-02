import assert from "node:assert/strict";
import { createElement } from "react";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";

const model = "qwen3-asr-flash-filetrans";
const quote = { sourceId: "source/one", revision: "revision-1", model, featureKey: "nexcut_asr", unitCredits: 3, maxCredits: 15, maxDurationSeconds: 300, uploadDisclosure: true, authorized: false };
const capability = { version: 1, execution: "cloud", model, available: true };
const reply = (data, status = 200) => new Response(JSON.stringify({ ok: status < 400, data }), { status });
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };

async function fixture(t) {
  const ssr = await contentFactorySsr(t);
  const service = await ssr.load("/src/features/content-factory/sourceAsrConsent.ts");
  const views = await ssr.load("/src/features/content-factory/SourceTranscriptionConsent.tsx");
  const { factoryText } = await ssr.load("/src/features/content-factory/text.ts");
  const state = { account: "account-a", quote: { ...quote }, capability: { ...capability }, error: 0 };
  const calls = [], states = [];
  ssr.api.nexcutAccountStatus = async () => ({ loggedIn: Boolean(state.account), user: { id: state.account } });
  t.mock.method(globalThis, "fetch", async (url, init = {}) => {
    calls.push({ path: new URL(url).pathname, method: init.method, body: init.body });
    if (state.network) return state.network(url, init);
    if (String(url).endsWith("/asr/capabilities")) return reply(state.capability);
    if (String(url).endsWith("/quote")) return reply(state.quote);
    assert.ok(String(url).endsWith("/authorize"), "no provider, upload or job calls");
    return state.error ? reply({}, state.error) : reply({ ...state.quote, authorized: true });
  });
  const make = (current = () => true, revision = quote.revision) => service.sourceAsrConsent(quote.sourceId, revision, value => states.push(value), current);
  return { ...ssr, ...service, ...views, tx: factoryText("en"), factoryText, state, calls, states, make };
}
function action(node, name) {
  if (!node || typeof node !== "object") return null;
  if (node.props?.["data-action"] === name) return node.props.onClick;
  const children = node.props?.children;
  for (const child of Array.isArray(children) ? children.flat(Infinity) : [children]) { const found = action(child, name); if (found) return found; }
  return null;
}

test("user reviews configured cloud audio disclosure, cancels, then explicitly authorizes one source", async t => {
  const f = await fixture(t), flow = f.make();
  const view = () => f.SourceConsentView({ sourceId: quote.sourceId, tx: f.tx, state: flow.snapshot(), onReview: flow.review, onConfirm: flow.confirm, onCancel: flow.invalidate });
  assert.equal(f.calls.length, 0, "construction/reload does not call paid APIs");
  await flow.confirm(); assert.equal(f.calls.length, 0, "no quote, no authorization");
  assert.ok(f.render(view(), "en").includes(f.tx.cloudTranscriptOptional));
  await action(view(), "quote-source-asr")();
  assert.equal(flow.snapshot().status, "review");
  const html = f.render(view(), "en");
  assert.ok(html.includes("Qwen provider") && html.includes("at most 15 credits") && html.includes("up to 5 minutes"));
  assert.ok(f.calls.every(c => c.method === "GET"), "quote cannot authorize or charge");
  action(view(), "cancel-source-asr")(); await flow.confirm();
  assert.equal(f.calls.filter(c => c.method === "POST").length, 0);
  await action(view(), "quote-source-asr")();
  await Promise.all([action(view(), "authorize-source-asr")(), flow.confirm()]);
  const posts = f.calls.filter(c => c.method === "POST");
  assert.equal(posts.length, 1); assert.ok(posts[0].path.endsWith("/asr/sources/source%2Fone/authorize"));
  assert.deepEqual(JSON.parse(posts[0].body), { revision: quote.revision, model, maxCredits: 15 });
  assert.equal(flow.snapshot().status, "authorized");
  assert.ok(f.render(view(), "en").includes(f.tx.cloudTranscriptAuthorized));
  await flow.confirm(); assert.equal(f.calls.filter(c => c.method === "POST").length, 1);
  const reload = f.make(); assert.equal(reload.snapshot().status, "idle");
  assert.equal(f.calls.filter(c => c.method === "POST").length, 1);
});

test("account/source/revision/price/expiry fences discard stale quotes before any POST", async t => {
  const f = await fixture(t);
  for (const change of [() => { f.state.account = "account-b"; }, () => { f.state.quote = { ...quote, revision: "revision-2" }; }, () => { f.state.quote = { ...quote, unitCredits: 4, maxCredits: 20 }; }, () => { f.state.quote = { ...quote, sourceId: "other" }; }]) {
    f.state.account = "account-a"; f.state.quote = { ...quote };
    const flow = f.make(); await flow.review(); change(); await flow.confirm();
    assert.notEqual(flow.snapshot().status, "authorized");
  }
  f.state.quote = { ...quote }; f.state.account = "account-a";
  let current = true; const source = f.make(() => current); await source.review(); current = false; await source.confirm();
  const expired = f.make(); await expired.review();
  const now = Date.now(); t.mock.method(Date, "now", () => now + 31_000); await expired.confirm();
  assert.equal(expired.snapshot().status, "changed");
  assert.equal(f.calls.filter(c => c.method === "POST").length, 0);
});

test("account changes and unmount during pending GET/POST ignore late results and never replay", async t => {
  const f = await fixture(t), wait = deferred(), started = deferred();
  f.state.network = async (url) => {
    if (String(url).endsWith("/asr/capabilities")) return reply(capability);
    started.resolve(); return wait.promise;
  };
  const flow = f.make(); const reading = flow.review(); await started.promise;
  flow.invalidate(); wait.resolve(reply(quote)); await reading;
  assert.equal(flow.snapshot().status, "idle"); assert.equal(f.calls.filter(c => c.method === "POST").length, 0);
  f.state.network = null; await flow.review();
  const post = deferred(), posting = deferred();
  f.state.network = async (url) => {
    if (String(url).endsWith("/asr/capabilities")) return reply(capability);
    if (String(url).endsWith("/quote")) return reply(quote);
    posting.resolve(); return post.promise;
  };
  const confirming = flow.confirm(); await posting.promise; flow.dispose(); post.resolve(reply({ ...quote, authorized: true })); await confirming;
  assert.notEqual(flow.snapshot().status, "authorized");
  await flow.confirm(); assert.equal(f.calls.filter(c => c.method === "POST").length, 1);
});

test("unavailable/malformed/free prices fail closed; 402/409/unknown never auto retry", async t => {
  const f = await fixture(t);
  for (const patch of [{ unitCredits: 0, maxCredits: 0 }, { unitCredits: -1 }, { maxCredits: 16 }, { uploadDisclosure: false }, { maxDurationSeconds: 600 }, { model: "whisper" }]) {
    f.state.quote = { ...quote, ...patch }; const flow = f.make(); await flow.review();
    assert.equal(flow.snapshot().status, "unavailable"); await flow.confirm();
  }
  f.state.quote = { ...quote }; f.state.capability.available = false;
  const unavailable = f.make(); await unavailable.review(); assert.equal(unavailable.snapshot().status, "unavailable");
  assert.equal(f.calls.filter(c => c.method === "POST").length, 0);
  f.state.capability.available = true;
  for (const [error, expected] of [[402, "credits"], [409, "changed"], [503, "unavailable"]]) {
    f.state.error = error; const flow = f.make(); await flow.review(); await flow.confirm();
    assert.equal(flow.snapshot().status, expected); const count = f.calls.length; await flow.confirm(); assert.equal(f.calls.length, count);
  }
});

test("already authorized quote is observation only; read-only detail has no consent actions in either locale", async t => {
  const f = await fixture(t), { InspirationDetail } = await f.load("/src/features/content-factory/InspirationDetail.tsx");
  f.state.quote.authorized = true; const flow = f.make(); await flow.review(); await flow.confirm();
  assert.equal(flow.snapshot().status, "authorized"); assert.ok(f.calls.every(c => c.method === "GET"));
  for (const language of ["en", "zh-CN"]) {
    const tx = f.factoryText(language), item = { id: quote.sourceId, title: "Source", body: "Caption", mediaType: "video", sourceType: "keyword", transcriptExecution: "cloud", transcriptStatus: "local_pending", breakdownStatus: "transcribing" };
    const html = f.render(createElement(InspirationDetail, { item, tx, hasProject: false, readOnly: true, onBack() {} }), language);
    assert.ok(html.includes('data-breakdown="source/one"') && html.includes('aria-busy="true"') && html.includes("Caption"));
    assert.ok(!html.includes('data-action="start-breakdown"') && !html.includes('data-action="visual-breakdown"'));
    assert.ok(!html.includes("quote-source-asr") && !html.includes("authorize-source-asr"));
    const editable = f.render(createElement(InspirationDetail, { item, tx, hasProject: false, onBack() {} }), language);
    assert.ok(editable.includes('data-breakdown="source/one"') && !editable.includes("authorize-source-asr"), "current breakdown inspector never reauthorizes a source merely on render");
  }
});

test("cloud engine status is accepted only with fixed Qwen backend, legacy local still works", async t => {
  const f = await fixture(t), { localTranscription } = await f.load("/src/features/content-factory/localTranscription.ts");
  const state = { version: 1, execution: "cloud", enabled: true, paused: false, model: { ready: true, preparing: false, backend: "cloud", modelId: model }, pendingCount: 0, completedCount: 1, failedCount: 0, current: null };
  let status = state;
  f.state.network = async (_url, init) => { assert.equal(init.method, "GET"); return new Response(JSON.stringify(status)); };
  assert.deepEqual(await localTranscription.status(), state);
  for (const ready of [false, true]) { status = { ...state, model: { ...state.model, ready } }; assert.deepEqual(await localTranscription.status(), status); }
  status = { ...state, execution: "local", model: { ...state.model, backend: "mlx", modelId: "whisper" } }; assert.deepEqual(await localTranscription.status(), status);
  status = { ...state, model: { ...state.model, backend: "mlx" } }; await assert.rejects(localTranscription.status(), /Invalid transcription/);
  status = { ...state, model: { ...state.model, modelId: "other" } }; await assert.rejects(localTranscription.status(), /Invalid transcription/);
});

test("cloud capabilities allow collection/save with missing ASR pricing, never authorize the free old queue", async t => {
  const f = await fixture(t), { cloud } = await f.load("/src/features/content-factory/cloud.ts");
  f.state.network = async (url) => reply(String(url).endsWith("/asr/capabilities") ? { ...capability, available: false, unitCredits: null } : { jobId: "collected" });
  await cloud.createLinkInspiration("https://example.com/video");
  await cloud.saveRadar({ keywords: ["test"], creators: [], platforms: ["抖音"], schedule: "manual" });
  assert.ok(!f.calls.some(c => /authorize|asr\/jobs/.test(c.path)));
  assert.equal(f.calls.filter(c => c.method === "POST").length, 1, "only explicit collection POST, no paid transcription");
});


test("UI without a revision hint still rejects a changed server revision and an account switch during confirm reads", async t => {
  const f = await fixture(t);
  const flow = f.sourceAsrConsent(quote.sourceId, undefined, () => {});
  await flow.review(); f.state.quote.revision = "revision-2"; await flow.confirm();
  assert.equal(flow.snapshot().status, "changed");
  f.state.quote = { ...quote }; const second = f.make(); await second.review();
  f.state.network = async (url) => {
    if (String(url).endsWith("/asr/capabilities")) return reply(capability);
    f.state.account = "account-b"; return reply(quote);
  };
  await second.confirm(); assert.equal(second.snapshot().status, "changed");
  assert.equal(f.calls.filter(c => c.method === "POST").length, 0);
});

test("lost authorization response is never retried and a fresh authorized quote recovers with GET only", async t => {
  const f = await fixture(t), flow = f.make(); await flow.review();
  f.state.network = async (url) => {
    if (String(url).endsWith("/asr/capabilities")) return reply(capability);
    if (String(url).endsWith("/quote")) return reply(quote);
    throw new TypeError("Connection lost after consent was recorded");
  };
  await flow.confirm(); assert.equal(flow.snapshot().status, "unavailable");
  const count = f.calls.length; await flow.confirm(); assert.equal(f.calls.length, count);
  f.state.network = null; f.state.quote.authorized = true;
  await flow.review(); assert.equal(flow.snapshot().status, "authorized");
  assert.equal(f.calls.filter(c => c.method === "POST").length, 1);
});

test("existing Work rendering preserves script/model choices without reauthorizing its legacy source", async t => {
  const f = await fixture(t), { ContentFactoryPage } = await f.load("/src/features/content-factory/ContentFactoryPage.tsx");
  await f.setupProfile("account-a", "profile");
  const shared = await f.load("/src/features/content-factory/shared.ts"); t.after(() => shared.clearPolledCache());
  const at = "2026-11-28T00:00:00Z";
  f.store.resetFactoryForTests({ version: 1, scripts: [{ id: "script", title: "", body: "Untouched script", mode: "ai", projectId: "work", updatedAt: at }],
    projects: [{ id: "work", title: "Work", accountId: "account-a", profileId: "profile", activeStage: "script", inspirationId: quote.sourceId, scriptId: "script", createdAt: at }] });
  shared.primePolledCache("inspirations", [{ id: quote.sourceId, title: "Source", body: "Caption", sourceType: "link", mediaType: "video", transcriptExecution: "local", transcriptCloudAuthorization: false }]);
  f.store.setFactoryFocus({ projectId: "work" });
  const before = structuredClone(f.snapshot().state);
  for (const language of ["en", "zh-CN"]) {
    const html = f.render(createElement(ContentFactoryPage, { page: "projects" }), language);
    assert.ok(html.includes('data-workspace="work"') && html.includes("Untouched script"), "real owned Work and original script remain visible");
    assert.ok(!html.includes("authorize-source-asr") && !html.includes("quote-source-asr"), "legacy source observation cannot reopen the retired paid consent strip");
    assert.ok(!html.includes(f.factoryText(language).editCloudDisclosure), "removed standing edit disclaimer");
    assert.doesNotMatch(html, /cf-presenter-foot[\s\S]*<small class="cf-note">/);
  }
  assert.deepEqual(f.snapshot().state, before); assert.equal(f.calls.length, 0, "render does not authorize or generate");
});
