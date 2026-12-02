import assert from "node:assert/strict";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";

const at = seconds => new Date(Date.UTC(2026, 11, 1, 0, 0, seconds)).toISOString();
const work = (fields = {}) => ({ id: "work", title: "Measured experiment", accountId: "owner", profileId: "profile", createdAt: at(0), ...fields });
const document = projects => ({ version: 1, scripts: [], projects });
const step = (stage, start, end, extra = {}) => ({ stage, status: "done", summary: stage, at: at(end), startedAt: at(start), completedAt: at(end), ...extra });
const response = (data = {}) => new Response(JSON.stringify({ ok: true, data }));
function deferred() { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; }
async function setup(t, projects = [work()]) {
  const f = await contentFactorySsr(t);
  const saves = [];
  f.api.loadNexcutFactory = async () => structuredClone(document(projects));
  f.api.saveNexcutFactory = async value => { saves.push(structuredClone(value)); };
  await f.setupProfile("owner", "profile");
  const scope = await f.load("/src/features/content-factory/profileScope.ts");
  await f.store.ensureFactoryLoaded();
  const reports = await f.load("/src/features/content-factory/projectReporting.ts");
  const notices = await f.load("/src/features/content-factory/iterationNotices.ts");
  const requests = [];
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(input), path = url.pathname.replace("/api/cloud/content", "");
    assert.equal(url.searchParams.get("profileId"), "profile");
    requests.push({ path, method: init.method, body: init.body ? JSON.parse(init.body) : undefined });
    if (path === "/projects/summary") { assert.equal(init.method, "PUT"); return response(); }
    assert.ok(["/notices", "/metrics/reminders", "/reviews/weekly/reminders"].includes(path), `Unexpected request: ${path}`);
    assert.equal(init.method, "GET");
    return response({ items: path === "/notices" ? [{ id: "finished", sourceId: "source", profileId: "profile", status: "completed", createdAt: at(20) }] : [] });
  };
  t.after(async () => { await f.store.flushFactory().catch(() => {}); });
  return { ...f, scope, reports, notices, saves, requests };
}

test("stored reporting corruption is bounded and cannot coerce revisions or skip unsynced work", { timeout: 120_000 }, async t => {
  const f = await setup(t);
  const invalid = [null, [], "metadata", 7, { revision: "9", signature: "sig", synced: true }, { revision: -1, signature: "sig", synced: true }, { revision: 1.5, signature: "sig", synced: true }, { revision: NaN }, { revision: Infinity }, { revision: Number.MAX_SAFE_INTEGER + 1 }];
  for (const reporting of invalid) {
    const project = f.store.normalizeFactory(document([work({ reporting, completedAt: { bad: true } })])).projects[0];
    assert.equal(project.reporting, undefined);
    assert.equal(project.completedAt, undefined);
  }
  const normalized = f.store.normalizeFactory(document([work({ reporting: { revision: 9, signature: {}, synced: true }, completedAt: at(15) })])).projects[0];
  assert.deepEqual(normalized.reporting, { revision: 9, signature: "", synced: false });
  assert.equal(normalized.completedAt, at(15));
  for (const completedAt of [null, 123, "not-a-date", "x".repeat(100)]) assert.equal(f.store.normalizeFactory(document([work({ completedAt })])).projects[0].completedAt, undefined);
  const input = f.reports.projectReportInput(work());
  const signature = JSON.stringify(input);
  const prior = f.store.normalizeFactory(document([work({ reporting: { revision: 8, signature, synced: "yes" } })])).projects[0];
  assert.deepEqual(prior.reporting, { revision: 8, signature, synced: false });
  f.store.resetFactoryForTests(document([prior]));
  await f.reports.syncProjectReport("work", () => true);
  assert.equal(f.requests[0].body.revision, 8);
});

test("manual done timestamp survives archive, persistence, restart and free summary retries", { timeout: 120_000 }, async t => {
  const f = await setup(t, [work({ steps: [step("script", 0, 10), step("presenter", 5, 15)] })]);
  const { setTopicProjectState } = await f.load("/src/features/content-factory/flows.ts");
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse(at(40)) });
  await setTopicProjectState("work", { manualStatus: "done" });
  const completedAt = f.store.currentFactory().projects[0].completedAt;
  assert.equal(completedAt, at(40));
  t.mock.timers.tick(60_000);
  await setTopicProjectState("work", { archived: true });
  await setTopicProjectState("work", { manualStatus: "done" });
  assert.equal(f.store.currentFactory().projects[0].completedAt, completedAt);
  await f.store.flushFactory();
  const persisted = f.saves.at(-1);
  const restarted = await setup(t, persisted.projects);
  await restarted.reports.syncProjectReport("work", () => true);
  assert.deepEqual(restarted.requests[0], { path: "/projects/summary", method: "PUT", body: { projectId: "work", completedAt, productionSeconds: 15, tasks: [
    { id: "presenter:work", startedAt: at(5), endedAt: at(15) }, { id: "script:work", startedAt: at(0), endedAt: at(10) },
  ], revision: 1 } });
  await restarted.reports.syncProjectReport("work", () => true);
  assert.equal(restarted.requests.length, 1);
  const restore = await restarted.load("/src/features/content-factory/flows.ts");
  await restore.setTopicProjectState("work", { manualStatus: undefined });
  assert.equal(restarted.store.currentFactory().projects[0].completedAt, undefined);
});

test("finished edits and skipped presenter edits use actual known times, never a reporting patch time", { timeout: 120_000 }, async t => {
  const f = await setup(t), input = f.reports.projectReportInput;
  assert.equal(input(work({ manualStatus: "done", completedAt: at(8), updatedAt: at(99), steps: [step("edit", 0, 30)] })).completedAt, at(8));
  assert.equal(input(work({ editStatus: "completed", updatedAt: at(99), steps: [step("edit", 0, 30)] })).completedAt, at(30));
  assert.equal(input(work({ editSkipped: true, presenterStatus: "completed", updatedAt: at(99), steps: [step("presenter", 0, 20)] })).completedAt, at(20));
  assert.equal(input(work({ editSkipped: true, recordedVideo: { upload: "clip", name: "Clip", accountId: "owner" }, steps: [step("presenter", 0, 20), { stage: "edit", status: "done", summary: "Skip", at: at(25) }] })).completedAt, at(25));
  assert.equal(input(work({ editStatus: "completed", updatedAt: at(99) })).completedAt, undefined);
  assert.equal(input(work({ presenterStatus: "completed", steps: [step("presenter", 0, 20)] })).completedAt, undefined);
  const published = work({ publishRecords: [{ id: "post", platform: "video", publishedAt: at(35) }], steps: [step("publish", 0, 90)] });
  assert.equal(input(published).completedAt, at(35));
});

test("production uses a chronological interval union and ignores missing, invalid and reversed task times", { timeout: 120_000 }, async t => {
  const f = await setup(t), { workProductionSeconds } = await f.load("/src/features/content-factory/reviewActions.ts");
  const steps = [step("edit", 30, 40), step("script", 0, 10), step("presenter", 5, 15), step("cover", 10, 12), step("publish", 15, 20), step("topic", 40, 40), step("edit", 50, 30), step("script", 0, 1, { startedAt: "invalid" }), step("cover", 0, 1, { completedAt: undefined })];
  assert.equal(workProductionSeconds(work({ steps })), 30);
  assert.equal(workProductionSeconds(work({ steps: [] })), undefined);
  assert.equal(workProductionSeconds(work({ steps: [step("edit", 1, 1)] })), 0);
  assert.equal(workProductionSeconds(work({ steps: [step("edit", 0, 1, { startedAt: 123 })] })), undefined);
  assert.equal(workProductionSeconds(work({ steps: [step("script", 0, 1, { completedAt: at(0).replace(".000Z", ".250Z") })] })), 0.25);
});

test("revision and signature reach durable storage before PUT; failed save never sends and restart reuses revision", { timeout: 120_000 }, async t => {
  const f = await setup(t, [work({ manualStatus: "done", completedAt: at(20) })]);
  const written = deferred(), durable = deferred();
  let disk;
  f.api.saveNexcutFactory = async value => { disk = structuredClone(value); written.resolve(); await durable.promise; };
  const pending = f.reports.syncProjectReport("work", () => true);
  await written.promise;
  assert.equal(f.requests.length, 0);
  assert.equal(disk.projects[0].reporting.revision, 1);
  assert.equal(disk.projects[0].reporting.synced, false);
  assert.equal(disk.projects[0].reporting.signature, JSON.stringify(f.reports.projectReportInput(disk.projects[0])));
  durable.reject(new Error("disk unavailable"));
  await assert.rejects(pending, /disk unavailable/);
  assert.equal(f.requests.length, 0);
  f.api.saveNexcutFactory = async value => { disk = structuredClone(value); };
  await f.reports.syncProjectReport("work", () => true);
  assert.equal(f.requests[0].body.revision, 1);
  // Simulate a crash after durable admission but before acknowledgment.
  disk.projects[0].reporting.synced = false;
  const restarted = await setup(t, disk.projects);
  await restarted.reports.syncProjectReport("work", () => true);
  assert.equal(restarted.requests[0].body.revision, 1);
});

test("failed PUT retries the same revision, changed payload increases monotonically and concurrent calls dedupe", { timeout: 120_000 }, async t => {
  const f = await setup(t, [work({ editStatus: "completed", steps: [step("edit", 0, 10)] })]);
  const fetch = globalThis.fetch;
  let fail = true;
  globalThis.fetch = async (...args) => { const result = await fetch(...args); return fail ? new Response(JSON.stringify({ ok: false, error: { message: "Summary unavailable" } }), { status: 503 }) : result; };
  await assert.rejects(f.reports.syncProjectReport("work", () => true), /Summary unavailable/);
  assert.equal(f.store.currentFactory().projects[0].reporting.synced, false);
  fail = false;
  await Promise.all([f.reports.syncProjectReport("work", () => true), f.reports.syncProjectReport("work", () => true)]);
  assert.deepEqual(f.requests.map(row => row.body.revision), [1, 1]);
  f.store.patchProject("work", { steps: [step("edit", 0, 20)] });
  await f.reports.syncProjectReport("work", () => true);
  assert.deepEqual(f.requests.map(row => row.body.revision), [1, 1, 2]);
  assert.equal(f.requests[2].body.completedAt, at(20));
  f.store.patchProject("work", { title: "Unrelated local title", updatedAt: at(99) });
  await f.reports.syncProjectReport("work", () => true);
  assert.equal(f.requests.length, 3);
  await f.store.flushFactory();
  const restarted = await setup(t, f.saves.at(-1).projects);
  await restarted.reports.syncProjectReport("work", () => true);
  assert.equal(restarted.requests.length, 0);
});

test("stale profile, account and cancellation before send cannot submit or acknowledge a report", { timeout: 120_000 }, async t => {
  const f = await setup(t);
  const written = deferred(), durable = deferred();
  f.api.saveNexcutFactory = async () => { written.resolve(); await durable.promise; };
  const pending = f.reports.syncProjectReport("work", () => true);
  await written.promise;
  f.scope.setProfileScope("owner", "other", "profile"); durable.resolve();
  await assert.rejects(pending, { name: "AbortError" });
  assert.equal(f.requests.length, 0);
  f.scope.setProfileScope("owner", "profile", "profile");
  f.api.saveNexcutFactory = async () => {};
  f.api.nexcutAccountStatus = async () => ({ loggedIn: true, user: { id: "someone-else" } });
  await assert.rejects(f.reports.syncProjectReport("work", () => true), /Account changed/);
  assert.equal(f.requests.length, 0);
  assert.equal(f.store.currentFactory().projects[0].reporting.synced, false);
  f.api.nexcutAccountStatus = async () => ({ loggedIn: true, user: { id: "owner" } });
  const controller = new AbortController(); controller.abort();
  await f.reports.syncProjectReport("work", () => !controller.signal.aborted, controller.signal);
  assert.equal(f.requests.length, 0);
});

test("stale HTTP success and a changed work payload cannot acknowledge obsolete summaries", { timeout: 120_000 }, async t => {
  const f = await setup(t), fetch = globalThis.fetch;
  for (const change of [() => f.scope.setProfileScope("owner", "other", "profile"), () => { f.api.nexcutAccountStatus = async () => ({ loggedIn: false }); }, () => f.store.patchProject("work", { manualStatus: "done", completedAt: at(20) })]) {
    f.scope.setProfileScope("owner", "profile", "profile");
    f.api.nexcutAccountStatus = async () => ({ loggedIn: true, user: { id: "owner" } });
    f.store.resetFactoryForTests(document([work()]));
    const sent = deferred(), reply = deferred();
    globalThis.fetch = async (...args) => { const result = await fetch(...args); sent.resolve(); await reply.promise; return result; };
    const pending = f.reports.syncProjectReport("work", () => true);
    await sent.promise; change(); reply.resolve();
    await pending.catch(error => { assert.ok(error.name === "AbortError" || /Account changed/.test(error.message)); });
    assert.equal(f.store.currentFactory().projects[0].reporting.synced, false);
  }
  globalThis.fetch = fetch;
  await f.reports.syncProjectReport("work", () => true);
  assert.equal(f.requests.at(-1).body.revision, 2);
  assert.equal(f.requests.at(-1).body.completedAt, at(20));
});

test("summary sync failures do not block GET notices or other projects, remain observable and retry next poll", { timeout: 120_000 }, async t => {
  const f = await setup(t, [work(), work({ id: "second" })]);
  const fetch = globalThis.fetch;
  let fail = true;
  globalThis.fetch = async (input, init) => { const result = await fetch(input, init); return new URL(input).pathname.endsWith("/projects/summary") && JSON.parse(init.body).projectId === "work" && fail ? new Response(JSON.stringify({ ok: false, error: { message: "Summary unavailable" } }), { status: 503 }) : result; };
  const notified = [];
  f.api.showCreatorNotification = async notice => { notified.push(notice); };
  const deps = { ...f.notices.iterationNoticeDependencies, notify: notice => f.api.showCreatorNotification(notice) };
  await assert.rejects(f.notices.observeIteration("owner", deps, new AbortController().signal), error => error instanceof AggregateError && error.errors.some(error => error.message.includes("Summary")));
  assert.equal(notified.length, 1);
  assert.equal(f.store.currentFactory().creatorNotices.length, 1);
  assert.ok(f.saves.some(value => value.creatorNotices?.[0]?.id === notified[0].id));
  assert.equal(f.requests.filter(row => row.method === "GET").length, 3);
  assert.equal(f.store.currentFactory().projects.find(row => row.id === "second").reporting.synced, true);
  fail = false;
  await f.notices.observeIteration("owner", deps, new AbortController().signal);
  assert.equal(notified.length, 1);
  assert.deepEqual(f.requests.filter(row => row.body?.projectId === "work").map(row => row.body.revision), [1, 1]);
  await f.store.flushFactory();
  const saved = f.saves.at(-1), restarted = await setup(t, saved.projects);
  restarted.store.resetFactoryForTests(restarted.store.normalizeFactory(saved));
  restarted.api.showCreatorNotification = async notice => notified.push(notice);
  await restarted.notices.observeIteration("owner", { ...restarted.notices.iterationNoticeDependencies, notify: notice => restarted.api.showCreatorNotification(notice) }, new AbortController().signal);
  assert.equal(notified.length, 1);
  assert.equal(restarted.requests.filter(row => row.method === "PUT").length, 0);
});


test("cancellation during account verification fences the real HTTP send and leaves the revision retryable", { timeout: 120_000 }, async t => {
  const f = await setup(t), verifying = deferred(), verified = deferred();
  const controller = new AbortController();
  f.api.nexcutAccountStatus = async () => { verifying.resolve(); return verified.promise; };
  const pending = f.reports.syncProjectReport("work", () => true, controller.signal);
  await verifying.promise;
  controller.abort(); verified.resolve({ loggedIn: true, user: { id: "owner" } });
  await assert.rejects(pending, { name: "AbortError" });
  assert.equal(f.requests.length, 0);
  assert.equal(f.store.currentFactory().projects[0].reporting.synced, false);
  f.api.nexcutAccountStatus = async () => ({ loggedIn: true, user: { id: "owner" } });
  await f.reports.syncProjectReport("work", () => true);
  assert.equal(f.requests[0].body.revision, 1);
});

test("profile leave-and-return starts a new scoped attempt without accepting the earlier response", { timeout: 120_000 }, async t => {
  const f = await setup(t), fetch = globalThis.fetch, sent = deferred(), reply = deferred();
  let first = true;
  globalThis.fetch = async (...args) => { const result = await fetch(...args); if (first) { first = false; sent.resolve(); await reply.promise; } return result; };
  const old = f.reports.syncProjectReport("work", () => true);
  await sent.promise;
  f.scope.setProfileScope("owner", "other", "profile");
  f.scope.setProfileScope("owner", "profile", "profile");
  await f.reports.syncProjectReport("work", () => true);
  assert.equal(f.requests.length, 2);
  assert.deepEqual(f.requests.map(row => row.body.revision), [1, 1]);
  assert.equal(f.store.currentFactory().projects[0].reporting.synced, true);
  reply.resolve(); await assert.rejects(old, { name: "AbortError" });
  assert.equal(f.store.currentFactory().projects[0].reporting.synced, true);
});

test("corrupt signatures retain the numeric high-water mark and exhausted revisions fail closed", { timeout: 120_000 }, async t => {
  const f = await setup(t);
  for (const signature of ["not JSON", "x".repeat(65537), "{}", "[]"]) {
    const normalized = f.store.normalizeFactory(document([work({ reporting: { revision: 11, signature, synced: true } })]));
    assert.deepEqual(normalized.projects[0].reporting, { revision: 11, signature: "", synced: false });
    f.store.resetFactoryForTests(normalized);
    await f.reports.syncProjectReport("work", () => true);
    assert.equal(f.requests.at(-1).body.revision, 12);
  }
  const signature = JSON.stringify(f.reports.projectReportInput(work()));
  f.store.resetFactoryForTests(document([work({ reporting: { revision: Number.MAX_SAFE_INTEGER, signature: "", synced: false } })]));
  await assert.rejects(f.reports.syncProjectReport("work", () => true), /revision exhausted/);
  assert.equal(f.requests.length, 4);
  f.store.resetFactoryForTests(f.store.normalizeFactory(document([work({ reporting: { revision: 12, signature, synced: true } })])));
  await f.reports.syncProjectReport("work", () => true);
  assert.equal(f.requests.length, 4);
});
