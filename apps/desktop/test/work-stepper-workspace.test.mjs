import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";

const project = () => ({ id: "p", title: "Our idea", topic: "A concrete topic", createdAt: "now", scriptId: "s" });
const draft = () => ({ id: "s", title: "Draft", body: "", updatedAt: "now", projectId: "p" });
const block = (tag, value) => "```" + tag + "\n" + JSON.stringify(value) + "\n```";

test("Work user path: deliberate start, topic edits, one adopted draft, stage relay, skips, local publication and restart", async t => {
  const f = await contentFactorySsr(t);
  const model = await f.load("/src/features/content-factory/WorkModel.ts");
  const agent = await f.load("/src/features/content-factory/projectAgent.ts");
  const { applyWriteAnswer } = await f.load("/src/features/content-factory/writeRun.ts");
  const { WorkStepper } = await f.load("/src/features/content-factory/WorkStepper.tsx");
  const { validPublicationUrl } = await f.load("/src/features/content-factory/WorkPublishStep.tsx");
  await f.store.ensureFactoryLoaded();
  f.store.resetFactoryForTests({ version: 1, projects: [project()], scripts: [draft()] });
  let p = f.store.currentFactory().projects[0];
  assert.equal(model.shouldStartWorkWriting(p, draft()), false, "opening alone sends nothing");
  assert.equal(model.nextWorkStage(p, draft()), "script");
  assert.equal(model.workTopic({ ...p, topic: undefined, inspirationId: "someone-elses", inspirationTitle: "Their title" }).title, "", "reference title is never our topic");
  model.updateWorkTopic("p", { angle: "Explain costs", audience: "Parents", anchor: "[your figure]" });
  model.requestWorkWriting("p");
  p = f.store.currentFactory().projects[0];
  assert.equal(model.shouldStartWorkWriting(p, draft()), true);
  const id = agent.beginWriteRequest("p", { durationSeconds: 10, requirement: "", platforms: ["抖音"] });
  assert.equal(model.shouldStartWorkWriting(f.store.currentFactory().projects[0], draft()), false);
  const progress = agent.parseWriteProgress(block("nexcut-progress", { requestId: id, step: 1, status: "waiting", question: "Which experience?", summary: "Proceeding with a placeholder" }), id);
  assert.equal(progress.status, "waiting");
  f.store.patchProject("p", { writeRequest: { ...f.store.currentFactory().projects[0].writeRequest, question: progress.question } });
  assert.equal(model.workStageStatus(f.store.currentFactory().projects[0]).topic, "waiting");
  assert.equal(agent.parseWriteProgress(block("nexcut-progress", { requestId: "old", step: 1, status: "waiting", summary: "Wrong run" }), id), null);
  const answer = { title: "Chosen", script: "你今天可以先算一下，再决定要不要买。".repeat(3), angle: "Explain costs", summary: "One useful judgement", opening: "你先算一下。", altAngles: ["Compare alternatives", "Avoid a common trap"], steps: [{ stage: "script", status: "done", summary: "Body" }] };
  const message = { id: "answer", role: "assistant", status: "complete", content: block("nexcut-script", { ...answer, requestId: id }) };
  const parsed = agent.parseProjectAgentRevision(message, "session", false);
  assert.equal(parsed.requestId, id); assert.deepEqual(parsed.altAngles, answer.altAngles);
  assert.equal(agent.parseProjectAgentRevision({ ...message, status: "streaming" }, "session", true), null);
  const publish = { platforms: [{ platform: "小红书", titles: ["一", "二", "三"], covers: ["算清再买"], openings: [answer.opening] }, { platform: "抖音", titles: ["四", "五"], covers: [], openings: [] }] };
  let state = applyWriteAnswer(f.store.currentFactory(), "p", parsed, publish, { ok: true, chars: 50, issues: [] }, "t1");
  assert.equal(state.scripts[0].body, answer.script);
  assert.equal(state.scripts[0].versions.length, 1);
  assert.deepEqual(state.scripts[0].titles, ["一", "二", "三", "四"]);
  assert.equal(state.projects[0].steps.find(s => s.stage === "script").status, "done");
  assert.equal(state.projects[0].steps.some(s => s.stage === "cover"), false, "text writing does not claim a generated image");
  assert.deepEqual(state.projects[0].writeDetails.altAngles, answer.altAngles);
  assert.equal(state.projects[0].writeRequest, undefined);
  f.store.resetFactoryForTests(state);
  model.updateWorkTopic("p", { angle: "Different angle" });
  assert.equal(f.store.currentFactory().scripts[0].body, answer.script, "topic edit never overwrites selected script");
  assert.equal(f.store.currentFactory().projects[0].topicChanged, true);
  f.store.patchProject("p", { scriptSkipped: true, presenterMode: "recorded", recordedVideo: { upload: "assets/uploads/a.mp4", name: "a.mp4", accountId: "a" }, editSkipped: true, coverSkipped: true,
    publishRecords: [{ id: "pub", platform: "抖音", url: "https://example.com/video", publishedAt: "t2" }] });
  state = f.store.currentFactory();
  const restored = f.store.normalizeFactory(JSON.parse(JSON.stringify(state)));
  assert.equal(restored.projects[0].topicBrief.angle, "Different angle", "editable local topic survives persistence");
  assert.equal(restored.projects[0].reference, undefined);
  const states = model.workStageStatus(restored.projects[0], restored.scripts[0]);
  assert.equal(states.presenter, "done"); assert.equal(states.edit, "done"); assert.equal(states.cover, "done"); assert.equal(states.publish, "done");
  const html = f.render(createElement(WorkStepper, { project: restored.projects[0], script: restored.scripts[0], active: "publish", onChange() {} }), "en");
  assert.equal((html.match(/data-work-stage=/g) ?? []).length, 4);
  assert.match(html, /aria-current="step"/); assert.doesNotMatch(html, /data-work-stage="(?:cover|publish)"/);
  for (const bad of ["javascript:alert(1)", "file:///a", "https://user:secret@example.com", "not-a-link"]) assert.equal(validPublicationUrl(bad), false);
  assert.equal(validPublicationUrl(""), true); assert.equal(validPublicationUrl("https://example.com/v"), true);
  assert.equal(model.dockWidth(50), 300); assert.equal(model.dockWidth(2000), 720);
});

test("Recording intake: quoted edit guards account and never passes director storyboards off as a recording transcript", async t => {
  const f = await contentFactorySsr(t);
  const media = await f.load("/src/features/content-factory/WorkMedia.ts");
  await f.store.ensureFactoryLoaded();
  f.store.resetFactoryForTests({ version: 1, projects: [{ ...project(), recordedVideo: { upload: "assets/uploads/my.mp4", name: "my.mp4", accountId: "account" } }], scripts: [draft()] });
  f.api.nexcutAccountStatus = async () => ({ loggedIn: true, user: { id: "account" } });
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, init = {}) => {
    calls.push([String(url), init]);
    if (String(url).endsWith("/api/jobs")) return new Response(JSON.stringify({ id: "job", status: "queued" }), { status: 200 });
    throw new Error("Unexpected network " + url);
  });
  const choices = { preset: "serif", materials: "none", materialsFolder: "", trim: "full", output: "video", bgm: "none", hook: "none" };
  await assert.rejects(media.editWorkRecording("p", choices, "other", () => true), /expired/);
  assert.equal(calls.length, 0);
  await media.editWorkRecording("p", choices, "account", () => true);
  assert.equal(calls.length, 1);
  assert.equal(JSON.parse(calls[0][1].body).upload, "assets/uploads/my.mp4");
  assert.equal(f.store.currentFactory().projects[0].recordedVideo.transcriptJobId, undefined);
  const stable = f.store.currentFactory();
  assert.equal(calls.length, 1, "no undocumented endpoint or private file read");
  assert.equal(f.store.currentFactory().scripts[0].body, "");
  assert.equal(media.applyRecordedTranscript(stable, "p", "job", "Director storyboard", "t"), stable);
  const awaiting = { ...stable, projects: [{ ...stable.projects[0], recordedVideo: { ...stable.projects[0].recordedVideo, transcriptJobId: "job", scriptAtSubmit: "" } }] };
  const provenance = { kind: "asr", upload: "assets/uploads/my.mp4", jobId: "job" };
  const concurrent = { ...awaiting, scripts: [{ ...stable.scripts[0], body: "User edited meanwhile" }] };
  const kept = media.applyRecordedTranscript(concurrent, "p", "job", "Actual ASR body", "t", provenance);
  assert.equal(kept.scripts[0].body, "User edited meanwhile");
  assert.equal(kept.scripts[0].versions.at(-1).script, "Actual ASR body");
  assert.equal(media.applyRecordedTranscript(awaiting, "p", "job", "Wrong source", "t", { ...provenance, upload: "assets/uploads/other.mp4" }), awaiting);
});


test("Cover workspace exports actual candidate pixels at both platform sizes and overlays chosen words without a model call", async t => {
  const f = await contentFactorySsr(t);
  const { downloadWorkCover } = await f.load("/src/features/content-factory/WorkCoverStep.tsx");
  const originalDocument = globalThis.document, originalBitmap = globalThis.createImageBitmap, originalStyle = globalThis.getComputedStyle;
  t.after(() => { if (originalDocument === undefined) delete globalThis.document; else globalThis.document = originalDocument; if (originalBitmap === undefined) delete globalThis.createImageBitmap; else globalThis.createImageBitmap = originalBitmap; if (originalStyle === undefined) delete globalThis.getComputedStyle; else globalThis.getComputedStyle = originalStyle; });
  const requests = [], drawn = [], texts = [], exports = [], files = [];
  const context = { drawImage: (...args) => drawn.push(args), strokeText() {}, fillText: text => texts.push(text) };
  globalThis.document = { documentElement: {}, createElement: tag => {
    if (tag === "canvas") { const canvas = { width: 0, height: 0, getContext: () => context, toBlob: done => { exports.push([canvas.width, canvas.height]); done(new Blob(["actual mock pixels"])); } }; return canvas; }
    const link = { click() { files.push(link.download); } }; return link;
  } };
  globalThis.getComputedStyle = () => ({ getPropertyValue: () => "CanvasText" });
  let closed = 0;
  globalThis.createImageBitmap = async blob => { assert.ok(blob.size); return { width: 1920, height: 1080, close: () => closed++ }; };
  t.mock.method(globalThis, "fetch", async (url, init) => { requests.push([url, init]); return new Response(new Blob(["candidate pixels"])); });
  await downloadWorkCover("http://127.0.0.1:47321/files/productions/j/frame.jpg", "First\nSecond", "3x4", "work");
  await downloadWorkCover("http://127.0.0.1:47321/files/productions/j/frame.jpg", "Third", "9x16", "work");
  assert.deepEqual(exports, [[1080, 1440], [1080, 1920]]);
  assert.deepEqual(texts, ["First", "Second", "Third"]);
  assert.deepEqual(files, ["work-3x4.png", "work-9x16.png"]);
  assert.equal(drawn.length, 2); assert.equal(closed, 2);
  assert.equal(requests.length, 2); assert.ok(requests.every(([, init]) => !init), "only candidate image reads, never a paid POST");
});

test("Script workspace keeps optional settings discoverable, body primary, and empty actions disabled in both locales", async t => {
  const f = await contentFactorySsr(t);
  const { ScriptEditor } = await f.load("/src/features/content-factory/ScriptEditor.tsx");
  const { factoryText } = await f.load("/src/features/content-factory/text.ts");
  for (const locale of ["en", "zh-CN"]) {
    const html = f.render(createElement(ScriptEditor, { draft: { ...draft(), creationBrief: "Keep the example concrete", styleName: "Demo concise" }, styleNames: ["Demo concise"], tx: factoryText(locale), duration: 120, onAction() {} }), locale);
    assert.match(html, /panel-card work-input-panel/);
    assert.match(html, /panel-card work-output-panel/);
    assert.match(html, /class="work-writing-settings" data-writing-settings="true"/);
    assert.match(html, /Demo concise.*120/s);
    assert.match(html, /class="work-script-sheet" data-empty="true"/);
    assert.match(html, /data-action="project-quick-review"[^>]*disabled=""/);
    assert.match(html, /data-action="project-quick-speak"[^>]*disabled=""/);
    assert.doesNotMatch(html, /data-action="project-quick-publish"/, "Cover/publication tools are temporarily hidden");
    assert.ok(html.indexOf("work-script-sheet") < html.indexOf("project-quick-review"), "Text tools follow the editor, never lead it");
    assert.doesNotMatch(html, /<h3>(?:Input|Output|设置|产出)<\/h3>/, "Redundant panel headings are absent");
  }
});
