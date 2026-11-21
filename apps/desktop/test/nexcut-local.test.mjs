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
  assert.deepEqual(local.listLocalStyles(root), [], "a missing root is an empty library");

  await mkdir(join(root, "公众号", "raw"), { recursive: true });
  await writeFile(join(root, "公众号", "raw", "2026-01-01 深度 标题-来源.md"), "正文");
  await writeFile(join(root, "公众号", "raw", ".gitkeep"), "");
  await writeFile(join(root, "公众号", "profile.json"), JSON.stringify({ profile: fullProfile, summary: "冷静克制", updatedAt: "2026-11-21" }));
  await mkdir(join(root, "朋友圈"), { recursive: true });
  await writeFile(join(root, "朋友圈", "profile.json"), JSON.stringify({ profile: { ...fullProfile, writingDna: "" } }));
  await mkdir(join(root, ".cache"), { recursive: true });
  const outside = await scratch(t, "nexcut-outside-");
  await symlink(outside, join(root, "外链"));

  assert.deepEqual(local.listLocalStyles(root), [
    { name: "朋友圈", sampleCount: 0, distilled: false, summary: "", updatedAt: null },
    { name: "公众号", sampleCount: 1, distilled: true, summary: "冷静克制", updatedAt: "2026-11-21" },
  ].sort((a, b) => a.name.localeCompare(b.name, "zh-Hans-CN")));
});

test("reading a style returns its six fields and rejects missing or undistilled styles", async t => {
  const root = local.stylesRoot(await scratch(t, "nexcut-read-"));
  await mkdir(join(root, "公众号", "raw"), { recursive: true });
  await writeFile(join(root, "公众号", "profile.json"), JSON.stringify({ profile: fullProfile, summary: "s" }));
  await mkdir(join(root, "草稿"), { recursive: true });
  assert.deepEqual(local.readLocalStyle(root, "公众号"), { name: "公众号", profile: fullProfile, summary: "s", sampleCount: 0 });
  assert.throws(() => local.readLocalStyle(root, "不存在"), error => error.errorCode === "NOT_FOUND");
  assert.throws(() => local.readLocalStyle(root, "草稿"), error => error.errorCode === "FAILED_PRECONDITION");
  assert.throws(() => local.readLocalStyle(root, "../公众号"), error => error.errorCode === "INVALID_ARGUMENT");
  await writeFile(join(root, "草稿", "profile.json"), "x".repeat(300 * 1024));
  assert.throws(() => local.readLocalStyle(root, "草稿"), error => error.errorCode === "FAILED_PRECONDITION", "oversized profiles are ignored");
});

test("creating a style is idempotent and adding text never overwrites a sample", async t => {
  const root = local.stylesRoot(await scratch(t, "nexcut-create-"));
  assert.equal(local.createLocalStyle(root, "公众号"), "公众号");
  assert.equal(local.createLocalStyle(root, "公众号"), "公众号");
  assert.deepEqual((await readdir(join(root, "公众号"))).sort(), ["_meta", "raw"]);
  const text = "这是一段足够长的样稿正文。".repeat(10);
  const now = new Date("2026-11-21T08:00:00Z");
  const first = local.addLocalStyleText(root, "公众号", "我的标题/带斜杠", text, now);
  const second = local.addLocalStyleText(root, "公众号", "我的标题/带斜杠", text, now);
  assert.equal(first, "2026-11-21 粘贴 我的标题 带斜杠-手动.md");
  assert.equal(second, "2026-11-21 粘贴 我的标题 带斜杠-手动 2.md");
  assert.equal(await readFile(join(root, "公众号", "raw", first), "utf8"), `${text}\n`);
  assert.throws(() => local.addLocalStyleText(root, "公众号", "短", "太短了", now), error => error.errorCode === "INVALID_ARGUMENT");
  assert.throws(() => local.addLocalStyleText(root, "没有", "t", text, now), error => error.errorCode === "NOT_FOUND");
});

test("the factory document round-trips atomically and rejects invalid or oversized values", async t => {
  const dataDir = await scratch(t, "nexcut-factory-");
  assert.equal(local.loadFactoryDocument(dataDir), null);
  const doc = { version: 1, scripts: [{ id: "a", title: "标题" }], projects: [] };
  local.saveFactoryDocument(dataDir, doc);
  assert.deepEqual(local.loadFactoryDocument(dataDir), doc);
  assert.throws(() => local.saveFactoryDocument(dataDir, { scripts: [] }), /Invalid/);
  assert.throws(() => local.saveFactoryDocument(dataDir, { version: 1, blob: "x".repeat(8 * 1024 * 1024) }), /size limit/);
  assert.deepEqual(local.loadFactoryDocument(dataDir), doc, "rejected writes keep the last good document");
  assert.deepEqual((await readdir(dataDir)).filter(name => name.endsWith(".tmp")), [], "no temp files are left behind");
  await writeFile(join(dataDir, "nexcut-content-factory.json"), "{broken");
  assert.throws(() => local.loadFactoryDocument(dataDir), SyntaxError, "a damaged document is an error, not an empty one");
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
  const channels = ["nexcutStylesList", "nexcutStylesRead", "nexcutStylesReveal", "nexcutStylesCreate", "nexcutStylesAddText", "nexcutFactoryLoad", "nexcutFactorySave"];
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
