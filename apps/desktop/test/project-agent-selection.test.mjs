import assert from "node:assert/strict";
import { register } from "node:module";
import test from "node:test";
register(new URL("./helpers/ts-import-hooks.mjs", import.meta.url));
const { createSessionSlice } = await import("../src/stores/slices/session-slice.ts");
const { createSessionCoordination } = await import("../src/stores/runtime/session-coordination.ts");
const { createSessionRuntime } = await import("../src/stores/runtime/session-runtime.ts");
const { api } = await import("../src/lib/api.ts");
const { withoutRecordKey } = await import("../src/stores/helpers/store-helpers.ts");

function fixture() {
  const restored = [];
  let state = {
    page: "projects", settingsOpen: false, activeSessionId: "other",
    sessions: [{ id: "bound", mode: "agent", projectPath: "/work", providerId: "p", modelId: "m", messageCount: 2 }],
    workspace: { path: "/work" }, activeProjectPath: "/work",
    runningSessions: {}, pendingPlans: {}, sessionMeta: {}, planningStates: {},
    retainedTranscripts: {}, retainedSessionIds: [], sessionHistory: {},
    navStack: [{ page: "projects" }], navIndex: 0, settings: {}, providers: [], recentModels: [],
    messages: [{ id: "old", role: "user", content: "unrelated" }],
    workPanelOpen: true, workPanelTabs: [], activeWorkPanelTabId: null, workPanelContexts: {},
    acknowledgeSessionOutcome: async () => {},
    restorePendingPlan: id => restored.push(["plan", id]),
    restorePendingInteractive: id => restored.push(["interactive", id]), showToast: () => {},
  };
  const access = { get: () => state, set: patch => { state = { ...state, ...(typeof patch === "function" ? patch(state) : patch) }; } };
  const runtime = createSessionRuntime(access);
  const coordination = createSessionCoordination({ ...access, runtime, withoutRecordKey });
  const slice = createSessionSlice({ ...access, runtime, ...coordination });
  return { get: access.get, set: access.set, runtime, slice, restored };
}
const detail = { id: "bound", projectPath: "/work", messages: [{ id: "answer", role: "assistant", content: "canonical", status: "complete" }] };
const tick = () => new Promise(resolve => setImmediate(resolve));

for (const warm of [false, true]) test(`preserve-route keeps projects through ${warm ? "warm" : "cold"} selection and restores real cards`, async t => {
  const f = fixture();
  if (warm) f.runtime.cacheSessionTranscript("bound", [{ id: "cached", role: "user", content: "cached" }]);
  let finish;
  t.mock.method(api, "getSession", () => new Promise(resolve => { finish = resolve; }));
  const pending = f.slice.selectSession("bound", { presentation: "preserve-route" });
  assert.equal(f.get().page, "projects", "initial selection must not unmount the project");
  await tick();
  assert.equal(f.get().page, "projects", "provisional selection must preserve the route");
  finish({ session: detail });
  await pending;
  assert.equal(f.get().page, "projects");
  assert.equal(f.get().activeSessionId, "bound");
  assert.deepEqual(f.get().navStack, [{ page: "projects" }]);
  assert.deepEqual(f.get().messages, detail.messages);
  assert.deepEqual(f.restored, [["plan", "bound"], ["interactive", "bound"]]);
  assert.ok(f.get().workPanelContexts.other, "normal work-panel context is saved");
});

test("default presentation still navigates and records chat", async t => {
  const f = fixture();
  t.mock.method(api, "getSession", async () => ({ session: detail }));
  await f.slice.selectSession("bound");
  assert.equal(f.get().page, "chat");
  assert.deepEqual(f.get().navStack.at(-1), { page: "chat", sessionId: "bound" });
});

test("preserve-route still aligns workspace and rejects superseded navigation", async t => {
  const f = fixture();
  f.set({ activeProjectPath: "/elsewhere" });
  let aligned = 0, finish;
  f.set({ activateProject: async path => { aligned++; f.set({ activeProjectPath: path }); return { path }; } });
  t.mock.method(api, "getSession", () => new Promise(resolve => { finish = resolve; }));
  const pending = f.slice.selectSession("bound", { presentation: "preserve-route" });
  await tick();
  assert.equal(aligned, 1);
  f.runtime.beginNavigationIntent();
  f.set({ page: "materials" });
  finish({ session: detail });
  await pending;
  assert.equal(f.get().page, "materials");
  assert.equal(f.get().activeSessionId, "other");
  assert.deepEqual(f.restored, []);
});

test("scope guard rejects late detail without selecting or restoring cards", async t => {
  const f = fixture();
  let valid = true, finish;
  t.mock.method(api, "getSession", () => new Promise(resolve => { finish = resolve; }));
  const pending = f.slice.selectSession("bound", { presentation: "preserve-route", isCurrent: () => valid });
  await tick();
  valid = false;
  finish({ session: detail });
  await pending;
  assert.equal(f.get().activeSessionId, "other");
  assert.equal(f.get().page, "projects");
  assert.deepEqual(f.restored, []);
});
