import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";
import { creatorNativeHarness } from "./helpers/creator-native.mjs";
const ACCOUNT = "creator-account";
const job = (kind, id, initialStatus) => ({ kind, id, title: `Title ${id}`, target: kind === "presenter" ? { kind: "work", projectId: "work-1" } : kind === "calendar" ? { kind: "calendar", entryId: id } : kind === "automation" ? { kind: "automation", runId: id } : { kind: "edit", jobId: id }, initialStatus });
const settle = () => new Promise(setImmediate);
async function flush(observer) { for (let i = 0; i < 40 && observer.pending(); i++) await settle(); assert.equal(observer.pending(), 0); }
async function step(observer) { observer.tick(); await flush(observer); }
async function fixture(t, read) {
  const f = await contentFactorySsr(t);
  const status = await f.load("/src/features/creator/jobStatus.ts");
  const notices = await f.load("/src/features/creator/jobNotices.ts");
  const model = await f.load("/src/features/creator/jobObserver.ts");
  await f.store.ensureFactoryLoaded(); status.scopeCreatorJobs(ACCOUNT);
  let now = Date.parse("2026-11-27T12:00:00Z"); const delivered = [], errors = [];
  const observer = model.createCreatorJobObserver(ACCOUNT, { read: read ?? (async () => ({ items: [] })), now: () => now,
    notify: async value => delivered.push(value), onError: (kind, error) => errors.push({ kind, error }) });
  t.after(() => { observer.stop(); status.scopeCreatorJobs(null); });
  return { ...f, status, notices, model, observer, delivered, errors, advance: ms => { now += ms; } };
}

test("historical terminal baseline is silent; known active tasks finish/fail once across navigation and restart", async t => {
  const states = { historical: "done", edit: "running", presenter: "processing" };
  const f = await fixture(t, async (kind, id) => kind === "edit" ? { id, status: states[id] }
    : kind === "presenter" ? { jobId: id, status: states[id] } : { items: [] });
  for (const item of [job("edit", "historical"), job("edit", "edit"), job("presenter", "presenter")]) f.status.rememberCreatorJob(ACCOUNT, item);
  await step(f.observer); await step(f.observer); await step(f.observer);
  assert.equal(f.delivered.length, 0);
  f.useAppStore.setState({ page: "chat" }); // Originating page is absent.
  states.edit = "done"; states.presenter = "failed"; f.advance(5000);
  await step(f.observer); await step(f.observer);
  assert.deepEqual(f.delivered.map(item => [item.kind, item.status]).sort(), [["edit", "done"], ["presenter", "failed"]]);
  assert.equal(f.status.getCreatorJobStatus(ACCOUNT, "edit", "edit").status, "done");
  assert.equal(f.status.getCreatorJobStatus("another-account", "edit", "edit"), null);
  f.advance(60000); await step(f.observer); await step(f.observer); assert.equal(f.delivered.length, 2);
  const document = structuredClone(f.store.currentFactory()); f.store.resetFactoryForTests(f.store.normalizeFactory(document));
  assert.equal(f.notices.creatorNotices(ACCOUNT).length, 2, "store normalization preserves acknowledged notices");
  f.observer.stop();
  const restored = f.model.createCreatorJobObserver(ACCOUNT, { read: async (kind, id) => kind === "edit" ? { id, status: "done" } : { items: [] }, now: () => Date.now(), notify: async item => f.delivered.push(item), onError: assert.fail });
  t.after(restored.stop); await step(restored); await step(restored); await step(restored);
  assert.equal(f.delivered.length, 2);
});

test("read slots are <=2, no overlap, capped jobs, paused/stopped/stale responses cannot publish", async t => {
  const reads = [];
  const f = await fixture(t, (kind, id, signal) => new Promise(resolve => reads.push({ kind, id, signal, resolve })));
  for (let i = 0; i < 100; i++) f.status.rememberCreatorJob(ACCOUNT, job("edit", `edit-${i}`));
  f.observer.tick(); f.observer.tick(); assert.equal(reads.length, 2); assert.equal(f.observer.pending(), 2);
  assert.ok(f.observer.size() <= 48);
  f.advance(60000); f.observer.tick(); assert.equal(reads.length, 2, "pending reads retain their slots");
  f.observer.pause(); assert.ok(reads.every(item => item.signal.aborted));
  for (const item of reads) item.resolve({ items: [{ id: "stale-calendar", status: "ready" }] });
  await flush(f.observer); assert.equal(f.status.getCreatorJobStatus(ACCOUNT, "calendar", "stale-calendar"), null);
  f.observer.resume(); f.observer.tick(); f.observer.stop();
  for (const item of reads.slice(2)) item.resolve({ id: item.id, status: "done" });
  await flush(f.observer); assert.equal(f.delivered.length, 0);
});

test("5s exact jobs and 20s bounded discovery; mismatched IDs and account owners are ignored", async t => {
  const reads = [];
  const f = await fixture(t, async (kind, id) => { reads.push({ kind, id }); return kind === "edit" ? { id: "wrong", status: "done" } : kind === "presenter" ? { jobId: id, status: "processing" } : { items: [] }; });
  f.store.upsertProject({ id: "other", title: "Other", createdAt: "", artifactAccountId: "another", presenterJobId: "private", editJobId: "private-edit" });
  f.status.rememberCreatorJob(ACCOUNT, job("presenter", "presenter")); f.status.rememberCreatorJob(ACCOUNT, job("edit", "edit"));
  for (let i = 0; i < 4; i++) await step(f.observer);
  const initial = reads.length; f.advance(4999); await step(f.observer); assert.equal(reads.length, initial);
  f.advance(1); await step(f.observer);
  assert.equal(reads.filter(item => item.kind === "presenter").length, 2);
  assert.equal(reads.filter(item => item.kind === "calendarList").length, 1);
  assert.equal(f.status.getCreatorJobStatus(ACCOUNT, "edit", "edit"), null);
  assert.ok(!reads.some(item => item.id.startsWith("private")));
  f.advance(15000); await step(f.observer); await step(f.observer);
  assert.equal(reads.filter(item => item.kind === "calendarList").length, 2);
});

test("failed persistence does not poison dedupe; successful flush is required before native delivery", async t => {
  let status = "running", fail = true;
  const f = await fixture(t, async (kind, id) => kind === "edit" ? { id, status } : { items: [] });
  f.api.saveNexcutFactory = async () => { if (fail) throw Error("disk full"); };
  f.status.rememberCreatorJob(ACCOUNT, job("edit", "edit"));
  await step(f.observer); await step(f.observer); await step(f.observer);
  status = "done"; f.advance(5000); await step(f.observer);
  assert.equal(f.delivered.length, 0); assert.equal(f.notices.creatorNotices(ACCOUNT).length, 0);
  assert.equal(f.errors.length, 1);
  fail = false; f.advance(5000); await step(f.observer);
  assert.equal(f.delivered.length, 1); assert.equal(f.notices.creatorNotices(ACCOUNT).length, 1);
});

test("calendar and automation terminal baseline is silent; live outcomes notify and existing server reads suppress replay", async t => {
  let complete = false;
  const f = await fixture(t, async kind => kind === "calendarList" ? { items: [{ id: "entry", title: "Scheduled", status: complete ? "ready" : "generating" }, { id: "old", status: "ready" }] }
    : kind === "runs" ? { items: [{ id: "run", status: complete ? "failed" : "recommending" }] } : { items: [] });
  await step(f.observer); await step(f.observer); assert.equal(f.delivered.length, 0);
  complete = true; f.advance(20000); await step(f.observer); await step(f.observer);
  assert.deepEqual(f.delivered.map(item => item.target.kind).sort(), ["automation", "calendar"]);
  assert.equal(f.notices.creatorNotices(ACCOUNT).length, 2);
  assert.equal(f.model.creatorOutcome("edit", "review"), null); assert.equal(f.model.creatorOutcome("automation", "partial"), "failed");
});

test("a submitted known task can finish before its first GET; its active seed is consumed once", async t => {
  let reads = 0;
  const f = await fixture(t, async (kind, id) => {
    if (kind === "edit") { reads += 1; return { id, status: "done" }; }
    return { items: [] };
  });
  f.status.rememberCreatorJob(ACCOUNT, job("edit", "new-edit", "queued"));
  for (let i = 0; i < 3; i++) await step(f.observer);
  assert.equal(f.delivered.length, 1); assert.equal(reads, 1);
  for (let i = 0; i < 3; i++) {
    f.status.rememberCreatorJob(ACCOUNT, job("edit", "new-edit", "queued"));
    f.advance(20000); await step(f.observer); await step(f.observer);
  }
  assert.equal(f.delivered.length, 1); assert.equal(reads, 1, "terminal task must not reopen from its consumed seed");
});

test("isolated user path: running Work -> leave page -> authoritative GET -> card/nav unread -> native click -> exact Work -> read -> restart", async t => {
  const f = await fixture(t);
  f.observer.stop();
  const native = creatorNativeHarness(); const scopeId = "isolated-scope";
  await native.scope({ accountId: ACCOUNT, scopeId });
  const routes = await f.load("/src/features/creator/jobRoutes.ts");
  const view = await f.load("/src/features/creator/CreatorNoticeHost.tsx");
  const copy = await f.load("/src/features/creator/noticeText.ts");
  const { AutoeditNav } = await f.load("/src/features/autoedit/AutoeditNav.tsx");
  f.store.upsertProject({ id: "work-1", title: "A real Work", createdAt: "2026-11-27", presenterJobId: "presenter" });
  let complete = false, now = Date.parse("2026-11-27T12:00:00Z"); const requests = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    requests.push({ url: String(url), method: init?.method ?? "GET" });
    let data = { items: [] };
    if (String(url).includes("/presenter/jobs/presenter")) data = { jobId: "presenter", status: complete ? "completed" : "processing", videoUrl: complete ? "https://media.invalid/video.mp4" : null };
    return Response.json({ ok: true, data });
  };
  t.after(() => { globalThis.fetch = original; });
  const observer = f.model.createCreatorJobObserver(ACCOUNT, { read: f.model.readCreatorStatus, now: () => now,
    notify: async notice => native.show({ ...copy.noticeNativeCopy(notice, "en"), id: notice.id, accountId: ACCOUNT, scopeId, target: notice.target }), onError: assert.fail });
  t.after(observer.stop);
  for (let i = 0; i < 3; i++) await step(observer);
  f.useAppStore.setState({ page: "chat" }); complete = true; now += 5000; await step(observer);
  let visible;
  function CardProbe() { visible = f.status.useCreatorJobStatus(ACCOUNT, "presenter", "presenter"); return createElement("span", null, visible.status); }
  assert.match(f.render(createElement(CardProbe)), /completed/); assert.match(visible.data.videoUrl, /video.mp4$/);
  let unread;
  function NavProbe() { unread = view.useCreatorUnread(); return null; }
  f.render(createElement(NavProbe)); assert.equal(unread.factory, true);
  assert.match(f.render(createElement(AutoeditNav, { page: "chat", onNavigate: () => {} })), /creator-nav-unread/);
  assert.equal(native.objects.length, 1); native.objects[0].emit("click");
  const activation = native.activations[0].payload;
  assert.equal(activation.sessionId, undefined); assert.equal(activation.turnId, undefined);
  const notice = f.notices.creatorNotices(ACCOUNT).find(item => item.id === activation.id);
  routes.openCreatorNoticeTarget(ACCOUNT, notice.id, notice.target);
  assert.equal(f.useAppStore.getState().page, "projects"); assert.equal(f.snapshot().focus.projectId, "work-1");
  await f.notices.readCreatorNotice(ACCOUNT, notice.id, () => true);
  f.render(createElement(NavProbe)); assert.equal(unread.factory, false);
  assert.doesNotMatch(f.render(createElement(AutoeditNav, { page: "projects", onNavigate: () => {} })), /creator-nav-unread/);
  const document = structuredClone(f.store.currentFactory()); f.store.resetFactoryForTests(f.store.normalizeFactory(document));
  assert.ok(f.notices.creatorNotices(ACCOUNT)[0].readAt);
  assert.ok(requests.every(item => item.method === "GET"));
  assert.ok(!requests.some(item => /Agent|produce|retry|render|\/api\/jobs\?/.test(item.url)));
});

test("same-account resume restores terminal media snapshots without duplicate notices", async t => {
  let completed = false;
  const f = await fixture(t, async (kind, id) => kind === "presenter" ? { jobId: id, status: completed ? "completed" : "processing", videoUrl: completed ? "https://fixture.invalid/result.mp4" : null } : { items: [] });
  f.status.rememberCreatorJob(ACCOUNT, job("presenter", "unsaved", "processing"));
  await step(f.observer); await step(f.observer); await step(f.observer);
  completed = true; f.advance(5000); await step(f.observer); await step(f.observer);
  assert.equal(f.delivered.length, 1);
  f.observer.pause(); f.status.scopeCreatorJobs(null); f.status.scopeCreatorJobs(ACCOUNT); f.observer.resume();
  assert.equal(f.status.getCreatorJobStatus(ACCOUNT, "presenter", "unsaved").data.videoUrl, "https://fixture.invalid/result.mp4");
  f.advance(60000); await step(f.observer); assert.equal(f.delivered.length, 1);
});
