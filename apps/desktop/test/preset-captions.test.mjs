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

test("presets omit caption UI without changing browsing, editing or saved overrides", { timeout: 60000 }, async () => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "preset-captions-ui-"));
  await mkdir(join(temp, "home"));
  await build({
    stdin: { contents: await readFile(join(root, "scripts/e2e/preset-captions.tsx"), "utf8"), resolveDir: join(root, "scripts/e2e"), sourcefile: "preset-captions.tsx", loader: "tsx" },
    outfile: join(temp, "renderer.js"), bundle: true, platform: "browser", format: "esm", jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"', "import.meta.env.DEV": "false" },
    alias: { "@pi-desktop/i18n": join(root, "packages/i18n/src"), ...Object.fromEntries(["react", "react-dom", "i18next", "react-i18next"].map(name => [name, join(root, "apps/desktop/node_modules", name)])) },
    plugins: [{ name: "vite-url-assets", setup(plugin) {
      plugin.onResolve({ filter: /\?url$/ }, args => ({ path: args.path, namespace: "vite-url" }));
      plugin.onLoad({ filter: /.*/, namespace: "vite-url" }, () => ({ contents: 'export default "unused-fixture-worklet.js"', loader: "js" }));
    } }],
    loader: { ".png": "dataurl", ".woff": "dataurl", ".woff2": "dataurl", ".ttf": "dataurl" },
    nodePaths: [join(root, "apps/desktop/node_modules")],
  });
  const assets = join(root, "apps/desktop/out/renderer/assets");
  const css = (await readdir(assets)).find(name => /^index-.*\.css$/.test(name));
  assert.ok(css, "Build desktop before running this UI test");
  await writeFile(join(temp, "global.css"), await readFile(join(assets, css)));
  await writeFile(join(temp, "index.html"), '<!doctype html><html data-theme="dark" data-platform="darwin"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><link rel="stylesheet" href="global.css"><link rel="stylesheet" href="renderer.css"><body><div id="root"></div><script type="module" src="renderer.js"></script></body></html>');
  await writeFile(join(temp, "main.cjs"), `
const { app, BrowserWindow } = require("electron"), path = require("node:path"), fs = require("node:fs");
app.setPath("userData", path.join(__dirname, "profile"));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1280, height: 900, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  const errors = [], network = [];
  win.webContents.session.webRequest.onBeforeRequest({ urls: ["http://*/*", "https://*/*"] }, (details, done) => { network.push(details.url); done({ cancel: true }); });
  win.webContents.on("console-message", event => { if (event.level === "error") errors.push(event.message); });
  try {
    await win.loadFile(path.join(__dirname, "index.html"));
    const result = await win.webContents.executeJavaScript("window.presetProbe()");
    win.webContents.debugger.attach("1.3");
    const layouts = [];
    for (const theme of ["dark", "light"]) for (const width of [1280, 390]) for (const mode of ["list", "detail"]) {
      await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
      const layout = await win.webContents.executeJavaScript('window.presetScreenshot(' + [theme, mode].map(value => JSON.stringify(value)).join(",") + ')');
      if (layout.scroll > layout.width || (mode === "detail" ? layout.samples !== 2 : layout.tiles !== 3)) throw new Error("Preset layout: " + JSON.stringify(layout));
      const image = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png" });
      fs.writeFileSync(path.join(__dirname, mode + "-" + theme + "-" + width + ".png"), Buffer.from(image.data, "base64"));
      layouts.push({ theme, mode, ...layout });
    }
    if (network.length) throw new Error("Unexpected network requests: " + network.join(", "));
    if (errors.length) throw new Error("Renderer console errors: " + errors.join("\\n"));
    fs.writeFileSync(path.join(__dirname, "result.json"), JSON.stringify({ ...result, layouts, consoleErrors: errors, network }, null, 2));
    console.log("PRESET_CAPTIONS_PROBE " + JSON.stringify(result));
    app.exit(0);
  } catch (error) { console.error(error.stack); app.exit(1); }
});
`);
  const env = { ...process.env, HOME: join(temp, "home") };
  delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(resolveElectronBinary(root).electronBinary, [join(temp, "main.cjs")], { env, stdio: ["ignore", "pipe", "pipe"] });
  let output = "";
  for (const stream of [child.stdout, child.stderr]) { stream.setEncoding("utf8"); stream.on("data", chunk => { output += chunk; }); }
  const timer = setTimeout(() => child.kill("SIGKILL"), 45000);
  let code;
  try { code = await new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); }); }
  finally { clearTimeout(timer); }
  await writeFile(join(temp, "electron.log"), output);
  console.log("Preset caption UI evidence: " + temp);
  assert.equal(code, 0, output.slice(-10000));
  assert.match(output, /PRESET_CAPTIONS_PROBE/);
});
