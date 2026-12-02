import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { register } from "node:module";
register(new URL("./helpers/ts-import-hooks.mjs", import.meta.url));
const { runStyleLearning } = await import(process.env.STYLE_PICK_MAIN_MODULE ?? "../electron/main/nexcut-style-learning.ts");
const { createLocalStyle } = await import("../electron/main/nexcut-local.ts");
const command = { action: "record-pick", input: { id: "pick-" + "a".repeat(64), projectId: "p", platform: "抖音", source: "pick", chosen: { title: "Chosen", text: "Chosen version. ".repeat(20) }, rejected: { title: "Original", text: "Original version. ".repeat(20) } } };
async function fixture(t) {
  const root = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? "/tmp", "style-pick-")); t.after(() => rm(root, { recursive: true, force: true }));
  await createLocalStyle(root, "voice"); return { root, run: input => runStyleLearning(root, "voice", input) };
}
test("P2.4 Main stores pick observations once without corpus, inferred rules or edit ratios", async t => {
  const { root, run } = await fixture(t);
  const writes = [run(command), run(command)]; assert.ok(writes.every(item => item instanceof Promise));
  const states = await Promise.all(writes); assert.equal(states[1].pickSignals.length, 1);
  assert.equal(states[1].pickSignals[0].source, "pick"); assert.equal(states[1].corpus.length, 0); assert.equal(states[1].editSignals.length, 0); assert.equal(states[1].adjustments.length, 0);
  const path = join(root, "voice/adjustments.json"), saved = await readFile(path, "utf8");
  assert.equal((await run({ action: "read" })).pickSignals[0].chosen.text, command.input.chosen.text);
  await assert.rejects(run({ ...command, input: { ...command.input, chosen: { title: "Forged", text: "Different payload" } } }), /mismatch|conflict/i);
  for (const input of [{ ...command.input, source: "ai" }, { ...command.input, chosen: null }, { ...command.input, id: "../escape" }]) await assert.rejects(run({ ...command, input }));
  assert.equal(await readFile(path, "utf8"), saved, "Rejected input never mutates saved learning");
});
test("P2.4 pick retention is bounded independently of final learning", async t => {
  const { run } = await fixture(t); let state;
  for (let i = 0; i < 12; i++) state = await run({ ...command, input: { ...command.input, id: "pick-" + i.toString(16).padStart(64, "0") } });
  assert.equal(state.pickSignals.length, 10); assert.equal(state.pickSignals.at(-1).id, "pick-" + "b".padStart(64, "0"));
  assert.equal(state.editSignals.length, 0); assert.equal(state.acknowledgedProjects.length, 0);
});
