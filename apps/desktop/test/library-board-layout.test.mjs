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
test("Factory board: edit/manual completion, owned drag, safe native navigation and en/zh light/dark 1280/390 layout", { timeout: 90000 }, async () => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "library-board-layout-"));
  await mkdir(join(temp, "home"));
  await build({
    stdin: { contents: await readFile(join(root, "apps/desktop/test/factory-board-ui-fixture.tsx"), "utf8"), resolveDir: join(root, "apps/desktop/test"), sourcefile: "factory-board-ui-fixture.tsx", loader: "tsx" },
    outfile: join(temp, "renderer.js"), bundle: true, platform: "browser", format: "esm", jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"', "import.meta.env.DEV": "false" },
    alias: { "@pi-desktop/shared": join(root, "packages/shared/src"), "@pi-desktop/i18n": join(root, "packages/i18n/src"), ...Object.fromEntries(["react", "react-dom", "i18next", "react-i18next"].map(name => [name, join(root, "apps/desktop/node_modules", name)])) },
    plugins: [{ name: "vite-url-assets", setup(plugin) { plugin.onResolve({ filter: /\?url$/ }, args => ({ path: args.path, namespace: "url" })); plugin.onLoad({ filter: /.*/, namespace: "url" }, () => ({ contents: 'export default "unused.js"', loader: "js" })); } }],
    loader: { ".png": "dataurl", ".woff2": "dataurl", ".woff": "dataurl", ".ttf": "dataurl" }, nodePaths: [join(root, "apps/desktop/node_modules")],
  });
  const assets = join(root, "apps/desktop/out/renderer/assets"), css = (await readdir(assets)).find(name => /^index-.*\.css$/.test(name));
  assert.ok(css, "Existing desktop stylesheet required for resolved Tailwind typography tokens");
  await writeFile(join(temp, "global.css"), await readFile(join(assets, css)));
  await writeFile(join(temp, "index.html"), '<!doctype html><html data-theme="dark" data-platform="darwin"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="global.css"><link rel="stylesheet" href="renderer.css"><style>html,body,#root{height:100%;min-height:0;margin:0}#root{display:flex;flex-direction:column}.main-pane{min-height:0}</style></head><body><div id="root"></div><script type="module" src="renderer.js"></script></body></html>');
  await writeFile(join(temp, "main.cjs"), `
const { app, BrowserWindow } = require("electron"), fs = require("node:fs"), path = require("node:path");
app.setPath("userData", path.join(__dirname,"profile")); app.setPath("sessionData", path.join(__dirname,"session"));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show:false, width:1280, height:900, webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false} });
  const errors=[], network=[], evidence={screenshots:[],layouts:[],consoleErrors:errors,network};
  win.webContents.on("console-message", event => { if(event.level === "error") errors.push(event.message); });
  win.webContents.session.webRequest.onBeforeRequest({urls:["http://*/*","https://*/*"]},(details,cb)=>{network.push(details.url);cb({cancel:true});});
  win.webContents.session.setPermissionRequestHandler((_contents,_permission,cb)=>cb(false));
  win.webContents.debugger.attach("1.3"); const cdp=(method,params)=>win.webContents.debugger.sendCommand(method,params);
  win.webContents.debugger.on("message",(_event,method,params)=>{if(method==="Runtime.exceptionThrown")errors.push(JSON.stringify(params.exceptionDetails));});
  const run=code=>win.webContents.executeJavaScript(code);
  const layout=async(stage)=>{const result=await run("window.factoryBoardProbe."+stage+"()"); evidence.layouts.push({stage,...result}); if(result.violations.length)throw Error(JSON.stringify(result)); if(result.mutations)throw Error("Layout caused mutations"); return result;};
  try {
    await win.loadFile(path.join(__dirname,"index.html")); await cdp("Runtime.enable");
    await run('new Promise((resolve,reject)=>{const end=performance.now()+7000;const check=()=>window.factoryBoardProbe?resolve():performance.now()>end?reject(Error("Fixture missing")):setTimeout(check,10);check();})');
    for(const language of ["en","zh-CN"]) for(const theme of ["dark","light"]) for(const width of [1280,390]) {
      await cdp("Emulation.setDeviceMetricsOverride",{width,height:900,deviceScaleFactor:1,mobile:width===390});
      await cdp("Emulation.setTouchEmulationEnabled",{enabled:width===390});
      const initial=await run("window.factoryBoardProbe.setup("+JSON.stringify(language)+","+JSON.stringify(theme)+")");
      evidence.layouts.push({language,theme,width,stage:"initial",...initial}); if(initial.violations.length)throw Error(JSON.stringify(initial));
      const firstName="library-board-"+language+"-"+theme+"-"+width+"-top.png"; const firstShot=await cdp("Page.captureScreenshot",{format:"png"});fs.writeFileSync(path.join(__dirname,firstName),Buffer.from(firstShot.data,"base64"));evidence.screenshots.push(firstName);
      const expanded=await layout("expand"); if(expanded.dockHeight <= initial.dockHeight + 60)throw Error("Composer did not grow"); await layout("bottom");
      const name="library-board-"+language+"-"+theme+"-"+width+".png"; const shot=await cdp("Page.captureScreenshot",{format:"png"});fs.writeFileSync(path.join(__dirname,name),Buffer.from(shot.data,"base64"));evidence.screenshots.push(name);
    }
    await cdp("Emulation.setDeviceMetricsOverride",{width:1280,height:900,deviceScaleFactor:1,mobile:false});
    await cdp("Emulation.setTouchEmulationEnabled",{enabled:false});
    await run('window.factoryBoardProbe.setup("en","dark")');
    const key=async(name,code,vk)=>{await cdp("Input.dispatchKeyEvent",{type:"keyDown",key:name,code,windowsVirtualKeyCode:vk,text:name==="Enter"?"\\r":name===" "?" ":undefined});await cdp("Input.dispatchKeyEvent",{type:"keyUp",key:name,code,windowsVirtualKeyCode:vk});};
    const setup=()=>run('window.factoryBoardProbe.setup("en","dark")');
    const pointer=async(id)=>{const p=await run("window.factoryBoardProbe.target("+JSON.stringify(id)+")");await cdp("Input.dispatchMouseEvent",{type:"mousePressed",button:"left",clickCount:1,...p});await cdp("Input.dispatchMouseEvent",{type:"mouseReleased",button:"left",clickCount:1,...p});};
    const inputPoint=await run('(()=>{const n=document.querySelector(".cf-composer-input"),r=n.getBoundingClientRect();return{x:r.x+20,y:r.y+r.height/2}})()');
    await cdp("Input.dispatchMouseEvent",{type:"mousePressed",button:"left",clickCount:1,...inputPoint});
    await cdp("Input.dispatchMouseEvent",{type:"mouseReleased",button:"left",clickCount:1,...inputPoint});
    evidence.pointerFocus=await run('(()=>{const n=document.querySelector(".cf-composer-box"),d=document.querySelector(".cf-library-dock"),c=getComputedStyle(n),s=getComputedStyle(d);return{outline:c.outlineStyle,border:s.borderTopWidth,background:s.backgroundColor,position:s.position}})()');
    if(evidence.pointerFocus.outline!=="none"||parseFloat(evidence.pointerFocus.border)!==0||evidence.pointerFocus.background!=="rgba(0, 0, 0, 0)"||evidence.pointerFocus.position!=="absolute")throw Error("Floating pointer focus regression "+JSON.stringify(evidence.pointerFocus));
    await run('(()=>{const controls=document.querySelectorAll("[data-topic-board] button");controls[controls.length-1].focus()})()');
    await key("Tab","Tab",9);
    await run('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
    evidence.inputKeyboardFocus=await run('getComputedStyle(document.querySelector(".cf-composer-box")).outlineStyle');
    if(evidence.inputKeyboardFocus==="none")throw Error("Floating input keyboard cue missing");
    await setup();
    await key("Tab","Tab",9);
    for(let index=0;index<15;index++){
      if(await run('document.activeElement?.matches("button[data-action=open-topic-card]")'))break;
      await key("Tab","Tab",9);
    }
    evidence.keyboard=await run('(()=>{const n=document.activeElement;return{cardKey:n?.closest("[data-topic-card]")?.getAttribute("data-topic-card"),cardFocused:!!n?.matches("button[data-action=open-topic-card]"),focusVisible:!!n?.matches(":focus-visible"),outline:n?getComputedStyle(n).outlineStyle:null}})()');
    if(!evidence.keyboard.cardFocused||!evidence.keyboard.focusVisible||evidence.keyboard.outline==="none")throw Error("Keyboard focus missing "+JSON.stringify(evidence.keyboard));
    await key("Enter","Enter",13);await run('window.factoryBoardProbe.expectProject("pending")');
    await setup();await run('window.factoryBoardProbe.focus("project:pending")');await key(" ","Space",32);await run('window.factoryBoardProbe.expectProject("pending")');
    await setup();await pointer("project:pending");await run('window.factoryBoardProbe.expectProject("pending")');
    await setup();await pointer("inspiration:source");await run('window.factoryBoardProbe.expectSource()');
    await setup();await pointer("recommendation:candidate");await run('window.factoryBoardProbe.expectCandidate()');
    evidence.candidateModal=true;
    await run('document.querySelector("[role=dialog] .autoedit-dialog-foot button:last-child").focus()');await key("Enter","Enter",13);
    evidence.deliberateCreate=await run('window.factoryBoardProbe.candidateCreated()');
    evidence.selectionRetries=[];
    for(const mode of ["402","timeout","malformed"]) {
      await setup();await pointer("recommendation:candidate");await run('window.factoryBoardProbe.expectCandidate()');
      await run('window.factoryBoardProbe.setFeedbackMode('+JSON.stringify(mode)+')');
      await run('document.querySelector("[role=dialog] .autoedit-dialog-foot button:last-child").click()');
      const id=await run('window.factoryBoardProbe.rejectedSelection()');
      await run('window.factoryBoardProbe.retrySelection('+JSON.stringify(id)+')');evidence.selectionRetries.push(mode);
    }
    await setup();await pointer("calendar:scheduled");await run('window.factoryBoardProbe.expectCalendar()');
    await setup();evidence.guards=await run('window.factoryBoardProbe.guards()');
    evidence.progression=await run('window.factoryBoardProbe.progression()');
    const completeAction=async(id,name,screenshot)=>{
      const p=await run("window.factoryBoardProbe.actionTarget("+JSON.stringify("project:"+id)+","+JSON.stringify(name)+")");
      await cdp("Input.dispatchMouseEvent",{type:"mouseMoved",...p});
      await run('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
      await run("window.factoryBoardProbe.actionVisible("+JSON.stringify("project:"+id)+","+JSON.stringify(name)+")");
      if(screenshot){const shot=await cdp("Page.captureScreenshot",{format:"png"});fs.writeFileSync(path.join(__dirname,screenshot),Buffer.from(shot.data,"base64"));evidence.screenshots.push(screenshot);}
      await cdp("Input.dispatchMouseEvent",{type:"mousePressed",button:"left",clickCount:1,...p});
      await cdp("Input.dispatchMouseEvent",{type:"mouseReleased",button:"left",clickCount:1,...p});
    };
    evidence.manual=[];
    for(const [id,derived] of [["pending","todo"],["writing","doing"]]) {
      await setup();
      await completeAction(id,"complete-topic",id==="pending"?"library-board-hover-complete.png":null);
      evidence.manual.push(await run("window.factoryBoardProbe.expectManual("+JSON.stringify(id)+",true,"+JSON.stringify("done")+")"));
      await completeAction(id,"move-back-topic",id==="pending"?"library-board-hover-move-back.png":null);
      evidence.manual.push(await run("window.factoryBoardProbe.expectManual("+JSON.stringify(id)+",false,"+JSON.stringify(derived)+")"));
    }
    await setup();await completeAction("manual-edit-completed","move-back-topic");
    evidence.manual.push(await run('window.factoryBoardProbe.expectManual("manual-edit-completed",false,"done")'));
    await setup();evidence.dragMime=await run('window.factoryBoardProbe.ownedDrag("pending")');
    evidence.manual.push(await run('window.factoryBoardProbe.expectManual("pending",true,"done")'));
    await completeAction("pending","move-back-topic");
    evidence.manual.push(await run('window.factoryBoardProbe.expectManual("pending",false,"todo")'));
    evidence.accountGuards=[];
    for(const mode of ["foreign","signed-out","failure"]) { await setup();evidence.accountGuards.push(await run("window.factoryBoardProbe.rejectCompletion("+JSON.stringify(mode)+")")); }
    await setup();evidence.accountGuards.push(await run('window.factoryBoardProbe.rejectCompletion("foreign",true)'));
    await setup();await run('window.factoryBoardProbe.topicEditor("cover")');
    await run('(()=>{const n=document.querySelector("[data-topic-sentence]");n.focus();n.select()})()');
    await cdp("Input.insertText",{text:"Our revised completed topic"});
    evidence.titleEdit=await run('window.factoryBoardProbe.expectTopicEdited("cover","Our revised completed topic")');
    await cdp("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
    evidence.reducedMotion=await run('(()=>{const n=document.querySelector("button[data-action=open-topic-card]");return {matches:matchMedia("(prefers-reduced-motion:reduce)").matches,transition:getComputedStyle(n).transitionDuration}})()');
    if(!evidence.reducedMotion.matches||parseFloat(evidence.reducedMotion.transition)>0.001)throw Error("Reduced motion missing");
    evidence.entry={pointer:true,enter:true,space:true,sourceInspector:true,candidateInspector:true,calendarFocus:true,noAutoWrite:true};
    const empty=await run('window.factoryBoardProbe.setup("en","dark",true)');evidence.empty=empty;if(empty.violations.length||empty.cardCount!==0)throw Error("Empty board invalid");
    evidence.boundaries=await run('window.factoryBoardProbe.result()');
    if(errors.length||network.length)throw Error(JSON.stringify({errors,network}));
    fs.writeFileSync(path.join(__dirname,"evidence.json"),JSON.stringify(evidence,null,2));console.log("LIBRARY_BOARD_PROBE "+JSON.stringify({screenshots:evidence.screenshots.length,layouts:evidence.layouts.length,keyboard:evidence.keyboard,reducedMotion:evidence.reducedMotion,entry:evidence.entry,consoleErrors:errors.length,network:network.length}));app.exit(0);
  }catch(error){fs.writeFileSync(path.join(__dirname,"failure.json"),JSON.stringify({error:String(error.stack||error),evidence},null,2));try{fs.writeFileSync(path.join(__dirname,"failure.png"),(await win.webContents.capturePage()).toPNG());}catch{}console.error(error.stack||error);app.exit(1);}
});`);
  const env = { ...process.env, HOME: join(temp, "home") }; delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(resolveElectronBinary(root).electronBinary, [join(temp, "main.cjs")], { env, stdio: ["ignore", "pipe", "pipe"] });
  let output = ""; for (const stream of [child.stdout, child.stderr]) { stream.setEncoding("utf8"); stream.on("data", chunk => { output += chunk; }); }
  const timer = setTimeout(() => child.kill("SIGKILL"), 80000);
  let code; try { code = await new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); }); } finally { clearTimeout(timer); await writeFile(join(temp,"electron.log"),output); }
  console.log("Library board CDP evidence: " + temp);
  assert.equal(code, 0, output.slice(-10000));
  const evidence = JSON.parse(await readFile(join(temp,"evidence.json"),"utf8"));
  assert.equal(evidence.screenshots.length,18); assert.equal(evidence.layouts.length,24);
  assert.deepEqual(evidence.consoleErrors,[]); assert.deepEqual(evidence.network,[]);
  assert.deepEqual(evidence.entry,{pointer:true,enter:true,space:true,sourceInspector:true,candidateInspector:true,calendarFocus:true,noAutoWrite:true});
  assert.deepEqual(evidence.progression, [
    {stage:"script",status:"running",column:"doing"}, {stage:"presenter",status:"idle",column:"doing"},
    {stage:"presenter",status:"failed",column:"doing"}, {stage:"edit",status:"idle",column:"doing"},
    {stage:"edit",status:"failed",column:"doing"}, ...Array.from({length:3},()=>({stage:"completed",status:"done",column:"done"})),
  ]);
  assert.deepEqual(evidence.guards,{staleClickBlocked:true,staleActionBlocked:true,forgedDropBlocked:true,endedDragBlocked:true,staleDragBlocked:true,mismatchedDragBlocked:true,nonDoneDropBlocked:true});
  assert.deepEqual(evidence.manual.map(({id,done,column,persisted})=>({id,done,column,persisted})), [
    {id:"pending",done:true,column:"done",persisted:true}, {id:"pending",done:false,column:"todo",persisted:true},
    {id:"writing",done:true,column:"done",persisted:true}, {id:"writing",done:false,column:"doing",persisted:true},
    {id:"manual-edit-completed",done:false,column:"done",persisted:true},
    {id:"pending",done:true,column:"done",persisted:true}, {id:"pending",done:false,column:"todo",persisted:true},
  ]);
  for (const row of evidence.manual) assert.ok(row.column === "done" ? Number.isFinite(Date.parse(row.completedAt)) : row.completedAt === null, "Durable manual completion timestamp");
  assert.equal(evidence.dragMime,"project:pending");
  assert.deepEqual(evidence.accountGuards,[...(["foreign","signed-out","failure"].map(mode=>({mode,viaDrag:false,unchanged:true}))),{mode:"foreign",viaDrag:true,unchanged:true}]);
  assert.deepEqual(evidence.titleEdit,{id:"cover",topic:"done",editStatus:"done",column:"done"});
  assert.equal(evidence.boundaries.prompts,0); assert.deepEqual(evidence.boundaries.unexpected,[]);
  assert.ok(evidence.boundaries.requests.some(row => row.path === "/api/jobs" && row.method === "GET"), "P2.12 reads owned standalone jobs without admission");
  assert.ok(evidence.boundaries.requests.filter(row => row.path.startsWith("/api/jobs")).every(row => row.path === "/api/jobs" && row.method === "GET"), "No task detail, mutation or paid engine path during board inspection");
  assert.deepEqual(evidence.selectionRetries,["402","timeout","malformed"]);
  assert.deepEqual(evidence.boundaries.requests.filter(row => row.method !== "GET"),Array.from({length:7},()=>({path:"/topics/candidate/feedback",method:"PUT"})), "Only deliberate detail CTA/retry writes feedback; no paid admission");
});
