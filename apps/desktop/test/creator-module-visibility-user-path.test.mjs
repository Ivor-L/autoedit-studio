import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { repositoryRoot, resolveElectronBinary } from "../../../scripts/e2e/boot.mjs";
const root = repositoryRoot();
const { build } = createRequire(join(root, "packages/agent-runtime/package.json"))("esbuild");
test("release hides factory/profile while preserving assets, history safety and chat results", { timeout: 60000 }, async () => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "creator-visibility-"));
  await build({ entryPoints: [join(root,"apps/desktop/test/creator-module-visibility-fixture.tsx")], outfile: join(temp,"renderer.js"), bundle:true, platform:"browser", format:"esm", jsx:"automatic",
    define:{"process.env.NODE_ENV":'"production"',"import.meta.env.DEV":"false",__NEXCUT_HIDE_CREATOR_MODULES__:"true"}, alias:{"@pi-desktop/i18n":join(root,"packages/i18n/src")},
    plugins:[{name:"url",setup(p){p.onResolve({filter:/\?url$/},a=>({path:a.path,namespace:"url"}));p.onLoad({filter:/.*/,namespace:"url"},()=>({contents:'export default "unused.js"',loader:"js"}));}}],
    loader:{".png":"dataurl",".woff":"dataurl",".woff2":"dataurl",".ttf":"dataurl"}});
  await writeFile(join(temp,"index.html"),'<!doctype html><html data-theme="light" data-platform="darwin"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="renderer.css"><body><div id="root"></div><script type="module" src="renderer.js"></script></body></html>');
  await writeFile(join(temp,"main.cjs"),`
const {app,BrowserWindow,session}=require("electron"),fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
app.setPath("userData",path.join(__dirname,"profile"));app.setPath("sessionData",path.join(__dirname,"session"));
app.whenReady().then(async()=>{const errors=[],network=[];session.defaultSession.webRequest.onBeforeRequest({urls:["http://*/*","https://*/*"]},(r,cb)=>{network.push(r.url);cb({cancel:true});});
const w=new BrowserWindow({show:false,width:1280,height:900,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}});w.webContents.on("console-message",e=>{if(e.level==="error")errors.push(e.message)});const run=s=>w.webContents.executeJavaScript(s);
try{const results=[];for(const width of[1280,390]){w.setContentSize(width,900);await w.loadFile(path.join(__dirname,"index.html"));
await run('new Promise((resolve,reject)=>{const end=performance.now()+7000;const check=()=>window.creatorVisibilityFixture&&document.querySelector("[data-nav=autoedit-edit]")?resolve():performance.now()>end?reject(Error("Fixture missing")):requestAnimationFrame(check);check()})');
for(const language of["zh-CN","en"]){await run('window.creatorVisibilityFixture.language('+JSON.stringify(language)+').then(()=>true)');
const result=await run(\`(async()=>{const check=(v,m)=>{if(!v)throw Error(m)},frame=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))),f=window.creatorVisibilityFixture;await frame();
check(!document.querySelector('[data-nav="autoedit-factory"],[data-nav="autoedit-profiles"],.creator-nav-unread'),'hidden navigation leaked');
check(!document.querySelector('[data-action="save-work"],[data-action="continue-work-edit"],.work-artifact-target'),'hidden Work action leaked');
check(document.body.textContent.includes('Saved original text'),'chat output lost');
for(const p of['inspiration','projects','profiles']){f.request(p);await frame();check(f.state().page==='edit','direct hidden route opened');}
f.history();await frame();check(f.state().page==='edit','history opened hidden route');f.notification();await frame();check(f.state().page==='edit','native target opened hidden route');
document.querySelector('[data-nav="autoedit-assets"]').click();await frame();check(['avatars','styles','presets','materials'].includes(f.state().page),'assets navigation failed');
document.querySelector('[data-nav="autoedit-edit"]').click();await frame();check(f.state().page==='edit','editing navigation failed');
check(document.documentElement.scrollWidth<=innerWidth+1,'viewport overflow');check(f.state().projects===1,'stored work deleted');check(!f.state().calls.length,'hidden page performed IO');return f.state();})()\`);
results.push({width,language,...result});w.webContents.debugger.attach("1.3");const shot=await w.webContents.debugger.sendCommand("Page.captureScreenshot",{format:"png"});w.webContents.debugger.detach();fs.writeFileSync(path.join(__dirname,language+'-'+width+'.png'),Buffer.from(shot.data,"base64"));}}
await new Promise(r=>{w.webContents.once("did-finish-load",r);w.reload()});assert.deepEqual(errors,[]);assert.deepEqual(network,[]);fs.writeFileSync(path.join(__dirname,"result.json"),JSON.stringify({results,errors,network},null,2));app.exit(0);
}catch(e){console.error(e.stack);app.exit(1)}});`);
  await mkdir(join(temp,"home"));const env={...process.env,HOME:join(temp,"home")};delete env.ELECTRON_RUN_AS_NODE;
  const child=spawn(resolveElectronBinary(root).electronBinary,[join(temp,"main.cjs")],{env,stdio:["ignore","pipe","pipe"]});let output="";
  for(const s of[child.stdout,child.stderr]){s.setEncoding("utf8");s.on("data",c=>output+=c)}const timer=setTimeout(()=>child.kill("SIGKILL"),45000);let code;
  try{code=await new Promise((resolve,reject)=>{child.once("error",reject);child.once("close",resolve)})}finally{clearTimeout(timer)}
  await writeFile(join(temp,"process.log"),output);assert.equal(code,0,output);const result=JSON.parse(await readFile(join(temp,"result.json"),"utf8"));assert.equal(result.results.length,4);console.log("Hidden module CDP evidence: "+temp);
});
