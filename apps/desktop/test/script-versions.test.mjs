import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
const source = readFileSync(new URL("../src/features/content-factory/scriptVersions.ts", import.meta.url), "utf8");
const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const module = { exports: {} };
new Function("exports", "module", output)(module.exports, module);
const { scriptTitles, scriptParagraphs, isStructuredScriptVersion, validateScriptMaterials } = module.exports;
const titles = ["One", "Two", "Three", "Four", "Five"];
test("structured titles are distinct and legacy output never invents headlines", () => {
  assert.deepEqual(scriptTitles({ title: "Legacy" }), ["Legacy"]);
  assert.deepEqual(scriptTitles({ title: "One", titles }), titles);
  for (const bad of [[], ["One"], [...titles.slice(0, 4), "One"], [...titles.slice(0, 4), " "]]) assert.deepEqual(scriptTitles({ title: "Legacy", titles: bad }), ["Legacy"]);
  assert.equal(isStructuredScriptVersion({ title: "One", titles, script: "First.\n\nSecond." }), true);
  assert.equal(isStructuredScriptVersion({ title: "One", script: "Body" }), false);
});
test("paragraph presentation preserves supplied boundaries and literal words", () => {
  assert.deepEqual(scriptParagraphs("First.\r\nLine two.\r\n\r\nSecond."), ["First.\nLine two.", "Second."]);
  assert.deepEqual(scriptParagraphs("Legacy body without breaks."), ["Legacy body without breaks."]);
});
test("writing context refuses to silently omit oversized material text", () => {
  const item = { id: "source", title: "Source", kind: "text", role: "fact", text: "a".repeat(20000) };
  assert.equal(validateScriptMaterials([item, { ...item, id: "two" }]), true);
  assert.equal(validateScriptMaterials([item, item, item]), false);
  assert.equal(validateScriptMaterials(Array(9).fill({ ...item, text: "x" })), false);
  assert.equal(validateScriptMaterials([{ ...item, text: "x", url: "x".repeat(2001) }]), false);
});
