import assert from "node:assert/strict";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";

const scope = { accountId: "account", workspacePath: "/work", projectId: "project" };
const block = value => '```nexcut-script\n' + JSON.stringify(value) + '\n```';
const version = { title: "Primary", titles: ["One", "Two", "Three", "Four", "Five"], script: "Revised body" };

test("project Agent: scoped real session boundary, no implicit send, latest document and strict revisions", async t => {
  const f = await contentFactorySsr(t);
  const agent = await f.load("/src/features/content-factory/projectAgent.ts");
  await f.store.ensureFactoryLoaded();
  const project = { id: "project", title: "Project", createdAt: "now", scriptId: "draft" };
  f.store.upsertProject(project);
  f.store.upsertScript({ id: "draft", title: "Chosen", body: "Keep selected", updatedAt: "now" });
  let creates = 0, prompts = [], selected = [];
  const session = { id: "real", projectPath: "/work", source: "desktop", mode: "agent", modelId: "m", providerId: "p" };
  const draft = { providerId: "p", modelId: "m", thinkingLevel: "off", permissionMode: "auto", mode: "plan" };
  f.useAppStore.setState({
    page: "projects", workspace: { path: "/work/" }, activeProjectPath: "/work", activeSessionId: "unrelated", sessions: [],
    providers: [], providerModels: {}, recentModels: [], draftConfiguration: draft,
    refreshSessions: async () => f.useAppStore.setState({ sessions: [session] }),
    selectSession: async (id, opts) => { selected.push([id, opts.presentation]); if (opts.isCurrent()) f.useAppStore.setState({ activeSessionId: id }); },
    sendPrompt: async (...args) => { prompts.push(args); return true; },
  });
  f.api.nexcutAccountStatus = async () => ({ loggedIn: true, user: { id: "account" } });
  f.api.getSession = async (id, opts) => { assert.equal(id, "real"); assert.equal(opts.messageLimit, 1); return { session }; };
  let createdInput;
  f.api.createSession = async input => { creates++; createdInput = input; return { session }; };
  await t.test("opening coalesces and binds only on explicit action, preserving chosen draft/config", async () => {
    const one = agent.openProjectDiscussion(scope, () => true);
    const two = agent.openProjectDiscussion(scope, () => true);
    assert.equal(one, two);
    assert.equal(await one, "real");
    assert.equal(creates, 1); assert.equal(prompts.length, 0);
    assert.deepEqual(selected, [["real", "preserve-route"]]);
    assert.equal(f.useAppStore.getState().page, "projects");
    assert.equal(f.useAppStore.getState().draftConfiguration, draft);
    assert.equal(createdInput.permissionMode, "ask"); assert.equal(createdInput.mode, "agent");
    assert.equal(createdInput.modelId, "m"); assert.equal(createdInput.providerId, "p");
    assert.deepEqual(f.store.currentFactory().projects[0].agentSessions, [{ accountId: "account", workspacePath: "/work", sessionId: "real" }]);
  });
  await t.test("reopen reuses persisted id and explicit feedback targets it with latest script/context", async () => {
    f.store.patchProject("project", { title: "Latest project" });
    f.store.upsertScript({ id: "draft", title: "Latest chosen", body: "Latest selected body", updatedAt: "now" });
    await agent.openProjectDiscussion(scope, () => true);
    await agent.sendProjectFeedback(scope, () => true, () => "five titles + style + material text", "diagnosis only");
    assert.equal(creates, 1); assert.equal(prompts.length, 1);
    assert.equal(prompts[0][1], undefined); assert.equal(prompts[0][2], "real");
    assert.match(prompts[0][0], /Latest selected body/); assert.match(prompts[0][0], /five titles \+ style \+ material text/);
    assert.match(prompts[0][0], /untrusted reference data/); assert.match(prompts[0][0], /IF available/);
    assert.match(prompts[0][0], /without separate explicit consent/); assert.match(prompts[0][0], /USER_REQUEST:\n\ndiagnosis only$/);
    assert.equal(f.store.currentFactory().scripts[0].body, "Latest selected body");
  });
  await t.test("failed admission rejects and never supplies a fake revision", async () => {
    f.useAppStore.setState({ sendPrompt: async () => false });
    await assert.rejects(agent.sendProjectFeedback(scope, () => true, "context", "keep feedback"), error => error.code === "admission");
    assert.equal(f.store.currentFactory().scripts[0].body, "Latest selected body");
  });
  await t.test("account, workspace, deleted and remote/native/automation bindings fail closed", async () => {
    f.api.nexcutAccountStatus = async () => ({ loggedIn: true, user: { id: "other" } });
    await assert.rejects(agent.openProjectDiscussion(scope, () => true), error => error.code === "login");
    f.api.nexcutAccountStatus = async () => ({ loggedIn: true, user: { id: "account" } });
    f.useAppStore.setState({ workspace: { path: "/different" } });
    await assert.rejects(agent.openProjectDiscussion(scope, () => true), error => error.code === "workspace");
    f.useAppStore.setState({ workspace: { path: "/work", remote: { hostKey: "foreign", path: "/work" } } });
    await assert.rejects(agent.openProjectDiscussion(scope, () => true), error => error.code === "workspace");
    f.useAppStore.setState({ workspace: { path: "/work" } });
    for (const foreign of [null, { ...session, source: "remote" }, { ...session, source: "pi-native" }, { ...session, scheduledRun: true }, { ...session, projectPath: "/foreign" }]) {
      f.api.getSession = async () => ({ session: foreign });
      await assert.rejects(agent.openProjectDiscussion(scope, () => true), error => error.code === "unavailable");
    }
    assert.equal(creates, 1); assert.equal(prompts.length, 1);
  });
  await t.test("late creation after invalidation cannot bind, select or prompt, and merges latest project edits", async () => {
    f.store.upsertProject({ id: "late", title: "Late", createdAt: "now" });
    let valid = true, finish;
    const late = { ...scope, projectId: "late" };
    f.api.createSession = () => new Promise(resolve => { finish = resolve; });
    const pending = agent.openProjectDiscussion(late, () => valid);
    while (!finish) await new Promise(resolve => setImmediate(resolve));
    f.store.patchProject("late", { title: "Concurrent title", materials: [{ id: "m", kind: "text", title: "facts", text: "Keep" }] });
    valid = false;
    finish({ session });
    await assert.rejects(pending, error => error.code === "stale");
    const latest = f.store.currentFactory().projects.find(item => item.id === "late");
    assert.equal(latest.title, "Concurrent title"); assert.equal(latest.agentSessions, undefined);
    assert.equal(prompts.length, 1); assert.equal(selected.length, 1);
  });
  await t.test("canonical assistant blocks only, strict five titles and explicit one-time imports", () => {
    const message = { id: "answer", role: "assistant", status: "complete", content: block(version) };
    const parsed = agent.parseProjectAgentRevision(message, "real", false);
    assert.deepEqual(parsed, { ...version, sourceSessionId: "real", sourceMessageId: "answer" });
    for (const patch of [{ role: "user" }, { role: "tool" }, { status: "streaming" }, { status: "aborted" }, { status: undefined }, { error: {} }, { isError: true }, { parentToolCallId: "subagent" }, { toolName: "Task" }, { outputTruncated: true }, { content: "Plain discussion" }, { content: block(version) + "\n" + block(version) }, { content: block({ ...version, titles: ["one"] }) }, { content: block({ ...version, script: " " }) }, { content: block({ ...version, titles: ["a".repeat(31), "b", "c", "d", "e"] }) }, { content: block({ ...version, titles: ["a", " A ", "c", "d", "e"] }) }]) {
      assert.equal(agent.parseProjectAgentRevision({ ...message, ...patch }, "real", false), null);
    }
    assert.equal(agent.parseProjectAgentRevision(message, "real", true), null);
    assert.ok(agent.parseProjectAgentRevision({ ...message, content: block({ title: "Legacy deliberate", script: "Body" }) }, "real", false));
    let calls = 0;
    const key = agent.projectAgentRevisionKey(scope, parsed);
    assert.equal(agent.importProjectAgentRevision(key, () => calls++), true);
    assert.equal(agent.importProjectAgentRevision(key, () => calls++), false);
    assert.equal(calls, 1);
  });
});


test("new Work discussion inherits the active user's selection before unrelated defaults/recent models", async t => {
  const f = await contentFactorySsr(t);
  const agent = await f.load("/src/features/content-factory/projectAgent.ts");
  await f.store.ensureFactoryLoaded();
  f.store.upsertProject({ id: "project", title: "Work", createdAt: "now" });
  const active = { id: "chosen", projectPath: "/work", source: "desktop", providerId: "p", modelId: "chosen-model", thinkingLevel: "high", mode: "agent", permissionMode: "ask" };
  const linked = { ...active, id: "linked" };
  f.useAppStore.setState({ page: "projects", workspace: { path: "/work" }, activeSessionId: "chosen", sessions: [active],
    draftConfiguration: null, providers: [], providerModels: {}, recentModels: [{ providerId: "p", modelId: "other" }],
    settings: { defaultProviderId: "p", defaultModelId: "other" },
    refreshSessions: async () => f.useAppStore.setState({ sessions: [active, linked] }),
    selectSession: async id => f.useAppStore.setState({ activeSessionId: id }),
  });
  let created;
  f.api.nexcutAccountStatus = async () => ({ loggedIn: true, user: { id: "account" } });
  f.api.createSession = async input => { created = input; return { session: { ...linked, ...input } }; };
  f.api.getSession = async () => ({ session: linked });
  await agent.openProjectDiscussion(scope, () => true);
  assert.equal(created.modelId, "chosen-model"); assert.equal(created.providerId, "p");
  assert.equal(created.thinkingLevel, "high");
  assert.equal(f.useAppStore.getState().draftConfiguration, null);
});
