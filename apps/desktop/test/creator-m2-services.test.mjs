import assert from "node:assert/strict";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";
const scope = { accountId: "account", sessionId: "chat" };
const proposal = { presenterJobId: "presenter", title: "My Work", durationSeconds: 20, sourceMessageId: "proposal" };
const message = data => ({ id: "proposal", role: "assistant", status: "complete", content: "```nexcut-edit\n" + JSON.stringify(data) + "\n```" });
async function setup(t) {
  const f = await contentFactorySsr(t);
  f.api.nexcutAccountStatus = async () => ({ loggedIn: true, user: { id: "account" } });
  f.useAppStore.setState({ sessions: [{ id: "chat", source: "desktop" }] });
  await f.store.ensureFactoryLoaded();
  const chat = await f.load("/src/features/creator/chatEdit.ts");
  const options = await f.load("/src/features/autoedit/EditOptions.tsx");
  return { ...f, chat, options, choices: { ...options.DEFAULT_EDIT_CHOICES, preset: "preset" } };
}
function network(t, f, { uncertain = false, status = "completed" } = {}) {
  const before = globalThis.fetch, calls = [];
  globalThis.fetch = async (url, init = {}) => {
    const path = new URL(url).pathname, method = init.method ?? "GET";
    calls.push({ path, method, body: init.body ? JSON.parse(init.body) : null });
    if (path.endsWith("/presenter/jobs/presenter")) return Response.json({ ok: true, data: { jobId: "presenter", status, videoUrl: "https://fixture.invalid/presenter.mp4" } });
    if (path === "/api/uploads/from-url") return Response.json({ upload: "upload" });
    if (path === "/api/presets") return Response.json([{ id: "preset" }]);
    if (path === "/api/jobs") {
      assert.ok(f.store.currentFactory().projects[0].editProposalKey, "admission is persisted before submission");
      if (uncertain) throw new TypeError("Controlled unknown result");
      return Response.json({ id: "edit", title: "Cut", status: "queued" });
    }
    if (path === "/api/jobs/local") return Response.json({ id: "local", status: "done", video: "/files/productions/local/final.mp4" });
    assert.fail(`Unexpected request ${method} ${path}`);
  };
  t.after(() => { globalThis.fetch = before; }); return calls;
}
test("chat edit accepts one completed strict proposal and rejects paths, partial/error and duplicate blocks", async t => {
  const { chat } = await setup(t);
  const data = { presenterJobId: "presenter", title: "Work", durationSeconds: 20 };
  assert.equal(chat.parseEditProposal(message(data)).presenterJobId, "presenter");
  for (const value of [{ ...data, videoUrl: "https://untrusted.invalid" }, { ...data, presenterJobId: "../private" }, { ...data, durationSeconds: 0 }, { ...data, durationSeconds: "20" }, { ...data, title: "" }]) assert.equal(chat.parseEditProposal(message(value)), null);
  for (const patch of [{ status: "streaming" }, { role: "user" }, { error: {} }, { outputTruncated: true }, { content: message(data).content + "\n" + message(data).content }]) assert.equal(chat.parseEditProposal({ ...message(data), ...patch }), null);
});
test("explicit chat confirmation shares options and submits once across concurrent clicks and restart", async t => {
  const f = await setup(t), calls = network(t, f);
  assert.equal(f.store.currentFactory().projects.length, 0);
  const first = f.chat.submitChatEdit(scope, proposal, f.choices, () => true);
  assert.equal(first, f.chat.submitChatEdit(scope, proposal, f.choices, () => true));
  const id = await first;
  assert.equal(f.store.currentFactory().projects.length, 1);
  assert.equal(f.store.currentFactory().projects[0].editJobId, "edit");
  const body = calls.find(call => call.path === "/api/jobs").body;
  for (const [key, value] of Object.entries(f.options.editRequest(f.choices))) assert.deepEqual(body[key], value);
  f.store.resetFactoryForTests(structuredClone(f.store.currentFactory()));
  assert.equal(await f.chat.submitChatEdit(scope, proposal, f.choices, () => true), id);
  assert.equal(calls.filter(call => call.path === "/api/jobs").length, 1);
});
test("unknown chat submission persists admission and never replays; stale or unfinished input never submits", async t => {
  const f = await setup(t), calls = network(t, f, { uncertain: true });
  await assert.rejects(f.chat.submitChatEdit(scope, proposal, f.choices, () => false));
  assert.equal(calls.length, 0);
  await assert.rejects(f.chat.submitChatEdit(scope, proposal, f.choices, () => true));
  const project = f.store.currentFactory().projects[0]; assert.ok(project.editProposalKey); assert.equal(project.editJobId, undefined);
  await f.chat.submitChatEdit(scope, proposal, f.choices, () => true);
  assert.equal(calls.filter(call => call.path === "/api/jobs").length, 1);
});
test("unfinished presenter is not handed off and local task saving is explicit, account scoped and deduplicated", async t => {
  const f = await setup(t), calls = network(t, f, { status: "processing" });
  await assert.rejects(f.chat.submitChatEdit(scope, proposal, f.choices, () => true));
  assert.equal(calls.some(call => call.method === "POST"), false);
  const artifacts = await f.load("/src/features/creator/workArtifacts.ts");
  const artifact = { kind: "edit", title: "Cut", jobId: "local", sourceMessageId: "edit:local", index: 0 };
  const source = { accountId: "account", source: "edit-page" };
  const id = await artifacts.saveWorkArtifact(source, artifact, () => true);
  assert.equal(await artifacts.saveWorkArtifact(source, artifact, () => true), id);
  assert.equal(f.store.currentFactory().projects[0].editJobId, "local");
  assert.equal(calls.some(call => call.method === "POST"), false);
  f.api.nexcutAccountStatus = async () => ({ loggedIn: true, user: { id: "other" } });
  await assert.rejects(artifacts.saveWorkArtifact(source, artifact, () => true));
});
test("quotes reject absent, disabled, nonfinite and malformed pricing instead of inventing zero", async t => {
  const f = await setup(t), quotes = await f.load("/src/features/creator/useConfiguredQuote.ts");
  assert.equal(quotes.validQuote({ totalCredits: 3, estimateOnly: true, sufficient: false }), true);
  for (const data of [null, {}, { totalCredits: NaN, estimateOnly: true }, { totalCredits: Infinity, estimateOnly: true }, { totalCredits: -1, estimateOnly: true }, { totalCredits: 3 }, { totalCredits: 3, estimateOnly: true, available: false }, { totalCredits: 3, estimateOnly: true, sufficient: "yes" }]) assert.equal(quotes.validQuote(data), false);
});

test("proposal history keeps A and B admissions across reload without replaying either", async t => {
  const f = await setup(t), calls = network(t, f);
  await f.chat.submitChatEdit(scope, proposal, f.choices, () => true);
  const second = { ...proposal, sourceMessageId: "second-proposal" };
  await f.chat.submitChatEdit(scope, second, f.choices, () => true);
  await f.chat.submitChatEdit(scope, proposal, f.choices, () => true);
  f.store.resetFactoryForTests(structuredClone(f.store.currentFactory()));
  await f.chat.submitChatEdit(scope, proposal, f.choices, () => true);
  await f.chat.submitChatEdit(scope, second, f.choices, () => true);
  assert.equal(calls.filter(call => call.path === "/api/jobs").length, 2);
  assert.equal(f.store.currentFactory().projects[0].editProposalKeys.length, 2);
});
test("artifact import rejects foreign calendar ownership and never inherits old auto-edit consent", async t => {
  const f = await setup(t), calls = network(t, f);
  const artifacts = await f.load("/src/features/creator/workArtifacts.ts"), flows = await f.load("/src/features/content-factory/flows.ts");
  f.store.upsertProject({ id: "foreign", title: "Foreign", createdAt: "now", calendarAccountId: "other" });
  await f.store.flushFactory(); const before = JSON.stringify(f.store.currentFactory());
  const artifact = { kind: "presenter", title: "New presenter", jobId: "presenter", sourceMessageId: "reply", index: 0 };
  await assert.rejects(artifacts.saveWorkArtifact(scope, artifact, () => true, "foreign"));
  assert.equal(JSON.stringify(f.store.currentFactory()), before);
  f.store.upsertProject({ id: "target", title: "Existing", createdAt: "now", presenterJobId: "old", editChoices: f.choices });
  await artifacts.saveWorkArtifact(scope, artifact, () => true, "target");
  const target = f.store.currentFactory().projects.find(item => item.id === "target");
  assert.equal(target.editChoices, undefined); assert.equal(target.autoEdit, false);
  await flows.autoSendToEdit(target, "https://fixture.invalid/new.mp4");
  assert.equal(calls.some(call => call.method === "POST"), false);
});
