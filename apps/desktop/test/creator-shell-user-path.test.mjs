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

test("creator shell preserves model choice, hides workspace noise and exposes truthful draft/error states", { timeout: 120000 }, async () => {
  const dir = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "creator-shell-ui-"));
  await mkdir(join(dir, "home"));
  await build({
    stdin: { contents: await readFile(join(root, "scripts/e2e/creator-shell-fixture.tsx"), "utf8"), resolveDir: join(root, "scripts/e2e"), sourcefile: "creator-shell-fixture.tsx", loader: "tsx" },
    outfile: join(dir, "renderer.js"), bundle: true, platform: "browser", format: "esm", jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"', "import.meta.env.DEV": "false" },
    alias: { "@pi-desktop/i18n": join(root, "packages/i18n/src"), ...Object.fromEntries(["react", "react-dom", "i18next", "react-i18next"].map(name => [name, join(root, "apps/desktop/node_modules", name)])) },
    plugins: [{ name: "fixture-assets", setup(plugin) {
      plugin.onResolve({ filter: /\?url$/ }, args => ({ path: args.path, namespace: "fixture-url" }));
      plugin.onLoad({ filter: /.*/, namespace: "fixture-url" }, () => ({ contents: 'export default "unused.js"', loader: "js" }));
    } }], loader: { ".png": "dataurl", ".woff2": "dataurl", ".woff": "dataurl", ".ttf": "dataurl" }, nodePaths: [join(root, "apps/desktop/node_modules")],
  });
  const assets = join(root, "apps/desktop/out/renderer/assets");
  await writeFile(join(dir, "global.css"), await readFile(join(assets, (await readdir(assets)).find(name => /^index-.*\.css$/.test(name)))));
  await writeFile(join(dir, "index.html"), `<!doctype html><html data-theme="dark" data-platform="darwin"><meta charset="utf-8"><link rel="stylesheet" href="global.css"><link rel="stylesheet" href="renderer.css"><style>
html,body{margin:0;background:var(--ds-bg-primary);color:var(--ds-text-primary)}.creator-fixture{display:flex;height:100vh;min-width:0}.creator-fixture>.sidebar{position:relative;width:260px;flex:none}.creator-fixture>main{display:flex;flex-direction:column;flex:1;min-width:0}.creator-fixture-content{padding:24px;flex:1;overflow:auto}.creator-fixture .composer-dock{position:relative;width:100%;flex:none}.creator-fixture .composer-shell{margin:0 auto;max-width:760px}.creator-fixture .cf-project-grid{grid-template-columns:repeat(auto-fill,minmax(210px,1fr))}@media(max-width:600px){.creator-fixture>.sidebar{display:none}.creator-fixture-content{padding:12px}}
</style><div id="root"></div><script type="module" src="renderer.js"></script></html>`);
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
  await run(async()=>{const until=async fn=>{const end=Date.now()+4000;while(!fn()){if(Date.now()>end)throw Error("Fixture did not settle");await new Promise(requestAnimationFrame)}};
    await until(()=>window.creatorFixture);document.querySelector(".composer-model-thinking-chip").click();await until(()=>document.querySelector('.composer-model-option[title="model-b"]'));
    document.querySelector('.composer-model-option[title="model-b"]').click();await until(()=>window.creatorFixture.state().model==="model-b");
    const editor=document.querySelector(".composer-input");editor.textContent="Fixture explicit message";editor.dispatchEvent(new InputEvent("input",{bubbles:true,inputType:"insertText"}));
    await until(()=>!document.querySelector(".send-btn").disabled);document.querySelector(".send-btn").click();await until(()=>window.creatorFixture.state().sent===1);
    const details=document.querySelector(".creator-error details");if(details.open)throw Error("Technical detail must start collapsed");details.querySelector("summary").click();if(!details.open)throw Error("Details not interactive");details.querySelector("summary").click();
  });
  win.webContents.debugger.attach("1.3"); const evidence=[];
  for(const language of ["en","zh-CN"]) {
   await run(language=>window.creatorFixture.show(language),language);
   for(const width of [1280,390]) {
    await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride",{width,height:850,deviceScaleFactor:1,mobile:false});
    const state=await run(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve({width:innerWidth,scroll:document.documentElement.scrollWidth,model:document.querySelector(".composer-model-thinking-chip").getBoundingClientRect().width,noise:document.querySelectorAll("[data-sidebar-project-group],.thread-item-project,.ct-project,.composer-mode-chip,.composer-permission-chip").length,draft:document.querySelector('[data-stage="script"][data-state="draft"]')?.textContent,errors:window.creatorFixture.state()})))));
    if(state.scroll>width||!state.model||state.noise||!state.draft||state.errors.failures.length||state.errors.model!=="model-b"||state.errors.permission!=="ask")throw Error(JSON.stringify(state));
    fs.writeFileSync(path.join(__dirname,language+"-"+width+".png"),(await win.webContents.capturePage()).toPNG()); evidence.push({language,...state});
   }
  }
  if(errors.length)throw Error(errors.join("\\n"));fs.writeFileSync(path.join(__dirname,"evidence.json"),JSON.stringify(evidence,null,2));console.log("CREATOR_SHELL_OK");app.exit(0);
 }catch(error){console.error(error.stack);app.exit(1)}
});`);
  const env = { ...process.env, HOME: join(dir, "home") }; delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(resolveElectronBinary(root).electronBinary, [join(dir, "main.cjs")], { env, stdio: ["ignore", "pipe", "pipe"] });
  let output = ""; for (const stream of [child.stdout, child.stderr]) { stream.setEncoding("utf8"); stream.on("data", chunk => { output += chunk; }); }
  const timer = setTimeout(() => child.kill("SIGKILL"), 90000);
  let code; try { code = await new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); }); } finally { clearTimeout(timer); }
  assert.equal(code, 0, output.slice(-10000)); assert.match(output, /CREATOR_SHELL_OK/);
  console.log("Creator shell CDP evidence: " + dir);
});
