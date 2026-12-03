import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const build = JSON.parse(readFileSync(resolve(root, "apps/desktop/package.json"), "utf8")).build;

test("native installers use NexCut product and architecture-qualified filenames", () => {
  assert.equal(build.productName, "NexCut");
  assert.equal(build.mac.artifactName, "NexCut-${version}-${arch}.${ext}");
  assert.equal(build.dmg.artifactName, build.mac.artifactName);
  assert.equal(build.win.executableName, "NexCut");
  assert.equal(build.win.artifactName, "NexCut-${version}-win-${arch}.${ext}");
  assert.equal(build.nsis.shortcutName, "NexCut");
  assert.equal(build.nsis.artifactName, "NexCut-Setup-${version}-${arch}.${ext}");
  assert.equal(build.portable.artifactName, "NexCut-Portable-${version}-${arch}.${ext}");
});

test("beforePack entry stays inside the application project and preserves strict validation", async () => {
  assert.equal(build.beforePack, "build/check-nexcut-engine-bundle.mjs");
  const entry = resolve(root, "apps/desktop", build.beforePack);
  assert.ok(existsSync(entry));
  const strict = await import("./check-nexcut-engine-bundle.mjs");
  const wrapper = await import(pathToFileURL(entry).href);
  assert.equal(wrapper.default, strict.default);
  await assert.rejects(wrapper.default({
    packager: { projectDir: resolve(root, "scripts/nonexistent-fixture") },
    electronPlatformName: "darwin", arch: "arm64",
  }), /requires a platform engine/);
});
