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

test("content factory: deliberate board admission, source inspection, local assets, confirmed collection and degraded engine", { timeout: 90000 }, async () => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "content-factory-ui-"));
  await mkdir(join(temp, "home"));
  await build({ stdin: { contents: await readFile(join(root, "scripts/e2e/content-factory.tsx"), "utf8"), resolveDir: join(root, "scripts/e2e"), sourcefile: "content-factory.tsx", loader: "tsx" }, outfile: join(temp, "renderer.js"), bundle: true, platform: "browser", format: "esm", jsx: "automatic", define: { "process.env.NODE_ENV": '"production"', "import.meta.env.DEV": "false" }, alias: Object.fromEntries(["react", "react-dom", "i18next", "react-i18next"].map(name => [name, join(root, "apps/desktop/node_modules", name)])), plugins: [{ name: "vite-url-assets", setup(plugin) { plugin.onResolve({ filter: /\?url$/ }, args => ({ path: args.path, namespace: "url" })); plugin.onLoad({ filter: /.*/, namespace: "url" }, () => ({ contents: 'export default "unused.js"', loader: "js" })); } }], loader: { ".png": "dataurl", ".woff2": "dataurl", ".woff": "dataurl", ".ttf": "dataurl" }, nodePaths: [join(root, "apps/desktop/node_modules")] });
  const assets = join(root, "apps/desktop/out/renderer/assets"), css = (await readdir(assets)).find(name => /^index-.*\.css$/.test(name));
  assert.ok(css, "Existing desktop stylesheet required");
  await writeFile(join(temp, "global.css"), await readFile(join(assets, css)));
  await writeFile(join(temp, "index.html"), '<!doctype html><html data-theme="dark" data-platform="darwin"><meta charset="utf-8"><link rel="stylesheet" href="global.css"><link rel="stylesheet" href="renderer.css"><body><div id="root"></div><script type="module" src="renderer.js"></script></body></html>');
  await writeFile(join(temp, "main.cjs"), `const { app, BrowserWindow } = require("electron"); const fs = require("node:fs"), path = require("node:path"); app.setPath("userData", path.join(__dirname, "profile")); app.whenReady().then(async () => { const win = new BrowserWindow({ show:false, width:1280, height:1000, webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false} }); const errors=[]; win.webContents.on("console-message", event => { if(event.level === "error") errors.push(event.message); }); win.webContents.session.webRequest.onBeforeRequest({urls:["http://*/*","https://*/*"]},(_details,callback)=>callback({cancel:true})); try { await win.loadFile(path.join(__dirname,"index.html")); const result=await win.webContents.executeJavaScript("window.uiProbe()"); if(process.env.NEXCUT_TARGETED_ONLY !== "1") { win.webContents.debugger.attach("1.3"); for(const theme of ["dark","light"]) for(const page of ["board","radar","detail","assets","composer","edit-options"]) for(const width of [1280,390]) { await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride",{width,height:1000,deviceScaleFactor:1,mobile:false}); await win.webContents.executeJavaScript("window.factoryScreenshot("+JSON.stringify(page)+","+JSON.stringify(theme)+")"); const layout=await win.webContents.executeJavaScript('({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})'); if(layout.scroll>layout.width) throw Error("Overflow "+JSON.stringify({page,width,...layout})); const shot=await win.webContents.debugger.sendCommand("Page.captureScreenshot",{format:"png",captureBeyondViewport:true}); fs.writeFileSync(path.join(__dirname,page+"-"+theme+"-"+width+".png"),Buffer.from(shot.data,"base64")); } win.webContents.debugger.detach(); } if(errors.length)throw Error(errors.join("\\n")); console.log("CONTENT_FACTORY_PROBE "+JSON.stringify(result)); app.exit(0); }catch(error){console.error(error.stack||error);app.exit(1);} });`);
  const env = { ...process.env, HOME: join(temp, "home") }; delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(resolveElectronBinary(root).electronBinary, [join(temp, "main.cjs")], { env, stdio: ["ignore", "pipe", "pipe"] });
  let output = ""; for (const stream of [child.stdout, child.stderr]) { stream.setEncoding("utf8"); stream.on("data", chunk => { output += chunk; }); }
  const timer = setTimeout(() => child.kill("SIGKILL"), 80000);
  let code; try { code = await new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); }); } finally { clearTimeout(timer); }
  assert.equal(code, 0, output.slice(-10000));
  const line = output.split(/\r?\n/).find(value => value.startsWith("CONTENT_FACTORY_PROBE ")); assert.ok(line, output);
  const result = JSON.parse(line.slice("CONTENT_FACTORY_PROBE ".length));
  assert.equal(result.scenarios.length, 13); assert.equal(result.noRealNetwork, true);
  console.log("Content factory UI artifacts: " + temp);
});
