import assert from "node:assert/strict";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";
const profile = { id: "profile", revision: 2, name: "Science", platforms: ["抖音"], positioning: { identity: { text: "Science" }, audience: { text: "Parents" }, resources: { text: "Own measurements" }, valueProposition: { text: "Useful evidence" }, goal: { text: "Teach" }, format: { text: "Spoken" }, pillars: [] }, boundaries: [], sources: { keywords: [], creators: [] }, automation: {}, defaults: {}, styleId: "voice", memory: [], createdAt: "2026-12-01", updatedAt: "2026-12-01" };
async function setup(t) {
  const f = await contentFactorySsr(t), scope = await f.load("/src/features/content-factory/profileScope.ts"), profiles = await f.load("/src/features/content-factory/profileStore.ts");
  f.api.nexcutAccountStatus = async () => ({ loggedIn: true, user: { id: "owner" } });
  const original = globalThis.fetch; t.after(() => { globalThis.fetch = original; });
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(input), path = url.pathname.replace("/api/cloud/content", "");
    if (path === "/inspirations/text" && init.method === "POST") { const body = JSON.parse(init.body); return new Response(JSON.stringify({ ok: true, data: { inspiration: { id: "review-idea", profileId: "profile", sourceType: "text", body: body.text, title: body.title, origin: body.origin, topicBrief: body.topicBrief, createdAt: "2026-12-01" } } })); }
    if (path === "/profiles") return new Response(JSON.stringify({ ok: true, data: { profiles: [profile], defaultProfileId: "profile" } }));
    if (/\/context$/.test(path)) return new Response(JSON.stringify({ ok: true, data: { profileId: "profile", profileRevision: 2, boundaries: [{ text: "Never invent claims", source: "user" }], memory: [{ id: "m", kind: "avoid", text: "No investment promises", stage: "kept", confirmedByUser: true }], ...(url.searchParams.get("stage") === "topics" ? { positioning: profile.positioning } : url.searchParams.get("stage") === "writing" ? { audience: profile.positioning.audience, styleId: "voice" } : { platforms: ["抖音"] }) } }));
    if (path === "/profiles/profile" && init.method === "PATCH") { const input = JSON.parse(init.body); assert.equal(input.expectedRevision, 2); assert.ok(input.input); return new Response(JSON.stringify({ ok: true, data: { profile: { ...profile, ...input.input, revision: 3 } } })); }
    throw new Error("Unexpected request " + path);
  };
  await profiles.loadProfiles();
  return { ...f, scope, profiles };
}
test("write boundary loads actual stage contexts, kept scoped rules and only four prose DNA fields", async t => {
  const f = await setup(t), { loadProjectContext } = await f.load("/src/features/content-factory/projectContext.ts");
  const learning = { version: 1, adjustments: [{ id: "kept", stage: "kept", scope: "all", updatedAt: "now", rule: "Result first" }, { id: "pending", stage: "observed", scope: "all", rule: "Not approved" }, { id: "foreign", stage: "kept", scope: { profileId: "other" }, rule: "Foreign" }], corpus: [{ id: "sample", file: "sample.md", weight: 3, source: "own-script", createdAt: "2026-12-01" }], distilledCorpusIds: [] };
  f.api.nexcutStyleLearning = async () => learning;
  f.api.readNexcutStyle = async () => ({ profile: { languageDna: "Words", structurePatterns: "Structure", cognitiveFramework: "Thinking", writingDna: "Voice", visualStyleGuide: "DO NOT LOAD", materialStrategy: "DO NOT LOAD" } });
  const result = await loadProjectContext({ id: "work", profileId: "profile" }, { styleName: "voice" }, '{"requirements":"Only original claims"}', () => true);
  assert.equal(result.profile.id, "profile"); assert.equal(result.profile.stages.writing.audience.text, "Parents"); assert.equal(result.profile.stages.packaging.platforms[0], "抖音");
  assert.deepEqual(result.styleRules.map(rule => rule.id), ["kept"]); assert.equal(result.style.dna.visualStyleGuide, undefined); assert.equal(result.style.dna.materialStrategy, undefined); assert.equal(result.work.requirements, "Only original claims");
  await assert.rejects(loadProjectContext({ id: "work", profileId: "foreign" }, undefined, "", () => true), /context is unavailable/);
  let release; f.api.nexcutStyleLearning = async () => new Promise(resolve => { release = () => resolve(learning); });
  const pending = loadProjectContext({ id: "work", profileId: "profile" }, { styleName: "voice" }, "", () => true);
  while (!release) await new Promise(resolve => setImmediate(resolve)); f.scope.setProfileScope("owner", "other", "profile"); release();
  await assert.rejects(pending, /Context changed/);
});
test("review actions preserve original work, create one scoped next episode/platform version and only explicitly update pillars", async t => {
  const f = await setup(t), actions = await f.load("/src/features/content-factory/reviewActions.ts");
  const source = { id: "work", profileId: "profile", accountId: "owner", title: "Original", scriptId: "script", topic: "Original topic", createdAt: "2026-12-01", steps: [{ stage: "script", status: "done", summary: "done", at: "2026-12-01T00:00:10Z", startedAt: "2026-12-01T00:00:00Z", completedAt: "2026-12-01T00:00:10Z" }] };
  f.store.resetFactoryForTests({ version: 1, projects: [source], scripts: [{ id: "script", body: "Original facts and wording", title: "Original", mode: "ai", updatedAt: "2026-12-01" }] });
  const review = { id: "review", profileId: "profile", conclusion: "scale", summary: "Continue the evidence", memoryEligible: true, cohorts: [{ platform: "抖音", contentType: "presenter", isSponsored: false, window: "72h", sampleCount: 4, stats: { views: { n: 4, median: 100, p75: 120 } }, members: [{ projectId: "work", recordId: "record", metrics: { views: 100 } }] }] };
  const { saveReviewIdea } = await f.load("/src/features/content-factory/reviewIdeas.ts");
  const [one, two] = await Promise.all([saveReviewIdea("work", review, "Next experiment"), saveReviewIdea("work", review, "Next experiment")]); assert.equal(one.id, two.id); assert.equal(one.topicBrief.series, "Original topic");
  assert.equal(f.store.currentFactory().projects.length, 1, "P3.5 scale saves a library Todo, never creates a Work"); assert.equal(f.store.currentFactory().scripts.find(item => item.id === "script").body, "Original facts and wording");
  const adapted = await actions.createReviewWork("work", review, "Platform version", "小红书");
  const target = f.store.currentFactory().projects.find(item => item.id === adapted); assert.equal(target.startWriting, true); assert.equal(target.topicBrief.platform, "小红书"); assert.equal(target.profileId, "profile"); assert.equal(f.store.currentFactory().scripts.find(item => item.id === target.scriptId).body, "Original facts and wording");
  assert.equal(actions.workProductionSeconds(source), 10); assert.equal(actions.workProductionSeconds({ steps: [] }), undefined);
  await actions.applyPillarSuggestion(source, review, "Measured experiments"); assert.ok(f.profiles.activeCreatorProfile().positioning.pillars.includes("Measured experiments"));
  f.scope.setProfileScope("owner", "other", "profile"); await assert.rejects(actions.createReviewWork("work", review, "Foreign", "小红书"), /context changed/);
});
test("iteration notices use GET-only owned inputs, persist once across restart and cancel stale profile responses", async t => {
  const f = await setup(t), { pollIterationNotices, iterationWeekStart } = await f.load("/src/features/content-factory/iterationNotices.ts");
  f.store.resetFactoryForTests({ version: 1, scripts: [], projects: [{ id: "work", title: "Work", profileId: "profile", accountId: "owner", createdAt: "2026-12-01" }] });
  const saved = new Map(), notifications = [], reads = [];
  const deps = { now: () => new Date("2026-12-01T12:00:00Z"), read: async path => { reads.push(path); return path.startsWith("/reviews/weekly/reminders") ? { items: [{ id: "weekly-source", profileId: "profile", weekStart: "2026-11-23", dueAt: "2026-11-30" }] } : path.startsWith("/notices") ? { items: [{ id: "job", title: "Actual evidence title", sourceId: "source", profileId: "profile", status: "completed", createdAt: "2026-12-01T00:00:00Z" }, { id: "foreign", sourceId: "foreign", profileId: "other", status: "completed" }] } : { items: [{ recordId: "record", projectId: "work", profileId: "profile", platform: "抖音", window: "24h" }] }; }, save: async (notice, current) => { if (!current() || saved.has(notice.id)) return false; saved.set(notice.id, notice); return true; }, notify: async notice => notifications.push(notice) };
  await pollIterationNotices("owner", deps, new AbortController().signal); await pollIterationNotices("owner", deps, new AbortController().signal);
  assert.equal(notifications[0].title, "Actual evidence title"); assert.deepEqual(notifications[0].target, { kind: "inspiration", inspirationId: "source" });
  assert.equal(saved.size, 3); assert.equal(notifications.length, 3); assert.deepEqual(notifications.map(notice => notice.kind), ["breakdown", "metrics", "weekly"]); assert.ok(reads.every(path => /^\/(notices|metrics\/reminders|reviews\/weekly\/reminders)/.test(path))); assert.equal(iterationWeekStart(new Date("2026-12-06T12:00:00Z")), "2026-11-30");
  const resolvers = []; const pending = pollIterationNotices("owner", { ...deps, read: () => new Promise(done => { resolvers.push(done); }) }, new AbortController().signal);
  while (resolvers.length < 3) await new Promise(done => setImmediate(done)); f.scope.setProfileScope("owner", "other", "profile"); resolvers.forEach(resolve => resolve({ items: [] })); await pending;
  const controller = new AbortController(); controller.abort(); await pollIterationNotices("owner", deps, controller.signal); assert.equal(notifications.length, 3);
});

test("profile enhancement completion is a durable profile target and inaccessible profiles never route", async t => {
  const f = await setup(t), { pollIterationNotices } = await f.load("/src/features/content-factory/iterationNotices.ts");
  const saved = [];
  await pollIterationNotices("owner", { now: () => new Date("2026-12-01"), read: async path => ({ items: path.startsWith("/notices") ? [{ id: "enhance-job", title: "Actual creator profile", kind: "profile_enhancement", profileId: "profile", status: "completed", createdAt: "2026-12-01" }] : [] }), save: async notice => { saved.push(notice); return true; }, notify: async () => {} }, new AbortController().signal);
  assert.equal(saved.length, 1); assert.equal(saved[0].title, "Actual creator profile"); assert.equal(saved[0].kind, "enhancement"); assert.deepEqual(saved[0].target, { kind: "profile", profileId: "profile" });
  const routes = await f.load("/src/features/creator/jobRoutes.ts"), { creatorNotices } = await f.load("/src/features/creator/jobNotices.ts");
  f.store.resetFactoryForTests({ version: 1, scripts: [], projects: [], creatorNotices: [{ ...saved[0], profileId: "deleted" }] });
  assert.equal(creatorNotices("owner").length, 1);
  f.useAppStore.setState({ page: "projects" }); routes.openCreatorNoticeTarget("owner", saved[0].id, { kind: "profile", profileId: "deleted" });
  assert.equal(f.useAppStore.getState().page, "projects");
});
