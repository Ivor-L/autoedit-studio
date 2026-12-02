import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { register } from "node:module";
import test from "node:test";
register(new URL("./helpers/ts-import-hooks.mjs", import.meta.url));
const { runStyleLearning, readStyleLearning } = await import(process.env.STYLE_RESILIENCE_MAIN_MODULE ?? "../electron/main/nexcut-style-learning.ts");
const { createLocalStyle, readLocalStyle } = await import("../electron/main/nexcut-local.ts");
const { WRITING_DNA_FIELDS, activeStyleAdjustments } = await import("@pi-desktop/shared");
const clock = new Date("2026-12-01T12:00:00Z"), at = clock.toISOString();
const profile = Object.fromEntries(WRITING_DNA_FIELDS.map(key => [key, `${key} original`]));
const revised = { ...profile, languageDna: "Revised language" };
const adjustment = (id, extra = {}) => ({ id, rule: `Rule ${id}`, kind: "tone", source: "style-chat", stage: "kept", scope: "all",
  evidence: [{ refId: "work", platform: "web", at }], createdAt: at, updatedAt: at, ...extra });
const propose = rule => ({ action: "propose-adjustment", input: { rule, kind: "tone", source: "style-chat", scope: "all", refId: "work", platform: "web" } });
const final = projectId => ({ action: "record-final", input: { projectId, platform: "web", source: "own-script", title: projectId, text: `Owned ${projectId} `.repeat(40) } });
const dna = corpusIds => ({ action: "propose-dna", input: { profile: revised, summary: "Updated", corpusIds, conflicts: [] } });
async function library(t) {
  const root = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? "/tmp", "style-resilience-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await createLocalStyle(root, "voice");
  await writeFile(join(root, "voice/profile.json"), JSON.stringify({ profile, summary: "Original", updatedAt: at }));
  const dir = join(root, "voice"), path = join(dir, "adjustments.json");
  return { root, dir, path, run: (command, name = "voice") => runStyleLearning(root, name, command, clock) };
}

test("P2.5 one damaged persisted adjustment cannot hide valid rules, samples or subsequent learning", async t => {
  const { dir, path, run } = await library(t);
  const state = JSON.parse(JSON.stringify(await run(final("owned"))));
  const first = adjustment("first", { scope: { profileId: "profile-a" }, extension: { preserved: true } });
  const last = adjustment("last", { stage: "observed", example: { before: "", after: "Short sentences" } });
  const compatibility = { ...state, adjustments: [first, null, last], extension: { preserve: "opaque state" } };
  const bytes = JSON.stringify(compatibility); await writeFile(path, bytes);
  assert.deepEqual((await readStyleLearning(dir)).adjustments, [first, last]);
  const read = await run({ action: "read" });
  assert.deepEqual(read, { ...compatibility, adjustments: [first, last] });
  assert.deepEqual(activeStyleAdjustments(read, "profile-a").map(item => item.id), ["first"]);
  assert.deepEqual(activeStyleAdjustments(read, "profile-b"), []);
  assert.match((await run({ action: "read-samples" })).sampleTexts[0].text, /Owned owned/);
  assert.equal(await readFile(path, "utf8"), bytes, "reads must not rewrite damaged data");
  const stopped = run({ action: "set-adjustment", id: "first", stage: "stopped", confirmed: true });
  const pending = run(propose("New observed rule"));
  const queuedRead = readStyleLearning(dir);
  assert.ok(stopped instanceof Promise && pending instanceof Promise);
  assert.equal((await stopped).adjustments[0].stage, "stopped");
  const updated = await pending;
  assert.deepEqual(await queuedRead, JSON.parse(JSON.stringify(updated)));
  assert.deepEqual(updated.adjustments.map(item => item.id).slice(0, 2), ["first", "last"]);
  assert.equal(updated.adjustments.length, 3);
  assert.deepEqual(updated.corpus, state.corpus);
  assert.deepEqual(updated.extension, compatibility.extension);
  assert.deepEqual(updated.adjustments[0].extension, first.extension);
  assert.deepEqual(JSON.parse(await readFile(path, "utf8")), JSON.parse(JSON.stringify(updated)));
  assert.deepEqual((await readdir(dir)).filter(file => file.endsWith(".tmp")), []);
});

test("P2.5 rejects each invalid adjustment as a whole, preserving valid neighbors without repairing bad fields", async t => {
  const { path, run } = await library(t);
  const base = await run({ action: "read" });
  const good = adjustment("good");
  const bad = [null, [], "broken", {}, ...[
    { id: "" }, { rule: " " }, { rule: "x".repeat(1001) }, { kind: "unknown" }, { stage: "approved" }, { source: "ai" },
    { scope: { profileId: "" } }, { createdAt: 5 }, { updatedAt: null }, { evidence: {} }, { evidence: [null] },
    { evidence: [{ refId: "", platform: "web", at }] }, { evidence: [{ refId: "work", platform: 5, at }] },
    { evidence: [{ refId: "work", platform: "web", at: "" }] }, { example: { before: "valid", after: 5 } },
  ].map(extra => adjustment("bad", extra))];
  for (const item of bad) {
    const bytes = JSON.stringify({ ...base, adjustments: [good, item, adjustment("after")] }); await writeFile(path, bytes);
    assert.deepEqual((await run({ action: "read" })).adjustments, [good, adjustment("after")]);
    assert.equal(await readFile(path, "utf8"), bytes);
  }
  await writeFile(path, JSON.stringify({ ...base, adjustments: bad }));
  assert.deepEqual((await run({ action: "read" })).adjustments, []);
  assert.equal((await run(propose("Recovered after all bad entries"))).adjustments.length, 1);
});

test("P2.5 a mixed known/unknown DNA proposal survives multi-style collection and never distills unknown IDs", async t => {
  const { root, dir, path, run } = await library(t);
  await createLocalStyle(root, "other");
  await run(final("one")); const state = await run(final("two"));
  const known = state.corpus.map(item => item.id);
  const foreign = (await run(final("foreign"), "other")).corpus[0].id;
  const proposals = await Promise.all([run(dna(["unknown", known[0], foreign, known[1], "unknown"])), run(dna([foreign]), "other")]);
  const candidate = proposals[0].candidate;
  assert.deepEqual(candidate.corpusIds, known);
  assert.deepEqual(proposals[0].distilledCorpusIds, []);
  assert.deepEqual(proposals[1].candidate.corpusIds, [foreign]);
  assert.deepEqual(JSON.parse(await readFile(path, "utf8")).candidate, candidate);
  assert.deepEqual((await readLocalStyle(root, "voice")).profile, profile, "a proposal must not adopt itself");
  await assert.rejects(run({ action: "adopt-dna", id: candidate.id }), /Confirmation/);
  const adopted = await run({ action: "adopt-dna", id: candidate.id, confirmed: true });
  assert.deepEqual(adopted.distilledCorpusIds, known);
  assert.equal(adopted.candidate, null); assert.equal(adopted.versions.length, 1);
  assert.deepEqual((await readLocalStyle(root, "voice")).profile, revised);
  assert.deepEqual((await readStyleLearning(dir)).distilledCorpusIds, known);
  const unknownOnly = await run(dna(["unknown-only", foreign]));
  assert.deepEqual(unknownOnly.candidate.corpusIds, []);
  assert.deepEqual((await run({ action: "adopt-dna", id: unknownOnly.candidate.id, confirmed: true })).distilledCorpusIds, known);
});

test("P2.5 adopting a restored candidate cannot mark unrecognized corpus IDs distilled", async t => {
  const { path, run } = await library(t);
  const state = await run(final("owned")), known = state.corpus[0].id;
  const proposed = await run(dna([known]));
  await writeFile(path, JSON.stringify({ ...proposed, candidate: { ...proposed.candidate, corpusIds: [known, "unknown-restored"] } }));
  const adopted = await run({ action: "adopt-dna", id: proposed.candidate.id, confirmed: true });
  assert.deepEqual(adopted.distilledCorpusIds, [known]);
});

test("P2.5 only unknown well-formed IDs are skipped; malformed DNA commands still reject without writing", async t => {
  const { path, run } = await library(t);
  await run(final("owned")); const bytes = await readFile(path, "utf8");
  for (const command of [dna([null]), dna([5]), dna([""]), dna(["x".repeat(101)]), dna({}), dna(Array(10001).fill("unknown")),
    { ...dna(["unknown"]), input: { ...dna(["unknown"]).input, profile: {} } },
    { ...dna(["unknown"]), input: { ...dna(["unknown"]).input, conflicts: [null] } }]) {
    await assert.rejects(run(command)); assert.equal(await readFile(path, "utf8"), bytes);
  }
});

test("P2.5 recovery does not hide malformed JSON, versions, arrays or corruption in other learning fields", async t => {
  const { path, run } = await library(t);
  const base = await run(final("owned"));
  const damaged = ["{broken", "[]", "true", JSON.stringify({ ...base, version: 2 })];
  for (const field of ["adjustments", "corpus", "editSignals", "acknowledgedProjects", "distilledCorpusIds", "versions"]) {
    for (const value of [null, {}, Array(10001).fill(null)]) damaged.push(JSON.stringify({ ...base, [field]: value }));
  }
  for (const extra of [{ corpus: [{ ...base.corpus[0], file: "../escape.md" }] }, { editSignals: [null] }, { acknowledgedProjects: [null] },
    { distilledCorpusIds: [null] }, { versions: [null] }, { candidate: { id: "candidate" } }, { lastDistilledAt: 5 },
    { sessionId: "missing-bindings" }, { redistillation: { status: "submitted" } }, { editAnalyses: [null] }]) {
    damaged.push(JSON.stringify({ ...base, adjustments: [null, adjustment("good")], ...extra }));
  }
  for (const bytes of damaged) {
    await writeFile(path, bytes);
    await assert.rejects(run(propose("Must not persist")));
    assert.equal(await readFile(path, "utf8"), bytes);
  }
  await writeFile(path, JSON.stringify(base));
  assert.equal((await run(propose("Queue recovered"))).adjustments.length, 1);
});

test("P2.5 preserves strict P2.4 pickSignals validation even beside a bad adjustment", async t => {
  const { path, run } = await library(t);
  const base = await run(final("owned"));
  const pick = { id: "pick-" + "a".repeat(64), projectId: "work", platform: "web", source: "pick", at,
    chosen: { title: "", text: "Chosen text" }, rejected: { title: "Original", text: "Original text" } };
  const invalid = [null, {}, [null], Array(11).fill(pick), ...[
    { id: "../escape" }, { source: "ai" }, { projectId: "" }, { platform: 5 }, { at: "" },
    { chosen: null }, { chosen: { title: "Chosen", text: "" } }, { rejected: { title: 5, text: "Rejected" } },
  ].map(extra => [{ ...pick, ...extra }])];
  for (const pickSignals of invalid) {
    const bytes = JSON.stringify({ ...base, adjustments: [null, adjustment("good")], pickSignals }); await writeFile(path, bytes);
    await assert.rejects(run({ action: "read" }));
    await assert.rejects(run(propose("Must not sanitize picks")));
    assert.equal(await readFile(path, "utf8"), bytes);
  }
  await writeFile(path, JSON.stringify({ ...base, adjustments: [null, adjustment("good")], pickSignals: [pick] }));
  assert.deepEqual((await run(propose("Picks retained"))).pickSignals, [pick]);
});
