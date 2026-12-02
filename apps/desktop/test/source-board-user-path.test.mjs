import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { repositoryRoot, resolveElectronBinary } from "../../../scripts/e2e/boot.mjs";
const root = repositoryRoot(), baseline = "b57e8be";
const { build } = createRequire(join(root, "packages/agent-runtime/package.json"))("esbuild");
const scenarios = ["capture-filter", "new-filter", "labels", "capture", "capture-402", "capture-timeout", "capture-malformed", "poll", "detail-poll", "actions", "uncertain", "402", "timeout", "malformed", "duplicate", "late-owner", "unmount", "visual"];
test("P2.7 source cards, deliberate actions and persistent observation", { timeout: 180000 }, async t => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "source-board-ui-"));
  const source = await readFile(join(root, "apps/desktop/test/source-board-user-path-fixture.tsx"), "utf8");
  const oldSources = new Map(["InspirationPage.tsx", "TopicBoard.tsx"].map(name => { const path = "apps/desktop/src/features/content-factory/" + name; return [path, execFileSync("git", ["show", baseline + ":" + path], { cwd: root, encoding: "utf8" })]; }));
  for (const candidate of ["baseline", "current"]) {
    const output = join(temp, candidate); await mkdir(output, { recursive: true });
    await build({ stdin: { contents: source, resolveDir: join(root,"apps/desktop/test"), sourcefile:"source-board-user-path-fixture.tsx", loader:"tsx" }, outfile:join(output,"renderer.js"), bundle:true, platform:"browser", format:"esm", jsx:"automatic",
      define:{"process.env.NODE_ENV":'"production"',"import.meta.env.DEV":"false"},
      alias:{"@pi-desktop/i18n":join(root,"packages/i18n/src"),...Object.fromEntries(["react","react-dom","i18next","react-i18next"].map(name=>[name,join(root,"apps/desktop/node_modules",name)]))},
      plugins:[{name:"old-source-overlay",setup(plugin){if(candidate==="baseline")plugin.onLoad({filter:/InspirationPage\.tsx$|TopicBoard\.tsx$/},args=>{const old=oldSources.get(relative(root,args.path));return old?{contents:old,resolveDir:dirname(args.path),loader:"tsx"}:undefined;});}},{name:"url-assets",setup(plugin){plugin.onResolve({filter:/\?url$/},args=>({path:args.path,namespace:"url"}));plugin.onLoad({filter:/.*/,namespace:"url"},()=>({contents:'export default "unused.js"',loader:"js"}));}}],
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
  await win.loadFile(path.join(__dirname,candidate,"index.html"));await run('new Promise((resolve,reject)=>{const end=performance.now()+7000;const ready=()=>window.sourceBoardProbe?resolve():performance.now()>end?reject(Error("Fixture missing")):setTimeout(ready,10);ready()})');
  let result;
  if(scenario==="visual"){
   win.webContents.debugger.attach("1.3");const cdp=(method,params)=>win.webContents.debugger.sendCommand(method,params),geometry=[];
   for(const language of ["en","zh-CN"])for(const theme of ["light","dark"])for(const width of [1280,390]){
    await cdp("Emulation.setDeviceMetricsOverride",{width,height:1000,deviceScaleFactor:1,mobile:width===390});await cdp("Emulation.setTouchEmulationEnabled",{enabled:width===390});
    await run('document.documentElement.dataset.theme='+JSON.stringify(theme));await run('window.sourceBoardVisual('+JSON.stringify(language)+')');
    let p=await run('window.sourceBoardLayout()');await cdp("Input.dispatchMouseEvent",{type:"mouseMoved",...p.target});await run('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
    p=await run('window.sourceBoardLayout()');const label=language+"-"+theme+"-"+width;geometry.push({label,...p});if(p.width>width+1||p.overflow||!p.visible||!p.failed)throw Error("Source card geometry "+JSON.stringify(p));
    const hit=await run('(()=>{const p=window.sourceBoardLayout().target,n=document.elementFromPoint(p.x,p.y);return !!n?.closest("[data-action=cancel-source]")})()');if(!hit)throw Error("Source action hit target");
    const shot=await cdp("Page.captureScreenshot",{format:"png",captureBeyondViewport:true});fs.writeFileSync(path.join(output,label+".png"),Buffer.from(shot.data,"base64"));
    await cdp("Input.dispatchMouseEvent",{type:"mousePressed",button:"left",clickCount:1,...p.target});await cdp("Input.dispatchMouseEvent",{type:"mouseReleased",button:"left",clickCount:1,...p.target});
    await run('new Promise((resolve,reject)=>{const end=performance.now()+3000;const ready=()=>Array.from(document.querySelectorAll("[data-topic-card]")).find(n=>n.dataset.topicCard==="inspiration:fetching")?.dataset.sourceStatus==="failed"?resolve():performance.now()>end?reject(Error("Coordinate cancel failed")):setTimeout(ready,10);ready()})');
   }result={scenario,variants:geometry.length,geometry};
  }else result=await run('window.sourceBoardProbe('+JSON.stringify(scenario)+')');
  if(errors.length||network.length)throw Error(JSON.stringify({errors,network}));
  fs.writeFileSync(path.join(output,"result.json"),JSON.stringify({...result,errors,network},null,2));console.log("SOURCE_BOARD_PROBE "+JSON.stringify(result));app.exit(0);
 }catch(e){fs.writeFileSync(path.join(output,"failure.json"),JSON.stringify({message:e.message,errors,network},null,2));console.error(e.stack||e);app.exit(1);}
});`);
  const run=async(candidate,scenario)=>{const outputDir=join(temp,candidate+"-"+scenario);await mkdir(join(outputDir,"home"),{recursive:true});const env={...process.env,HOME:join(outputDir,"home")};delete env.ELECTRON_RUN_AS_NODE;const child=spawn(resolveElectronBinary(root).electronBinary,[join(temp,"main.cjs"),candidate,scenario,outputDir],{env,stdio:["ignore","pipe","pipe"]});let output="";for(const s of [child.stdout,child.stderr]){s.setEncoding("utf8");s.on("data",c=>output+=c);}const timer=setTimeout(()=>child.kill("SIGKILL"),30000);let code;try{code=await new Promise((r,j)=>{child.once("error",j);child.once("close",r);});}finally{clearTimeout(timer);}await writeFile(join(outputDir,"process.log"),output);return{code,output,outputDir};};
  for(const scenario of ["labels","capture","poll"])await t.test("old-code red: "+scenario,async()=>{const result=await run("baseline",scenario);assert.notEqual(result.code,0);assert.match(result.output,/P2\.7: (?:distinct authoritative stage|timeout link immediately inserts|active list keeps polling)/,result.output.slice(-5000));const failure=JSON.parse(await readFile(join(result.outputDir,"failure.json"),"utf8"));assert.deepEqual(failure.errors,[]);assert.deepEqual(failure.network,[]);});
  const selected = process.env.NEXCUT_TEST_SCENARIOS?.split(",");
  for(const scenario of scenarios.filter(value => selected ? selected.includes(value) : !process.env.NEXCUT_TARGETED_ONLY || value !== "visual"))await t.test(scenario,async()=>{const result=await run("current",scenario);assert.equal(result.code,0,result.output.slice(-8000));const data=JSON.parse(await readFile(join(result.outputDir,"result.json"),"utf8"));assert.deepEqual(data.errors,[]);assert.deepEqual(data.network,[]);if(scenario==="visual")assert.equal(data.variants,8);});
  console.log("Source board CDP and old-code evidence: "+temp);
});
