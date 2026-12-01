import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { register } from "node:module";
register(new URL("./helpers/ts-import-hooks.mjs", import.meta.url));
const local = await import("../electron/main/nexcut-local.ts");
const { registerNexcutLocalIpc } = await import("../electron/main/ipc/nexcut-local-ipc.ts");
const { IPC, WRITING_DNA_FIELDS } = await import("@pi-desktop/shared");

const fullProfile = Object.fromEntries(WRITING_DNA_FIELDS.map(key => [key, `${key} rules`]));

async function scratch(t, prefix) {
  const root = await mkdtemp(join(tmpdir(), prefix));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}

test("the styles root lives under Documents/NexCut/写作风格", () => {
  assert.equal(local.stylesRoot("/Users/a/Documents"), join("/Users/a/Documents", "NexCut", "写作风格"));
});

test("style names are single plain folder names", () => {
  assert.equal(local.assertStyleName(" 公众号 "), "公众号");
  for (const bad of ["", "  ", ".", "..", ".hidden", "a/b", "a\\b", "x\u0000", 42, null, "长".repeat(81)]) {
    assert.throws(() => local.assertStyleName(bad), /name/i, String(bad));
  }
});

test("listing reports samples, distillation, and skips hidden folders and symlinks", async t => {
  const docs = await scratch(t, "nexcut-styles-");
  const root = local.stylesRoot(docs);
  assert.deepEqual(await local.listLocalStyles(root), [], "a missing root is an empty library");

  await mkdir(join(root, "公众号", "raw"), { recursive: true });
  await writeFile(join(root, "公众号", "raw", "2026-01-01 深度 标题-来源.md"), "正文");
  await writeFile(join(root, "公众号", "raw", ".gitkeep"), "");
  await writeFile(join(root, "公众号", "profile.json"), JSON.stringify({ profile: fullProfile, summary: "冷静克制", updatedAt: "2026-11-21" }));
  await mkdir(join(root, "朋友圈"), { recursive: true });
  await writeFile(join(root, "朋友圈", "profile.json"), JSON.stringify({ profile: { ...fullProfile, writingDna: "" } }));
  await mkdir(join(root, ".cache"), { recursive: true });
  const outside = await scratch(t, "nexcut-outside-");
  await symlink(outside, join(root, "外链"));

  assert.deepEqual(await local.listLocalStyles(root), [
    { name: "朋友圈", sampleCount: 0, distilled: false, summary: "", updatedAt: null, builtin: false },
    { name: "公众号", sampleCount: 1, distilled: true, summary: "冷静克制", updatedAt: "2026-11-21", builtin: false },
  ].sort((a, b) => a.name.localeCompare(b.name, "zh-Hans-CN")));
});

test("reading a style returns its six fields and rejects missing or undistilled styles", async t => {
  const root = local.stylesRoot(await scratch(t, "nexcut-read-"));
  await mkdir(join(root, "公众号", "raw"), { recursive: true });
  await writeFile(join(root, "公众号", "profile.json"), JSON.stringify({ profile: fullProfile, summary: "s" }));
  await mkdir(join(root, "草稿"), { recursive: true });
  assert.deepEqual(await local.readLocalStyle(root, "公众号"), { name: "公众号", profile: fullProfile, summary: "s", sampleCount: 0 });
  await assert.rejects(local.readLocalStyle(root, "不存在"), error => error.errorCode === "NOT_FOUND");
  await assert.rejects(local.readLocalStyle(root, "草稿"), error => error.errorCode === "FAILED_PRECONDITION");
  await assert.rejects(local.readLocalStyle(root, "../公众号"), error => error.errorCode === "INVALID_ARGUMENT");
  await writeFile(join(root, "草稿", "profile.json"), "x".repeat(300 * 1024));
  await assert.rejects(local.readLocalStyle(root, "草稿"), error => error.errorCode === "FAILED_PRECONDITION", "oversized profiles are ignored");
});

test("creating a style is idempotent and adding text never overwrites a sample", async t => {
  const root = local.stylesRoot(await scratch(t, "nexcut-create-"));
  assert.equal(await local.createLocalStyle(root, "公众号"), "公众号");
  assert.equal(await local.createLocalStyle(root, "公众号"), "公众号");
  assert.deepEqual((await readdir(join(root, "公众号"))).sort(), ["_meta", "raw"]);
  const text = "这是一段足够长的样稿正文。".repeat(10);
  const now = new Date("2026-11-21T08:00:00Z");
  const first = await local.addLocalStyleText(root, "公众号", "我的标题/带斜杠", text, now);
  const second = await local.addLocalStyleText(root, "公众号", "我的标题/带斜杠", text, now);
  assert.equal(first, "2026-11-21 粘贴 我的标题 带斜杠-手动.md");
  assert.equal(second, "2026-11-21 粘贴 我的标题 带斜杠-手动 2.md");
  assert.equal(await readFile(join(root, "公众号", "raw", first), "utf8"), `${text}\n`);
  await assert.rejects(local.addLocalStyleText(root, "公众号", "短", "太短了", now), error => error.errorCode === "INVALID_ARGUMENT");
  await assert.rejects(local.addLocalStyleText(root, "没有", "t", text, now), error => error.errorCode === "NOT_FOUND");
});

test("the factory document round-trips atomically and rejects invalid or oversized values", async t => {
  const dataDir = await scratch(t, "nexcut-factory-");
  assert.equal(await local.loadFactoryDocument(dataDir), null);
  const doc = { version: 1, scripts: [{ id: "a", title: "标题" }], projects: [] };
  await local.saveFactoryDocument(dataDir, doc);
  assert.deepEqual(await local.loadFactoryDocument(dataDir), doc);
  await assert.rejects(local.saveFactoryDocument(dataDir, { scripts: [] }), /Invalid/);
  await assert.rejects(local.saveFactoryDocument(dataDir, { version: 1, blob: "x".repeat(8 * 1024 * 1024) }), /size limit/);
  assert.deepEqual(await local.loadFactoryDocument(dataDir), doc, "rejected writes keep the last good document");
  assert.deepEqual((await readdir(dataDir)).filter(name => name.endsWith(".tmp")), [], "no temp files are left behind");
  await writeFile(join(dataDir, "nexcut-content-factory.json"), "{broken");
  await assert.rejects(local.loadFactoryDocument(dataDir), SyntaxError, "a damaged document is an error, not an empty one");
});

test("NexCut local IPC rejects untrusted senders and serves the library to the trusted frame", async t => {
  const docs = await scratch(t, "nexcut-ipc-docs-");
  const dataDir = await scratch(t, "nexcut-ipc-data-");
  const handlers = new Map();
  const opened = [];
  registerNexcutLocalIpc({
    dataDir,
    documentsDir: () => docs,
    openPath: async path => { opened.push(path); return ""; },
    registrar: {
      handleWithEvent: (channel, handler) => handlers.set(channel, handler),
      assertMainWindowSender: event => { if (!event.trusted) throw new Error("Denied"); },
    },
  });
  const call = (channel, event, ...args) => handlers.get(channel)(event, ...args);
  const frame = { url: "file:///synthetic/index.html" };
  const trusted = { trusted: true, senderFrame: frame, sender: { mainFrame: frame, getURL: () => frame.url } };
  const channels = ["nexcutStylesList", "nexcutStylesRead", "nexcutStylesReveal", "nexcutStylesCreate", "nexcutStylesAddText", "nexcutFactoryLoad", "nexcutFactorySave", "nexcutWorkspacePrepare"];
  for (const name of channels) {
    assert.ok(handlers.has(IPC.invoke[name]), `${name} is registered`);
    await assert.rejects(call(IPC.invoke[name], {}), /Denied/);
    await assert.rejects(call(IPC.invoke[name], { ...trusted, senderFrame: { url: frame.url } }), /top frame/);
  }
  assert.deepEqual(await call(IPC.invoke.nexcutStylesList, trusted), []);
  assert.equal(await call(IPC.invoke.nexcutStylesCreate, trusted, "公众号"), "公众号");
  assert.equal((await call(IPC.invoke.nexcutStylesList, trusted))[0].name, "公众号");
  await call(IPC.invoke.nexcutStylesReveal, trusted, "");
  await call(IPC.invoke.nexcutStylesReveal, trusted, "公众号");
  assert.deepEqual(opened, [local.stylesRoot(docs), join(local.stylesRoot(docs), "公众号")]);
  await assert.rejects(call(IPC.invoke.nexcutStylesReveal, trusted, "../.."), error => error.errorCode === "INVALID_ARGUMENT");
  await call(IPC.invoke.nexcutFactorySave, trusted, { version: 1, scripts: [] });
  assert.deepEqual(await call(IPC.invoke.nexcutFactoryLoad, trusted), { version: 1, scripts: [] });
});

test("built-in styles are seeded once, refreshed when newer, and never brought back after deletion", async t => {
  const dir = await scratch(t, "nexcut-builtin-");
  const root = join(dir, "写作风格");
  const dataDir = join(dir, "data");
  const shipped = join(dir, "shipped");
  await mkdir(shipped);
  const style = (version, text) => ({ name: "财经博主", version, summary: `v${version}`, sampleCount: 6,
    profile: Object.fromEntries(WRITING_DNA_FIELDS.map(key => [key, `${key} ${text}`])) });
  await writeFile(join(shipped, "finance.json"), JSON.stringify(style(1, "一")));
  await writeFile(join(shipped, "broken.json"), "{ not json");
  await writeFile(join(shipped, "partial.json"), JSON.stringify({ name: "缺字段", version: 1, profile: { languageDna: "x" } }));

  const builtins = await local.readBuiltinStyles(shipped);
  assert.deepEqual(builtins.map(item => item.name), ["财经博主"], "malformed files are skipped");
  assert.deepEqual(await local.seedBuiltinStyles(root, dataDir, builtins), ["财经博主"]);
  const [listed] = await local.listLocalStyles(root);
  assert.deepEqual(listed, { name: "财经博主", sampleCount: 0, distilled: true, summary: "v1", updatedAt: listed.updatedAt, builtin: true });
  assert.equal((await local.readLocalStyle(root, "财经博主")).profile.languageDna, "languageDna 一");
  assert.deepEqual(await local.seedBuiltinStyles(root, dataDir, builtins), [], "seeding again changes nothing");

  // A newer shipped version refreshes the seeded profile.
  assert.deepEqual(await local.seedBuiltinStyles(root, dataDir, [style(2, "二")]), ["财经博主"]);
  assert.equal((await local.readLocalStyle(root, "财经博主")).profile.languageDna, "languageDna 二");

  // Re-distilled by the user (no builtin marker): a newer version leaves it alone.
  await writeFile(join(root, "财经博主", "profile.json"), JSON.stringify({ profile: fullProfile, summary: "我的" }));
  assert.deepEqual(await local.seedBuiltinStyles(root, dataDir, [style(3, "三")]), []);
  assert.equal((await local.listLocalStyles(root))[0].builtin, false);
  assert.equal((await local.readLocalStyle(root, "财经博主")).summary, "我的");

  // Deleted by the user: not brought back, even by a newer version.
  await rm(join(root, "财经博主"), { recursive: true });
  assert.deepEqual(await local.seedBuiltinStyles(root, dataDir, [style(4, "四")]), []);
  assert.deepEqual(await local.listLocalStyles(root), []);
  assert.deepEqual(await local.readBuiltinStyles(null), []);
});

test("the shipped built-in styles are complete and name no real creator", async () => {
  const shipped = join(import.meta.dirname, "..", "resources", "nexcut-styles");
  const styles = await local.readBuiltinStyles(shipped);
  assert.deepEqual(styles.map(item => item.name).sort(), ["AI 博主", "个人观点速评", "女性成长", "财经博主"].sort());
  const files = (await readdir(shipped)).filter(name => name.endsWith(".json"));
  assert.equal(files.length, styles.length, "every shipped file parses");
  for (const item of styles) {
    assert.equal(item.version >= 1, true);
    assert.ok(item.summary && item.summary.length <= 40, item.name);
    for (const key of WRITING_DNA_FIELDS) {
      assert.ok(item.profile[key].length >= 200 && item.profile[key].length <= 1200, `${item.name} ${key}`);
    }
    const text = JSON.stringify(item);
    for (const name of ["秋芝", "林亦", "瑞哥", "红发魔女", "小Lin", "巫师", "崔璀", "王潇", "林超", "半佛", "博主A", "博主B"]) {
      assert.ok(!text.includes(name), `${item.name} mentions ${name}`);
    }
  }
});


test("creator workspace is fixed, idempotent and rejects redirected parent/leaf folders", async t => {
  const docs = await scratch(t, "nexcut-authoring-");
  const expected = join(docs, "NexCut", "创作空间");
  assert.equal(await local.prepareCreatorWorkspace(docs), expected);
  await writeFile(join(expected, "keep.txt"), "Keep existing files");
  assert.equal(await local.prepareCreatorWorkspace(docs), expected);
  assert.equal(await readFile(join(expected, "keep.txt"), "utf8"), "Keep existing files");
  for (const parent of [true, false]) {
    const redirected = await scratch(t, "nexcut-redirect-");
    const outside = await scratch(t, "nexcut-outside-authoring-");
    if (!parent) await mkdir(join(redirected, "NexCut"));
    await symlink(outside, parent ? join(redirected, "NexCut") : join(redirected, "NexCut", "创作空间"));
    await assert.rejects(local.prepareCreatorWorkspace(redirected), error => error.errorCode === "PERMISSION_DENIED");
    assert.deepEqual(await readdir(outside), []);
  }
});
