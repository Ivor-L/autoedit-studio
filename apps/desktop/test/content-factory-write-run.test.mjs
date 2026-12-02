import assert from "node:assert/strict";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";

const block = (tag, value) => "```" + tag + "\n" + JSON.stringify(value) + "\n```";
const titles = ["标题一", "标题二", "标题三", "标题四", "标题五"];
const longBody = "你每天上车做的第一件事，用的是一个一九五九年的发明。".repeat(11);

test("a write run: the prompt carries its request, only the echoing answer is taken in, one automatic fix round", async (t) => {
  const f = await contentFactorySsr(t);
  const agent = await f.load("/src/features/content-factory/projectAgent.ts");
  const { applyWriteAnswer } = await f.load("/src/features/content-factory/writeRun.ts");
  await f.store.ensureFactoryLoaded();
  f.store.resetFactoryForTests({ version: 1,
    scripts: [{ id: "s", title: "旧稿", body: "", projectId: "p", updatedAt: "now" }],
    projects: [{ id: "p", title: "作品", createdAt: "now", scriptId: "s" }] });

  const id = agent.beginWriteRequest("p", { durationSeconds: 60, styleName: "财经博主", requirement: "  语气冲一点 " });
  f.store.patchProject("p", { writeRequest: { ...f.store.currentFactory().projects[0].writeRequest, replyTo: { sessionId: "sess", userMessageId: "button-input" } } });
  const project = f.store.currentFactory().projects[0];
  const ownedMessages = revision => [{ id: "button-input", role: "user", status: "complete", content: "Button input" }, { id: revision.sourceMessageId, role: "assistant", status: "complete", content: "Answer" }];
  assert.equal(project.writeRequest.id, id);
  assert.deepEqual(project.writeRequest.platforms, ["抖音", "视频号", "小红书", "B站"]);
  const prompt = agent.projectAgentPrompt(project, f.store.currentFactory().scripts[0], "{}", agent.quickActionRequest("write", true));
  assert.match(prompt, /nexcut\.creator\/nexcut-write-script/);
  const data = JSON.parse(prompt.slice(prompt.indexOf("PROJECT_DATA (JSON):") + "PROJECT_DATA (JSON):".length, prompt.indexOf("END_PROJECT_DATA")).trim());
  assert.deepEqual(data.writeRequest, { requestId: id, durationSeconds: 60, platforms: ["抖音", "视频号", "小红书", "B站"], styleName: "财经博主", requirement: "语气冲一点" });
  assert.equal(data.writeRequest.retried, undefined, "local bookkeeping never reaches the model");

  const message = (body, extra = {}) => ({ id: `m-${Math.random()}`, role: "assistant", status: "complete",
    content: "写好了。\n\n" + block("nexcut-script", { requestId: id, title: "标题一", titles, script: body, angle: "讲给上班族", anchor: "", summary: "结果前置", ...extra })
      + "\n\n" + block("nexcut-publish", { platforms: [{ platform: "抖音", titles: ["标题一"], covers: ["第一行\n第二行"], openings: ["开头"] }] }) });

  const other = agent.parseProjectAgentRevision(message(longBody, { requestId: "write-old" }), "sess", false);
  assert.equal(agent.decideWriteResult(project, other, null, true).kind, "ignore", "an answer to another run is only an option");
  assert.equal(agent.decideWriteResult(project, { ...other, requestId: undefined }, null, true).kind, "ignore");

  const firstMessage = message("说白了，这件事很简单。");
  const first = agent.parseProjectAgentRevision(firstMessage, "sess", false);
  assert.equal(first.requestId, id);
  assert.equal(first.angle, "讲给上班族");
  assert.equal(first.anchor, undefined, "empty optional fields are dropped");
  const publish = agent.parseProjectAgentPublish(firstMessage, "sess", false);
  const retry = agent.decideWriteResult(project, first, publish, true, undefined, ownedMessages(first));
  assert.equal(retry.kind, "retry");
  assert.match(retry.feedback, /^检查没过/); assert.match(retry.feedback, /说白了/); assert.match(retry.feedback, /需要再加/);
  assert.ok(retry.feedback.includes(id));

  const second = agent.decideWriteResult({ writeRequest: { ...project.writeRequest, retried: true } }, first, publish, true, undefined, ownedMessages(first));
  assert.equal(second.kind, "adopt", "after one fix round the answer is taken in as it is");
  assert.equal(second.check.ok, false);
  const good = agent.parseProjectAgentRevision(message(longBody), "sess", false);
  const clean = agent.decideWriteResult(project, good, publish, true, undefined, ownedMessages(good));
  assert.equal(clean.kind, "adopt");
  assert.equal(clean.check.ok, true);

  const next = applyWriteAnswer(f.store.currentFactory(), "p", good, publish, clean.check, "t1");
  const [script] = next.scripts;
  assert.equal(script.body, longBody);
  assert.equal(script.title, "标题一");
  assert.deepEqual(script.titles, ["标题一"]);
  assert.equal(script.mode, "ai");
  assert.equal(script.versions.length, 1);
  const [taken] = next.projects;
  assert.equal(taken.writeRequest, undefined);
  assert.deepEqual(taken.publishCopy.platforms[0].covers, ["第一行\n第二行"]);
  assert.deepEqual(taken.stepNotes, { topic: { summary: "讲给上班族", at: "t1" }, script: { summary: "结果前置", at: "t1" } });
  assert.deepEqual(taken.scriptCheck, { ok: true, issues: [], at: "t1" });
  const again = applyWriteAnswer(next, "p", good, publish, clean.check, "t2");
  assert.equal(again.scripts[0].versions.length, 1, "the same draft is not listed twice");

  for (const bad of [{ requestId: 5 }, { angle: "x".repeat(2001) }, { requestId: "x".repeat(81) }, { other: "x" }]) {
    assert.equal(agent.parseProjectAgentRevision(message(longBody, bad), "sess", false), null, JSON.stringify(Object.keys(bad)));
  }
});


test("new write-run title checks are retryable while legacy parsing remains strict; checked replies cannot replay after restart", async t => {
  const f = await contentFactorySsr(t);
  const agent = await f.load("/src/features/content-factory/projectAgent.ts");
  const message = { id: "overlong", role: "assistant", status: "complete", content: block("nexcut-script", { requestId: "run", title: "Primary", titles: ["a".repeat(31), "Two", "Three", "Four", "Five"], script: longBody }) };
  const value = agent.parseProjectAgentRevision(message, "session", false);
  assert.ok(value, "new output is parsed so deterministic check can request a targeted repair");
  const project = { writeRequest: { id: "run", durationSeconds: 60, platforms: ["抖音"], requestedAt: "now" } };
  const retry = agent.decideWriteResult(project, value, null, true);
  assert.equal(retry.kind, "retry"); assert.ok(retry.check.issues.some(issue => issue.code === "title"));
  assert.equal(agent.decideWriteResult({ writeRequest: { ...project.writeRequest, handledMessageIds: ["overlong"], retried: true } }, value, null, true).kind, "ignore");
  const second = { ...value, sourceMessageId: "second" };
  assert.equal(agent.decideWriteResult({ writeRequest: { ...project.writeRequest, retried: true, handledMessageIds: ["overlong"] } }, second, null, true).kind, "adopt", "one retry only, even if title still fails");
  const legacy = { ...message, content: block("nexcut-script", { title: value.title, titles: value.titles, script: longBody }) };
  assert.equal(agent.parseProjectAgentRevision(legacy, "session", false), null, "legacy malformed titles still fail closed");
});
