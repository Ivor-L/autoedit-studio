import assert from "node:assert/strict";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";

test("metric parsing preserves missing fields, percentage units, true zero and rejects invalid counts", async t => {
  const f = await contentFactorySsr(t); const service = await f.load("/src/features/content-factory/publishAnalytics.ts");
  assert.deepEqual(service.parseMetricInputs({ views: "", likes: "0", completion: "62.5" }), { likes: 0, completion: .625 });
  assert.deepEqual(service.metricInputs({ likes: 0, completion: .625 }), { completion: "62.5", likes: "0" });
  for (const values of [{ views: "-1" }, { views: "1.5" }, { completion: "101" }, { likes: "NaN" }, { shares: "Infinity" }]) assert.throws(() => service.parseMetricInputs(values), /Invalid metric/);
});
test("publication to snapshot to cohort/review uses owner-scoped real cloud client and stable operation IDs", async t => {
  const f = await contentFactorySsr(t); const { analyticsClient } = await f.load("/src/features/content-factory/publishAnalytics.ts");
  const calls = []; const original = globalThis.fetch; t.after(() => { globalThis.fetch = original; });
  const record = { id: "record", profileId: "profile-a", projectId: "work", platform: "抖音", url: "https://www.douyin.com/video/1234567890", publishedAt: "2026-12-01T00:00:00Z", isSponsored: false, contentType: "presenter", externalFactors: [], attribution: {} };
  globalThis.fetch = async (input, init) => {
    const url = new URL(input); const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ url, init, body });
    assert.equal(url.searchParams.get("profileId"), "profile-a");
    let data = url.pathname.endsWith("publish-records") ? init.method === "POST" ? { record } : { items: [record] }
      : url.pathname.endsWith("metrics/snapshots") ? init.method === "POST" ? { snapshot: { id: "snapshot", metrics: body.metrics } } : { items: [] }
      : { profileId: "profile-a", cohorts: [], conclusion: "insufficient_samples", memoryEligible: false, experiment: null };
    return new Response(JSON.stringify({ ok: true, data }), { status: 200 });
  };
  assert.equal((await analyticsClient.records("work", "profile-a")).items[0].id, "record");
  const { id, profileId, ...input } = record;
  assert.equal((await analyticsClient.saveRecord(input, "profile-a")).record.id, "record");
  const payload = { recordId: "record", window: "72h", operationId: "stable-operation-0001", source: "manual", metrics: { likes: 0 }, confirmed: true };
  const saved = await analyticsClient.saveMetrics(payload, "profile-a"); assert.deepEqual(saved.snapshot.metrics, { likes: 0 });
  await analyticsClient.saveMetrics(payload, "profile-a");
  assert.equal(calls[2].body.operationId, calls[3].body.operationId);
  const review = await analyticsClient.review("work", "72h", "review-operation-0001", false, "profile-a");
  assert.equal(review.conclusion, "insufficient_samples"); assert.equal(calls.at(-1).url.pathname.endsWith("reviews/preview"), true);
});
test("review outcomes expose one deliberate action and insufficient data offers none", async t => {
  const f = await contentFactorySsr(t); const { reviewAction } = await f.load("/src/features/content-factory/publishAnalytics.ts");
  assert.deepEqual(["scale", "repackage", "change_series", "adapt_platform", "stop", "insufficient_samples"].map(reviewAction), ["new-series", "packaging", "profile", "platform", "stop", "none"]);
});
