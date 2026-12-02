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

test("Rich profile public detail: six dimensions, paragraph retry/reopen and lossless four-step editing", { timeout: 90000 }, async () => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "rich-profile-ui-"));
  await build({ stdin: { contents: await readFile(join(root, "apps/desktop/test/profile-portrait-user-path-fixture.tsx"), "utf8"), resolveDir: join(root, "apps/desktop/test"), sourcefile: "profile-portrait-user-path-fixture.tsx", loader: "tsx" }, outfile: join(temp, "renderer.js"), bundle: true, platform: "browser", format: "esm", jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"', "import.meta.env.DEV": "false" },
    alias: { "@pi-desktop/i18n": join(root, "packages/i18n/src"), ...Object.fromEntries(["react", "react-dom", "i18next", "react-i18next"].map(name => [name, join(root, "apps/desktop/node_modules", name)])) },
    plugins: [{ name: "url-assets", setup(plugin) { plugin.onResolve({ filter: /\?url$/ }, args => ({ path: args.path, namespace: "url" })); plugin.onLoad({ filter: /.*/, namespace: "url" }, () => ({ contents: 'export default "unused.js"', loader: "js" })); } }],
    loader: { ".png": "dataurl", ".woff": "dataurl", ".woff2": "dataurl", ".ttf": "dataurl" }, nodePaths: [join(root, "apps/desktop/node_modules")],
  });
  const assets = join(root, "apps/desktop/out/renderer/assets"), css = (await readdir(assets)).find(name => /^index-.*\.css$/.test(name)); assert.ok(css);
  await writeFile(join(temp, "global.css"), await readFile(join(assets, css)));
  await writeFile(join(temp, "index.html"), '<!doctype html><html data-theme="light" data-platform="darwin"><meta charset="utf-8"><link rel="stylesheet" href="global.css"><link rel="stylesheet" href="renderer.css"><body><div id="root"></div><script type="module" src="renderer.js"></script></body></html>');
  await writeFile(join(temp, "main.cjs"), `
const {app,BrowserWindow,session}=require("electron"),fs=require("node:fs"),path=require("node:path");
const output=process.argv[2];app.setPath("userData",path.join(output,"profile"));
app.whenReady().then(async()=>{
 const errors=[],network=[],results=[];session.defaultSession.webRequest.onBeforeRequest({urls:["http://*/*","https://*/*","ws://*/*","wss://*/*"]},(request,done)=>{network.push(request.url);done({cancel:true});});
 const win=new BrowserWindow({show:false,width:1280,height:1000,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}});
 win.webContents.on("console-message",event=>{if(event.level==="error")errors.push(event.message);});
 try{
  for(const scenario of ["edit","wizard"]){
   await win.loadFile(path.join(__dirname,"index.html"),{query:{scenario}});
   results.push(await win.webContents.executeJavaScript("window.richProfileProbe()"));
   if(scenario==="edit"){
    win.webContents.debugger.attach("1.3");
    const shot=await win.webContents.debugger.sendCommand("Page.captureScreenshot",{format:"png"});fs.writeFileSync(path.join(output,"rich-profile-detail.png"),Buffer.from(shot.data,"base64"));
    await win.webContents.executeJavaScript('document.querySelector("[data-profile-dimension=memory]").scrollIntoView({block:"center"})');
    const end=await win.webContents.debugger.sendCommand("Page.captureScreenshot",{format:"png"});fs.writeFileSync(path.join(output,"rich-profile-memory.png"),Buffer.from(end.data,"base64"));win.webContents.debugger.detach();
   }
  }
  if(errors.length||network.length)throw Error(JSON.stringify({errors,network}));
  fs.writeFileSync(path.join(output,"result.json"),JSON.stringify({results,errors,network},null,2));console.log("RICH_PROFILE "+JSON.stringify({results,errors,network}));app.exit(0);
 }catch(error){console.error(error.stack||error);app.exit(1);}
});`);
  await mkdir(join(temp, "home")); const env = { ...process.env, HOME: join(temp, "home") }; delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(resolveElectronBinary(root).electronBinary, [join(temp, "main.cjs"), temp], { env, stdio: ["ignore", "pipe", "pipe"] }); let output = "";
  for (const stream of [child.stdout, child.stderr]) { stream.setEncoding("utf8"); stream.on("data", data => { output += data; }); }
  const timer = setTimeout(() => child.kill("SIGKILL"), 75000); let code;
  try { code = await new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); }); } finally { clearTimeout(timer); await writeFile(join(temp, "process.log"), output); }
  console.log("Rich profile evidence: " + temp); assert.equal(code, 0, output.slice(-9000));
  const result = JSON.parse(await readFile(join(temp, "result.json"), "utf8")); assert.deepEqual(result.errors, []); assert.deepEqual(result.network, []);
  assert.deepEqual(result.results.map(item => item.scenario), ["edit", "wizard"]); assert.ok(result.results.every(item => item.dimensions === 6 && item.paidCalls === 0));
});
