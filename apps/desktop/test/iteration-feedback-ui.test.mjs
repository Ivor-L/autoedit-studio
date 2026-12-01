import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { repositoryRoot, resolveElectronBinary } from "../../../scripts/e2e/boot.mjs";

const root = repositoryRoot();
const { build } = createRequire(join(root, "packages/agent-runtime/package.json"))("esbuild");

// This function is serialized into the isolated Electron main, not run by node:test.
async function electronProbe() {
  const { app, BrowserWindow, ipcMain } = require("electron");
  const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
  app.setPath("userData", path.join(__dirname, "profile"));
  app.setPath("cache", path.join(__dirname, "cache"));
  app.on("window-all-closed", () => {});
  const states = new Map(), cases = [], failures = [];
  const initialFactory = () => ({ version: 1, scripts: [{ id: "script", projectId: "work", title: "Original science work", body: "Old opening.\n\nSecond paragraph must survive.\n\nFinal paragraph must survive.", mode: "own", updatedAt: "2026-11-25T00:00:00Z" }], projects: [
    { id: "work", title: "Original science work", scriptId: "script", accountId: "owner", profileId: "profile", createdAt: "2026-11-01T00:00:00Z", completedAt: "2026-11-25T12:00:00Z", manualStatus: "done", steps: [], publishCopy: { platforms: [{ platform: "YouTube", titles: ["Chosen science title"], covers: ["Measured proof"], openings: ["Chosen result-first opening."] }] } },
    { id: "future", title: "Future completion excluded", accountId: "owner", profileId: "profile", createdAt: "2026-11-01T00:00:00Z", completedAt: "2026-11-30T00:00:00Z", manualStatus: "done", steps: [] },
    { id: "earlier", title: "Earlier completion excluded", accountId: "owner", profileId: "profile", createdAt: "2026-11-01T00:00:00Z", completedAt: "2026-11-22T23:59:59Z", manualStatus: "done", steps: [] },
  ] });
  const dna = { languageDna: "Use concrete verbs", structurePatterns: "Result then proof", cognitiveFramework: "Test one assumption", writingDna: "One idea per paragraph", materialStrategy: "PRIVATE VISUAL MATERIAL", visualStyleGuide: "PRIVATE VISUAL GUIDE" };
  const adjustment = (id, stage, scope) => ({ id, rule: "Rule " + id, kind: "structure", source: "pick", evidence: [], stage, scope, createdAt: "2026-11-01T00:00:00Z", updatedAt: "2026-11-25T00:00:00Z" });
  const learning = { version: 1, adjustments: [adjustment("all-kept", "kept", "all"), adjustment("profile-kept", "kept", { profileId: "profile" }), adjustment("other-kept", "kept", { profileId: "another-profile" }), adjustment("observed", "observed", "all"), adjustment("stopped", "stopped", "all")], corpus: [{ id: "local", file: "/PRIVATE/LOCAL/PATH", source: "own-script" }], editSignals: [], acknowledgedProjects: [], lastDistilledAt: null, distilledCorpusIds: [], candidate: null, versions: [], sampleTexts: Array.from({ length: 7 }, (_, index) => ({ id: "sample-" + index, text: "Owned sample " + index, source: "own-script" })) };
  for (const channel of ["account/status", "factory/load", "factory/save", "styles/read", "styles/learning"]) {
    ipcMain.handle("pi-desktop/nexcut/" + channel, (event, ...args) => {
      const state = states.get(event.sender.id); assert.ok(state, "Known isolated renderer"); state.ipc.push({ channel, args });
      if (channel === "account/status") return { ok: true, data: { loggedIn: true, user: { id: "owner" } } };
      if (channel === "factory/load") return { ok: true, data: state.factory };
      if (channel === "factory/save") { state.factory = args[0]; return { ok: true, data: null }; }
      assert.equal(args[0], "voice", "Bound style identity");
      if (channel === "styles/read") return { ok: true, data: { name: "voice", profile: dna, summary: "Voice", sampleCount: 7 } };
      assert.deepEqual(args[1], { action: "read-samples" }, "Style flow may only read, never adopt or distill");
      return { ok: true, data: learning };
    });
  }
  await app.whenReady();
  for (const language of ["en", "zh-CN"]) for (const width of [1280, 390]) {
    const id = language + "-" + width, zh = language.startsWith("zh"), consoleErrors = [], blockedNetwork = [];
    const win = new BrowserWindow({ show: false, width, height: 900, webPreferences: { preload: path.join(__dirname, "preload.cjs"), partition: id, sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
    const state = { factory: initialFactory(), ipc: [] }; states.set(win.webContents.id, state);
    win.webContents.session.webRequest.onBeforeRequest({ urls: ["http://*/*", "https://*/*"] }, (details, callback) => { blockedNetwork.push(details.url); callback({ cancel: true }); });
    win.webContents.on("console-message", event => { if (event.level === "error" || event.level === 3) consoleErrors.push(event.message); });
    const evaluate = expression => win.webContents.executeJavaScript(expression);
    const inspect = () => evaluate("window.iterationFeedback.inspect()");
    const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
    const wait = async (expression, message) => {
      const until = Date.now() + 5000;
      while (!await evaluate(expression)) { if (Date.now() > until) throw new Error(message + ": " + await evaluate("document.body.innerText")); await sleep(25); }
    };
    const click = async (selector, text = "") => {
      const expression = `(() => { const node = [...document.querySelectorAll(${JSON.stringify(selector)})].find(node => !node.disabled && node.textContent.includes(${JSON.stringify(text)})); if (!node) return null; node.scrollIntoView({ block: 'center' }); const r = node.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`;
      await wait(expression, "Clickable control " + selector + " " + text); const point = await evaluate(expression);
      await win.webContents.debugger.sendCommand("Input.dispatchMouseEvent", { type: "mousePressed", button: "left", clickCount: 1, ...point });
      await win.webContents.debugger.sendCommand("Input.dispatchMouseEvent", { type: "mouseReleased", button: "left", clickCount: 1, ...point }); await sleep(40);
    };
    const screenshot = async name => {
      await evaluate("window.scrollTo(0, 0)"); await sleep(50);
      const layout = await evaluate("({width:document.documentElement.clientWidth, scroll:document.documentElement.scrollWidth})");
      fs.writeFileSync(path.join(__dirname, id + "-" + name + ".png"), (await win.webContents.capturePage()).toPNG());
      assert.ok(layout.scroll <= layout.width, name + " responsive overflow " + JSON.stringify(layout));
    };
    const scenario = async (name, run) => {
      try { await run(); cases.push({ id, name, passed: true }); }
      catch (error) { const failure = { id, name, error: error.stack ?? String(error) }; failures.push(failure); console.log("SCENARIO_FAILED " + JSON.stringify(failure)); cases.push({ id, name, passed: false }); await screenshot(name + "-failure").catch(() => {}); }
    };
    try {
      await win.loadFile(path.join(__dirname, "index.html"), { query: { language } });
      win.webContents.debugger.attach("1.3");
      await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
      await wait("window.iterationFeedback?.ready && document.querySelector('[data-style-cloud-sync]')", "Real profile load and render");
      assert.equal((await inspect()).profile.styleId, "voice");
      assert.equal((await inspect()).requests.filter(item => item.method !== "GET").length, 0, "No mutation or paid request on mount");
      await scenario("style", async () => {
        await click("[data-style-cloud-sync] button", zh ? "预览同步内容" : "Preview snapshot");
        await wait("document.querySelector('[data-style-sync-preview]')", "Local preview");
        assert.equal((await inspect()).requests.filter(item => item.method !== "GET").length, 0, "Preview remains local; no PUT");
        await click("[data-style-sync-preview] summary");
        const preview = await evaluate("JSON.parse(document.querySelector('[data-style-sync-preview] pre').textContent)");
        assert.deepEqual(Object.keys(preview.dna).sort(), ["languageDna", "structurePatterns", "cognitiveFramework", "writingDna"].sort());
        assert.deepEqual(preview.samples, Array.from({ length: 5 }, (_, index) => "Owned sample " + index));
        assert.deepEqual(preview.adjustments.map(item => item.id).sort(), ["all-kept", "profile-kept"]);
        assert.equal(preview.adjustments.find(item => item.id === "profile-kept").profileId, "profile");
        assert.ok(!JSON.stringify(preview).includes("PRIVATE"), "No visual fields or local paths escape");
        await screenshot("style-preview");
        await click("[data-style-sync-preview] button", zh ? "取消" : "Cancel");
        await wait("!document.querySelector('[data-style-sync-preview]')", "Cancel removes preview");
        assert.equal((await inspect()).requests.filter(item => item.method === "PUT").length, 0);
        await click("[data-style-cloud-sync] button", zh ? "预览同步内容" : "Preview snapshot");
        await wait("document.querySelector('[data-style-sync-preview]')", "Second preview");
        await click("[data-style-sync-preview] button", zh ? "确认上传快照" : "Confirm snapshot upload");
        await wait("document.querySelector('[data-style-cloud-sync] [role=status]')", "Confirmed upload success");
        const data = await inspect(), puts = data.requests.filter(item => item.method === "PUT");
        assert.equal(puts.length, 1); assert.deepEqual(puts[0].body, preview); assert.equal(data.profile.revision, 2);
        assert.equal(state.ipc.filter(item => item.channel === "styles/learning").length, 2);
        await screenshot("style-confirmed");
      });
      await scenario("copy", async () => {
        await click('[data-fixture-panel="copy"]'); await wait("document.querySelector('[data-publish-copy]')", "Publishing copy");
        await click("[data-publish-copy] summary"); await sleep(400);
        const before = (await inspect()).requests.length;
        await click('[data-publish-copy] section .cf-publish-copy-group:first-of-type [data-action="select-packaging"]');
        await wait("window.iterationFeedback.inspect().scripts[0].title === 'Chosen science title'", "Title choice updates actual draft");
        let data = await inspect();
        assert.ok(data.requests.slice(before).some(item => item.path === "/profiles" && item.method === "GET"), "Memory action reloads profiles");
        assert.equal(data.profile.memory.length, 1); assert.equal(data.profile.revision, 3);
        await click('[data-publish-copy] section .cf-publish-copy-group:last-of-type [data-action="select-packaging"]');
        await wait("window.iterationFeedback.inspect().scripts[0].body.startsWith('Chosen result-first opening.')", "Opening choice updates actual draft");
        data = await inspect();
        assert.equal(data.scripts[0].body, "Chosen result-first opening.\n\nSecond paragraph must survive.\n\nFinal paragraph must survive.");
        assert.equal(data.scripts[0].title, "Chosen science title");
        const memories = data.requests.filter(item => item.path.endsWith("/memory/actions"));
        assert.equal(memories.length, 2); assert.equal(data.profile.memory.length, 2); assert.equal(data.profile.revision, 4);
        assert.ok(memories.every(item => item.body.stage === "observed" && item.body.confirmed === true && item.body.refId === "user"));
        assert.notEqual(memories[0].body.id, memories[1].body.id);
        await screenshot("copy-selected");
      });
      await scenario("template", async () => {
        await click('[data-fixture-panel="template"]');
        await wait("document.querySelector('[data-work-template] button')?.textContent.includes('3') && !document.querySelector('[data-work-template] button').disabled", "Configured three-credit quote");
        let data = await inspect();
        assert.equal(data.requests.filter(item => item.path === "/inspirations/text" || item.path.endsWith("/breakdown")).length, 0, "Mount and quote never run paid work");
        await screenshot("template-quote");
        await click("[data-work-template] button", zh ? "存为我的模板" : "Save as my template");
        await wait("document.querySelector('[data-breakdown=source]')?.textContent.includes('Durable structure: result, proof, action')", "Durable ready breakdown, not canned analysis");
        data = await inspect();
        const paths = data.requests.map(item => item.method + " " + item.path);
        assert.ok(paths.indexOf("POST /inspirations/text") < paths.indexOf("POST /inspirations/source/breakdown"));
        assert.ok(paths.indexOf("POST /inspirations/source/breakdown") < paths.indexOf("GET /inspirations/source"));
        assert.equal(data.requests.filter(item => item.path === "/inspirations/text").length, 1);
        assert.ok(await evaluate("document.querySelector('[data-breakdown=source]').textContent.includes('Demonstrate the evidence')"));
        assert.ok(await evaluate("document.querySelector('[data-breakdown=source]').textContent.includes('[Outcome] → [Evidence] → [One next step]')"));
        assert.ok(await evaluate("!document.querySelector('[data-action=start-breakdown-topic]').disabled"), "Reference can be selected");
        await screenshot("template-ready");
        // Exercise the real topic/reference hand-off without mounting an AI writing surface.
        await click('[data-action="start-breakdown-topic"]');
        await wait("window.iterationFeedback.inspect().projects.some(item => item.reference?.inspirationId === 'source')", "Reference creates a scoped Work");
        const selected = (await inspect()).projects.find(item => item.reference?.inspirationId === "source");
        assert.deepEqual(selected.reference, { inspirationId: "source", mode: "structure", pickedTopicIndex: 0 });
        assert.equal(selected.profileId, "profile"); assert.equal(selected.accountId, "owner");
      });
      await scenario("weekly", async () => {
        await click('[data-fixture-panel="weekly"]');
        await wait("document.querySelector('[data-profile-weekly=profile]')?.textContent.includes('7')", "Cloud weekly summary");
        const text = await evaluate("document.querySelector('[data-profile-weekly=profile]').textContent");
        assert.match(text, zh ? /本机已完成作品: 1/ : /Completed local works: 1/);
        assert.match(text, zh ? /已发布: 7/ : /Published: 7/);
        assert.ok(text.includes("2026-11-23"));
        assert.equal((await inspect()).requests.filter(item => item.path === "/reviews").length, 0, "Weekly render never generates a paid review");
        await screenshot("weekly");
      });
      await scenario("retained", async () => {
        await click('[data-fixture-panel="retained"]');
        await wait("document.querySelectorAll('[data-calendar-date]').length === 7", "Calendar defaults to a week");
        assert.ok(await evaluate("document.querySelector('.autoedit-account-chip').textContent.includes('1,234')"), "Sidebar credits are visible before hover");
        assert.ok(!await evaluate("Boolean(document.querySelector('.autoedit-account-card'))"), "No account card is needed for balance");
        const accountLayout = await evaluate("(()=>{const n=document.querySelector('.autoedit-account-chip-name').getBoundingClientRect(),c=document.querySelector('.autoedit-account-chip > .autoedit-account-balance').getBoundingClientRect();return {nameLeft:n.left,nameBottom:n.bottom,creditsLeft:c.left,creditsTop:c.top}})()");
        assert.ok(Math.abs(accountLayout.nameLeft-accountLayout.creditsLeft)<1 && accountLayout.creditsTop>=accountLayout.nameBottom, "Credits below and left-aligned with name: "+JSON.stringify(accountLayout));
        await click(".cf-calendar-toolbar button", zh ? "下周" : "Next week");
        await wait("document.querySelectorAll('[data-calendar-date]').length === 7", "Next week retains a week");
        await click(".cf-calendar-toolbar button", zh ? "月" : "Month");
        await wait("document.querySelectorAll('[data-calendar-date]').length === 42", "Month remains available");
        await screenshot("retained");
      });
      assert.deepEqual((await inspect()).errors, [], "No renderer errors or unhandled rejections");
      assert.deepEqual(consoleErrors, [], "Console errors zero"); assert.deepEqual(blockedNetwork, [], "No real network calls");
      fs.writeFileSync(path.join(__dirname, id + "-boundaries.json"), JSON.stringify({ ...await inspect(), ipc: state.ipc, consoleErrors, blockedNetwork }, null, 2));
    } catch (error) { failures.push({ id, name: "setup-or-console", error: error.stack ?? String(error) }); }
    finally { states.delete(win.webContents.id); win.destroy(); }
  }
  fs.writeFileSync(path.join(__dirname, "results.json"), JSON.stringify({ cases, failures }, null, 2));
  console.log("ITERATION_FEEDBACK_PROBE " + JSON.stringify({ cases, failures }));
  app.exit(failures.length ? 1 : 0);
}

test("iteration feedback UI: isolated IPC/HTTP style, packaging, template, weekly en/zh desktop/mobile CDP paths", { timeout: 150000 }, async () => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "iteration-feedback-ui-"));
  console.log("Iteration feedback UI evidence: " + temp);
  await mkdir(join(temp, "home"));
  const source = await readFile(join(root, "apps/desktop/test/iteration-feedback-ui-fixture.tsx"), "utf8");
  await build({
    stdin: { contents: source, resolveDir: join(root, "apps/desktop/test"), sourcefile: "iteration-feedback-ui-fixture.tsx", loader: "tsx" },
    outfile: join(temp, "renderer.js"), bundle: true, platform: "browser", format: "esm", jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"', "import.meta.env.DEV": "false" },
    alias: { "@pi-desktop/i18n": join(root, "packages/i18n/src"), react: join(root, "apps/desktop/node_modules/react"), "react-dom": join(root, "apps/desktop/node_modules/react-dom"), i18next: join(root, "apps/desktop/node_modules/i18next"), "react-i18next": join(root, "apps/desktop/node_modules/react-i18next") },
    plugins: [{ name: "vite-url-assets", setup(plugin) {
      plugin.onResolve({ filter: /\?url$/ }, args => ({ path: args.path, namespace: "vite-url" }));
      plugin.onLoad({ filter: /.*/, namespace: "vite-url" }, () => ({ contents: 'export default "unused-fixture-worklet.js"', loader: "js" }));
    } }], loader: { ".png": "dataurl", ".woff": "dataurl", ".woff2": "dataurl", ".ttf": "dataurl" }, nodePaths: [join(root, "apps/desktop/node_modules")],
  });
  const assets = join(root, "apps/desktop/out/renderer/assets"), css = (await readdir(assets)).find(name => /^index-.*\.css$/.test(name));
  assert.ok(css, "Existing desktop build styles are required");
  await writeFile(join(temp, "global.css"), await readFile(join(assets, css)));
  await writeFile(join(temp, "index.html"), '<!doctype html><html data-theme="dark" data-platform="darwin"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="global.css"><link rel="stylesheet" href="renderer.css"><body><div id="root"></div><script type="module" src="renderer.js"></script></body></html>');
  await writeFile(join(temp, "preload.cjs"), 'const { contextBridge, ipcRenderer } = require("electron"); contextBridge.exposeInMainWorld("piDesktop", { platform:"darwin", invoke:(channel,...args)=>ipcRenderer.invoke(channel,...args), on:()=>()=>{} });');
  await writeFile(join(temp, "main.cjs"), `(${electronProbe.toString()})().catch(error => { console.error(error.stack ?? error); require("electron").app.exit(1); });`);
  const env = { ...process.env, HOME: join(temp, "home"), TMPDIR: temp }; delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(resolveElectronBinary(root).electronBinary, [join(temp, "main.cjs")], { env, stdio: ["ignore", "pipe", "pipe"] });
  let output = "";
  for (const stream of [child.stdout, child.stderr]) { stream.setEncoding("utf8"); stream.on("data", chunk => { output += chunk; }); }
  const timer = setTimeout(() => child.kill("SIGKILL"), 135000);
  let code;
  try { code = await new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); }); }
  finally { clearTimeout(timer); }
  await writeFile(join(temp, "electron-output.log"), output);
  assert.equal(code, 0, output.slice(-16000)); assert.match(output, /ITERATION_FEEDBACK_PROBE/);
});
