import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { repositoryRoot, resolveElectronBinary } from "../../../scripts/e2e/boot.mjs";
const root = repositoryRoot(), baseline = "535e1d6";
const { build } = createRequire(join(root, "packages/agent-runtime/package.json"))("esbuild");
const scenarios = ["controls", "standalone", "partition", "ownership", "statuses", "bounded", "route", "poll", "402", "503", "timeout", "malformed", "json", "deadline", "poll-error", "late-profile", "late-owner", "unmount", "visual"];
test("P2.12 public Factory type filter and independent edits: red/green, scopes, reads, route and full CSS CDP", { timeout: 180000 }, async t => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "factory-board-filter-"));
  const source = await readFile(join(root, "apps/desktop/test/factory-board-filter-fixture.tsx"), "utf8");
  const oldSources = new Map(["TopicBoard.tsx", "SmartEditBoard.tsx"].map(name => { const path = "apps/desktop/src/features/content-factory/" + name; return [path, execFileSync("git", ["show", baseline + ":" + path], { cwd: root, encoding: "utf8" })]; }));
  for (const [path, contents] of oldSources) { const overlay = join(temp, "baseline/source-overlay", path); await mkdir(dirname(overlay), { recursive: true }); await writeFile(overlay, contents); }
  for (const candidate of ["baseline", "current"]) {
    const output = join(temp, candidate); await mkdir(output, { recursive: true });
    await build({ stdin: { contents: source, resolveDir: join(root, "apps/desktop/test"), sourcefile: "factory-board-filter-fixture.tsx", loader: "tsx" }, outfile: join(output, "renderer.js"), bundle: true, platform: "browser", format: "esm", jsx: "automatic",
      define: { "process.env.NODE_ENV": '"production"', "import.meta.env.DEV": "false" },
      alias: { "@pi-desktop/i18n": join(root, "packages/i18n/src"), ...Object.fromEntries(["react", "react-dom", "i18next", "react-i18next"].map(name => [name, join(root, "apps/desktop/node_modules", name)])) },
      plugins: [{ name: "old-source-overlay", setup(plugin) { if (candidate === "baseline") plugin.onLoad({ filter: /TopicBoard\.tsx$|SmartEditBoard\.tsx$/ }, args => { const old = oldSources.get(relative(root, args.path)); return old ? { contents: old, resolveDir: dirname(args.path), loader: "tsx" } : undefined; }); } }, { name: "url-assets", setup(plugin) { plugin.onResolve({ filter: /\?url$/ }, args => ({ path: args.path, namespace: "url" })); plugin.onLoad({ filter: /.*/, namespace: "url" }, () => ({ contents: 'export default "unused.js"', loader: "js" })); } }],
      loader: { ".png": "dataurl", ".woff": "dataurl", ".woff2": "dataurl", ".ttf": "dataurl" }, nodePaths: [join(root, "apps/desktop/node_modules")],
    });
    const assets = join(root, "apps/desktop/out/renderer/assets"), css = (await readdir(assets)).find(n => /^index-.*\.css$/.test(n)); assert.ok(css);
    await writeFile(join(output, "global.css"), await readFile(join(assets, css)));
    await writeFile(join(output, "index.html"), '<!doctype html><html data-theme="dark" data-platform="darwin"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="global.css"><link rel="stylesheet" href="renderer.css"><style>html,body,#root{height:100%;margin:0}.main-pane{height:100%;min-height:0}</style><body><div id="root"></div><script type="module" src="renderer.js"></script></body></html>');
  }
  await writeFile(join(temp, "main.cjs"), `
const {app,BrowserWindow,session}=require("electron"),fs=require("node:fs"),path=require("node:path");
const candidate=process.argv[2],scenario=process.argv[3],output=process.argv[4];app.setPath("userData",path.join(output,"profile"));app.setPath("sessionData",path.join(output,"session"));
app.whenReady().then(async()=>{
 const errors=[],network=[];session.defaultSession.webRequest.onBeforeRequest({urls:["http://*/*","https://*/*","ws://*/*","wss://*/*"]},(r,cb)=>{network.push(r.url);cb({cancel:true});});
 const win=new BrowserWindow({show:false,width:1280,height:1000,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}});
 win.webContents.on("console-message",e=>{if(e.level==="error")errors.push(e.message);});win.webContents.setWindowOpenHandler(()=>({action:"deny"}));session.defaultSession.setPermissionRequestHandler((_c,_p,cb)=>cb(false));
 const run=expression=>win.webContents.executeJavaScript(expression);
 try{
  await win.loadFile(path.join(__dirname,candidate,"index.html"));await run('new Promise((resolve,reject)=>{const end=performance.now()+7000;const ready=()=>window.factoryFilterProbe?resolve():performance.now()>end?reject(Error("Fixture missing")):setTimeout(ready,10);ready()})');
  let result;
  if(scenario==="visual"){
   win.webContents.debugger.attach("1.3");const cdp=(method,params)=>win.webContents.debugger.sendCommand(method,params),geometry=[];
   await cdp("Runtime.enable");win.webContents.debugger.on("message",(_e,method,params)=>{if(method==="Runtime.exceptionThrown")errors.push(JSON.stringify(params.exceptionDetails));});
   for(const language of ["en","zh-CN"])for(const theme of ["light","dark"])for(const width of [1280,390]){
    await cdp("Emulation.setDeviceMetricsOverride",{width,height:1000,deviceScaleFactor:1,mobile:width===390});await cdp("Emulation.setTouchEmulationEnabled",{enabled:width===390});
    await run('document.documentElement.dataset.theme='+JSON.stringify(theme));await run('window.factoryFilterVisual('+JSON.stringify(language)+')');
    for(const index of [1,2,0]){
     const label=language+"-"+theme+"-"+width+"-"+index;
     await run('window.factoryFilterGeometry('+index+')');await run('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
     const p=await run('window.factoryFilterGeometry('+index+')');
     if(p.width>width||p.rect.x<0||p.rect.right>width||p.rect.y<46||p.rect.bottom>1000||p.rect.height<28||p.rect.width<28||!p.hit||p.bounds.some(b=>b.x<0||b.right>width||b.overflow))throw Error("Filter/card clipping or hit target "+label+" "+JSON.stringify(p));
     const expected=language==="en"?["All","Avatar","Smart edit"]:["全部","数字人","智能剪辑"];if(p.label!==expected[index])throw Error("Localized filter "+label);
     await cdp("Input.dispatchMouseEvent",{type:"mousePressed",button:"left",clickCount:1,...p.target});await cdp("Input.dispatchMouseEvent",{type:"mouseReleased",button:"left",clickCount:1,...p.target});
     await run('window.factoryFilterAfter('+index+')');const after=await run('window.factoryFilterGeometry('+index+')');geometry.push({label,...after});
     const shot=await cdp("Page.captureScreenshot",{format:"png"});fs.writeFileSync(path.join(output,label+".png"),Buffer.from(shot.data,"base64"));
    }
   }
   await run('document.querySelectorAll("[data-topic-board] [role=radio]")[1].focus()');
   await cdp("Input.dispatchKeyEvent",{type:"keyDown",key:"Enter",code:"Enter",windowsVirtualKeyCode:13,text:"\\r"});await cdp("Input.dispatchKeyEvent",{type:"keyUp",key:"Enter",code:"Enter",windowsVirtualKeyCode:13});await run('window.factoryFilterAfter(1)');
   await run('document.querySelectorAll("[data-topic-board] [role=radio]")[2].focus()');
   await cdp("Input.dispatchKeyEvent",{type:"keyDown",key:" ",code:"Space",windowsVirtualKeyCode:32,text:" "});await cdp("Input.dispatchKeyEvent",{type:"keyUp",key:" ",code:"Space",windowsVirtualKeyCode:32});await run('window.factoryFilterAfter(2)');
   const cut=await run('window.factoryFilterCutTarget()');await cdp("Input.dispatchMouseEvent",{type:"mousePressed",button:"left",clickCount:1,...cut});await cdp("Input.dispatchMouseEvent",{type:"mouseReleased",button:"left",clickCount:1,...cut});await run('window.factoryFilterCutOpened()');
   fs.writeFileSync(path.join(output,"geometry.json"),JSON.stringify(geometry,null,2));
   const images=fs.readdirSync(output).filter(name=>name.endsWith(".png")).sort();fs.writeFileSync(path.join(output,"index.html"),'<!doctype html><meta charset="utf-8"><title>P2.12 offline CDP evidence</title><style>body{font:14px system-ui;background:#202124;color:white}main{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px}figure{margin:0}img{max-width:100%;border:1px solid #777}a{color:inherit}</style><h1>P2.12: en/zh · light/dark · 1280/390 · actual filter clicks</h1><main>'+images.map(name=>'<figure><figcaption>'+name+'</figcaption><a href="'+name+'"><img loading="lazy" src="'+name+'"></a></figure>').join('')+'</main>');result={scenario,variants:geometry.length,keyboard:true};
  }else result=await run('window.factoryFilterProbe('+JSON.stringify(scenario)+')');
  if(errors.length||network.length)throw Error(JSON.stringify({errors,network}));
  fs.writeFileSync(path.join(output,"result.json"),JSON.stringify({...result,errors,network},null,2));console.log("FACTORY_FILTER_PROBE "+JSON.stringify(result));app.exit(0);
 }catch(e){fs.writeFileSync(path.join(output,"failure.json"),JSON.stringify({message:e.message,errors,network},null,2));console.error(e.stack||e);app.exit(1);}
});`);
  const run = async (candidate, scenario) => {
    const outputDir = join(temp, candidate + "-" + scenario); await mkdir(join(outputDir, "home"), { recursive: true });
    const env = { ...process.env, HOME: join(outputDir, "home") }; delete env.ELECTRON_RUN_AS_NODE;
    const child = spawn(resolveElectronBinary(root).electronBinary, [join(temp, "main.cjs"), candidate, scenario, outputDir], { env, stdio: ["ignore", "pipe", "pipe"] });
    let output = ""; for (const stream of [child.stdout, child.stderr]) { stream.setEncoding("utf8"); stream.on("data", c => output += c); }
    const timer = setTimeout(() => child.kill("SIGKILL"), 30000); let code;
    try { code = await new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); }); } finally { clearTimeout(timer); }
    await writeFile(join(outputDir, "process.log"), output); return { code, output, outputDir };
  };
  for (const scenario of ["controls", "standalone"]) await t.test("535e1d6 behavioral red: " + scenario, async () => {
    const r = await run("baseline", scenario); assert.notEqual(r.code, 0);
    assert.match(r.output, scenario === "controls" ? /P2\.12: missing All \/ Avatar \/ Smart edit filter/ : /P2\.12: standalone jobs missing from production board/, r.output);
    const failure = JSON.parse(await readFile(join(r.outputDir, "failure.json"), "utf8")); assert.deepEqual(failure.errors, []); assert.deepEqual(failure.network, []);
  });
  for (const scenario of scenarios) await t.test(scenario, async () => {
    const r = await run("current", scenario); assert.equal(r.code, 0, r.output.slice(-10000));
    const data = JSON.parse(await readFile(join(r.outputDir, "result.json"), "utf8")); assert.deepEqual(data.errors, []); assert.deepEqual(data.network, []);
    if (scenario === "visual") assert.equal(data.variants, 24);
  });
  console.log("P2.12 old overlays, logs and CDP gallery: " + temp);
});
