import assert from "node:assert/strict";
import { createElement } from "react";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";

const state = { version: 1, execution: "local", enabled: true, paused: false, model: { ready: false, preparing: false, backend: "mlx", modelId: "whisper-large-v3-turbo" }, pendingCount: 2, completedCount: 0, failedCount: 0, current: null };
const reply = (data, status = 200) => new Response(JSON.stringify({ ok: true, data }), { status });

test("legacy collection/configuration requires local capabilities and never silently falls back", async t => {
  const ssr = await contentFactorySsr(t);
  const { cloud } = await ssr.load("/src/features/content-factory/cloud.ts");
  const calls = [];
  let available = false;
  t.mock.method(globalThis, "fetch", async (url, init = {}) => {
    calls.push({ url: String(url), method: init.method, body: init.body });
    if (String(url).endsWith("/asr/capabilities")) return reply({}, 404);
    if (String(url).endsWith("/transcriptions/capabilities")) return available ? reply({ version: 1, execution: "local", available: true }) : reply({}, 404);
    return reply({ jobId: "local-collect", status: "queued" });
  });
  for (const action of [() => cloud.createLinkInspiration("https://v.douyin.com/video"), () => cloud.runRadar(), () => cloud.saveRadar({ keywords: ["test"], creators: [], platforms: ["抖音"], schedule: "manual" })]) {
    await assert.rejects(action(), error => error.code === "LOCAL_TRANSCRIPTION_UNAVAILABLE");
  }
  assert.ok(calls.every(call => (call.url.endsWith("/transcriptions/capabilities") || call.url.endsWith("/asr/capabilities"))), "no config/paid mutation on old server");
  available = true; calls.length = 0;
  await cloud.createLinkInspiration("https://v.douyin.com/video");
  assert.equal(calls.length, 3);
  assert.ok(calls[2].url.endsWith("/inspirations/link"));
  assert.deepEqual(JSON.parse(calls[2].body), { url: "https://v.douyin.com/video" });
});

test("local status is read-only; no model-preparation or control UI API", async t => {
  const ssr = await contentFactorySsr(t);
  const { localTranscription } = await ssr.load("/src/features/content-factory/localTranscription.ts");
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, init = {}) => { calls.push({ url, ...init }); return new Response(JSON.stringify(state)); });
  assert.deepEqual(await localTranscription.status(), state);
  assert.equal(localTranscription.prepare, undefined); assert.equal(localTranscription.control, undefined);
  assert.ok(calls.every(call => String(call.url).startsWith("http://127.0.0.1:47321/api/transcriptions")));
  assert.equal(calls.length, 1); assert.equal(calls[0].method, "GET");
  t.mock.method(globalThis, "fetch", async () => new Response(JSON.stringify({ ...state, execution: "server" })));
  await assert.rejects(localTranscription.status(), /Invalid transcription/);
});

test("source views distinguish local pending/processing/failed from real speech", async t => {
  const ssr = await contentFactorySsr(t);
  const { InspirationDetail } = await ssr.load("/src/features/content-factory/InspirationDetail.tsx");
  const { factoryText } = await ssr.load("/src/features/content-factory/text.ts");
  for (const language of ["zh-CN", "en"]) {
    const tx = factoryText(language);
    for (const [status, expected] of [["local_pending", tx.localTranscriptPending], ["local_processing", tx.localTranscriptProcessing], ["local_failed", tx.localTranscriptFailed]]) {
      const html = ssr.render(createElement(InspirationDetail, { item: { id: "source", title: "Source", body: "Real caption", sourceType: "keyword", mediaType: "video", transcriptStatus: status, transcriptExecution: "local" }, tx, hasProject: false, readOnly: true, onBack() {} }), language);
      assert.ok(html.includes(expected) && html.includes("Real caption"));
      assert.ok(!html.includes(tx.ideaNoTranscript), "a known local queue state is not a generic missing transcript");
    }
  }
});


test("silent observer never renders a preparation/status strip", async t => {
  const ssr = await contentFactorySsr(t);
  const { LocalTranscriptionObserver } = await ssr.load("/src/features/content-factory/LocalTranscriptionObserver.tsx");
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => { calls++; throw new Error("No network"); });
  assert.equal(ssr.render(createElement(LocalTranscriptionObserver)), "");
  assert.equal(calls, 0);
});
