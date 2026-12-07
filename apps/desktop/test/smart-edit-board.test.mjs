import assert from "node:assert/strict";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";

const scope = { accountId: "owner", profileId: "default", defaultProfileId: "default", epoch: 1 };
const options = { filter: "all", search: "", archived: false };
const job = (id, extra = {}) => ({ id, accountId: "owner", title: "Existing cut " + id, status: "queued", ...extra });

test("standalone edit cards require proven owner and default-only untagged profile", async t => {
  const f = await contentFactorySsr(t), { buildSmartEditBoard } = await f.load("/src/features/content-factory/smartEditBoard.ts");
  const jobs = [job("own"), job("tagged", { profileId: "default" }), job("foreign", { accountId: "other" }), job("unknown", { accountId: undefined }), job("other-profile", { profileId: "other" }), job("invalid-profile", { profileId: null }), job("../invalid"), job("unknown-state", { status: "mystery" })];
  assert.deepEqual(buildSmartEditBoard(jobs, [], scope, options).map(c => c.jobId), ["own", "tagged"]);
  assert.deepEqual(buildSmartEditBoard(jobs, [], { ...scope, profileId: "other" }, options).map(c => c.jobId), ["other-profile"]);
  assert.deepEqual(buildSmartEditBoard(jobs, [], { ...scope, accountId: null }, options), []);
  assert.deepEqual(buildSmartEditBoard(jobs, [], { ...scope, accountId: "other" }, options).map(c => c.jobId), ["foreign"]);
});

test("project edit links always win; terminal done versus failed/queued and board controls", async t => {
  const f = await contentFactorySsr(t), { buildSmartEditBoard } = await f.load("/src/features/content-factory/smartEditBoard.ts");
  const jobs = [job("linked"), job("archived-link"), job("foreign-profile-link"), job("queued"), job("failed", { status: "failed" }), job("done", { status: "done" }), job("done", { status: "done" })];
  const projects = [{ editJobId: "linked" }, { editJobId: "archived-link", archived: true }, { editJobId: "foreign-profile-link", profileId: "other" }];
  const cards = buildSmartEditBoard(jobs, projects, scope, options);
  assert.deepEqual(cards.map(c => [c.jobId, c.column]), [["queued", "doing"], ["failed", "doing"], ["done", "done"]]);
  assert.equal(buildSmartEditBoard(jobs, projects, scope, { ...options, filter: "edit" }).length, 3);
  assert.deepEqual(buildSmartEditBoard(jobs, projects, scope, { ...options, filter: "avatar" }), []);
  assert.deepEqual(buildSmartEditBoard(jobs, projects, scope, { ...options, archived: true }), []);
  assert.deepEqual(buildSmartEditBoard(jobs, projects, scope, { ...options, search: "DONE" }).map(c => c.jobId), ["done"]);
  assert.equal(buildSmartEditBoard(Array.from({ length: 600 }, (_, i) => job("job-" + i)), [], scope, options).length, 500);
  assert.equal(cards[0].key, "smart-edit-board:owner:default:queued");
  assert.deepEqual(Object.keys(cards[0]).sort(), ["accountId", "column", "jobId", "key", "profileId", "status", "title"]);
});
