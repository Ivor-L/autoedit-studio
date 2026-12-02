import assert from "node:assert/strict";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";
async function setup(t) {
  const f = await contentFactorySsr(t); await f.setupProfile("owner", "profile");
  const { profiles } = await f.load("/src/features/content-factory/profiles.ts");
  const { activeCreatorProfile, loadProfiles } = await f.load("/src/features/content-factory/profileStore.ts");
  let profile = { ...activeCreatorProfile(), styleId: "voice", defaults: { charsPerSecond: 4.2 } };
  const writes = [];
  let handler = async (path, body) => {
    if (path.endsWith("/memory/actions")) { profile = { ...profile, revision: profile.revision + 1, memory: [body] }; return { memory: body }; }
    if (path.endsWith("/writing-context")) { profile = { ...profile, revision: profile.revision + 1 }; return { profileId: "profile", revision: profile.revision }; }
    if (path === "/inspirations/text") return { inspiration: { id: "template", title: "Own template", body: body.text, sourceType: "text", sourceLabel: "本人验证模板", origin: body.origin } };
    if (path === "/inspirations/template/breakdown") return { jobId: "job", status: "queued", inspirationIds: ["template"], inspiration: { id: "template", title: "Own template", body: "Final script", sourceType: "text", breakdownStatus: "analyzing" } };
    throw new Error("Unexpected " + path);
  };
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input)), path = url.pathname.replace("/api/cloud/content", "");
    if (path === "/profiles") return new Response(JSON.stringify({ ok: true, data: { profiles: [profile], defaultProfileId: "profile" } }));
    const body = typeof init.body === "string" ? JSON.parse(init.body) : undefined;
    writes.push({ path, body, method: init.method });
    return new Response(JSON.stringify({ ok: true, data: await handler(path, body, init) }));
  };
  await loadProfiles(true);
  const project = { id: "work", title: "Own work", scriptId: "script", profileId: "profile", accountId: "owner", createdAt: "2026-12-01", publishCopy: { platforms: [{ platform: "抖音", titles: ["Selected title"], covers: ["Cover"], openings: ["Selected opening"] }] } };
  f.store.resetFactoryForTests({ version: 1, projects: [project], scripts: [{ id: "script", title: "Original", body: "First paragraph\n\nSecond paragraph facts", updatedAt: "2026-12-01" }] });
  return { ...f, writes, setHandler: value => { handler = value; }, profile: () => profile, profiles };
}
test("style preview is local and explicit confirmation uploads four DNA fields, five indexed samples and kept scope rules", async t => {
  const f = await setup(t), sync = await f.load("/src/features/content-factory/styleCloudSync.ts");
  f.api.readNexcutStyle = async () => ({ profile: { languageDna: 'Catchphrase: "Indeed"', structurePatterns: "Result", cognitiveFramework: "Evidence", writingDna: "Own voice", visualStyleGuide: "private visual", materialStrategy: "private edit" } });
  f.api.nexcutStyleLearning = async (_name, command) => {
    assert.equal(command.action, "read-samples");
    return { adjustments: [{ id: "kept", rule: "Short sentences", kind: "sentence", stage: "kept", scope: "all", updatedAt: "2026-12-01" }, { id: "other", rule: "Foreign", kind: "tone", stage: "kept", scope: { profileId: "other" }, updatedAt: "2026-12-01" }], sampleTexts: Array.from({ length: 7 }, (_, i) => ({ id: String(i), text: "Owned text " + i, source: "own-script" })) };
  };
  const snapshot = await sync.previewStyleCloudSync("voice"); assert.equal(f.writes.length, 0); assert.equal(snapshot.body.samples.length, 5);
  assert.deepEqual(Object.keys(snapshot.body.dna), ["languageDna", "structurePatterns", "cognitiveFramework", "writingDna"]); assert.equal(snapshot.body.adjustments.length, 1); assert.deepEqual(snapshot.body.allow, ["Indeed"]); assert.equal(snapshot.body.charsPerSecond, 4.2);
  await Promise.all([sync.confirmStyleCloudSync(snapshot), sync.confirmStyleCloudSync(snapshot)]); assert.equal(f.writes.length, 1); assert.equal(f.writes[0].body.confirmed, true); assert.equal(f.profile().revision, 2);
  await assert.rejects(sync.confirmStyleCloudSync(snapshot), /changed/);
});
test("packaging pick saves only an observed signal; opening preserves facts, duplicate IDs and in-flight edits", async t => {
  const f = await setup(t), { selectPackaging } = await f.load("/src/features/content-factory/packagingPicks.ts");
  await Promise.all([selectPackaging("work", "抖音", "openings", "Selected opening"), selectPackaging("work", "抖音", "openings", "Selected opening")]);
  assert.equal(f.writes.length, 1); assert.equal(f.writes[0].body.stage, "observed"); assert.equal(f.writes[0].body.kind, "packaging"); assert.equal(f.writes[0].body.confirmed, true);
  assert.equal(f.store.currentFactory().scripts[0].body, "Selected opening\n\nSecond paragraph facts");
  const id = f.writes[0].body.id; await selectPackaging("work", "抖音", "openings", "Selected opening"); assert.equal(f.writes[1].body.id, id);
  let release; f.setHandler(() => new Promise(resolve => { release = () => resolve({ memory: {} }); }));
  const task = selectPackaging("work", "抖音", "titles", "Selected title");
  while (!release) await new Promise(resolve => setImmediate(resolve));
  f.store.upsertScript({ ...f.store.currentFactory().scripts[0], body: "User edited while waiting" }); release();
  await assert.rejects(task, /Script changed/); assert.equal(f.store.currentFactory().scripts[0].body, "User edited while waiting");
});
test("opening replacement requires a valid acknowledgement and retains full recovery body", async t => {
  const f = await setup(t), { selectPackaging } = await f.load("/src/features/content-factory/packagingPicks.ts");
  const before = structuredClone(f.store.currentFactory().scripts[0]);
  for (const memory of [null, {}, { id: "foreign", kind: "packaging", stage: "observed", text: "wrong" }]) {
    f.setHandler(async () => ({ memory }));
    await assert.rejects(selectPackaging("work", "抖音", "openings", "Selected opening"), /Invalid opening/);
    assert.deepEqual(f.store.currentFactory().scripts[0], before);
  }
  f.setHandler(async (_path, body) => ({ memory: body }));
  await selectPackaging("work", "抖音", "openings", "Selected opening");
  assert.ok(f.store.currentFactory().scripts[0].versions.some(item => item.script === before.body && item.title === before.title));
});
test("scale template uses final script and verified review origin once, then admits durable breakdown with no invented structure", async t => {
  const f = await setup(t), { saveWorkTemplate } = await f.load("/src/features/content-factory/workTemplate.ts");
  const review = { id: "review", projectId: "work", profileId: "profile", conclusion: "scale" };
  const [a, b] = await Promise.all([saveWorkTemplate("work", review), saveWorkTemplate("work", review)]); assert.equal(a.jobId, b.jobId); assert.equal(f.writes.length, 2);
  assert.equal(f.writes[0].body.text, "First paragraph\n\nSecond paragraph facts"); assert.deepEqual(f.writes[0].body.origin, { kind: "review", id: "review" }); assert.equal(f.writes[0].body.asTemplate, true); assert.equal(f.writes[1].body, undefined);
  await assert.rejects(saveWorkTemplate("work", { ...review, conclusion: "stop" }), /scale review/);
  const { setProfileScope } = await f.load("/src/features/content-factory/profileScope.ts"); setProfileScope("owner", "other", "profile");
  await assert.rejects(saveWorkTemplate("work", review), /scale review/);
});

test("cover bounds follow iteration policy: three lines by six characters in App and plugin", async t => {
  const f = await contentFactorySsr(t), { checkScript } = await f.load("/src/features/content-factory/scriptCheck.ts");
  assert.equal(checkScript({ script: "", covers: ["一二三四五六\n一二三四五六\n一二三四五六"] }).ok, true);
  assert.ok(checkScript({ script: "", covers: ["一二三四五六七"] }).issues.some(issue => issue.code === "cover"));
  assert.ok(checkScript({ script: "", covers: ["一\n二\n三\n四"] }).issues.some(issue => issue.code === "cover"));
});

test("owned templates remain breakdown references on board, not direct manual topics", async t => {
  const f = await setup(t), { buildTopicBoard } = await f.load("/src/features/content-factory/topicBoardModel.ts");
  const cards = buildTopicBoard({ projects: [], scripts: [], sources: [{ id: "template", title: "Own template", body: "Real script", sourceType: "text", asTemplate: true, profileId: "profile", breakdownStatus: "analyzing" }] });
  assert.equal(cards[0].kind, "inspiration"); assert.equal(cards[0].column, "todo"); assert.equal(cards[0].stageStatus, "running", "Admitted source stays Todo until ready, not an active or finished Work");
});
test("choosing a stored script version preserves the actual pair without admitting AI options as owned corpus", async t => {
  const f = await setup(t), { selectScriptVersion } = await f.load("/src/features/content-factory/scriptVersionPick.ts");
  const version = { title: "Candidate", script: "Candidate original facts", titles: [] };
  f.store.upsertScript({ ...f.store.currentFactory().scripts[0], versions: [version] });
  let corpusWrites = 0;
  f.api.nexcutStyleLearning = async () => { corpusWrites++; throw new Error("No style is bound"); };
  await selectScriptVersion("script", version);
  assert.equal(f.store.currentFactory().scripts[0].body, version.script); assert.equal(corpusWrites, 0);
  await assert.rejects(selectScriptVersion("script", { ...version, script: "Not a stored candidate" }), /context changed/);
});

test("recent work exclusions retain only current-profile made works in the last 30 days", async t => {
  const f = await setup(t), { recentWorkTopics } = await f.load("/src/features/content-factory/recentTopics.ts");
  const now = Date.parse("2026-12-01T12:00:00Z"), base = { id: "recent", title: "Recent", scriptId: "script", profileId: "profile", createdAt: "2026-11-20T00:00:00Z" };
  const projects = [base, { ...base, id: "old", createdAt: "2026-10-01T00:00:00Z" }, { ...base, id: "future", createdAt: "2027-01-01T00:00:00Z" }, { ...base, id: "foreign", profileId: "other" }, { ...base, id: "pristine", scriptId: "empty" }];
  assert.deepEqual(recentWorkTopics(projects, [{ id: "script", body: "Known draft" }, { id: "empty", body: "" }], now), [{ title: "Recent", angle: "" }]);
});

test("confirmed stop refreshes the profile revision so the next write/save is not stale", async t => {
  const f = await setup(t), { stopReviewedPattern } = await f.load("/src/features/content-factory/reviewActions.ts");
  const { activeCreatorProfile } = await f.load("/src/features/content-factory/profileStore.ts");
  const before = activeCreatorProfile().revision;
  await stopReviewedPattern({ id: "review", profileId: "profile", projectId: "work", memoryEligible: true, summary: "Stop unsupported claims", conclusion: "stop", cohorts: [{ platform: "抖音", contentType: "video", series: null, isSponsored: false, window: "72h", sampleCount: 4, members: [{ projectId: "work" }], stats: { views: { n: 4 } } }] });
  assert.equal(activeCreatorProfile().revision, before + 1); assert.equal(f.writes[0].body.stage, "stopped"); assert.equal(f.writes[0].body.confirmed, true);
});
