import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { repositoryRoot, resolveElectronBinary } from "../../../scripts/e2e/boot.mjs";

const root = repositoryRoot();
const { build } = createRequire(join(root, "packages/agent-runtime/package.json"))("esbuild");
test("project Agent dock uses actual Composer/transcript, scoped feedback and explicit canonical revisions", { timeout: 90000 }, async () => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "project-agent-ui-"));
  await mkdir(join(temp, "home"));
  const source = (await readFile(join(root, "scripts/e2e/project-agent-fixture.tsx"), "utf8"))
    .replace('from "../../apps/desktop/src/features/content-factory/ProjectAgent"', 'from "../../apps/desktop/src/features/content-factory/ProjectAgent.tsx"')
    .replace(".cf-project-agent > [role=\"alert\"]", ".cf-project-agent [role=\"alert\"]");
  const oldAgent = execFileSync("git", ["show", "c75da15:apps/desktop/src/features/content-factory/ProjectAgent.tsx"], { cwd: root, encoding: "utf8" });
  const oldCss = execFileSync("git", ["show", "c75da15:apps/desktop/src/features/content-factory/project-agent.css"], { cwd: root, encoding: "utf8" });
  await writeFile(join(temp, "baseline-ProjectAgent.tsx"), oldAgent);
  await writeFile(join(temp, "baseline-project-agent.css"), oldCss);
  const options = {
    stdin: { contents: source, resolveDir: join(root, "scripts/e2e"), sourcefile: "project-agent-fixture.tsx", loader: "tsx" },
    outfile: join(temp, "renderer.js"), bundle: true, platform: "browser", format: "esm", jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"', "import.meta.env.DEV": "false" },
    alias: { "@pi-desktop/i18n": join(root, "packages/i18n/src"), react: join(root, "apps/desktop/node_modules/react"), "react-dom": join(root, "apps/desktop/node_modules/react-dom"), i18next: join(root, "apps/desktop/node_modules/i18next"), "react-i18next": join(root, "apps/desktop/node_modules/react-i18next") },
    plugins: [{ name: "vite-url-assets", setup(plugin) {
      plugin.onResolve({ filter: /\?url$/ }, args => ({ path: args.path, namespace: "vite-url" }));
      plugin.onLoad({ filter: /.*/, namespace: "vite-url" }, () => ({ contents: 'export default "unused-fixture-worklet.js"', loader: "js" }));
    } }], loader: { ".png": "dataurl", ".woff": "dataurl", ".woff2": "dataurl", ".ttf": "dataurl" }, nodePaths: [join(root, "apps/desktop/node_modules")],
  };
  await build(options);
  await build({ ...options, outfile: join(temp, "baseline.js"), plugins: [{ name: "c75da15-overlay", setup(plugin) {
    plugin.onLoad({ filter: /ProjectAgent\.tsx$/ }, () => ({ contents: oldAgent, resolveDir: join(root, "apps/desktop/src/features/content-factory"), loader: "tsx" }));
    plugin.onLoad({ filter: /project-agent\.css$/ }, () => ({ contents: oldCss, loader: "css" }));
  } }, ...options.plugins] });
  const assets = join(root, "apps/desktop/out/renderer/assets");
  const css = (await readdir(assets)).find(name => /^index-.*\.css$/.test(name));
  assert.ok(css, "Existing desktop build styles are required");
  await writeFile(join(temp, "global.css"), await readFile(join(assets, css)));
  await writeFile(join(temp, "index.html"), '<!doctype html><html data-theme="dark" data-platform="darwin"><meta charset="utf-8"><link rel="stylesheet" href="global.css"><link rel="stylesheet" href="renderer.css"><body><div id="root"></div><script type="module" src="renderer.js"></script></body></html>');
  await writeFile(join(temp, "baseline.html"), '<!doctype html><html data-theme="dark" data-platform="darwin"><meta charset="utf-8"><link rel="stylesheet" href="global.css"><link rel="stylesheet" href="baseline.css"><body><div id="root"></div><script type="module" src="baseline.js"></script></body></html>');
  await writeFile(join(temp, "main.cjs"), `
const { app, BrowserWindow } = require("electron");
const path = require("node:path"), fs = require("node:fs");
const baseline = process.argv.includes("--baseline");
app.setPath("userData", path.join(__dirname, baseline ? "baseline-profile" : "profile"));
app.setPath("sessionData", path.join(__dirname, baseline ? "baseline-session" : "session"));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1280, height: 900, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  const network = [];
  win.webContents.session.webRequest.onBeforeRequest({ urls: ["http://*/*", "https://*/*", "ws://*/*", "wss://*/*"] }, (details, cb) => { network.push(details.url); cb({ cancel: true }); });
  const errors = [];
  win.webContents.on("console-message", event => { console.error(event.message); if (event.level === "error") errors.push(event.message); });
  try {
    await win.loadFile(path.join(__dirname, baseline ? "baseline.html" : "index.html"));
    const result = await win.webContents.executeJavaScript("window.probe()");
    win.webContents.debugger.attach("1.3");
    const geometry = [];
    for (const language of ["en", "zh-CN"]) for (const theme of ["light", "dark"]) for (const width of [1280, 390]) {
      await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
      await win.webContents.executeJavaScript('document.documentElement.dataset.theme=' + JSON.stringify(theme));
      const before = await win.webContents.executeJavaScript('window.discussionRailVisual(' + JSON.stringify(language) + ')');
      const rail = await win.webContents.executeJavaScript("window.discussionRailGeometry()");
      if (rail.width > width || rail.rail.width !== 44 || rail.rail.x < 0 || rail.rail.right > width || rail.work.right > rail.rail.x + 1 || rail.rect.width < 36 || rail.rect.height < 40 || !rail.hit || rail.dot.x < rail.rect.x || rail.dot.right > rail.rect.right || rail.dot.y < rail.rect.y || rail.dot.bottom > rail.rect.bottom || rail.dotColor === "rgba(0, 0, 0, 0)" || !rail.label.includes(language === "en" ? "New message" : "新消息")) throw Error("Collapsed rail geometry " + JSON.stringify(rail));
      const label = language + "-" + theme + "-" + width;
      fs.writeFileSync(path.join(__dirname, "rail-" + label + ".png"), (await win.webContents.capturePage()).toPNG());
      await win.webContents.debugger.sendCommand("Input.dispatchMouseEvent", { type: "mousePressed", button: "left", clickCount: 1, ...rail.target });
      await win.webContents.debugger.sendCommand("Input.dispatchMouseEvent", { type: "mouseReleased", button: "left", clickCount: 1, ...rail.target });
      await win.webContents.executeJavaScript("new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))");
      await win.webContents.executeJavaScript('window.discussionRailAfter(' + JSON.stringify(before) + ')');
      await win.webContents.executeJavaScript('document.querySelector(".cf-project-agent-panel").scrollIntoView({block:"nearest"})');
      await win.webContents.executeJavaScript("new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))");
      const layout = await win.webContents.executeJavaScript('(() => { const panel = document.querySelector(".cf-project-agent-panel").getBoundingClientRect(), pane = document.querySelector(".session-pane").getBoundingClientRect(), composer = document.querySelector(".composer-dock").getBoundingClientRect(); return { width: innerWidth, top: panel.top, bottom: panel.bottom, right: panel.right, left: panel.left, paneBottom: pane.bottom, composerTop: composer.top, composerBottom: composer.bottom, panelBottom: panel.bottom }; })()');
      if (layout.top < -1 || layout.bottom > 901 || layout.left < 0 || layout.right > layout.width || layout.paneBottom > layout.composerTop + 1 || layout.composerBottom > layout.panelBottom + 1) throw new Error("Drawer overlap/overflow: " + JSON.stringify(layout));
      geometry.push({ label, rail, layout });
      fs.writeFileSync(path.join(__dirname, "drawer-" + label + ".png"), (await win.webContents.capturePage()).toPNG());
    }
    for (const key of ["Enter", " "]) {
      const before = await win.webContents.executeJavaScript('window.discussionRailVisual("en")');
      await win.webContents.executeJavaScript('document.querySelector("[data-action=open-work-discussion]").focus()');
      await win.webContents.debugger.sendCommand("Input.dispatchKeyEvent", { type: "keyDown", key, code: key === "Enter" ? "Enter" : "Space", windowsVirtualKeyCode: key === "Enter" ? 13 : 32, text: key === "Enter" ? "\\r" : " " });
      await win.webContents.debugger.sendCommand("Input.dispatchKeyEvent", { type: "keyUp", key, code: key === "Enter" ? "Enter" : "Space", windowsVirtualKeyCode: key === "Enter" ? 13 : 32 });
      await win.webContents.executeJavaScript("new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))");
      await win.webContents.executeJavaScript('window.discussionRailAfter(' + JSON.stringify(before) + ')');
    }
    fs.writeFileSync(path.join(__dirname, "geometry.json"), JSON.stringify(geometry, null, 2));
    if (errors.length || network.length) throw new Error("Console/network errors: " + JSON.stringify({ errors, network }));
    console.log("PROJECT_AGENT_PROBE " + JSON.stringify(result)); app.exit(0);
  } catch (error) { fs.writeFileSync(path.join(__dirname, baseline ? "baseline-failure.json" : "failure.json"), JSON.stringify({ message: error.message, errors, network })); console.error(error?.stack ?? error); app.exit(1); }
});`);
  const env = { ...process.env, HOME: join(temp, "home") }; delete env.ELECTRON_RUN_AS_NODE;
  const run = async baseline => {
  const child = spawn(resolveElectronBinary(root).electronBinary, [join(temp, "main.cjs"), ...(baseline ? ["--baseline"] : [])], { env, stdio: ["ignore", "pipe", "pipe"] });
  let output = "";
  for (const stream of [child.stdout, child.stderr]) { stream.setEncoding("utf8"); stream.on("data", chunk => { output += chunk; }); }
  const timer = setTimeout(() => child.kill("SIGKILL"), 75000);
  let code;
  try { code = await new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); }); }
  finally { clearTimeout(timer); }
  await writeFile(join(temp, baseline ? "baseline-process.log" : "process.log"), output);
  return { code, output };
  };
  const red = await run(true);
  assert.notEqual(red.code, 0);
  assert.match(red.output, /P2\.13 collapsed discussion exposes a focusable rail/);
  const failure = JSON.parse(await readFile(join(temp, "baseline-failure.json"), "utf8"));
  assert.deepEqual(failure.errors, []); assert.deepEqual(failure.network, []);
  const green = await run(false);
  assert.equal(green.code, 0, green.output.slice(-8000));
  assert.match(green.output, /PROJECT_AGENT_PROBE/);
  console.log("Project Agent UI evidence: " + temp);
});
