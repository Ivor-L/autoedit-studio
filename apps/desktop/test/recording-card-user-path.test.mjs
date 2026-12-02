import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { repositoryRoot, resolveElectronBinary } from "../../../scripts/e2e/boot.mjs";

const root = repositoryRoot();
const { build } = createRequire(join(root, "packages/agent-runtime/package.json"))("esbuild");
test("Recording card: explicit durable ASR, preserved edits, receipt recovery and localized responsive UI", { timeout: 90000 }, async () => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "recording-card-ui-"));
  await mkdir(join(temp, "home"));
  const source = await readFile(join(root, "apps/desktop/test/recording-card-user-path-fixture.tsx"), "utf8");
  await build({
    stdin: { contents: source, resolveDir: join(root, "apps/desktop/test"), sourcefile: "recording-card-user-path-fixture.tsx", loader: "tsx" },
    outfile: join(temp, "renderer.js"), bundle: true, platform: "browser", format: "esm", jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"', "import.meta.env.DEV": "false" },
    alias: { "@pi-desktop/shared": join(root, "packages/shared/src"), "@pi-desktop/i18n": join(root, "packages/i18n/src"), react: join(root, "apps/desktop/node_modules/react"), "react-dom": join(root, "apps/desktop/node_modules/react-dom"), i18next: join(root, "apps/desktop/node_modules/i18next"), "react-i18next": join(root, "apps/desktop/node_modules/react-i18next") },
    plugins: [{ name: "vite-url-assets", setup(plugin) {
      plugin.onResolve({ filter: /\?url$/ }, args => ({ path: args.path, namespace: "vite-url" }));
      plugin.onLoad({ filter: /.*/, namespace: "vite-url" }, () => ({ contents: 'export default "unused-fixture-worklet.js"', loader: "js" }));
    } }],
    loader: { ".png": "dataurl", ".woff": "dataurl", ".woff2": "dataurl", ".ttf": "dataurl" }, nodePaths: [join(root, "apps/desktop/node_modules")],
  });
  await writeFile(join(temp, "index.html"), '<!doctype html><html data-theme="dark" data-platform="darwin"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="renderer.css"></head><body><div id="root"></div><script type="module" src="renderer.js"></script></body></html>');
  await writeFile(join(temp, "main.cjs"), `
const { app, BrowserWindow } = require("electron");
const path = require("node:path"), fs = require("node:fs");
app.setPath("userData", path.join(__dirname, "profile"));
app.setPath("sessionData", path.join(__dirname, "session"));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1280, height: 900, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  const errors = [], network = [], evidence = { screenshots: [], results: {} };
  win.webContents.session.webRequest.onBeforeRequest({ urls: ["http://*/*", "https://*/*"] }, (details, cb) => { network.push(details.url); cb({ cancel: true }); });
  win.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  win.webContents.on("console-message", event => { if (event.level === "error") errors.push(event.message); });
  win.webContents.debugger.attach("1.3");
  const cdp = (method, params) => win.webContents.debugger.sendCommand(method, params);
  const run = async code => { console.log("RECORDING_STAGE " + code.slice(0, 100)); return win.webContents.executeJavaScript(code); };
  win.webContents.debugger.on("message", (_event, method, params) => { if (method === "Runtime.exceptionThrown") errors.push(JSON.stringify(params.exceptionDetails)); });
  const advance = async () => {
    const done = new Promise(resolve => {
      const listener = (_event, method) => { if (method === "Emulation.virtualTimeBudgetExpired") { win.webContents.debugger.removeListener("message", listener); resolve(); } };
      win.webContents.debugger.on("message", listener);
    });
    await cdp("Emulation.setVirtualTimePolicy", { policy: "advance", budget: 20000 }); await done;
    await cdp("Emulation.setVirtualTimePolicy", { policy: "pause" });
    await run("window.recordingProbe.quiet()");
    await cdp("Emulation.setVirtualTimePolicy", { policy: "advance" });
  };
  try {
    console.log("RECORDING_STAGE loading");
    await win.loadFile(path.join(__dirname, "index.html"));
    await cdp("Runtime.enable");
    await run('new Promise((resolve, reject) => { const end = performance.now() + 8000; const ready = () => { if (window.recordingProbe) resolve(); else if (performance.now() > end) reject(new Error("Fixture did not boot")); else setTimeout(ready, 10); }; ready(); })');
    evidence.results.success = await run("window.recordingProbe.success()");
    await run("window.recordingProbe.concurrentEdit()");
    for (const status of ["failed", "needs_confirmation", "lost-ack", "observed-failed", "observed-needs_confirmation"]) {
      evidence.results[status] = await run("window.recordingProbe.terminal(" + JSON.stringify(status) + ")");
      await advance(); await run("window.recordingProbe.recover()");
    }
    await run("window.recordingProbe.quoteFailure()");
    await run("window.recordingProbe.insufficientQuote()");
    for (const language of ["en", "zh-CN"]) {
      await run("window.recordingProbe.screenshot(" + JSON.stringify(language) + ")");
      for (const width of [1280, 390]) {
        await cdp("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: width === 390 });
        await run("new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))");
        const layout = await run('(() => { const card = document.querySelector("[data-recording-transcription]").getBoundingClientRect(); const button = document.querySelector("[data-action=transcribe-recording]").getBoundingClientRect(); return { width:document.documentElement.clientWidth, scroll:document.documentElement.scrollWidth, cardLeft:card.left, cardRight:card.right, buttonWidth:button.width, buttonRight:button.right }; })()');
        if (layout.scroll > layout.width || layout.cardLeft < 0 || layout.cardRight > layout.width || layout.buttonWidth <= 0 || layout.buttonRight > layout.width) throw new Error("Responsive overflow: " + JSON.stringify(layout));
        const name = "recording-" + language + "-" + width + ".png";
        const screenshot = await cdp("Page.captureScreenshot", { format: "png" });
        fs.writeFileSync(path.join(__dirname, name), Buffer.from(screenshot.data, "base64"));
        evidence.screenshots.push({ name, language, width, mobile: width === 390, layout });
      }
    }
    evidence.results.totals = await run("window.recordingProbe.result()");
    evidence.consoleErrors = errors; evidence.network = network;
    fs.writeFileSync(path.join(__dirname, "evidence.json"), JSON.stringify(evidence, null, 2));
    if (network.length) throw new Error("Unexpected real network: " + network.join(", "));
    if (errors.length) throw new Error("Console errors: " + errors.join("\\n"));
    console.log("RECORDING_CARD_PROBE " + JSON.stringify(evidence.results)); app.exit(0);
  } catch (error) {
    fs.writeFileSync(path.join(__dirname, "failure.json"), JSON.stringify({ error: String(error?.stack ?? error), errors, network, evidence }, null, 2));
    try { fs.writeFileSync(path.join(__dirname, "failure.png"), (await win.webContents.capturePage()).toPNG()); } catch {}
    console.error(error?.stack ?? error); app.exit(1);
  }
});`);
  const env = { ...process.env, HOME: join(temp, "home") }; delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(resolveElectronBinary(root).electronBinary, [join(temp, "main.cjs")], { env, stdio: ["ignore", "pipe", "pipe"] });
  let output = "";
  for (const stream of [child.stdout, child.stderr]) { stream.setEncoding("utf8"); stream.on("data", chunk => { output += chunk; }); }
  const timer = setTimeout(() => child.kill("SIGKILL"), 75000);
  let code;
  try { code = await new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); }); }
  finally { clearTimeout(timer); await writeFile(join(temp, "electron.log"), output); }
  console.log("Recording card CDP evidence: " + temp);
  assert.equal(code, 0, output.slice(-8000));
  assert.match(output, /RECORDING_CARD_PROBE/);
  const evidence = JSON.parse(await readFile(join(temp, "evidence.json"), "utf8"));
  assert.deepEqual(evidence.consoleErrors, []);
  assert.deepEqual(evidence.network, []);
  assert.equal(evidence.screenshots.length, 4);
  assert.equal(evidence.results.totals.scenarios, 10);
});
