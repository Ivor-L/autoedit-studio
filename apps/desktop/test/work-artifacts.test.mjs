import assert from "node:assert/strict";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";
const scope = { accountId: "account", sessionId: "chat" };
const script = { kind: "script", title: "A useful title", body: "This is the complete spoken script.", sourceMessageId: "answer", index: 0 };

test("save to Work is explicit, atomic, acknowledged and restart-deduplicated without paid work", async t => {
  const f = await contentFactorySsr(t); const artifacts = await f.load("/src/features/creator/workArtifacts.ts");
  f.useAppStore.setState({ sessions: [{ id: "chat", source: "desktop", projectPath: "/work" }] });
  f.api.nexcutAccountStatus = async () => ({ loggedIn: true, user: { id: "account" } });
  const writes = []; let finish;
  f.api.saveNexcutFactory = value => { writes.push(structuredClone(value)); return new Promise(resolve => { finish = resolve; }); };
  await f.store.ensureFactoryLoaded();
  assert.equal(f.store.currentFactory().projects.length, 0);
  let complete = false;
  const first = artifacts.saveWorkArtifact(scope, script, () => true).then(id => { complete = true; return id; });
  while (!finish) await new Promise(setImmediate);
  assert.equal(complete, false, "do not claim saved before Main acknowledges");
  assert.equal(writes[0].projects.length, 1); assert.equal(writes[0].scripts.length, 1);
  assert.equal(writes[0].scripts[0].body, script.body);
  assert.equal(writes[0].projects[0].editChoices, undefined, "save is not editing consent");
  finish(); const id = await first;
  f.api.saveNexcutFactory = async value => writes.push(structuredClone(value));
  assert.equal(await artifacts.saveWorkArtifact(scope, script, () => true), id);
  assert.equal(f.store.currentFactory().projects.length, 1);
  const document = structuredClone(f.store.currentFactory());
  f.store.resetFactoryForTests(document);
  assert.equal(await artifacts.saveWorkArtifact(scope, script, () => true), id);
  assert.equal(f.store.currentFactory().projects.length, 1);
  assert.equal(f.store.currentFactory().scripts.length, 1);
  f.store.upsertProject({ id: "unrelated", title: "Unsaved elsewhere", createdAt: "now" });
  assert.equal(f.store.factoryAcknowledged(), false);
  assert.equal(f.store.factoryAcknowledged(id, artifacts.artifactSourceKey(scope, script)), true, "unrelated pending edits do not erase the artifact acknowledgement");
  await f.store.flushFactory();
});

test("save rejects failed load, stale account, remote owner and malformed artifacts; failed save can retry", async t => {
  const f = await contentFactorySsr(t); const artifacts = await f.load("/src/features/creator/workArtifacts.ts");
  f.useAppStore.setState({ sessions: [{ id: "chat", source: "desktop" }] });
  f.api.nexcutAccountStatus = async () => ({ loggedIn: true, user: { id: "other" } });
  await assert.rejects(artifacts.saveWorkArtifact(scope, script, () => true));
  assert.equal(f.store.currentFactory().projects.length, 0);
  f.api.nexcutAccountStatus = async () => ({ loggedIn: true, user: { id: "account" } });
  await assert.rejects(artifacts.saveWorkArtifact(scope, script, () => false));
  f.useAppStore.setState({ sessions: [{ id: "chat", source: "remote" }] });
  await assert.rejects(artifacts.saveWorkArtifact(scope, script, () => true));
  f.useAppStore.setState({ sessions: [{ id: "chat", source: "desktop" }] });
  await assert.rejects(artifacts.saveWorkArtifact(scope, { ...script, body: "" }, () => true));
  f.api.saveNexcutFactory = async () => { throw Error("disk full"); };
  await assert.rejects(artifacts.saveWorkArtifact(scope, script, () => true), /disk full/);
  f.api.saveNexcutFactory = async () => {};
  await artifacts.saveWorkArtifact(scope, script, () => true);
  assert.equal(f.store.currentFactory().projects.length, 1, "retry saves the original Work, not another");
});

test("artifact cards require completed canonical answers or exact trusted tool provenance", async t => {
  const f = await contentFactorySsr(t); const { messageWorkArtifacts } = await f.load("/src/features/creator/workArtifacts.ts");
  const assistant = { id: "a", role: "assistant", status: "complete", content: '```nexcut-script\n' + JSON.stringify({ title: "Title", script: "Body" }) + '\n```' };
  assert.equal(messageWorkArtifacts(assistant).length, 1);
  for (const patch of [{ status: "streaming" }, { error: {} }, { role: "user" }, { outputTruncated: true }, { content: "Just ordinary prose" }]) assert.equal(messageWorkArtifacts({ ...assistant, ...patch }).length, 0);
  const tool = { id: "t", role: "tool", toolStatus: "success", toolName: "plugin_autoedit_studio_autoedit_engine_generate_scripts", toolResult: { details: { structuredContent: { versions: [{ title: "Title", script: "Body" }] } } } };
  assert.equal(messageWorkArtifacts(tool).length, 1);
  for (const patch of [{ toolStatus: "running" }, { toolStatus: "error" }, { toolName: "generate_scripts" }, { toolName: "plugin_other_generate_scripts" }]) assert.equal(messageWorkArtifacts({ ...tool, ...patch }).length, 0);
  const media = messageWorkArtifacts({ id: "m", role: "tool", toolStatus: "success", toolName: "plugin_autoedit_studio_autoedit_engine_get_presenter", toolArgs: { job_id: "job-safe" }, toolResult: { status: "completed", video_url: "https://untrusted.invalid/video" } });
  assert.equal(media[0].jobId, "job-safe"); assert.equal(media[0].videoUrl, undefined, "fetch authoritative media by job id only");
});
