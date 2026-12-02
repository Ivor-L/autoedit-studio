import assert from "node:assert/strict";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";
const empty = () => ({ version: 1, adjustments: [], corpus: [], editSignals: [], acknowledgedProjects: [], lastDistilledAt: null, distilledCorpusIds: [], candidate: null, versions: [] });

test("style discussion binds a real current-account/workspace session without prompting, then reuses it", async t => {
  const f = await contentFactorySsr(t); const service = await f.load("/src/features/content-factory/styleDiscussion.ts");
  const session = { id: "style-chat", projectPath: "/work", source: "desktop", mode: "agent" };
  let creates = 0, prompts = 0, binding;
  f.useAppStore.setState({ workspace: { path: "/work" }, page: "styles", sessions: [], activeSessionId: null, providers: [], providerModels: {}, recentModels: [],
    draftConfiguration: {}, refreshSessions: async () => {}, selectSession: async id => f.useAppStore.setState({ activeSessionId: id }), sendPrompt: async () => { prompts++; return true; } });
  f.api.nexcutAccountStatus = async () => ({ loggedIn: true, user: { id: "owner" } });
  f.api.createSession = async input => { creates++; assert.equal(input.permissionMode, "ask"); return { session }; };
  f.api.getSession = async () => ({ session });
  let persisted = empty();
  f.api.nexcutStyleLearning = async (_name, command) => { if (command) { binding = command; persisted = { ...persisted, sessionId: command.sessionId, sessionAccountId: command.accountId, sessionWorkspacePath: command.workspacePath }; } return persisted; };
  assert.equal(await service.openStyleDiscussion("voice", empty(), () => true), "style-chat");
  assert.equal(creates, 1); assert.equal(prompts, 0); assert.equal(binding.accountId, "owner");
  const bound = { ...empty(), sessionId: "style-chat", sessionAccountId: "owner", sessionWorkspacePath: "/work" };
  assert.equal(await service.openStyleDiscussion("voice", empty(), () => true), "style-chat"); assert.equal(creates, 1, "stale panel reads latest persisted binding");
  f.api.getSession = async () => ({ session: { ...session, projectPath: "/elsewhere" } });
  await assert.rejects(service.openStyleDiscussion("voice", bound, () => true), /unavailable/);
  f.api.nexcutAccountStatus = async () => ({ loggedIn: false });
  await assert.rejects(service.openStyleDiscussion("voice", bound, () => true), /Sign in/);
});
test("style proposals are previews from completed assistant-only blocks; malformed or partial text cannot mutate DNA", async t => {
  const f = await contentFactorySsr(t); const { parseStyleProposals, styleDiscussionPrompt } = await f.load("/src/features/content-factory/styleDiscussion.ts");
  const proposal = { rule: "No rhetorical opening", kind: "sentence", example: { before: "Did you know?", after: "Here is the result." } };
  const message = { id: "m1", role: "assistant", status: "complete", content: '```nexcut-style\n' + JSON.stringify(proposal) + '\n```' };
  assert.equal(parseStyleProposals(message).length, 1);
  for (const patch of [{ role: "user" }, { role: "tool" }, { status: "streaming" }, { isError: true }, { toolName: "Task" }, { outputTruncated: true }, { content: '```nexcut-style\n{"rule":"bad","kind":"arbitrary"}\n```' }]) assert.equal(parseStyleProposals({ ...message, ...patch }).length, 0);
  const prompt = styleDiscussionPrompt("voice", undefined, empty(), "Please test two openings");
  assert.match(prompt, /Do not write files/); assert.match(prompt, /AI-only text is not owned corpus/); assert.match(prompt, /STYLE_USER_REQUEST:\n\nPlease test two openings$/);
});
test("accepted finals generate learning inputs, but options alone and untracked AI text do not", async t => {
  const f = await contentFactorySsr(t); const { styleFinalInput } = await f.load("/src/features/content-factory/StyleFeedbackObserver.tsx");
  const { createStyleFinalInput } = await f.load("/src/features/content-factory/styleFinal.ts");
  const project = { id: "p", title: "Work", createdAt: "now" };
  const script = { id: "s", title: "Chosen", body: "Edited final", styleName: "voice", mode: "ai", versions: [{ title: "Chosen", script: "AI draft" }] };
  assert.equal(styleFinalInput(project, script), null);
  assert.equal(styleFinalInput({ ...project, presenterJobId: "j" }, { ...script, versions: [] }), null);
  const result = createStyleFinalInput({ ...project, presenterJobId: "j" }, script);
  assert.equal(result.aiDraft, "AI draft"); assert.equal(result.source, "ai");
  assert.equal(styleFinalInput(project, { ...script, mode: "own" }), null);
  assert.equal(createStyleFinalInput({ ...project, presenterJobId: "j" }, { ...script, mode: "own" }).source, "ai", "editor mode must retain generated provenance");
  assert.equal(createStyleFinalInput({ ...project, presenterJobId: "j" }, { ...script, mode: "own", versions: [] }).source, "own-script");
  assert.equal(createStyleFinalInput({ ...project, presenterJobId: "j", recordedVideo: { upload: "assets/uploads/own.mp4", transcriptJobId: "asr", transcriptImported: true } }, { ...script, mode: "own", recordingProvenance: { kind: "asr", upload: "assets/uploads/own.mp4", jobId: "asr" } }).source, "own-recording");
  const newer = { ...script, mode: "own", body: "Newest generated draft", versions: [{ title: "Chosen", script: "Old very different draft" }, { title: "Chosen", script: "Newest generated draft" }] };
  assert.equal(createStyleFinalInput({ ...project, presenterJobId: "j" }, newer).aiDraft, newer.body, "same-title exact adopted draft wins");
  assert.equal(createStyleFinalInput({ ...project, presenterJobId: "j", recordedVideo: { transcriptImported: true } }, { ...newer, body: "Lightly edited newest", adoptedAiDraft: newer.body }).source, "ai", "unselected transcript cannot erase AI provenance");
});
