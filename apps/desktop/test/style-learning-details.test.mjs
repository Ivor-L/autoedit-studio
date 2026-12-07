import assert from "node:assert/strict";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";
const empty = () => ({ version: 1, adjustments: [], corpus: [], editSignals: [], acknowledgedProjects: [], lastDistilledAt: null, distilledCorpusIds: [], candidate: null, versions: [] });
const profile = Object.fromEntries(["languageDna", "structurePatterns", "cognitiveFramework", "materialStrategy", "visualStyleGuide", "writingDna"].map(key => [key, key + " prose"]));
const fresh = () => ({ ...empty(), corpus: Array.from({ length: 5 }, (_, n) => ({ id: "c" + n, file: "sample-" + n, source: "own-script", weight: 3, createdAt: "2026-12-01" })) });
async function background(t, costs = true) {
  const f = await contentFactorySsr(t), service = await f.load("/src/features/content-factory/styleRedistillation.ts");
  f.useAppStore.setState({ workspace: { path: "/work" }, runningSessions: {}, settings: {}, draftConfiguration: { providerId: "p", modelId: "expensive" }, recentModels: [], providers: [{ id: "p", enabled: true, authKind: "none", models: [{ id: "expensive" }, { id: "cheap" }, { id: "image" }] }], providerModels: { p: [
    { providerId: "p", modelId: "expensive", capabilities: ["text"], toolCall: true, ...(costs ? { cost: { input: 10, output: 50 } } : {}) },
    { providerId: "p", modelId: "cheap", capabilities: ["text"], toolCall: true, ...(costs ? { cost: { input: 0.1, output: 0.2 } } : {}) },
    { providerId: "p", modelId: "image", modalities: { output: ["image"] }, cost: { input: 0, output: 0 } },
  ] } });
  f.api.nexcutAccountStatus = async () => ({ loggedIn: true, user: { id: "owner" } });
  return { ...f, service };
}
test("P2.5 background selects lowest known cost configured text model, not active premium or image", async t => {
  const f = await background(t), calls = []; let stored = fresh();
  f.api.createSession = async input => { calls.push(input); return { session: { id: "bg" } }; };
  f.api.nexcutStyleLearning = async (_name, command) => { if (command) stored = { ...stored, redistillation: command.input }; return stored; };
  f.api.prompt = async () => ({ accepted: true });
  await f.service.startStyleRedistillation("voice", profile, stored, "owner", () => true);
  assert.equal(calls[0].modelId, "cheap"); assert.equal(calls[0].providerId, "p");
});
test("P2.5 unknown prices cannot silently admit a premium background model", async t => {
  const f = await background(t, false); let creates = 0;
  f.api.nexcutStyleLearning = async () => fresh(); f.api.createSession = async () => { creates++; return { session: { id: "bg" } }; }; f.api.prompt = async () => ({ accepted: true });
  await assert.rejects(f.service.startStyleRedistillation("voice", profile, fresh(), "owner", () => true), /known.*cost|priced.*model/i); assert.equal(creates, 0);
});
test("P2.5 kept injection ranks matching format before generic and other genres, scope unchanged", async t => {
  const f = await contentFactorySsr(t), shared = await f.load("/@fs" + new URL("../../../packages/shared/src/nexcut-style-learning.ts", import.meta.url).pathname);
  const row = (id, rule, updatedAt) => ({ id, rule, kind: "structure", stage: "kept", scope: "all", updatedAt });
  const state = { ...empty(), adjustments: [row("other", "Long-form article: begin with a table of contents", "2026-12-03"), row("generic", "Use concrete evidence", "2026-12-02"), row("spoken", "Spoken script: keep sentences easy to say", "2026-12-01"), { ...row("foreign", "Spoken script", "2026-12-04"), scope: { profileId: "other" } }] };
  assert.deepEqual(shared.activeStyleAdjustments(state, "profile", "短视频口播逐字稿").map(row => row.id), ["spoken", "generic", "other"]);
});
test("P2.5 PROJECT_DATA includes actual historical raw texts, not just metadata", async t => {
  const f = await contentFactorySsr(t), service = await f.load("/src/features/content-factory/projectContext.ts"); const commands = [];
  f.api.readNexcutStyle = async () => ({ profile });
  f.api.nexcutStyleLearning = async (_name, command) => { commands.push(command?.action ?? "read"); return { ...empty(), sampleTexts: [{ id: "historical", source: "legacy-style-sample", text: "Actual raw author's text" }] }; };
  const context = await service.loadProjectContext({ id: "w" }, { styleName: "voice" }, "{}", () => true);
  assert.ok(commands.includes("read-samples")); assert.equal(context.style.samples[0].text, "Actual raw author's text"); assert.equal(context.style.samples[0].source, "legacy-style-sample"); assert.deepEqual(context.style.corpus, []);
});
test("P2.5 raw errors, malformed and stale reads fail visibly instead of fabricating calibration", async t => {
  const f = await contentFactorySsr(t), service = await f.load("/src/features/content-factory/projectContext.ts"); f.api.readNexcutStyle = async () => ({ profile });
  for (const failure of [new Error("402 unavailable"), new Error("Controlled timeout"), { ...empty(), sampleTexts: [{ id: "bad", source: "invented", text: 4 }] }]) {
    f.api.nexcutStyleLearning = async () => { if (failure instanceof Error) throw failure; return failure; };
    await assert.rejects(service.loadProjectContext({ id: "w" }, { styleName: "voice" }, "{}", () => true));
  }
  let current = true; f.api.nexcutStyleLearning = async () => { current = false; return empty(); };
  await assert.rejects(service.loadProjectContext({ id: "w" }, { styleName: "voice" }, "{}", () => current), /changed/);
});

test("P2.5 adoption confirms kept and validates exact acknowledgement, not just a successful call", async t => {
  const f = await contentFactorySsr(t), { adoptStyleRule } = await f.load("/src/features/content-factory/styleRuleAdoption.ts");
  const proposal = { id: "answer:0", rule: "Use concrete examples", kind: "structure" }; let stored = empty(); const commands = [];
  f.api.nexcutAccountStatus = async () => ({ loggedIn: true, user: { id: "owner" } });
  f.api.nexcutStyleLearning = async (_name, command) => { commands.push(command); if (command.action === "propose-adjustment") stored = { ...stored, adjustments: [{ ...command.input, id: "rule", stage: "observed", evidence: [{ refId: command.input.refId, platform: "" }] }] }; else stored = { ...stored, adjustments: stored.adjustments.map(row => ({ ...row, stage: command.stage })) }; return stored; };
  const result = await adoptStyleRule("voice", proposal, () => true); assert.equal(result.adjustments[0].stage, "kept");
  assert.deepEqual(commands.map(command => command.action), ["propose-adjustment", "set-adjustment"]); assert.equal(commands[1].confirmed, true);
});
test("P2.5 adoption rejects 402, timeout, malformed, late account and unmount; explicit retry preserves identity", async t => {
  const f = await contentFactorySsr(t), { adoptStyleRule } = await f.load("/src/features/content-factory/styleRuleAdoption.ts");
  const proposal = { id: "answer:0", rule: "Use concrete examples", kind: "structure" }; let owner = "owner", current = true, calls = 0; const ids = [];
  f.api.nexcutAccountStatus = async () => ({ loggedIn: true, user: { id: owner } });
  for (const failure of [new Error("402 insufficient"), new Error("Timeout"), empty(), { ...empty(), adjustments: "bad" }]) {
    f.api.nexcutStyleLearning = async (_name, command) => { ids.push(command.input.refId); if (failure instanceof Error) throw failure; return failure; };
    await assert.rejects(adoptStyleRule("voice", proposal, () => current));
  }
  for (const mutate of [() => { owner = "other"; }, () => { current = false; }]) {
    owner = "owner"; current = true; calls = 0;
    f.api.nexcutStyleLearning = async (_name, command) => { calls++; mutate(); return { ...empty(), adjustments: [{ ...command.input, id: "rule", stage: "observed", evidence: [{ refId: command.input.refId, platform: "" }] }] }; };
    await assert.rejects(adoptStyleRule("voice", proposal, () => current), /changed/); assert.equal(calls, 1);
  }
  owner = "owner"; current = true;
  f.api.nexcutStyleLearning = async (_name, command) => { if (command.action === "propose-adjustment") { ids.push(command.input.refId); return { ...empty(), adjustments: [{ ...command.input, id: "rule", stage: "observed", evidence: [{ refId: command.input.refId, platform: "" }] }] }; } return empty(); };
  await assert.rejects(adoptStyleRule("voice", proposal, () => current), /confirmation/); assert.equal(new Set(ids).size, 1);
});
test("P2.5 uncertain background admission is durable, false acceptance is failed and new corpus permits explicit next admission", async t => {
  const f = await background(t); let stored = fresh(), prompts = 0, creates = 0;
  f.api.createSession = async () => ({ session: { id: "bg-" + ++creates } });
  f.api.nexcutStyleLearning = async (_name, command) => { if (command) stored = { ...stored, redistillation: command.input }; return stored; };
  f.api.prompt = async () => { prompts++; throw Error("Controlled response timeout"); };
  await assert.rejects(f.service.startStyleRedistillation("voice", profile, stored, "owner", () => true), /timeout/);
  assert.equal(stored.redistillation.status, "submitted");
  await f.service.startStyleRedistillation("voice", profile, stored, "owner", () => true); assert.equal(prompts, 1); assert.equal(creates, 1);
  stored = { ...stored, corpus: [...stored.corpus, { ...stored.corpus[0], id: "new-sample" }] };
  f.api.prompt = async () => { prompts++; return { accepted: false }; };
  await f.service.startStyleRedistillation("voice", profile, stored, "owner", () => true); assert.equal(stored.redistillation.status, "failed"); assert.equal(prompts, 2);
});

test("P2.5 Work prompt carries actual raw calibration data and missing-raw fallback", async t => {
  const f = await contentFactorySsr(t), agent = await f.load("/src/features/content-factory/projectAgent.ts");
  const context = { profile: null, style: { name: "voice", dna: profile, corpus: [], samples: [{ id: "raw-legacy", source: "legacy-style-sample", text: "A genuine historical paragraph." }] }, styleRules: [], work: {} };
  const prompt = agent.projectAgentPrompt({ id: "w", title: "Evidence" }, undefined, context, "Write a script");
  const json = prompt.split("PROJECT_DATA (JSON):\n\n")[1].split("\n\nEND_PROJECT_DATA")[0];
  assert.equal(JSON.parse(json).style.samples[0].text, context.style.samples[0].text);
  assert.match(prompt, /nexcut\.writing-dna\/lieflat-less-ai-tone/);
});
test("P2.5 format ranking retains explicit avoid priority across the 20-rule cap", async t => {
  const f = await contentFactorySsr(t), shared = await f.load("/@fs" + new URL("../../../packages/shared/src/nexcut-style-learning.ts", import.meta.url).pathname);
  const state = { ...empty(), adjustments: [...Array.from({ length: 22 }, (_, n) => ({ id: "r"+n, kind: "structure", rule: "Spoken script structure", stage: "kept", scope: "all", updatedAt: "2026-12-03" })), { id: "avoid", kind: "avoid", rule: "Never promise investment returns", stage: "kept", scope: "all", updatedAt: "2020-01-01" }] };
  const result = shared.activeStyleAdjustments(state, "profile", "spoken script"); assert.equal(result.length, 20); assert.equal(result[0].id, "avoid");
});

test("P2.5 background 402 and malformed acknowledgement retain admission and never auto replay", async t => {
  for (const response of [new Error("402 insufficient credits"), null]) {
    const f = await background(t); let stored = fresh(), calls = 0;
    f.api.createSession = async () => ({ session: { id: "bg" } });
    f.api.nexcutStyleLearning = async (_name, command) => { if (command) stored = { ...stored, redistillation: command.input }; return stored; };
    f.api.prompt = async () => { calls++; if (response instanceof Error) throw response; return response; };
    await assert.rejects(f.service.startStyleRedistillation("voice", profile, stored, "owner", () => true));
    assert.equal(stored.redistillation.status, "submitted");
    await f.service.startStyleRedistillation("voice", profile, stored, "owner", () => true); assert.equal(calls, 1);
  }
});

test("P2.5 explicit adoption reuses original rule provenance when this proposal added genuine evidence", async t => {
  const f = await contentFactorySsr(t), { adoptStyleRule } = await f.load("/src/features/content-factory/styleRuleAdoption.ts");
  const proposal = { id: "answer:0", rule: "Use concrete examples", kind: "structure" }; let stored = { ...empty(), adjustments: [{ id: "existing", rule: proposal.rule, kind: proposal.kind, source: "edit-diff", scope: "all", stage: "observed", evidence: [] }] };
  f.api.nexcutAccountStatus = async () => ({ loggedIn: true, user: { id: "owner" } });
  f.api.nexcutStyleLearning = async (_name, command) => { const row = stored.adjustments[0]; if (command.action === "propose-adjustment") row.evidence.push({ refId: command.input.refId, platform: "" }); else row.stage = "kept"; return structuredClone(stored); };
  const result = await adoptStyleRule("voice", proposal, () => true); assert.equal(result.adjustments[0].stage, "kept"); assert.equal(result.adjustments[0].source, "edit-diff");
});
