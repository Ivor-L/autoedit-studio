import assert from "node:assert/strict";
import test from "node:test";
import { creatorNativeHarness } from "./helpers/creator-native.mjs";
const scope = { accountId: "account", scopeId: "scope" };
const notice = { ...scope, id: "notice", title: "Edit completed", body: "A Work", target: { kind: "edit", jobId: "job" } };

test("narrow creator native IPC requires trusted main top frame and rejects URL/file or malformed targets", async () => {
  const h = creatorNativeHarness();
  await assert.rejects(h.call(h.IPC.invoke.creatorNotificationScope, scope, { ...h.event, senderFrame: { url: h.event.senderFrame.url } }), /trusted Main top frame/);
  await h.scope(scope);
  for (const [channel, input] of [[h.IPC.invoke.creatorNotificationShow, notice], [h.IPC.invoke.creatorNotificationDismiss, { ...scope, id: "notice" }]]) {
    await assert.rejects(h.call(channel, input, { ...h.event, senderFrame: { url: h.event.senderFrame.url } }), /trusted Main top frame/);
    await assert.rejects(h.call(channel, input, { ...h.event, sender: { id: 999 } }), /PERMISSION_DENIED/);
  }
  for (const target of [{ kind: "url", url: "https://evil.invalid" }, { kind: "edit", jobId: "../file" }, { kind: "work", projectId: "file:///private" }, { kind: "edit", jobId: "safe", url: "https://evil.invalid" }]) {
    assert.deepEqual(await h.show({ ...notice, target }), { shown: false });
  }
  assert.equal(h.objects.length, 0);
});

test("native policy respects foreground/support, retains one object, dedupes and routes typed activation only", async () => {
  const h = creatorNativeHarness(); await h.scope(scope);
  h.focus(true); assert.deepEqual(await h.show(notice), { shown: false });
  h.focus(false); h.support(false); assert.deepEqual(await h.show(notice), { shown: false });
  h.support(true); assert.deepEqual(await h.show(notice), { shown: true });
  assert.deepEqual(await h.show(notice), { shown: false }); assert.equal(h.objects.length, 1);
  h.objects[0].emit("click");
  assert.deepEqual(h.activations[0], { channel: h.IPC.event.creatorNotificationActivated, payload: { ...scope, id: notice.id, target: notice.target } });
  assert.equal(h.objects[0].closed, true);
  assert.deepEqual(await h.show(notice), { shown: false });
});

test("account scope, dismissal, navigation/reload and process disposal close objects and reject stale clicks", async () => {
  const h = creatorNativeHarness(); await h.scope(scope); await h.show(notice);
  await h.dismiss({ ...scope, id: notice.id }); assert.equal(h.objects[0].closed, true);
  await h.dismiss({ ...scope, id: "not-yet-shown" });
  assert.deepEqual(await h.show({ ...notice, id: "not-yet-shown" }), { shown: false });
  h.objects[0].emit("click"); assert.equal(h.activations.length, 0);
  await h.show({ ...notice, id: "second" });
  await h.scope({ accountId: "other", scopeId: "other-scope" });
  assert.equal(h.objects[1].closed, true); assert.deepEqual(await h.show({ ...notice, id: "old" }), { shown: false });
  h.objects[1].emit("click"); assert.equal(h.activations.length, 0);
  await h.scope(scope); await h.show({ ...notice, id: "third" }); h.sender.emit("render-process-gone");
  assert.equal(h.objects[2].closed, true); assert.deepEqual(await h.show({ ...notice, id: "fourth" }), { shown: false });
  await h.scope(scope); await h.show({ ...notice, id: "fifth" }); h.sender.emit("destroyed");
  assert.equal(h.objects[3].closed, true);
});


test("all creator targets use the typed event without chat identities; native objects are bounded", async () => {
  const h = creatorNativeHarness(); await h.scope(scope);
  const targets = [{ kind: "work", projectId: "work" }, { kind: "conversation", sessionId: "chat" }, { kind: "edit", jobId: "edit" }, { kind: "calendar", entryId: "entry" }, { kind: "automation", runId: "run" }, { kind: "inspiration", inspirationId: "source" }, { kind: "review", profileId: "profile" }, { kind: "profile", profileId: "profile" }];
  for (const [index, target] of targets.entries()) {
    assert.deepEqual(await h.show({ ...notice, id: `typed-${index}`, target }), { shown: true });
    h.objects[index].emit("click");
    assert.deepEqual(h.activations[index].payload.target, target);
    assert.equal(h.activations[index].payload.sessionId, undefined);
    assert.equal(h.activations[index].payload.turnId, undefined);
  }
  for (let index = 0; index < 101; index++) await h.show({ ...notice, id: `bounded-${index}` });
  assert.equal(h.objects.filter(item => !item.closed).length, 100);
  await h.scope({ accountId: null, scopeId: scope.scopeId });
  assert.ok(h.objects.every(item => item.closed));
});
