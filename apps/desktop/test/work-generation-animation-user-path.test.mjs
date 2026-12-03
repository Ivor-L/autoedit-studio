import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { repositoryRoot, resolveElectronBinary } from "../../../scripts/e2e/boot.mjs";
const root = repositoryRoot();
const { build } = createRequire(join(root, "packages/agent-runtime/package.json"))("esbuild");

test("Work generation restores right-side flow from confirmation through real task observation and video decode", { timeout: 120000 }, async () => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "work-generation-animation-"));
  const media = join(temp, "fixture.webm");
  const ffmpeg = spawnSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc2=size=160x240:rate=5", "-t", "0.6", "-an", "-c:v", "libvpx", media], { encoding: "utf8" });
  assert.equal(ffmpeg.status, 0, ffmpeg.stderr);
  await build({ entryPoints: [join(root, "apps/desktop/test/work-generation-animation-fixture.tsx")], outfile: join(temp, "renderer.js"), bundle: true, platform: "browser", format: "esm", jsx: "automatic",
    define: { "process.env.NODE_ENV": '\"production\"', "import.meta.env.DEV": "false", __VIDEO_BASE64__: JSON.stringify((await readFile(media)).toString("base64")) },
    alias: { "@pi-desktop/i18n": join(root, "packages/i18n/src") },
    plugins: [{ name: "url-assets", setup(plugin) { plugin.onResolve({ filter: /\?url$/ }, args => ({ path: args.path, namespace: "url" })); plugin.onLoad({ filter: /.*/, namespace: "url" }, () => ({ contents: 'export default "unused.js"', loader: "js" })); } }],
    loader: { ".png": "dataurl", ".woff": "dataurl", ".woff2": "dataurl", ".ttf": "dataurl" },
  });
  await writeFile(join(temp, "index.html"), '<!doctype html><html data-theme="light" data-platform="darwin"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="renderer.css"><body><div id="root"></div><script type="module" src="renderer.js"></script></body></html>');
  await writeFile(join(temp, "main.cjs"), `
const { app, BrowserWindow, session } = require("electron"), fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
app.setPath("userData", path.join(__dirname,"profile")); app.setPath("sessionData", path.join(__dirname,"session"));
app.whenReady().then(async () => {
  const errors = [], network = [];
  session.defaultSession.webRequest.onBeforeRequest({ urls:["http://*/*","https://*/*","ws://*/*","wss://*/*"] }, (r,cb) => { network.push(r.url); cb({cancel:true}); });
  const win = new BrowserWindow({ show:false, width:1280, height:1000, webPreferences:{ sandbox:true, contextIsolation:true, nodeIntegration:false, backgroundThrottling:false } });
  win.webContents.on("console-message", e => { if(e.level === "error") errors.push(e.message); });
  const run = expression => win.webContents.executeJavaScript(expression);
  try {
    await win.loadFile(path.join(__dirname,"index.html"));
    const result=await run(\`(async () => {
      const check=(v,m)=>{if(!v)throw Error(m);};
      const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      const wait=async(fn,m)=>{const end=performance.now()+7000;while(!fn()){if(performance.now()>end)throw Error(m);await frame();}};
      await wait(()=>window.workAnimationFixture,'Fixture missing');const f=window.workAnimationFixture;
      const output=()=>document.querySelector('.work-output-panel');
      const state=()=>output()?.querySelector('[data-generation-state]')?.dataset.generationState;
      const click=async(selector)=>{const b=document.querySelector(selector);check(b&&!b.disabled,'Missing or disabled '+selector);b.click();await frame();};
      await wait(()=>document.querySelector('[data-action="submit-presenter"]')&&!document.querySelector('[data-action="submit-presenter"]').disabled,'Presenter form not ready');
      check(!output().querySelector('.cf-generation-flow'),'Idle must not animate');
      f.hold('presenter');await click('[data-action="submit-presenter"]');
      check(state()==='loading'&&output().querySelector('.cf-generation-flow'),'Presenter confirmation must immediately animate');
      await f.release();await wait(()=>f.state().project.presenterJobId==='presenter','Presenter receipt');await f.tick();
      check(state()==='loading','Queued presenter missing animation');
      await f.remount();check(state()==='loading','Remounted presenter lost animation');
      f.complete('presenter','processing');await f.tick();check(state()==='loading','Running presenter missing animation');
      f.complete('presenter','completed');await f.tick();await wait(()=>state()==='ready','Presenter actual decode');
      check(!output().querySelector('.cf-generation-flow'),'Completed presenter still animates');
      let video=output().querySelector('video');check(video.readyState>=2&&video.paused&&!video.autoplay,'Presenter not ready or autoplayed');
      await video.play();video.pause();
      await click('[data-stage="edit"]');await wait(()=>!document.querySelector('[data-action="work-start-edit"]').disabled,'Editing quote');
      f.hold('edit');await click('[data-action="work-start-edit"]');check(state()==='loading','Edit confirmation must immediately animate');
      await f.release();await wait(()=>f.state().project.editJobId==='edit','Edit receipt');await f.tick();check(state()==='loading','Queued edit missing animation');
      await click('[data-stage="presenter"]');await wait(()=>state()==='ready','Presenter remains ready during editing');
      await click('[data-stage="edit"]');check(state()==='loading','Return to editing lost flow');
      f.complete('edit','running');await f.tick();check(state()==='loading','Running edit missing flow');
      f.complete('edit','done');await f.tick();await wait(()=>state()==='ready','Edit actual decode');
      video=output().querySelector('video');check(video.readyState>=2&&video.paused&&!video.autoplay,'Edit not ready or autoplayed');
      await f.patch({editJobId:'failed-edit',editStatus:'failed'});check(state()==='failed'&&!output().querySelector('.cf-generation-flow'),'Failed edit must stop motion');
      await click('[data-stage="presenter"]');await f.patch({presenterJobId:'failed-presenter',presenterStatus:'failed'});
      check(state()==='failed'&&!output().querySelector('.cf-generation-flow'),'Failed presenter must stop motion');
      const paid=f.state().calls.filter(c=>c.method==='POST'&&(c.path==='/api/jobs'||c.path.endsWith('/presenter/jobs')));
      check(paid.length===2,'Only two explicit confirmation admissions');check(f.state().errors.length===0,'Fixture errors');
      return {submissions:paid.length,presenterDecode:true,editDecode:true,remount:true,failures:true,errors:f.state().errors};
    })()\`);
    win.webContents.debugger.attach("1.3");const variants=[];
    for(const language of ["en","zh-CN"])for(const theme of ["light","dark"])for(const width of [1280,390])for(const stage of ["presenter","edit"]){
      await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride",{width,height:1000,deviceScaleFactor:1,mobile:false});
      await run('document.documentElement.dataset.theme='+JSON.stringify(theme));
      await run('window.workAnimationFixture.language('+JSON.stringify(language)+')');
      await run('window.workAnimationFixture.patch({presenterJobId:"visual-presenter",presenterStatus:"processing",editJobId:"visual-edit",editStatus:"running"})');
      await run('document.querySelector("[data-stage='+stage+']").click()');
      await run('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
      const layout=await run('(()=>{const p=document.querySelector(".work-output-panel"),o=p.querySelector(".cf-generation-overlay"),r=o.getBoundingClientRect(),i=document.querySelector(".work-input-panel").getBoundingClientRect();o.scrollIntoView({block:"center"});return {rect:r.toJSON(),input:i.toJSON(),scroll:document.documentElement.scrollWidth,width:innerWidth,state:o.dataset.generationState,animation:getComputedStyle(o.querySelector(".cf-generation-flow>span")).animationName}})()');
      assert.equal(layout.state,'loading');assert.notEqual(layout.animation,'none');assert.ok(layout.rect.height>=180);assert.ok(layout.scroll<=width+1);assert.ok(layout.rect.right<=width+1);
      if(width===1280)assert.ok(layout.rect.left>layout.input.left);
      const label=language+'-'+theme+'-'+width+'-'+stage;variants.push({label,...layout});
      const shot=await win.webContents.debugger.sendCommand("Page.captureScreenshot",{format:"png"});fs.writeFileSync(path.join(__dirname,label+'.png'),Buffer.from(shot.data,'base64'));
    }
    await win.webContents.debugger.sendCommand("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
    const reduced=await run('({animations:[...document.querySelectorAll(".cf-generation-base,.cf-generation-flow,.cf-generation-flow>span")].map(n=>getComputedStyle(n).animationName),transition:getComputedStyle(document.querySelector(".cf-generation-media")).transitionDuration})');
    assert.ok(reduced.animations.every(n=>n==='none'));assert.equal(reduced.transition,'0s');
    await run('window.workAnimationFixture.unmount()');assert.equal(await run('!!document.querySelector(".cf-generation-overlay")'),false);
    assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
    fs.writeFileSync(path.join(__dirname,"result.json"),JSON.stringify({result,variants,reduced,errors,network},null,2));app.exit(0);
  }catch(error){console.error(error.stack);fs.writeFileSync(path.join(__dirname,'failure.json'),JSON.stringify({message:error.message,errors,network},null,2));app.exit(1);}
});`);
  await mkdir(join(temp, "home"));
  const env = { ...process.env, HOME: join(temp, "home") }; delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(resolveElectronBinary(root).electronBinary, [join(temp, "main.cjs")], { env, stdio: ["ignore", "pipe", "pipe"] });
  let output = ""; for (const stream of [child.stdout, child.stderr]) { stream.setEncoding("utf8"); stream.on("data", chunk => output += chunk); }
  const timer = setTimeout(() => child.kill("SIGKILL"), 100000); let code;
  try { code = await new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); }); } finally { clearTimeout(timer); }
  await writeFile(join(temp, "process.log"), output); assert.equal(code, 0, output);
  const result = JSON.parse(await readFile(join(temp, "result.json"), "utf8"));
  assert.equal(result.variants.length,16); assert.deepEqual(result.errors,[]); assert.deepEqual(result.network,[]);
  console.log("Work animation CDP evidence: " + temp);
});
