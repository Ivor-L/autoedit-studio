import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { fork } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { register } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

register(new URL("./helpers/ts-import-hooks.mjs", import.meta.url));

const pluginDir = fileURLToPath(new URL("../resources/plugins/nexcut.writing-dna", import.meta.url));
const vendoredDir = join(pluginDir, "skills/writing-dna");
const manifest = JSON.parse(readFileSync(join(pluginDir, "manifest.json"), "utf8"));
const upstream = readFileSync(join(pluginDir, "UPSTREAM.md"), "utf8");
const adapterSkill = readFileSync(join(pluginDir, "skills/nexcut-writing-style.md"), "utf8");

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

test("the Writing Style manifest passes SDK validation and declares only skills", async () => {
  const { validateManifest } = await import("../../../packages/plugin-sdk/src/index.ts");
  const result = validateManifest(manifest);
  assert.equal(result.ok, true, result.error);
  assert.deepEqual(manifest.permissions, ["agent.prompt.inject"]);
  assert.deepEqual(Object.keys(manifest.contributes), ["skills"]);
  assert.equal(manifest.net, undefined);
});

test("vendored upstream files are byte-identical to the recorded checksums", () => {
  const recorded = recordedChecksums();
  assert.ok(recorded.size > 0, "UPSTREAM.md lists no checksums");
  assert.deepEqual(listFiles(vendoredDir), [...recorded.keys()].sort());
  for (const [file, sha] of recorded) {
    const actual = createHash("sha256").update(readFileSync(join(vendoredDir, file))).digest("hex");
    assert.equal(actual, sha, `${file} differs from the vendored upstream release`);
  }
  assert.match(readFileSync(join(vendoredDir, "NOTICE"), "utf8"), /Required Notice: Copyright \(c\) 2026 larashero3-dotcom/);
});

test("the adapter skill only points at files and skills the plugin ships", () => {
  const declaredIds = manifest.contributes.skills.map(entry => entry.id);
  for (const id of ["writing-dna-skill", "lieflat-less-ai-tone"]) {
    assert.ok(declaredIds.includes(id), `${id} is not declared`);
    assert.match(adapterSkill, new RegExp(`\`${id}\``));
  }
  for (const path of ["templates/author-corpus/zh", "templates/author-corpus/en", "docs/usage-boundaries.md"]) {
    assert.match(adapterSkill, new RegExp(path.replaceAll(".", "\\.")));
    assert.ok(existsSync(join(vendoredDir, path)), `${path} is missing`);
  }
  for (const field of [
    "languageDna", "structurePatterns", "cognitiveFramework",
    "materialStrategy", "visualStyleGuide", "writingDna",
  ]) {
    assert.match(adapterSkill, new RegExp(`"${field}"`), `profile.json example lacks ${field}`);
  }
});

test("the actual bundled plugin registers all three skills and serves their bodies", { timeout: 60_000 }, async t => {
  const data = await mkdtemp(join(tmpdir(), "pi-bundled-writing-dna-"));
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
  assert.deepEqual(
    skills.map(skill => skill.skillId).sort(),
    ["lieflat-less-ai-tone", "nexcut-writing-style", "writing-dna-skill"],
  );
  for (const skill of skills) {
    assert.ok(skill.description.length > 0 && skill.description.length <= 240, `${skill.id} description`);
    assert.ok(!skill.description.endsWith("…"), `${skill.id} description was truncated`);
    const body = runtime.loadSkillBody(skill.id);
    assert.ok(body.body.length > 0);
    assert.equal(body.location, skill.path);
  }
  const distiller = skills.find(skill => skill.skillId === "writing-dna-skill");
  assert.equal(dirname(distiller.path), vendoredDir);
});
