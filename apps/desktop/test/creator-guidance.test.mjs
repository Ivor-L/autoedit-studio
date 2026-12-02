import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
const skill = readFileSync(new URL("../resources/plugins/autoedit.studio/skills/autoedit.md", import.meta.url), "utf8");
const manifest = JSON.parse(readFileSync(new URL("../resources/plugins/autoedit.studio/manifest.json", import.meta.url), "utf8"));
const dna = JSON.parse(readFileSync(new URL("../resources/plugins/nexcut.writing-dna/manifest.json", import.meta.url), "utf8"));
test("creator guidance binds actual skill ids and explains deferred executable names", () => {
  assert.equal(manifest.version, "0.1.1", "new bundled guidance supersedes the older installed copy");
  assert.ok(manifest.contributes.skills.includes("skills/autoedit.md"));
  assert.ok(dna.contributes.skills.some((entry) => entry.path === "skills/nexcut-writing-style.md" && entry.id === "nexcut-writing-style"));
  assert.ok(skill.includes(manifest.id + "/autoedit"));
  assert.ok(skill.includes(dna.id + "/nexcut-writing-style"));
  assert.match(skill, /ToolSearch/);
  assert.match(skill, /plugin_autoedit_studio_autoedit_engine_list_presets/);
});
test("creator guidance separates UI-only features, local writing, paid quotes and unavailable tools", () => {
  assert.match(skill, /UI-only/);
  assert.match(skill, /日历/);
  assert.match(skill, /定位/);
  assert.match(skill, /自动授权/);
  assert.match(skill, /当前报价/);
  assert.match(skill, /模型用量/);
  assert.match(skill, /主进程管理/);
  assert.match(skill, /不要自行启动/);
  assert.doesNotMatch(skill, /每个版本 3 积分|重新打开 NexCut 再试|草稿约 3 分钟/);
  assert.match(skill, /不要.*源码.*凭据/);
});
