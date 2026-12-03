import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { fork } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { register } from "node:module";
import { tmpdir } from "node:os";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

register(new URL("./helpers/ts-import-hooks.mjs", import.meta.url));

const pluginDir = fileURLToPath(new URL("../resources/plugins/nexcut.dbskill", import.meta.url));
const vendoredDir = join(pluginDir, "skills/dbskill");
const manifest = JSON.parse(readFileSync(join(pluginDir, "manifest.json"), "utf8"));
const upstream = readFileSync(join(pluginDir, "UPSTREAM.md"), "utf8");
const adapterSkill = readFileSync(join(pluginDir, "skills/nexcut-script-review.md"), "utf8");
const SKILLS = [
  "dbs-ai-check", "dbs-content", "dbs-content-value", "dbs-resonate",
  "dbs-script-flow", "dbs-speak-human", "dbs-title-cover-intro",
];

function listFiles(root) {
  const out = [];
  const walk = dir => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else out.push(relative(root, full).split(sep).join("/"));
    }
  };
  walk(root);
  return out.sort();
}

function recordedChecksums() {
  const rows = [...upstream.matchAll(/^\| `([^`]+)` \| `([0-9a-f]{64})` \|$/gm)];
  return new Map(rows.map(([, file, sha]) => [file, sha]));
}

test("the dbskill manifest passes SDK validation and declares only skills", async () => {
  const { validateManifest } = await import("../../../packages/plugin-sdk/src/index.ts");
  const result = validateManifest(manifest);
  assert.equal(result.ok, true, result.error);
  assert.deepEqual(manifest.permissions, ["agent.prompt.inject"]);
  assert.deepEqual(Object.keys(manifest.contributes), ["skills"]);
  assert.equal(manifest.net, undefined);
});

test("vendored dbskill files are byte-identical to the recorded checksums", () => {
  const recorded = recordedChecksums();
  assert.ok(recorded.size > 0, "UPSTREAM.md lists no checksums");
  assert.deepEqual(listFiles(vendoredDir), [...recorded.keys()].sort());
  for (const [file, sha] of recorded) {
    const actual = createHash("sha256").update(readFileSync(join(vendoredDir, file))).digest("hex");
    assert.equal(actual, sha, `${file} differs from the vendored upstream release`);
  }
  assert.match(readFileSync(join(vendoredDir, "LICENSE"), "utf8"), /版权所有 © 2026 dontbesilent/);
});

test("the CC BY-NC contributor skill is not shipped", () => {
  assert.ok(!existsSync(join(vendoredDir, "dbs-content-risk-check")));
  assert.ok(!manifest.contributes.skills.some(entry => entry.id === "dbs-content-risk-check"));
  assert.doesNotMatch(adapterSkill, /dbs-content-risk-check/);
});

test("the adapter routes only to skills the plugin ships", () => {
  const declaredIds = manifest.contributes.skills.map(entry => entry.id);
  for (const id of SKILLS) {
    assert.ok(declaredIds.includes(id), `${id} is not declared`);
    assert.ok(existsSync(join(vendoredDir, id, "SKILL.md")), `${id} is missing`);
    assert.match(adapterSkill, new RegExp(`\`${id}\``), `adapter does not route to ${id}`);
  }
  for (const id of adapterSkill.match(/dbs-[a-z-]+/g)) assert.ok(declaredIds.includes(id), `adapter names unshipped ${id}`);
});

test("the actual bundled plugin registers every skill and serves its body", { timeout: 60_000 }, async t => {
  const data = await mkdtemp(join(tmpdir(), "pi-bundled-dbskill-"));
  const previousData = process.env.PI_DESKTOP_DATA_DIR;
  process.env.PI_DESKTOP_DATA_DIR = data;
  const { PluginRuntime } = await import("../electron/main/plugin-runtime.ts");
  const runtime = new PluginRuntime({
    hostEntry: fileURLToPath(new URL("../electron/main/plugin-host-process.mjs", import.meta.url)),
    spawnProcess({ entry }) {
      const child = fork(entry, [], { stdio: ["ignore", "pipe", "pipe", "ipc"] });
      return {
        postMessage: message => { if (child.connected) child.send(message); },
        onMessage: handler => child.on("message", handler),
        onExit: handler => child.on("exit", code => handler(code ?? 0)),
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
  const skills = runtime.getSkills().filter(skill => skill.pluginId === manifest.id);
  assert.deepEqual(skills.map(skill => skill.skillId).sort(), ["nexcut-script-review", ...SKILLS].sort());
  for (const skill of skills) {
    assert.ok(skill.description.length > 0 && skill.description.length <= 240, `${skill.id} description`);
    assert.ok(!skill.description.endsWith("…"), `${skill.id} description was truncated`);
    const body = runtime.loadSkillBody(skill.id);
    assert.ok(body.body.length > 0);
    assert.equal(body.location, skill.path);
  }
});
