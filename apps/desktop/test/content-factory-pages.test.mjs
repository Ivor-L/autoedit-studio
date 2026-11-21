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
  for (const tab of ["inspiration", "scripts", "presenter", "works"]) assert.ok(inspiration.includes(`data-hub-tab="${tab}"`), tab);
  assert.ok(inspiration.includes("新灵感"));
  for (const label of ["灵感列表", "爆款雷达", "全部", "手动", "链接", "雷达"]) assert.ok(inspiration.includes(label), label);
  assert.ok(inspiration.includes('aria-busy="true"'), "the list shows a skeleton while loading");

  assert.ok(page("inspiration", "en").includes("New idea"));
  assert.match(page("avatars"), /class="nexcut-hub-tab active" data-hub-tab="avatars">数字人形象<\/button>[\s\S]*新建形象/);
  const presets = page("presets");
  for (const tab of ["avatars", "styles", "presets", "materials"]) assert.ok(presets.includes(`data-hub-tab="${tab}"`), tab);
  assert.match(presets, /class="nexcut-hub-tab active" data-hub-tab="presets">/);
  assert.ok(!presets.includes('<h1 class="page-title">'), "presets lose their title inside the asset hub");
  assert.ok(page("avatars", "en").includes("New avatar"));
  const styles = page("styles");
  assert.match(styles, /class="nexcut-hub-tab active" data-hub-tab="styles">写作风格<\/button>[\s\S]*新建风格/);
  assert.ok(styles.includes('aria-label="打开风格文件夹"'));
  assert.match(page("presenter"), /class="nexcut-hub-tab active" data-hub-tab="presenter">口播<\/button>[\s\S]*新建口播/);
  assert.ok(!page("presenter").includes('role="dialog"'), "the presenter form opens only on request");

  const scripts = page("scripts");
  assert.ok(scripts.includes("新文案"));
  assert.ok(scripts.includes("还没有文案"));
  const works = page("works");
  assert.ok(works.includes("从灵感或文案开始一条内容"));
});

test("scripts open the draft another page focused, with the editor actions", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { ContentFactoryPage } = await ssr.load("/src/features/content-factory/ContentFactoryPage.tsx");
  ssr.store.resetFactoryForTests({
    version: 1,
    scripts: [
      { id: "s-new", title: "最新的稿", body: "", updatedAt: at },
      { id: "s-linked", title: "被选中的稿", body: "大家好啊。", inspirationId: "i1", inspirationTitle: "爆款开头", updatedAt: at },
    ],
    projects: [],
  });
  ssr.store.setFactoryFocus({ scriptId: "s-linked" });
  const html = ssr.render(createElement(ContentFactoryPage, { page: "scripts" }));
  assert.ok(html.includes('value="被选中的稿"'), "the focused draft is in the editor");
  assert.ok(html.includes("爆款开头"), "the linked inspiration is shown");
  assert.ok(html.includes("5 字 · 约 1 秒"), "character count and spoken length");
  for (const label of ["写作风格", "不使用", "目标时长", "60 秒", "要求", "生成几版", "AI 生成", "在对话里写", "做口播"]) {
    assert.ok(html.includes(label), label);
  }
  assert.equal(count(html, 'aria-current="true"'), 1);
  assert.match(html, /aria-current="true"[^>]*><strong>被选中的稿/);

  ssr.store.takeFactoryFocus();
  const fallback = ssr.render(createElement(ContentFactoryPage, { page: "scripts" }));
  assert.ok(fallback.includes('value="最新的稿"'), "without focus the newest draft opens");
  assert.match(fallback, /disabled=""><svg(?:(?!<button)[\s\S])*<\/svg> 做口播/, "an empty draft cannot go to presenter");
});

test("presenter opens prefilled when a script was handed over", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { ContentFactoryPage } = await ssr.load("/src/features/content-factory/ContentFactoryPage.tsx");
  ssr.store.resetFactoryForTests();
  ssr.store.setFactoryFocus({ presenterScript: "今天聊聊口播怎么写", presenterProjectId: "p1" });
  const html = ssr.render(createElement(ContentFactoryPage, { page: "presenter" }));
  assert.match(html, /role="dialog" aria-modal="true" aria-label="新建口播"/);
  assert.ok(html.includes("今天聊聊口播怎么写</textarea>"));
  for (const label of ["数字人形象", "普通话", "粤语", "用形象的声音", "上传一段声音", "提交"]) assert.ok(html.includes(label), label);
  assert.match(html, /<button[^>]*disabled=""[^>]*>提交<\/button>/, "submit waits for an avatar");
  assert.ok(html.includes('aria-checked="true"'), "a language and a voice are preselected");
});

test("works shows each project's pipeline with stage states and actions", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { ContentFactoryPage } = await ssr.load("/src/features/content-factory/ContentFactoryPage.tsx");
  ssr.store.resetFactoryForTests({
    version: 1,
    scripts: [{ id: "s1", title: "稿子", body: "正文内容", updatedAt: at }],
    projects: [
      { id: "p1", title: "第一条", createdAt: at, inspirationId: "i1", inspirationTitle: "灵感一", scriptId: "s1" },
      { id: "p2", title: "第二条", createdAt: at, presenterJobId: "job-1" },
    ],
  });
  const html = ssr.render(createElement(ContentFactoryPage, { page: "works" }));
  assert.match(html, /class="nexcut-hub-tab active" data-hub-tab="works">成片<\/button>/);
  assert.ok(!html.includes('cf-page-head in-hub"></div>'), "an empty header is not rendered inside a hub");
  assert.ok(html.includes("第一条") && html.includes("第二条"));
  for (const stage of ["灵感", "文案", "口播", "剪辑"]) assert.equal(count(html, `${stage}<em>`), 2, stage);
  assert.match(html, /cf-stage done" title="灵感一"/);
  assert.equal(count(html, "已完成"), 2, "p1: inspiration + script");
  assert.equal(count(html, "进行中"), 1, "p2's presenter job is still loading");
  assert.ok(html.includes("打开文案") && html.includes("做口播") && html.includes("查看口播"));
  assert.equal(count(html, 'aria-label="删除"'), 2, "every row can be deleted (with confirmation)");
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
