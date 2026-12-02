import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";
import { slotSsr } from "./helpers/slot-ssr.mjs";
import { composerToolbar } from "./helpers/composer-toolbar.mjs";

test("creator toolbar keeps the selected model available but does not configure hidden modes", async t => {
  const f = await slotSsr(t);
  const render = await composerToolbar(t, f, { creatorShell: true, modelLabel: "User chosen model", composerPermissionMode: "ask" });
  const html = render();
  assert.match(html, /composer-model-thinking-chip/);
  assert.match(html, /User chosen model/);
  assert.doesNotMatch(html, /composer-mode-chip|composer-permission-chip/);
  assert.match(html, /aria-haspopup="menu"/);
  const pi = (await composerToolbar(t, f, { creatorShell: false }))();
  assert.match(pi, /composer-mode-chip/);
});

test("creator titles strip only path noise without reading files or replacing ordinary text", async t => {
  const f = await contentFactorySsr(t);
  const { creatorPromptTitle } = await f.load("/src/features/creator/shell.ts");
  assert.equal(creatorPromptTitle('@/Users/test/scratch/input.md 帮我写香港身份口播', "新对话"), "帮我写香港身份口播");
  assert.equal(creatorPromptTitle('@"/Users/test/My Files/a.txt"\n写开场', "新对话"), "写开场");
  assert.equal(creatorPromptTitle('@C:\\Users\\test\\input.txt Write an intro', "New conversation"), "Write an intro");
  assert.equal(creatorPromptTitle('@/Users/test/only.txt', "New conversation"), "New conversation");
  assert.equal(creatorPromptTitle('Explain @mentions and a/b tests', "New conversation"), "Explain @mentions and a/b tests");
});

test("draft scripts are not running jobs and technical failures have collapsed details", async t => {
  const f = await contentFactorySsr(t);
  const model = await f.load("/src/features/content-factory/contentModel.ts");
  const stages = model.pipelineStages({ project: { id: "p", title: "Work", createdAt: "now", topic: "idea" }, script: { id: "s", body: "", title: "", updatedAt: "now" } });
  assert.equal(stages.script, "draft");
  const { CreatorError } = await f.load("/src/features/creator/CreatorError.tsx");
  const raw = 'FileNotFoundError: /private/test/plan.json';
  for (const lang of ["en", "zh-CN"]) {
    const html = f.render(createElement(CreatorError, { error: raw }), lang);
    assert.match(html, /<details>/);
    assert.doesNotMatch(html, /<details open/);
    assert.match(html, /plan.json/);
    assert.match(html, /剪辑中间文件丢失|Editing files are missing/);
  }
});

test("creator errors classify credits, login, connection and opaque technical failures", async t => {
  const f = await contentFactorySsr(t);
  const { creatorError } = await f.load("/src/features/creator/errors.ts");
  assert.equal(creatorError({ code: "INSUFFICIENT_CREDITS", message: "raw", status: 402 }, "en").action, "credits");
  assert.equal(creatorError({ kind: "login", message: "expired" }, "zh-CN").action, "login");
  assert.equal(creatorError(new TypeError("Failed to fetch"), "en").action, "connect");
  const value = creatorError(new Error("Traceback (most recent call last): secret path"), "en");
  assert.doesNotMatch(value.summary, /Traceback|secret path/);
  assert.match(value.details, /Traceback/);
  assert.equal(creatorError("Please select a voice", "en").summary, "Please select a voice");
});
