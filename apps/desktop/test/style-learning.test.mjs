import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { register } from "node:module";
register(new URL("./helpers/ts-import-hooks.mjs", import.meta.url));
const { runStyleLearning } = await import("../electron/main/nexcut-style-learning.ts");
const { createLocalStyle } = await import("../electron/main/nexcut-local.ts");
const { registerNexcutLocalIpc } = await import("../electron/main/ipc/nexcut-local-ipc.ts");
const { IPC, WRITING_DNA_FIELDS, styleEditRatio, styleNeedsRedistillation, styleAdjustmentNeedsConfirmation, activeStyleAdjustments } = await import("@pi-desktop/shared");
const profile = Object.fromEntries(WRITING_DNA_FIELDS.map(key => [key, key + " original"]));
const revised = { ...profile, languageDna: "revised language" };
const clock = new Date("2026-12-01T04:00:00Z");
async function library(t) {
  const root = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? "/tmp", "style-learning-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await createLocalStyle(root, "voice");
  await writeFile(join(root, "voice/profile.json"), JSON.stringify({ profile, summary: "original" }));
  return { root, run: command => runStyleLearning(root, "voice", command, clock) };
}
const final = (projectId, source = "own-script", body = "A".repeat(100)) => ({ action: "record-final", input: { projectId, platform: "douyin", source, text: body, title: projectId } });

test("character edit ratio is exact for inserts/deletes/replacements, unicode, and bounded for huge drafts", () => {
  assert.deepEqual(styleEditRatio("", ""), { ratio: 0, exact: true });
  assert.equal(styleEditRatio("abc", "adc").ratio, 1 / 3);
  assert.equal(styleEditRatio("abc", "ab").ratio, 1 / 3);
  assert.equal(styleEditRatio("😀😀😀", "😀😀💬").ratio, 1 / 3);
  assert.equal(styleEditRatio("a".repeat(4000), "b".repeat(4000)).exact, false);
});
test("adopting a final saves owned corpus once, keeps provenance, and never learns unchanged AI drafts", async t => {
  const { root, run } = await library(t);
  let state = await run(final("work"));
  assert.equal(state.corpus.length, 1);
  state = await run(final("work")); assert.equal(state.corpus.length, 1);
  const unchanged = final("ai", "ai"); unchanged.input.aiDraft = unchanged.input.text;
  state = await run(unchanged); assert.equal(state.corpus.length, 1); assert.deepEqual(state.acknowledgedProjects, ["ai"]);
  const lightly = final("light", "ai", "A".repeat(80) + "B".repeat(20)); lightly.input.aiDraft = "A".repeat(100);
  state = await run(lightly); assert.equal(state.corpus.length, 1);
  const edited = final("edited", "ai", "A".repeat(70) + "B".repeat(30)); edited.input.aiDraft = "A".repeat(100);
  state = await run(edited); assert.equal(state.corpus.length, 2);
  const entry = state.corpus.find(item => item.projectId === "edited"); assert.equal(entry.editRatio, 0.3); assert.equal(entry.weight, 2);
  assert.equal(await readFile(join(root, "voice/raw", entry.file), "utf8"), edited.input.text + "\n");
  edited.input.publishedUrl = "https://example.com/owned";
  state = await run(edited); assert.equal(state.corpus.find(item => item.projectId === "edited").weight, 3);
  assert.equal(state.editSignals.length, 3);
  const huge = final("huge", "ai", "b".repeat(4000)); huge.input.aiDraft = "a".repeat(4000);
  state = await run(huge); assert.equal(state.corpus.length, 2, "inexact lower bound cannot admit AI text");
  await assert.rejects(run(final("missing-provenance", "ai")), /draft required/);
});
test("three same-platform works suggest confirmation, but only explicit confirmation activates a scoped rule", async t => {
  const { run } = await library(t);
  const input = { rule: "Do not open with a rhetorical question", kind: "sentence", source: "edit-diff", scope: { profileId: "profile-a" }, platform: "douyin", refId: "a" };
  let state = await run({ action: "propose-adjustment", input });
  state = await run({ action: "propose-adjustment", input }); assert.equal(state.adjustments[0].evidence.length, 1);
  await run({ action: "propose-adjustment", input: { ...input, refId: "b" } });
  state = await run({ action: "propose-adjustment", input: { ...input, refId: "c" } });
  assert.equal(styleAdjustmentNeedsConfirmation(state.adjustments[0]), true);
  assert.equal(activeStyleAdjustments(state, "profile-a").length, 0);
  await assert.rejects(run({ action: "set-adjustment", id: state.adjustments[0].id, stage: "kept" }), /Confirmation/);
  state = await run({ action: "set-adjustment", id: state.adjustments[0].id, stage: "kept", confirmed: true });
  assert.equal(activeStyleAdjustments(state, "profile-a").length, 1);
  assert.equal(activeStyleAdjustments(state, "profile-b").length, 0);
  state = await run({ action: "set-adjustment", id: state.adjustments[0].id, stage: "stopped", confirmed: true });
  assert.equal(activeStyleAdjustments(state, "profile-a").length, 0);
});
test("incremental DNA stays proposed until adoption, archives current DNA, and rolls back without losing corpus", async t => {
  const { root, run } = await library(t);
  let state;
  for (let i = 0; i < 5; i++) state = await run(final("owned-" + i));
  assert.equal(styleNeedsRedistillation(state, clock), true);
  state = await run({ action: "propose-dna", input: { profile: revised, summary: "updated", corpusIds: state.corpus.map(item => item.id), conflicts: [] } });
  assert.equal(styleNeedsRedistillation(state, clock), false);
  assert.deepEqual(JSON.parse(await readFile(join(root, "voice/profile.json"), "utf8")).profile, profile);
  const id = state.candidate.id;
  await assert.rejects(run({ action: "adopt-dna", id }), /Confirmation/);
  state = await run({ action: "adopt-dna", id, confirmed: true });
  assert.deepEqual(JSON.parse(await readFile(join(root, "voice/profile.json"), "utf8")).profile, revised);
  assert.equal(state.versions.length, 1); assert.equal(state.candidate, null);
  assert.equal(styleNeedsRedistillation(state, new Date("2026-12-10")), false);
  state = await run({ action: "rollback-dna", id: state.versions[0].id, confirmed: true });
  assert.deepEqual(JSON.parse(await readFile(join(root, "voice/profile.json"), "utf8")).profile, profile);
  assert.equal(state.corpus.length, 5); assert.equal(state.versions.length, 2);
  for (let i = 5; i < 10; i++) state = await run(final("owned-" + i));
  assert.equal(styleNeedsRedistillation(state, new Date("2026-12-03")), false);
  assert.equal(styleNeedsRedistillation(state, new Date("2026-12-09")), true);
});
test("learning rejects path escapes, symlinks, malformed data and invalid choices while skipping unknown corpus", async t => {
  const { root, run } = await library(t);
  await assert.rejects(runStyleLearning(root, "../voice", { action: "read" }), /name/);
  assert.deepEqual((await run({ action: "propose-dna", input: { profile: revised, summary: "", corpusIds: ["unknown"], conflicts: [] } })).candidate.corpusIds, []);
  await assert.rejects(run({ action: "record-final", input: { ...final("x").input, source: "generated" } }), /choice/);
  await assert.rejects(run({ action: "rollback-dna", id: "../../outside", confirmed: true }), /not found/);
  const external = join(root, "outside.json"); await writeFile(external, "untouched");
  await rm(join(root, "voice/adjustments.json"));
  await symlink(external, join(root, "voice/adjustments.json"));
  await assert.rejects(run({ action: "read" }), /plain file/);
  assert.equal(await readFile(external, "utf8"), "untouched");
  await rm(join(root, "voice/adjustments.json")); await writeFile(join(root, "voice/adjustments.json"), "{broken");
  await assert.rejects(run({ action: "record-final", input: final("x").input }), SyntaxError);
});
test("new learning IPC enforces trusted top-frame boundary before filesystem access", async t => {
  const handlers = new Map(); const { root } = await library(t);
  registerNexcutLocalIpc({ dataDir: root, documentsDir: () => root, openPath: async () => "", registrar: {
    handleWithEvent: (channel, handler) => handlers.set(channel, handler),
    assertMainWindowSender: event => { if (!event.trusted) throw new Error("Denied"); },
  } });
  const handler = handlers.get(IPC.invoke.nexcutStyleLearning); assert.ok(handler);
  await assert.rejects(handler({}, "voice", { action: "read" }), /Denied/);
  const frame = { url: "file:///test" }; const sender = { mainFrame: frame, getURL: () => frame.url };
  await assert.rejects(handler({ trusted: true, senderFrame: { ...frame }, sender }, "voice", { action: "read" }), /top frame/);
});

test("persisted background jobs are validated before any write and corrupt state is preserved", async t => {
  const { root, run } = await library(t);
  const state = await run(final("owned")), path = join(root, "voice/adjustments.json");
  for (const extra of [{ redistillation: { status: "submitted" } }, { editAnalyses: [{ sessionId: "s", status: "completed" }] }, { sessionId: "s" }]) {
    const corrupt = JSON.stringify({ ...state, ...extra }); await writeFile(path, corrupt);
    await assert.rejects(run(final("next")), /text field/);
    assert.equal(await readFile(path, "utf8"), corrupt);
  }
});

test("read-samples returns only five indexed bounded texts without writing state or following links", async t => {
  const { root, run } = await library(t);
  for (let i = 0; i < 7; i++) await run(final("sample-" + i, "own-script", "text ".repeat(2000)));
  const before = await readFile(join(root, "voice/adjustments.json"), "utf8");
  const result = await run({ action: "read-samples" });
  assert.equal(result.sampleTexts.length, 5); assert.equal(result.sampleTexts[0].text.length, 8000);
  assert.equal(await readFile(join(root, "voice/adjustments.json"), "utf8"), before);
  const path = join(root, "voice/raw", result.corpus[0].file);
  await rm(path); await symlink(join(root, "voice/profile.json"), path);
  await assert.rejects(run({ action: "read-samples" }), /plain file/);
});

test("historical style samples are bounded preview data, never silently converted into learning corpus", async t => {
  const { root, run } = await library(t);
  await writeFile(join(root, "voice/raw/2026-11-01 pasted-owned.md"), "Original sample ".repeat(10));
  const state = await run({ action: "read-samples" });
  assert.equal(state.corpus.length, 0); assert.equal(state.sampleTexts[0].source, "legacy-style-sample");
  assert.match(state.sampleTexts[0].text, /Original sample/);
});
