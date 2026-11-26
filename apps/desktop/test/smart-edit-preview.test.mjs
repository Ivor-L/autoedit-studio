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
  const media = join(temp, "fixture.webm");
  const ffmpeg = spawnSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc2=size=160x240:rate=5", "-t", "0.4", "-an", "-c:v", "libvpx", media], { encoding: "utf8" });
  assert.equal(ffmpeg.status, 0, ffmpeg.stderr);
  await build({
    stdin: { contents: await readFile(join(root, "scripts/e2e/smart-edit-preview.tsx"), "utf8"), resolveDir: join(root, "scripts/e2e"), sourcefile: "smart-edit-preview.tsx", loader: "tsx" },
    outfile: join(temp, "renderer.js"), bundle: true, platform: "browser", format: "esm", jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"', "import.meta.env.DEV": "false", __VIDEO_BASE64__: JSON.stringify((await readFile(media)).toString("base64")) },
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
    win.webContents.debugger.attach("1.3");
    for (const width of [1280, 390]) {
      await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
      const metrics = await win.webContents.executeJavaScript('({ width: innerWidth, scroll: document.documentElement.scrollWidth, preview: document.querySelector(".autoedit-selected-preview").getBoundingClientRect().width })');
      if (metrics.scroll > metrics.width || metrics.preview > width || metrics.preview <= 0) throw Error("Preview layout overflow: " + JSON.stringify(metrics));
      const image = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png" });
      fs.writeFileSync(path.join(__dirname, "preview-" + width + ".png"), Buffer.from(image.data, "base64"));
    }
    await win.webContents.executeJavaScript('window.previewLanguage("en")');
    if (!(await win.webContents.executeJavaScript('document.body.textContent.includes("Video selected")'))) throw Error("Missing English selected state");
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
  assert.equal(code, 0, output.slice(-9000)); assert.match(output, /PREVIEW_PROBE/);
  console.log("Smart edit preview UI artifacts: " + temp);
});
