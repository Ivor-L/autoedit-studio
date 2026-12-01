import assert from "node:assert/strict";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";
const at = "2026-12-02T12:00:00Z", before = "Original AI wording. ".repeat(10), chosen = "Chosen different AI version. ".repeat(10);
const version = { title: "Chosen", script: chosen, titles: ["Chosen"] };
const empty = () => ({ version: 1, adjustments: [], corpus: [], editSignals: [], acknowledgedProjects: [], distilledCorpusIds: [], versions: [], candidate: null, lastDistilledAt: null });
async function fixture(t) {
  const f = await contentFactorySsr(t); await f.setupProfile("owner", "profile"); await f.store.ensureFactoryLoaded();
  f.store.resetFactoryForTests({ version: 1, projects: [{ id: "p", title: "Work", scriptId: "s", accountId: "owner", profileId: "profile", createdAt: at }], scripts: [{ id: "s", projectId: "p", title: "Original", body: before, mode: "ai", adoptedAiDraft: before, styleName: "voice", versions: [version], updatedAt: at }] });
  f.useAppStore.setState({ workspace: { path: "/work" }, runningSessions: {}, draftConfiguration: { providerId: "p", modelId: "m" }, providers: [{ id: "p", enabled: true, models: [{ id: "m", enabled: true }] }], providerModels: {}, recentModels: [], settings: {} });
  f.api.nexcutAccountStatus = async () => ({ loggedIn: true, user: { id: "owner" } });
  return { ...f, pick: (await f.load("/src/features/content-factory/scriptVersionPick.ts")).selectScriptVersion };
}
test("P2.4 version pick records the true pair and never analyzes AI-to-AI edits", async t => {
  const f = await fixture(t), calls = []; let creates = 0, prompts = 0;
  f.api.createSession = async () => { creates++; return { session: { id: "analysis" } }; };
  f.api.prompt = async () => { prompts++; return { accepted: true }; };
  f.api.nexcutStyleLearning = async (_name, command) => { calls.push(command); return command?.action === "record-pick" ? { ...empty(), pickSignals: [{ ...command.input, at }] } : empty(); };
  await f.pick("s", version);
  assert.equal(creates, 0, "Choosing versions must not admit edit inference"); assert.equal(prompts, 0);
  assert.deepEqual(calls.map(call => call?.action), ["record-pick"]);
  assert.equal(calls[0].input.source, "pick"); assert.equal(calls[0].input.chosen.text, chosen); assert.equal(calls[0].input.rejected.text, before);
  const script = f.store.currentFactory().scripts[0]; assert.equal(script.body, chosen); assert.equal(script.adoptedAiDraft, chosen);
  assert.ok(script.versions.some(item => item.script === before));
  f.store.upsertScript({ ...script, body: chosen.slice(0, -40) + "Final original evidence.", mode: "own" });
  const final = await f.load("/src/features/content-factory/styleFinal.ts"); assert.ok(final.confirmStyleFinal("p", "manual", "final", "owner"));
  assert.equal(f.store.currentFactory().projects[0].styleFinals[0].input.aiDraft, chosen);
  assert.equal(f.store.currentFactory().projects[0].styleFinals[0].input.text, chosen.slice(0, -40) + "Final original evidence.");
  assert.equal(creates, 0, "A pending frozen final is not yet an inference admission");
});
test("P2.4 failed or malformed pick ack preserves body; explicit retry has one stable ID", async t => {
  const f = await fixture(t), ids = [];
  for (const fail of [new Error("402 insufficient credits"), new Error("Request timeout"), null, empty(), { ...empty(), pickSignals: "bad" }]) {
    f.api.nexcutStyleLearning = async (_name, command) => { if (command) ids.push(command.input.id); if (fail instanceof Error) throw fail; return fail; };
    const snapshot = structuredClone(f.store.currentFactory()); await assert.rejects(f.pick("s", version));
    assert.deepEqual(f.store.currentFactory(), snapshot, "No partial selection/history mutation");
  }
  f.api.nexcutStyleLearning = async (_name, command) => { ids.push(command.input.id); return { ...empty(), pickSignals: [{ ...command.input, at }] }; };
  await f.pick("s", version); assert.equal(new Set(ids).size, 1); assert.equal(f.store.currentFactory().scripts[0].body, chosen);
});
test("P2.4 late preference ack cannot overwrite manual text or a new write", async t => {
  for (const mutate of [f => f.store.upsertScript({ ...f.store.currentFactory().scripts[0], body: "Manual edit while waiting" }), f => f.store.patchProject("p", { writeRequest: { id: "run", requestedAt: at, durationSeconds: 60, platforms: [] } })]) {
    const f = await fixture(t); let release;
    f.api.nexcutStyleLearning = async (_name, command) => new Promise(resolve => { release = () => resolve({ ...empty(), pickSignals: [{ ...command.input, at }] }); });
    const pending = f.pick("s", version); while (!release) await new Promise(resolve => setImmediate(resolve));
    mutate(f); const snapshot = structuredClone(f.store.currentFactory()); release(); await assert.rejects(pending, /changed|running/);
    assert.deepEqual(f.store.currentFactory(), snapshot);
  }
});


test("P2.4 duplicate clicks share one receipt and ASR uses canonical stored provenance", async t => {
  const f = await fixture(t); let release, calls = 0;
  f.api.nexcutStyleLearning = async (_name, command) => { calls++; return new Promise(resolve => { release = () => resolve({ ...empty(), pickSignals: [{ ...command.input, at }] }); }); };
  const one = f.pick("s", version), two = f.pick("s", version);
  while (!release) await new Promise(resolve => setImmediate(resolve)); release(); await Promise.all([one, two]);
  assert.equal(calls, 1); assert.equal(f.store.currentFactory().scripts[0].body, chosen);
  const provenance = { kind: "asr", upload: "upload", jobId: "transcript", accountId: "owner" };
  const stored = { title: "Actual ASR", script: "My genuine transcript", provenance };
  f.store.upsertScript({ ...f.store.currentFactory().scripts[0], versions: [stored] });
  await f.pick("s", { ...stored, provenance: undefined });
  assert.deepEqual(f.store.currentFactory().scripts[0].recordingProvenance, provenance);
  assert.equal(f.store.currentFactory().scripts[0].adoptedAiDraft, undefined);
  assert.equal(calls, 1, "A forged caller cannot make actual ASR enter AI pick learning");
});

test("P2.4 account change during acknowledgement preserves the current choice", async t => {
  const f = await fixture(t); let release;
  f.api.nexcutStyleLearning = async (_name, command) => new Promise(resolve => { release = () => resolve({ ...empty(), pickSignals: [{ ...command.input, at }] }); });
  const pending = f.pick("s", version); while (!release) await new Promise(resolve => setImmediate(resolve));
  const scope = await f.load("/src/features/content-factory/profileScope.ts"); scope.setProfileScope("other", "profile", "profile");
  release(); await assert.rejects(pending, /changed/); assert.equal(f.store.currentFactory().scripts[0].body, before);
});
