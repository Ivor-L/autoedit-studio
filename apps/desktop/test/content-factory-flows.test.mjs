import assert from "node:assert/strict";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";

const at = "2026-11-21T08:00:00.000Z";
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function rejection(promise) {
  try { await promise; } catch (error) { return error; }
  assert.fail("expected the promise to reject");
}

test("写文案 from an idea links a project and a draft, then opens the draft in scripts", async (t) => {
  const ssr = await contentFactorySsr(t);
  const flows = await ssr.load("/src/features/content-factory/flows.ts");
  ssr.store.resetFactoryForTests();
  ssr.useAppStore.setState({ page: "inspiration", navStack: [{ page: "inspiration" }], navIndex: 0 });

  const { projectId, scriptId } = await flows.startScriptFromInspiration({ id: "insp-1", title: "三秒开头公式" });
  const { state, focus } = ssr.snapshot();
  assert.deepEqual(focus, { scriptId });
  assert.equal(ssr.useAppStore.getState().page, "scripts");
  const [project] = state.projects;
  const [draft] = state.scripts;
  assert.deepEqual(
    { id: project.id, inspirationId: project.inspirationId, inspirationTitle: project.inspirationTitle, scriptId: project.scriptId },
    { id: projectId, inspirationId: "insp-1", inspirationTitle: "三秒开头公式", scriptId },
  );
  assert.deepEqual(
    { id: draft.id, title: draft.title, body: draft.body, inspirationId: draft.inspirationId, projectId: draft.projectId },
    { id: scriptId, title: "三秒开头公式", body: "", inspirationId: "insp-1", projectId },
  );

  // 做口播 from that draft reuses its project and hands the text to the presenter page.
  const written = { ...draft, body: "大家好，今天讲开头。" };
  assert.equal(await flows.presenterFromScript(written, state.projects), projectId);
  assert.deepEqual(ssr.snapshot().focus, { presenterScript: "大家好，今天讲开头。", presenterProjectId: projectId });
  assert.equal(ssr.useAppStore.getState().page, "presenter");
  assert.equal(ssr.snapshot().state.projects.length, 1);
});

test("做口播 from a loose draft creates the project that follows it", async (t) => {
  const ssr = await contentFactorySsr(t);
  const flows = await ssr.load("/src/features/content-factory/flows.ts");
  ssr.store.resetFactoryForTests({ version: 1, scripts: [{ id: "s1", title: "独立稿", body: "正文", updatedAt: at }], projects: [] });
  const projectId = await flows.presenterFromScript({ id: "s1", title: "独立稿", body: "正文", updatedAt: at }, []);
  const { state } = ssr.snapshot();
  assert.equal(state.projects[0].id, projectId);
  assert.equal(state.projects[0].scriptId, "s1");
  assert.equal(state.scripts.find((item) => item.id === "s1").projectId, projectId, "the draft remembers its project");

  const styled = await flows.startScriptWithStyle("公众号");
  const next = ssr.snapshot();
  assert.equal(next.state.scripts[0].styleName, "公众号");
  assert.deepEqual(next.focus, { scriptId: styled });
  assert.equal(ssr.useAppStore.getState().page, "scripts");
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
    materials: "stock", output: "both", trim: "full", bgm: "auto", hook: "none", review: false,
  });
  assert.equal(ssr.snapshot().state.projects[0].editJobId, "edit-7");
  assert.equal(flows.pickPreset([{ id: "a" }, { id: "b" }], "b"), "b", "the last preset of the editing page wins");
  assert.equal(flows.pickPreset([{ id: "a" }], "gone"), "a");
  assert.equal(flows.pickPreset([], null), null);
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

  for (const [status, state] of [["completed", "done"], ["processing", "running"], ["queued", "queued"], ["failed", "failed"], ["cancelled", "failed"], ["review", "running"]]) {
    assert.equal(model.jobState(status), state, status);
  }
  assert.deepEqual(model.scriptStats("大家 好\n今天讲开头"), { chars: 8, seconds: 2 });
  assert.deepEqual(model.scriptStats("字".repeat(270)), { chars: 270, seconds: 60 });

  const project = { id: "p", title: "", createdAt: at, inspirationId: "i", scriptId: "s", presenterJobId: "pj", editJobId: "e" };
  assert.deepEqual(model.pipelineStages({ project, script: { id: "s", body: "有内容" }, presenterStatus: "completed", editStatus: "running" }),
    { inspiration: "done", script: "done", presenter: "done", edit: "running" });
  assert.deepEqual(model.pipelineStages({ project: { id: "p", scriptId: "s" }, script: { id: "s", body: " " } }),
    { inspiration: "missing", script: "running", presenter: "missing", edit: "missing" });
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
