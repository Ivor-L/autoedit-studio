import assert from "node:assert/strict";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";

const at = "2026-11-21T08:00:00.000Z";
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function rejection(promise) {
  try { await promise; } catch (error) { return error; }
  assert.fail("expected the promise to reject");
}

test("clicking an idea opens its one project, creating it with a linked draft the first time", async (t) => {
  const ssr = await contentFactorySsr(t);
  const flows = await ssr.load("/src/features/content-factory/flows.ts");
  ssr.store.resetFactoryForTests();
  ssr.useAppStore.setState({ page: "inspiration", navStack: [{ page: "inspiration" }], navIndex: 0 });

  const projectId = await flows.openInspiration({ id: "insp-1", title: "三秒开头公式" });
  const { state, focus } = ssr.snapshot();
  assert.deepEqual(focus, { projectId, from: "inspiration" }, "Back returns to the idea list");
  assert.equal(ssr.useAppStore.getState().page, "projects");
  const [project] = state.projects;
  const [draft] = state.scripts;
  assert.deepEqual(
    { id: project.id, title: project.title, inspirationId: project.inspirationId, inspirationTitle: project.inspirationTitle, scriptId: project.scriptId },
    { id: projectId, title: "三秒开头公式", inspirationId: "insp-1", inspirationTitle: "三秒开头公式", scriptId: draft.id },
  );
  assert.deepEqual(
    { title: draft.title, body: draft.body, inspirationId: draft.inspirationId, projectId: draft.projectId },
    { title: "三秒开头公式", body: "", inspirationId: "insp-1", projectId },
  );

  // One idea, one project: opening it again reuses the project.
  assert.equal(await flows.openInspiration({ id: "insp-1", title: "改过的标题" }), projectId);
  assert.equal(ssr.snapshot().state.projects.length, 1);
  assert.equal(ssr.snapshot().state.scripts.length, 1);
});

test("choosing one idea concurrently creates only one project and script", async (t) => {
  const ssr = await contentFactorySsr(t);
  const flows = await ssr.load("/src/features/content-factory/flows.ts");
  ssr.store.resetFactoryForTests();
  const idea = { id: "same-idea", title: "快速选用" };
  const ids = await Promise.all([flows.projectForInspiration(idea), flows.projectForInspiration(idea)]);
  assert.equal(ids[0], ids[1]);
  assert.equal(ssr.snapshot().state.projects.length, 1);
  assert.equal(ssr.snapshot().state.scripts.length, 1);
});

test("projects start from a sentence, a script, a style or an avatar", async (t) => {
  const ssr = await contentFactorySsr(t);
  const flows = await ssr.load("/src/features/content-factory/flows.ts");
  ssr.store.resetFactoryForTests();

  const fromTopic = await flows.createProject({ topic: "  普通人怎么用 AI 做口播，三个步骤讲清楚并且给出例子  " });
  let { state } = ssr.snapshot();
  const topicProject = state.projects.find((item) => item.id === fromTopic);
  assert.equal(topicProject.topic, "普通人怎么用 AI 做口播，三个步骤讲清楚并且给出例子");
  assert.equal(topicProject.title, "普通人怎么用 AI 做口播，三个步骤讲清楚并且给…", "the title is the sentence, shortened");
  assert.equal(state.scripts.find((item) => item.id === topicProject.scriptId).body, "", "the script is generated in the project");

  const fromScript = await flows.createProject({ body: "大家好，今天聊开头。\n第二段。" });
  ({ state } = ssr.snapshot());
  const scriptProject = state.projects.find((item) => item.id === fromScript);
  assert.equal(scriptProject.title, "大家好，今天聊开头。");
  assert.equal(scriptProject.topic, undefined);
  assert.equal(state.scripts.find((item) => item.id === scriptProject.scriptId).body, "大家好，今天聊开头。\n第二段。");

  const styled = await flows.startProjectWithStyle("公众号");
  ({ state } = ssr.snapshot());
  assert.equal(state.scripts.find((item) => item.projectId === styled).styleName, "公众号");
  assert.deepEqual(ssr.snapshot().focus, { projectId: styled });
  assert.equal(ssr.useAppStore.getState().page, "projects");

  const withAvatar = await flows.startProjectWithAvatar("avatar-9");
  assert.equal(ssr.snapshot().state.projects.find((item) => item.id === withAvatar).avatarId, "avatar-9");
  assert.equal(ssr.snapshot().state.projects.length, 4);

  // A new presenter job replaces the old one and resets the edit step.
  ssr.store.patchProject(fromScript, { presenterJobId: "old", presenterStatus: "completed", editJobId: "e1", editStatus: "done", editVideo: "v" });
  await flows.recordPresenterJob(fromScript, "new");
  const redone = ssr.snapshot().state.projects.find((item) => item.id === fromScript);
  assert.deepEqual(
    [redone.presenterJobId, redone.presenterStatus, redone.editJobId, redone.editStatus, redone.editVideo],
    ["new", "queued", undefined, undefined, undefined],
  );

  // Deleting a project deletes its script.
  ssr.store.deleteProject(fromScript);
  assert.ok(!ssr.snapshot().state.scripts.some((item) => item.id === scriptProject.scriptId));
});

test("deleting a manual project removes its source once; radar sources remain reusable", async (t) => {
  const ssr = await contentFactorySsr(t);
  const flows = await ssr.load("/src/features/content-factory/flows.ts");
  ssr.store.resetFactoryForTests();
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, init = {}) => { calls.push([url, init.method]); return json(200, { ok: true, data: null }); });
  const manual = { id: "manual-source", title: "手动", body: "想法", sourceType: "text" };
  const id = await flows.projectForInspiration(manual);
  await flows.deleteContentProject(ssr.snapshot().state.projects.find((item) => item.id === id), manual);
  assert.equal(ssr.snapshot().state.projects.length, 0);
  assert.equal(ssr.snapshot().state.scripts.length, 0);
  assert.equal(calls.filter(([url, method]) => url.endsWith("/inspirations/manual-source") && method === "DELETE").length, 1);
  const radar = { id: "radar-source", title: "雷达", body: "", sourceType: "keyword" };
  await assert.rejects(flows.projectForInspiration(radar), /Choose a breakdown topic first/, "historical radar never starts writing from its original title");
  const radarId = await flows.createProject({ inspirationId: radar.id, topic: "Our deliberate topic" });
  await flows.deleteContentProject(ssr.snapshot().state.projects.find((item) => item.id === radarId), radar);
  assert.ok(!calls.some(([url]) => url.includes("radar-source")), "deleting a project does not delete a radar source");
});

test("a failed manual-source deletion preserves its project and draft for retry", async (t) => {
  const ssr = await contentFactorySsr(t);
  const flows = await ssr.load("/src/features/content-factory/flows.ts");
  ssr.store.resetFactoryForTests();
  const source = { id: "cannot-delete", title: "待重试", body: "", sourceType: "text" };
  const id = await flows.projectForInspiration(source);
  t.mock.method(globalThis, "fetch", async () => json(503, { detail: "Temporary failure" }));
  await assert.rejects(flows.deleteContentProject(ssr.snapshot().state.projects[0], source));
  assert.equal(ssr.snapshot().state.projects[0].id, id);
  assert.equal(ssr.snapshot().state.scripts.length, 1);
  t.mock.method(globalThis, "fetch", async () => json(404, { detail: "Already deleted" }));
  await flows.deleteContentProject(ssr.snapshot().state.projects[0], source);
  assert.equal(ssr.snapshot().state.projects.length, 0, "an already removed source does not strand the project");
});

test("scripts from the old 文案 page are adopted as projects, once", async (t) => {
  const ssr = await contentFactorySsr(t);
  const store = await ssr.load("/src/features/content-factory/store.ts");
  const loaded = store.normalizeFactory({
    version: 1,
    scripts: [
      { id: "loose", title: "独立稿", body: "正文", updatedAt: at },
      { id: "linked", title: "有项目", body: "x", projectId: "p-old", updatedAt: at },
      { id: "owned", title: "已归属", body: "y", updatedAt: at },
    ],
    projects: [
      { id: "p-old", title: "旧项目", createdAt: at, presenterJobId: "pj" },
      { id: "p-owner", title: "拥有者", createdAt: at, scriptId: "owned" },
    ],
  });
  assert.equal(loaded.projects.length, 3, "one new project for the loose script");
  const adopted = loaded.projects.find((item) => item.id === "project-of-loose");
  assert.deepEqual({ title: adopted.title, scriptId: adopted.scriptId }, { title: "独立稿", scriptId: "loose" });
  assert.equal(loaded.scripts.find((item) => item.id === "loose").projectId, "project-of-loose");
  assert.equal(loaded.projects.find((item) => item.id === "p-old").scriptId, "linked", "a project that lost its script link gets it back");
  assert.deepEqual(store.normalizeFactory(loaded), loaded, "loading again changes nothing");
});

test("送去剪辑 imports the presenter video and starts an edit job with the editing defaults", async (t) => {
  const ssr = await contentFactorySsr(t);
  const flows = await ssr.load("/src/features/content-factory/flows.ts");
  ssr.store.resetFactoryForTests({ version: 1, scripts: [], projects: [{ id: "p1", title: "第一条", createdAt: at, presenterJobId: "pj" }] });
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, init = {}) => {
    calls.push({ url, method: init.method ?? "GET", body: init.body ? JSON.parse(init.body) : undefined });
    if (url.endsWith("/api/uploads/from-url")) return json(200, { upload: "uploads/abc.mp4" });
    if (url.endsWith("/api/presets")) return json(200, [{ id: "finance" }, { id: "serif" }]);
    if (url.endsWith("/api/jobs")) return json(200, { id: "edit-7", status: "queued" });
    return json(404, {});
  });
  const job = await flows.sendProjectToEdit("p1", "https://cdn.example/presenter.mp4", "第一条");
  assert.equal(job.id, "edit-7");
  assert.deepEqual(calls[0], { url: "http://127.0.0.1:47321/api/uploads/from-url", method: "POST", body: { url: "https://cdn.example/presenter.mp4" } });
  assert.deepEqual(calls[2].body, {
    upload: "uploads/abc.mp4", preset: "finance", title: "第一条",
    materials: "stock", output: "draft", trim: "full", bgm: "auto", hook: "none", review: false,
  });
  assert.equal(ssr.snapshot().state.projects[0].editJobId, "edit-7");
  assert.equal(flows.pickPreset([{ id: "a" }, { id: "b" }], "b"), "b", "the last preset of the editing page wins");
  assert.equal(flows.pickPreset([{ id: "a" }], "gone"), "a");
  assert.equal(flows.pickPreset([], null), null);
});

test("生成成片: the ready presenter video goes to smart edit once, with the options chosen", async (t) => {
  const ssr = await contentFactorySsr(t);
  const flows = await ssr.load("/src/features/content-factory/flows.ts");
  flows.resetAutoHandoffForTests();
  const editChoices = { preset: "serif", trim: "pauses", materials: "mine", materialsFolder: "f1", hook: "spot", output: "video", bgm: "none" };
  const project = { id: "p9", title: "第九条", createdAt: at, presenterJobId: "pj9", editChoices };
  ssr.store.resetFactoryForTests({ version: 1, scripts: [], projects: [project] });
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, init = {}) => {
    calls.push({ url, body: init.body ? JSON.parse(init.body) : undefined });
    if (url.endsWith("/api/uploads/from-url")) return json(200, { upload: "uploads/p9.mp4" });
    if (url.endsWith("/api/presets")) return json(200, [{ id: "finance" }, { id: "serif" }]);
    if (url.endsWith("/api/jobs")) return json(200, { id: "edit-9", status: "queued" });
    return json(404, {});
  });
  await Promise.all([flows.autoSendToEdit(project, "https://cdn.example/p9.mp4"), flows.autoSendToEdit(project, "https://cdn.example/p9.mp4")]);
  const jobs = calls.filter((call) => call.url.endsWith("/api/jobs"));
  assert.equal(jobs.length, 1, "handed off once, however often it is asked");
  assert.deepEqual(jobs[0].body, {
    upload: "uploads/p9.mp4", preset: "serif", title: "第九条",
    materials: "mine", materialsFolder: "f1", output: "video", trim: "pauses", bgm: "none", hook: "spot", review: false,
  });
  assert.equal(ssr.snapshot().state.projects[0].editJobId, "edit-9");

  // An old engine: the reason is kept on the project and nothing is tried again by itself.
  flows.resetAutoHandoffForTests();
  const other = { id: "p10", title: "第十条", createdAt: at, presenterJobId: "pj10", editChoices };
  ssr.store.resetFactoryForTests({ version: 1, scripts: [], projects: [other] });
  t.mock.method(globalThis, "fetch", async () => json(404, {}));
  await flows.autoSendToEdit(other, "https://cdn.example/p10.mp4");
  assert.equal(ssr.snapshot().state.projects[0].editHandoffError, "unsupported");
  await flows.autoSendToEdit(ssr.snapshot().state.projects[0], "https://cdn.example/p10.mp4");
  assert.equal(ssr.snapshot().state.projects[0].editJobId, undefined);
});

test("送去剪辑 failures say why: old engine, engine down, no preset", async (t) => {
  const ssr = await contentFactorySsr(t);
  const flows = await ssr.load("/src/features/content-factory/flows.ts");
  const { handoffErrorText } = await ssr.load("/src/features/content-factory/FactoryParts.tsx");
  const { factoryText } = await ssr.load("/src/features/content-factory/text.ts");
  const zh = factoryText("zh-CN");
  ssr.store.resetFactoryForTests({ version: 1, scripts: [], projects: [{ id: "p1", title: "", createdAt: at }] });
  let route = () => json(404, { error: "not found" });
  t.mock.method(globalThis, "fetch", async (url) => route(url));

  const old = await rejection(flows.sendProjectToEdit("p1", "https://cdn.example/v.mp4", "x"));
  assert.equal(old.kind, "unsupported");
  assert.equal(handoffErrorText(old, zh), "剪辑引擎版本过旧，暂不支持直接导入口播视频");

  route = () => { throw new TypeError("fetch failed"); };
  const down = await rejection(flows.importPresenterVideo("https://cdn.example/v.mp4", "x"));
  assert.equal(handoffErrorText(down, zh), "剪辑引擎没在运行");

  route = (url) => (url.endsWith("/api/presets") ? json(200, []) : json(200, { upload: "u.mp4" }));
  const empty = await rejection(flows.importPresenterVideo("https://cdn.example/v.mp4", "x"));
  assert.equal(handoffErrorText(empty, zh), "还没有剪辑预设");

  route = () => json(500, { error: "disk full" });
  const failed = await rejection(flows.importPresenterVideo("https://cdn.example/v.mp4", "x"));
  assert.equal(handoffErrorText(failed, zh), "disk full");
  assert.equal(ssr.snapshot().state.projects[0].editJobId, undefined, "a failed hand-off records nothing");
});

test("content rules: sources, job states, spoken length, pipeline, prompts", async (t) => {
  const ssr = await contentFactorySsr(t);
  const model = await ssr.load("/src/features/content-factory/contentModel.ts");
  // Real backend values: text (pasted), link (link job), keyword/creator (radar collection).
  assert.equal(model.inspirationSource({ sourceType: "text" }), "manual");
  assert.equal(model.inspirationSource({ sourceType: "link" }), "link");
  assert.equal(model.inspirationSource({ sourceType: "keyword" }), "radar");
  assert.equal(model.inspirationSource({ sourceType: "creator" }), "radar");
  assert.equal(model.inspirationSource({ sourceType: "MANUAL" }), "manual");
  assert.equal(model.inspirationSource({ sourceType: "" }), "manual");
  assert.equal(model.inspirationSnippet({ analysis: { hook: "钩子" }, summary: "摘要", body: "正文" }), "钩子");
  assert.equal(model.inspirationSnippet({ body: "很长".repeat(60) }, 10), `${"很长".repeat(5)}…`);
  assert.equal(model.inspirationSnippet({ title: "AI真的可以剪视频吗", body: "AI真的可以剪视频吗" }), "", "do not repeat the title as a snippet");
  assert.equal(model.inspirationSnippet({ title: "AI 真的可以剪视频吗？", body: "AI真的可以剪视频吗?" }), "", "ignore whitespace and terminal punctuation for duplication");
  assert.equal(model.inspirationSnippet({ title: "AI剪辑", analysis: { hook: "AI剪辑" }, summary: "三个具体步骤", body: "完整正文" }), "三个具体步骤", "fall through duplicated hook to useful context");
  assert.equal(model.inspirationSnippet({ title: "AI剪辑", summary: "AI剪辑", body: "AI剪辑的三个具体步骤" }), "AI剪辑的三个具体步骤", "preserve genuinely additional text");

  for (const [status, state] of [["completed", "done"], ["processing", "running"], ["queued", "queued"], ["failed", "failed"], ["cancelled", "failed"], ["review", "running"]]) {
    assert.equal(model.jobState(status), state, status);
  }
  assert.deepEqual(model.scriptStats("大家 好\n今天讲开头"), { chars: 8, seconds: 2 });

  // The backend takes the idea or a topic, never both (422 "只能二选一"), and topics of 2+ chars.
  assert.deepEqual(model.scriptSubject("insp-1", "项目标题"), { inspirationId: "insp-1" });
  assert.deepEqual(model.scriptSubject(undefined, "  三秒开头  "), { topic: "三秒开头" });
  assert.equal(model.scriptSubject(undefined, "a"), null);
  assert.equal(model.scriptSubject(undefined, "  "), null);
  // Style: only the six fields, each cut to the backend's 1200-char limit.
  const style = model.boundedStyle({ languageDna: "长".repeat(2000), writingDna: "简短", extra: "x", materialStrategy: "" });
  assert.deepEqual(Object.keys(style).sort(), ["languageDna", "writingDna"]);
  assert.equal(style.languageDna.length, 1200);
  assert.equal(model.boundedStyle({ other: "x" }), undefined);
  assert.deepEqual(model.scriptStats("字".repeat(270)), { chars: 270, seconds: 60 });

  const project = { id: "p", title: "", createdAt: at, inspirationId: "i", scriptId: "s", presenterJobId: "pj", editJobId: "e" };
  assert.deepEqual(model.pipelineStages({ project, script: { id: "s", body: "有内容" }, presenterStatus: "completed", editStatus: "running" }),
    { inspiration: "done", script: "done", presenter: "done", edit: "running" });
  assert.deepEqual(model.pipelineStages({ project: { id: "p", scriptId: "s" }, script: { id: "s", body: " " } }),
    { inspiration: "missing", script: "draft", presenter: "missing", edit: "missing" });
  assert.equal(model.pipelineStages({ project, presenterStatus: "cancelled" }).presenter, "failed");

  assert.deepEqual(model.parseLinks("https://a.cn/1\n not a link\nhttps://a.cn/1\n http://b.cn/x "), ["https://a.cn/1", "http://b.cn/x"]);
  const writing = model.chatScriptPrompt({ title: "开头怎么写", styleName: "公众号", durationSeconds: 60, requirement: "口语" });
  assert.match(writing, /主题：开头怎么写/);
  assert.match(writing, /约 60 秒（按每秒 4.5 字，约 270 字）/);
  assert.match(writing, /nexcut-writing-style[\s\S]*写作风格\/公众号\//);
  const distill = model.styleDistillPrompt({ name: "朋友圈", links: ["https://mp.weixin.qq.com/s/x"], pastedText: true });
  assert.match(distill, /「本地写作风格」技能（nexcut-writing-style）处理我的写作风格「朋友圈」/);
  assert.match(distill, /- https:\/\/mp\.weixin\.qq\.com\/s\/x/);
  assert.match(distill, /writing-dna-skill 提炼/);
  assert.match(model.styleDistillPrompt({ name: "x", again: true }), /重新提炼/);
});
