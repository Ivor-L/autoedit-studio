import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../src/features/content-factory/radarModel.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
const module = { exports: {} };
new Function("require", "exports", "module", outputText)(() => assert.fail("the radar model is pure"), module.exports, module);
const { appendCreator, creatorTarget, matchesRadarTarget, radarConfig, radarTargetIdeas, splitKeywords } = module.exports;
const config = { keywords: ["口播"], creators: [{ id: "c1", name: "老王", platform: "抖音", accountRef: "sec-123", enabled: false }], platforms: ["抖音"], schedule: "weekly@0@09:00" };

test("radar saves retain creator identity, account reference, platform and disabled state", () => {
  const result = radarConfig(config);
  assert.deepEqual(result, config);
  assert.notEqual(result.creators[0], config.creators[0]);
  const appended = appendCreator(config, { id: "c2", name: "老李", platform: "小红书", accountRef: "https://xhslink.com/profile", enabled: true });
  assert.deepEqual(appended.creators[0], config.creators[0]);
  assert.equal(appended.creators.length, 2);
  assert.equal(appendCreator(appended, { id: "duplicate", name: "renamed", platform: "小红书", accountRef: "https://xhslink.com/profile" }).creators.length, 2);
});

test("legacy creator rows get stable bounded identities and supported platform wire names", () => {
  const legacy = { ...config, creators: [{ name: "很长的名字".repeat(20) }], platforms: ["douyin", "抖音", "xhs"] };
  const first = radarConfig(legacy);
  assert.deepEqual(first.platforms, ["抖音", "小红书"]);
  assert.equal(first.creators[0].platform, "抖音");
  assert.equal(first.creators[0].accountRef, legacy.creators[0].name);
  assert.ok(first.creators[0].id.length <= 128);
  assert.equal(radarConfig(legacy).creators[0].id, first.creators[0].id);
  assert.deepEqual(radarConfig(first), first);
});

test("keyword input splits newlines and both comma styles, deduplicating without changing existing words", () => {
  assert.deepEqual(splitKeywords(" 口播，开头\n口播, AI \r\n\n"), ["口播", "开头", "AI"]);
  assert.deepEqual(splitKeywords("  ,，\n"), []);
});

test("card counts and drill-down match exact backend source attribution, not title/author guesses", () => {
  const items = [
    { id: "k", sourceType: "keyword", sourceLabel: "口播", title: "无关标题", platform: "小红书" },
    { id: "c", sourceType: "creator", sourceLabel: "老王", platform: "douyin", author: "账号改名了" },
    { id: "other-platform", sourceType: "creator", sourceLabel: "老王", platform: "小红书" },
    { id: "manual", sourceType: "text", sourceLabel: "口播", title: "老王", author: "老王" },
    { id: "title-only", sourceType: "keyword", sourceLabel: "财经", title: "口播", platform: "抖音" },
  ];
  const keyword = { kind: "keyword", label: "口播" };
  const creator = creatorTarget(config.creators[0]);
  assert.deepEqual(radarTargetIdeas(items, keyword).map((item) => item.id), ["k"]);
  assert.deepEqual(radarTargetIdeas(items, creator).map((item) => item.id), ["c"]);
  assert.equal(matchesRadarTarget(items[3], creator), false);
  assert.equal(matchesRadarTarget({ sourceType: "creator", platform: "抖音" }, creator), false);
  assert.deepEqual(radarTargetIdeas([], keyword), []);
});


test("optional follower metadata survives configuration edits, including real zero", () => {
  for (const followerCount of [0, 12800]) {
    const initial = { ...config, creators: [{ ...config.creators[0], followerCount }] };
    assert.equal(radarConfig(initial).creators[0].followerCount, followerCount);
    const next = appendCreator(initial, { name: "New", id: "new", platform: "小红书", accountRef: "new" });
    assert.equal(next.creators[0].followerCount, followerCount);
  }
  for (const followerCount of [null, -1, NaN, "120"]) assert.equal(radarConfig({ ...config, creators: [{ ...config.creators[0], followerCount }] }).creators[0].followerCount, undefined);
});
