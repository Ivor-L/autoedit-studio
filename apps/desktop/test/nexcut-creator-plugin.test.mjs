import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { createRequire, register } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

register(new URL("./helpers/ts-import-hooks.mjs", import.meta.url));

const require = createRequire(import.meta.url);
const pluginDir = fileURLToPath(new URL("../resources/plugins/nexcut.creator", import.meta.url));
const manifest = JSON.parse(readFileSync(join(pluginDir, "manifest.json"), "utf8"));
const skill = readFileSync(join(pluginDir, "skills/nexcut-write-script.md"), "utf8");
const rules = JSON.parse(readFileSync(join(pluginDir, "lib/script-check-rules.json"), "utf8"));
const pluginCheck = require(join(pluginDir, "lib/script-check.cjs"));

const FIXTURES = [
  { name: "clean and on length", input: { script: "你每天上车做的第一件事，用的是一个一九五九年的发明。".repeat(5), durationSeconds: 30 } },
  { name: "too short", input: { script: "很短的一句话。", durationSeconds: 60 } },
  { name: "AI phrases and patterns", input: { script: "说白了，这不仅是工具，更是一种思维。其实其实其实大家都懂。在这个快速变化的时代，我们要行动——马上。" } },
  { name: "allowed catchphrase", input: { script: "说白了就这样。", allow: ["说白了"] } },
  { name: "copied sentence", input: { script: "我自己的开头。国产AI竟然也能自动剪辑了实测真能用。", reference: "标题：国产AI竟然也能自动剪辑了，实测真能用！后面还有很多别的内容" } },
  { name: "titles and covers", input: { script: "正文。", titles: ["一个超过三十个字的标题一个超过三十个字的标题一个超过三十个字的标题", "短标题"], covers: ["第一行\n第二行\n第三行", "这一行太长了超过七个字\n二"] } },
  { name: "explicit avoid overrides style", input: { script: "说白了，要保本稳赚。", allow: ["说白了", "保本稳赚"], avoid: ["保本稳赚", "说白了"] } },
  { name: "own speaking rate", input: { script: "字".repeat(100), durationSeconds: 20, charsPerSecond: 5 } },
];

test("the NexCut writing manifest passes SDK validation with a skill and a tool permission", async () => {
  const { validateManifest } = await import("../../../packages/plugin-sdk/src/index.ts");
  const result = validateManifest(manifest);
  assert.equal(result.ok, true, result.error);
  assert.deepEqual(manifest.permissions, ["agent.prompt.inject", "agent.tool.register"]);
  assert.deepEqual(manifest.contributes.skills.map((entry) => entry.id), ["nexcut-write-script", "nexcut-topics"]);
  assert.equal(manifest.net, undefined);
});

test("the write skill only names skills that the bundled plugins ship and returns both data blocks", () => {
  const shipped = new Set();
  for (const plugin of ["nexcut.dbskill", "nexcut.writing-dna"]) {
    const other = JSON.parse(readFileSync(fileURLToPath(new URL(`../resources/plugins/${plugin}/manifest.json`, import.meta.url)), "utf8"));
    for (const entry of other.contributes.skills) shipped.add(`${other.id}/${entry.id}`);
  }
  const named = [...new Set(skill.match(/`(nexcut\.[a-z-]+\/[a-z-]+)`/g).map((value) => value.slice(1, -1)))];
  assert.ok(named.length >= 6);
  for (const id of named) assert.ok(shipped.has(id), `${id} is not shipped`);
  assert.match(skill, /nexcut_script_check/);
  assert.match(skill, /nexcut-script/);
  assert.match(skill, /nexcut-publish/);
  assert.match(skill, /requestId/);
  assert.match(skill, /不编造/);
});

test("the topic skill separates topics from titles, names shipped skills and returns one data block", () => {
  const topics = readFileSync(join(pluginDir, "skills/nexcut-topics.md"), "utf8");
  const dbskill = JSON.parse(readFileSync(fileURLToPath(new URL("../resources/plugins/nexcut.dbskill/manifest.json", import.meta.url)), "utf8"));
  const shipped = new Set(dbskill.contributes.skills.map((entry) => `${dbskill.id}/${entry.id}`));
  const named = [...new Set(topics.match(/`(nexcut\.[a-z-]+\/[a-z-]+)`/g).map((value) => value.slice(1, -1)))];
  assert.deepEqual(named, ["nexcut.dbskill/dbs-title-cover-intro"]);
  for (const id of named) assert.ok(shipped.has(id), `${id} is not shipped`);
  for (const reference of ["topic-ladder.md", "angle-discovery-fast.md"]) {
    assert.match(topics, new RegExp(reference.replace(".", "\\.")));
    readFileSync(fileURLToPath(new URL(`../resources/plugins/nexcut.dbskill/skills/dbskill/dbs-title-cover-intro/references/${reference}`, import.meta.url)), "utf8");
  }
  for (const field of ["title", "angle", "audience", "goal", "reason", "anchor", "outline", "missingEvidence", "titleExample", "sourceIds"]) {
    assert.match(topics, new RegExp("`" + field + "`"), field);
  }
  assert.match(topics, /选题不是标题/);
  assert.match(topics, /nexcut-topics/);
  assert.match(topics, /requestId/);
  assert.match(topics, /不停下来提问/);
});

test("the renderer and the plugin run the same checks on the same rules", async () => {
  const { checkScript, describeScriptIssue, SCRIPT_CHECK_RULES } = await import("../src/features/content-factory/scriptCheck.ts");
  assert.deepEqual(SCRIPT_CHECK_RULES, rules);
  for (const { name, input } of FIXTURES) {
    const app = checkScript(input);
    const plugin = pluginCheck.checkScript(input, rules);
    assert.deepEqual(app, plugin, name);
    assert.deepEqual(app.issues.map((issue) => describeScriptIssue(issue, true)), plugin.issues.map(pluginCheck.describeIssue), name);
  }
});

test("checks catch length, AI tone, copying, title length and cover width", async () => {
  const { checkScript } = await import("../src/features/content-factory/scriptCheck.ts");
  const codes = (input) => checkScript(input).issues.map((issue) => issue.code === "phrase" ? `phrase:${issue.text}` : issue.code === "pattern" ? `pattern:${issue.id}` : issue.code);
  assert.deepEqual(codes(FIXTURES[0].input), []);
  const short = checkScript(FIXTURES[1].input);
  assert.equal(short.targetChars, 270);
  assert.equal(short.issues[0].code, "length");
  assert.ok(short.issues[0].delta > 0);
  const ai = codes(FIXTURES[2].input);
  for (const code of ["phrase:说白了", "phrase:其实", "phrase:——", "pattern:not-only-but", "pattern:era-opening"]) assert.ok(ai.includes(code), code);
  assert.deepEqual(codes(FIXTURES[3].input), []);
  const copied = checkScript(FIXTURES[4].input).issues.find((issue) => issue.code === "copied");
  assert.deepEqual(copied.sentences, ["国产AI竟然也能自动剪辑了实测真能用"]);
  assert.deepEqual(codes(FIXTURES[5].input), ["title", "cover"]);
  assert.deepEqual(codes(FIXTURES[6].input), ["phrase:保本稳赚", "phrase:说白了"]);
  assert.deepEqual(codes(FIXTURES[7].input), []);
});

test("the bundled plugin registers the local check tool and it answers in plain problems", { timeout: 60_000 }, async (t) => {
  const data = await mkdtemp(join(tmpdir(), "pi-bundled-nexcut-creator-"));
  const previousData = process.env.PI_DESKTOP_DATA_DIR;
  process.env.PI_DESKTOP_DATA_DIR = data;
  const { PluginRuntime } = await import("../electron/main/plugin-runtime.ts");
  const runtime = new PluginRuntime({
    hostEntry: fileURLToPath(new URL("../electron/main/plugin-host-process.mjs", import.meta.url)),
    spawnProcess({ entry }) {
      const child = fork(entry, [], { stdio: ["ignore", "pipe", "pipe", "ipc"] });
      return {
        postMessage: (message) => { if (child.connected) child.send(message); },
        onMessage: (handler) => child.on("message", handler),
        onExit: (handler) => child.on("exit", (code) => handler(code ?? 0)),
        kill: () => child.kill(),
      };
    },
  });
  t.after(async () => {
    try {
      await runtime.unload(manifest.id);
    } finally {
      await rm(data, { recursive: true, force: true });
      if (previousData === undefined) delete process.env.PI_DESKTOP_DATA_DIR;
      else process.env.PI_DESKTOP_DATA_DIR = previousData;
    }
  });
  await runtime.loadFromPath(pluginDir);
  const skills = runtime.getSkills().filter((entry) => entry.pluginId === manifest.id);
  assert.deepEqual(skills.map((entry) => entry.skillId).sort(), ["nexcut-topics", "nexcut-write-script"]);
  const write = skills.find((entry) => entry.skillId === "nexcut-write-script");
  assert.ok(runtime.loadSkillBody(write.id).body.includes("nexcut_script_check"));
  const topics = skills.find((entry) => entry.skillId === "nexcut-topics");
  assert.ok(runtime.loadSkillBody(topics.id).body.includes("nexcut-topics"));
  const tool = runtime.getTools().find((entry) => entry.pluginId === manifest.id);
  assert.equal(tool?.name, "nexcut_script_check");
  const result = await tool.execute({ script: "说白了就这样。", durationSeconds: 60 }, {});
  assert.equal(result.ok, false);
  assert.ok(result.problems.some((line) => line.includes("说白了")));
  assert.ok(result.problems.some((line) => line.includes("需要再加")));
  const refused = await tool.execute({ script: "" }, {});
  assert.equal(refused.ok, false);
  assert.match(refused.error, /script is required/);
});
