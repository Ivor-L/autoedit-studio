import assert from "node:assert/strict";
import { createElement } from "react";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";

const brief = {
  version: 1, recommendationId: "readable", batchId: "batch", directionId: "direction", directionRevision: 1,
  title: "先做好内容，再选 AI 工具", angle: "用实际交付效果判断工具价值", audience: "内容创作者", goal: "提升效率",
  platform: "小红书", format: "口播视频", reason: "符合内容团队的真实决策需求", outline: ["展示场景", "比较效果"],
  missingEvidence: ["未获取视频逐字稿/画面证据；不能断言视频内容。", "补充自己的工具测试记录"],
  sources: [{ id: "owned-note-42", title: "原始工具笔记", platform: "小红书", author: "作者", summary: "原始正文", evidence: "text" }],
  createdAt: "2026-11-27T06:21:13.524898+00:00",
};

test("recommendation cards prioritize headings, index source notes and expose only three footer actions", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { TopicCards } = await ssr.load("/src/features/content-factory/TopicCandidateView.tsx");
  const actions = { working: null, existingTopics: [], onCreate() {}, onDetail() {}, onSave() {}, onDismiss() {}, onReangle() {} };
  const html = ssr.render(createElement(TopicCards, { items: [{ id: "readable", feedback: "none", brief }], actions, direction: { id: "direction", revision: 1 } }));
  assert.match(html, /class="cf-topic-title"/);
  assert.match(html, /data-topic-source-link="owned-note-42"/);
  assert.doesNotMatch(html, /data-action="(?:topic-details|save-topic)"/);
  const footer = html.match(/<footer[^>]*>([\s\S]*?)<\/footer>/)?.[1] ?? "";
  assert.equal((footer.match(/<button/g) ?? []).length, 3);
  for (const action of ["create-topic", "reangle-topic", "dismiss-topic"]) assert.ok(footer.includes(`data-action="${action}"`));
  assert.ok(!html.includes(brief.createdAt), "raw timestamp is not visible");
  assert.match(html, /\d{4}-\d{2}-\d{2} \d{2}:\d{2}/);
  assert.match(html, /cf-topic-reason/);
  assert.doesNotMatch(html, /data-collection-gap|cf-topic-outline|制作要点|建议提纲|来源采集待完善/);
  assert.ok(!html.includes("补充自己的工具测试记录") && !html.includes(brief.outline[0]));
});

test("project handoff keeps the draft empty and full planning details collapsed", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { projectForRecommendation } = await ssr.load("/src/features/content-factory/flows.ts");
  const { TopicBriefSummary } = await ssr.load("/src/features/content-factory/TopicBriefSummary.tsx");
  const { factoryText } = await ssr.load("/src/features/content-factory/text.ts");
  ssr.store.resetFactoryForTests();
  const id = await projectForRecommendation(brief);
  const project = ssr.snapshot().state.projects.find((item) => item.id === id);
  assert.equal(ssr.snapshot().state.scripts.find((item) => item.id === project.scriptId).body, "");
  assert.deepEqual(project.topicBrief, brief);
  const html = ssr.render(createElement(TopicBriefSummary, { brief, tx: factoryText("zh-CN") }));
  assert.match(html, /<details[^>]*data-topic-brief-details/);
  assert.doesNotMatch(html, /<details[^>]*open/);
  assert.match(html, /data-topic-source-link="owned-note-42"/);
  assert.ok(html.includes(brief.angle));
});

test("local recommendation times and collection gaps never fabricate content", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { topicDateTime, productionEvidence } = await ssr.load("/src/features/content-factory/topicPresentation.ts");
  const date = new Date(brief.createdAt);
  assert.equal(topicDateTime(brief.createdAt), `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")} ${String(date.getHours()).padStart(2,"0")}:${String(date.getMinutes()).padStart(2,"0")}`);
  assert.equal(topicDateTime("not-a-date"), "—");
  assert.equal(topicDateTime(""), "—");
  assert.deepEqual(productionEvidence(brief.missingEvidence), { needs: ["补充自己的工具测试记录"], collection: [brief.missingEvidence[0]] });
  assert.deepEqual(productionEvidence(["需要录制自己的口播逐字稿"]), { needs: ["需要录制自己的口播逐字稿"], collection: [] });
});


test("exact-ID source reads handle old servers, missing notes, auth failures and aborts", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { cloud } = await ssr.load("/src/features/content-factory/cloud.ts");
  let status = 200;
  let mode = "exact";
  const paths = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    const path = String(url).split("/api/cloud/content")[1]; paths.push(path);
    const exact = !path.includes("?");
    if (exact && status !== 200) return new Response(JSON.stringify({ detail: "Unavailable" }), { status });
    return new Response(JSON.stringify({ ok: true, data: exact ? { inspiration: { id: "owned/note", title: "Exact source", body: "Full caption", transcript: "Real ASR" } }
      : { items: mode === "missing" ? [{ id: "wrong-id", title: "Same title" }] : [{ id: "owned/note", title: "Old server source" }], nextCursor: null } }), { status: 200 });
  });
  assert.equal((await cloud.getInspiration("owned/note")).transcript, "Real ASR");
  assert.deepEqual(paths, ["/inspirations/owned%2Fnote"]);
  status = 404; paths.length = 0;
  assert.equal((await cloud.getInspiration("owned/note")).title, "Old server source");
  assert.equal(paths.length, 2);
  mode = "missing"; assert.equal(await cloud.getInspiration("owned/note"), null, "never match notes by similar titles");
  for (const code of [401, 403, 503]) {
    status = code; paths.length = 0;
    await assert.rejects(cloud.getInspiration("owned/note"), (error) => error.status === code);
    assert.equal(paths.length, 1, "auth/server failures are not hidden behind a library fallback");
  }
  const controller = new AbortController(); controller.abort(); paths.length = 0;
  await assert.rejects(cloud.getInspiration("owned/note", controller.signal), { name: "AbortError" });
  assert.equal(paths.length, 0);
});

test("source inspection exposes actual transcript and caption but cannot use or delete the note", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { InspirationDetail } = await ssr.load("/src/features/content-factory/InspirationDetail.tsx");
  const { factoryText } = await ssr.load("/src/features/content-factory/text.ts");
  const html = ssr.render(createElement(InspirationDetail, { item: { id: "read-only", title: "Original", sourceType: "keyword", mediaType: "video", body: "Collected caption", transcript: "Collected spoken words" }, tx: factoryText("zh-CN"), hasProject: false, readOnly: true, onBack() {} }));
  assert.ok(html.includes("Collected caption") && html.includes("Collected spoken words"));
  assert.doesNotMatch(html, /data-action="use-idea"|aria-label="删除"/);
});
