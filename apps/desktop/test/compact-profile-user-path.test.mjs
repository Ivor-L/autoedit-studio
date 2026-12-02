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

test("guided profiles: card detail and four-step create/edit paths preserve hidden data, owner/revision safety and bounded bilingual layout", { timeout: 90000 }, async () => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "compact-profile-ui-"));
  await mkdir(join(temp, "home"));
  await build({ entryPoints: [join(root, "apps/desktop/test/compact-profile-fixture.tsx")], outfile: join(temp, "renderer.js"), bundle: true, platform: "browser", format: "esm", jsx: "automatic", define: { "process.env.NODE_ENV": '"production"', "import.meta.env.DEV": "false" }, alias: Object.fromEntries(["react", "react-dom", "i18next", "react-i18next"].map(name => [name, join(root, "apps/desktop/node_modules", name)])), loader: { ".png": "dataurl", ".woff2": "dataurl", ".woff": "dataurl", ".ttf": "dataurl" }, nodePaths: [join(root, "apps/desktop/node_modules")] });
  const assets = join(root, "apps/desktop/out/renderer/assets"), css = (await readdir(assets)).find(name => /^index-.*\.css$/.test(name));
  assert.ok(css, "Complete built app stylesheet required");
  await writeFile(join(temp, "global.css"), await readFile(join(assets, css)));
  await writeFile(join(temp, "index.html"), '<!doctype html><html data-theme="dark" data-platform="darwin"><meta charset="utf-8"><link rel="stylesheet" href="global.css"><link rel="stylesheet" href="renderer.css"><style>html,body,#root{margin:0;height:100%;width:100%;overflow:hidden}</style><body><div id="root"></div><script type="module" src="renderer.js"></script></body></html>');
  await writeFile(join(temp, "main.cjs"), `
const { app, BrowserWindow, session } = require("electron");
const fs = require("node:fs"), path = require("node:path");
app.setPath("userData", path.join(__dirname, "profile"));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1280, height: 900, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  const errors = [], network = [], metrics = [];
  session.defaultSession.webRequest.onBeforeRequest((details, done) => { if (/^https?:/.test(details.url)) { network.push(details.url); done({ cancel: true }); } else done({}); });
  win.webContents.on("console-message", event => { if (event.level === "error") errors.push(event.message); });
  win.webContents.on("render-process-gone", (_, details) => errors.push(JSON.stringify(details)));
  try {
    await win.loadFile(path.join(__dirname, "index.html"));
    const result = await win.webContents.executeJavaScript("window.compactProbe()");
    win.webContents.debugger.attach("1.3");
    for (const language of ["en", "zh-CN"]) for (const theme of ["dark", "light"]) for (const width of [1280, 390]) for (const mode of ["create", "edit", "detail"]) for (const step of (mode === "detail" ? [0] : [0, 1, 2, 3])) {
      await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
      await win.webContents.executeJavaScript("document.documentElement.dataset.theme=" + JSON.stringify(theme));
      await win.webContents.executeJavaScript("window.compactView(" + [language, mode, step].map(JSON.stringify).join(",") + ")");
      const layout = await win.webContents.executeJavaScript("window.compactLayout()");
      const key = [language, theme, width, mode, "step" + step].join("-");
      metrics.push({ key, ...layout });
      const bad = layout.dialog.x < 0 || layout.dialog.y < 0 || layout.dialog.right > width || layout.dialog.bottom > 900 || layout.footer.bottom > 900 || layout.body.scrollWidth > layout.body.clientWidth + 1 || layout.documentWidth > width || layout.controls.some(r => r.x < layout.dialog.x || r.right > layout.dialog.right + 1 || r.width < 20);
      if (bad) throw Error("Invalid compact layout " + key + ": " + JSON.stringify(layout));
      const image = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
      fs.writeFileSync(path.join(__dirname, key + ".png"), Buffer.from(image.data, "base64"));
    }
    // Exercise native keyboard navigation and IME composition, not synthetic click-only focus.
    await win.webContents.executeJavaScript('window.compactView("en", "create", 0)');
    await win.webContents.executeJavaScript('document.querySelector(".cf-profile-form input").focus()');
    await win.webContents.debugger.sendCommand("Input.imeSetComposition", { text: "科学", selectionStart: 2, selectionEnd: 2 });
    await win.webContents.debugger.sendCommand("Input.insertText", { text: "科学" });
    if (!await win.webContents.executeJavaScript('document.querySelector(".cf-profile-form input").value.includes("科学") && document.querySelector("[data-profile-step]").dataset.profileStep === "0"')) throw Error("IME composition submitted or lost text");
    await win.webContents.executeJavaScript('document.querySelector("[data-action=profile-next]").focus()');
    await win.webContents.debugger.sendCommand("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    if (!await win.webContents.executeJavaScript('document.activeElement === document.querySelector(".autoedit-dialog-head button")')) throw Error("Dialog focus escaped");
    const cardClick = await win.webContents.executeJavaScript('window.compactCardClick()');
    await win.webContents.debugger.sendCommand("Input.dispatchMouseEvent", { type: "mousePressed", x: cardClick.x, y: cardClick.y, button: "left", clickCount: 1 });
    await win.webContents.debugger.sendCommand("Input.dispatchMouseEvent", { type: "mouseReleased", x: cardClick.x, y: cardClick.y, button: "left", clickCount: 1 });
    await new Promise(resolve => setTimeout(resolve, 80));
    if (!await win.webContents.executeJavaScript('!!document.querySelector("[data-profile-detail]") && !document.querySelector("[data-profile-editor]")')) throw Error("Real whole-card click did not open detail");
    win.webContents.debugger.detach();
    if (errors.length || network.length) throw Error(JSON.stringify({ errors, network }));
    fs.writeFileSync(path.join(__dirname, "layout-metrics.json"), JSON.stringify(metrics, null, 2));
    fs.writeFileSync(path.join(__dirname, "console.json"), JSON.stringify({ errors, network }, null, 2));
    fs.writeFileSync(path.join(__dirname, "result.json"), JSON.stringify(result, null, 2));
    console.log("COMPACT_PROFILE_PROBE " + JSON.stringify({ ...result, layoutCases: metrics.length })); app.exit(0);
  } catch (error) { fs.writeFileSync(path.join(__dirname, "failure.json"), JSON.stringify({ message: error.stack, metrics, errors, network }, null, 2)); console.error(error.stack || error); app.exit(1); }
});`);
  const env = { ...process.env, HOME: join(temp, "home") }; delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(join(root, "apps/desktop/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron"), [join(temp, "main.cjs")], { env, stdio: ["ignore", "pipe", "pipe"] });
  let output = ""; for (const stream of [child.stdout, child.stderr]) { stream.setEncoding("utf8"); stream.on("data", chunk => { output += chunk; }); }
  const timer = setTimeout(() => child.kill("SIGKILL"), 80000);
  let code; try { code = await new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); }); } finally { clearTimeout(timer); }
  console.log("Compact profile artifacts: " + temp);
  assert.equal(code, 0, output.slice(-12000));
  const line = output.split(/\r?\n/).find(value => value.startsWith("COMPACT_PROFILE_PROBE ")); assert.ok(line, output);
  const result = JSON.parse(line.slice("COMPACT_PROFILE_PROBE ".length)); assert.equal(result.scenarios.length, 5); assert.equal(result.layoutCases, 72); assert.equal(result.noRealNetwork, true);
});
