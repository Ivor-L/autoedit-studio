import assert from "node:assert/strict";
import { link, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { register } from "node:module";
register(new URL("./helpers/ts-import-hooks.mjs", import.meta.url));
const local = await import("../electron/main/nexcut-local.ts");
const { runStyleLearning, readStyleLearning } = await import("../electron/main/nexcut-style-learning.ts");
const { WRITING_DNA_FIELDS } = await import("@pi-desktop/shared");
const profile = Object.fromEntries(WRITING_DNA_FIELDS.map(key => [key, `${key} original`]));
async function library(t) {
  const root = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? "/tmp", "learning-async-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await local.createLocalStyle(root, "voice");
  await writeFile(join(root, "voice/profile.json"), JSON.stringify({ profile, summary: "original" }));
  return { root, run: (command, name = "voice") => runStyleLearning(root, name, command) };
}
const adjustment = id => ({ action: "propose-adjustment", input: {
  rule: `Rule ${id}`, kind: "tone", source: "style-chat", scope: "all", refId: id, platform: "web",
} });
const final = id => ({ action: "record-final", input: {
  projectId: id, platform: "web", source: "own-script", text: `Owned ${id} `.repeat(40), title: id,
} });

test("Main learning returns promises, serializes concurrent writes and reads, and recovers rejected queues", async t => {
  const { root, run } = await library(t);
  const writes = Array.from({ length: 30 }, (_, i) => run(adjustment(String(i))));
  assert.ok(writes.every(value => value instanceof Promise), "filesystem APIs must be asynchronous");
  const read = run({ action: "read" });
  const directRead = readStyleLearning(join(root, "voice"));
  const states = await Promise.all(writes);
  assert.deepEqual(states.map(state => state.adjustments.length), Array.from({ length: 30 }, (_, i) => i + 1));
  assert.equal((await read).adjustments.length, 30);
  assert.equal((await directRead).adjustments.length, 30);
  const rejected = run({ action: "not-an-operation" });
  const failure = assert.rejects(rejected, /Unknown/);
  const next = run(adjustment("after-error"));
  await failure;
  assert.equal((await next).adjustments.length, 31);
  await assert.rejects(runStyleLearning(root, "../escape", { action: "read" }), /name/);
  assert.deepEqual((await readdir(join(root, "voice"))).filter(file => file.endsWith(".tmp")), []);
});

test("concurrent corpus, sample creation and DNA adoption keep provenance/history and local reads ordered", async t => {
  const { root, run } = await library(t);
  const samples = Array.from({ length: 12 }, (_, i) => run(final(`work-${i}`)));
  const texts = Array.from({ length: 8 }, () => local.addLocalStyleText(root, "voice", "same", "Owned text ".repeat(40)));
  const state = await run({ action: "read" });
  await Promise.all(samples);
  assert.equal(state.corpus.length, 12);
  assert.equal(new Set(await Promise.all(texts)).size, 8);
  const proposed = await run({ action: "propose-dna", input: { profile: { ...profile, languageDna: "updated" }, summary: "updated", corpusIds: state.corpus.map(item => item.id), conflicts: [] } });
  const adopted = run({ action: "adopt-dna", id: proposed.candidate.id, confirmed: true });
  const localRead = local.readLocalStyle(root, "voice");
  const listed = local.listLocalStyles(root);
  assert.equal((await localRead).profile.languageDna, "updated");
  assert.equal((await listed)[0].summary, "updated");
  assert.equal((await adopted).versions.length, 1);
  for (const item of state.corpus) {
    assert.match(await readFile(join(root, "voice/raw", item.file), "utf8"), new RegExp(`Owned ${item.projectId}`));
    assert.equal(JSON.parse(await readFile(join(root, "voice/_meta", `${item.file.slice(0, -3)}.json`), "utf8")).projectId, item.projectId);
  }
});

test("real filesystem work yields to the event loop and independent styles do not wait for a busy style", async t => {
  const { root, run } = await library(t);
  await local.createLocalStyle(root, "other");
  let ticks = 0;
  const timer = setInterval(() => ticks++, 1);
  t.after(() => clearInterval(timer));
  let completed = 0;
  const busy = Array.from({ length: 45 }, (_, i) => run(final(`busy-${i}`)).then(() => { completed++; }));
  let turnRan = false;
  const turn = new Promise(resolve => setImmediate(() => { turnRan = true; resolve(); }));
  assert.equal(turnRan, false);
  await run(adjustment("independent"), "other");
  assert.ok(completed < busy.length, "a different style must not sit behind the busy style's queue");
  assert.ok(turnRan, "Main must yield while filesystem operations are pending");
  await Promise.all([...busy, turn]);
  assert.ok(ticks > 0, "timer continued during real filesystem work");
});

test("learning rejects linked, oversized, malformed state and raw files without changing the last good bytes", async t => {
  const { root, run } = await library(t);
  const dir = join(root, "voice"), path = join(dir, "adjustments.json"), outside = join(root, "outside.json");
  const state = await run(final("owned"));
  const good = await readFile(path, "utf8");
  await writeFile(outside, good);
  for (const makeLink of [symlink, link]) {
    await rm(path); await makeLink(outside, path);
    await assert.rejects(run(adjustment("unsafe")), error => error.errorCode === "PERMISSION_DENIED");
    assert.equal(await readFile(outside, "utf8"), good);
    await rm(path); await writeFile(path, good);
  }
  await rm(path); await symlink(join(root, "nonexistent"), path);
  await assert.rejects(run({ action: "read" }), error => error.errorCode === "PERMISSION_DENIED");
  await rm(path);
  for (const malformed of ["{broken", JSON.stringify({ ...state, adjustments: [null] })]) {
    await writeFile(path, malformed);
    await assert.rejects(run(adjustment("bad")));
    assert.equal(await readFile(path, "utf8"), malformed, "P2.5 malformed adjustment tolerance is not enabled");
  }
  await writeFile(path, " ".repeat(8 * 1024 * 1024 + 1));
  await assert.rejects(run({ action: "read" }), error => error.errorCode === "FAILED_PRECONDITION");
  await writeFile(path, good);
  const raw = join(dir, "raw", state.corpus[0].file);
  await rm(raw); await link(outside, raw);
  await assert.rejects(run({ action: "read-samples" }), error => error.errorCode === "PERMISSION_DENIED");
  await assert.rejects(run(final("owned")), error => error.errorCode === "PERMISSION_DENIED");
  await rm(raw); await writeFile(raw, "x".repeat(8 * 1024 * 1024 + 1));
  await assert.rejects(run({ action: "read-samples" }), /size limit/);
  await rm(raw); await writeFile(raw, "Restored ".repeat(100));
  assert.equal((await run(adjustment("recovered"))).adjustments.length, 1);
  assert.equal(await readFile(outside, "utf8"), good);
});

test("profile/archive/meta guards reject redirected files and directories and recover after failed writes", async t => {
  const { root, run } = await library(t);
  const dir = join(root, "voice");
  const outside = join(root, "outside"); await mkdir(outside);
  for (const sub of ["raw", "_meta"]) {
    await rm(join(dir, sub), { recursive: true }); await symlink(outside, join(dir, sub));
    await assert.rejects(run(final(`redirect-${sub}`)), error => error.errorCode === "PERMISSION_DENIED");
    assert.deepEqual(await readdir(outside), []);
    await rm(join(dir, sub)); await mkdir(join(dir, sub));
  }
  const state = await run(final("safe"));
  const meta = join(dir, "_meta", `${state.corpus[0].file.slice(0, -3)}.json`);
  const target = join(outside, "target"); await writeFile(target, "outside");
  await rm(meta); await link(target, meta);
  await assert.rejects(run(final("safe")), error => error.errorCode === "PERMISSION_DENIED");
  assert.equal(await readFile(target, "utf8"), "outside");
  await rm(meta);
  const candidate = await run({ action: "propose-dna", input: { profile, summary: "next", corpusIds: [], conflicts: [] } });
  await symlink(outside, join(dir, "versions"));
  await assert.rejects(run({ action: "adopt-dna", id: candidate.candidate.id, confirmed: true }), /plain directory/);
  await rm(join(dir, "versions"));
  const profilePath = join(dir, "profile.json"), bytes = await readFile(profilePath, "utf8");
  await rm(profilePath); await link(target, profilePath);
  await assert.rejects(run({ action: "adopt-dna", id: candidate.candidate.id, confirmed: true }), error => error.errorCode === "PERMISSION_DENIED");
  await rm(profilePath); await writeFile(profilePath, bytes);
  assert.equal((await run({ action: "adopt-dna", id: candidate.candidate.id, confirmed: true })).versions.length, 1);
  assert.equal(await readFile(target, "utf8"), "outside");
  assert.deepEqual((await readdir(dir)).filter(file => file.endsWith(".tmp")), []);
});

test("factory saves/loads are ordered, reject unsafe targets and recover after I/O errors", async t => {
  const { root } = await library(t);
  const data = join(root, "data");
  const docs = Array.from({ length: 15 }, (_, i) => ({ version: 1, scripts: [{ id: String(i) }], projects: [] }));
  const writes = docs.map(doc => local.saveFactoryDocument(data, doc));
  const read = local.loadFactoryDocument(data);
  await Promise.all(writes);
  assert.deepEqual(await read, docs.at(-1));
  const path = join(data, "nexcut-content-factory.json"), outside = join(root, "factory-outside");
  await writeFile(outside, JSON.stringify(docs[0]));
  for (const makeLink of [symlink, link]) {
    await rm(path); await makeLink(outside, path);
    await assert.rejects(local.saveFactoryDocument(data, docs[1]), error => error.errorCode === "PERMISSION_DENIED");
    await assert.rejects(local.loadFactoryDocument(data), error => error.errorCode === "PERMISSION_DENIED");
    assert.deepEqual(JSON.parse(await readFile(outside, "utf8")), docs[0]);
    await rm(path); await writeFile(path, JSON.stringify(docs[0]));
  }
  await writeFile(path, "x".repeat(8 * 1024 * 1024 + 1));
  await assert.rejects(local.loadFactoryDocument(data), /size limit/);
  await rm(path); await mkdir(path);
  await assert.rejects(local.saveFactoryDocument(data, docs[1]));
  await rm(path, { recursive: true });
  await local.saveFactoryDocument(data, docs[2]);
  assert.deepEqual(await local.loadFactoryDocument(data), docs[2]);
  assert.deepEqual((await readdir(data)).filter(file => file.endsWith(".tmp")), []);
});

test("workspace and style creation are async, concurrent and refuse redirected parents", async t => {
  const { root } = await library(t);
  const docs = join(root, "documents"); await mkdir(docs);
  const pending = Array.from({ length: 12 }, () => local.prepareCreatorWorkspace(docs));
  assert.ok(pending.every(value => value instanceof Promise));
  assert.deepEqual(new Set(await Promise.all(pending)), new Set([join(docs, "NexCut", "创作空间")]));
  const create = local.createLocalStyle(root, "new");
  const list = local.listLocalStyles(root);
  await create;
  assert.ok((await list).some(item => item.name === "new"));
  const outside = join(root, "redirected"); await mkdir(outside);
  await symlink(outside, join(root, "linked"));
  await assert.rejects(local.createLocalStyle(root, "linked"));
  await assert.rejects(local.addLocalStyleText(root, "linked", "t", "sample ".repeat(40)));
  assert.deepEqual(await readdir(outside), []);
  await assert.rejects(local.prepareCreatorWorkspace(join(root, "missing")), error => error.errorCode === "FAILED_PRECONDITION");
});

test("atomic write/flush/rename failures preserve previous bytes, close handles and remove private temp files", async t => {
  const { root, run } = await library(t);
  await run(adjustment("initial"));
  const path = join(root, "voice/adjustments.json");
  const before = await readFile(path, "utf8");
  const fs = (await import("node:fs/promises")).default;
  const { syncBuiltinESMExports } = await import("node:module");
  for (const stage of ["writeFile", "sync", "rename"]) {
    const handles = [];
    const originalOpen = fs.open, originalRename = fs.rename;
    const injected = Object.assign(new Error(`Injected ${stage} failure`), { code: "EIO" });
    if (stage === "rename") t.mock.method(fs, "rename", async (from, to) => {
      if (to === path) throw injected;
      return originalRename(from, to);
    });
    else t.mock.method(fs, "open", async (...args) => {
      const file = await originalOpen(...args);
      if (String(args[0]).startsWith(`${path}.`) && String(args[0]).endsWith(".tmp")) {
        handles.push(file);
        t.mock.method(file, stage, async () => { throw injected; });
      }
      return file;
    });
    syncBuiltinESMExports();
    try {
      const failed = assert.rejects(run(adjustment(stage)), error => error === injected);
      const queuedRead = run({ action: "read" });
      await failed;
      assert.equal((await queuedRead).adjustments.length, 1);
      assert.equal(await readFile(path, "utf8"), before);
      assert.ok(handles.every(file => file.fd === -1), "failed writes close every opened handle");
      assert.deepEqual((await readdir(join(root, "voice"))).filter(file => file.endsWith(".tmp")), []);
    } finally { t.mock.restoreAll(); syncBuiltinESMExports(); }
  }
  assert.equal((await run(adjustment("recovered"))).adjustments.length, 2);
  const stat = await (await import("node:fs/promises")).stat(path);
  assert.equal(stat.mode & 0o777, 0o600);
  assert.equal(stat.nlink, 1);
});

test("IPC shares asynchronous seeding across lists, waits for workspace/save, and propagates filesystem rejections", async t => {
  const { root } = await library(t);
  const { registerNexcutLocalIpc } = await import("../electron/main/ipc/nexcut-local-ipc.ts");
  const { IPC } = await import("@pi-desktop/shared");
  const docs = join(root, "docs"), dataDir = join(root, "data"), shipped = join(root, "shipped");
  await mkdir(docs); await mkdir(shipped);
  const builtin = { name: "shipped", version: 1, summary: "builtin", sampleCount: 0, profile };
  await writeFile(join(shipped, "style.json"), JSON.stringify(builtin));
  let resolveDir, resolutions = 0;
  const handlers = new Map(), opened = [];
  registerNexcutLocalIpc({ dataDir, documentsDir: () => docs,
    openPath: async path => { assert.equal(typeof path, "string"); opened.push(path); return ""; },
    builtinStylesDir: () => { resolutions++; return new Promise(resolve => { resolveDir = resolve; }); },
    registrar: { handleWithEvent: (channel, handler) => handlers.set(channel, handler), assertMainWindowSender: () => {} },
  });
  const frame = { url: "file:///trusted" };
  const event = { senderFrame: frame, sender: { mainFrame: frame, getURL: () => frame.url } };
  const call = (name, ...args) => handlers.get(IPC.invoke[name])(event, ...args);
  let settled = 0;
  const lists = Array.from({ length: 8 }, () => call("nexcutStylesList").then(value => { settled++; return value; }));
  await Promise.resolve();
  assert.equal(resolutions, 1); assert.equal(settled, 0);
  resolveDir(shipped);
  for (const list of await Promise.all(lists)) assert.equal(list[0].name, "shipped");
  const workspace = await call("nexcutWorkspacePrepare");
  assert.equal(typeof workspace.path, "string");
  await writeFile(join(workspace.path, "keep.txt"), "existing");
  assert.deepEqual(await call("nexcutWorkspacePrepare"), workspace);
  await call("nexcutStylesReveal", "shipped");
  assert.deepEqual(opened, [join(local.stylesRoot(docs), "shipped")]);
  const saving = call("nexcutFactorySave", { version: 1, scripts: [{ id: "saved" }] });
  const loading = call("nexcutFactoryLoad");
  await saving;
  assert.deepEqual(await loading, { version: 1, scripts: [{ id: "saved" }] });
  await rm(join(dataDir, "nexcut-content-factory.json"));
  await mkdir(join(dataDir, "nexcut-content-factory.json"));
  await assert.rejects(call("nexcutFactorySave", { version: 1, scripts: [] }), error => error.errorCode === "PERMISSION_DENIED");
  await assert.rejects(call("nexcutStyleLearning", "shipped", { action: "bogus" }), /Unknown/);
});

test("builtin seeding reserves style reads and concurrent seed metadata updates never lose another style", async t => {
  const { root } = await library(t);
  const data = join(root, "data"), builtinRoot = join(root, "builtins");
  const style = name => ({ name, version: 1, profile, summary: name, sampleCount: 0 });
  const first = local.seedBuiltinStyles(builtinRoot, data, [style("a")]);
  const read = local.readLocalStyle(builtinRoot, "a");
  const second = local.seedBuiltinStyles(builtinRoot, data, [style("b")]);
  await Promise.all([first, second]);
  assert.equal((await read).name, "a");
  assert.deepEqual(JSON.parse(await readFile(join(data, "nexcut-builtin-styles.json"), "utf8")).seeded, { a: 1, b: 1 });
});

test("oversized serialized learning output rejects without replacing the valid source or poisoning its queue", async t => {
  const { root, run } = await library(t);
  const state = await run(adjustment("initial"));
  const path = join(root, "voice/adjustments.json");
  const base = JSON.stringify({ ...state, extension: "" });
  const bytes = JSON.stringify({ ...state, extension: "x".repeat(8 * 1024 * 1024 - Buffer.byteLength(base)) });
  await writeFile(path, bytes);
  await assert.rejects(run(adjustment("too-large")), /size limit/);
  assert.equal(await readFile(path, "utf8"), bytes);
  assert.equal((await run({ action: "read" })).adjustments.length, 1);
  await writeFile(path, JSON.stringify(state));
  assert.equal((await run(adjustment("recovered"))).adjustments.length, 2);
});

test("the local and learning Main modules contain no synchronous filesystem API", async () => {
  for (const file of ["nexcut-local.ts", "nexcut-style-learning.ts"]) {
    const source = await readFile(new URL(`../electron/main/${file}`, import.meta.url), "utf8");
    assert.doesNotMatch(source, /\b\w+Sync\s*\(/, file);
    assert.match(source, /from "node:fs\/promises"/, file);
  }
});
