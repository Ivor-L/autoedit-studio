import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { repositoryRoot, resolveElectronBinary } from "../../../scripts/e2e/boot.mjs";
const root = repositoryRoot();
const { build } = createRequire(join(root, "packages/agent-runtime/package.json"))("esbuild");

test("local transcription: invisible observer refreshes speech without setup UI or mutations", { timeout: 90000 }, async () => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "local-transcription-ui-"));
  await mkdir(join(temp, "home"));
  await build({
    stdin: { contents: await readFile(join(root, "scripts/e2e/local-transcription.tsx"), "utf8"), resolveDir: join(root, "scripts/e2e"), sourcefile: "local-transcription.tsx", loader: "tsx" },
    outfile: join(temp, "renderer.js"), bundle: true, platform: "browser", format: "esm", jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"', "import.meta.env.DEV": "false" },
    alias: Object.fromEntries(["react", "react-dom", "i18next", "react-i18next"].map(name => [name, join(root, "apps/desktop/node_modules", name)])),
    plugins: [{ name: "vite-url-assets", setup(plugin) {
      plugin.onResolve({ filter: /\?url$/ }, args => ({ path: args.path, namespace: "vite-url" }));
      plugin.onLoad({ filter: /.*/, namespace: "vite-url" }, () => ({ contents: 'export default "unused.js"', loader: "js" }));
    } }], loader: { ".png": "dataurl", ".woff": "dataurl", ".woff2": "dataurl", ".ttf": "dataurl" }, nodePaths: [join(root, "apps/desktop/node_modules")],
  });
  const assets = join(root, "apps/desktop/out/renderer/assets");
  const css = (await readdir(assets)).find(name => /^index-.*\.css$/.test(name));
  assert.ok(css);
  await writeFile(join(temp, "global.css"), await readFile(join(assets, css)));
  await writeFile(join(temp, "index.html"), '<!doctype html><html data-theme="dark"><meta charset="utf-8"><link rel="stylesheet" href="global.css"><link rel="stylesheet" href="renderer.css"><body><div id="root"></div><script type="module" src="renderer.js"></script></body></html>');
  await writeFile(join(temp, "main.cjs"), `
const { app, BrowserWindow } = require("electron"), fs = require("node:fs"), path = require("node:path");
app.setPath("userData", path.join(__dirname, "profile"));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1280, height: 850, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  const errors = [];
  win.webContents.on("console-message", event => { if (event.level === "error") errors.push(event.message); });
  try {
    await win.loadFile(path.join(__dirname, "index.html"));
    const result = await win.webContents.executeJavaScript("window.localProbe()");
    win.webContents.debugger.attach("1.3");
    for (const theme of ["light", "dark"]) for (const mode of ["missing", "running", "paused", "failed", "english"]) {
      await win.webContents.executeJavaScript("document.documentElement.dataset.theme=" + JSON.stringify(theme) + ";window.localScreenshot(" + JSON.stringify(mode) + ")");
      for (const width of [1280, 390]) {
        await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width, height: 850, deviceScaleFactor: 1, mobile: false });
        const metrics = await win.webContents.executeJavaScript('({ width: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth, controls: document.querySelectorAll("[data-local-transcription], [data-action=prepare-local-model]").length })');
        if (metrics.scroll > metrics.width || metrics.controls) throw new Error("Local transcription layout: " + JSON.stringify(metrics));
        const shot = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
        fs.writeFileSync(path.join(__dirname, theme + "-" + mode + "-" + width + ".png"), Buffer.from(shot.data, "base64"));
      }
    }
    if (errors.length) throw new Error(errors.join("\\n"));
    console.log("LOCAL_ASR_PROBE " + JSON.stringify(result)); app.exit(0);
  } catch (error) { console.error(error?.stack ?? error); app.exit(1); }
});`);
  const env = { ...process.env, HOME: join(temp, "home") }; delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(resolveElectronBinary(root).electronBinary, [join(temp, "main.cjs")], { env, stdio: ["ignore", "pipe", "pipe"] });
  let output = "";
  for (const stream of [child.stdout, child.stderr]) { stream.setEncoding("utf8"); stream.on("data", chunk => { output += chunk; }); }
  const timer = setTimeout(() => child.kill("SIGKILL"), 75000);
  let code;
  try { code = await new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); }); }
  finally { clearTimeout(timer); }
  assert.equal(code, 0, output.slice(-6000));
  const line = output.split(/\r?\n/).find(value => value.startsWith("LOCAL_ASR_PROBE "));
  assert.ok(line); const result = JSON.parse(line.slice("LOCAL_ASR_PROBE ".length));
  assert.equal(result.noRealNetwork, true); assert.equal(result.actions, 0); assert.equal(result.completedRefresh, 1);
  console.log("Local transcription UI artifacts: " + temp);
});
