import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createRequire, register } from "node:module";
import test from "node:test";

register(new URL("./helpers/ts-import-hooks.mjs", import.meta.url));
const require = createRequire(import.meta.url);
const { checkScript: pluginCheck } = require("../resources/plugins/nexcut.creator/lib/script-check.cjs");
const { checkScript: appCheck } = await import("../src/features/content-factory/scriptCheck.ts");
const fixtures = JSON.parse(await readFile(new URL("./fixtures/nexcut_script_check_parity.json", import.meta.url), "utf8"));
const ruleBytes = await readFile(new URL("../resources/plugins/nexcut.creator/lib/script-check-rules.json", import.meta.url));
const rules = JSON.parse(ruleBytes);

function normalized(result) {
  return {
    passed: result.ok,
    chars: result.chars,
    ...(result.targetChars === undefined ? {} : { targetChars: result.targetChars }),
    issues: result.issues.map((issue) => {
      const fields = fixtures.normalization.issueFields[issue.code];
      assert.ok(fields, `No parity normalization for ${issue.code}`);
      for (const key of fields) assert.ok(Object.hasOwn(issue, key), `Missing ${issue.code}.${key}`);
      return Object.fromEntries(fields.map((key) => [key, issue[key]]));
    }),
  };
}

test("canonical Python/App/plugin fixtures pin the unchanged shared rules", () => {
  assert.equal(fixtures.version, 1);
  assert.equal(createHash("sha256").update(ruleBytes).digest("hex"), fixtures.rulesSha256);
  assert.equal(fixtures.cases.length, 26);
  assert.equal(new Set(fixtures.cases.map((entry) => entry.id)).size, fixtures.cases.length);
});

for (const { id, input, expected } of fixtures.cases) {
  test(`fixed script-check parity: ${id}`, () => {
    // Mode is Python production metadata, not a way to relax the App/plugin contract.
    const { mode: _mode, ...sharedInput } = input;
    assert.deepEqual(normalized(appCheck(sharedInput)), expected, "App differs from canonical expectation");
    assert.deepEqual(normalized(pluginCheck(sharedInput, rules)), expected, "Plugin differs from canonical expectation");
  });
}
