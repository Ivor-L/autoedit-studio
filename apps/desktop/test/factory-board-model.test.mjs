import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";

const scope = { accountId: "owner", profileId: "default", defaultProfileId: "default", epoch: 0 };
const project = extra => ({ id: "work", accountId: "owner", profileId: "default", title: "Our topic", topic: "Our topic", createdAt: "2026-12-01", scriptId: "draft", ...extra });
const script = { id: "draft", title: "Our draft", body: "Actual owned script", updatedAt: "2026-12-01" };
const recording = { upload: "recording", name: "Own video", accountId: "owner" };
const publication = { id: "published", platform: "douyin", publishedAt: "2026-12-01" };

test("Factory derives automatic stages from Work state, not tabs or legacy completion", async t => {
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
    [{ recordedVideo: recording, editStatus: "done" }, [script], "cover", "idle", "doing"],
    [{ recordedVideo: recording, editSkipped: true, coverSkipped: true }, [script], "publish", "idle", "doing"],
    [{ recordedVideo: recording, editStatus: "done", steps: [{ stage: "cover", status: "done" }] }, [script], "publish", "idle", "doing"],
    [{ scriptSkipped: true, recordedVideo: recording, editSkipped: true, coverSkipped: true, publishRecords: [publication] }, [], "completed", "done", "done"],
    [{ activeStage: "script", recordedVideo: recording, editStatus: "done", coverSkipped: true, publishRecords: [publication] }, [script], "completed", "done", "done"],
    // Edited output alone is not publication/completion, even with the legacy manual flag.
    [{ manualStatus: "done", presenterStatus: "done", editStatus: "done" }, [script], "cover", "idle", "doing"],
  ];
  for (const [extra, scripts, stage, stageStatus, column] of cases) {
    const input = { projects: [project(extra)], scripts, sources: [] }, original = JSON.stringify(input);
    const [card] = buildTopicBoard(input, scope);
    assert.deepEqual({ stage: card.stage, stageStatus: card.stageStatus, column: card.column, failed: card.failed }, { stage, stageStatus, column, failed: false }, JSON.stringify(extra));
    assert.equal(JSON.stringify(input), original, "Derivation never rewrites persisted flags or steps");
  }
});

test("Factory exposes actual failed production stages and running cover, without hiding downstream failures", async t => {
  const f = await contentFactorySsr(t), { buildTopicBoard } = await f.load("/src/features/content-factory/topicBoardModel.ts");
  const cases = [
    [{ steps: [{ stage: "topic", status: "failed" }] }, "topic"],
    [{ writeRequest: { id: "write", status: "failed" } }, "script"],
    [{ presenterStatus: "failed" }, "presenter"],
    [{ presenterStatus: "cancelled" }, "presenter"],
    [{ presenterStatus: "done", editStatus: "failed" }, "edit"],
    // A legacy work can lack earlier stages: never conceal a real edit failure behind Topic.
    [{ title: "", topic: "", editStatus: "failed" }, "edit"],
    [{ steps: [{ stage: "cover", status: "failed" }] }, "cover"],
  ];
  for (const [extra, stage] of cases) {
    const [card] = buildTopicBoard({ projects: [project(extra)], scripts: [script], sources: [] }, scope);
    assert.deepEqual([card.stage, card.stageStatus, card.column, card.failed], [stage, "failed", "doing", true]);
  }
  const [cover] = buildTopicBoard({ projects: [project({ recordedVideo: recording, editStatus: "done", steps: [{ stage: "cover", status: "running" }] })], scripts: [script], sources: [] }, scope);
  assert.deepEqual([cover.stage, cover.stageStatus, cover.column], ["cover", "running", "doing"]);
});

test("Factory preserves origin/profile dedup, archived records and distinct breakdown topics", async t => {
  const f = await contentFactorySsr(t), { buildTopicBoard } = await f.load("/src/features/content-factory/topicBoardModel.ts");
  const input = { projects: [project({ inspirationId: "source", recommendationId: "rec", calendarEntryId: "cal", archived: true, manualStatus: "done" }), project({ id: "duplicate", recommendationId: "rec" }), project({ id: "other-profile", profileId: "other" }), project({ id: "foreign", accountId: "foreign" }), project({ id: "legacy", accountId: undefined, profileId: undefined }), project({ id: "angle-1", origin: { kind: "breakdown", id: "source:1" }, inspirationId: "source" }), project({ id: "angle-2", origin: { kind: "breakdown", id: "source:2" }, inspirationId: "source" })], scripts: [], sources: [{ id: "source", title: "Source", body: "Evidence", profileId: "default" }, { id: "foreign-source", body: "Private", profileId: "other" }], candidates: [{ id: "rec", feedback: "saved", brief: { title: "Same origin" } }], calendar: [{ id: "cal", title: "Calendar", notes: "", status: "planned" }, { id: "linked", projectId: "work" }] };
  const original = JSON.stringify(input), cards = buildTopicBoard(input, scope);
  assert.deepEqual(cards.map(c => c.id), ["work", "legacy", "angle-1", "angle-2"]);
  assert.equal(cards[0].archived, true); assert.equal(cards[0].column, "todo");
  assert.equal(JSON.stringify(input), original);
  assert.deepEqual(buildTopicBoard(input, { ...scope, profileId: "other" }).map(c => c.id), ["other-profile", "rec", "foreign-source", "cal"]);
  assert.deepEqual(buildTopicBoard(input, { ...scope, accountId: null }), []);
});

test("Factory labels source preparation and calendar production, never as a finished Work", async t => {
  const f = await contentFactorySsr(t), { buildTopicBoard } = await f.load("/src/features/content-factory/topicBoardModel.ts");
  const sources = ["fetching", "transcribing", "analyzing", "ready", "failed", "credits", "no_content"].map(breakdownStatus => ({ id: breakdownStatus, title: breakdownStatus, body: "Evidence", sourceType: "link", breakdownStatus }));
  const calendar = ["planned", "generating", "ready", "failed", "blocked", "uncertain"].map(status => ({ id: status, status, title: status, notes: "" }));
  const cards = buildTopicBoard({ projects: [], scripts: [], sources, calendar }, scope);
  assert.deepEqual(cards.slice(0, 3).map(c => [c.stage, c.stageStatus, c.column]), [["source", "running", "doing"], ["source", "running", "doing"], ["source", "running", "doing"]]);
  assert.deepEqual(cards.slice(3, 7).map(c => [c.stage, c.stageStatus, c.failed]), [["script", "idle", false], ["source", "failed", true], ["source", "failed", true], ["source", "failed", true]]);
  assert.deepEqual(cards.slice(7).map(c => [c.stage, c.stageStatus, c.column]), [["script", "idle", "todo"], ["production", "running", "doing"], ["edit", "idle", "doing"], ["production", "failed", "doing"], ["production", "waiting", "doing"], ["production", "waiting", "doing"]]);
});


test("Factory renders localized actual-stage badges and one native card target, with no type/manual actions", async t => {
  const f = await contentFactorySsr(t); await f.setupProfile();
  const { TopicBoard } = await f.load("/src/features/content-factory/TopicBoard.tsx");
  const cases = [
    [{ manualStatus: "done", activeStage: "publish" }, [], "Awaiting script", "待生产文案"],
    [{ writeRequest: { id: "write", status: "running" } }, [], "Writing", "文案创作中"],
    [{ presenterStatus: "done", editStatus: "failed" }, [script], "Editing failed", "剪辑失败"],
    [{ recordedVideo: recording, editStatus: "done" }, [script], "Awaiting cover", "待制作封面"],
    [{ recordedVideo: recording, editSkipped: true, coverSkipped: true }, [script], "Awaiting publication", "待发布"],
    [{ recordedVideo: recording, editSkipped: true, coverSkipped: true, publishRecords: [publication] }, [script], "Completed", "已完成"],
  ];
  for (const [extra, scripts, en, zh] of cases) {
    f.store.resetFactoryForTests({ version: 1, projects: [project(extra)], scripts });
    for (const [language, label] of [["en", en], ["zh-CN", zh]]) {
      const html = f.render(createElement(TopicBoard, { sources: [], onOpenSource: () => {}, onChanged: () => {} }), language);
      assert.ok(html.includes(label), `${language}: ${label}`);
      assert.equal((html.match(/<button /g) ?? []).length, 1, "One whole-card button only");
      assert.equal((html.match(/iteration-topic-meta[^>]*><span class="badge/g) ?? []).length, 1, "Stage badge, no type badge");
      assert.doesNotMatch(html, /draggable=|iteration-topic-actions|Mark complete|Archive|Restore|Smart edit|开始做|标记完成|归档|恢复|智能剪辑/);
      assert.match(html, /<button [^>]*data-topic-card="project:work"[^>]*aria-label=/);
    }
  }
});
