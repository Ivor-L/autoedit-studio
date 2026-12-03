import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";

const ACCOUNT = "owner";
const failed = {
  id: "old-failed-breakdown", accountId: ACCOUNT, profileId: "default",
  kind: "breakdown", status: "failed", title: "Failed source",
  target: { kind: "inspiration", inspirationId: "source" }, createdAt: "2026-12-01T00:00:00Z",
};

test("restored breakdown failures never light navigation or appear in the result list", async t => {
  const f = await contentFactorySsr(t);
  await f.store.ensureFactoryLoaded();
  const status = await f.load("/src/features/creator/jobStatus.ts");
  const view = await f.load("/src/features/creator/CreatorNoticeHost.tsx");
  const { AutoeditNav } = await f.load("/src/features/autoedit/AutoeditNav.tsx");
  status.scopeCreatorJobs(ACCOUNT); t.after(() => status.scopeCreatorJobs(null));
  const document = { version: 1, projects: [], scripts: [], creatorNotices: [failed] };
  let writes = 0; f.api.saveNexcutFactory = async () => { writes++; };
  const factoryNav = () => f.render(createElement(AutoeditNav, { page: "chat", onNavigate() {} }));
  const list = () => f.render(createElement(view.CreatorNoticeList, { group: "factory", onClose() {} }));
  for (let restart = 0; restart < 2; restart++) {
    f.store.resetFactoryForTests(f.store.normalizeFactory(structuredClone(document)));
    assert.doesNotMatch(factoryNav(), /creator-nav-unread/);
    assert.doesNotMatch(list(), /Failed source/);
    assert.deepEqual(f.store.currentFactory().creatorNotices, [failed], "history and unread state are preserved");
  }
  const success = { ...failed, id: "successful-breakdown", status: "done", title: "Useful result" };
  const presenterFailure = { ...failed, id: "presenter-failure", kind: "presenter", title: "Presenter needs attention", target: { kind: "work", projectId: "work" } };
  const foreign = { ...success, id: "foreign-notice", accountId: "other", title: "Foreign result" };
  f.store.resetFactoryForTests({ ...document, creatorNotices: [failed, success, presenterFailure, foreign] });
  assert.match(factoryNav(), /creator-nav-unread/);
  const markup = list();
  assert.match(markup, /Useful result/); assert.match(markup, /Presenter needs attention/);
  assert.doesNotMatch(markup, /Failed source|Foreign result/);
  assert.equal(writes, 0, "rendering never deletes or acknowledges history");
});

test("repeated failed breakdown polls persist history but deliver no notification or unread attention", async t => {
  const f = await contentFactorySsr(t);
  await f.store.ensureFactoryLoaded(); await f.setupProfile();
  const status = await f.load("/src/features/creator/jobStatus.ts");
  const notices = await f.load("/src/features/creator/jobNotices.ts");
  const view = await f.load("/src/features/creator/CreatorNoticeHost.tsx");
  const { pollIterationNotices } = await f.load("/src/features/content-factory/iterationNotices.ts");
  status.scopeCreatorJobs(ACCOUNT); t.after(() => status.scopeCreatorJobs(null));
  const notifications = [], reads = [];
  let completed = false;
  const deps = {
    now: () => new Date("2026-12-01T00:00:00Z"), save: notices.persistCreatorNotice,
    read: async path => {
      reads.push(path);
      return { items: path.startsWith("/notices") ? [
        { id: "failed-job", sourceId: "source", title: "Failed source", profileId: "default", status: "failed" },
        ...(completed ? [{ id: "failed-job", sourceId: "source", title: "Useful result", profileId: "default", status: "completed" }] : []),
      ] : [] };
    },
    notify: async notice => notifications.push(notice),
  };
  let unread;
  function Probe() { unread = view.useCreatorUnread(); return null; }
  for (let poll = 0; poll < 3; poll++) {
    await pollIterationNotices(ACCOUNT, deps, new AbortController().signal);
    f.render(createElement(Probe));
    assert.deepEqual(notifications, [], "failed parsing never sends native attention");
    assert.equal(unread.factory, false);
    assert.equal(notices.creatorNotices(ACCOUNT).length, 1, "one durable failure record");
    const restored = structuredClone(f.store.currentFactory());
    f.store.resetFactoryForTests(f.store.normalizeFactory(restored));
  }
  completed = true;
  await pollIterationNotices(ACCOUNT, deps, new AbortController().signal);
  await pollIterationNotices(ACCOUNT, deps, new AbortController().signal);
  f.render(createElement(Probe));
  assert.deepEqual(notifications.map(item => [item.kind, item.status]), [["breakdown", "done"]]);
  assert.equal(unread.factory, true); assert.equal(unread.notices[0].title, "Useful result");
  assert.equal(notices.creatorNotices(ACCOUNT).length, 2);
  assert.ok(reads.every(path => /^\/(notices|metrics\/reminders|reviews\/weekly\/reminders)/.test(path)));
});
