import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = fileURLToPath(new URL("../../..", import.meta.url));
const { build } = createRequire(join(root, "packages/agent-runtime/package.json"))("esbuild");
const scenarios = ["loading-result", "success", "homepage", "blocks", "credits", "lost", "malformed", "malformedRead", "malformedJobRead", "staleJobRead", "timeout", "failed", "stale", "staleAdmission", "unknown", "delete", "animation", "visual"];

test("profile generation: real guided creation, app observation, sourced editing and explicit recovery", { timeout: 240000 }, async t => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "profile-generation-ui-"));
  await build({
    entryPoints: [join(root, "apps/desktop/test/profile-generation-user-path-fixture.tsx")], outfile: join(temp, "renderer.js"), bundle: true, platform: "browser", format: "esm", jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"', "import.meta.env.DEV": "false" },
    alias: Object.fromEntries(["react", "react-dom", "i18next", "react-i18next"].map(name => [name, join(root, "apps/desktop/node_modules", name)])),
    plugins: [{ name: "url-assets", setup(plugin) {
      plugin.onResolve({ filter: /\?url$/ }, args => ({ path: args.path, namespace: "url" }));
      plugin.onLoad({ filter: /.*/, namespace: "url" }, () => ({ contents: 'export default "unused.js"', loader: "js" }));
    } }], loader: { ".png": "dataurl", ".woff2": "dataurl", ".woff": "dataurl", ".ttf": "dataurl" }, nodePaths: [join(root, "apps/desktop/node_modules")],
  });
  const assets = join(root, "apps/desktop/out/renderer/assets");
  const css = (await readdir(assets)).find(name => /^index-.*\.css$/.test(name));
  assert.ok(css, "Built full application stylesheet is required; no CSS-only approximation");
  await writeFile(join(temp, "global.css"), await readFile(join(assets, css)));
  await writeFile(join(temp, "index.html"), '<!doctype html><html data-theme="dark" data-platform="darwin"><meta charset="utf-8"><link rel="stylesheet" href="global.css"><link rel="stylesheet" href="renderer.css"><style>html,body,#root{margin:0;height:100%;width:100%;overflow:hidden}.cf-profiles-page{padding-top:28px}</style><body><div id="root"></div><script type="module" src="renderer.js"></script></body></html>');
  await writeFile(join(temp, "main.cjs"), `
const { app, BrowserWindow, session } = require("electron");
const fs = require("node:fs"), path = require("node:path");
const scenario = process.argv[2], output = process.argv[3];
app.setPath("userData", path.join(output, "profile"));
app.whenReady().then(async () => {
  let realNetwork = 0;
  session.defaultSession.webRequest.onBeforeRequest({ urls: ["http://*/*", "https://*/*", "ws://*/*", "wss://*/*"] }, (_request, done) => { realNetwork++; done({ cancel: true }); });
  const win = new BrowserWindow({ show: false, width: 1280, height: 1000, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  const errors = [];
  win.webContents.on("console-message", event => { if (event.level === "error") errors.push(event.message); });
  try {
    await win.loadFile(path.join(__dirname, "index.html"));
    let result;
    if (scenario === "animation") {
      win.webContents.debugger.attach("1.3");
      const samples = []; let screenshots = 0;
      const probe = phase => win.webContents.executeJavaScript("window.profileGenerationAnimation(" + JSON.stringify(phase) + ")");
      const snapshot = async (width, phase) => {
        const sample = await probe(phase), geometry = await win.webContents.executeJavaScript("window.profileGenerationLayout()");
        if (geometry.documentWidth > width || geometry.scrollWidth > geometry.clientWidth + 1 || geometry.container.x < -1 || geometry.container.right > width + 1) throw Error("Result-only layout overflow: " + width + "/" + phase);
        for (const button of geometry.buttons) if (button.x < -1 || button.right > width + 1 || button.width < 1 || button.height < 1) throw Error("Result-only action overflow: " + width + "/" + phase);
        samples.push({ width, ...sample, geometry });
        const shot = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png" });
        fs.writeFileSync(path.join(output, width + "-" + phase + ".png"), Buffer.from(shot.data, "base64")); screenshots++;
        return sample;
      };
      for (const width of [1280, 390]) {
        await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width, height: 1000, deviceScaleFactor: 1, mobile: false });
        await win.webContents.debugger.sendCommand("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] });
        await win.loadFile(path.join(__dirname, "index.html"));
        const initial = await probe("loading");
        await new Promise(resolve => setTimeout(resolve, 250));
        const loading = await snapshot(width, "running");
        if (!loading.loading || loading.dimensions !== 0 || loading.busy !== "true" || loading.animation !== "cf-profile-loading-spin" || loading.reducedMotion || loading.animationTime <= initial.animationTime || loading.transform === initial.transform) throw Error("Loader does not actually animate: " + width);
        await win.webContents.debugger.sendCommand("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
        const reduced = await snapshot(width, "reduced");
        if (!reduced.loading || !reduced.reducedMotion || reduced.animation !== "none" || reduced.animationTime !== null) throw Error("Reduced motion must retain status without animation: " + width);
        const completed = await snapshot(width, "completed");
        if (completed.loading || completed.dimensions !== 6 || completed.mutations !== 2) throw Error("Observation failed to replace loader with six dimensions: " + width);
      }
      win.webContents.debugger.detach(); result = { scenario, screenshots, samples, noRealNetwork: true, noAgent: true };
    } else if (scenario === "visual") {
      win.webContents.debugger.attach("1.3");
      let screenshots = 0;
      for (const language of ["en", "zh-CN"]) for (const theme of ["light", "dark"]) for (const width of [1280, 390]) {
        await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width, height: 1000, deviceScaleFactor: 1, mobile: false });
        await win.webContents.executeJavaScript("document.documentElement.dataset.theme=" + JSON.stringify(theme));
        for (const view of ["detail", "generating", "credits"]) {
          await win.webContents.executeJavaScript("window.profileGenerationVisual(" + JSON.stringify(language) + "," + JSON.stringify(view) + ")");
          const geometry = await win.webContents.executeJavaScript("window.profileGenerationLayout()");
          fs.writeFileSync(path.join(output, language + "-" + theme + "-" + width + "-" + view + ".json"), JSON.stringify(geometry, null, 2));
          if (geometry.documentWidth > width || geometry.scrollWidth > geometry.clientWidth + 1 || geometry.container.x < -1 || geometry.container.right > width + 1 || geometry.cards !== 2 || (view === "detail" && geometry.sourcedFields < 12)) throw Error("Responsive geometry failed: " + language + "/" + theme + "/" + width + "/" + view);
          for (const button of geometry.buttons) if (button.x < -1 || button.right > width + 1 || button.width < 1 || button.height < 1) throw Error("Action overflow: " + language + "/" + theme + "/" + width + "/" + view);
          const shot = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
          fs.writeFileSync(path.join(output, language + "-" + theme + "-" + width + "-" + view + ".png"), Buffer.from(shot.data, "base64")); screenshots++;
        }
      }
      win.webContents.debugger.detach(); result = { scenario, screenshots, noRealNetwork: true, noAgent: true };
    } else result = await win.webContents.executeJavaScript("window.profileGenerationProbe(" + JSON.stringify(scenario) + ")");
    if (errors.length) throw Error("Renderer console errors: " + errors.length + " (" + errors.join("; ") + ")");
    if (realNetwork) throw Error("Blocked unexpected real network requests: " + realNetwork);
    fs.writeFileSync(path.join(output, "result.json"), JSON.stringify({ ...result, consoleErrors: errors.length, realNetwork }, null, 2));
    console.log("PROFILE_GENERATION_PROBE " + JSON.stringify({ ...result, consoleErrors: errors.length, realNetwork })); app.exit(0);
  } catch (error) { console.error(error.stack || error); app.exit(1); }
});
`);
  const selected = process.env.NEXCUT_TEST_SCENARIOS?.split(",");
  for (const scenario of scenarios.filter(value => selected ? selected.includes(value) : !process.env.NEXCUT_TARGETED_ONLY || value !== "visual")) await t.test(scenario, { timeout: 45000 }, async () => {
    const outputDir = join(temp, scenario); await mkdir(join(outputDir, "home"), { recursive: true });
    const env = { ...process.env, HOME: join(outputDir, "home") }; delete env.ELECTRON_RUN_AS_NODE;
    const child = spawn(join(root, "apps/desktop/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron"), [join(temp, "main.cjs"), scenario, outputDir], { env, stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    for (const stream of [child.stdout, child.stderr]) { stream.setEncoding("utf8"); stream.on("data", chunk => { output += chunk; }); }
    const timer = setTimeout(() => child.kill("SIGKILL"), 40000);
    let code;
    try { code = await new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); }); } finally { clearTimeout(timer); }
    assert.equal(code, 0, output.slice(-9000));
    const line = output.split(/\r?\n/).find(value => value.startsWith("PROFILE_GENERATION_PROBE "));
    assert.ok(line, "Missing controlled renderer probe result");
    const result = JSON.parse(line.slice("PROFILE_GENERATION_PROBE ".length));
    assert.equal(result.noRealNetwork, true); assert.equal(result.noAgent, true); assert.equal(result.realNetwork, 0); assert.equal(result.consoleErrors, 0);
    if (scenario === "visual") assert.equal(result.screenshots, 24);
    if (scenario === "animation") { assert.equal(result.screenshots, 6); assert.equal(result.samples.length, 6); }
  });
  console.log("Profile generation CDP evidence: " + temp);
});
