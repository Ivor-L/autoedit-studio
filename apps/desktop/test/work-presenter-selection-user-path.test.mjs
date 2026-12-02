import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { repositoryRoot, resolveElectronBinary } from "../../../scripts/e2e/boot.mjs";

const root=repositoryRoot(), baseline="cbf2448909fc4e20836151728ba7301bea98c122";
const {build}=createRequire(join(root,"packages/agent-runtime/package.json"))("esbuild");
const regressions={cards:/Initial chooser must show six actual thumbnail cards/,more:/Missing \[data-action="more-avatars"\]/,compact:/Mode switch must be compact/,"upload-area":/Recording needs a styled accessible video drop\/pick area/};
const scenarios=[...Object.keys(regressions),"upload","retry","invalid","pending-avatar","pending-recorded","pending-edit","pending-asr","pending-modal","pending-upload","signed-out","owner-late","project-late","unmount-late","avatar-retry","submit-retry","submit-refresh-retry","submit-auto-edit","insufficient-quote","localization"];
test("Work presenter: visual selection, compact mode, real safe recording upload",{timeout:180000},async t=>{
  const temp=await mkdtemp(join(process.env.PI_SCRATCH_DIR??tmpdir(),"work-presenter-selection-"));
  const source=await readFile(join(root,"apps/desktop/test/work-presenter-selection-user-path-fixture.tsx"),"utf8");
  const media=source.match(/const media = "data:video\/webm;base64,([^"]+)"/);assert.ok(media,"Synthetic fixture video");await writeFile(join(temp,"fixture.webm"),Buffer.from(media[1],"base64"));
  const oldPath="apps/desktop/src/features/content-factory/WorkPresenterStep.tsx";
  const oldSource=execFileSync("git",["show",baseline+":"+oldPath],{cwd:root,encoding:"utf8"});
  await writeFile(join(temp,"baseline-WorkPresenterStep.tsx"),oldSource);
  for(const candidate of process.env.NEXCUT_PRESENTER_BASELINE_ONLY==="1"?["baseline"]:["baseline","current"]){
    const output=join(temp,candidate);await mkdir(output,{recursive:true});
    await build({stdin:{contents:source,resolveDir:join(root,"apps/desktop/test"),sourcefile:"work-presenter-selection-user-path-fixture.tsx",loader:"tsx"},outfile:join(output,"renderer.js"),bundle:true,platform:"browser",format:"esm",jsx:"automatic",
      define:{"process.env.NODE_ENV":'"production"',"import.meta.env.DEV":"false"},
      alias:{"@pi-desktop/i18n":join(root,"packages/i18n/src"),...Object.fromEntries(["react","react-dom","i18next","react-i18next"].map(name=>[name,join(root,"apps/desktop/node_modules",name)]))},
      plugins:[{name:"old-presenter-overlay",setup(plugin){if(candidate==="baseline")plugin.onLoad({filter:/WorkPresenterStep\.tsx$/},args=>relative(root,args.path)===oldPath?{contents:oldSource,resolveDir:dirname(args.path),loader:"tsx"}:undefined);}},{name:"url-assets",setup(plugin){plugin.onResolve({filter:/\?url$/},args=>({path:args.path,namespace:"url"}));plugin.onLoad({filter:/.*/,namespace:"url"},()=>({contents:'export default "unused-worklet.js"',loader:"js"}));}}],loader:{".png":"dataurl",".woff":"dataurl",".woff2":"dataurl",".ttf":"dataurl"},nodePaths:[join(root,"apps/desktop/node_modules")]});
    await writeFile(join(output,"index.html"),'<!doctype html><html data-theme="dark" data-platform="darwin"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="renderer.css"><body><div id="root"></div><script type="module" src="renderer.js"></script></body></html>');
  }
  await writeFile(join(temp,"main.cjs"),`
const {app,BrowserWindow,session,protocol}=require("electron"),fs=require("node:fs"),path=require("node:path");
const [candidate,scenario,output]=process.argv.slice(2);app.setPath("userData",path.join(output,"profile"));app.setPath("sessionData",path.join(output,"session"));
protocol.registerSchemesAsPrivileged([{scheme:"work-presenter-media",privileges:{standard:true,secure:true,supportFetchAPI:true,stream:true}}]);
app.whenReady().then(async()=>{protocol.handle("work-presenter-media",()=>new Response(fs.readFileSync(path.join(__dirname,"fixture.webm")),{headers:{"content-type":"video/webm"}}));const errors=[],network=[];session.defaultSession.webRequest.onBeforeRequest({urls:["http://*/*","https://*/*","ws://*/*","wss://*/*"]},(request,done)=>{network.push(request.url);done({cancel:true});});
 const win=new BrowserWindow({show:false,width:1280,height:1000,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}});win.webContents.setWindowOpenHandler(()=>({action:"deny"}));
 win.webContents.on("console-message",event=>{if(event.level==="error")errors.push(event.message);});
 try {await win.loadFile(path.join(__dirname,candidate,"index.html"));const result=await win.webContents.executeJavaScript("window.workPresenterProbe("+JSON.stringify(scenario)+")");if(errors.length||network.length)throw Error(JSON.stringify({errors,network}));fs.writeFileSync(path.join(output,"result.json"),JSON.stringify({...result,errors,network},null,2));console.log("WORK_PRESENTER_PROBE "+JSON.stringify(result));app.exit(0);}
 catch(error){const body=await win.webContents.executeJavaScript("document.body.innerHTML");fs.writeFileSync(path.join(output,"failure.json"),JSON.stringify({message:error.message,errors,network,body},null,2));console.error(error.stack||error);app.exit(1);}
});`);
  async function run(candidate,scenario){const outputDir=join(temp,candidate+"-"+scenario);await mkdir(join(outputDir,"home"),{recursive:true});const env={...process.env,HOME:join(outputDir,"home")};delete env.ELECTRON_RUN_AS_NODE;
    const child=spawn(resolveElectronBinary(root).electronBinary,[join(temp,"main.cjs"),candidate,scenario,outputDir],{env,stdio:["ignore","pipe","pipe"]});let output="";for(const stream of[child.stdout,child.stderr]){stream.setEncoding("utf8");stream.on("data",chunk=>{output+=chunk;});}const timer=setTimeout(()=>child.kill("SIGKILL"),30000);let code;try{code=await new Promise((resolve,reject)=>{child.once("error",reject);child.once("close",resolve);});}finally{clearTimeout(timer);}await writeFile(join(outputDir,"process.log"),output);return{code,output,outputDir};}
  for(const[scenario,message]of Object.entries(regressions))await t.test("old-code red: "+scenario,async()=>{const result=await run("baseline",scenario);assert.notEqual(result.code,0,"Old public UI must fail regression");assert.match(result.output,message,result.output.slice(-5000));});
  if(process.env.NEXCUT_PRESENTER_BASELINE_ONLY!=="1")for(const scenario of scenarios)await t.test(scenario,async()=>{const result=await run("current",scenario);assert.equal(result.code,0,result.output.slice(-7000));const data=JSON.parse(await readFile(join(result.outputDir,"result.json"),"utf8"));assert.equal(data.realInternalWiring,true);assert.equal(data.unexpectedBoundaries,0);assert.deepEqual(data.errors,[]);assert.deepEqual(data.network,[]);});
  console.log("Work presenter evidence: "+temp);
});
