import assert from "node:assert/strict";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";

const input = { title: "Calendar topic", date: "2026-11-26", time: "18:00", timezone: "UTC", platform: "抖音", notes: "", locked: true, autoGenerate: false, leadHours: 24 };
const item = { ...input, id: "calendar-entry", revision: 1, directionId: null, directionRevision: null, createdAt: "2026-11-25T00:00:00Z", updatedAt: "2026-11-25T00:00:00Z", productionAt: null, status: "planned" };

test("calendar project link cancelled on account/page change cannot mutate or navigate after response", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { createProject } = await ssr.load("/src/features/content-factory/flows.ts");
  const { openCalendarProject } = await ssr.load("/src/features/content-factory/calendarProjects.ts");
  ssr.store.resetFactoryForTests();
  const id = await createProject({ topic: input.title, body: "Existing script" });
  ssr.store.patchProject(id, { calendarEntryId: item.id, calendarAccountId: "owner-a" });
  const before = structuredClone(ssr.store.currentFactory());
  ssr.store.setFactoryFocus({ calendarEntryId: "current-owner-b-entry" });
  let release;
  const started = new Promise((resolve) => {
    t.mock.method(globalThis, "fetch", async (_url, init) => {
      assert.ok(init.signal); resolve();
      return new Promise((done) => { release = done; });
    });
  });
  const lifetime = new AbortController();
  const opening = openCalendarProject(item, "owner-a", lifetime.signal);
  await started;
  lifetime.abort();
  release(new Response(JSON.stringify({ ok: true, data: { item: { ...item, presenterJobId: "old-task", status: "ready", videoUrl: "https://fixtures.invalid/old.mp4", script: "Old response" } } })));
  await assert.rejects(opening, (err) => err.name === "AbortError");
  assert.deepEqual(ssr.store.currentFactory(), before);
  assert.deepEqual(ssr.store.takeFactoryFocus(), { calendarEntryId: "current-owner-b-entry" });
});

test("calendar project association keeps existing identity and opens only after successful link", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { createProject } = await ssr.load("/src/features/content-factory/flows.ts");
  const { openCalendarProject } = await ssr.load("/src/features/content-factory/calendarProjects.ts");
  ssr.store.resetFactoryForTests();
  const id = await createProject({ topic: input.title });
  ssr.store.patchProject(id, { calendarEntryId: item.id, calendarAccountId: "owner-a" });
  t.mock.method(globalThis, "fetch", async (_url, init) => {
    assert.deepEqual(JSON.parse(init.body), { expectedRevision: 1, projectId: id });
    return new Response(JSON.stringify({ ok: true, data: { item: { ...item, presenterJobId: "owned-task", videoUrl: "https://fixtures.invalid/final.mp4", status: "ready", script: "Server script" } } }));
  });
  await openCalendarProject(item, "owner-a", new AbortController().signal);
  const state = ssr.store.currentFactory();
  assert.equal(state.projects.length, 1);
  assert.equal(state.projects[0].presenterJobId, "owned-task");
  assert.equal(state.projects[0].presenterStatus, "completed");
  assert.equal(state.scripts[0].body, "Server script");
  assert.deepEqual(ssr.store.takeFactoryFocus(), { projectId: id, from: "inspiration" });
});

test("cancelled calendar creation cannot insert a local project or script", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { createProject, createScriptDraft } = await ssr.load("/src/features/content-factory/flows.ts");
  const { openCalendarProject } = await ssr.load("/src/features/content-factory/calendarProjects.ts");
  ssr.store.resetFactoryForTests();
  const lifetime = new AbortController(); lifetime.abort();
  for (const operation of [() => createProject({ topic: input.title }, lifetime.signal), () => createScriptDraft({ body: "Cancelled" }, lifetime.signal), () => openCalendarProject(item, "owner-a", lifetime.signal)]) {
    await assert.rejects(operation(), (err) => err.name === "AbortError");
  }
  assert.equal(ssr.store.currentFactory().projects.length, 0);
  assert.equal(ssr.store.currentFactory().scripts.length, 0);
});

test("calendar projectId from a project drag reuses the original project without creating another draft", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { createProject } = await ssr.load("/src/features/content-factory/flows.ts");
  const { openCalendarProject } = await ssr.load("/src/features/content-factory/calendarProjects.ts");
  ssr.store.resetFactoryForTests();
  const id = await createProject({ topic: "My existing project", body: "Keep the selected script" });
  t.mock.method(globalThis, "fetch", async (_url, init) => {
    assert.deepEqual(JSON.parse(init.body), { expectedRevision: 1, projectId: id });
    return new Response(JSON.stringify({ ok: true, data: { item: { ...item, projectId: id } } }));
  });
  await openCalendarProject({ ...item, projectId: id }, "owner-a", new AbortController().signal);
  const state = ssr.store.currentFactory();
  assert.equal(state.projects.length, 1); assert.equal(state.scripts.length, 1);
  assert.equal(state.projects[0].id, id); assert.equal(state.scripts[0].body, "Keep the selected script");
  assert.equal(state.projects[0].calendarEntryId, item.id);
  assert.deepEqual(ssr.store.takeFactoryFocus(), { projectId: id, from: "inspiration" });
});
