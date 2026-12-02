import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { repositoryRoot, resolveElectronBinary } from "../../../scripts/e2e/boot.mjs";

const root = repositoryRoot(), baseline = "10829b0503877ea8ede62cab3d53b7f3d9603bd0";
const { build } = createRequire(join(root, "packages/agent-runtime/package.json"))("esbuild");
const allScenarios = ["sentence", "title-only", "no-write", "provenance", "unsafe", "angle", "402", "timeout", "malformed", "owner-late", "unmount-late", "visual"];
const requested = process.env.NEXCUT_TEST_SCENARIOS?.split(",").map(value => value.trim()).filter(Boolean);
for (const scenario of requested ?? []) assert.ok(allScenarios.includes(scenario), "Unknown NEXCUT_TEST_SCENARIOS entry: " + scenario);
const scenarios = (requested ?? allScenarios).filter(scenario => scenario !== "visual" || process.env.NEXCUT_TARGETED_ONLY !== "1");
assert.ok(scenarios.length, "Select at least one non-skipped topic scenario");

test("Work topic: one-sentence public input, preserved evidence and consent-only rewrite", { timeout: 180000 }, async t => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "work-topic-editor-ui-"));
  const source = await readFile(join(root, "apps/desktop/test/work-topic-editor-user-path-fixture.tsx"), "utf8");
  const oldSources = new Map(["WorkTopicStep"].map(name => {
    const path = "apps/desktop/src/features/content-factory/" + name + ".tsx";
    return [path, execFileSync("git", ["show", baseline + ":" + path], { cwd: root, encoding: "utf8" })];
  }));
  for (const [path, contents] of oldSources) {
    const overlay = join(temp, "baseline/source-overlay", path); await mkdir(dirname(overlay), { recursive: true }); await writeFile(overlay, contents);
  }
  await writeFile(join(temp, "baseline/source-overlay/manifest.json"), JSON.stringify({ baseline, files: [...oldSources].map(([path, source]) => ({ path, sha256: createHash("sha256").update(source).digest("hex") })) }, null, 2));
  const assets = join(root, "apps/desktop/out/renderer/assets"), css = (await readdir(assets)).find(name => /^index-.*\.css$/.test(name));
  assert.ok(css, "Full built application CSS required; build the desktop renderer first");
  for (const candidate of ["baseline", "current"]) {
    const output = join(temp, candidate); await mkdir(output, { recursive: true });
    await build({ stdin: { contents: source, resolveDir: join(root, "apps/desktop/test"), sourcefile: "work-topic-editor-user-path-fixture.tsx", loader: "tsx" }, outfile: join(output, "renderer.js"), bundle: true, platform: "browser", format: "esm", jsx: "automatic",
      define: { "process.env.NODE_ENV": '"production"', "import.meta.env.DEV": "false" },
      alias: { "@pi-desktop/i18n": join(root, "packages/i18n/src"), ...Object.fromEntries(["react", "react-dom", "i18next", "react-i18next"].map(name => [name, join(root, "apps/desktop/node_modules", name)])) },
      plugins: [{ name: "old-public-topic-overlay", setup(plugin) {
        if (candidate === "baseline") plugin.onLoad({ filter: /WorkTopicStep\.tsx$/ }, args => {
          const contents = oldSources.get(relative(root, args.path)); return contents === undefined ? undefined : { contents, resolveDir: dirname(args.path), loader: "tsx" };
        });
      } }, { name: "url-assets", setup(plugin) {
        plugin.onResolve({ filter: /\?url$/ }, args => ({ path: args.path, namespace: "url" }));
        plugin.onLoad({ filter: /.*/, namespace: "url" }, () => ({ contents: 'export default "unused-fixture-worklet.js"', loader: "js" }));
      } }], loader: { ".png": "dataurl", ".woff": "dataurl", ".woff2": "dataurl", ".ttf": "dataurl" }, nodePaths: [join(root, "apps/desktop/node_modules")],
    });
    await writeFile(join(output, "global.css"), await readFile(join(assets, css)));
    await writeFile(join(output, "index.html"), '<!doctype html><html data-theme="dark" data-platform="darwin"><meta charset="utf-8"><link rel="stylesheet" href="global.css"><link rel="stylesheet" href="renderer.css"><style>html,body,#root{height:100%;margin:0}.fixture-shell{height:100%;display:flex;flex-direction:column;min-height:0}.fixture-chrome{height:46px;flex:none;padding:12px 24px;box-sizing:border-box}</style><body><div id="root"></div><script type="module" src="renderer.js"></script></body></html>');
  }
  await writeFile(join(temp, "main.cjs"), `
const { app, BrowserWindow, session } = require("electron");
const fs = require("node:fs"), path = require("node:path");
const candidate = process.argv[2], scenario = process.argv[3], output = process.argv[4];
app.setPath("userData", path.join(output, "profile"));
app.whenReady().then(async () => {
  let realNetwork = 0; const errors = [];
  session.defaultSession.webRequest.onBeforeRequest({ urls: ["http://*/*", "https://*/*", "ws://*/*", "wss://*/*"] }, (_request, done) => { realNetwork++; done({ cancel: true }); });
  const win = new BrowserWindow({ show: false, width: 1280, height: 1000, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("console-message", event => { if (event.level === "error") errors.push(event.message); });
  const load = () => win.loadFile(path.join(__dirname, candidate, "index.html"), { query: { scenario } });
  try {
    await load(); let result;
    if (scenario === "visual") {
      win.webContents.debugger.attach("1.3"); const metrics = [];
      for (const language of ["en", "zh-CN"]) for (const theme of ["light", "dark"]) for (const width of [1280, 390]) for (const state of ["topic", "reference"]) {
        await load();
        await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width, height: 1000, deviceScaleFactor: 1, mobile: false });
        await win.webContents.executeJavaScript("document.documentElement.dataset.theme=" + JSON.stringify(theme));
        await win.webContents.executeJavaScript("window.topicEditorVisual(" + JSON.stringify(language) + "," + JSON.stringify(state) + ")");
        const layout = await win.webContents.executeJavaScript("window.topicEditorLayout(" + JSON.stringify(state) + ")"), r = layout.rect;
        const label = language + "-" + theme + "-" + width + "-" + state; metrics.push({ variant: label, ...layout });
        if (layout.rootWidth > width + 1 || r.x < -1 || r.right > width + 1 || r.y < -1 || r.bottom > 1001 || r.width <= 0 || layout.disabled || !layout.hitTarget || layout.prompts || layout.unexpectedBoundaries || layout.fields !== 1 || !layout.reasonRendered || !layout.evidenceRendered || !layout.referenceRendered) throw Error("Topic/reference clipped, missing or dispatched: " + label + " " + JSON.stringify(layout));
        if (!layout.label.includes(state === "reference" ? (language === "en" ? "Close" : "关闭") : (language === "en" ? "Topic" : "选题"))) throw Error("Topic/reference localization: " + label + " " + JSON.stringify(layout));
        const screenshot = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
        fs.writeFileSync(path.join(output, label + ".png"), Buffer.from(screenshot.data, "base64"));
      }
      fs.writeFileSync(path.join(output, "geometry.json"), JSON.stringify(metrics, null, 2)); win.webContents.debugger.detach(); result = { scenario, variants: metrics.length };
    } else {
      result = await win.webContents.executeJavaScript("window.topicEditorProbe()");
      if (candidate === "current" && scenario === "sentence") {
        await win.webContents.executeJavaScript('document.querySelector("[data-work-stage=topic]").click()');
        await new Promise(resolve => setTimeout(resolve, 100));
        fs.writeFileSync(path.join(output, "one-sentence-desktop.png"), (await win.webContents.capturePage()).toPNG());
      }
    }
    if (errors.length) throw Error("Console errors: " + errors.join("; "));
    if (realNetwork) throw Error("Unexpected real network: " + realNetwork);
    const final = { ...result, candidate, consoleErrors: errors.length, realNetwork };
    fs.writeFileSync(path.join(output, "result.json"), JSON.stringify(final, null, 2)); console.log("WORK_TOPIC_PROBE " + JSON.stringify(final)); app.exit(0);
  } catch (error) {
    fs.writeFileSync(path.join(output, "failure.json"), JSON.stringify({ candidate, scenario, message: error.message, consoleErrors: errors, realNetwork }, null, 2));
    try { fs.writeFileSync(path.join(output, "failure.png"), (await win.webContents.capturePage()).toPNG()); } catch {}
    console.error(error.stack || error); app.exit(1);
  }
});
`);
  const run = async (candidate, scenario) => {
    const outputDir = join(temp, candidate + "-" + scenario); await mkdir(join(outputDir, "home"), { recursive: true });
    const env = { ...process.env, HOME: join(outputDir, "home") }; delete env.ELECTRON_RUN_AS_NODE;
    const child = spawn(resolveElectronBinary(root).electronBinary, [join(temp, "main.cjs"), candidate, scenario, outputDir], { env, stdio: ["ignore", "pipe", "pipe"] });
    let output = ""; for (const stream of [child.stdout, child.stderr]) { stream.setEncoding("utf8"); stream.on("data", chunk => { output += chunk; }); }
    const timer = setTimeout(() => child.kill("SIGKILL"), 40000); let code;
    try { code = await new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); }); } finally { clearTimeout(timer); }
    await writeFile(join(outputDir, "process.log"), output); return { code, output, outputDir };
  };
  await t.test("old-code red: 10829b0 public one-sentence contract", async () => {
    const result = await run("baseline", "sentence");
    assert.notEqual(result.code, 0, "Regressed HEAD topic editor must fail the one-sentence journey");
    const data = JSON.parse(await readFile(join(result.outputDir, "failure.json"), "utf8"));
    assert.match(data.message, /Topic input must be one sentence only: fields=7, editable=[1-9][0-9]*/);
    assert.deepEqual(data.consoleErrors, [], "Old-code red must be extra public inputs, not an import/runtime failure"); assert.equal(data.realNetwork, 0);
  });
  for (const scenario of scenarios) await t.test(scenario, { timeout: 45000 }, async () => {
    const result = await run("current", scenario); assert.equal(result.code, 0, result.output.slice(-9000));
    const data = JSON.parse(await readFile(join(result.outputDir, "result.json"), "utf8"));
    assert.equal(data.consoleErrors, 0); assert.equal(data.realNetwork, 0);
    if (scenario === "visual") assert.equal(data.variants, 16); else { assert.equal(data.realActions, true); assert.equal(data.unexpectedBoundaries, 0); }
  });
  console.log("One-sentence topic public-path and exact old-source evidence: " + temp);
});
