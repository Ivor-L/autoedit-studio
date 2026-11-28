import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { repositoryRoot, resolveElectronBinary } from "../../../scripts/e2e/boot.mjs";
const root = repositoryRoot();
const { build } = createRequire(join(root, "packages/agent-runtime/package.json"))("esbuild");

test("Smart edit shows a real local still frame and releases previews without paid work", { timeout: 60000 }, async () => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "smart-edit-preview-"));
  await mkdir(join(temp, "home"));
  console.log("Smart edit preview UI artifacts: " + temp);
  const fixtures = {};
  for (const [name, input, duration] of [
    ["color", "testsrc2=size=160x240:rate=10", "0.4"],
    ["black", "color=c=black:size=160x240:rate=10", "0.4"],
    ["dim", "color=c=0x181818:size=160x240:rate=10", "0.4"],
    ["short", "color=c=black:size=160x240:rate=20:duration=0.1[intro];testsrc2=size=160x240:rate=20:duration=0.3[color];[intro][color]concat=n=2:v=1:a=0", "0.4"],
    ["opening", "color=c=black:size=160x240:rate=10:duration=1[intro];testsrc2=size=160x240:rate=10:duration=2[color];[intro][color]concat=n=2:v=1:a=0", "3"],
  ]) {
    const media = join(temp, name + ".webm");
    const ffmpeg = spawnSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", input, "-t", duration, "-an", "-c:v", "libvpx", media], { encoding: "utf8" });
    assert.equal(ffmpeg.status, 0, ffmpeg.stderr);
    fixtures[name] = (await readFile(media)).toString("base64");
  }
  await build({
    stdin: { contents: await readFile(join(root, "scripts/e2e/smart-edit-preview.tsx"), "utf8"), resolveDir: join(root, "scripts/e2e"), sourcefile: "smart-edit-preview.tsx", loader: "tsx" },
    outfile: join(temp, "renderer.js"), bundle: true, platform: "browser", format: "esm", jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"', "import.meta.env.DEV": "false", __VIDEO_FIXTURES__: JSON.stringify(fixtures) },
    alias: { "@pi-desktop/i18n": join(root, "packages/i18n/src"), ...Object.fromEntries(["react", "react-dom", "i18next", "react-i18next"].map(name => [name, join(root, "apps/desktop/node_modules", name)])) },
    plugins: [{ name: "vite-url-assets", setup(plugin) {
      plugin.onResolve({ filter: /\?url$/ }, args => ({ path: args.path, namespace: "vite-url" }));
      plugin.onLoad({ filter: /.*/, namespace: "vite-url" }, () => ({ contents: 'export default "fixture.js"', loader: "js" }));
    } }], loader: { ".png": "dataurl" }, nodePaths: [join(root, "apps/desktop/node_modules")],
  });
  const assets = join(root, "apps/desktop/out/renderer/assets");
  const css = (await readdir(assets)).find(name => /^index-.*\.css$/.test(name));
  assert.ok(css, "Build desktop before running the preview test");
  await writeFile(join(temp, "global.css"), await readFile(join(assets, css)));
  await writeFile(join(temp, "index.html"), '<!doctype html><html data-theme="dark"><meta charset="utf-8"><link rel="stylesheet" href="global.css"><link rel="stylesheet" href="renderer.css"><body><div id="root"></div><script type="module" src="renderer.js"></script></body></html>');
  await writeFile(join(temp, "main.cjs"), `
const { app, BrowserWindow } = require("electron"), path = require("node:path"), fs = require("node:fs");
app.setPath("userData", path.join(__dirname, "profile"));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: process.platform === "linux", width: 1280, height: 900, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  const errors = []; win.webContents.on("console-message", e => { if (e.level === "error") errors.push(e.message); });
  try {
    await win.loadFile(path.join(__dirname, "index.html"));
    const result = await win.webContents.executeJavaScript("window.previewProbe()");
    fs.writeFileSync(path.join(__dirname, "preview-result.json"), JSON.stringify(result, null, 2));
    console.log("MEDIA_PROBE " + JSON.stringify(result));
    win.webContents.debugger.attach("1.3");
    await win.webContents.debugger.sendCommand("Emulation.setFocusEmulationEnabled", { enabled: true });
    for (const width of [1280, 390]) {
      await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
      const metrics = await win.webContents.executeJavaScript('({ width: innerWidth, scroll: document.documentElement.scrollWidth, preview: document.querySelector(".autoedit-selected-preview").getBoundingClientRect().width })');
      if (metrics.scroll > metrics.width || metrics.preview > width || metrics.preview <= 0) throw Error("Preview layout overflow: " + JSON.stringify(metrics));
      const image = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png" });
      fs.writeFileSync(path.join(__dirname, "preview-" + width + ".png"), Buffer.from(image.data, "base64"));
    }
    await win.webContents.executeJavaScript('window.previewLanguage("en")');
    if (!(await win.webContents.executeJavaScript('document.body.textContent.includes("Video selected")'))) throw Error("Missing English selected state");
    await win.webContents.executeJavaScript('window.previewLanguage("zh-CN")');
    for (const theme of ["dark", "light"]) {
      for (const width of [1280, 390]) {
        await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
        const surface = await win.webContents.executeJavaScript('window.editSurfaceProbe(' + JSON.stringify(theme) + ')');
        if (!surface.fullWidth || !surface.equalWidths || !surface.capsules || !surface.ordinaryWeight) throw Error("Option surface verification incomplete");
        await win.webContents.debugger.sendCommand("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
        await win.webContents.debugger.sendCommand("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
        for (const selector of [".autoedit-output-pick", ".autoedit-bgm-pick"]) {
          await win.webContents.executeJavaScript('document.querySelector(' + JSON.stringify(selector + ' button') + ').focus()');
          const focus = await win.webContents.executeJavaScript('({ visible: document.activeElement.matches(":focus-visible"), outline: getComputedStyle(document.activeElement).outlineWidth })');
          if (!focus.visible || focus.outline !== "2px") throw Error("Missing keyboard focus " + JSON.stringify(focus));
          await win.webContents.debugger.sendCommand("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\\r", unmodifiedText: "\\r" });
          await win.webContents.debugger.sendCommand("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
          const selected = await win.webContents.executeJavaScript('document.activeElement.getAttribute("aria-checked")');
          if (selected !== "true") throw Error("Keyboard selection failed");
        }
        await win.webContents.executeJavaScript('Promise.all(document.getAnimations().map(animation => animation.finished.catch(() => {})))');
        const overflow = await win.webContents.executeJavaScript('document.documentElement.scrollWidth > innerWidth');
        if (overflow) throw Error("Edit surface horizontal overflow");
        await win.webContents.executeJavaScript('document.querySelector(".autoedit-drop").scrollIntoView({ block: "start" })');
        let shot = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png" });
        fs.writeFileSync(path.join(__dirname, "upload-" + theme + "-" + width + ".png"), Buffer.from(shot.data, "base64"));
        await win.webContents.executeJavaScript('document.querySelector(".autoedit-bgm-pick").scrollIntoView({ block: "end" })');
        shot = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png" });
        fs.writeFileSync(path.join(__dirname, "choices-" + theme + "-" + width + ".png"), Buffer.from(shot.data, "base64"));
      }
    }
    if (errors.length) throw Error(errors.join("\\n"));
    console.log("PREVIEW_PROBE " + JSON.stringify(result)); app.exit(0);
  } catch (e) { console.error(e.stack); app.exit(1); }
});
`);
  const env = { ...process.env, HOME: join(temp, "home") }; delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(resolveElectronBinary(root).electronBinary, [join(temp, "main.cjs")], { env, stdio: ["ignore", "pipe", "pipe"] });
  let output = ""; for (const stream of [child.stdout, child.stderr]) { stream.setEncoding("utf8"); stream.on("data", chunk => { output += chunk; }); }
  const timer = setTimeout(() => child.kill("SIGKILL"), 45000);
  let code; try { code = await new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); }); } finally { clearTimeout(timer); }
  await writeFile(join(temp, "electron.log"), output);
  assert.equal(code, 0, output.slice(-9000)); assert.match(output, /PREVIEW_PROBE/);
});
