import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { repositoryRoot, resolveElectronBinary } from "../../../scripts/e2e/boot.mjs";

const root = repositoryRoot(), baseline = "10829b0";
const { build } = createRequire(join(root, "packages/agent-runtime/package.json"))("esbuild");
const scenarios = ["readonly", "rewrite", "manual", "opening", "opening-during", "opening-race", "opening-owner-late", "opening-402", "opening-timeout", "opening-malformed", "failed-write", "visual"];

test("P2.2 script body: public Write lock, frozen recovery, manual focus sessions and opening safety", { timeout: 180000 }, async t => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "script-body-history-ui-"));
  const source = await readFile(join(root, "apps/desktop/test/script-body-history-user-path-fixture.tsx"), "utf8");
  const oldSources = new Map(["ScriptEditor.tsx", "store.ts", "writeRun.ts", "WorkMedia.ts", "scriptVersionPick.ts", "packagingPicks.ts"].map(name => {
    const path = "apps/desktop/src/features/content-factory/" + name;
    return [path, execFileSync("git", ["show", baseline + ":" + path], { cwd: root, encoding: "utf8" })];
  }));
  const assets = join(root, "apps/desktop/out/renderer/assets"), css = (await readdir(assets)).find(name => /^index-.*\.css$/.test(name));
  assert.ok(css, "Full built application CSS required; build the desktop renderer first");
  for (const candidate of ["baseline", "current"]) {
    const output = join(temp, candidate); await mkdir(output, { recursive: true });
    await build({ stdin: { contents: source, resolveDir: join(root, "apps/desktop/test"), sourcefile: "script-body-history-user-path-fixture.tsx", loader: "tsx" }, outfile: join(output, "renderer.js"), bundle: true, platform: "browser", format: "esm", jsx: "automatic",
      define: { "process.env.NODE_ENV": '"production"', "import.meta.env.DEV": "false" },
      alias: { "@pi-desktop/i18n": join(root, "packages/i18n/src"), ...Object.fromEntries(["react", "react-dom", "i18next", "react-i18next"].map(name => [name, join(root, "apps/desktop/node_modules", name)])) },
      plugins: [{ name: "baseline-public-body-history", setup(plugin) {
        if (candidate === "baseline") plugin.onLoad({ filter: /(?:ScriptEditor\.tsx|store\.ts|writeRun\.ts|WorkMedia\.ts|scriptVersionPick\.ts|packagingPicks\.ts)$/ }, args => {
          const contents = oldSources.get(relative(root, args.path)); return contents === undefined ? undefined : { contents, resolveDir: dirname(args.path), loader: args.path.endsWith("tsx") ? "tsx" : "ts" };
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
      for (const language of ["en", "zh-CN"]) for (const theme of ["light", "dark"]) for (const width of [1280, 390]) {
        await load();
        await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width, height: 1000, deviceScaleFactor: 1, mobile: false });
        await win.webContents.executeJavaScript("document.documentElement.dataset.theme=" + JSON.stringify(theme));
        await win.webContents.executeJavaScript("window.bodyHistoryVisual(" + JSON.stringify(language) + ")");
        const layout = await win.webContents.executeJavaScript("window.bodyHistoryLayout()"), r = layout.rect;
        const label = language + "-" + theme + "-" + width + "-writing"; metrics.push({ variant: label, ...layout });
        if (layout.rootWidth > width + 1 || r.x < -1 || r.right > width + 1 || r.y < -1 || r.bottom > 1001 || r.width <= 0 || !layout.hitTarget || !layout.readOnly || !layout.writing || !layout.bodyUnchanged || layout.prompts !== 1 || layout.unexpectedBoundaries) throw Error("Writing editor clipped, mutable or dispatched: " + label + " " + JSON.stringify(layout));
        if (layout.label !== (language === "en" ? "Script" : "正文")) throw Error("Body localization: " + label + " " + layout.label);
        await win.webContents.debugger.sendCommand("Input.dispatchMouseEvent", { type: "mousePressed", x: r.x + r.width/2, y: r.y + r.height/2, button: "left", clickCount: 1 });
        await win.webContents.debugger.sendCommand("Input.dispatchMouseEvent", { type: "mouseReleased", x: r.x + r.width/2, y: r.y + r.height/2, button: "left", clickCount: 1 });
        await win.webContents.debugger.sendCommand("Input.insertText", { text: "CDP native typing cannot edit during writing" });
        if (!await win.webContents.executeJavaScript("document.querySelector('.work-script-body').value.includes('My own edited opening')")) throw Error("Native typing changed readonly editor");
        const screenshot = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
        fs.writeFileSync(path.join(output, label + ".png"), Buffer.from(screenshot.data, "base64"));
        await win.webContents.executeJavaScript("window.bodyHistoryVisualInput()");
        // A real CDP stage click must remain usable while the body is locked.
        const nav = await win.webContents.executeJavaScript("(() => {const n=document.querySelector('[data-work-stage=topic]');n.scrollIntoView({block:'center'});const r=n.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()");
        for (const type of ["mousePressed", "mouseReleased"]) await win.webContents.debugger.sendCommand("Input.dispatchMouseEvent", { type, ...nav, button: "left", clickCount: 1 });
        await win.webContents.executeJavaScript("new Promise(resolve=>setTimeout(resolve,100))");
        if (!await win.webContents.executeJavaScript("Boolean(document.querySelector('[data-active-work-stage=topic]'))")) throw Error("CDP stage navigation blocked while writing");
        await win.webContents.executeJavaScript("document.querySelector('[data-work-stage=script]').click();new Promise(resolve=>setTimeout(resolve,100))");
      }
      await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width: 1280, height: 1000, deviceScaleFactor: 1, mobile: false });
      await win.webContents.executeJavaScript("window.bodyHistoryVisualReady()");
      const ready = await win.webContents.executeJavaScript("window.bodyHistoryLayout()");
      if (ready.readOnly || ready.writing) throw Error("Ready editor remains locked");
      const screenshot = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
      fs.writeFileSync(path.join(output, "ready-recoverable.png"), Buffer.from(screenshot.data, "base64"));
      fs.writeFileSync(path.join(output, "geometry.json"), JSON.stringify({ writing: metrics, ready }, null, 2)); win.webContents.debugger.detach(); result = { scenario, variants: metrics.length, ready: true };
    } else result = await win.webContents.executeJavaScript("window.bodyHistoryProbe()");
    if (errors.length) throw Error("Console errors: " + errors.join("; "));
    if (realNetwork) throw Error("Unexpected real network: " + realNetwork);
    const final = { ...result, candidate, consoleErrors: errors.length, realNetwork };
    fs.writeFileSync(path.join(output, "result.json"), JSON.stringify(final, null, 2)); console.log("BODY_HISTORY_PROBE " + JSON.stringify(final)); app.exit(0);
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
    const timer = setTimeout(() => child.kill("SIGKILL"), 30000); let code;
    try { code = await new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); }); } finally { clearTimeout(timer); }
    await writeFile(join(outputDir, "process.log"), output); return { code, output, outputDir };
  };
  for (const scenario of ["readonly", "rewrite", "opening"]) await t.test("old-code red: 10829b0 public " + scenario, async () => {
    const result = await run("baseline", scenario); assert.notEqual(result.code, 0, "Old public behavior must fail this journey");
    const data = JSON.parse(await readFile(join(result.outputDir, "failure.json"), "utf8"));
    assert.match(data.message, scenario === "readonly" ? /Writing body textarea must be readonly/ : /Entire previous body\/title\/titles snapshot is recoverable/);
    assert.deepEqual(data.consoleErrors, [], "Old-code red must be readonly/snapshot behavior, not import/runtime failure"); assert.equal(data.realNetwork, 0);
  });
  for (const scenario of scenarios) await t.test(scenario, { timeout: 35000 }, async () => {
    const result = await run("current", scenario); assert.equal(result.code, 0, result.output.slice(-9000));
    const data = JSON.parse(await readFile(join(result.outputDir, "result.json"), "utf8"));
    assert.equal(data.consoleErrors, 0); assert.equal(data.realNetwork, 0);
    if (scenario === "visual") { assert.equal(data.variants, 8); assert.equal(data.ready, true); } else { assert.equal(data.realActions, true); assert.equal(data.unexpectedBoundaries, 0); }
  });
  console.log("P2.2 script body CDP and old-code evidence: " + temp);
});
