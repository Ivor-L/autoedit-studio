import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";

const scope = { accountId: "owner", profileId: "default", defaultProfileId: "default", epoch: 0 };
const project = extra => ({ id: "work", accountId: "owner", profileId: "default", title: "Our topic", topic: "Our topic", createdAt: "2026-12-01", scriptId: "draft", ...extra });
const script = { id: "draft", title: "Our draft", body: "Actual owned script", updatedAt: "2026-12-01" };
const recording = { upload: "recording", name: "Own video", accountId: "owner" };
const publication = { id: "published", platform: "douyin", publishedAt: "2026-12-01" };

test("Factory derives completion from actual work state, not legacy manual flags", async t => {
  const f = await contentFactorySsr(t), { buildTopicBoard } = await f.load("/src/features/content-factory/topicBoardModel.ts");
  const cases = [
    [{ topic: "", title: "" }, [], "topic", "idle", "todo"],
    [{ activeStage: "publish", manualStatus: "done" }, [], "script", "idle", "todo"],
    [{ writeRequest: { id: "write", status: "running" } }, [], "script", "running", "doing"],
    [{ writeRequest: { id: "write", status: "waiting", question: "Clarify" } }, [], "topic", "waiting", "doing"],
    [{ activeStage: "topic" }, [script], "presenter", "idle", "doing"],
    [{ presenterStatus: "processing" }, [script], "presenter", "running", "doing"],
    [{ recordedVideo: recording }, [script], "edit", "idle", "doing"],
    [{ presenterStatus: "completed", editStatus: "rendering" }, [script], "edit", "running", "doing"],
    [{ recordedVideo: recording, editStatus: "done" }, [script], "completed", "done", "done"],
    [{ recordedVideo: recording, editSkipped: true, coverSkipped: true }, [script], "completed", "done", "done"],
    [{ recordedVideo: recording, editStatus: "done", steps: [{ stage: "cover", status: "done" }] }, [script], "completed", "done", "done"],
    [{ scriptSkipped: true, recordedVideo: recording, editSkipped: true, coverSkipped: true, publishRecords: [publication] }, [], "completed", "done", "done"],
    [{ activeStage: "script", recordedVideo: recording, editStatus: "done", coverSkipped: true, publishRecords: [publication] }, [script], "completed", "done", "done"],
    [{ title: "", topic: "", editStatus: "completed" }, [], "completed", "done", "done"],
    // Neither cover nor publication is required after actual editing completion.
    [{ manualStatus: "done", presenterStatus: "done", editStatus: "done" }, [script], "completed", "done", "done"],
  ];
  for (const [extra, scripts, stage, stageStatus, column] of cases) {
    const input = { projects: [project(extra)], scripts, sources: [] }, original = JSON.stringify(input);
    const [card] = buildTopicBoard(input, scope);
    assert.deepEqual({ stage: card.stage, stageStatus: card.stageStatus, column: card.column, failed: card.failed }, { stage, stageStatus, column, failed: false }, JSON.stringify(extra));
    assert.equal(JSON.stringify(input), original, "Derivation never rewrites persisted flags or steps");
  }
});

test("Factory exposes visible production failures while hidden cover state never overrides visible progress", async t => {
  const f = await contentFactorySsr(t), { buildTopicBoard } = await f.load("/src/features/content-factory/topicBoardModel.ts");
  const cases = [
    [{ steps: [{ stage: "topic", status: "failed" }] }, "topic"],
    [{ manualStatus: "done", presenterStatus: "failed" }, "presenter"],
    [{ manualStatus: "done", editStatus: "failed" }, "edit"],
    [{ writeRequest: { id: "write", status: "failed" } }, "script"],
    [{ presenterStatus: "failed" }, "presenter"],
    [{ presenterStatus: "cancelled" }, "presenter"],
    [{ presenterStatus: "done", editStatus: "failed" }, "edit"],
    // A legacy work can lack earlier stages: never conceal a real edit failure behind Topic.
    [{ title: "", topic: "", editStatus: "failed" }, "edit"],
  ];
  for (const [extra, stage] of cases) {
    const [card] = buildTopicBoard({ projects: [project(extra)], scripts: [script], sources: [] }, scope);
    assert.deepEqual([card.stage, card.stageStatus, card.column, card.failed], [stage, "failed", "doing", true]);
  }
  const [legacy] = buildTopicBoard({projects:[project({steps:[{stage:"cover",status:"failed"}]})],scripts:[script],sources:[]},scope);
  assert.deepEqual([legacy.stage,legacy.stageStatus,legacy.failed],["presenter","idle",false],"Hidden cover failure is retained but does not control current workflow");
  const [cover] = buildTopicBoard({ projects: [project({ recordedVideo: recording, editStatus: "done", steps: [{ stage: "cover", status: "running" }] })], scripts: [script], sources: [] }, scope);
  assert.deepEqual([cover.stage, cover.stageStatus, cover.column], ["completed", "done", "done"], "Cover progress cannot undo an actual completed edit");
});

test("Factory preserves origin/profile dedup, archived records and distinct breakdown topics", async t => {
  const f = await contentFactorySsr(t), { buildTopicBoard } = await f.load("/src/features/content-factory/topicBoardModel.ts");
  const input = { projects: [project({ inspirationId: "source", recommendationId: "rec", calendarEntryId: "cal", archived: true, manualStatus: "done" }), project({ id: "duplicate", recommendationId: "rec" }), project({ id: "other-profile", profileId: "other" }), project({ id: "foreign", accountId: "foreign" }), project({ id: "legacy", accountId: undefined, profileId: undefined }), project({ id: "angle-1", origin: { kind: "breakdown", id: "source:1" }, inspirationId: "source" }), project({ id: "angle-2", origin: { kind: "breakdown", id: "source:2" }, inspirationId: "source" })], scripts: [], sources: [{ id: "source", title: "Source", body: "Evidence", profileId: "default" }, { id: "foreign-source", body: "Private", profileId: "other" }], candidates: [{ id: "rec", feedback: "saved", brief: { title: "Same origin" } }], calendar: [{ id: "cal", title: "Calendar", notes: "", status: "planned" }, { id: "linked", projectId: "work" }] };
  const original = JSON.stringify(input), cards = buildTopicBoard(input, scope);
  assert.deepEqual(cards.map(c => c.id), ["work", "legacy", "angle-1", "angle-2"]);
  assert.equal(cards[0].archived, true); assert.equal(cards[0].column, "todo", "Legacy manual flags do not override real unfinished work");
  assert.equal(JSON.stringify(input), original);
  assert.deepEqual(buildTopicBoard(input, { ...scope, profileId: "other" }).map(c => c.id), ["other-profile", "rec", "foreign-source", "cal"]);
  assert.deepEqual(buildTopicBoard(input, { ...scope, accountId: null }), []);
});

test("Factory labels source preparation and calendar production, never as a finished Work", async t => {
  const f = await contentFactorySsr(t), { buildTopicBoard } = await f.load("/src/features/content-factory/topicBoardModel.ts");
  const sources = ["fetching", "transcribing", "analyzing", "ready", "failed", "credits", "no_content"].map(breakdownStatus => ({ id: breakdownStatus, title: breakdownStatus, body: "Evidence", sourceType: "link", breakdownStatus }));
  const calendar = ["planned", "generating", "ready", "failed", "blocked", "uncertain"].map(status => ({ id: status, status, title: status, notes: "" }));
  const cards = buildTopicBoard({ projects: [], scripts: [], sources, calendar }, scope);
  assert.deepEqual(cards.slice(0, 3).map(c => [c.stage, c.stageStatus, c.column]), [["source", "running", "todo"], ["source", "running", "todo"], ["source", "running", "todo"]]);
  assert.ok(cards.slice(0, 7).every(c => c.column === "todo"), "Preparing and failed sources belong in Todo");
  assert.deepEqual(cards.slice(3, 7).map(c => [c.stage, c.stageStatus, c.failed]), [["script", "idle", false], ["source", "failed", true], ["source", "failed", true], ["source", "failed", true]]);
  assert.deepEqual(cards.slice(7).map(c => [c.stage, c.stageStatus, c.column]), [["script", "idle", "todo"], ["production", "running", "doing"], ["edit", "idle", "doing"], ["production", "failed", "doing"], ["production", "waiting", "doing"], ["production", "waiting", "doing"]]);
});


test("Factory cards show automatic stages without manual completion controls", async t => {
  const f = await contentFactorySsr(t); await f.setupProfile();
  const { TopicBoard } = await f.load("/src/features/content-factory/TopicBoard.tsx");
  const cases = [
    [{ manualStatus: "done", activeStage: "publish" }, [], "Awaiting script", "待生产文案"],
    [{ writeRequest: { id: "write", status: "running" } }, [], "Writing", "文案创作中"],
    [{ presenterStatus: "done", editStatus: "failed" }, [script], "Editing failed", "剪辑失败"],
    [{ recordedVideo: recording, editStatus: "done" }, [script], "Completed", "已完成"],
    [{ recordedVideo: recording, editSkipped: true, coverSkipped: true }, [script], "Completed", "已完成"],
    [{ recordedVideo: recording, editSkipped: true, coverSkipped: true, publishRecords: [publication] }, [script], "Completed", "已完成"],
  ];
  for (const [extra, scripts, en, zh] of cases) {
    f.store.resetFactoryForTests({ version: 1, projects: [project(extra)], scripts });
    for (const [language, label] of [["en", en], ["zh-CN", zh]]) {
      const html = f.render(createElement(TopicBoard, { sources: [], onOpenSource: () => {}, onChanged: () => {} }), language);
      assert.ok(html.includes(label), `${language}: ${label}`);
      assert.match(html, /data-action="open-topic-card"/, "Native main action remains keyboard accessible");
      assert.doesNotMatch(html, /draggable="true"|data-action="(?:complete-topic|move-back-topic)"/, "Cards cannot override automatic completion by button or drag");
      assert.equal((html.match(/iteration-topic-meta[^>]*><span class="badge/g) ?? []).length, 1, "Stage badge, no type badge");
      assert.doesNotMatch(html, /Archive|Restore|归档|恢复/);
      assert.doesNotMatch(html, /role="radio"|iteration-board-filter|data-smart-edit-card/, "Inspiration never mixes the independent editing lane");
      assert.match(html, /<article [^>]*data-topic-card="project:work"/);
      assert.match(html, /<button [^>]*aria-label=/);
    }
  }
});


test("P1.5 renamed topic retains derived topic completion and finished edit", async t => {
  const f = await contentFactorySsr(t); await f.setupProfile();
  const { updateWorkTopic, workStageStatus } = await f.load("/src/features/content-factory/WorkModel.ts");
  const { buildTopicBoard } = await f.load("/src/features/content-factory/topicBoardModel.ts");
  const old = project({ editStatus: "done", steps: [{ stage: "topic", status: "idle", at: "2026-12-01" }] });
  f.store.resetFactoryForTests({ version: 1, projects: [old], scripts: [script] });
  updateWorkTopic("work", { title: "Renamed original topic" });
  const renamed = f.store.currentFactory().projects[0];
  assert.equal(workStageStatus(renamed, script).topic, "done");
  assert.equal(buildTopicBoard({ projects: [renamed], scripts: [script], sources: [] }, scope)[0].column, "done");
  assert.equal(renamed.topicHistory[0].title, "Our topic");
  updateWorkTopic("work", { title: "" });
  const cleared = f.store.currentFactory().projects[0];
  assert.equal(workStageStatus(cleared, script).topic, "idle", "An empty title still needs a topic");
  assert.equal(buildTopicBoard({ projects: [cleared], scripts: [script], sources: [] }, scope)[0].column, "done", "Actual edited result is never discarded by a topic edit");
});


test("legacy manual metadata survives persistence without deciding the board column", async t => {
  const f = await contentFactorySsr(t); await f.setupProfile();
  const { setTopicProjectState } = await f.load("/src/features/content-factory/flows.ts");
  const { buildTopicBoard } = await f.load("/src/features/content-factory/topicBoardModel.ts");
  f.store.resetFactoryForTests({ version: 1, projects: [project({})], scripts: [script] });
  await setTopicProjectState("work", { manualStatus: "done" });
  const complete = f.store.normalizeFactory(JSON.parse(JSON.stringify(f.store.currentFactory())));
  assert.equal(complete.projects[0].manualStatus, "done");
  assert.ok(Number.isFinite(Date.parse(complete.projects[0].completedAt)));
  assert.equal(buildTopicBoard({ ...complete, sources: [] }, scope)[0].column, "doing", "Stored manual metadata never marks unfinished work complete");
  f.store.resetFactoryForTests(complete);
  await setTopicProjectState("work", { manualStatus: undefined });
  assert.equal(f.store.currentFactory().projects[0].completedAt, undefined);
  assert.equal(buildTopicBoard({ ...f.store.currentFactory(), sources: [] }, scope)[0].column, "doing");
  f.store.patchProject("work", { manualStatus: "done", editStatus: "done", completedAt: "2026-12-01T12:00:00Z" });
  await setTopicProjectState("work", { manualStatus: undefined });
  assert.equal(f.store.currentFactory().projects[0].completedAt, "2026-12-01T12:00:00Z");
  assert.equal(buildTopicBoard({ ...f.store.currentFactory(), sources: [] }, scope)[0].column, "done");
});

test("P1.5 completion account failures and stale owners leave the Work untouched", async t => {
  const f = await contentFactorySsr(t); await f.setupProfile();
  const { setTopicProjectState } = await f.load("/src/features/content-factory/flows.ts");
  const { setProfileScope } = await f.load("/src/features/content-factory/profileScope.ts");
  f.store.resetFactoryForTests({ version: 1, projects: [project({})], scripts: [script] });
  const before = JSON.stringify(f.store.currentFactory());
  for (const failure of [new DOMException("Timeout", "TimeoutError"), new Error("Malformed account response")]) {
    f.api.nexcutAccountStatus = async () => { throw failure; };
    await assert.rejects(setTopicProjectState("work", { manualStatus: "done" }));
    assert.equal(JSON.stringify(f.store.currentFactory()), before);
  }
  f.api.nexcutAccountStatus = async () => ({ unexpected: true });
  await assert.rejects(setTopicProjectState("work", { manualStatus: "done" }), /Account changed/);
  assert.equal(JSON.stringify(f.store.currentFactory()), before);
  f.api.nexcutAccountStatus = async () => ({ loggedIn: true, user: { id: "other-owner" } });
  await assert.rejects(setTopicProjectState("work", { manualStatus: "done" }), /Account changed/);
  let release;
  f.api.nexcutAccountStatus = () => new Promise(resolve => { release = resolve; });
  const pending = setTopicProjectState("work", { manualStatus: "done" });
  while (!release) await new Promise(resolve => setImmediate(resolve));
  setProfileScope("owner", "other", "default"); release({ loggedIn: true, user: { id: "owner" } });
  await assert.rejects(pending, error => error.name === "AbortError");
  assert.equal(JSON.stringify(f.store.currentFactory()), before);
});


test("P1.6 retained credits source renders explicit top-up and retry without making a Work", async t => {
  const f = await contentFactorySsr(t); await f.setupProfile();
  const { TopicBoard } = await f.load("/src/features/content-factory/TopicBoard.tsx");
  f.store.resetFactoryForTests({ version: 1, projects: [], scripts: [] });
  for (const [language, status, topup, retry] of [["en", "Insufficient credits", "Top up", "Retry"], ["zh-CN", "积分不足", "充值", "重试"]]) {
    const html = f.render(createElement(TopicBoard, { sources: [{ id: "credits", title: "Retained link", body: "", sourceType: "link", breakdownStatus: "credits" }], onOpenSource() {}, onChanged() {} }), language);
    assert.ok(html.includes(status) && html.includes(topup) && html.includes(retry));
    assert.match(html, /data-action="recharge-link"/);
    assert.match(html, /data-action="retry-credit-link"/);
    assert.equal(f.store.currentFactory().projects.length, 0);
  }
});
