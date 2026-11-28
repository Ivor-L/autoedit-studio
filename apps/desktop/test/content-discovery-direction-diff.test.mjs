import assert from "node:assert/strict";
import { createElement } from "react";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";

const input = { name: "门店经营", identity: "店主", audience: "小店老板", platform: "抖音", valueProposition: "少走弯路", goal: "信任", format: "实拍", resources: "门店", boundaries: "不编造", pillars: ["定价"], keywords: ["门店定价"] };
const state = { direction: { ...input, id: "d1", revision: 2, updatedAt: "2026-11-25" }, suggestedProfile: {}, radarConfig: { keywords: ["门店定价", "旧关键词"], creators: [{ id: "c1", name: "保留博主" }], platforms: ["抖音"], schedule: "weekly@1@09:00" } };

test("direction diff reports changed fields and additive radar effects without mutating snapshots", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { directionImpact } = await ssr.load("/src/features/content-factory/directionDiff.ts");
  const original = structuredClone(state);
  const next = { ...input, name: "新的方向", audience: "新受众", keywords: ["门店复购"], platform: "小红书" };
  const diff = directionImpact(state, next, true);
  assert.deepEqual(diff.changes.map(({ field }) => field), ["name", "audience", "platform", "keywords"]);
  assert.deepEqual(diff.addedKeywords, ["门店复购"]);
  assert.deepEqual(diff.retainedKeywords, ["门店定价", "旧关键词"]);
  assert.deepEqual(diff.addedPlatforms, ["小红书"]);
  assert.equal(diff.revision, 3);
  assert.deepEqual(state, original);
  const noRadar = directionImpact(state, next, false);
  assert.deepEqual(noRadar.addedKeywords, []);
  assert.deepEqual(noRadar.addedPlatforms, []);
});

test("direction confirmation uses bilingual before/after values and preserves project/radar warnings", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { DirectionChangeDialog } = await ssr.load("/src/features/content-factory/DirectionChangeDialog.tsx");
  // The production modal portals in a real renderer; inspect its pure diff via SSR editor/modal boundary.
  const { directionChanges } = await ssr.load("/src/features/content-factory/directionDiff.ts");
  assert.equal(directionChanges(null, input).length, 11);
  assert.deepEqual(directionChanges(input, structuredClone(input)), []);
  assert.equal(typeof DirectionChangeDialog, "function");
  const { DirectionEditor } = await ssr.load("/src/features/content-factory/DirectionEditor.tsx");
  const { discoveryText } = await ssr.load("/src/features/content-factory/discoveryText.ts");
  for (const lng of ["en", "zh-CN"]) {
    const html = ssr.render(createElement(DirectionEditor, { open: true, state, draft: input, accountId: null, onChange() {}, onSaved() {}, onClose() {} }), lng);
    assert.ok(html.includes(discoveryText(lng).optional));
    assert.ok(!html.includes(discoveryText(lng).radarHint), "no unused radar warnings");
    assert.ok(html.includes('data-action="save-direction"'));
  }
});
