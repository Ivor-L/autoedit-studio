import assert from "node:assert/strict";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";

test("P3.7 analytics retries renew only proven failed/rejected admissions and retain unknown receipts", async t => {
 const f = await contentFactorySsr(t), { runAnalyticsOperation: run } = await f.load("/src/features/content-factory/analyticsOperations.ts"), { CloudError } = await f.load("/src/features/content-factory/cloud.ts");
 for (const failure of ["failed", "cancelled", 400, 402, 422]) {
  const map = new Map(), seen = [];
  await assert.rejects(run(map, "action", async id => { seen.push(id); if (typeof failure === "number") throw new CloudError("credits", "Rejected", failure); return { status: failure, jobId: "real-receipt", error: "Failed" }; }));
  await run(map, "action", async id => { seen.push(id); return { status: "completed", jobId: "next-receipt", result: {} }; });
  assert.notEqual(seen[0], seen[1], String(failure));
  await run(map, "action", async id => { seen.push(id); return {}; }); assert.equal(seen[1], seen[2], "completed replay stays same");
 }
 for (const failure of [new DOMException("Timeout", "TimeoutError"), new CloudError("server", "Malformed", 200), new CloudError("server", "HTTP500", 500), new CloudError("invalid", "Conflict", 409)]) {
  const map = new Map(), seen = [];
  await assert.rejects(run(map, "action", async id => { seen.push(id); throw failure; }));
  await run(map, "action", async id => { seen.push(id); return {}; }); assert.equal(seen[0], seen[1], "unknown result retains identity");
 }
 for (const status of ["uncertain", "processing", "queued", "failed"]) {
  const map = new Map(), seen = [];
  await run(map, "action", async id => { seen.push(id); return { status }; });
  await run(map, "action", async id => { seen.push(id); return {}; }); assert.equal(seen[0], seen[1], "no proven terminal receipt");
 }
 const map = new Map(), seen = []; let release;
 const old = run(map, "action", async id => { seen.push(id); return new Promise(resolve => { release = () => resolve({ status: "failed", jobId: "old" }); }); });
 map.delete("action"); await run(map, "action", async id => { seen.push(id); return {}; }); release(); await assert.rejects(old);
 assert.equal(map.get("action"), seen[1], "late failure cannot revoke a later scope admission");
});
