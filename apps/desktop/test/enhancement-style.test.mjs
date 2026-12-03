import assert from "node:assert/strict";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";

const home = "https://www.douyin.com/user/MS4wLjABAAAAfixture";
const sample = (id = "nccorpus_1") => ({ id, text: "My authentic spoken experience. ".repeat(8), profileId: "default", textKind: "transcript", homeUrl: home, sourceUrl: "https://www.douyin.com/video/123456", provenance: "own_homepage_verified_creator" });
async function fixture(t) {
  const f = await contentFactorySsr(t); await f.setupProfile();
  const { baselineProfile } = await f.load("/src/features/content-factory/profiles.ts");
  let profile = { ...baselineProfile("My / unsafe name", "Useful direction"), styleId: "Original untouched", id: "default", revision: 1, createdAt: "2026-12-01", updatedAt: "2026-12-01", stage: "existing", homepageLinks: { "抖音": home } };
  const storage = new Map(), previousStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage"); Object.defineProperty(globalThis, "localStorage", { value: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) }, configurable: true }); t.after(() => { if (previousStorage) Object.defineProperty(globalThis, "localStorage", previousStorage); else delete globalThis.localStorage; });
  f.useAppStore.setState({ workspace: { path: "/fixture/work" }, activeSessionId: "visible", runningSessions: {}, draftConfiguration: { providerId: "p", modelId: "current-model" }, providers: [{ id: "p", enabled: true, models: [{ id: "current-model" }] }], providerModels: {}, recentModels: [], settings: {} });
  const calls = [], styles = new Set(["Original untouched"]), recorded = new Map(); let prompts = 0, createdSessions = 0, promptFailure = false, createFailure = false;
  f.api.createNexcutStyle = async name => { calls.push(["create", name]); styles.add(name); return name; };
  f.api.nexcutStyleLearning = async (name, command) => { assert.equal(command.action, "record-final"); assert.equal(command.input.source, "homepage"); calls.push(["corpus", name, command.input]); recorded.set(command.input.projectId, command.input); return {}; };
  f.api.createSession = async input => { createdSessions++; assert.equal(input.providerId, "p"); assert.equal(input.modelId, "current-model"); calls.push(["session", input]); if (createFailure) throw new Error("Lost session acceptance"); return { session: { id: "local-distill" } }; };
  f.api.getSession = async id => ({ session: { id, projectPath: "/fixture/work", providerId: "p", modelId: "current-model", messages: [] } });
  f.api.prompt = async input => { prompts++; calls.push(["prompt", input]); assert.equal(profile.styleId.startsWith("Homepage-"), true, "assignment precedes agent dispatch"); assert.ok([...storage.values()].some(raw => JSON.parse(raw).agent === "submitted"), "durable no-replay fence precedes prompt"); if (promptFailure) throw new Error("Lost prompt acknowledgement"); return { accepted: true }; };
  t.mock.method(globalThis, "fetch", async (url, init = {}) => {
    const path = new URL(String(url)).pathname;
    if (path.includes("/enhance/jobs/")) return new Response(JSON.stringify({ ok: true, data: { ...job, jobId: path.split("/").at(-1) } }));
    if (path === "/api/cloud/content/profiles") return new Response(JSON.stringify({ ok: true, data: { profiles: [profile], defaultProfileId: "default" } }));
    assert.equal(path, "/api/cloud/content/profiles/default"); const body = JSON.parse(init.body);
    assert.equal(body.expectedRevision, profile.revision); assert.equal(body.input.memory, undefined); calls.push(["assign", body.input.styleId]); profile = { ...profile, ...body.input, revision: profile.revision + 1 };
    return new Response(JSON.stringify({ ok: true, data: { profile } }));
  });
  const job = { jobId: "enhance-job", profileId: "default", quoteId: "quote", status: "completed", credits: 4, result: { corpus: [sample()], stages: { homepage_0: { status: "completed" } }, styleExtraction: { execution: "desktop_agent", corpusIds: ["nccorpus_1"], requiresLocalDistillation: true } } };
  const service = await f.load("/src/features/content-factory/enhancementStyle.ts");
  return { ...f, service, calls, styles, storage, recorded, job, profile: () => profile, prompts: () => prompts, sessions: () => createdSessions, promptFailure: () => { promptFailure = true; }, createFailure: () => { createFailure = true; } };
}
test("explicit enhancement adoption retains owned provenance, binds a unique asset, pins the current model and dispatches once", async t => {
  const f = await fixture(t), original = f.profile();
  const [a, b] = await Promise.all([f.service.adoptEnhancementStyle(original, f.job, () => true), f.service.adoptEnhancementStyle(original, f.job, () => true)]);
  assert.equal(a, b); assert.match(a, /^Homepage-[A-Za-z0-9-]+$/); assert.ok(a.length <= 80);
  assert.equal(f.styles.size, 2); assert.ok(f.styles.has("Original untouched")); assert.equal(f.prompts(), 1); assert.equal(f.sessions(), 1);
  assert.equal(f.useAppStore.getState().activeSessionId, "visible", "never switches the current conversation");
  const [entry] = f.recorded.values(); assert.ok(entry.projectId.length <= 100); assert.equal(entry.source, "homepage"); assert.equal(entry.publishedUrl, sample().sourceUrl); assert.ok(entry.title.includes(home));
  const plan = JSON.parse([...f.storage.values()][0]); assert.equal(plan.samples[0].homeUrl, home); assert.equal(plan.samples[0].provenance, "own_homepage_verified_creator");
  await f.service.adoptEnhancementStyle(f.profile(), f.job, () => true); assert.equal(f.prompts(), 1); assert.equal(f.calls.filter(c => c[0] === "create").length, 1);
});
test("foreign, unverified, short or non-owned corpus and missing local model never create assets", async t => {
  const f = await fixture(t);
  for (const change of [{ profileId: "foreign" }, { provenance: "inferred" }, { text: "Too short" }, { homeUrl: "https://www.douyin.com/user/stranger" }, { sourceUrl: "http://unsafe.example/video" }]) {
    const job = structuredClone(f.job); job.result.corpus = [{ ...sample(), ...change }];
    assert.throws(() => f.service.ownedEnhancementSamples(f.profile(), job));
  }
  f.useAppStore.setState({ draftConfiguration: {}, providers: [], recentModels: [] });
  await assert.rejects(f.service.adoptEnhancementStyle(f.profile(), f.job, () => true)); assert.equal(f.styles.size, 1); assert.equal(f.prompts(), 0);
});
test("unknown session/prompt admission is never blindly replayed; retained assets and bindings are reused", async t => {
  const f = await fixture(t); f.promptFailure();
  await assert.rejects(f.service.adoptEnhancementStyle(f.profile(), f.job, () => true), /acknowledgement/);
  assert.equal(f.service.enhancementAdoptionState(f.job.jobId), "submitted");
  await f.service.adoptEnhancementStyle(f.profile(), f.job, () => true); assert.equal(f.prompts(), 1); assert.equal(f.styles.size, 2);
  const other = { ...f.job, jobId: "enhance-unknown-create" }; f.createFailure();
  await assert.rejects(f.service.adoptEnhancementStyle(f.profile(), other, () => true), /Lost session/);
  await assert.rejects(f.service.adoptEnhancementStyle(f.profile(), other, () => true), /uncertain/); assert.equal(f.sessions(), 2);
});
test("account/profile changes and unavailable persistent storage block adoption without side effects", async t => {
  const f = await fixture(t); await assert.rejects(f.service.adoptEnhancementStyle(f.profile(), f.job, () => false));
  localStorage.setItem = () => { throw Error("disk unavailable"); };
  await assert.rejects(f.service.adoptEnhancementStyle(f.profile(), f.job, () => true), /disk/); assert.equal(f.styles.size, 1);
});
