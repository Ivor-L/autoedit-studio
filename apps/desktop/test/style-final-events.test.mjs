import assert from "node:assert/strict";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";
const project = { id: "p", title: "Work", accountId: "owner", profileId: "profile", scriptId: "s", createdAt: "2026-12-01", steps: [{ stage: "script", status: "done", at: "2026-12-01", summary: "AI draft adopted" }] };
const script = { id: "s", projectId: "p", title: "Draft", body: "User final prose with original evidence. ".repeat(8), styleName: "voice", mode: "own", updatedAt: "now" };
async function fixture(t) {
  const f = await contentFactorySsr(t); await f.store.ensureFactoryLoaded();
  f.store.resetFactoryForTests({ version: 1, scripts: [script], projects: [project] });
  f.api.nexcutAccountStatus = async () => ({ loggedIn: true, user: { id: "owner" } });
  const scope = await f.load("/src/features/content-factory/profileScope.ts"); scope.setProfileScope("owner", "profile", "profile");
  return f;
}

test("adopting a generated draft or changing ordinary factory state never supplies a learning final", async t => {
  const f = await fixture(t), observer = await f.load("/src/features/content-factory/StyleFeedbackObserver.tsx");
  assert.equal(observer.styleFinalInput(project, script), null, "Script done is not final confirmation");
  assert.equal(observer.styleFinalInput({ ...project, presenterJobId: "historical" }, script), null, "A historical job is not a new final event");
});

test("explicit final snapshot dispatches once across state changes, concurrency and restart", async t => {
  const f = await fixture(t), final = await f.load("/src/features/content-factory/styleFinal.ts");
  const calls = []; let release;
  f.api.nexcutStyleLearning = (_name, command) => { calls.push(command); return new Promise(resolve => { release = () => resolve({ version: 1, adjustments: [], corpus: [], editSignals: [], acknowledgedProjects: [], lastDistilledAt: null, distilledCorpusIds: [], candidate: null, versions: [] }); }); };
  assert.ok(final.confirmStyleFinal("p", "manual", "manual-1", "owner"));
  const pending = final.collectStyleFinals("owner", () => true);
  while (!release) await new Promise(resolve => setImmediate(resolve));
  f.store.upsertScript({ ...script, body: "Later streaming edits must not replace the confirmed snapshot" });
  f.store.patchProject("p", { title: "Renamed work", presenterStatus: "running" });
  const parallel = final.collectStyleFinals("owner", () => true); release(); await Promise.all([pending, parallel]);
  assert.equal(calls.length, 1); assert.equal(calls[0].action, "record-final"); assert.equal(calls[0].input.text, script.body);
  const stored = f.store.normalizeFactory(f.store.currentFactory()); f.store.resetFactoryForTests(stored);
  await final.collectStyleFinals("owner", () => true); assert.equal(calls.length, 1, "Recorded final never repeats on remount");
});

test("unknown final acknowledgement, owner change and failed admission cannot auto-replay", async t => {
  const f = await fixture(t), final = await f.load("/src/features/content-factory/styleFinal.ts"); let calls = 0;
  f.api.nexcutStyleLearning = async () => { calls++; throw Error("Lost acknowledgement"); };
  final.confirmStyleFinal("p", "published", "publication-1", "owner");
  await final.collectStyleFinals("other", () => true); assert.equal(calls, 0);
  await final.collectStyleFinals("owner", () => false); assert.equal(calls, 0);
  await final.collectStyleFinals("owner", () => true); await final.collectStyleFinals("owner", () => true); assert.equal(calls, 1);
  assert.equal(f.store.currentFactory().projects[0].styleFinals[0].status, "uncertain");
});

test("presenter and publication confirmations record only explicit current snapshots", async t => {
  const f = await fixture(t), flows = await f.load("/src/features/content-factory/flows.ts"), review = await f.load("/src/features/content-factory/reviewActions.ts");
  await flows.recordPresenterJob("p", "job-1");
  const first = f.store.currentFactory().projects[0].styleFinals;
  assert.equal(first.length, 1); assert.equal(first[0].reason, "presenter");
  await flows.recordPresenterJob("p", "job-1"); assert.equal(f.store.currentFactory().projects[0].styleFinals.length, 1);
  review.syncPublicationRecords("p", [{ id: "pub-1", projectId: "p", profileId: "profile", platform: "抖音", url: "https://www.douyin.com/video/123", publishedAt: "2026-12-01" }]);
  assert.equal(f.store.currentFactory().projects[0].styleFinals.length, 2);
  review.syncPublicationRecords("p", [{ id: "pub-1", projectId: "p", profileId: "profile", platform: "抖音", url: "https://www.douyin.com/video/123", publishedAt: "2026-12-01" }]);
  assert.equal(f.store.currentFactory().projects[0].styleFinals.length, 2);
});

test("streaming progress patches only changed steps/questions, not repeated prose", async t => {
  const f = await fixture(t), progress = await f.load("/src/features/content-factory/writeProgress.ts");
  f.store.patchProject("p", { writeRequest: { id: "run", requestedAt: "2026-12-01", durationSeconds: 60, platforms: ["抖音"], status: "running" } });
  const block = '```nexcut-progress\n' + JSON.stringify({ requestId: "run", step: 2, status: "running", summary: "Writing" }) + '\n```';
  assert.equal(progress.applyWriteProgress("p", block), true);
  const original = f.store.currentFactory();
  assert.equal(progress.applyWriteProgress("p", block + "new streamed prose"), false); assert.equal(f.store.currentFactory(), original);
  assert.equal(progress.applyWriteProgress("p", block.replace('"step":2', '"step":3')), true);
});


test("style redistillation observer has no periodic filesystem polling", async t => {
  const { readFile } = await import("node:fs/promises");
  const source = await readFile(new URL("../src/features/content-factory/StyleRedistillationObserver.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(source, /setInterval/);
  assert.match(source, /subscribeStyleLearning/);
});


test("corrupt final receipts are dropped without erasing valid frozen snapshots", async t => {
  const f = await fixture(t), final = await f.load("/src/features/content-factory/styleFinal.ts");
  final.confirmStyleFinal("p", "manual", "confirm", "owner");
  const snapshot = structuredClone(f.store.currentFactory());
  snapshot.projects[0].styleFinals.push({ id: "bad", status: "pending", input: { text: "bad" } });
  const restored = f.store.normalizeFactory(snapshot);
  assert.equal(restored.projects[0].styleFinals.length, 1);
  assert.equal(restored.projects[0].styleFinals[0].input.text, script.body);
});

test("a new final arriving during acknowledgement is drained without another factory change", async t => {
  const f = await fixture(t), final = await f.load("/src/features/content-factory/styleFinal.ts");
  const calls = []; let release;
  const empty = { version: 1, adjustments: [], corpus: [], editSignals: [], acknowledgedProjects: [], lastDistilledAt: null, distilledCorpusIds: [], candidate: null, versions: [] };
  f.api.nexcutStyleLearning = async (_name, command) => { calls.push(command); if (calls.length === 1) await new Promise(resolve => { release = resolve; }); return empty; };
  final.confirmStyleFinal("p", "manual", "first", "owner");
  const pending = final.collectStyleFinals("owner", () => true);
  while (!release) await new Promise(resolve => setImmediate(resolve));
  final.confirmStyleFinal("p", "published", "second", "owner");
  const more = final.collectStyleFinals("owner", () => true); release(); await Promise.all([pending, more]);
  assert.equal(calls.length, 2);
});


test("remounted observer drains pending finals after an invalidated in-flight owner check", async t => {
  const f = await fixture(t), final = await f.load("/src/features/content-factory/styleFinal.ts");
  let alive = true, release, reads = 0, records = 0;
  f.api.nexcutAccountStatus = async () => { reads++; if (reads === 1) return new Promise(resolve => { release = () => resolve({ loggedIn: true, user: { id: "owner" } }); }); return { loggedIn: true, user: { id: "owner" } }; };
  f.api.nexcutStyleLearning = async () => { records++; return { version: 1, adjustments: [], corpus: [], editSignals: [], acknowledgedProjects: [], lastDistilledAt: null, distilledCorpusIds: [], candidate: null, versions: [] }; };
  final.confirmStyleFinal("p", "manual", "remount", "owner");
  const old = final.collectStyleFinals("owner", () => alive);
  while (!release) await new Promise(resolve => setImmediate(resolve));
  alive = false; const reopened = final.collectStyleFinals("owner", () => true); release();
  await Promise.all([old, reopened]); assert.equal(records, 1);
});
