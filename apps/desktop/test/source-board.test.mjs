import assert from "node:assert/strict";
import { createElement } from "react";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";

test("P2.7: authoritative source cards distinguish every stage and expose deliberate actions", async t => {
  const h = await contentFactorySsr(t); await h.setupProfile();
  const { TopicBoard } = await h.load("/src/features/content-factory/TopicBoard.tsx");
  const statuses = ["fetching", "transcribing", "analyzing", "credits", "no_content", "failed", "ready"];
  const sources = statuses.map(status => ({ id: status, title: status, body: "Source evidence", sourceType: "link", profileId: "default", breakdownStatus: status }));
  const html = h.render(createElement(TopicBoard, { sources, onOpenSource() {}, onChanged() {} }));
  for (const label of ["解析中", "转写中", "拆解中", "积分不足", "没取到内容", "拆解失败", "拆好"]) assert.ok(html.includes(label), `Missing exact source stage: ${label}`);
  assert.equal((html.match(/data-action="cancel-source"/g) || []).length, 3);
  assert.ok(html.includes('data-action="retry-source"'));
  assert.ok(html.includes('data-action="supplement-source"'));
  assert.ok(html.includes('data-action="recharge-link"'));
  assert.ok(html.includes('data-action="retry-credit-link"'));
});


test("P2.7: observes active sources without a time cutoff, validates admission and reuses scoped links", async t => {
  const h = await contentFactorySsr(t); await h.setupProfile();
  const { sourcePolling, checkedSourceCard, checkedLinkCapture, existingLinkSource } = await h.load("/src/features/content-factory/sourceBoard.ts");
  const source = { id: "link", title: "Fetching", body: null, sourceType: "link", sourceUrl: "https://example.invalid/video/1", profileId: "default", breakdownStatus: "fetching" };
  const capture = { jobId: "job", status: "queued", inspirationIds: ["link"], inspiration: source };
  assert.equal(checkedLinkCapture(capture).body, "", "A not-yet-fetched source has no invented body");
  for (const status of ["fetching", "transcribing", "analyzing"]) assert.equal(sourcePolling([{ ...source, breakdownStatus: status }], null), true);
  for (const status of ["ready", "failed", "credits", "no_content"]) assert.equal(sourcePolling([{ ...source, breakdownStatus: status }], null), false);
  assert.equal(sourcePolling(null, null), true); assert.equal(sourcePolling([], "temporary read failure"), true);
  assert.equal(sourcePolling([], null), false);
  assert.equal(existingLinkSource([source], source.sourceUrl), source);
  assert.equal(existingLinkSource([{ ...source, profileId: "foreign" }], source.sourceUrl), undefined);
  assert.equal(existingLinkSource([source], source.sourceUrl + "2"), undefined);
  for (const malformed of [null, {}, { ...capture, inspirationIds: [] }, { ...capture, status: "unknown" }, { ...capture, inspiration: { ...source, profileId: "foreign" } }, { ...capture, inspiration: { ...source, body: 12 } }]) {
    assert.throws(() => checkedLinkCapture(malformed), /Invalid/);
  }
  assert.throws(() => checkedSourceCard(source, "other"), /Invalid/);
});
