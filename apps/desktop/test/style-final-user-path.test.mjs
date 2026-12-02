import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { repositoryRoot, resolveElectronBinary } from "../../../scripts/e2e/boot.mjs";

const root = repositoryRoot(), baseline = "c3b7e8ab800a48628a0e9f6e10011c790718a0da";
const { build } = createRequire(join(root, "packages/agent-runtime/package.json"))("esbuild");
const scenarios = ["inert", "manual", "unknown", "initial-recovery", "events", "owner-record", "unmount-record", "owner-job", "unmount-job", "owner-ack", "unmount-ack", "visual"];

test("Style final: public confirmation, frozen once-only learning and app-owned event observers", { timeout: 180000 }, async t => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "style-final-ui-"));
  const source = await readFile(join(root, "apps/desktop/test/style-final-user-path-fixture.tsx"), "utf8");
  const oldPath = "apps/desktop/src/features/content-factory/ScriptEditor.tsx";
  const oldSource = execFileSync("git", ["show", baseline + ":" + oldPath], { cwd: root, encoding: "utf8" });
  const overlay = join(temp, "baseline/source-overlay", oldPath); await mkdir(dirname(overlay), { recursive: true }); await writeFile(overlay, oldSource);
  for (const candidate of ["baseline", "current"]) {
    const output = join(temp, candidate); await mkdir(output, { recursive: true });
    await build({ stdin: { contents: source, resolveDir: join(root, "apps/desktop/test"), sourcefile: "style-final-user-path-fixture.tsx", loader: "tsx" }, outfile: join(output, "renderer.js"), bundle: true, platform: "browser", format: "esm", jsx: "automatic",
      define: { "process.env.NODE_ENV": '"production"', "import.meta.env.DEV": "false" },
      alias: { "@pi-desktop/i18n": join(root, "packages/i18n/src"), ...Object.fromEntries(["react", "react-dom", "i18next", "react-i18next"].map(name => [name, join(root, "apps/desktop/node_modules", name)])) },
      plugins: [{ name: "old-script-editor-overlay", setup(plugin) {
        if (candidate === "baseline") plugin.onLoad({ filter: /ScriptEditor\.tsx$/ }, args => relative(root, args.path) === oldPath ? { contents: oldSource, resolveDir: dirname(args.path), loader: "tsx" } : undefined);
      } }, { name: "url-assets", setup(plugin) {
        plugin.onResolve({ filter: /\?url$/ }, args => ({ path: args.path, namespace: "url" }));
        plugin.onLoad({ filter: /.*/, namespace: "url" }, () => ({ contents: 'export default "unused-fixture-worklet.js"', loader: "js" }));
      } }], loader: { ".png": "dataurl", ".woff": "dataurl", ".woff2": "dataurl", ".ttf": "dataurl" }, nodePaths: [join(root, "apps/desktop/node_modules")],
    });
    const assets = join(root, "apps/desktop/out/renderer/assets"), css = (await readdir(assets)).find(name => /^index-.*\.css$/.test(name));
    assert.ok(css, "Existing full built application CSS required");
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
  try {
    await win.loadFile(path.join(__dirname, candidate, "index.html")); let result;
    if (scenario === "visual") {
      win.webContents.debugger.attach("1.3"); const metrics = [];
      for (const language of ["en", "zh-CN"]) for (const theme of ["light", "dark"]) for (const width of [1280, 390]) {
        await win.loadFile(path.join(__dirname, candidate, "index.html"));
        await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width, height: 1000, deviceScaleFactor: 1, mobile: false });
        await win.webContents.executeJavaScript("document.documentElement.dataset.theme=" + JSON.stringify(theme));
        await win.webContents.executeJavaScript("window.styleFinalVisual(" + JSON.stringify(language) + ")");
        const layout = await win.webContents.executeJavaScript("window.styleFinalLayout()");
        const label = language + "-" + theme + "-" + width; metrics.push({ label, ...layout });
        const r = layout.confirm;
        if (layout.rootWidth > width + 1 || layout.overflow.length || r.x < -1 || r.right > width + 1 || r.y < -1 || r.bottom > 1001 || r.width <= 0 || layout.disabled || !layout.hitTarget) throw Error("Confirm final clipped, disabled or overflowing: " + label + " " + JSON.stringify(layout));
        if (layout.label !== (language === "en" ? "Confirm final" : "确认终稿")) throw Error("Confirm final localization: " + label);
        const screenshot = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
        fs.writeFileSync(path.join(output, label + ".png"), Buffer.from(screenshot.data, "base64"));
      }
      fs.writeFileSync(path.join(output, "geometry.json"), JSON.stringify(metrics, null, 2));
      win.webContents.debugger.detach(); result = { scenario, variants: metrics.length };
    } else result = await win.webContents.executeJavaScript("window.styleFinalProbe(" + JSON.stringify(scenario) + ")");
    if (errors.length) throw Error("Console errors: " + errors.join("; "));
    if (realNetwork) throw Error("Unexpected real network: " + realNetwork);
    const final = { ...result, candidate, consoleErrors: errors.length, realNetwork };
    fs.writeFileSync(path.join(output, "result.json"), JSON.stringify(final, null, 2)); console.log("STYLE_FINAL_PROBE " + JSON.stringify(final)); app.exit(0);
  } catch (error) { fs.writeFileSync(path.join(output, "failure.json"), JSON.stringify({ candidate, scenario, message: error.message, consoleErrors: errors, realNetwork }, null, 2)); console.error(error.stack || error); app.exit(1); }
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
  await t.test("old-code red: c3b7e8a ScriptEditor lacks public Confirm final", async () => {
    const result = await run("baseline", "manual");
    assert.notEqual(result.code, 0, "Old ScriptEditor must fail the public final-confirmation journey");
    assert.match(result.output, /Public Confirm final control must exist/, result.output.slice(-6000));
  });
  for (const scenario of scenarios) await t.test(scenario, { timeout: 45000 }, async () => {
    const result = await run("current", scenario); assert.equal(result.code, 0, result.output.slice(-9000));
    const data = JSON.parse(await readFile(join(result.outputDir, "result.json"), "utf8"));
    assert.equal(data.consoleErrors, 0); assert.equal(data.realNetwork, 0);
    if (scenario === "visual") assert.equal(data.variants, 8); else { assert.equal(data.realActions, true); assert.equal(data.noPolling, true); assert.equal(data.unexpectedBoundaries, 0); }
  });
  console.log("Style final CDP and old-code evidence: " + temp);
});
