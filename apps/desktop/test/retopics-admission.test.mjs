import assert from "node:assert/strict";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";

test("P2.9: retained topic retry accepts uncertain observation without inventing running state", async t => {
  const h = await contentFactorySsr(t); await h.setupProfile();
  const { checkedBreakdownAdmission } = await h.load("/src/features/content-factory/breakdown.ts");
  const inspiration = { id: "clone", title: "Retained evidence", body: "Source text", sourceType: "link", profileId: "default", breakdownStatus: "failed" };
  const receipt = { jobId: "topics-receipt", status: "uncertain", credits: 7, result: {}, inspirationIds: ["clone"], inspiration };
  assert.equal(checkedBreakdownAdmission(receipt, "clone").status, "uncertain");
  for (const bad of [{ ...receipt, status: "made-up" }, { ...receipt, inspirationIds: [] }, { ...receipt, jobId: null }, { ...receipt, inspiration: { ...inspiration, id: "other" } }]) {
    assert.throws(() => checkedBreakdownAdmission(bad, "clone"), /Invalid/);
  }
});
