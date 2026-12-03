import assert from "node:assert/strict";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";
const started = "2026-12-01T12:00:00Z", now = Date.parse(started);
const request = { id: "write-current", requestedAt: started, durationSeconds: 1, platforms: ["抖音"], beforeMessageIds: ["old"] };
const answer = (id, content, extra = {}) => ({ id, role: "assistant", status: "complete", content, ...extra });
const block = value => "```nexcut-script\n" + JSON.stringify(value) + "\n```";
const good = { requestId: request.id, title: "One", titles: ["One", "Two"], script: "一二三四五" };

test("write recovery: malformed or missing canonical reply gets exactly one durable format repair then failure", async t => {
  const f = await contentFactorySsr(t), agent = await f.load("/src/features/content-factory/projectAgent.ts");
  const recovery = await f.load("/src/features/content-factory/writeRecovery.ts");
  const invalid = ["Which angle do you prefer?", block({ ...good, requestId: undefined }), "```nexcut-script\n{bad json}\n```", block(good) + "\n" + block(good)];
  for (const text of invalid) {
    const messages = [answer("old", text), answer("first", text)];
    const one = recovery.decideWriteRecovery(request, messages, false, now + 1, now);
    assert.equal(one.kind, "repair", text);
    assert.match(recovery.writeFormatFeedback(request.id, true), /nexcut-script.*nexcut-publish/s);
    assert.ok(recovery.writeFormatFeedback(request.id, false).includes(request.id));
    const retried = { ...request, formatRetried: true, formatHandledMessageIds: one.messageIds };
    assert.equal(recovery.decideWriteRecovery(retried, messages, false, now + 2, now).kind, "none", "Rerender/remount never resends the same repair");
    assert.equal(recovery.decideWriteRecovery(retried, [...messages, answer("second", text)], false, now + 3, now).kind, "fail");
  }
  assert.equal(recovery.decideWriteRecovery(request, [answer("old", "old output")], false, now + 1, now).kind, "none");
  assert.equal(recovery.decideWriteRecovery(request, [answer("new", block(good))], false, now + 1, now).kind, "none");
  assert.equal(recovery.decideWriteRecovery(request, [answer("new", "partial", { status: "streaming" })], true, now + 1, now).kind, "none");
  assert.equal(recovery.decideWriteRecovery(request, [answer("new", "aborted", { status: "aborted" })], false, now + 1, now).kind, "fail");
  assert.equal(recovery.decideWriteRecovery({ ...request, status: "failed" }, [answer("new", "bad")], false, now + 1, now).kind, "none");
  assert.equal(agent.decideWriteResult({ writeRequest: { ...request, status: "failed" } }, { ...good, sourceSessionId: "s", sourceMessageId: "late" }, null, true).kind, "ignore");
});

test("write recovery: fifteen minutes without new output fails even a running or output-free session", async t => {
  const f = await contentFactorySsr(t), recovery = await f.load("/src/features/content-factory/writeRecovery.ts");
  for (const running of [true, false]) {
    assert.equal(recovery.decideWriteRecovery(request, [], running, now + 899999, now).kind, "none");
    assert.equal(recovery.decideWriteRecovery(request, [], running, now + 900000, now).kind, "fail");
    assert.equal(recovery.decideWriteRecovery(request, [], running, now + 900000, now + 1000).kind, "none", "Fresh output resets inactivity");
  }
});

test("short title groups retain the body and actual titles with a visible review issue", async t => {
  const f = await contentFactorySsr(t), agent = await f.load("/src/features/content-factory/projectAgent.ts");
  const { applyWriteAnswer } = await f.load("/src/features/content-factory/writeRun.ts");
  const { describeScriptIssue } = await f.load("/src/features/content-factory/scriptCheck.ts");
  const parsed = agent.parseProjectAgentRevision(answer("new", block(good)), "s", false);
  assert.ok(parsed, "A usable body with two titles must not be rejected as malformed");
  const decision = agent.decideWriteResult({ writeRequest: request }, parsed, null, true);
  assert.equal(decision.kind, "adopt", "Only incomplete titles must not block delivery");
  const issue = decision.check.issues.find(x => x.code === "title-count");
  assert.ok(issue); assert.match(describeScriptIssue(issue, true), /2/); assert.match(describeScriptIssue(issue, false), /2/);
  const next = applyWriteAnswer({ version: 1, scripts: [{ id: "s", body: "", title: "Old", titles: ["old"], updatedAt: started }], projects: [{ id: "p", scriptId: "s", title: "Work", createdAt: started, writeRequest: request }] }, "p", parsed, null, decision.check, started);
  assert.equal(next.scripts[0].body, good.script); assert.deepEqual(next.scripts[0].titles, good.titles);
  assert.equal(next.projects[0].writeRequest, undefined); assert.equal(next.projects[0].scriptCheck.ok, false);
});


test("persisted recovery metadata is bounded before reopening a Work", async t => {
  const f = await contentFactorySsr(t);
  const value = f.store.normalizeFactory({ version: 1, scripts: [], projects: [{ id: "p", title: "Work", createdAt: started, writeRequest: { ...request, beforeMessageIds: "corrupt", formatHandledMessageIds: [null, "m", 1], lastOutputAt: "invalid", formatRetried: "yes" } }] });
  const restored = value.projects[0].writeRequest;
  assert.deepEqual(restored.beforeMessageIds, []);
  assert.deepEqual(restored.formatHandledMessageIds, ["m"]);
  assert.equal(restored.formatRetried, undefined);
  assert.equal(restored.lastOutputAt, undefined);
});


test("recent message timestamp survives a reopened recovery observer", async t => {
  const f = await contentFactorySsr(t), recovery = await f.load("/src/features/content-factory/writeRecovery.ts");
  const recent = answer("new", "still streaming", { status: "streaming", createdAt: new Date(now + 899000).toISOString() });
  assert.equal(recovery.decideWriteRecovery(request, [recent], true, now + 900000, now).kind, "none", "A recent message timestamp is fresh output even after observer remount");
  assert.equal(recovery.decideWriteRecovery(request, [answer("new", "provider stopped", { status: "error" })], false, now + 1, now).kind, "fail");
});


test("explicit prompt rejection clears running state and cannot acknowledge a format repair", async t => {
  const f = await contentFactorySsr(t);
  const session = { id: "write-session", title: "Work discussion", projectPath: "/work", source: "desktop", mode: "agent", providerId: "p", modelId: "m" };
  f.useAppStore.setState({ activeSessionId: session.id, sessions: [session], messages: [], isRunning: false, runningSessions: {}, pendingPlans: {}, workspace: { path: "/work" } });
  f.api.prompt = async () => ({ accepted: false });
  let acknowledged = false;
  assert.equal(await f.useAppStore.getState().sendPrompt("Return the script block", undefined, session.id, () => { acknowledged = true; }), false);
  assert.equal(acknowledged, false);
  assert.equal(f.useAppStore.getState().runningSessions[session.id], false);
  assert.equal(f.useAppStore.getState().isRunning, false);
  assert.equal(f.useAppStore.getState().messages.some(item => item.role === "user" && item.content === "Return the script block"), false);
});


test("explicit retry stops only the failed owned write and refuses abort failure or late scope", async t => {
  const f = await contentFactorySsr(t), agent = await f.load("/src/features/content-factory/projectAgent.ts");
  await f.store.ensureFactoryLoaded();
  f.store.upsertProject({ id: "p", title: "Work", createdAt: started, agentSessions: [{ accountId: "owner", workspacePath: "/work", sessionId: "s" }], writeRequest: { ...request, status: "failed" } });
  const scope = { accountId: "owner", workspacePath: "/work", projectId: "p" };
  f.api.nexcutAccountStatus = async () => ({ loggedIn: true, user: { id: "owner" } });
  let stops = 0, valid = true, release;
  f.useAppStore.setState({ workspace: { path: "/work" }, activeSessionId: "s", sessions: [{ id: "s", projectPath: "/work", source: "desktop" }], runningSessions: { s: true }, abort: async () => { stops++; f.useAppStore.setState({ runningSessions: { s: false } }); } });
  await agent.stopFailedWriteForRetry(scope, () => valid, "s"); assert.equal(stops, 1);
  await agent.stopFailedWriteForRetry(scope, () => valid, "s"); assert.equal(stops, 1);
  f.useAppStore.setState({ runningSessions: { s: true }, abort: async () => { throw Error("Stop rejected"); } });
  await assert.rejects(agent.stopFailedWriteForRetry(scope, () => valid, "s"), /Stop rejected/);
  f.useAppStore.setState({ abort: () => new Promise(resolve => { release = resolve; }) });
  const pending = agent.stopFailedWriteForRetry(scope, () => valid, "s");
  while (!release) await new Promise(resolve => setImmediate(resolve));
  valid = false; release(); await assert.rejects(pending, error => error.code === "stale");
});


test("actual short title groups survive stored Work normalization and restart", async t => {
  const f = await contentFactorySsr(t);
  const input = { version: 1, scripts: [{ id: "s", title: "One", body: "Delivered body", titles: ["One", "Two"], versions: [{ title: "One", script: "Delivered body", titles: ["One", "Two"] }], updatedAt: started }], projects: [{ id: "p", title: "Work", createdAt: started, scriptId: "s" }] };
  const restored = f.store.normalizeFactory(input);
  assert.deepEqual(restored.scripts[0].titles, ["One", "Two"]);
  assert.deepEqual(restored.scripts[0].versions[0].titles, ["One", "Two"]);
});
