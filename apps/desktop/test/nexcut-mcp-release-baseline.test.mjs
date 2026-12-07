import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import test from "node:test";
const root = resolve(new URL("../../../", import.meta.url).pathname);
const source = path => readFile(resolve(root, path), "utf8");

test("editing MCP release preserves current NexCut identity, managed engine and latest product surfaces", async () => {
  const pkg = JSON.parse(await source("apps/desktop/package.json"));
  assert.equal(pkg.version, "0.23.1-internal.14");
  assert.equal(pkg.build.appId, "top.atomx.nexcut");
  assert.equal(pkg.build.productName, "NexCut");
  assert.ok(pkg.build.beforePack.endsWith("check-nexcut-engine-bundle.mjs"));
  assert.ok(pkg.build.extraResources.some(row => row.from === "resources/nexcut-engine" && row.to === "nexcut-engine"));
  const protocol = await source("packages/shared/src/protocol.ts");
  assert.match(protocol, /DATA_FOLDER_NAME = "NexCut"/);
  assert.match(protocol, /APP_VERSION = "0\.23\.1-internal\.14"/);
  const paths = await source("apps/desktop/electron/main/data-paths.ts");
  assert.match(paths, /INSTALLATION_DATA_DIR_NAME = "\.nexcut"/);
  const main = await source("apps/desktop/electron/main/index.ts");
  assert.match(main, /createEditingEngineRuntime\(/);
  assert.match(main, /engineRoot: editingEngine\.root \?\? join\(dataDir, "nexcut-engine"\)/);
  assert.match(main, /disposeEditingEngine: \(\) => editingEngine\.dispose\(\)/);
  assert.match(main, /onConfirmedQuit\(\(\) => nexcutMcp\.dispose\(\)\)/);
  assert.ok(main.includes("editingEngine,") && main.includes("nexcutMcp,"));
  const attachment = await source("apps/desktop/electron/main/composer-file-references.ts");
  assert.ok(!attachment.includes("A project is required"));
  for (const path of ["apps/desktop/src/features/content-factory/WorkStepper.tsx", "apps/desktop/src/features/content-factory/ProjectAgent.tsx", "apps/desktop/resources/plugins/nexcut.creator/manifest.json", "apps/desktop/resources/plugins/nexcut.dbskill/manifest.json"]) {
    assert.ok((await source(path)).length > 100, path);
  }
});
