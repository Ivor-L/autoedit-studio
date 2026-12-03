import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { repositoryRoot, resolveElectronBinary } from "../../../scripts/e2e/boot.mjs";
const root = repositoryRoot(), baseline = "d5773b7";
const { build } = createRequire(join(root, "packages/agent-runtime/package.json"))("esbuild");
const selected = process.env.NEXCUT_DETAIL_SCENARIOS?.split(",");
const scenarios = selected ?? ["saved-start", "header", "manual", "readonly", "unready", "foreign", "malformed-source", "source-title", "no-visual", "validation", "pending", "402", "timeout", "timeout-empty", "malformed", "malformed-url", "malformed-note", "malformed-status", "double", "scope", "profile", "item", "unmount", "remount", "account-close", "account-unmount", "account-item", "summary", "summary-topic", "summary-close", "summary-foreign", "summary-malformed", "summary-unready", "visual"];
test("P2.10 detail topic handoff, visual preset requests and Work script reference summary", { timeout: 300000 }, async t => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "breakdown-detail-ui-"));
  const source = await readFile(join(root, "apps/desktop/test/breakdown-detail-user-path-fixture.tsx"), "utf8");
  const oldSources = new Map(["InspirationDetail.tsx", "BreakdownInspector.tsx", "ProjectPage.tsx"].map(name => { const path = "apps/desktop/src/features/content-factory/" + name; return [path, execFileSync("git", ["show", baseline + ":" + path], { cwd: root, encoding: "utf8" })]; }));
  const savedBoardPath = "apps/desktop/src/features/content-factory/TopicBoard.tsx";
  oldSources.set(savedBoardPath, execFileSync("git", ["show", "1b6b984:" + savedBoardPath], { cwd: root, encoding: "utf8" }));
  for (const [path, contents] of oldSources) { const overlay=join(temp,"baseline/source-overlay",path); await mkdir(dirname(overlay),{recursive:true});await writeFile(overlay,contents); }
  for (const candidate of selected ? ["current"] : ["baseline", "saved-baseline", "current"]) {
    const output = join(temp, candidate); await mkdir(output, { recursive: true });
    await build({ stdin: { contents: source, resolveDir: join(root,"apps/desktop/test"), sourcefile:"breakdown-detail-user-path-fixture.tsx", loader:"tsx" }, outfile:join(output,"renderer.js"), bundle:true, platform:"browser", format:"esm", jsx:"automatic",
      define:{"process.env.NODE_ENV":'"production"',"import.meta.env.DEV":"false"},
      alias:{"@pi-desktop/i18n":join(root,"packages/i18n/src"),...Object.fromEntries(["react","react-dom","i18next","react-i18next"].map(name=>[name,join(root,"apps/desktop/node_modules",name)]))},
      plugins:[{name:"old-source-overlay",setup(plugin){if(candidate!=="current")plugin.onLoad({filter:/InspirationDetail\.tsx$|BreakdownInspector\.tsx$|ProjectPage\.tsx$|TopicBoard\.tsx$/},args=>{const path=relative(root,args.path);if((candidate==="saved-baseline")!==(path===savedBoardPath))return;const old=oldSources.get(path)?.replace('import { ACCOUNT_EVENT } from "../autoedit/AutoeditAccount";', 'import { ACCOUNT_EVENT } from "../autoedit/accountEvents";');return old?{contents:old,resolveDir:dirname(args.path),loader:"tsx"}:undefined;});}},{name:"url-assets",setup(plugin){plugin.onResolve({filter:/\?url$/},args=>({path:args.path,namespace:"url"}));plugin.onLoad({filter:/.*/,namespace:"url"},()=>({contents:'export default "unused.js"',loader:"js"}));}}],
      loader:{".png":"dataurl",".woff":"dataurl",".woff2":"dataurl",".ttf":"dataurl"},nodePaths:[join(root,"apps/desktop/node_modules")],
    });
    const assets=join(root,"apps/desktop/out/renderer/assets"),css=(await readdir(assets)).find(n=>/^index-.*\.css$/.test(n));assert.ok(css);
    await writeFile(join(output,"global.css"),await readFile(join(assets,css)));
    await writeFile(join(output,"index.html"),'<!doctype html><html data-theme="dark" data-platform="darwin"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="global.css"><link rel="stylesheet" href="renderer.css"><style>html,body,#root{height:100%;margin:0}.main-pane{height:100%;min-height:0}</style><body><div id="root"></div><script type="module" src="renderer.js"></script></body></html>');
  }
  await writeFile(join(temp,"main.cjs"),`
const {app,BrowserWindow,session}=require("electron"),fs=require("node:fs"),path=require("node:path");
const candidate=process.argv[2],scenario=process.argv[3],output=process.argv[4];app.setPath("userData",path.join(output,"profile"));
app.whenReady().then(async()=>{
 const errors=[],network=[];session.defaultSession.webRequest.onBeforeRequest({urls:["http://*/*","https://*/*","ws://*/*","wss://*/*"]},(r,cb)=>{network.push(r.url);cb({cancel:true});});
 const win=new BrowserWindow({show:false,width:1280,height:1000,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}});
 win.webContents.on("console-message",e=>{if(e.level==="error")errors.push(e.message);});win.webContents.setWindowOpenHandler(()=>({action:"deny"}));
 const run=expression=>win.webContents.executeJavaScript(expression);
 try{
  await win.loadFile(path.join(__dirname,candidate,"index.html"));await run('new Promise((resolve,reject)=>{const end=performance.now()+7000;const ready=()=>window.breakdownProbe?resolve():performance.now()>end?reject(Error("Fixture missing")):setTimeout(ready,10);ready()})');
  let result;
  if(scenario==="visual"){
   win.webContents.debugger.attach("1.3");const cdp=(method,params)=>win.webContents.debugger.sendCommand(method,params),geometry=[];
   for(const language of ["en","zh-CN"])for(const theme of ["light","dark"])for(const width of [1280,390])for(const state of ["header","visual","request","summary"]){
    await win.loadFile(path.join(__dirname,candidate,"index.html"));await run('new Promise(r=>{const ready=()=>window.breakdownProbe?r():setTimeout(ready,10);ready()})');
    await cdp("Emulation.setDeviceMetricsOverride",{width,height:1000,deviceScaleFactor:1,mobile:width===390});await cdp("Emulation.setTouchEmulationEnabled",{enabled:width===390});
    await run('document.documentElement.dataset.theme='+JSON.stringify(theme));const selector=await run('window.breakdownVisual('+JSON.stringify(language)+','+JSON.stringify(state)+')');
    const p=await run('window.breakdownLayout('+JSON.stringify(selector)+')'),label=language+"-"+theme+"-"+width+"-"+state;geometry.push({label,...p});
    if(p.width>width+1||p.card.overflow||p.card.x < -1||p.card.right>width+1||p.rect.x<0||p.rect.right>width+1||p.rect.y<0||p.rect.bottom>1001||p.rect.height<28||!p.hit||p.posts||p.prompts)throw Error("Detail/summary clipping or hit target "+label+" "+JSON.stringify(p));
    const expected=state==="header"?(language==="en"?"Start":"开始做"):state==="summary"?(language==="en"?"Expand full breakdown":"展开完整拆解"):state==="request"?(language==="en"?"Submit preset request":"提交预设申请"):(language==="en"?"Make motion preset":"做成动效预设");if(!p.label.includes(expected))throw Error("Localization "+label);
    const shot=await cdp("Page.captureScreenshot",{format:"png",captureBeyondViewport:true});fs.writeFileSync(path.join(output,label+".png"),Buffer.from(shot.data,"base64"));
    await cdp("Input.dispatchMouseEvent",{type:"mousePressed",button:"left",clickCount:1,...p.target});await cdp("Input.dispatchMouseEvent",{type:"mouseReleased",button:"left",clickCount:1,...p.target});
    await run('window.breakdownAfterClick('+JSON.stringify(state)+')');
    const after=await cdp("Page.captureScreenshot",{format:"png",captureBeyondViewport:true});fs.writeFileSync(path.join(output,label+"-after.png"),Buffer.from(after.data,"base64"));
   }fs.writeFileSync(path.join(output,"geometry.json"),JSON.stringify(geometry,null,2));
   const images=fs.readdirSync(output).filter(name=>name.endsWith(".png")).sort();fs.writeFileSync(path.join(output,"index.html"),'<!doctype html><meta charset="utf-8"><title>P2.10 offline CDP evidence</title><style>body{font:14px system-ui;background:#202124;color:white}main{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px}figure{margin:0}img{max-width:100%;border:1px solid #777}a{color:inherit}</style><h1>P2.10: en/zh · light/dark · 1280/390 · before/after coordinate clicks</h1><main>'+images.map(name=>'<figure><figcaption>'+name+'</figcaption><a href="'+name+'"><img loading="lazy" src="'+name+'"></a></figure>').join('')+'</main>');
   result={scenario,variants:geometry.length,geometry};
  }else result=await run('window.breakdownProbe('+JSON.stringify(scenario)+')');
  if(errors.length||network.length)throw Error(JSON.stringify({errors,network}));
  fs.writeFileSync(path.join(output,"result.json"),JSON.stringify({...result,errors,network},null,2));console.log("SOURCE_BOARD_PROBE "+JSON.stringify(result));app.exit(0);
 }catch(e){fs.writeFileSync(path.join(output,"failure.json"),JSON.stringify({message:e.message,errors,network},null,2));console.error(e.stack||e);app.exit(1);}
});`);
  const run=async(candidate,scenario)=>{const outputDir=join(temp,candidate+"-"+scenario);await mkdir(join(outputDir,"home"),{recursive:true});const env={...process.env,HOME:join(outputDir,"home")};delete env.ELECTRON_RUN_AS_NODE;const child=spawn(resolveElectronBinary(root).electronBinary,[join(temp,"main.cjs"),candidate,scenario,outputDir],{env,stdio:["ignore","pipe","pipe"]});let output="";for(const s of [child.stdout,child.stderr]){s.setEncoding("utf8");s.on("data",c=>output+=c);}const timer=setTimeout(()=>child.kill("SIGKILL"),30000);let code;try{code=await new Promise((r,j)=>{child.once("error",j);child.once("close",r);});}finally{clearTimeout(timer);}await writeFile(join(outputDir,"process.log"),output);return{code,output,outputDir};};
  if(!selected) for(const scenario of ["header","pending","summary"])await t.test("old-code red: "+scenario,async()=>{const result=await run("baseline",scenario);assert.notEqual(result.code,0);const failure=JSON.parse(await readFile(join(result.outputDir,"failure.json"),"utf8"));assert.match(failure.message,scenario==="header"?/Detail header Start must exist/:scenario==="pending"?/Visual Make motion preset CTA must exist/:/Script pane breakdown summary must exist/);assert.deepEqual(failure.errors,[]);assert.deepEqual(failure.network,[]);});
  if(!selected) await t.test("P2.11 old-code red: saved topic automatic write",async()=>{const result=await run("saved-baseline","saved-start");assert.notEqual(result.code,0);const failure=JSON.parse(await readFile(join(result.outputDir,"failure.json"),"utf8"));assert.match(failure.message,/Saved topic automatically starts real writing request/);assert.deepEqual(failure.errors,[]);assert.deepEqual(failure.network,[]);});
  for(const scenario of scenarios)await t.test(scenario,async()=>{const result=await run("current",scenario);assert.equal(result.code,0,result.output.slice(-8000));const data=JSON.parse(await readFile(join(result.outputDir,"result.json"),"utf8"));assert.deepEqual(data.errors,[]);assert.deepEqual(data.network,[]);if(scenario==="visual")assert.equal(data.variants,32);});
  console.log("P2.10 detail CDP and old-code evidence: "+temp);
});
