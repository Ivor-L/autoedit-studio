import assert from "node:assert/strict";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";

test("discussion unread is observational, scoped and insensitive to replay/status-only updates", async t => {
  const { load } = await contentFactorySsr(t);
  const { emptyDiscussionRead, observeDiscussionRead: observe } = await load("/src/features/content-factory/discussionUnread.ts");
  const message = (id, content = "Actual reply", extra = {}) => ({ id, role: "assistant", content, createdAt: "2026-12-01", ...extra });
  let read = observe(emptyDiscussionRead(), "owner/work/session", true, [message("history")]);
  assert.equal(read.unread, false);
  read = observe(read, "owner/work/session", false, [message("history")]);
  assert.equal(read.unread, false);
  assert.equal(observe(read, "owner/work/session", false, [message("history")]), read);
  for (const extra of [{ role: "user" }, { role: "tool" }, { parentToolCallId: "delegate" }]) {
    assert.equal(observe(read, "owner/work/session", false, [message("history"), message("not-a-reply", "Other", extra)]).unread, false);
  }
  assert.equal(observe(read, "owner/work/session", false, [message("history"), message("empty", "")]).unread, false);
  read = observe(read, "owner/work/session", false, [message("history"), message("new", "Started", { status: "streaming" })]);
  assert.equal(read.unread, true);
  read = observe(read, "owner/work/session", true, [message("history"), message("new", "Started")]);
  assert.equal(read.unread, false);
  read = observe(read, "owner/work/session", false, [message("history"), message("new", "Started", { status: "complete" })]);
  assert.equal(read.unread, false);
  read = observe(read, "owner/work/session", false, [message("history"), message("new", "Updated")]);
  assert.equal(read.unread, true);
  for (const identity of ["other/work/session", "owner/other/session", "owner/work/other", ""]) {
    const reset = observe(read, identity, false, [message("new", "Updated")]);
    assert.equal(reset.unread, false);
    assert.equal(reset.identity, identity);
  }
  const longHistory = Array.from({ length: 2100 }, (_, i) => message(String(i)));
  const bounded = observe(emptyDiscussionRead(), "owner/work/session", true, longHistory);
  assert.equal(bounded.observed.size, 2000);
  assert.equal(observe(bounded, "owner/work/session", false, longHistory).unread, false);
});
