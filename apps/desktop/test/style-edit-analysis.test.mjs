import assert from "node:assert/strict";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";
const empty = () => ({ version: 1, adjustments: [], corpus: [], editSignals: [], acknowledgedProjects: [], lastDistilledAt: null, distilledCorpusIds: [], candidate: null, versions: [] });
const final = { projectId: "work", platform: "douyin", source: "ai", title: "Work", aiDraft: "A".repeat(100), text: "A".repeat(60) + "B".repeat(40) };

test("accepted edits admit one background analysis under concurrent refresh and never replay persisted admission", async t => {
  const f = await contentFactorySsr(t), service = await f.load("/src/features/content-factory/styleEditAnalysis.ts");
  const commands = []; let persisted = empty(), creates = 0, prompts = 0;
  f.useAppStore.setState({ workspace: { path: "/work" }, activeSessionId: "visible", runningSessions: {}, draftConfiguration: { providerId: "p", modelId: "m" }, providers: [{ id: "p", enabled: true, models: [{ id: "m", enabled: true }] }], providerModels: {}, recentModels: [], settings: {} });
  f.api.nexcutAccountStatus = async () => ({ loggedIn: true, user: { id: "owner" } });
  f.api.createSession = async () => { creates++; return { session: { id: "analysis" } }; };
  f.api.nexcutStyleLearning = async (_name, command) => { if (command) { commands.push(command); persisted = { ...persisted, editAnalyses: [command.input] }; } return persisted; };
  f.api.prompt = async request => { prompts++; assert.equal(commands[0].input.status, "submitted"); assert.match(request.content, /observations, not adopted rules/); return { accepted: true }; };
  await Promise.all([service.startStyleEditAnalysis("voice", empty(), final, "owner", () => true), service.startStyleEditAnalysis("voice", empty(), final, "owner", () => true)]);
  assert.equal(creates, 1); assert.equal(prompts, 1);
  await service.startStyleEditAnalysis("voice", empty(), final, "owner", () => true);
  assert.equal(creates, 1); assert.equal(prompts, 1, "stale snapshot cannot replay durable admission");
  await assert.rejects(service.startStyleEditAnalysis("other", empty(), { ...final, projectId: "other" }, "wrong-owner", () => true), /context changed/);
});
test("edit analysis collects observations only, and ignores foreign sessions and incomplete responses", async t => {
  const f = await contentFactorySsr(t), service = await f.load("/src/features/content-factory/styleEditAnalysis.ts");
  const calls = [], job = { projectId: "work", platform: "douyin", sessionId: "analysis", accountId: "owner", workspacePath: "/work", startedAt: "2026-12-01", status: "submitted" };
  f.useAppStore.setState({ runningSessions: {} });
  const message = { id: "answer", role: "assistant", status: "complete", content: '```nexcut-style\n' + JSON.stringify({ rule: "State the result first", kind: "structure" }) + '\n```' };
  let session = { id: "analysis", projectPath: "/work", messages: [message] };
  f.api.getSession = async () => ({ session }); f.api.nexcutStyleLearning = async (_name, command) => { calls.push(command); return empty(); };
  await service.collectStyleEditAnalyses("voice", { ...empty(), editAnalyses: [job] }, "other", () => true); assert.equal(calls.length, 0);
  session = { ...session, projectPath: "/foreign" };
  await service.collectStyleEditAnalyses("voice", { ...empty(), editAnalyses: [job] }, "owner", () => true); assert.equal(calls.length, 0);
  session = { ...session, projectPath: "/work", messages: [{ ...message, status: "streaming" }] };
  await service.collectStyleEditAnalyses("voice", { ...empty(), editAnalyses: [job] }, "owner", () => true); assert.equal(calls.length, 0);
  session.messages = [message];
  await service.collectStyleEditAnalyses("voice", { ...empty(), editAnalyses: [job] }, "owner", () => true);
  assert.deepEqual(calls.map(call => call.action), ["propose-adjustment", "edit-analysis-state"]);
  assert.equal(calls[0].input.source, "edit-diff"); assert.equal(calls[0].input.refId, "work"); assert.equal(calls[1].input.status, "completed");
});
