import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../src/features/content-factory/store.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});

/** A fresh store module per test: module state (document, focus, timers) never leaks between cases. */
function loadStore(api) {
  const module = { exports: {} };
  const imports = {
    // Outside React, useFactory() just reads the current snapshot.
    react: { useSyncExternalStore: (_subscribe, getSnapshot) => getSnapshot() },
    "../../lib/api": { api },
    "../creator/jobNoticeModel": { normalizeCreatorNotices: value => Array.isArray(value) ? value : [] },
    "./projectMaterials.ts": (() => {
      const source = readFileSync(new URL("../src/features/content-factory/projectMaterials.ts", import.meta.url), "utf8");
      const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
      const loaded = { exports: {} };
      new Function("require", "exports", "module", output)(() => assert.fail("materials model is pure"), loaded.exports, loaded);
      return loaded.exports;
    })(),
    "./scriptBodyHistory": (() => {
      const source = readFileSync(new URL("../src/features/content-factory/scriptBodyHistory.ts", import.meta.url), "utf8");
      const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
      const loaded = { exports: {} };
      new Function("require", "exports", "module", output)(() => assert.fail("script history is pure"), loaded.exports, loaded);
      return loaded.exports;
    })(),
    "./styleFinalModel": (() => {
      const source = readFileSync(new URL("../src/features/content-factory/styleFinalModel.ts", import.meta.url), "utf8");
      const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
      const loaded = { exports: {} };
      new Function("require", "exports", "module", output)(() => assert.fail("final receipt model is pure"), loaded.exports, loaded);
      return loaded.exports;
    })(),
    "./topicBrief": (() => {
      const source = readFileSync(new URL("../src/features/content-factory/topicBrief.ts", import.meta.url), "utf8");
      const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
      const loaded = { exports: {} };
      new Function("require", "exports", "module", output)(() => assert.fail("topicBrief is pure"), loaded.exports, loaded);
      return loaded.exports;
    })(),

  };
  new Function("require", "exports", "module", outputText)((id) => {
    assert.ok(Object.hasOwn(imports, id), `unexpected import ${id}`);
    return imports[id];
  }, module.exports, module);
  return module.exports;
}

function fakeApi(initial = null) {
  const saved = [];
  return {
    saved,
    loadNexcutFactory: async () => initial,
    saveNexcutFactory: async (value) => { saved.push(structuredClone(value)); },
  };
}

const script = (id, extra = {}) => ({ id, title: id, body: "", updatedAt: "2026-01-01T00:00:00.000Z", ...extra });

test("normalizeFactory keeps well-formed entries and drops malformed ones", () => {
  const { normalizeFactory } = loadStore(fakeApi());
  const result = normalizeFactory({
    version: 1,
    scripts: [script("a"), null, "x", { id: 3, body: "" }, { id: "no-body" }, { id: "b", body: "正文" }],
    projects: [{ id: "p1", title: "", createdAt: "" }, { title: "no id" }, null, 5],
  });
  assert.deepEqual(result.scripts.map((item) => item.id), ["a", "b"]);
  // Scripts without a project (from the old 文案 page) are adopted as projects of their own.
  assert.deepEqual(result.projects.map((item) => item.id), ["project-of-a", "project-of-b", "p1"]);
  assert.deepEqual(normalizeFactory({ version: 1, scripts: "nope", projects: {} }), { version: 1, scripts: [], projects: [] });
});

test("a missing document or another version starts empty", () => {
  const { normalizeFactory } = loadStore(fakeApi());
  const empty = { version: 1, scripts: [], projects: [] };
  assert.deepEqual(normalizeFactory(null), empty);
  assert.deepEqual(normalizeFactory(undefined), empty);
  assert.deepEqual(normalizeFactory({ version: 2, scripts: [script("a")], projects: [] }), empty);
});

test("upsert puts the newest item first and stamps scripts; patch merges; delete removes", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: Date.parse("2026-11-21T08:00:00Z") });
  const api = fakeApi();
  const store = loadStore(api);
  store.resetFactoryForTests();

  store.upsertScript(script("a"));
  store.upsertScript(script("b"));
  store.upsertScript(script("a", { body: "改过" }));
  store.upsertProject({ id: "p1", title: "one", createdAt: "" });
  store.upsertProject({ id: "p2", title: "two", createdAt: "" });
  store.patchProject("p1", { presenterJobId: "job-1" });
  store.patchProject("missing", { title: "ignored" });
  store.deleteScript("b");
  store.deleteProject("p2");

  t.mock.timers.tick(399);
  assert.equal(api.saved.length, 0, "saves are debounced");
  t.mock.timers.tick(1);
  assert.equal(api.saved.length, 1, "a burst of edits is one save");
  const [doc] = api.saved;
  assert.deepEqual(doc.scripts.map((item) => [item.id, item.body]), [["a", "改过"]]);
  assert.equal(doc.scripts[0].updatedAt, "2026-11-21T08:00:00.000Z");
  assert.deepEqual(doc.projects, [{ id: "p1", title: "one", createdAt: "", presenterJobId: "job-1" }]);
});

test("patching a project keeps its place; a patch that changes nothing is not saved", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const api = fakeApi();
  const store = loadStore(api);
  store.resetFactoryForTests({
    version: 1,
    scripts: [],
    projects: [{ id: "new", title: "", createdAt: "" }, { id: "old", title: "", createdAt: "" }],
  });
  store.patchProject("old", { editJobId: "edit-1" });
  const { state } = store.useFactory();
  assert.deepEqual(state.projects.map((item) => [item.id, item.editJobId]), [["new", undefined], ["old", "edit-1"]],
    "progress updates (polling) must not reorder the project list");
  const before = store.useFactory().state;
  store.patchProject("old", { editJobId: "edit-1" });
  assert.strictEqual(store.useFactory().state, before, "an unchanged patch is a no-op");
});

test("the last picked avatar is remembered, stored, and survives loading", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const api = fakeApi();
  const store = loadStore(api);
  store.resetFactoryForTests({ version: 1, scripts: [], projects: [] });
  store.setLastAvatar("a1");
  assert.equal(store.useFactory().state.lastAvatarId, "a1");
  t.mock.timers.tick(500);
  assert.equal(api.saved.at(-1).lastAvatarId, "a1");
  assert.equal(store.normalizeFactory({ version: 1, scripts: [], projects: [], lastAvatarId: "a1" }).lastAvatarId, "a1");
  assert.equal(store.normalizeFactory({ version: 1, scripts: [], projects: [], lastAvatarId: 3 }).lastAvatarId, undefined);
  const loose = store.normalizeFactory({ version: 1, scripts: [script("s1")], projects: [], lastAvatarId: "a2" });
  assert.equal(loose.lastAvatarId, "a2", "adopting old scripts keeps the remembered avatar");
  const merged = store.mergeFactory({ version: 1, scripts: [], projects: [], lastAvatarId: "a2" }, { version: 1, scripts: [], projects: [] });
  assert.equal(merged.lastAvatarId, "a2");
});

test("focus is read once and cleared", () => {
  const store = loadStore(fakeApi());
  store.resetFactoryForTests();
  store.setFactoryFocus({ projectId: "p1" });
  assert.deepEqual(store.useFactory().focus, { projectId: "p1" });
  assert.deepEqual(store.takeFactoryFocus(), { projectId: "p1" });
  assert.deepEqual(store.takeFactoryFocus(), {});
  assert.deepEqual(store.useFactory().focus, {}, "pages see the cleared focus");
  store.setFactoryFocus({ projectId: "p2", from: "inspiration" });
  assert.deepEqual(store.takeFactoryFocus(), { projectId: "p2", from: "inspiration" });
});

test("a stored document loads once; a failed load blocks saving over the file", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let loads = 0;
  const api = fakeApi({ version: 1, scripts: [script("kept", { body: "x" }), { id: 1 }], projects: [] });
  const counting = { ...api, loadNexcutFactory: async () => { loads += 1; return api.loadNexcutFactory(); } };
  const store = loadStore(counting);
  await Promise.all([store.ensureFactoryLoaded(), store.ensureFactoryLoaded()]);
  assert.equal(loads, 1);
  store.upsertScript(script("new"));
  t.mock.timers.tick(400);
  assert.deepEqual(api.saved.at(-1).scripts.map((item) => item.id), ["new", "kept"]);

  const broken = fakeApi();
  const failing = loadStore({ ...broken, loadNexcutFactory: async () => { throw new Error("damaged json"); } });
  await failing.ensureFactoryLoaded();
  failing.upsertScript(script("lost"));
  t.mock.timers.tick(400);
  assert.equal(broken.saved.length, 0, "a damaged file is never overwritten");
});

test("edits made before the stored document finishes loading are merged, not dropped", async () => {
  let release;
  const stored = { version: 1, scripts: [script("old"), script("shared", { title: "stored copy" })], projects: [] };
  const api = fakeApi();
  api.loadNexcutFactory = () => new Promise((resolve) => { release = () => resolve(stored); });
  const store = loadStore(api);
  // A page creates a draft (e.g. 写文案 on an inspiration) before anything subscribed and loaded.
  store.upsertScript(script("new"));
  store.upsertScript(script("shared", { title: "edited copy" }));
  release();
  await store.ensureFactoryLoaded();
  const { state, status } = store.useFactory();
  assert.equal(status.ready, true);
  assert.deepEqual(state.scripts.map((item) => item.id).sort(), ["new", "old", "shared"]);
  assert.equal(state.scripts.find((item) => item.id === "shared").title, "edited copy", "the newer in-memory edit wins");
  await new Promise((resolve) => setTimeout(resolve, 450));
  assert.ok(api.saved.length >= 1, "the merged document is persisted after loading");
  assert.deepEqual(api.saved.at(-1).scripts.map((item) => item.id).sort(), ["new", "old", "shared"]);
});

test("a damaged stored document blocks saving instead of overwriting it", async () => {
  const api = fakeApi();
  api.loadNexcutFactory = async () => { throw new Error("Unexpected token"); };
  const store = loadStore(api);
  store.upsertScript(script("new"));
  await store.ensureFactoryLoaded();
  await new Promise((resolve) => setTimeout(resolve, 450));
  assert.equal(store.useFactory().status.ready, false);
  assert.match(store.useFactory().status.error, /Unexpected token/);
  assert.equal(api.saved.length, 0, "nothing is written over the damaged file");
});


test("merged creative brief survives save/load and empty edits without changing original source or body", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const api = fakeApi(); const store = loadStore(api);
  store.resetFactoryForTests({ version: 1, scripts: [script("brief", { body: "Selected script", inspirationId: "source", creationBrief: "Topic and wording" })], projects: [{ id: "p", title: "Project", scriptId: "brief" }] });
  store.upsertScript({ ...store.currentFactory().scripts[0], creationBrief: "Revised idea\nKeep these facts" });
  t.mock.timers.tick(400);
  const restored = store.normalizeFactory(api.saved.at(-1)).scripts[0];
  assert.equal(restored.creationBrief, "Revised idea\nKeep these facts");
  assert.equal(restored.body, "Selected script"); assert.equal(restored.inspirationId, "source");
  store.upsertScript({ ...restored, creationBrief: "" }); t.mock.timers.tick(400);
  await store.flushFactory();
  assert.equal(store.normalizeFactory(api.saved.at(-1)).scripts[0].creationBrief, "", "clearing is an intentional edit, not a cue to restore source");
  assert.equal(store.normalizeFactory({ version: 1, scripts: [script("bad", { creationBrief: 123 })], projects: [] }).scripts[0].creationBrief, undefined);
});
