import assert from "node:assert/strict";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";
const at = "2026-12-02T12:00:00Z";
const request = { id: "write-current", requestedAt: at, durationSeconds: 1, platforms: ["抖音"], beforeMessageIds: [], buttonOwned: true, replyTo: { sessionId: "s", userMessageId: "button-user" } };
const revision = { requestId: request.id, title: "One", titles: ["One"], script: "一二三四五", sourceSessionId: "s", sourceMessageId: "answer" };
const messages = [{ id: "button-user", role: "user", content: "Button prompt", createdAt: at, status: "complete" }, { id: "answer", role: "assistant", content: "A draft", createdAt: at, status: "complete" }];

test("P2.3 a consumed button request or foreign-session response cannot be adopted again", async t => {
  const f = await contentFactorySsr(t), agent = await f.load("/src/features/content-factory/projectAgent.ts");
  assert.equal(agent.decideWriteResult({ writeRequest: { ...request, consumed: true } }, revision, null, true, undefined, messages).kind, "ignore", "Consumed requestId is never reusable");
  assert.equal(agent.decideWriteResult({ writeRequest: request }, { ...revision, sourceSessionId: "other" }, null, true, undefined, messages).kind, "ignore", "Response session must match the actual button send");
});

test("P2.3 only the actual button user row owns an automatic response", async t => {
  const f = await contentFactorySsr(t), agent = await f.load("/src/features/content-factory/projectAgent.ts");
  assert.equal(agent.decideWriteResult({ writeRequest: request }, revision, null, true, undefined, messages).kind, "adopt");
  const discussion = [...messages.slice(0, 1), { id: "chat-user", role: "user", content: "Discuss only", createdAt: at, status: "complete" }, messages[1]];
  assert.equal(agent.decideWriteResult({ writeRequest: request }, revision, null, true, undefined, discussion).kind, "ignore", "Ordinary chat echoing the requestId is only a suggestion");
  assert.equal(agent.decideWriteResult({ writeRequest: { ...request, replyTo: undefined } }, revision, null, true, undefined, messages).kind, "ignore", "Unbound new requests fail closed");
  assert.equal(agent.decideWriteResult({ writeRequest: { ...request, beforeMessageIds: ["answer"] } }, revision, null, true, undefined, messages).kind, "ignore", "Historical output cannot own a new button click");
});


test("P2.3 consumed and corrupt local ownership stay closed after durable normalization", async t => {
  const f = await contentFactorySsr(t);
  await f.store.ensureFactoryLoaded();
  const turn = await f.load("/src/features/content-factory/writeTurn.ts");
  f.store.resetFactoryForTests({ version: 1, scripts: [{ id: "draft", title: "Mine", body: "Keep my own prose", updatedAt: at }], projects: [{ id: "p", title: "Work", createdAt: at, scriptId: "draft", writeRequest: request, steps: [{ stage: "script", status: "running", summary: "Writing", at }] }] });
  assert.equal(turn.consumeWriteTurn("p", request.id, revision), true);
  assert.equal(turn.consumeWriteTurn("p", request.id), false, "A second callback cannot claim adoption");
  let restored = f.store.normalizeFactory(JSON.parse(JSON.stringify(f.store.currentFactory())));
  assert.equal(restored.projects[0].writeRequest.consumed, true);
  assert.deepEqual(restored.projects[0].writeAdoptions, [{ requestId: request.id, sessionId: "s", messageId: "answer" }]);
  assert.equal(turn.ownsWriteReply(restored.projects[0].writeRequest, "answer", "s", messages), false);
  turn.revokeWriteTurn("p");
  restored = f.store.normalizeFactory(JSON.parse(JSON.stringify(f.store.currentFactory())));
  assert.equal(restored.projects[0].writeRequest, undefined);
  assert.equal(restored.projects[0].steps[0].status, "done", "Normal discussion does not leave the existing body locked in writing");
  assert.equal(restored.scripts[0].body, "Keep my own prose");
  restored = f.store.normalizeFactory({ version: 1, scripts: [], projects: [{ id: "bad", title: "Work", createdAt: at, writeRequest: { ...request, buttonOwned: "bad", replyTo: { sessionId: 7, userMessageId: null } } }] });
  assert.equal(restored.projects[0].writeRequest.buttonOwned, true);
  assert.equal(restored.projects[0].writeRequest.replyTo, undefined);
  assert.equal(turn.ownsWriteReply(restored.projects[0].writeRequest, "answer", "s", messages), false, "Bad metadata cannot fall back to legacy ownership");
});

test("P2.3 format recovery ignores ordinary chat and consumed turns but keeps timeout bounds", async t => {
  const f = await contentFactorySsr(t), recovery = await f.load("/src/features/content-factory/writeRecovery.ts");
  const clock = Date.parse(at);
  const ordinary = [...messages.slice(0, 1), { id: "chat", role: "user", status: "complete", content: "Diagnosis only", createdAt: at }, messages[1]];
  assert.equal(recovery.decideWriteRecovery(request, messages, false, clock + 1, clock).kind, "repair");
  assert.equal(recovery.decideWriteRecovery(request, ordinary, false, clock + 1, clock).kind, "none", "No implicit format repair of an ordinary discussion reply");
  assert.equal(recovery.decideWriteRecovery({ ...request, consumed: true }, messages, false, clock + 1, clock).kind, "none");
  assert.equal(recovery.decideWriteRecovery({ ...request, replyTo: undefined }, [], true, clock + 900000, clock).kind, "fail");
});
