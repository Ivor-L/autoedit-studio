import assert from "node:assert/strict";
import { createElement } from "react";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";

const state = { version: 1, execution: "local", enabled: true, paused: false, model: { ready: false, preparing: false, backend: "mlx", modelId: "whisper-large-v3-turbo" }, pendingCount: 2, completedCount: 0, failedCount: 0, current: null };
const reply = (data, status = 200) => new Response(JSON.stringify({ ok: true, data }), { status });

test("server-owned link admission is direct; legacy radar remains capability gated without paid retries", async t => {
  const ssr = await contentFactorySsr(t);
  const { cloud } = await ssr.load("/src/features/content-factory/cloud.ts");
  const calls = [];
  let available = false, linkStatus = 200;
  t.mock.method(globalThis, "fetch", async (url, init = {}) => {
    calls.push({ url: String(url), method: init.method, body: init.body });
    if (String(url).endsWith("/asr/capabilities")) return reply({}, 404);
    if (String(url).endsWith("/transcriptions/capabilities")) return available ? reply({ version: 1, execution: "local", available: true }) : reply({}, 404);
    if (String(url).endsWith("/inspirations/link")) return reply({ jobId: "link-admission", status: "queued" }, linkStatus);
    assert.ok(String(url).endsWith("/radar/run"), "no ASR authorization or job mutations");
    return reply({ jobId: "local-collect", status: "queued", requestCount: 1, totalCredits: 3, enabled: true });
  });
  const url = "https://v.douyin.com/video";
  assert.equal((await cloud.createLinkInspiration(url)).jobId, "link-admission");
  assert.equal(calls.length, 1, "link admission does not probe legacy capabilities");
  assert.ok(calls[0].url.endsWith("/inspirations/link"));
  assert.equal(calls[0].method, "POST");
  assert.deepEqual(JSON.parse(calls[0].body), { url });
  for (const status of [402, 503]) {
    calls.length = 0; linkStatus = status;
    await assert.rejects(cloud.createLinkInspiration(url), error => error.status === status);
    assert.equal(calls.length, 1, "a failed paid admission is never automatically replayed");
  }
  calls.length = 0;
  for (const action of [() => cloud.planRadarRun(), () => cloud.runRadar()]) {
    await assert.rejects(action(), error => error.code === "LOCAL_TRANSCRIPTION_UNAVAILABLE");
  }
  assert.ok(calls.every(call => call.method === "GET" && (call.url.endsWith("/transcriptions/capabilities") || call.url.endsWith("/asr/capabilities"))), "no legacy radar mutation without local capabilities");
  available = true;
  for (const [action, confirm] of [[() => cloud.planRadarRun(), false], [() => cloud.runRadar(), true]]) {
    calls.length = 0;
    await action();
    assert.equal(calls.length, 3);
    assert.ok(calls[2].url.endsWith("/radar/run"));
    assert.equal(calls[2].method, "POST");
    assert.deepEqual(JSON.parse(calls[2].body), { confirm });
  }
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

test("source inspector shows server breakdown state and raw evidence without reviving legacy queue UI", async t => {
  const ssr = await contentFactorySsr(t);
  const { InspirationDetail } = await ssr.load("/src/features/content-factory/InspirationDetail.tsx");
  const { factoryText } = await ssr.load("/src/features/content-factory/text.ts");
  const { iterationText } = await ssr.load("/src/features/content-factory/iterationText.ts");
  for (const language of ["zh-CN", "en"]) {
    const tx = factoryText(language), it = iterationText(language);
    for (const [status, breakdownStatus, legacyText] of [["local_pending", "fetching", tx.localTranscriptPending], ["local_processing", "transcribing", tx.localTranscriptProcessing], ["local_failed", "failed", tx.localTranscriptFailed]]) {
      const item = { id: "source", title: "Source", body: "Real caption", sourceType: "keyword", mediaType: "video", breakdownStatus, transcriptStatus: status, transcriptExecution: "local" };
      const html = ssr.render(createElement(InspirationDetail, { item, tx, hasProject: false, readOnly: true, onBack() {} }), language);
      assert.ok(html.includes('data-breakdown="source"') && html.includes(it[breakdownStatus]), "current inspector owns source progress");
      assert.ok(html.includes(it.raw) && html.includes("Real caption"), "raw caption is retained as evidence, not invented speech");
      assert.ok(!html.includes(tx.ideaTranscript) && !html.includes(tx.ideaNoTranscript) && !html.includes(legacyText));
      assert.ok(!html.includes('data-action="start-breakdown"') && !html.includes('data-action="use-idea"'), "read-only source cannot start paid work");
      const transcript = ssr.render(createElement(InspirationDetail, { item: { ...item, transcript: "Actual spoken words" }, tx, hasProject: false, readOnly: true, onBack() {} }), language);
      assert.ok(transcript.includes(tx.ideaTranscript) && transcript.includes("Actual spoken words"));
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
