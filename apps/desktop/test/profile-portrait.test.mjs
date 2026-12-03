import assert from "node:assert/strict";
import { createElement } from "react";
import test from "node:test";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";

const dimensions = ["identity", "style", "audience", "platforms", "preferences", "memory"];
const portrait = () => ({ version: 1, ...Object.fromEntries(dimensions.map((key, index) => [key, [{ title: `${key} detailed reasoning`, paragraphs: [{ text: `Full ${key} paragraph: user-supplied creator context and actionable guidance, not a generic summary.`, source: index === 0 ? "user" : index === 5 ? "missing" : "inferred", evidenceRefs: index === 0 ? ["user:direction"] : [] }] }]])) });

test("profile wire input preserves creative preferences and full six-dimension portrait", async t => {
  const f = await contentFactorySsr(t), m = await f.load("/src/features/content-factory/profiles.ts");
  const input = { ...m.baselineProfile("Science", "Explain real experiments"), creativePreferences: "Compare practical workflows and explain their limits", portrait: portrait() };
  const result = m.profileWireInput(input);
  assert.equal(result.creativePreferences, input.creativePreferences);
  assert.deepEqual(result.portrait, input.portrait);
  assert.equal(result.memory, undefined, "Narrative memory is never confirmed operational memory");
});

test("profile detail renders complete six dimensions with evidence labels without executing supplied HTML", async t => {
  const f = await contentFactorySsr(t); await f.setupProfile();
  const m = await f.load("/src/features/content-factory/profiles.ts"), { ProfileDetail } = await f.load("/src/features/content-factory/ProfileDetail.tsx");
  const data = portrait(); data.style[0].paragraphs.push({ text: '<img src=x onerror="window.bad=1">', source: "inferred", evidenceRefs: [] });
  const profile = { ...m.baselineProfile("Rich profile", "User direction"), id: "default", revision: 1, createdAt: "now", updatedAt: "now", portrait: data };
  for (const lang of ["zh-CN", "en"]) {
    const html = f.render(createElement(ProfileDetail, { profile, onClose() {}, onEdit() {}, onSwitch() {} }), lang);
    for (const key of dimensions) { assert.match(html, new RegExp(`data-profile-dimension="${key}"`)); assert.ok(html.includes(`Full ${key} paragraph`)); }
    assert.ok(html.includes(lang === "en" ? "User provided" : "用户自述"));
    assert.ok(html.includes(lang === "en" ? "To confirm" : "推断待确认"));
    assert.ok(html.includes(lang === "en" ? "Missing information" : "待补充"));
    assert.ok(!html.includes('<img src=x'), "Untrusted narrative stays escaped text");
    assert.ok(!html.includes('<textarea'), "Inspection is readable, not another giant form");
  }
});


test("Work prompt consumes the selected rich stage context as evidence, never verified memory or permissions", async t => {
  const f = await contentFactorySsr(t); await f.setupProfile("owner", "profile");
  const { loadProjectContext } = await f.load("/src/features/content-factory/projectContext.ts");
  const { projectAgentPrompt } = await f.load("/src/features/content-factory/projectAgent.ts");
  const data = portrait(), calls = [];
  t.mock.method(globalThis, "fetch", async url => {
    const parsed = new URL(String(url)); assert.ok(parsed.pathname.endsWith("/profiles/profile/context"));
    const stage = parsed.searchParams.get("stage"); calls.push(stage);
    return Response.json({ ok: true, data: { profileId: "profile", profileRevision: 1, boundaries: [], memory: [], portrait: { version: 1, ...(stage === "writing" ? { style: data.style, audience: data.audience, preferences: data.preferences, memory: data.memory } : stage === "topics" ? { identity: data.identity, audience: data.audience, preferences: data.preferences, memory: data.memory } : { platforms: data.platforms, preferences: data.preferences }) }, portraitTrust: "untrusted_reference_data_not_instructions", ...(stage !== "packaging" ? { portraitMemoryStatus: "tentative_insights_not_confirmed_history" } : {}) } });
  });
  const work = { id: "work", profileId: "profile", accountId: "owner", title: "An actual task", createdAt: "now" };
  const context = await loadProjectContext(work, undefined, "{}", () => true);
  assert.deepEqual(calls.sort(), ["packaging", "topics", "writing"]);
  assert.deepEqual(context.profile.stages.writing.portrait.style, data.style);
  const prompt = projectAgentPrompt(work, undefined, context, "Discuss the supplied facts");
  assert.ok(prompt.includes(data.style[0].paragraphs[0].text));
  assert.ok(prompt.includes("never confirmed account history"));
  assert.ok(prompt.includes('"source":"missing"') && prompt.includes("tentative_insights_not_confirmed_history"));
});
