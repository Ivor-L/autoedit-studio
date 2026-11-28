import assert from "node:assert/strict";
import { register } from "node:module";
import test from "node:test";
register(new URL("./helpers/ts-import-hooks.mjs", import.meta.url));
const { TranscriptionSession } = await import("../electron/main/nexcut-engine/transcription-session.ts");
const { checkedEnginePath } = await import("../electron/main/nexcut-engine/transport.ts");
const flush = async () => { await new Promise(resolve => setImmediate(resolve)); };

test("only Main can activate background ASR; renderer status/control is bounded", () => {
  for (const path of ["/api/transcriptions", "/api/cloud/content/transcriptions/capabilities"]) assert.equal(checkedEnginePath(path), path);
  for (const path of ["/api/transcriptions/session", "/api/transcriptions/control", "/api/transcriptions/prepare", "/api/transcriptions/%73ession", "/api/transcriptions/session?active=true", "/api/transcriptions/session/child"]) assert.throws(() => checkedEnginePath(path), undefined, path);
});

test("session starts only on engine readiness, pulses without overlap and ends on Desktop disposal", async t => {
  t.mock.timers.enable({ apis: ["setInterval", "setTimeout"] });
  const calls = [];
  const session = new TranscriptionSession({ fetchImpl: async (url, init) => { calls.push({ url, ...init }); return Response.json({ ok: true }); } });
  t.after(() => session.dispose());
  assert.equal(calls.length, 0);
  session.setReady(true); await flush();
  session.setReady(true); await flush();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "http://127.0.0.1:47321/api/transcriptions/session");
  assert.deepEqual(JSON.parse(calls[0].body), { active: true });
  assert.deepEqual(calls[0].headers, { "Content-Type": "application/json" });
  assert.equal(calls[0].redirect, "error");
  t.mock.timers.tick(20_000); await flush();
  assert.equal(calls.length, 2);
  await session.dispose();
  assert.deepEqual(JSON.parse(calls.at(-1).body), { active: false });
  const count = calls.length; t.mock.timers.tick(100_000); await flush();
  assert.equal(calls.length, count);
});

test("unresponsive heartbeat is bounded; no new pulse after readiness is lost", async t => {
  t.mock.timers.enable({ apis: ["setInterval", "setTimeout"] });
  const signals = []; let sent = 0;
  const session = new TranscriptionSession({ timeoutMs: 20, fetchImpl: async (_url, init) => { signals.push(init.signal); sent++; return new Promise(() => {}); } });
  session.setReady(true); await flush();
  t.mock.timers.tick(20); await flush();
  assert.equal(signals[0].aborted, true);
  session.setReady(false); t.mock.timers.tick(100_000); await flush();
  assert.equal(sent, 1);
  await session.dispose();
});
