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
  assert.ok(!inspiration.includes('id="nexcut-hub-tab-'), "one page in the factory: a plain title, no tabs");
  assert.ok(!inspiration.includes('<h1 class="page-title">'), "the idea page starts with the add box, no title");
  for (const gone of ["scripts", "presenter", "works"]) assert.ok(!inspiration.includes(`id="nexcut-hub-tab-${gone}"`), gone);
  assert.match(inspiration, /class="[^"]*cf-composer-input"[^>]*aria-label="新作品想法"[^>]*placeholder="粘贴参考链接，或记下一个内容想法"/, "ideas are added inline");
  assert.match(inspiration, /<button[^>]*disabled=""[^>]*data-action="add-idea"[^>]*aria-label="添加"/, "empty circular add action keeps its accessible name");
  assert.match(inspiration, /rows="1"[^>]*aria-label="新作品想法"/, "the chat bar starts with one row");
  assert.ok(!inspiration.includes('role="dialog"'), "no dialog for adding ideas");
  for (const label of ["我的作品", "找灵感"]) assert.ok(inspiration.includes(label), label);
  assert.ok(inspiration.includes('data-factory-skeleton="grid"'), "initial cloud-only load has a structured skeleton");
  assert.ok(!inspiration.includes("cf-skel-card"), "initial skeleton is structural, not eight blocking cards");

  assert.ok(page("inspiration", "en").includes("write an idea; Enter to add"));
  assert.match(page("avatars"), /id="nexcut-hub-tab-avatars"[^>]*aria-selected="true"[^>]*>数字人形象<\/button>[\s\S]*新建形象/);
  assert.ok(!page("avatars").includes('<h1 class="page-title">'), "pages inside a tabbed hub drop their own title");
  const presets = page("presets");
  for (const tab of ["avatars", "styles", "presets", "materials"]) assert.ok(presets.includes(`id="nexcut-hub-tab-${tab}"`), tab);
  assert.match(presets, /id="nexcut-hub-tab-presets"[^>]*aria-selected="true"/);
  assert.ok(!presets.includes('<h1 class="page-title">'), "presets lose their title inside the asset hub");
  assert.ok(page("avatars", "en").includes("New avatar"));
  const styles = page("styles");
  assert.match(styles, /id="nexcut-hub-tab-styles"[^>]*aria-selected="true"[^>]*>写作风格<\/button>[\s\S]*新建风格/);
  assert.ok(styles.includes('aria-label="打开风格文件夹"'));
  assert.match(inspiration, /data-section="projects"[\s\S]*data-project-grid[\s\S]*data-add-project-card[\s\S]*cf-library-dock[\s\S]*cf-composer/);
  assert.match(inspiration, /data-action="focus-project-input"[^>]*[\s\S]*添加作品/);
  for (const gone of ['data-action="new-project"', 'data-action="create-project"', '<h2>灵感</h2>', 'class="cf-filters"']) assert.ok(!inspiration.includes(gone), gone);
  assert.ok(!page("inspiration", "en").includes('data-action="new-project"'));
  const projectsRoute = page("projects");
  assert.ok(!projectsRoute.includes('data-section="projects"') && !projectsRoute.includes("cf-project-card"),
    "the projects route shows one project only; without one it goes back to the idea page");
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
    // The Work page folds the same options into one summary line (修改 expands the shared component).
    const work = ssr.render(createElement(ContentFactoryPage, { page: "projects" }), lng).replaceAll("&amp;", "&");
    const summary = work.match(/data-edit-summary="true"><span>([^<]*)<\/span>/)?.[1] ?? "";
    assert.ok(summary.includes(tx.trims.full) && summary.includes(tx.sources.stock), `Work summary names the defaults: ${summary}`);
    assert.ok(!work.includes(`role="radiogroup" aria-label="${tx.colTrim}"`), "Work page keeps the full options folded");
    for (const element of [createElement(EditPage)]) {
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
  assert.ok(!html.includes('id="nexcut-hub-tab-'), "a project page has no hub tabs");
  assert.ok(html.includes('data-action="project-back"') && html.includes('value="爆款开头"'), "back and the editable project name");
  const steps = [...html.matchAll(/data-step="(\w+)"/g)].map((match) => match[1]);
  assert.deepEqual(steps, ["script", "presenter", "edit"]);
  assert.ok(html.includes('aria-label="灵感/创作要求"'), "one merged idea/brief input");
  assert.match(html, /cf-step done [^"]*" data-step="script"/);
  assert.ok(html.includes("大家好啊。</p>"), "chosen AI script appears as a selected option");
  assert.match(html, /data-action="select-script-version"/);
  assert.ok(!html.includes('aria-label="正文" placeholder='), "AI mode has no body input");
  assert.ok(html.includes("5 字 · 约 1 秒"));
  for (const label of ["写作风格", "目标时长", "生成几版", "AI 生成", "数字人形象", "生成成片"]) {
    assert.ok(html.includes(label), label);
  }
  assert.ok(!html.includes('<input aria-label="标题"'), "the project name replaces the editable script title");
  assert.match(html, /<button[^>]*disabled=""[^>]*data-action="submit-presenter"/, "submit waits for the avatar list");
  assert.ok(!html.includes("普通话") && !html.includes("上传一段声音"), "the avatar speaks Mandarin with its own voice");
  assert.ok(!html.includes("cf-video-slot"), "no empty video frames before there is a result to show");
  // Each stage card holds its own result: the presenter video in 口播, the cut and its options in 成片.
  for (const label of ["<strong>口播</strong>", "<strong>成片</strong>", 'data-action="new-avatar"', "数字人好了自动剪辑"]) assert.ok(html.includes(label), label);
  const presenterCard = html.slice(html.indexOf('data-step="presenter"'), html.indexOf('data-step="edit"'));
  const editCard = html.slice(html.indexOf('data-step="edit"'));
  assert.ok(!presenterCard.includes("data-edit-summary") && editCard.includes("data-edit-summary") && editCard.includes('data-action="change-edit-settings"'),
    "edit options live in the 成片 card as one summary line with 修改");
  assert.ok(editCard.includes("去气口和口误") && !editCard.includes('aria-label="粗剪"'), "defaults are summarized, the full options stay folded");
  assert.ok(editCard.includes('role="switch"'), "auto-edit switch in the 成片 card");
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
  assert.ok(!html.includes('data-step="inspiration"'), "no separate duplicate topic plate");
  assert.match(html, /aria-label="灵感\/创作要求"[^>]*>AI 口播三步走<\/textarea>/, "topic prefills the single combined input");
  assert.equal((html.match(/data-script-requirement/g) ?? []).length, 1, "one creative brief field");
  assert.ok(!/<button[^>]*disabled=""[^>]*><svg(?:(?!<button)[\s\S])*<\/svg> AI 生成/.test(html), "the sentence is enough to generate");
  assert.match(html, /class="cf-step missing" data-step="presenter"/, "no script yet: the avatar column stays open");
  assert.match(html, /class="cf-step draft cf-script-column is-next" data-step="script"/, "the script card is the next step");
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
  const html = ssr.render(createElement(ContentFactoryPage, { page: "inspiration" }));
  assert.equal(count(html, 'class="cf-card cf-idea cf-project-card"'), 2, "projects use the idea card");
  assert.match(html, /data-project="p2" data-stage="presenter"[\s\S]*?cf-stage-cover running/, "no media yet: the icon of the step it is at");
  assert.ok(html.includes('src="http://127.0.0.1:47321/files/e1.mp4"'), "a finished project previews its cut from cache");
  assert.equal(count(html, 'data-state="done"'), 4, "p1: all four; p2: none yet");
  assert.equal(count(html, 'data-state="running"'), 1, "p2's presenter job is still loading");
  assert.equal(count(html, 'aria-label="删除"'), 2, "every card can be deleted (with confirmation)");
});

test("manual sources and projects share one grid, without duplicates or an extra idea section", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { ContentFactoryPage } = await ssr.load("/src/features/content-factory/ContentFactoryPage.tsx");
  const { projectEntries } = await ssr.load("/src/features/content-factory/ProjectsPage.tsx");
  const shared = await ssr.load("/src/features/content-factory/shared.ts");
  t.after(() => shared.clearPolledCache());
  const sources = [
    { id: "i1", title: "有项目的灵感", body: "正文", sourceType: "link", sourceUrl: "https://xhslink.com/a" },
    { id: "i2", title: "手动想法", body: "正文", sourceType: "text" },
    { id: "radar-unused", title: "未选用的雷达结果", body: "", sourceType: "keyword" },
  ];
  shared.primePolledCache("inspirations", sources);
  const projects = [{ id: "p1", title: "我的项目", createdAt: at, inspirationId: "i1", scriptId: "s1" }];
  ssr.store.resetFactoryForTests({ version: 1,
    scripts: [{ id: "s1", title: "", body: "写好了", projectId: "p1", updatedAt: at }], projects });
  const entries = projectEntries(projects, sources);
  assert.equal(entries.length, 2);
  assert.equal(entries[0].project.id, "p1");
  assert.equal(entries[1].source.id, "i2");
  const html = ssr.render(createElement(ContentFactoryPage, { page: "inspiration" }));
  assert.equal(count(html, 'class="cf-card cf-idea cf-project-card"'), 2);
  assert.equal(count(html, 'data-inspiration="i1"'), 1, "linked source is shown once");
  assert.match(html, /data-inspiration="i2"[^>]*data-stage="script"/, "unlinked manual source is a script-stage project entry");
  assert.ok(!html.includes("未选用的雷达结果"), "unselected radar sources do not enter projects");
  assert.ok(!html.includes('<h2>灵感</h2>') && !html.includes('data-action="new-project"'));
});

test("writing style cards open details directly, with local actions only in the detail header", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { StylesPage } = await ssr.load("/src/features/content-factory/StylesPage.tsx");
  const { StyleDetail } = await ssr.load("/src/features/content-factory/StyleDetail.tsx");
  const { factoryText } = await ssr.load("/src/features/content-factory/text.ts");
  const shared = await ssr.load("/src/features/content-factory/shared.ts");
  t.after(() => shared.clearPolledCache());
  const style = { name: "我的风格", sampleCount: 2, distilled: true, summary: "短句", updatedAt: null };
  shared.primePolledCache("local-styles", [style]);
  const html = ssr.render(createElement(StylesPage));
  assert.match(html, /<button[^>]*class="cf-style-open"[^>]*aria-label="我的风格"[^>]*data-action="view-style"/);
  for (const absent of ["cf-card-actions", "同步到小程序", 'data-action="use-style"', 'data-action="distill-style"']) assert.ok(!html.includes(absent), absent);
  for (const lng of ["zh-CN", "en"]) {
    const detail = ssr.render(createElement(StyleDetail, { style, tx: factoryText(lng), onBack() {}, onUse() {}, onDistill() {}, onReveal() {} }), lng);
    assert.match(detail, /cf-style-detail-actions[\s\S]*data-action="style-folder"[\s\S]*data-action="distill-style"[\s\S]*data-action="use-style"/);
    assert.ok(!detail.includes("同步到小程序") && !detail.includes("Sync to mini program"));
  }
});

test("radar opens as management cards; forms are only opened on request", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { RadarPanel } = await ssr.load("/src/features/content-factory/RadarPanel.tsx");
  const { factoryText } = await ssr.load("/src/features/content-factory/text.ts");
  const shared = await ssr.load("/src/features/content-factory/shared.ts");
  t.after(() => shared.clearPolledCache());
  shared.primePolledCache("radar", { config: {
    keywords: ["口播"], creators: [{ id: "c1", name: "老王", platform: "抖音", accountRef: "sec-123" }],
    platforms: ["抖音"], schedule: "daily@09:00",
  }, serviceAvailable: true, nextRunAt: null });
  const items = [{ id: "i-radar", title: "一个开头", body: "", sourceType: "creator", sourceLabel: "老王", platform: "抖音", authorAvatarUrl: "https://cdn.invalid/avatar.jpg" }];
  const html = ssr.render(createElement(RadarPanel, { tx: factoryText("zh-CN"), items, onRan() {} }));
  for (const label of ["关注的账号", "关注的话题", "收集设置", "查找新素材", "已采集 1 条"]) assert.ok(html.includes(label), label);
  assert.ok(html.includes('data-action="radar-add"'));
  assert.doesNotMatch(html, /<h2>找灵感<\/h2>|每天 09:00/);
  assert.ok(!html.includes("统计当前灵感库") && !html.includes("Counts cover up to"), "no collection scope prose");
  const keyword = html.match(/<article[^>]*data-radar-kind="keyword"[\s\S]*?<\/article>/)?.[0];
  assert.ok(keyword, "keyword is a compact filter");
  assert.match(keyword, /class="cf-radar-keyword"/);
  assert.match(keyword, /data-radar-count="0"/);
  const keywordButton = keyword.match(/<button[^>]*cf-radar-keyword-open[\s\S]*?<\/button>/)?.[0];
  assert.ok(keywordButton && !keywordButton.includes("<svg"), "no repeated keyword icon");
  assert.ok(!keyword.includes("cf-radar-avatar") && !keyword.includes("cf-meta"), "no avatar or repeated platform row");
  assert.ok(html.includes('data-radar-kind="creator" data-radar-label="老王"'));
  assert.ok(html.includes('src="https://cdn.invalid/avatar.jpg"'));
  assert.ok(html.includes(factoryText("zh-CN").followersUnknown), "missing followers are not manufactured zero");
  shared.primePolledCache("radar", { config: { keywords: [], creators: [{ id: "f", name: "Known", platform: "抖音", accountRef: "f", followerCount: 0 }], platforms: ["抖音"], schedule: "manual" }, serviceAvailable: true });
  const zero = ssr.render(createElement(RadarPanel, { tx: factoryText("zh-CN"), items, onRan() {} }));
  assert.match(zero, /data-creator-followers[^>]*>0 粉丝/);
  assert.ok(!zero.includes(factoryText("zh-CN").radarManual), "redundant manual schedule summary is removed");
  assert.ok(!html.includes("<textarea") && !html.includes('role="dialog"'), "management page has no flat form");
  assert.ok(ssr.render(createElement(RadarPanel, { tx: factoryText("en"), items, onRan() {} }), "en").includes("0 collected"));
});

test("cloud failures render as one inline line; login gets the sign-in hint", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { ErrorNote, errorText } = await ssr.load("/src/features/content-factory/FactoryParts.tsx");
  const { CloudError } = await ssr.load("/src/features/content-factory/cloud.ts");
  const { factoryText } = await ssr.load("/src/features/content-factory/text.ts");
  const zh = factoryText("zh-CN");
  assert.match(ssr.render(createElement(ErrorNote, { error: new CloudError("login", ""), tx: zh })), /role="alert"><div[^>]*><span>请先登录后继续。<\/span><button[^>]*>去登录</);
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
  assert.match(html, /id="cf-script-mode-own"[^>]*aria-checked="true"/, "a script that already has text opens as 我有文案");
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


test("existing local projects render without remote skeletons on first entry", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { ContentFactoryPage } = await ssr.load("/src/features/content-factory/ContentFactoryPage.tsx");
  ssr.store.resetFactoryForTests({ version: 1, scripts: [], projects: [{ id: "local", title: "Already here", createdAt: "2026-11-26" }] });
  const html = ssr.render(createElement(ContentFactoryPage, { page: "inspiration" }));
  assert.ok(html.includes("Already here") && html.includes('data-project="local"'));
  assert.ok(!html.includes("cf-skel-card") && !html.includes("data-inspirations-loading"));
});


test("AI script first frame offers settings without a body editor; manual mode alone edits text", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { ScriptEditor } = await ssr.load("/src/features/content-factory/ScriptEditor.tsx");
  const { factoryText } = await ssr.load("/src/features/content-factory/text.ts");
  for (const lng of ["en", "zh-CN"]) {
    const tx = factoryText(lng), draft = { id: "ai-empty", title: "Topic", body: "", mode: "ai", updatedAt: at };
    const html = ssr.render(createElement(ScriptEditor, { draft, topic: "Source topic", styleNames: [], tx }), lng);
    assert.ok(html.includes("data-ai-script-editor") && html.includes('data-action="generate-script"'));
    assert.ok(!html.includes(tx.writeInChat), "AI writing does not offer a separate chat entry");
    assert.ok(html.includes("cf-script-settings"), "setup owns a naturally sized card");
    assert.ok(!html.includes(`aria-label="${tx.scriptBody}"`) && !html.includes("data-script-options"));
    assert.equal((html.match(/<textarea/g) ?? []).length, 1, "only the generation requirement is editable");
    const restored = ssr.render(createElement(ScriptEditor, { draft: { ...draft, body: "Chosen earlier" }, topic: "Topic", styleNames: [], tx }), lng);
    assert.ok(restored.includes("Chosen earlier") && restored.includes('aria-pressed="true"'));
    const manual = ssr.render(createElement(ScriptEditor, { draft: { ...draft, mode: "own", body: "My script" }, topic: "Topic", styleNames: [], tx }), lng);
    assert.ok(manual.includes("My script</textarea>") && !manual.includes("generate-script"));
  }
});


test("project inspiration summary shows the title once and omits manual type labels", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { ContentFactoryPage } = await ssr.load("/src/features/content-factory/ContentFactoryPage.tsx");
  const shared = await ssr.load("/src/features/content-factory/shared.ts");
  t.after(() => shared.clearPolledCache());
  const title = "AI真的可以剪视频吗";
  ssr.store.resetFactoryForTests({ version: 1, scripts: [{ id: "summary-script", title: "", body: "", projectId: "summary-project", updatedAt: at }],
    projects: [{ id: "summary-project", title, inspirationId: "summary-source", scriptId: "summary-script", createdAt: at }] });
  const summary = (source) => {
    shared.primePolledCache("inspirations", [{ id: "summary-source", title, sourceType: "text", platform: "文本", ...source }]);
    ssr.store.setFactoryFocus({ projectId: "summary-project" });
    const html = ssr.render(createElement(ContentFactoryPage, { page: "projects" }));
    return html.split('class="cf-idea-summary"')[1]?.split('</details>')[0] ?? "";
  };
  const duplicate = summary({ body: title });
  assert.equal(count(duplicate, title), 1, "only one occurrence within the idea summary");
  assert.ok(!duplicate.includes("文本") && !duplicate.includes("cf-snippet"), "no type or duplicated body row");
  const useful = summary({ body: "保留真正补充的剪辑步骤", platform: "抖音", author: "实际作者" });
  assert.ok(useful.includes("保留真正补充的剪辑步骤") && useful.includes("抖音 · 实际作者"), "retain useful body and real attribution");
});


test("combined idea/creative brief uses saved input or original source without changing provenance", async t => {
  const f = await contentFactorySsr(t);
  const { initialCreationBrief, CREATION_BRIEF_MAX } = await f.load("/src/features/content-factory/contentModel.ts");
  assert.equal(CREATION_BRIEF_MAX, 1000);
  assert.equal(initialCreationBrief({ title: "Historical", topic: "Original topic" }), "Original topic");
  assert.equal(initialCreationBrief({ title: "Historical", inspirationTitle: "Source" }, { id: "s", sourceType: "text", body: "Full original idea\nSecond line" }), "Full original idea\nSecond line");
  const brief = { title: "Selected topic", angle: "Selected angle" };
  assert.equal(initialCreationBrief({ title: "Other", topicBrief: brief }), "Selected topic\nSelected angle");
  assert.deepEqual(brief, { title: "Selected topic", angle: "Selected angle" });
  const { ScriptEditor } = await f.load("/src/features/content-factory/ScriptEditor.tsx");
  const { factoryText } = await f.load("/src/features/content-factory/text.ts");
  for (const lng of ["zh-CN", "en"]) {
    const tx = factoryText(lng);
    const draft = { id: "merged", title: "Title", body: "", mode: "ai", updatedAt: at, creationBrief: "User edited brief" };
    const html = f.render(createElement(ScriptEditor, { draft, topic: "Original", initialBrief: "Late source refresh", styleNames: [], tx }), lng);
    assert.ok(html.includes('aria-label="' + tx.scriptRequirement + '"') && html.includes("User edited brief</textarea>"));
    assert.ok(!html.includes("Late source refresh</textarea>"));
    assert.ok(html.indexOf("data-script-requirement") < html.indexOf("data-script-style"), "combined brief is above style/duration settings");
    const cleared = f.render(createElement(ScriptEditor, { draft: { ...draft, creationBrief: "" }, topic: "Original", initialBrief: "Late source refresh", styleNames: [], tx }), lng);
    assert.match(cleared, /disabled=""[^>]*data-action="generate-script"/);
  }
});
