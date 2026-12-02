import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { repositoryRoot, resolveElectronBinary } from "../../../scripts/e2e/boot.mjs";

const root = repositoryRoot(), baseline = "1c41fb6082091ff05ba3db752be5c9caa4638d5a";
const { build } = createRequire(join(root, "packages/agent-runtime/package.json"))("esbuild");
const scenarios = ["writing-phases", "recover-rejected-phases", "question", "missing-id", "bad-json", "two-blocks", "corrected", "admission-error", "admission-false", "timeout", "fresh-output", "owner-send", "session-send", "owner-adopt", "session-adopt", "visual"];

test("Write recovery: real public Write → shared Composer/store → one repair, failure/retry or corrected adoption", { timeout: 180000 }, async t => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "write-recovery-ui-"));
  const source = await readFile(join(root, "apps/desktop/test/write-recovery-user-path-fixture.tsx"), "utf8");
  const oldSources = new Map(["ProjectAgent.tsx", "projectAgent.ts", "store.ts", "writeRun.ts", "scriptCheck.ts"].map(name => {
    const path = "apps/desktop/src/features/content-factory/" + name;
    return [path, execFileSync("git", ["show", baseline + ":" + path], { cwd: root, encoding: "utf8" })];
  }));
  for (const candidate of process.env.NEXCUT_TEST_SCENARIOS ? ["current"] : ["baseline", "current"]) {
    const output = join(temp, candidate); await mkdir(output);
    if (candidate === "baseline") for (const [path, content] of oldSources) { const target = join(output, "source-overlay", path); await mkdir(dirname(target), { recursive: true }); await writeFile(target, content); }
    await build({ stdin: { contents: source, resolveDir: join(root, "apps/desktop/test"), sourcefile: "write-recovery-user-path-fixture.tsx", loader: "tsx" }, outfile: join(output, "renderer.js"), bundle: true, platform: "browser", format: "esm", jsx: "automatic",
      define: { "process.env.NODE_ENV": '"production"', "import.meta.env.DEV": "false" },
      alias: { "@pi-desktop/i18n": join(root, "packages/i18n/src"), ...Object.fromEntries(["react", "react-dom", "i18next", "react-i18next"].map(name => [name, join(root, "apps/desktop/node_modules", name)])) },
      plugins: [{ name: "baseline-source-overlay", setup(plugin) {
        if (candidate === "baseline") plugin.onLoad({ filter: /\.(?:ts|tsx)$/ }, args => { const content = oldSources.get(relative(root, args.path)); return content === undefined ? undefined : { contents: content, resolveDir: dirname(args.path), loader: args.path.endsWith(".tsx") ? "tsx" : "ts" }; });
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
      for (const language of ["en", "zh-CN"]) for (const theme of ["light", "dark"]) for (const width of [1280, 390]) for (const state of ["failed", "retry"]) {
        await win.loadFile(path.join(__dirname, candidate, "index.html"));
        await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width, height: 1000, deviceScaleFactor: 1, mobile: false });
        await win.webContents.executeJavaScript("document.documentElement.dataset.theme=" + JSON.stringify(theme));
        await win.webContents.executeJavaScript("window.writeRecoveryVisual(" + JSON.stringify(language) + "," + JSON.stringify(state) + ")");
        await win.webContents.executeJavaScript("document.querySelector('.work-run-card').scrollIntoView({block:'center'})");
        const layout = await win.webContents.executeJavaScript("window.writeRecoveryLayout()");
        const label = language + "-" + theme + "-" + width + "-" + state; metrics.push({ label, ...layout });
        if (layout.rootWidth > width + 1 || layout.overflow.length || !layout.composer || !layout.pane || !layout.panel || !layout.card) throw Error("Recovery layout missing or overflowing: " + label + " " + JSON.stringify(layout));
        for (const item of [layout.panel, layout.card, layout.write, layout.retry].filter(Boolean)) if (item.x < -1 || item.right > width + 1 || item.width <= 0) throw Error("Recovery action horizontal clipping: " + label);
        if (state === "failed" && (!layout.retry || layout.status !== "failed" || layout.retry.y < -1 || layout.retry.bottom > 1001)) throw Error("Failed Retry is not visible: " + label);
        if (state === "retry" && (layout.retry || layout.status === "failed")) throw Error("Retry did not start: " + label);
        if (width > 760 && layout.main.right > layout.panel.x + 1 || width <= 760 && layout.main.bottom > layout.panel.y + 1) throw Error("Discussion overlays Work: " + label);
        if (layout.pane.bottom > layout.composer.y + 1) throw Error("Transcript overlaps shared Composer: " + label);
        const screenshot = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
        fs.writeFileSync(path.join(output, label + ".png"), Buffer.from(screenshot.data, "base64"));
      }
      fs.writeFileSync(path.join(output, "geometry.json"), JSON.stringify(metrics, null, 2));
      win.webContents.debugger.detach(); result = { scenario, variants: metrics.length };
    } else result = await win.webContents.executeJavaScript("window.writeRecoveryProbe(" + JSON.stringify(scenario) + ")");
    if (errors.length) throw Error("Console errors: " + errors.join("; "));
    if (realNetwork) throw Error("Unexpected real network: " + realNetwork);
    const final = { ...result, candidate, consoleErrors: errors.length, realNetwork };
    fs.writeFileSync(path.join(output, "result.json"), JSON.stringify(final, null, 2)); console.log("WRITE_RECOVERY_PROBE " + JSON.stringify(final)); app.exit(0);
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
  if (!process.env.NEXCUT_TEST_SCENARIOS) await t.test("old-code red: 1c41fb6 lacks automatic completed-turn format recovery", async () => {
    const result = await run("baseline", "question");
    assert.notEqual(result.code, 0, "Old renderer must fail the same public user path");
    assert.match(result.output, /Timed out: one automatic format follow-up/, result.output.slice(-6000));
  });
  const selected = process.env.NEXCUT_TEST_SCENARIOS?.split(",");
  for (const scenario of scenarios.filter(value => !selected || selected.includes(value))) await t.test(scenario, { timeout: 45000 }, async () => {
    const result = await run("current", scenario); assert.equal(result.code, 0, result.output.slice(-9000));
    const data = JSON.parse(await readFile(join(result.outputDir, "result.json"), "utf8"));
    assert.equal(data.consoleErrors, 0); assert.equal(data.realNetwork, 0);
    if (scenario === "visual") assert.equal(data.variants, 16); else { assert.equal(data.realStoreActions, true); assert.equal(data.unexpectedBoundaries, 0); }
  });
  console.log("Write recovery CDP and old-code evidence: " + temp);
});
