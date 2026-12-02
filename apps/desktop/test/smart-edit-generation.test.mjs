import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { repositoryRoot, resolveElectronBinary } from "../../../scripts/e2e/boot.mjs";
const root = repositoryRoot();
const { build } = createRequire(join(root, "packages/agent-runtime/package.json"))("esbuild");

test("smart edit reuses shared pending surface through actual card/detail states", { timeout: 90000 }, async () => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "smart-edit-generation-ui-"));
  await mkdir(join(temp, "home"));
  const media = join(temp, "fixture.webm");
  const ffmpeg = spawnSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc2=size=160x240:rate=5", "-t", "0.6", "-an", "-c:v", "libvpx", media], { encoding: "utf8" });
  assert.equal(ffmpeg.status, 0, ffmpeg.stderr);
  await build({
    stdin: { contents: await readFile(join(root, "scripts/e2e/smart-edit-generation.tsx"), "utf8"), resolveDir: join(root, "scripts/e2e"), sourcefile: "smart-edit-generation.tsx", loader: "tsx" },
    outfile: join(temp, "renderer.js"), bundle: true, platform: "browser", format: "esm", jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"', "import.meta.env.DEV": "false", __VIDEO_BASE64__: JSON.stringify((await readFile(media)).toString("base64")) },
    alias: { "@pi-desktop/i18n": join(root, "packages/i18n/src"), ...Object.fromEntries(["react", "react-dom", "i18next", "react-i18next"].map(name => [name, join(root, "apps/desktop/node_modules", name)])) },
    plugins: [{ name: "vite-url-assets", setup(plugin) {
      plugin.onResolve({ filter: /\?url$/ }, args => ({ path: args.path, namespace: "vite-url" }));
      plugin.onLoad({ filter: /.*/, namespace: "vite-url" }, () => ({ contents: 'export default "unused.js"', loader: "js" }));
    } }], loader: { ".png": "dataurl", ".woff": "dataurl", ".woff2": "dataurl", ".ttf": "dataurl" }, nodePaths: [join(root, "apps/desktop/node_modules")],
  });
  const assets = join(root, "apps/desktop/out/renderer/assets");
  const css = (await readdir(assets)).find(name => /^index-.*\.css$/.test(name)); assert.ok(css, "Existing build styles required");
  await writeFile(join(temp, "global.css"), await readFile(join(assets, css)));
  await writeFile(join(temp, "index.html"), '<!doctype html><html data-theme="dark" data-platform="darwin"><meta charset="utf-8"><link rel="stylesheet" href="global.css"><link rel="stylesheet" href="renderer.css"><body><div id="root"></div><script type="module" src="renderer.js"></script></body></html>');
  await writeFile(join(temp, "main.cjs"), `
const { app, BrowserWindow } = require("electron"), path = require("node:path"), fs = require("node:fs");
app.setPath("userData", path.join(__dirname, "profile"));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1280, height: 1000, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  win.webContents.session.webRequest.onBeforeRequest({ urls: ["http://*/*", "https://*/*"] }, (_details, done) => done({ cancel: true }));
  const errors = []; win.webContents.on("console-message", event => { if (event.level === "error") errors.push(event.message); });
  try {
    await win.loadFile(path.join(__dirname, "index.html"));
    const hooks = await win.webContents.executeJavaScript("window.hookPreviewProbe()");
    const result = await win.webContents.executeJavaScript("window.generationProbe()");
    const recovery = await win.webContents.executeJavaScript("window.recoveryProbe()");
    win.webContents.debugger.attach("1.3");
    for (const theme of ["dark", "light"]) for (const width of [1280, 390]) {
      await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width, height: 1000, deviceScaleFactor: 1, mobile: false });
      await win.webContents.executeJavaScript('window.generationScreenshot(' + JSON.stringify(theme) + ')');
      const layout = await win.webContents.executeJavaScript('({ width: innerWidth, scroll: document.documentElement.scrollWidth, flows: document.querySelectorAll(".cf-generation-flow").length, pendingImages: document.querySelectorAll(".autoedit-job.queued .autoedit-job-thumb > img,.autoedit-job.running .autoedit-job-thumb > img").length, coverFits: [...document.querySelectorAll(".autoedit-generation-background")].every(node => { const flow = node.firstElementChild.getBoundingClientRect(), card = node.parentElement.getBoundingClientRect(); return flow.width >= card.width - 2 && flow.height >= card.height - 2; }) })');
      if (layout.scroll > layout.width || layout.flows !== 3 || layout.pendingImages || !layout.coverFits) throw Error("Smart edit pending layout " + JSON.stringify(layout));
      const screenshot = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png" });
      fs.writeFileSync(path.join(__dirname, "tasks-" + theme + "-" + width + ".png"), Buffer.from(screenshot.data, "base64"));
      await win.webContents.executeJavaScript('window.generationDetailScreenshot(' + JSON.stringify(theme) + ')');
      const detail = await win.webContents.executeJavaScript('({ width: innerWidth, scroll: document.documentElement.scrollWidth, frame: document.querySelector(".autoedit-generation-player").getBoundingClientRect().toJSON() })');
      if (detail.scroll > detail.width || detail.frame.width <= 0 || detail.frame.right > detail.width) throw Error("Smart edit detail overflow " + JSON.stringify(detail));
      const detailShot = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png" });
      fs.writeFileSync(path.join(__dirname, "detail-" + theme + "-" + width + ".png"), Buffer.from(detailShot.data, "base64"));
    }
    for (const theme of ["dark", "light"]) for (const width of [1280, 390]) for (const language of ["zh-CN", "en"]) for (const mode of ["list", "detail"]) {
      await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width, height: 1000, deviceScaleFactor: 1, mobile: false });
      await win.webContents.executeJavaScript('window.recoveryScreenshot(' + [theme, language, mode].map(value => JSON.stringify(value)).join(",") + ')');
      if (mode === "list") {
        await win.webContents.debugger.sendCommand("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
        await win.webContents.debugger.sendCommand("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
        await win.webContents.executeJavaScript('document.querySelector(".autoedit-job.planned [data-action=delete-edit-job]").focus()');
        await win.webContents.debugger.sendCommand("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\\r", unmodifiedText: "\\r" });
        await win.webContents.debugger.sendCommand("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
        const keyboard = await win.webContents.executeJavaScript('(() => { const node = document.querySelector(".autoedit-job.planned [data-action=delete-edit-job]"); return { armed: node.classList.contains("confirming"), focus: node.matches(":focus-visible"), present: !!document.querySelector(".autoedit-job.planned") }; })()');
        if (!keyboard.armed || !keyboard.focus || !keyboard.present) throw Error("Legacy deletion keyboard confirmation " + JSON.stringify(keyboard));
      }
      const metrics = await win.webContents.executeJavaScript('({ overflow: document.documentElement.scrollWidth > innerWidth, actions: [...document.querySelectorAll(".autoedit-job.planned .autoedit-job-actions,.autoedit-job.draft .autoedit-job-actions")].every(node => getComputedStyle(node).opacity === "1"), readOnly: !document.querySelector(".autoedit-legacy-plan") || !document.querySelector(".autoedit-sb-tools,.autoedit-storyboard-actions"), sceneVisible: !document.querySelector(".autoedit-legacy-plan") || !!document.querySelector(".autoedit-sb-said") })');
      if (metrics.overflow || !metrics.actions || !metrics.readOnly || !metrics.sceneVisible) throw Error("Legacy task layout " + JSON.stringify(metrics));
      const shot = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png" });
      fs.writeFileSync(path.join(__dirname, "legacy-" + mode + "-" + theme + "-" + width + "-" + language + ".png"), Buffer.from(shot.data, "base64"));
    }
    await win.webContents.executeJavaScript('window.generationDetailScreenshot("dark")');
    await win.webContents.debugger.sendCommand("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    const reduced = await win.webContents.executeJavaScript('({ reduced: matchMedia("(prefers-reduced-motion: reduce)").matches, animation: [...document.querySelectorAll(".cf-generation-base,.cf-generation-flow,.cf-generation-flow>span")].map(node => getComputedStyle(node).animationName) })');
    if (!reduced.reduced || reduced.animation.some(value => value !== "none")) throw Error("Reduced motion: " + JSON.stringify(reduced));
    if (errors.length) throw Error(errors.join("\\n"));
    fs.writeFileSync(path.join(__dirname, "result.json"), JSON.stringify({ ...result, hooks, recovery, reduced, consoleErrors: errors }, null, 2));
    console.log("VIDEO_OUTPUT_PROBE " + JSON.stringify(result)); app.exit(0);
  } catch (error) { console.error(error.stack); app.exit(1); }
});
`);
  const env = { ...process.env, HOME: join(temp, "home") }; delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(resolveElectronBinary(root).electronBinary, [join(temp, "main.cjs")], { env, stdio: ["ignore", "pipe", "pipe"] });
  let output = ""; for (const stream of [child.stdout, child.stderr]) { stream.setEncoding("utf8"); stream.on("data", chunk => { output += chunk; }); }
  const timer = setTimeout(() => child.kill("SIGKILL"), 75000);
  let code; try { code = await new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); }); } finally { clearTimeout(timer); }
  await writeFile(join(temp, "electron.log"), output);
  assert.equal(code, 0, output.slice(-12000)); assert.match(output, /VIDEO_OUTPUT_PROBE/);
  console.log("Smart edit generation UI evidence: " + temp);
});
