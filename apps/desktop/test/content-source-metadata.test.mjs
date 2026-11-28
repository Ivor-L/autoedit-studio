import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import test from "node:test";
import ts from "typescript";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";

const code = ts.transpileModule(readFileSync(new URL("../src/features/content-factory/sourceMetrics.ts", import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const module = { exports: {} };
new Function("require", "exports", "module", code)(() => assert.fail("metadata transformation is pure"), module.exports, module);
const { metricValue, formatMetric, publicationTime, publicationDate, sourceResults } = module.exports;

test("source metrics distinguish real zero from missing/invalid counts in both languages", () => {
  for (const value of [undefined, null, "100", NaN, Infinity, -1]) assert.equal(metricValue(value), null);
  assert.equal(metricValue(0), 0); assert.equal(metricValue(12.8), 12);
  assert.equal(formatMetric(undefined, "en"), "—"); assert.equal(formatMetric(0, "zh-CN"), "0");
  assert.match(formatMetric(15000, "zh-CN"), /1.5万/); assert.match(formatMetric(15000, "en"), /15K/);
});

test("publication date only uses valid original publication values, never collection time", () => {
  for (const value of [undefined, null, "", "yesterday", "not a date", 1735000000]) assert.equal(publicationTime(value), null);
  assert.equal(publicationTime("2026-11-25"), Date.UTC(2026, 10, 25));
  assert.equal(publicationTime("1735000000"), 1735000000000);
  assert.equal(publicationTime("1735000000000"), 1735000000000);
  assert.equal(publicationDate("2026-11-25T12:00:00Z", "en").dateTime, "2026-11-25T12:00:00.000Z");
});

test("source search and stable ordering keep unknown values last without mutating input", () => {
  const items = [
    { id: "a", title: "AI tools", body: "", author: "Alex", sourceLabel: "tools", likes: 0, collects: 9, publishedAt: null },
    { id: "b", title: "Travel", body: "AI workflow", author: "Bei", likes: 30, collects: 2, publishedAt: "2026-11-25" },
    { id: "c", title: "Planning", body: "", author: "Alex", likes: 30, collects: 4, publishedAt: "2026-11-24" },
    { id: "d", title: "Unknown", body: "", likes: undefined, publishedAt: "invalid" },
  ];
  const before = structuredClone(items);
  assert.deepEqual(sourceResults(items, " ALEX ", "recent").map(item => item.id), ["a", "c"]);
  assert.deepEqual(sourceResults(items, "ai", "recent").map(item => item.id), ["a", "b"]);
  assert.deepEqual(sourceResults(items, "", "likes").map(item => item.id), ["b", "c", "a", "d"]);
  assert.deepEqual(sourceResults(items, "", "collects").map(item => item.id), ["a", "c", "b", "d"]);
  assert.deepEqual(sourceResults(items, "", "published").map(item => item.id), ["b", "c", "a", "d"]);
  assert.deepEqual(sourceResults(items, "absent", "recent"), []); assert.deepEqual(items, before);
});

test("list/detail metadata has four visible metrics, publication semantics and a text return action", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { SourceMeta } = await ssr.load("/src/features/content-factory/SourceMeta.tsx");
  const { InspirationDetail } = await ssr.load("/src/features/content-factory/InspirationDetail.tsx");
  const { factoryText } = await ssr.load("/src/features/content-factory/text.ts");
  for (const language of ["en", "zh-CN"]) {
    const tx = factoryText(language);
    const item = { id: "sample", title: "Source", body: "Real source body", sourceType: "keyword", likes: 0, comments: 12, collects: null, publishedAt: "2026-11-25", collectedAt: "2099-01-01" };
    const html = ssr.render(createElement(SourceMeta, { item, tx }), language);
    assert.equal((html.match(/data-source-metric=/g) ?? []).length, 4);
    assert.match(html, /dateTime="2026-11-25T00:00:00.000Z"/); assert.ok(!html.includes("2099"));
    assert.match(html, /<strong>0<\/strong>/); assert.match(html, /<strong>—<\/strong>/);
    const unknown = ssr.render(createElement(SourceMeta, { item: { ...item, publishedAt: null }, tx }), language);
    assert.ok(unknown.includes(tx.publicationUnknown)); assert.ok(!unknown.includes("<time"));
    const detail = ssr.render(createElement(InspirationDetail, { item, tx, hasProject: false, onBack() {}, onUse() {}, onDelete() {} }), language);
    assert.match(detail, /cf-idea-detail-toolbar/); assert.match(detail, /data-action="idea-back"[^>]*>[\s\S]*?Back|data-action="idea-back"[^>]*>[\s\S]*?返回/);
    assert.ok(detail.includes('data-source-metadata="sample"'));
  }
});
