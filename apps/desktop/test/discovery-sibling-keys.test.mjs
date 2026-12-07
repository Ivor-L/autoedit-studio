import assert from "node:assert/strict";
import test from "node:test";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { repositoryRoot, resolveElectronBinary } from "../../../scripts/e2e/boot.mjs";
const root = repositoryRoot();
const { build } = createRequire(join(root, "packages/agent-runtime/package.json"))("esbuild");

test("discovery siblings keep distinct account identities through preferences and account changes", { timeout: 120000 }, async () => {
  const dir = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "discovery-key-ui-"));
  await mkdir(join(dir, "home"));
  await build({
    stdin: { contents: await readFile(join(root, "scripts/e2e/discovery-key-fixture.tsx"), "utf8"), resolveDir: join(root, "scripts/e2e"), sourcefile: "discovery-key-fixture.tsx", loader: "tsx" },
    outfile: join(dir, "renderer.js"), bundle: true, platform: "browser", format: "esm", jsx: "automatic",
    define: { "process.env.NODE_ENV": '"development"', "import.meta.env.DEV": "true" },
    alias: { "@pi-desktop/i18n": join(root, "packages/i18n/src"), ...Object.fromEntries(["react", "react-dom", "i18next", "react-i18next"].map(name => [name, join(root, "apps/desktop/node_modules", name)])) },
    plugins: [{ name: "fixture-assets", setup(plugin) {
      plugin.onResolve({ filter: /\?url$/ }, args => ({ path: args.path, namespace: "fixture-url" }));
      plugin.onLoad({ filter: /.*/, namespace: "fixture-url" }, () => ({ contents: 'export default "unused.js"', loader: "js" }));
    } }], loader: { ".png": "dataurl", ".woff2": "dataurl", ".woff": "dataurl", ".ttf": "dataurl" }, nodePaths: [join(root, "apps/desktop/node_modules")],
  });
  const assets = join(root, "apps/desktop/out/renderer/assets");
  await writeFile(join(dir, "global.css"), await readFile(join(assets, (await readdir(assets)).find(name => /^index-.*\.css$/.test(name)))));
  await writeFile(join(dir, "index.html"), `<!doctype html><html data-theme="dark" data-platform="darwin"><meta charset="utf-8"><link rel="stylesheet" href="global.css"><link rel="stylesheet" href="renderer.css"><style>
html,body{margin:0;background:var(--ds-bg-primary);color:var(--ds-text-primary)}</style><div id="root"></div><script type="module" src="renderer.js"></script></html>`);
  await writeFile(join(dir, "main.cjs"), `
const { app, BrowserWindow } = require("electron"), path = require("node:path"), fs = require("node:fs");
app.setPath("userData", path.join(__dirname, "profile"));
app.whenReady().then(async () => {
 const win = new BrowserWindow({ show: process.platform === "linux", width:1280,height:850, webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false} });
 const errors=[]; win.webContents.on("console-message", event=>{if(event.level==="error")errors.push(event.message)});
 win.webContents.session.webRequest.onBeforeRequest({urls:["http://*/*","https://*/*"]},(_,done)=>done({cancel:true}));
 const run = async (fn, value) => win.webContents.executeJavaScript("("+fn.toString()+")("+JSON.stringify(value)+")");
 try {
  await win.loadFile(path.join(__dirname,"index.html"));
  await run(async()=>{const end=Date.now()+5000;while(!window.discoveryKeys){if(Date.now()>end)throw Error("Discovery fixture unavailable");await new Promise(requestAnimationFrame)};return window.discoveryKeys.probe()});
  win.webContents.debugger.attach("1.3"); const evidence=[];
  for(const language of ["en","zh-CN"]) {
   await run(language=>window.discoveryKeys.show(language),language);
   for(const width of [1280,390]) {
    await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride",{width,height:850,deviceScaleFactor:1,mobile:false});
    const state=await run(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve({width:innerWidth,scroll:document.documentElement.scrollWidth,editor:document.querySelectorAll("[data-direction-editor]").length,workspaces:document.querySelectorAll("[data-discovery-workspace]").length})))));
    if(state.scroll>width||state.editor!==1||state.workspaces!==1)throw Error(JSON.stringify(state));
    fs.writeFileSync(path.join(__dirname,language+"-"+width+".png"),(await win.webContents.capturePage()).toPNG()); evidence.push({language,...state});
   }
  }
  fs.writeFileSync(path.join(__dirname,"console-errors.json"),JSON.stringify(errors,null,2));if(errors.length)throw Error(errors.join("\\n"));fs.writeFileSync(path.join(__dirname,"evidence.json"),JSON.stringify(evidence,null,2));console.log("DISCOVERY_KEYS_OK");app.exit(0);
 }catch(error){console.error(errors.join("\\n"));console.error(error.stack);app.exit(1)}
});`);
  const env = { ...process.env, HOME: join(dir, "home") }; delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(resolveElectronBinary(root).electronBinary, [join(dir, "main.cjs")], { env, stdio: ["ignore", "pipe", "pipe"] });
  let output = ""; for (const stream of [child.stdout, child.stderr]) { stream.setEncoding("utf8"); stream.on("data", chunk => { output += chunk; }); }
  const timer = setTimeout(() => child.kill("SIGKILL"), 90000);
  let code; try { code = await new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); }); } finally { clearTimeout(timer); }
  assert.equal(code, 0, output.slice(-10000)); assert.match(output, /DISCOVERY_KEYS_OK/);
  console.log("Discovery key CDP evidence: " + dir);
});
