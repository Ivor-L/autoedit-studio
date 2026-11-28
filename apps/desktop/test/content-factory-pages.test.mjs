import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";

const at = "2026-11-21T08:00:00.000Z";
const count = (html, text) => html.split(text).length - 1;

test("content factory pages render their first frame in zh and en", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { ContentFactoryPage } = await ssr.load("/src/features/content-factory/ContentFactoryPage.tsx");
  // Every network call fails: the first frame must not depend on the cloud.
  t.mock.method(globalThis, "fetch", async () => { throw new TypeError("offline"); });
  ssr.store.resetFactoryForTests();
  const page = (id, lng) => ssr.render(createElement(ContentFactoryPage, { page: id }), lng);

  const inspiration = page("inspiration");
  assert.match(inspiration, /class="nexcut-hub-tab active" data-hub-tab="inspiration">灵感<\/button>/, "the selected capsule names the page");
  assert.ok(!inspiration.includes('<h1 class="page-title">'), "pages inside a hub drop their own title");
  for (const tab of ["inspiration", "projects"]) assert.ok(inspiration.includes(`data-hub-tab="${tab}"`), tab);
  for (const gone of ["scripts", "presenter", "works"]) assert.ok(!inspiration.includes(`data-hub-tab="${gone}"`), gone);
  assert.match(inspiration, /class="cf-composer-input"[^>]*aria-label="新灵感"[^>]*placeholder="粘贴视频 \/ 笔记链接，或写下一个想法，回车添加"/, "ideas are added inline");
  assert.match(inspiration, /<button[^>]*disabled=""[^>]*data-action="add-idea"[^>]*>添加<\/button>/, "an empty box cannot be submitted");
  assert.ok(!inspiration.includes('role="dialog"'), "no dialog for adding ideas");
  for (const label of ["灵感列表", "爆款雷达", "全部", "手动", "链接", "雷达"]) assert.ok(inspiration.includes(label), label);
  assert.ok(inspiration.includes('aria-busy="true"'), "the list shows a skeleton while loading");

  assert.ok(page("inspiration", "en").includes("write an idea; Enter to add"));
  assert.match(page("avatars"), /class="nexcut-hub-tab active" data-hub-tab="avatars">数字人形象<\/button>[\s\S]*新建形象/);
  const presets = page("presets");
  for (const tab of ["avatars", "styles", "presets", "materials"]) assert.ok(presets.includes(`data-hub-tab="${tab}"`), tab);
  assert.match(presets, /class="nexcut-hub-tab active" data-hub-tab="presets">/);
  assert.ok(!presets.includes('<h1 class="page-title">'), "presets lose their title inside the asset hub");
  assert.ok(page("avatars", "en").includes("New avatar"));
  const styles = page("styles");
  assert.match(styles, /class="nexcut-hub-tab active" data-hub-tab="styles">写作风格<\/button>[\s\S]*新建风格/);
  assert.ok(styles.includes('aria-label="打开风格文件夹"'));
  const projects = page("projects");
  assert.match(projects, /class="nexcut-hub-tab active" data-hub-tab="projects">项目<\/button>[\s\S]*新项目/);
  assert.ok(projects.includes("点一条灵感，或新建一个项目"));
  assert.ok(!projects.includes('role="dialog"'), "the new-project form opens only on request");
  assert.ok(page("projects", "en").includes("New project"));
});

test("smart edit and factory share text-only rough-cut and material options without source hints", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { EditPage } = await ssr.load("/src/features/autoedit/AutoeditPages.tsx");
  const { ContentFactoryPage } = await ssr.load("/src/features/content-factory/ContentFactoryPage.tsx");
  const { useAutoeditText } = await ssr.load("/src/features/autoedit/text.ts");
  t.mock.method(globalThis, "fetch", async () => { throw new TypeError("offline"); });
  ssr.store.resetFactoryForTests({
    version: 1,
    scripts: [{ id: "s-options", title: "", body: "Hello", projectId: "p-options", updatedAt: at }],
    projects: [{ id: "p-options", title: "Options", scriptId: "s-options", createdAt: at }],
  });
  ssr.store.setFactoryFocus({ projectId: "p-options" });
  for (const lng of ["zh-CN", "en"]) {
    let tx;
    function TextProbe() { tx = useAutoeditText(); return null; }
    ssr.render(createElement(TextProbe), lng);
    for (const element of [createElement(EditPage), createElement(ContentFactoryPage, { page: "projects" })]) {
      const html = ssr.render(element, lng).replaceAll("&amp;", "&");
      for (const [label, options, chosen] of [
        [tx.colTrim, Object.values(tx.trims), tx.trims.full],
        [tx.colMaterials, Object.values(tx.sources), tx.sources.stock],
      ]) {
        const group = html.match(new RegExp(`<div[^>]*role="radiogroup" aria-label="${label}">([\\s\\S]*?)</div>`))?.[1];
        assert.ok(group, label);
        assert.ok(!group.includes("<svg"), `${label} has text labels, not leading glyphs`);
        assert.equal(count(group, 'aria-checked="true"'), 1);
        for (const option of options) assert.ok(group.includes(`>${option}</button>`), option);
        assert.ok(group.includes(`aria-checked="true" class="settings-segment-item active">${chosen}</button>`));
      }
      for (const hint of Object.values(tx.sourceHints)) assert.ok(!html.includes(hint), "no material-source explanation");
    }
  }
});

test("a project page runs the whole flow: idea, script, presenter, edit", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { ContentFactoryPage } = await ssr.load("/src/features/content-factory/ContentFactoryPage.tsx");
  t.mock.method(globalThis, "fetch", async () => { throw new TypeError("offline"); });
  ssr.store.resetFactoryForTests({
    version: 1,
    scripts: [{ id: "s1", title: "被选中的稿", body: "大家好啊。", inspirationId: "i1", inspirationTitle: "爆款开头", projectId: "p1", mode: "ai", updatedAt: at }],
    projects: [{ id: "p1", title: "爆款开头", createdAt: at, inspirationId: "i1", inspirationTitle: "爆款开头", scriptId: "s1", avatarId: "a1" }],
  });
  ssr.store.setFactoryFocus({ projectId: "p1", from: "inspiration" });
  const html = ssr.render(createElement(ContentFactoryPage, { page: "projects" }));
  assert.match(html, /class="nexcut-hub-tab active" data-hub-tab="projects">项目<\/button>/);
  assert.ok(html.includes('data-action="project-back"') && html.includes('value="爆款开头"'), "back and the editable project name");
  const steps = [...html.matchAll(/data-step="(\w+)"/g)].map((match) => match[1]);
  assert.deepEqual(steps, ["inspiration", "script", "presenter", "edit"]);
  assert.match(html, /cf-step done [^"]*" data-step="inspiration"/);
  assert.match(html, /cf-step done [^"]*" data-step="script"/);
  assert.ok(html.includes("大家好啊。</textarea>"), "the script is edited in place");
  assert.ok(html.includes("5 字 · 约 1 秒"));
  for (const label of ["写作风格", "目标时长", "生成几版", "AI 生成", "在对话里写", "数字人形象", "粗剪", "开场", "背景音乐", "生成成片"]) {
    assert.ok(html.includes(label), label);
  }
  assert.ok(!html.includes('aria-label="标题"'), "the project name replaces the script title");
  assert.match(html, /<button[^>]*disabled=""[^>]*data-action="submit-presenter"/, "submit waits for the avatar list");
  assert.ok(!html.includes("普通话") && !html.includes("上传一段声音"), "the avatar speaks Mandarin with its own voice");
  assert.ok(html.includes("cf-video-slot"), "an empty frame marks where the final cut appears");
  for (const label of ["<strong>数字人</strong>", "<strong>成片</strong>", 'data-action="new-avatar"']) assert.ok(html.includes(label), label);
});

test("a project started from one sentence expands it; the avatar can be picked before the script", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { ContentFactoryPage } = await ssr.load("/src/features/content-factory/ContentFactoryPage.tsx");
  t.mock.method(globalThis, "fetch", async () => { throw new TypeError("offline"); });
  ssr.store.resetFactoryForTests({
    version: 1,
    scripts: [{ id: "s2", title: "", body: "", projectId: "p2", updatedAt: at }],
    projects: [{ id: "p2", title: "AI 口播三步", topic: "AI 口播三步走", createdAt: at, scriptId: "s2" }],
  });
  ssr.store.setFactoryFocus({ projectId: "p2" });
  const html = ssr.render(createElement(ContentFactoryPage, { page: "projects" }));
  assert.match(html, /data-step="inspiration"><div class="cf-step-head"><span class="cf-step-dot" aria-hidden="true"><\/span><strong>主题<\/strong>/);
  assert.ok(html.includes("AI 口播三步走</textarea>"), "the sentence stays editable");
  assert.ok(!/<button[^>]*disabled=""[^>]*><svg(?:(?!<button)[\s\S])*<\/svg> AI 生成/.test(html), "the sentence is enough to generate");
  assert.match(html, /cf-step missing " data-step="presenter"/, "no script yet: the avatar column stays open");
  assert.match(html, /<button[^>]*disabled=""[^>]*data-action="submit-presenter"/, "submit waits for a script");
});

test("projects list every project as a card with its four-step progress", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { ContentFactoryPage } = await ssr.load("/src/features/content-factory/ContentFactoryPage.tsx");
  t.mock.method(globalThis, "fetch", async () => { throw new TypeError("offline"); });
  ssr.store.resetFactoryForTests({
    version: 1,
    scripts: [{ id: "s1", title: "稿子", body: "正文内容", updatedAt: at }],
    projects: [
      { id: "p1", title: "第一条", createdAt: at, inspirationId: "i1", inspirationTitle: "灵感一", scriptId: "s1",
        presenterJobId: "pj", presenterStatus: "completed", presenterVideo: "https://oss.atomx.top/p.mp4",
        editJobId: "e1", editStatus: "done", editVideo: "http://127.0.0.1:47321/files/e1.mp4" },
      { id: "p2", title: "第二条", createdAt: at, presenterJobId: "job-1" },
    ],
  });
  const html = ssr.render(createElement(ContentFactoryPage, { page: "projects" }));
  assert.ok(!html.includes('cf-page-head in-hub"></div>'), "an empty header is not rendered inside a hub");
  assert.equal(count(html, 'class="cf-project-card"'), 2);
  assert.ok(html.includes('src="http://127.0.0.1:47321/files/e1.mp4"'), "a finished project previews its cut from cache");
  assert.equal(count(html, 'class="cf-dot done"'), 4, "p1: all four; p2: none yet");
  assert.equal(count(html, 'class="cf-dot running"'), 1, "p2's presenter job is still loading");
  assert.equal(count(html, 'aria-label="删除"'), 2, "every card can be deleted (with confirmation)");
});

test("an idea card opens its project and shows its progress", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { ContentFactoryPage } = await ssr.load("/src/features/content-factory/ContentFactoryPage.tsx");
  const shared = await ssr.load("/src/features/content-factory/shared.ts");
  t.after(() => shared.clearPolledCache());
  shared.primePolledCache("inspirations", [
    { id: "i1", title: "有项目的灵感", body: "正文", sourceType: "link", sourceUrl: "https://xhslink.com/a" },
    { id: "i2", title: "新灵感", body: "正文", sourceType: "text" },
  ]);
  ssr.store.resetFactoryForTests({
    version: 1,
    scripts: [{ id: "s1", title: "", body: "写好了", projectId: "p1", updatedAt: at }],
    projects: [{ id: "p1", title: "x", createdAt: at, inspirationId: "i1", scriptId: "s1" }],
  });
  const html = ssr.render(createElement(ContentFactoryPage, { page: "inspiration" }));
  assert.match(html, /data-inspiration="i1" data-status="scriptReady"><button type="button" class="cf-idea-open" aria-label="有项目的灵感"/);
  assert.match(html, /data-inspiration="i1" data-status="scriptReady"[\s\S]*?data-idea-status="scriptReady">文案已完成</, "the idea shows where its project stands");
  assert.match(html, /data-inspiration="i2" data-status="new"[\s\S]*?data-idea-status="new">未开始</);
  assert.equal(count(html, 'aria-label="原链接"'), 1, "the source link sits in the hover corner");
  assert.ok(!html.includes("写文案"), "the whole card is the way in");
});

test("the radar form starts editable with every platform on", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { RadarPanel } = await ssr.load("/src/features/content-factory/RadarPanel.tsx");
  const { factoryText } = await ssr.load("/src/features/content-factory/text.ts");
  const html = ssr.render(createElement(RadarPanel, { tx: factoryText("zh-CN"), onRan() {} }));
  for (const label of ["自我介绍", "AI 生成关键词", "关键词", "对标博主", "更新频率", "保存", "立即更新"]) assert.ok(html.includes(label), label);
  assert.equal(count(html, 'aria-pressed="true"'), 3, "小红书 / 抖音 / 视频号");
  assert.match(html, /disabled=""><svg(?:(?!<button)[\s\S])*<\/svg> 立即更新/, "a run needs keywords or creators");
});

test("cloud failures render as one inline line; login gets the sign-in hint", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { ErrorNote, errorText } = await ssr.load("/src/features/content-factory/FactoryParts.tsx");
  const { CloudError } = await ssr.load("/src/features/content-factory/cloud.ts");
  const { factoryText } = await ssr.load("/src/features/content-factory/text.ts");
  const zh = factoryText("zh-CN");
  assert.match(ssr.render(createElement(ErrorNote, { error: new CloudError("login", ""), tx: zh })), /role="alert">NexCut 登录已失效<button[^>]*data-action="recheck-login"[^>]*>重新登录</);
  assert.equal(errorText("请先登录 NexCut 账号", factoryText("en")), "Your NexCut sign-in expired", "usePolled's text form too");
  assert.equal(errorText(new CloudError("engine", ""), zh), "剪辑引擎没在运行");
  assert.equal(errorText(new CloudError("credits", ""), zh), "积分不足，请先充值");
  assert.equal(ssr.render(createElement(ErrorNote, { error: null, tx: zh })), "");
});

test("我有文案 shows only the pasted script; a script written before the switch opens that way", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { ContentFactoryPage } = await ssr.load("/src/features/content-factory/ContentFactoryPage.tsx");
  t.mock.method(globalThis, "fetch", async () => { throw new TypeError("offline"); });
  ssr.store.resetFactoryForTests({
    version: 1,
    scripts: [{ id: "s3", title: "", body: "我自己写的稿子。", projectId: "p3", updatedAt: at }],
    projects: [{ id: "p3", title: "自带文案", createdAt: at, scriptId: "s3", topic: "自带文案" }],
  });
  ssr.store.setFactoryFocus({ projectId: "p3" });
  const html = ssr.render(createElement(ContentFactoryPage, { page: "projects" }));
  assert.match(html, /aria-checked="true"[^>]*data-script-mode="own"/, "a script that already has text opens as 我有文案");
  assert.ok(html.includes("我自己写的稿子。</textarea>"));
  for (const label of ["写作风格", "目标时长", "生成几版", "在对话里写"]) assert.ok(!html.includes(label), `no ${label}`);
  const model = await ssr.load("/src/features/content-factory/contentModel.ts");
  assert.equal(model.scriptMode({ body: "" }), "ai");
  assert.equal(model.scriptMode({ body: "有字" }), "own");
  assert.equal(model.scriptMode({ body: "有字", mode: "ai" }), "ai");
});

test("the avatar column shows at most six; past that, five (the chosen one among them) and 更多", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { shownAvatars } = await ssr.load("/src/features/content-factory/PresenterForm.tsx");
  const list = (n) => Array.from({ length: n }, (_, index) => ({ id: `a${index + 1}` }));
  const ids = (value) => value.shown.map((item) => item.id);
  assert.deepEqual(ids(shownAvatars(list(6), "")), ["a1", "a2", "a3", "a4", "a5", "a6"]);
  assert.equal(shownAvatars(list(6), "").more, false);
  assert.deepEqual(ids(shownAvatars(list(9), "a2")), ["a1", "a2", "a3", "a4", "a5"]);
  assert.equal(shownAvatars(list(9), "a2").more, true);
  assert.deepEqual(ids(shownAvatars(list(9), "a8")), ["a1", "a2", "a3", "a4", "a8"], "a chosen avatar from 更多 stays visible");
});
