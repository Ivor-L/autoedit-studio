import assert from "node:assert/strict";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";
const state = () => ({ version: 1, adjustments: [], corpus: Array.from({ length: 5 }, (_, n) => ({ id: "sample-"+n, projectId: "work-"+n, source: "own-script", file: "sample-"+n, weight: 3, editRatio: null, createdAt: "2026-11-20" })), editSignals: [], acknowledgedProjects: [], lastDistilledAt: null, distilledCorpusIds: [], candidate: null, versions: [] });
const profile = Object.fromEntries(["languageDna", "structurePatterns", "cognitiveFramework", "materialStrategy", "visualStyleGuide", "writingDna"].map(key => [key, key + " prose"]));

test("idle style distillation persists admission before one background prompt without selecting or overwriting the DNA", async t => {
  const f = await contentFactorySsr(t); const service = await f.load("/src/features/content-factory/styleRedistillation.ts");
  const calls = []; let selected = 0;
  f.useAppStore.setState({ workspace: { path: "/work" }, activeSessionId: "visible-chat", runningSessions: {}, draftConfiguration: { providerId: "p", modelId: "m" }, providers: [{ id: "p", enabled: true, models: [{ id: "m", enabled: true }] }], providerModels: { p: [{ providerId: "p", modelId: "m", capabilities: ["text"], cost: { input: 0.1, output: 0.2 } }] }, recentModels: [], settings: {}, selectSession: async () => selected++ });
  f.api.nexcutAccountStatus = async () => ({ loggedIn: true, user: { id: "owner" } });
  f.api.createSession = async () => ({ session: { id: "background" } });
  let persisted = state();
  f.api.nexcutStyleLearning = async (_name, command) => { if (command) { calls.push(command); persisted = { ...persisted, redistillation: command.input }; } return persisted; };
  f.api.prompt = async request => { calls.push(request); return { accepted: true, turnId: "turn" }; };
  await Promise.all([service.startStyleRedistillation("voice", profile, state(), "owner", () => true), service.startStyleRedistillation("voice", profile, state(), "owner", () => true)]);
  assert.equal(calls[0].action, "redistillation-state"); assert.equal(calls[0].input.status, "submitted");
  assert.equal(calls[1].sessionId, "background"); assert.match(calls[1].content, /Do not overwrite/); assert.equal(selected, 0);
  const accepted = { ...state(), redistillation: calls[0].input };
  await service.startStyleRedistillation("voice", profile, accepted, "owner", () => true); assert.equal(calls.length, 2, "same corpus never replays uncertain admission");
});
test("finished background DNA is collected as candidate only; wrong accounts and incomplete output are ignored", async t => {
  const f = await contentFactorySsr(t); const service = await f.load("/src/features/content-factory/styleRedistillation.ts"); const calls = [];
  const learning = { ...state(), redistillation: { sessionId: "bg", accountId: "owner", workspacePath: "/work", corpusSignature: "samples", startedAt: "2026-12-01", status: "submitted" } };
  f.useAppStore.setState({ runningSessions: {} });
  f.api.getSession = async () => ({ session: { id: "bg", projectPath: "/work", messages: [{ id: "answer", role: "assistant", status: "complete", content: '```nexcut-style\n'+JSON.stringify({ profile, summary: "voice update", corpusIds: ["sample-0"], conflicts: [] })+'\n```' }] } });
  f.api.nexcutStyleLearning = async (_name, command) => { calls.push(command); return learning; };
  assert.equal(await service.collectStyleRedistillation("voice", learning, "other", () => true), false);
  assert.equal(await service.collectStyleRedistillation("voice", learning, "owner", () => true), true);
  assert.deepEqual(calls.map(item => item.action), ["propose-dna", "redistillation-state"]);
  assert.equal(calls[1].input.status, "completed"); assert.equal(calls.some(item => item.action === "adopt-dna"), false);
});
