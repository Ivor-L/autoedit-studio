import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { repositoryRoot, resolveElectronBinary } from "../../../scripts/e2e/boot.mjs";
const root = repositoryRoot(), baseline = "4f82453";
const { build } = createRequire(join(root, "packages/agent-runtime/package.json"))("esbuild");
test("P3.5 scale confirmation saves a durable same-series Todo before any Work", { timeout: 180000 }, async t => {
 const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "review-scale-ui-"));
 const source = await readFile(join(root, "apps/desktop/test/review-scale-user-path-fixture.tsx"), "utf8");
 const oldSources = new Map(["WorkReviewAction.tsx", "reviewActions.ts"].map(name => { const path = "apps/desktop/src/features/content-factory/" + name; return [path, execFileSync("git", ["show", baseline + ":" + path], { cwd: root, encoding: "utf8" })]; }));
 for (const [path, contents] of oldSources) { const overlay = join(temp, "baseline/source-overlay", path); await mkdir(dirname(overlay), { recursive: true }); await writeFile(overlay, contents); }
 for (const candidate of ["baseline", "current"]) {
  const output = join(temp, candidate); await mkdir(output, { recursive: true });
  await build({ stdin: { contents: source, resolveDir: join(root, "apps/desktop/test"), sourcefile: "review-scale-user-path-fixture.tsx", loader: "tsx" }, outfile: join(output, "renderer.js"), bundle: true, platform: "browser", format: "esm", jsx: "automatic",
   define: { "process.env.NODE_ENV": '"production"', "import.meta.env.DEV": "false" }, alias: { "@pi-desktop/i18n": join(root, "packages/i18n/src"), ...Object.fromEntries(["react", "react-dom", "i18next", "react-i18next"].map(name => [name, join(root, "apps/desktop/node_modules", name)])) },
   plugins: [{ name: "old-overlay", setup(plugin) { if (candidate === "baseline") plugin.onLoad({ filter: /WorkReviewAction\.tsx$|reviewActions\.ts$/ }, args => { const old = oldSources.get(relative(root, args.path)); return old ? { contents: old, resolveDir: dirname(args.path), loader: args.path.endsWith("tsx") ? "tsx" : "ts" } : undefined; }); } }, { name: "url-assets", setup(plugin) { plugin.onResolve({ filter: /\?url$/ }, args => ({ path: args.path, namespace: "url" })); plugin.onLoad({ filter: /.*/, namespace: "url" }, () => ({ contents: 'export default "unused.js"', loader: "js" })); } }], loader: { ".png": "dataurl", ".woff": "dataurl", ".woff2": "dataurl", ".ttf": "dataurl" }, nodePaths: [join(root, "apps/desktop/node_modules")],
  });
  const assets = join(root, "apps/desktop/out/renderer/assets"), css = (await readdir(assets)).find(n => /^index-.*\.css$/.test(n)); assert.ok(css);
  await writeFile(join(output, "global.css"), await readFile(join(assets, css)));
  await writeFile(join(output, "index.html"), '<!doctype html><html data-theme="dark" data-platform="darwin"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="global.css"><link rel="stylesheet" href="renderer.css"><style>html,body,#root{height:100%;margin:0}.main-pane{height:100%;min-height:0}.fixture-review-frame{padding:64px 16px;max-width:900px;margin:auto}.fixture-review-frame .cf-review-result{padding:20px;border:1px solid var(--ds-border-default);border-radius:12px;background:var(--ds-bg-primary);overflow-wrap:anywhere}.fixture-review-frame .btn{min-height:40px;white-space:normal}</style><body><div id="root"></div><script type="module" src="renderer.js"></script></body></html>');
 }
 await writeFile(join(temp, "main.cjs"), `
const {app,BrowserWindow,session}=require("electron"),fs=require("node:fs"),path=require("node:path");
const candidate=process.argv[2],scenario=process.argv[3],output=process.argv[4];app.setPath("userData",path.join(output,"profile"));app.setPath("sessionData",path.join(output,"session"));
app.whenReady().then(async()=>{
 const errors=[],network=[];session.defaultSession.webRequest.onBeforeRequest({urls:["http://*/*","https://*/*","ws://*/*","wss://*/*"]},(r,cb)=>{network.push(r.url);cb({cancel:true});});
 const win=new BrowserWindow({show:false,width:1280,height:900,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}});win.webContents.on("console-message",e=>{if(e.level==="error")errors.push(e.message);});const run=e=>win.webContents.executeJavaScript(e);
 try{await win.loadFile(path.join(__dirname,candidate,"index.html"));await run('new Promise((resolve,reject)=>{const end=performance.now()+7000;const ready=()=>window.reviewScaleProbe?resolve():performance.now()>end?reject(Error("Fixture missing")):setTimeout(ready,10);ready()})');let result;
 if(scenario==="visual"){
  win.webContents.debugger.attach("1.3");const cdp=(method,params)=>win.webContents.debugger.sendCommand(method,params),geometry=[];
  for(const language of ["en","zh-CN"])for(const theme of ["light","dark"])for(const width of [1280,390]){
   await cdp("Emulation.setDeviceMetricsOverride",{width,height:900,deviceScaleFactor:1,mobile:width===390});await run('document.documentElement.dataset.theme='+JSON.stringify(theme));await run('window.reviewScaleVisual('+JSON.stringify(language)+')');
   const p=await run('window.reviewScaleGeometry()'),label=language+"-"+theme+"-"+width;
   if(p.width>width||p.rect.x<0||p.rect.right>width||p.rect.y<46||p.rect.bottom>900||p.card.x<0||p.card.right>width||p.rect.height<40||!p.hit)throw Error("Review confirmation geometry "+label+" "+JSON.stringify(p));
   const before=await cdp("Page.captureScreenshot",{format:"png"});fs.writeFileSync(path.join(output,label+"-confirm.png"),Buffer.from(before.data,"base64"));
   await cdp("Input.dispatchMouseEvent",{type:"mousePressed",button:"left",clickCount:1,...p.target});await cdp("Input.dispatchMouseEvent",{type:"mouseReleased",button:"left",clickCount:1,...p.target});await run('window.reviewScaleAfter()');
   geometry.push({label,...p});const shot=await cdp("Page.captureScreenshot",{format:"png"});fs.writeFileSync(path.join(output,label+".png"),Buffer.from(shot.data,"base64"));
  }
  await run('window.reviewScaleVisual("en")');await run('document.querySelector("[data-review-action] > .work-actions > .btn-primary").focus()');
  await cdp("Input.dispatchKeyEvent",{type:"keyDown",key:"Enter",code:"Enter",windowsVirtualKeyCode:13,text:"\\r"});await cdp("Input.dispatchKeyEvent",{type:"keyUp",key:"Enter",code:"Enter",windowsVirtualKeyCode:13});await run('window.reviewScaleAfter()');
  fs.writeFileSync(path.join(output,"geometry.json"),JSON.stringify(geometry,null,2));result={variants:geometry.length,keyboard:true};
 }else result=await run('window.reviewScaleProbe('+JSON.stringify(scenario)+')');
 if(errors.length||network.length)throw Error(JSON.stringify({errors,network}));fs.writeFileSync(path.join(output,"result.json"),JSON.stringify({...result,errors,network}));console.log("REVIEW_COHORT_PROBE "+JSON.stringify(result));app.exit(0);
 }catch(e){fs.writeFileSync(path.join(output,"failure.json"),JSON.stringify({message:e.message,errors,network}));console.error(e.stack||e);app.exit(1);}
});`);
 const run = async (candidate, scenario) => { const outputDir=join(temp,candidate+"-"+scenario);await mkdir(join(outputDir,"home"),{recursive:true});const env={...process.env,HOME:join(outputDir,"home")};delete env.ELECTRON_RUN_AS_NODE;const child=spawn(resolveElectronBinary(root).electronBinary,[join(temp,"main.cjs"),candidate,scenario,outputDir],{env,stdio:["ignore","pipe","pipe"]});let output="";for(const stream of [child.stdout,child.stderr]){stream.setEncoding("utf8");stream.on("data",c=>output+=c);}const timer=setTimeout(()=>child.kill("SIGKILL"),30000);let code;try{code=await new Promise((resolve,reject)=>{child.once("error",reject);child.once("close",resolve);});}finally{clearTimeout(timer);}await writeFile(join(outputDir,"process.log"),output);return{code,output,outputDir}; };
 for(const scenario of ["save"])await t.test("old4f82453 behavioral red "+scenario,async()=>{const r=await run("baseline",scenario);assert.notEqual(r.code,0);assert.match(r.output,/P3\.5: timeout saved review topic visible in library/);const failure=JSON.parse(await readFile(join(r.outputDir,"failure.json"),"utf8"));assert.deepEqual(failure.errors,[]);assert.deepEqual(failure.network,[]);});
 for(const scenario of ["save","handoff","402","timeout","malformed","foreign-profile","missing-series","bad-brief","missing-time","created-unknown","remount-unknown","duplicate","owner","unmount","work-change","preflight-unmount","preflight-owner","visual"])await t.test(scenario,async()=>{const r=await run("current",scenario);assert.equal(r.code,0,r.output.slice(-10000));const data=JSON.parse(await readFile(join(r.outputDir,"result.json"),"utf8"));assert.deepEqual(data.errors,[]);assert.deepEqual(data.network,[]);if(scenario==="visual")assert.equal(data.variants,8);});
 console.log("P3.5 review scale evidence: "+temp);
});
