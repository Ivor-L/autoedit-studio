import assert from "node:assert/strict";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";

test("calendar outbox: account isolation, strict recovery and no dispatch from storage", async (t) => {
  const ssr = await contentFactorySsr(t);
  const recovery = await ssr.load("/src/features/content-factory/calendarRecovery.ts");
  const m = await ssr.load("/src/features/content-factory/calendarModel.ts");
  const data = new Map();
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: (key) => data.delete(key) } });
  t.after(() => { if (descriptor) Object.defineProperty(globalThis, "localStorage", descriptor); else delete globalThis.localStorage; });
  let calls = 0; t.mock.method(globalThis, "fetch", async () => { calls += 1; throw new Error("Unexpected dispatch"); });
  const pending = { version: 1, kind: "create", key: "stable-key", input: { ...m.defaultCalendarInput("2026-11-25"), title: "Owned topic" } };
  recovery.persistCalendarMutation("owner-a", pending);
  assert.deepEqual(recovery.readCalendarMutation("owner-a"), pending);
  assert.equal(recovery.readCalendarMutation("owner-b"), null);
  assert.throws(() => recovery.persistCalendarMutation("owner-a", { ...pending, key: "different" }), /Unresolved/);
  recovery.clearCalendarMutation("owner-a", "different"); assert.ok(recovery.readCalendarMutation("owner-a"));
  recovery.clearCalendarMutation("owner-a", pending.key); assert.equal(recovery.readCalendarMutation("owner-a"), null);
  for (const value of ["{", "null", JSON.stringify({ ...pending, input: {} }), JSON.stringify({ ...pending, kind: "produce" }), JSON.stringify({ ...pending, input: { ...pending.input, generation: {} } })]) {
    data.set("nexcut.calendar.mutation.owner-a", value);
    assert.throws(() => recovery.readCalendarMutation("owner-a"));
  }
  assert.equal(calls, 0);
});

test("calendar outbox: revision-fenced update observes accepted work and rejects drift", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { replayCalendarMutation } = await ssr.load("/src/features/content-factory/calendarRecovery.ts");
  const { CloudError } = await ssr.load("/src/features/content-factory/cloud.ts");
  const m = await ssr.load("/src/features/content-factory/calendarModel.ts");
  const input = { ...m.defaultCalendarInput("2026-11-25"), title: "Saved title" };
  const pending = { version: 1, kind: "update", key: "revision-key", input, entry: { id: "entry-a", revision: 1 } };
  let serverItem = { ...input, id: "entry-a", revision: 2 };
  const seen = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    seen.push({ url: String(url), ...init });
    return new Response(JSON.stringify({ ok: true, data: { item: serverItem } }));
  });
  const accepted = await replayCalendarMutation(pending);
  assert.equal(accepted.item.revision, 2); assert.equal(seen.length, 1); assert.equal(seen[0].method, "GET");
  serverItem = { ...serverItem, title: "Changed elsewhere" };
  await assert.rejects(replayCalendarMutation(pending), (err) => err instanceof CloudError && err.status === 409);
  assert.equal(seen.length, 2); assert.ok(seen.every((call) => call.method === "GET"));
  serverItem = { ...serverItem, revision: 1 };
  await replayCalendarMutation(pending);
  assert.equal(seen.at(-1).method, "PUT");
  assert.equal(JSON.parse(seen.at(-1).body).expectedRevision, 1);
});
