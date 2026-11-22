import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { register } from "node:module";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

register(new URL("./helpers/ts-import-hooks.mjs", import.meta.url));

const pluginDir = fileURLToPath(new URL("../resources/plugins/io.github.xideadev.pi-wechatbot", import.meta.url));
const manifest = JSON.parse(readFileSync(join(pluginDir, "manifest.json"), "utf8"));
const upstream = readFileSync(join(pluginDir, "UPSTREAM.md"), "utf8");

function listFiles(root) {
  const out = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else out.push(relative(root, full).split(sep).join("/"));
    }
  };
  walk(root);
  return out.sort();
}

test("the bundled WeChat BOT manifest passes SDK validation", async () => {
  const { validateManifest } = await import("../../../packages/plugin-sdk/src/index.ts");
  const result = validateManifest(manifest);
  assert.equal(result.ok, true, result.error);
  assert.equal(manifest.id, "io.github.xideadev.pi-wechatbot");
  assert.equal(manifest.license, "MIT");
});

test("the MIT notice ships with the plugin", () => {
  const license = readFileSync(join(pluginDir, "LICENSE"), "utf8");
  assert.match(license, /^MIT License/);
  assert.match(license, /Copyright \(c\) 2026 Xidea/);
});

test("every shipped file matches the checksum recorded in UPSTREAM.md", () => {
  const rows = [...upstream.matchAll(/^\| `([^`]+)` \| `([0-9a-f]{64})` \|$/gm)];
  const recorded = new Map(rows.map(([, file, sha]) => [file, sha]));
  assert.ok(recorded.size > 0, "UPSTREAM.md lists no checksums");
  assert.deepEqual(listFiles(pluginDir).filter((f) => f !== "UPSTREAM.md"), [...recorded.keys()].sort());
  for (const [file, sha] of recorded) {
    const actual = createHash("sha256").update(readFileSync(join(pluginDir, file))).digest("hex");
    assert.equal(actual, sha, `${file} changed without updating UPSTREAM.md`);
  }
});

test("NexCut's fixes are present: text-only replies and video messages", () => {
  const watcher = readFileSync(join(pluginDir, "lib/session-watcher.js"), "utf8");
  const client = readFileSync(join(pluginDir, "lib/wechat-client.js"), "utf8");
  assert.match(watcher, /text/);
  assert.match(client, /case 5/);
});
