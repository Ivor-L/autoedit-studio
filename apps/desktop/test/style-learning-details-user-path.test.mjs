import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { mkdtemp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { repositoryRoot, resolveElectronBinary } from "../../../scripts/e2e/boot.mjs";

const root = repositoryRoot(), baseline = "180ccea";
const { build } = createRequire(join(root, "packages/agent-runtime/package.json"))("esbuild");
const scenarios = ["adopt", "composer", "402", "timeout", "malformed-proposal", "confirmation-402", "confirmation-timeout", "malformed-confirmation", "duplicate", "late-account", "late-account-silent", "late-unmount", "visual"];
const sha = value => createHash("sha256").update(value).digest("hex");

test("P2.5 public StyleLearningPanel proposal adoption", { timeout: 240000 }, async t => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "style-learning-ui-"));
  console.log("Style learning CDP and old-code evidence: " + temp);
  const fixturePath = "apps/desktop/test/style-learning-details-user-path-fixture.tsx";
  const source = await readFile(join(root, fixturePath), "utf8"), oldPath = "apps/desktop/src/features/content-factory/StyleLearningPanel.tsx";
  const oldSource = execFileSync("git", ["show", baseline + ":" + oldPath], { cwd: root, encoding: "utf8" });
  const overlay = join(temp, "baseline/source-overlay", oldPath); await mkdir(dirname(overlay), { recursive: true }); await writeFile(overlay, oldSource);
  const assets = join(root, "apps/desktop/out/renderer/assets"), css = (await readdir(assets)).filter(name => /^index-.*\.css$/.test(name)).sort();
  assert.equal(css.length, 1, "Exactly one full built global application CSS asset required");
  const globalCss = await readFile(join(assets, css[0]));
  const paths = [fixturePath, "apps/desktop/test/style-learning-details-user-path.test.mjs", oldPath, "apps/desktop/src/features/content-factory/styleDiscussion.ts", "apps/desktop/src/features/content-factory/styleRuleAdoption.ts", "packages/shared/src/nexcut-style-learning.ts", "apps/desktop/src/features/content-factory/style-learning.css"];
  const hashes = Object.fromEntries(await Promise.all(paths.map(async path => [path, sha(await readFile(join(root, path)))])));
  await writeFile(join(temp, "source-hashes.json"), JSON.stringify({ baseline, baselinePanelSha256: sha(oldSource), current: hashes, globalCss: { path: relative(root, join(assets, css[0])), sha256: sha(globalCss) }, overlayOnly: oldPath }, null, 2));
  for (const candidate of ["baseline", "current"]) {
    const output = join(temp, candidate); await mkdir(output, { recursive: true });
    const result = await build({ stdin: { contents: source, resolveDir: join(root, "apps/desktop/test"), sourcefile: "style-learning-details-user-path-fixture.tsx", loader: "tsx" }, outfile: join(output, "renderer.js"), bundle: true, platform: "browser", format: "esm", jsx: "automatic", metafile: true,
      define: { "process.env.NODE_ENV": '"production"', "import.meta.env.DEV": "false" },
      alias: { "@pi-desktop/i18n": join(root, "packages/i18n/src"), ...Object.fromEntries(["react", "react-dom", "i18next", "react-i18next"].map(name => [name, join(root, "apps/desktop/node_modules", name)])) },
      plugins: [{ name: "baseline-panel-only", setup(plugin) {
        if (candidate === "baseline") plugin.onLoad({ filter: /StyleLearningPanel\.tsx$/ }, args => relative(root, args.path) === oldPath ? { contents: oldSource, resolveDir: dirname(args.path), loader: "tsx" } : undefined);
      } }, { name: "url-assets", setup(plugin) {
        plugin.onResolve({ filter: /\?url$/ }, args => ({ path: args.path, namespace: "url" }));
        plugin.onLoad({ filter: /.*/, namespace: "url" }, () => ({ contents: 'export default "unused-fixture-worklet.js"', loader: "js" }));
      } }], loader: { ".png": "dataurl", ".woff": "dataurl", ".woff2": "dataurl", ".ttf": "dataurl" }, nodePaths: [join(root, "apps/desktop/node_modules")],
    });
    await writeFile(join(output, "metafile.json"), JSON.stringify(result.metafile, null, 2));
    const inputHashes = Object.fromEntries(await Promise.all(Object.keys(result.metafile.inputs).filter(path => !path.startsWith("url:") && !path.startsWith("<")).map(async path => [path, sha(await readFile(join(root, path)))])));
    await writeFile(join(output, "input-hashes.json"), JSON.stringify(inputHashes, null, 2));
    await writeFile(join(output, "global.css"), globalCss);
    await writeFile(join(output, "index.html"), '<!doctype html><html data-theme="dark" data-platform="darwin"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="global.css"><link rel="stylesheet" href="renderer.css"><style>html,body,#root{min-height:100%;margin:0}.fixture-shell{min-height:100vh}.fixture-content{padding:20px;min-width:0;box-sizing:border-box;width:100%}</style><body><div id="root"></div><script type="module" src="renderer.js"></script></body></html>');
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
        await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width, height: 1000, deviceScaleFactor: 1, mobile: false });
        await win.loadFile(path.join(__dirname, candidate, "index.html"));
        await win.webContents.executeJavaScript("document.documentElement.dataset.theme=" + JSON.stringify(theme));
        for (const stage of ["proposal", "adopted"]) {
          if (stage === "adopted") {
            const p = metrics.at(-1).target, x = p.x + p.width / 2, y = p.y + p.height / 2;
            await win.webContents.debugger.sendCommand("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
            await win.webContents.debugger.sendCommand("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
          }
          const layout = await win.webContents.executeJavaScript(stage === "proposal" ? "window.styleLearningVisual(" + JSON.stringify(language) + ")" : "window.styleLearningVisualAdopt()");
          const label = language + "-" + theme + "-" + width + "-" + stage; metrics.push({ variant: label, ...layout });
          const r = layout.target;
          const screenshot = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
          fs.writeFileSync(path.join(output, label + ".png"), Buffer.from(screenshot.data, "base64"));
          fs.writeFileSync(path.join(output, "geometry.json"), JSON.stringify(metrics, null, 2));
          if (layout.rootWidth > width + 1 || layout.overflow.length || r.x < -1 || r.right > width + 1 || r.y < -1 || r.bottom > 1001 || r.width < 24 || r.height < 24 || layout.disabled || !layout.hitTarget || layout.modelPrompts) throw Error("Adoption target clipped, disabled or overflowing: " + label + " " + JSON.stringify(layout));
          const expected = stage === "proposal" ? (language === "en" ? "Adopt" : "采用") : (language === "en" ? "Revoke" : "撤销");
          if (layout.label !== expected || (stage === "adopted" && !layout.adopted)) throw Error("Adoption localization/state: " + label);
        }
      }
      win.webContents.debugger.detach(); result = { scenario, variants: 8, screenshots: metrics.length };
    } else result = await win.webContents.executeJavaScript("window.styleLearningProbe(" + JSON.stringify(scenario) + ")");
    if (errors.length) throw Error("Console errors: " + errors.join("; "));
    if (realNetwork) throw Error("Unexpected real network: " + realNetwork);
    const final = { ...result, candidate, consoleErrors: errors.length, realNetwork };
    fs.writeFileSync(path.join(output, "result.json"), JSON.stringify(final, null, 2)); console.log("STYLE_LEARNING_PROBE " + JSON.stringify(final)); app.exit(0);
  } catch (error) { const trace = await win.webContents.executeJavaScript("window.styleLearningTrace?.()").catch(() => null); fs.writeFileSync(path.join(output, "failure.json"), JSON.stringify({ candidate, scenario, message: error.message, consoleErrors: errors, realNetwork, trace }, null, 2)); console.error(error.stack || error); app.exit(1); }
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
  await t.test("old-code red: 180ccea needs a second Adopt", async () => {
    const result = await run("baseline", "adopt");
    assert.notEqual(result.code, 0, "Baseline panel must fail the same public journey");
    assert.match(result.output, /P2\.5: one proposal Adopt visibly shows Adopted on the rule without a second Adopt/, result.output.slice(-6000));
    const failure = JSON.parse(await readFile(join(result.outputDir, "failure.json"), "utf8"));
    assert.deepEqual(failure.consoleErrors, []); assert.equal(failure.realNetwork, 0);
  });
  for (const scenario of scenarios) await t.test(scenario, { timeout: 45000 }, async () => {
    const result = await run("current", scenario); assert.equal(result.code, 0, result.output.slice(-9000));
    const data = JSON.parse(await readFile(join(result.outputDir, "result.json"), "utf8"));
    assert.equal(data.consoleErrors, 0); assert.equal(data.realNetwork, 0);
    if (scenario === "visual") { assert.equal(data.variants, 8); assert.equal(data.screenshots, 16); }
    else { assert.equal(data.realActions, true); assert.equal(data.ipcHttpEdgesOnly, true); assert.equal(data.noPolling, true); assert.equal(data.unexpectedBoundaries, 0); }
  });
});
