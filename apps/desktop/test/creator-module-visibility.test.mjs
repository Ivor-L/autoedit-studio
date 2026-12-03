import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";

for (const hidden of [false, true]) test(`creator presentation policy: hidden=${hidden}`, async t => {
  const f = await contentFactorySsr(t, { hiddenCreatorModules: hidden });
  const policy = await f.load("/src/features/autoedit/moduleVisibility.ts");
  const { AutoeditNav } = await f.load("/src/features/autoedit/AutoeditNav.tsx");
  const { WorkArtifactCard } = await f.load("/src/features/creator/WorkArtifactCards.tsx");
  const { openCreatorNoticeTarget, useCreatorRouteRequest } = await f.load("/src/features/creator/jobRoutes.ts");
  await f.store.ensureFactoryLoaded();
  const history = [{ page: "chat" }, { page: "profiles" }, { page: "edit" }];
  f.useAppStore.setState({ page: "chat", navStack: history, navIndex: 2 });
  assert.equal(policy.CREATOR_MODULES_HIDDEN, hidden);
  for (const page of ["inspiration", "projects", "profiles"]) {
    f.useAppStore.getState().setPage(page);
    assert.equal(f.useAppStore.getState().page, hidden ? "edit" : page);
  }
  for (const page of ["chat", "edit", "avatars", "styles", "presets", "materials"]) {
    f.useAppStore.getState().setPage(page); assert.equal(f.useAppStore.getState().page, page);
  }
  f.useAppStore.setState({ navStack: history, navIndex: 2 });
  f.useAppStore.getState().navBack(); assert.equal(f.useAppStore.getState().page, hidden ? "edit" : "profiles");
  f.useAppStore.setState({ navIndex: 0 }); f.useAppStore.getState().navForward();
  assert.equal(f.useAppStore.getState().page, hidden ? "edit" : "profiles");
  const html = f.render(createElement(AutoeditNav, { page: "edit", onNavigate() {} }));
  assert.match(html, /data-nav="autoedit-edit"/); assert.match(html, /data-nav="autoedit-assets"/);
  if (hidden) assert.doesNotMatch(html, /data-nav="autoedit-(factory|profiles)"/);
  else assert.match(html, /data-nav="autoedit-factory"/);
  const artifact = { kind: "script", title: "Original", body: "A useful script", sourceMessageId: "message", index: 0 };
  const card = f.render(createElement(WorkArtifactCard, { artifact, scope: { accountId: "owner", sessionId: "chat" } }));
  assert.match(card, /A useful script/); assert.match(card, /复制/);
  if (hidden) assert.doesNotMatch(card, /data-action="save-work"|work-artifact-target/);
  else assert.match(card, /data-action="save-work"/);
  if (hidden) {
    f.useAppStore.setState({ page: "chat" });
    openCreatorNoticeTarget("owner", "notice", { kind: "work", projectId: "old-work" });
    assert.equal(f.useAppStore.getState().page, "chat");
    let route; function Probe() { route = useCreatorRouteRequest("owner"); return null; }
    f.render(createElement(Probe)); assert.equal(route, null);
    assert.equal(policy.creatorTargetVisible({ kind: "conversation" }), true);
    assert.equal(policy.creatorTargetVisible({ kind: "edit" }), true);
  }
});


test("hidden factory discovery still observes known media jobs", async t => {
  const f = await contentFactorySsr(t, { hiddenCreatorModules: true });
  const jobs = await f.load("/src/features/creator/jobStatus.ts");
  const { createCreatorJobObserver } = await f.load("/src/features/creator/jobObserver.ts");
  await f.store.ensureFactoryLoaded(); jobs.scopeCreatorJobs("owner");
  jobs.rememberCreatorJob("owner", { kind: "presenter", id: "p", title: "Presenter", target: { kind: "conversation", sessionId: "chat" }, initialStatus: "processing" });
  jobs.rememberCreatorJob("owner", { kind: "automation", id: "hidden-run", title: "Hidden", target: { kind: "automation", runId: "hidden-run" } });
  const reads = [];
  const observer = createCreatorJobObserver("owner", { discoverFactory: false, now: () => 1,
    read: async (kind, id) => { reads.push(kind); return { jobId: id, status: "processing" }; },
    notify: async () => {}, onError: assert.fail });
  t.after(() => { observer.stop(); jobs.scopeCreatorJobs(null); });
  observer.tick(); for (let i = 0; i < 20 && observer.pending(); i++) await new Promise(setImmediate);
  assert.deepEqual(reads, ["presenter"]);
  assert.equal(jobs.getCreatorJobStatus("owner", "presenter", "p").status, "processing");
});
