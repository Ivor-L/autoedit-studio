import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { createElement } from "react";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";
import { repositoryRoot, resolveElectronBinary } from "../../../scripts/e2e/boot.mjs";
const root = repositoryRoot();
const { build } = createRequire(join(root, "packages/agent-runtime/package.json"))("esbuild");

test("account surfaces: opaque modal and integrated profile, credit and logout actions", { timeout: 90000 }, async () => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "account-surface-ui-"));
  await mkdir(join(temp, "home"));
  await build({
    stdin: { contents: await readFile(join(root, "scripts/e2e/account-surface.tsx"), "utf8"), resolveDir: join(root, "scripts/e2e"), sourcefile: "account-surface.tsx", loader: "tsx" },
    outfile: join(temp, "renderer.js"), bundle: true, platform: "browser", format: "esm", jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"', "import.meta.env.DEV": "false" },
    alias: Object.fromEntries(["react", "react-dom", "i18next", "react-i18next"].map((name) => [name, join(root, "apps/desktop/node_modules", name)])),
    plugins: [{ name: "vite-url-assets", setup(plugin) {
      plugin.onResolve({ filter: /\?url$/ }, (args) => ({ path: args.path, namespace: "vite-url" }));
      plugin.onLoad({ filter: /.*/, namespace: "vite-url" }, () => ({ contents: 'export default "unused-fixture-worklet.js"', loader: "js" }));
    } }], loader: { ".png": "dataurl" }, nodePaths: [join(root, "apps/desktop/node_modules")],
  });
  const assets = join(root, "apps/desktop/out/renderer/assets");
  const css = (await readdir(assets)).find((name) => /^index-.*\.css$/.test(name));
  assert.ok(css, "Existing renderer CSS build required");
  await writeFile(join(temp, "global.css"), await readFile(join(assets, css)));
  await writeFile(join(temp, "index.html"), '<!doctype html><html data-theme="dark" data-platform="darwin"><meta charset="utf-8"><link rel="stylesheet" href="global.css"><link rel="stylesheet" href="renderer.css"><body><div id="root"></div><script type="module" src="renderer.js"></script></body></html>');
  await writeFile(join(temp, "main.cjs"), `
const { app, BrowserWindow } = require("electron");
const path = require("node:path"), fs = require("node:fs");
app.setPath("userData", path.join(__dirname, "profile"));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: process.platform === "linux", width: 1280, height: 1000, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  const errors = [];
  win.webContents.on("console-message", (event) => { console.error(event.message); if (event.level === "error") errors.push(event.message); });
  try {
    await win.loadFile(path.join(__dirname, "index.html"));
    const result = await win.webContents.executeJavaScript("window.accountSurfaceProbe()");
    win.webContents.debugger.attach("1.3");
    await win.webContents.debugger.sendCommand("Runtime.enable");
    win.webContents.debugger.on("message", (_event, method, params) => { if (method === "Runtime.exceptionThrown") errors.push(JSON.stringify(params.exceptionDetails)); });
    await win.webContents.debugger.sendCommand("Emulation.setFocusEmulationEnabled", { enabled: true });
    if (process.env.NEXCUT_TARGETED_ONLY) {
      await win.webContents.executeJavaScript('window.accountSurfaceScreenshot("account")');
      const screenshot = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png" });
      fs.writeFileSync(path.join(__dirname, "account-targeted.png"), Buffer.from(screenshot.data, "base64"));
    }
    if (!process.env.NEXCUT_TARGETED_ONLY) for (const theme of ["dark", "light"]) {
    await win.webContents.executeJavaScript('document.documentElement.dataset.theme = ' + JSON.stringify(theme));
    for (const sidebarWidth of [240, 275, 360]) {
      await win.webContents.executeJavaScript('window.accountSurfaceLayout(' + sidebarWidth + ')');
    }
    for (const mode of ["account", "profile", "modal"]) {
      await win.webContents.executeJavaScript("window.accountSurfaceScreenshot(" + JSON.stringify(mode) + ")");
      for (const width of [1280, 390]) {
        await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width, height: 1000, deviceScaleFactor: 1, mobile: false });
        await win.webContents.executeJavaScript('window.accountSurfaceScreenshot(' + JSON.stringify(mode) + ')');
        const metrics = await win.webContents.executeJavaScript('({ width: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth, panels: document.querySelectorAll("[role=dialog]").length })');
        if (metrics.scroll > metrics.width || metrics.panels !== 1) throw new Error("Account surface layout overflow: " + JSON.stringify(metrics));
        if (mode === "account") {
          await win.webContents.debugger.sendCommand("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
          await win.webContents.debugger.sendCommand("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
          await win.webContents.executeJavaScript('document.querySelector("[data-action=edit-profile]").focus()');
          const focus = await win.webContents.executeJavaScript('document.activeElement.matches(":focus-visible") && getComputedStyle(document.activeElement).outlineWidth === "2px"');
          if (!focus) throw new Error("Account identity needs visible keyboard focus");
          await win.webContents.debugger.sendCommand("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\\r", unmodifiedText: "\\r" });
          await win.webContents.debugger.sendCommand("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
          const editing = await win.webContents.executeJavaScript('Boolean(document.querySelector(".autoedit-profile-editor"))');
          if (!editing) throw new Error("Keyboard identity activation must open profile editing");
          await win.webContents.executeJavaScript('document.querySelector(".autoedit-profile-editor .autoedit-account-actions button:first-child").click()');
        }
        const screenshot = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
        fs.writeFileSync(path.join(__dirname, "surface-" + theme + "-" + mode + "-" + width + ".png"), Buffer.from(screenshot.data, "base64"));
      }
    }
    }
    win.webContents.debugger.detach();
    if (errors.length) throw new Error("Renderer console errors: " + errors.join("\\n"));
    console.log("ACCOUNT_SURFACE_PROBE " + JSON.stringify(result)); app.exit(0);
  } catch (error) { console.error(error?.stack ?? error); app.exit(1); }
});
`);
  const env = { ...process.env, HOME: join(temp, "home") }; delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(resolveElectronBinary(root).electronBinary, [join(temp, "main.cjs")], { env, stdio: ["ignore", "pipe", "pipe"] });
  let output = "";
  for (const stream of [child.stdout, child.stderr]) { stream.setEncoding("utf8"); stream.on("data", (chunk) => { output += chunk; }); }
  const timer = setTimeout(() => child.kill("SIGKILL"), 75000);
  let code;
  try { code = await new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); }); }
  finally { clearTimeout(timer); }
  assert.equal(code, 0, output.slice(-12000));
  const line = output.split(/\r?\n/).find((entry) => entry.startsWith("ACCOUNT_SURFACE_PROBE "));
  assert.ok(line, output.slice(-12000));
  const result = JSON.parse(line.slice("ACCOUNT_SURFACE_PROBE ".length));
  assert.deepEqual(result, { profile: true, failureRetry: true, topup: true, logout: true, noRealNetwork: true });
  console.log("Account surface UI artifacts: " + temp);
});
