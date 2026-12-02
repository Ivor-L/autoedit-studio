import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";

const preset = (id, rate, font, color) => ({ id, title: id, summary: "", tags: [], rhythm: { changesPerMinute: rate }, jianying: { captionFont: font },
  caption: { value: { font, color, stroke: { width: 2 } } } });

test("Recorded-video root handoff: one no-paid project, empty script, profile ownership and stale admission rejection", async t => {
  const f = await contentFactorySsr(t);
  const scope = await f.load("/src/features/content-factory/profileScope.ts");
  const service = await f.load("/src/features/content-factory/WorkVideoHandoff.ts");
  await f.store.ensureFactoryLoaded();
  f.store.resetFactoryForTests({ version: 1, projects: [], scripts: [] });
  scope.setProfileScope("account", "profile", "profile");
  f.api.nexcutAccountStatus = async () => ({ loggedIn: true, user: { id: "account" } });
  t.mock.method(globalThis, "fetch", async () => { throw new Error("No model or network generation is permitted"); });
  const input = { upload: "assets/uploads/mine.mp4", filename: "my recording.mp4", scope: scope.profileScope() };
  const [one, two] = await Promise.all([service.handoffIterationRecording(input), service.handoffIterationRecording(input)]);
  assert.equal(one, two); assert.equal(f.store.currentFactory().projects.length, 1);
  const project = f.store.currentFactory().projects[0];
  assert.equal(project.title, "my recording"); assert.equal(project.activeStage, "presenter"); assert.equal(project.autoEdit, false);
  assert.equal(project.editChoices, undefined); assert.equal(project.recordedVideo.upload, input.upload);
  assert.equal(project.accountId, "account"); assert.equal(project.profileId, "profile");
  assert.equal(f.store.currentFactory().scripts[0].body, "", "filename is not a script");
  assert.equal(f.snapshot().focus.projectId, one);
  assert.equal(await service.handoffIterationRecording(input), one, "existing upload is restart-deduplicated");
  for (const bad of ["../outside", "assets/uploads/../secret.mp4", "assets/uploads/%2e%2e/a", "https://evil.invalid/v", "assets/uploads/a?b"]) assert.equal(service.validRecordingUpload(bad), false);
  scope.setProfileScope("account", "other", "profile");
  assert.throws(() => service.handoffIterationRecording(input), error => error.name === "AbortError");
  let release;
  f.api.nexcutAccountStatus = () => new Promise(resolve => { release = resolve; });
  const lateInput = { ...input, upload: "assets/uploads/late.mp4", scope: scope.profileScope() };
  const pending = service.handoffIterationRecording(lateInput);
  await new Promise(resolve => setImmediate(resolve));
  scope.setProfileScope("account", "third", "profile"); release({ loggedIn: true, user: { id: "account" } });
  await assert.rejects(pending, error => error.name === "AbortError");
  assert.equal(f.store.currentFactory().projects.length, 1);
});

test("Visual prefill selects supported existing presets only; explicit edits and topic-only mode win", async t => {
  const f = await contentFactorySsr(t);
  const service = await f.load("/src/features/content-factory/WorkReferenceEdit.ts");
  const presets = [preset("slow-serif", 5, "宋体", "#ffffff"), preset("fast-sans", 30, "黑体", "#ffff00"), preset("unknown", undefined, "", "")];
  const visual = { avgShotSec: 2, cuts: 12, subtitleStyle: "黄色黑体描边", notes: [] };
  const result = service.referenceEditSuggestion(visual, "structure", presets, { preset: "slow-serif" });
  assert.deepEqual(result.patch, { preset: "fast-sans" }); assert.deepEqual(result.matched, ["rhythm", "subtitle"]);
  assert.equal(result.changesPerMinute, 30); assert.deepEqual(result.unsupported, []);
  assert.deepEqual(service.referenceEditSuggestion(visual, "close", presets, {}, ["preset"]).patch, {});
  assert.deepEqual(service.referenceEditSuggestion(visual, "topic", presets, {}).patch, {});
  const unsupported = service.referenceEditSuggestion({ ...visual, subtitleStyle: "purple rotating captions", avgShotSec: 0.1 }, "structure", presets, {});
  assert.deepEqual(unsupported.patch, {}); assert.deepEqual(unsupported.unsupported, ["rhythm", "subtitle"]);
  await f.store.ensureFactoryLoaded();
  const choices = { preset: null, trim: "pauses", output: "video", materials: "none", materialsFolder: "", hook: "none", bgm: "none" };
  f.store.resetFactoryForTests({ version: 1, projects: [{ id: "p", title: "p", createdAt: "now", reference: { inspirationId: "ref", mode: "structure" }, editSetup: choices }], scripts: [] });
  const inspiration = { id: "ref", breakdownStatus: "ready", breakdown: { visual } };
  service.applyReferenceEditPrefill("p", inspiration, presets);
  assert.equal(f.store.currentFactory().projects[0].editSetup.preset, "fast-sans");
  assert.equal(f.store.currentFactory().projects[0].editSetup.trim, "pauses");
  assert.equal(f.store.currentFactory().projects[0].editChoices, undefined, "prefill never arms automatic paid editing");
  f.store.patchProject("p", { editSetup: { ...choices, preset: "user-chosen" } });
  service.applyReferenceEditPrefill("p", inspiration, presets);
  assert.equal(f.store.currentFactory().projects[0].editSetup.preset, "user-chosen", "explicit setup is never overwritten");
});

test("Paragraph correspondence validates exact indexes and snapshot; proportional fallback is explicitly not semantic proof", async t => {
  const f = await contentFactorySsr(t);
  const model = await f.load("/src/features/content-factory/WorkSegmentMappings.ts");
  const { WorkReferenceCorrespondence } = await f.load("/src/features/content-factory/WorkReferenceCorrespondence.tsx");
  const script = "First paragraph.\n\nSecond paragraph.", segments = [{ role: "Hook", summary: "Show result", start: 0, end: 3 }, { role: "Evidence", summary: "Explain evidence", start: 3, end: 12 }];
  const mappings = [{ paragraphIndex: 0, referenceSegmentIndex: 0, reason: "Result first" }, { paragraphIndex: 1, referenceSegmentIndex: 1, reason: "Evidence next" }];
  assert.deepEqual(model.parseScriptSegmentMappings(mappings, { script, segments }), mappings);
  for (const bad of [[...mappings, mappings[0]], [{ ...mappings[0], paragraphIndex: 2 }], [{ ...mappings[0], referenceSegmentIndex: 2 }], [{ ...mappings[0], reason: "" }], [{ ...mappings[0], tool: "execute" }]]) assert.equal(model.parseScriptSegmentMappings(bad, { script, segments }), null);
  const guide = model.proportionalScriptMappings({ script, segments });
  assert.equal(guide.length, 2); assert.equal(guide[0].reason, "proportional-structure-guide");
  const output = model.createWorkCorrespondenceOutput(script, "ref", segments, mappings);
  const html = f.render(createElement(WorkReferenceCorrespondence, { script, segments, referenceId: "ref", output }), "en");
  assert.ok(html.includes("Result first") && html.includes("Evidence next") && html.includes("not factual or semantic verification"));
  const refChanged = f.render(createElement(WorkReferenceCorrespondence, { script, segments: [{ ...segments[0], summary: "Changed breakdown" }, segments[1]], referenceId: "ref", output }), "en");
  assert.ok(refChanged.includes("old correspondence no longer applies") && !refChanged.includes("Result first"));
  const stale = f.render(createElement(WorkReferenceCorrespondence, { script: script + " changed", segments, referenceId: "ref", output }), "en");
  assert.ok(stale.includes("old correspondence no longer applies")); assert.ok(!stale.includes("Result first"));
});
