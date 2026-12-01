import assert from "node:assert/strict";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";

test("recording quote is read-only; confirmed admission is durable and real ASR preserves concurrent edits", async t => {
  const f = await contentFactorySsr(t), service = await f.load("/src/features/content-factory/recordingTranscription.ts");
  await f.store.ensureFactoryLoaded();
  const upload = "assets/uploads/own.mp4";
  f.store.resetFactoryForTests({ version: 1, projects: [{ id: "work", title: "Recording", scriptId: "script", createdAt: "2026-12-01", recordedVideo: { upload, name: "own.mp4", accountId: "owner" } }], scripts: [{ id: "script", body: "", title: "My recording", updatedAt: "2026-12-01" }] });
  f.api.nexcutAccountStatus = async () => ({ loggedIn: true, user: { id: "owner" } });
  let persisted = false, posts = 0, operation, status = "queued", text = "Actual original spoken words", forged = false;
  f.api.saveNexcutFactory = async () => { persisted = true; };
  const calls = [];
  t.mock.method(globalThis, "fetch", async (input, init = {}) => {
    const path = new URL(input).pathname; calls.push(path);
    if (path.endsWith("/quote")) return Response.json({ upload, execution: "cloud", durationSeconds: 20, maxDurationSeconds: 300, credits: 1, sufficient: true });
    if (init.method === "POST") { const body = JSON.parse(init.body); assert.ok(persisted, "operation is flushed before POST"); assert.equal(body.confirmed, true); assert.ok(body.operationId.length >= 16); if (operation) assert.equal(body.operationId, operation); operation = body.operationId; posts++; }
    return Response.json({ id: "asr-job", status, upload, durationSeconds: 20, ...(status === "completed" ? { text } : {}), provenance: { kind: forged ? "storyboard" : "asr", jobId: "asr-job", upload } });
  });
  const quote = await service.quoteRecording(upload); assert.equal(quote.credits, 1); assert.equal(posts, 0);
  await assert.rejects(service.transcribeWorkRecording("work", "foreign", () => true), /context changed/); assert.equal(posts, 0);
  const [one, two] = await Promise.all([service.transcribeWorkRecording("work", "owner", () => true), service.transcribeWorkRecording("work", "owner", () => true)]); assert.equal(posts, 1); assert.equal(one.id, two.id);
  await service.transcribeWorkRecording("work", "owner", () => true); assert.equal(posts, 2, "explicit replay uses same operation at engine");
  const draft = f.store.currentFactory().scripts[0]; f.store.upsertScript({ ...draft, body: "My manual correction" }); status = "completed";
  forged = true; await assert.rejects(service.observeWorkRecording("work", "asr-job", () => true), /provenance/);
  forged = false; await service.observeWorkRecording("work", "asr-job", () => true);
  const saved = f.store.currentFactory(); assert.equal(saved.scripts[0].body, "My manual correction"); assert.equal(saved.scripts[0].versions.at(-1).script, text); assert.equal(saved.projects[0].recordedVideo.transcriptImported, true); assert.equal(saved.projects[0].recordedVideo.measuredCharsPerSecond, 1.25);
  const before = posts; await service.observeWorkRecording("work", "asr-job", () => true); assert.equal(posts, before, "GET observation never submits"); assert.equal(f.store.currentFactory().scripts[0].versions.length, 1);
});
