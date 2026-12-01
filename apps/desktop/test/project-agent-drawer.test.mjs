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
test("project Agent dock uses actual Composer/transcript, scoped feedback and explicit canonical revisions", { timeout: 90000 }, async () => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "project-agent-ui-"));
  await mkdir(join(temp, "home"));
  const source = (await readFile(join(root, "scripts/e2e/project-agent-fixture.tsx"), "utf8"))
    .replace('from "../../apps/desktop/src/features/content-factory/ProjectAgent"', 'from "../../apps/desktop/src/features/content-factory/ProjectAgent.tsx"')
    .replace('root.render(<ProjectAgent', 'root.render(<div style={{display:"flex",height:"100vh",width:"100%"}}><main style={{flex:1,minWidth:0}}>Work</main><ProjectAgent')
    .replace('onRevision={value => revisions.push(value)} />));', 'onRevision={value => revisions.push(value)} /></div>));')
    .replace(".cf-project-agent > [role=\"alert\"]", ".cf-project-agent [role=\"alert\"]");
  await build({
    stdin: { contents: source, resolveDir: join(root, "scripts/e2e"), sourcefile: "project-agent-fixture.tsx", loader: "tsx" },
    outfile: join(temp, "renderer.js"), bundle: true, platform: "browser", format: "esm", jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"', "import.meta.env.DEV": "false" },
    alias: { "@pi-desktop/i18n": join(root, "packages/i18n/src"), react: join(root, "apps/desktop/node_modules/react"), "react-dom": join(root, "apps/desktop/node_modules/react-dom"), i18next: join(root, "apps/desktop/node_modules/i18next"), "react-i18next": join(root, "apps/desktop/node_modules/react-i18next") },
    plugins: [{ name: "vite-url-assets", setup(plugin) {
      plugin.onResolve({ filter: /\?url$/ }, args => ({ path: args.path, namespace: "vite-url" }));
      plugin.onLoad({ filter: /.*/, namespace: "vite-url" }, () => ({ contents: 'export default "unused-fixture-worklet.js"', loader: "js" }));
    } }], loader: { ".png": "dataurl", ".woff": "dataurl", ".woff2": "dataurl", ".ttf": "dataurl" }, nodePaths: [join(root, "apps/desktop/node_modules")],
  });
  const assets = join(root, "apps/desktop/out/renderer/assets");
  const css = (await readdir(assets)).find(name => /^index-.*\.css$/.test(name));
  assert.ok(css, "Existing desktop build styles are required");
  await writeFile(join(temp, "global.css"), await readFile(join(assets, css)));
  await writeFile(join(temp, "index.html"), '<!doctype html><html data-theme="dark" data-platform="darwin"><meta charset="utf-8"><link rel="stylesheet" href="global.css"><link rel="stylesheet" href="renderer.css"><body><div id="root"></div><script type="module" src="renderer.js"></script></body></html>');
  await writeFile(join(temp, "main.cjs"), `
const { app, BrowserWindow } = require("electron");
const path = require("node:path"), fs = require("node:fs");
app.setPath("userData", path.join(__dirname, "profile"));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1280, height: 900, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  win.webContents.session.webRequest.onBeforeRequest({ urls: ["http://*/*", "https://*/*"] }, (_details, cb) => cb({ cancel: true }));
  const errors = [];
  win.webContents.on("console-message", event => { console.error(event.message); if (event.level === "error") errors.push(event.message); });
  try {
    await win.loadFile(path.join(__dirname, "index.html"));
    const result = await win.webContents.executeJavaScript("window.probe()");
    win.webContents.debugger.attach("1.3");
    for (const width of [1280, 390]) {
      await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
      await win.webContents.executeJavaScript("new Promise(resolve => setTimeout(resolve, 150))");
      const layout = await win.webContents.executeJavaScript('(() => { const panel = document.querySelector(".cf-project-agent-panel").getBoundingClientRect(), pane = document.querySelector(".session-pane").getBoundingClientRect(), composer = document.querySelector(".composer-dock").getBoundingClientRect(); return { width: innerWidth, right: panel.right, left: panel.left, paneBottom: pane.bottom, composerTop: composer.top, composerBottom: composer.bottom, panelBottom: panel.bottom }; })()');
      if (layout.left < 0 || layout.right > layout.width || layout.paneBottom > layout.composerTop + 1 || layout.composerBottom > layout.panelBottom + 1) throw new Error("Drawer overlap/overflow: " + JSON.stringify(layout));
      fs.writeFileSync(path.join(__dirname, "drawer-" + width + ".png"), (await win.webContents.capturePage()).toPNG());
    }
    if (errors.length) throw new Error("Console errors: " + errors.join("\\n"));
    console.log("PROJECT_AGENT_PROBE " + JSON.stringify(result)); app.exit(0);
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
  assert.equal(code, 0, output.slice(-8000));
  assert.match(output, /PROJECT_AGENT_PROBE/);
  console.log("Project Agent UI evidence: " + temp);
});
