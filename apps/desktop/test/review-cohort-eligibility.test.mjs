import assert from "node:assert/strict";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";
const cohort = (n, extra = {}) => ({ platform: "抖音", contentType: "presenter", series: null, isSponsored: false, window: "72h", sampleCount: n, memoryEligible: n >= 4,
  evidenceLevel: n >= 4 ? "eligible_for_confirmation" : "preliminary", stats: { views: { n, median: 100, p75: 120 } },
  members: Array.from({ length: n }, (_, i) => ({ recordId: "record-" + i, projectId: i ? "other-" + i : "work", metrics: { views: 100 }, uncertain: false })), ...extra });
const key = g => Object.fromEntries(["platform", "contentType", "series", "isSponsored", "window"].map(k => [k, g[k]]));
async function setup(t) {
  const f = await contentFactorySsr(t); await f.setupProfile("owner", "profile");
  const profiles = await f.load("/src/features/content-factory/profileStore.ts");
  const project = { id: "work", title: "Original", accountId: "owner", profileId: "profile", createdAt: "2026-12-01" };
  f.store.resetFactoryForTests({ version: 1, projects: [project], scripts: [] });
  const writes = [];
  const old = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    writes.push({ url: String(url), method: init.method, body: JSON.parse(init.body) });
    const original = profiles.activeCreatorProfile();
    return new Response(JSON.stringify({ ok: true, data: { profile: { ...original, ...JSON.parse(init.body).input, revision: original.revision + 1 } } }));
  };
  t.after(() => { globalThis.fetch = old; });
  return { ...f, project, writes, actions: await f.load("/src/features/content-factory/reviewActions.ts") };
}
for (const scenario of ["small", "ambiguous", "wrong-group", "missing-evidence"]) test("P3.2 rejects pillar mutation from " + scenario + " despite a global eligibility flag", async t => {
  const f = await setup(t), small = cohort(3), large = cohort(4, { platform: "小红书", members: cohort(4).members.map(m => ({ ...m, projectId: "unrelated" })) });
  const review = { id: "review", profileId: "profile", projectId: "work", conclusion: "change_series", summary: "A proposal", memoryEligible: true,
    cohorts: scenario === "small" ? [small] : scenario === "missing-evidence" ? [] : [small, large],
    ...(scenario === "wrong-group" ? { conclusionCohort: key(large) } : {}) };
  await assert.rejects(f.actions.applyPillarSuggestion(f.project, review, "Unproven pillar"), /4|evidence|样本|证据/);
  assert.equal(f.writes.length, 0);
});

test("P3.2 conclusion identity and own metric sample count control eligibility", async t => {
  const f = await contentFactorySsr(t), { reviewMemoryEligible: eligible } = await f.load("/src/features/content-factory/reviewEvidence.ts");
  const small = cohort(3), large = cohort(4, { platform: "小红书" });
  const base = { id: "review", profileId: "profile", projectId: "work", conclusion: "change_series", memoryEligible: true, cohorts: [small, large] };
  assert.equal(eligible(base), false);
  assert.equal(eligible({ ...base, conclusionCohort: key(small) }), false);
  assert.equal(eligible({ ...base, conclusionCohort: key(large) }), true);
  assert.equal(eligible({ ...base, cohorts: [large] }), true, "legacy unique group compatibility");
  assert.equal(eligible({ ...base, cohorts: [large], conclusionCohort: null }), false);
  assert.equal(eligible({ ...base, cohorts: [large], conclusionCohort: { ...key(large), series: "" } }), false);
  assert.equal(eligible({ ...base, cohorts: [large], memoryEligible: "true" }), false);
  assert.equal(eligible({ ...base, cohorts: [large], id: undefined }), false);
  assert.equal(eligible({ ...base, cohorts: [large], conclusion: null }), false);
  assert.equal(eligible({ ...base, conclusionCohort: key(large), memoryEligible: false }), false);
  assert.equal(eligible({ ...base, conclusionCohort: key(large), conclusion: "insufficient_samples" }), false);
  assert.equal(eligible({ ...base, cohorts: [cohort(4, { stats: { views: { n: 3 } } })] }), false);
  assert.equal(eligible({ ...base, cohorts: [cohort(4, { stats: { interactions: { n: 4 } } })] }), true);
  for (const [field, value] of [["platform", "未知"], ["contentType", "edit"], ["series", "Different"], ["isSponsored", true], ["window", "24h"]]) {
    assert.equal(eligible({ ...base, conclusionCohort: { ...key(large), [field]: value } }), false, field);
  }
  for (const bad of [[], "group", { ...key(large), extra: true }, { ...key(large), isSponsored: "false" }, { ...key(large), window: "weekly" }]) {
    assert.equal(eligible({ ...base, conclusionCohort: bad }), false);
  }
  assert.equal(eligible({ ...base, cohorts: [large, large], conclusionCohort: key(large) }), false);
  assert.equal(eligible({ ...base, conclusionCohort: key(large) }, "another-work"), false);
});

test("P3.2 explicit four-sample pillar update succeeds through actual profile service", async t => {
  const f = await setup(t), group = cohort(4);
  const review = { id: "review", profileId: "profile", projectId: "work", conclusion: "change_series", memoryEligible: true, cohorts: [group], conclusionCohort: key(group) };
  await f.actions.applyPillarSuggestion(f.project, review, "Measured experiments");
  assert.equal(f.writes.length, 1); assert.equal(f.writes[0].method, "PATCH");
  assert.deepEqual(f.writes[0].body.input.positioning.pillars, ["Measured experiments"]);
});
