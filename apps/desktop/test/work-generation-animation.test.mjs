import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";

const project = { id: "work", title: "Work", presenterJobId: "presenter", presenterStatus: "processing", editJobId: "edit", editStatus: "running" };
const baseProgress = { stages: { inspiration: "done", script: "done", presenter: "running", edit: "running" }, presenterProgress: null, presenterError: null, presenterVideo: null, presenterCover: null, edit: null, finalVideo: null, thumb: null, error: null };

for (const stage of ["presenter", "edit"]) test(`${stage} step restores the shared animation in its right output plate`, async t => {
  const f = await contentFactorySsr(t);
  const { factoryText } = await f.load("/src/features/content-factory/text.ts");
  const { DEFAULT_EDIT_CHOICES } = await f.load("/src/features/autoedit/EditOptions.tsx");
  const choices = { ...DEFAULT_EDIT_CHOICES, preset: "default" };
  const module = await f.load(`/src/features/content-factory/${stage === "presenter" ? "WorkPresenterStep" : "WorkEditStep"}.tsx`);
  const component = module[stage === "presenter" ? "WorkPresenterStep" : "WorkEditStep"];
  const edit = { choices, change() {}, presets: { data: [], loading: false, error: null }, current: undefined };
  const render = (p, progress = baseProgress) => f.render(createElement(component, { project: p, script: { body: "A script" }, choices, edit, progress, tx: factoryText("en") }), "en");
  const pending = render(project);
  assert.match(pending, /work-output-panel[^]*data-generation-state="loading"/);
  assert.match(pending, /cf-generation-flow/);
  const failed = render({ ...project, presenterStatus: "failed", editStatus: "failed" }, { ...baseProgress, stages: { ...baseProgress.stages, [stage]: "failed" } });
  assert.match(failed, /data-generation-state="failed"/); assert.doesNotMatch(failed, /cf-generation-flow/);
  const idle = render({ id: "idle", title: "Idle" }, { ...baseProgress, stages: { ...baseProgress.stages, presenter: "missing", edit: "missing" } });
  assert.match(idle, /work-output-empty/); assert.doesNotMatch(idle, /cf-generation-flow/);
});

test("edit handoff animates only while authorized and stops on failure", async t => {
  const f = await contentFactorySsr(t);
  const { WorkEditStep } = await f.load("/src/features/content-factory/WorkEditStep.tsx");
  const { factoryText } = await f.load("/src/features/content-factory/text.ts");
  const { DEFAULT_EDIT_CHOICES } = await f.load("/src/features/autoedit/EditOptions.tsx");
  const choices = { ...DEFAULT_EDIT_CHOICES, preset: "default" };
  const edit = { choices, change() {}, presets: { data: [], loading: false, error: null } };
  const progress = { ...baseProgress, stages: { ...baseProgress.stages, presenter: "done", edit: "missing" } };
  const work = { id: "handoff", title: "Work", presenterJobId: "presenter", presenterStatus: "done", autoEdit: true, editChoices: choices };
  const render = project => f.render(createElement(WorkEditStep, { project, edit, progress, tx: factoryText("en") }), "en");
  assert.match(render(work), /data-generation-state="loading"/);
  const failed = render({ ...work, editHandoffError: "Engine unavailable" });
  assert.match(failed, /data-generation-state="failed"/); assert.doesNotMatch(failed, /cf-generation-flow/);
  const disarmed = render({ ...work, autoEdit: false });
  assert.match(disarmed, /work-output-empty/); assert.doesNotMatch(disarmed, /cf-generation-flow/);
});
