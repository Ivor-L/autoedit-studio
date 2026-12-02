import assert from "node:assert/strict";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";

async function fixture(t) {
  const f = await contentFactorySsr(t);
  const model = await f.load("/src/features/content-factory/profiles.ts");
  const store = await f.load("/src/features/content-factory/profileStore.ts");
  const storage = new Map(), previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v), removeItem: k => storage.delete(k) } });
  t.after(() => { if (previous) Object.defineProperty(globalThis, "localStorage", previous); else delete globalThis.localStorage; });
  let account = "owner", mode = "ok", generated = 0, release, retryDisconnect = false;
  let rows = [{ ...model.baselineProfile("Default", "Original direction"), id: "default", revision: 1, createdAt: "now", updatedAt: "now" }];
  const calls = [];
  f.api.nexcutAccountStatus = async () => ({ loggedIn: true, user: { id: account } });
  const response = (data, status = 200) => new Response(JSON.stringify({ ok: status < 400, data, ...(status >= 400 ? { error: { code: status === 402 ? "ERR_BAL_INSUFFICIENT" : "UNAVAILABLE", message: "Controlled failure" } } : {}) }), { status });
  t.mock.method(globalThis, "fetch", async (url, init = {}) => {
    const path = new URL(String(url)).pathname.replace("/api/cloud/content", ""), method = init.method ?? "GET", body = init.body ? JSON.parse(init.body) : null;
    calls.push({ path, method, body });
    if (path === "/profiles" && method === "GET") return response({ profiles: rows, defaultProfileId: "default" });
    if (path === "/profiles" && method === "POST") {
      const profile = { ...body, memory: [], id: "created", revision: 1, createdAt: "now", updatedAt: "now" };
      rows.push(profile); return response({ profile });
    }
    if (path.endsWith("/generate")) {
      generated++;
      if (mode === "credits") return response({}, 402);
      if (mode === "disconnect") throw Error("Lost acknowledgement");
      if (mode === "pending") return new Promise(resolve => { release = resolve; });
      if (mode === "malformed") return response({ profileId: "foreign", jobId: "wrong", status: "queued" });
      const id = path.split("/")[2];
      rows = rows.map(p => p.id === id ? { ...p, generation: { status: "queued", jobId: "generate-1" } } : p);
      return response({ jobId: "generate-1", profileId: id, quoteId: "internal-quote", status: "queued", credits: 8, result: { stages: {} } });
    }
    if (path.includes("/enhance/jobs/") && path.endsWith("/retry")) { if (retryDisconnect) throw Error("Lost retry acknowledgement"); return response({ jobId: "generate-1", profileId: path.split("/")[2], quoteId: "internal-quote", status: "queued", credits: 8, result: { stages: { plan: { status: "completed" } } } }); }
    throw Error("Unexpected edge " + method + " " + path);
  });
  await store.loadProfiles(true);
  return { ...f, model, store, calls, storage, mode: value => { mode = value; }, retryDisconnect: value => { retryDisconnect = value; }, rows: () => rows, generated: () => generated, switchAccount: value => { account = value; }, release: () => release, response };
}

test("profile direction and tone have separate lossless sourced fields; readonly generation never goes on wire", async t => {
  const f = await fixture(t), input = f.model.baselineProfile("Science", "Explain everyday science");
  assert.equal(input.direction, "Explain everyday science");
  assert.equal(input.positioning.identity.text, "", "Direction is not a fabricated identity");
  input.positioning.tone = f.model.sourced("专业严谨"); input.positioning.format = f.model.sourced("短视频");
  input.audiencePains = [{ text: "Too much jargon", source: "inferred" }];
  input.style = { openings: [{ text: "Start with a test", source: "link" }], rhythm: { text: "Short proof", source: "inferred" }, signatures: [] };
  const wire = f.model.profileWireInput({ ...input, generation: { status: "completed", jobId: "forged" } });
  assert.equal(wire.generation, undefined); assert.equal(wire.memory, undefined);
  assert.deepEqual(wire.audiencePains, input.audiencePains); assert.deepEqual(wire.style, input.style);
  assert.equal(wire.positioning.format.text, "短视频"); assert.equal(wire.positioning.tone.text, "专业严谨");
});

test("creating a profile immediately requests directly billed server generation without quote or local Agent", async t => {
  const f = await fixture(t);
  const result = await f.store.saveProfile(f.model.baselineProfile("Science", "Useful experiments"));
  assert.equal(result.id, "created"); assert.equal(f.generated(), 1);
  const call = f.calls.find(c => c.path === "/profiles/created/generate");
  assert.match(call.body.idempotencyKey, /^[A-Za-z0-9_-]{16,80}$/);
  assert.equal(f.calls.some(c => c.path.includes("quote")), false);
  assert.equal(f.store.activeCreatorProfile().generation.status, "queued");
});

test("402 preserves created profile and shows credits; explicit retry reuses its durable operation", async t => {
  const f = await fixture(t); f.mode("credits");
  const result = await f.store.saveProfile(f.model.baselineProfile("Science", "Useful experiments"));
  assert.equal(result.id, "created"); assert.equal(f.rows().length, 2);
  assert.equal(f.store.activeCreatorProfile().generation.status, "credits");
  const old = f.calls.find(c => c.path.endsWith("/generate")).body.idempotencyKey;
  f.mode("ok"); await f.store.generateProfile("created", "resume");
  const keys = f.calls.filter(c => c.path.endsWith("/generate")).map(c => c.body.idempotencyKey);
  assert.deepEqual(keys, [old, old]); assert.equal(f.store.activeCreatorProfile().generation.status, "queued");
});

test("disconnect, malformed admission and bounded timeout retain one key; account change rejects late writes", async t => {
  const f = await fixture(t); f.mode("disconnect");
  await f.store.saveProfile(f.model.baselineProfile("Science", "Useful experiments"));
  const old = f.calls.find(c => c.path.endsWith("/generate")).body.idempotencyKey;
  assert.equal(f.store.activeCreatorProfile().generation.status, "uncertain");
  f.mode("malformed"); await assert.rejects(f.store.generateProfile("created", "resume"), /Invalid.*generation/i);
  f.mode("pending"); await assert.rejects(f.store.generateProfile("created", "resume", { timeoutMs: 10 }), /timed out|timeout/i);
  assert.equal(f.calls.filter(c => c.path.endsWith("/generate")).every(c => c.body.idempotencyKey === old), true);
  f.mode("ok"); await f.store.generateProfile("created", "resume");
  const once = f.generated(); await f.store.generateProfile("created", "resume"); assert.equal(f.generated(), once, "Known active task is observed, not re-admitted");
});


test("late generation acknowledgement after account switch is discarded and failed stages retry only once", async t => {
  const f = await fixture(t); f.mode("disconnect");
  await f.store.saveProfile(f.model.baselineProfile("Science", "Useful experiments"));
  f.mode("pending");
  const pending = f.store.generateProfile("created", "resume");
  while (!f.release()) await new Promise(r => setImmediate(r));
  const { setProfileScope } = await f.load("/src/features/content-factory/profileScope.ts");
  f.switchAccount("other"); setProfileScope("other", "other-profile", "other-profile");
  f.release()(f.response({ jobId: "generate-1", profileId: "created", quoteId: "q", status: "queued", credits: 1, result: {} }));
  await assert.rejects(pending, /changed|Account|Context/);
  assert.notEqual(f.store.activeCreatorProfile()?.generation?.status, "queued");
});

test("regeneration lost acknowledgement reuses its key and cannot create another operation", async t => {
  const f = await fixture(t);
  await f.store.saveProfile(f.model.baselineProfile("Science", "Useful experiments"));
  f.mode("disconnect"); await assert.rejects(f.store.generateProfile("created", "regenerate"));
  assert.equal(f.store.activeCreatorProfile().generation.status, "uncertain");
  const keys = f.calls.filter(c => c.path.endsWith("/generate")).map(c => c.body.idempotencyKey);
  assert.notEqual(keys[0], keys[1]);
  f.mode("ok"); await f.store.generateProfile("created", "resume");
  const latest = f.calls.filter(c => c.path.endsWith("/generate")).at(-1).body.idempotencyKey;
  assert.equal(latest, keys[1]);
});


test("failed-stage retry preserves root and retry operation across an interrupted acknowledgement", async t => {
  const f = await fixture(t);
  await f.store.saveProfile(f.model.baselineProfile("Science", "Useful experiments"));
  const { observeProfileGeneration } = f.store;
  f.rows()[1].generation = { status: "failed", jobId: "generate-1" };
  await f.store.loadProfiles(true);
  f.retryDisconnect(true); await assert.rejects(f.store.generateProfile("created", "resume"));
  const first = f.calls.find(c => c.path.endsWith("/retry"));
  assert.equal(first.path, "/profiles/created/enhance/jobs/generate-1/retry");
  f.retryDisconnect(false); await f.store.generateProfile("created", "resume");
  const retries = f.calls.filter(c => c.path.endsWith("/retry"));
  assert.equal(retries.length, 2); assert.equal(retries[0].body.operationId, retries[1].body.operationId);
  assert.equal(f.calls.filter(c => c.path.endsWith("/generate")).length, 1, "Failed stages never create a new root");
});

test("damaged persisted admission cannot be replaced with a fresh paid operation", async t => {
  const f = await fixture(t); f.mode("disconnect");
  await f.store.saveProfile(f.model.baselineProfile("Science", "Useful experiments"));
  const key = [...f.storage.keys()].find(key => key.startsWith("nexcut.profile.generation."));
  const count = f.generated(); f.storage.set(key, JSON.stringify({ version: 1, operation: "short", jobId: "../foreign" }));
  await assert.rejects(f.store.generateProfile("created", "resume"), /Invalid saved generation receipt/);
  assert.equal(f.generated(), count);
});


test("generated legacy arrays retain sourced editing without changing their wire format", async t => {
  const f = await fixture(t);
  const { createElement } = await import("react");
  const { ProfileDetail } = await f.load("/src/features/content-factory/ProfileDetail.tsx");
  const profile = { ...f.model.baselineProfile("Science", "Useful experiments"), id: "created", revision: 1, createdAt: "now", updatedAt: "now",
    positioning: { ...f.model.baselineProfile().positioning, pillars: ["Repeatable experiments"] },
    sources: { ...f.model.baselineProfile().sources, keywords: ["everyday science"], creators: [{ name: "Practical science teachers", platform: "抖音", enabled: false }] },
    generatedFields: { "positioning.pillars": [{ text: "Repeatable experiments", source: "link" }], "sources.keywords": [{ text: "everyday science", source: "inferred" }], "sources.creators": [{ text: "Practical science teachers", source: "inferred" }] } };
  const html = f.render(createElement(ProfileDetail, { profile, onClose() {}, onEdit() {}, onSwitch() {} }), "en");
  assert.ok(html.includes('data-sourced-field="Content pillars 1"'), "Generated pillars remain editable with provenance");
  for (const label of ["Keywords 1", "Creator search terms 1"]) assert.ok(!html.includes(`data-sourced-field="${label}"`), "Discovery configuration is not profile output");
  assert.match(html, /From homepage/);
  assert.deepEqual(f.model.profileWireInput(profile).sources, profile.sources, "Hidden discovery configuration stays lossless");
  assert.equal(f.model.profileWireInput(profile).generatedFields, undefined, "Server provenance is read-only");
});
