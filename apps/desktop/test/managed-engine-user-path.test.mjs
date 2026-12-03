import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { repositoryRoot, resolveElectronBinary } from "../../../scripts/e2e/boot.mjs";
const root = repositoryRoot();
const require = createRequire(join(root, "packages/agent-runtime/package.json"));
const { build } = require("esbuild");

test("managed editing reads/uploads/media/cancel work through Main under strict production CSP", { timeout: 60000 }, async () => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "managed-engine-ui-"));
  await mkdir(join(temp, "home"));
  await writeFile(join(temp,"fixture.woff2"),await readFile(join(root,"apps/desktop/node_modules/katex/dist/fonts/KaTeX_Main-Regular.woff2")));
  await build({
    entryPoints: [join(root, "apps/desktop/electron/preload/index.ts")], outfile: join(temp, "preload.cjs"),
    bundle: true, platform: "node", format: "cjs", external: ["electron"],
    alias: { "@pi-desktop/shared/protocol": join(root, "packages/shared/src/protocol.ts"), "@pi-desktop/shared/startup-animation": join(root, "packages/shared/src/startup-animation.ts") },
  });
  await build({
    stdin: { resolveDir: root, loader: "tsx", contents: `
import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { EngineServiceStatus } from "./apps/desktop/src/features/autoedit/EngineServiceStatus";
import { useAutoeditText } from "./apps/desktop/src/features/autoedit/text";
import { engineFetch, engineStatus, editingMediaUrl } from "./apps/desktop/src/features/autoedit/engine-client";
import { uploadVideo, uploadMaterial } from "./apps/desktop/src/features/autoedit/engine";
const assert = (v, m) => { if (!v) throw Error(m); };
const until = async (check, message) => { const end = Date.now() + 5000; while (!check()) { if (Date.now() > end) throw Error(message); await new Promise(resolve => setTimeout(resolve, 10)); } };
await i18n.use(initReactI18next).init({ lng: "zh-CN", resources: { "zh-CN": { translation: {} }, en: { translation: {} } } });
let readied = 0;
function Fixture() { const tx = useAutoeditText(); return <EngineServiceStatus tx={tx} onReady={() => { readied++; }} />; }
flushSync(() => createRoot(document.getElementById("root")).render(<Fixture />));
window.managedProbe = async () => {
  assert(window.piDesktop.engineBridge, "real preload exposes the engine bridge");
  const starting = await engineStatus();
  assert(starting.state === "unavailable", "fixture begins unavailable without a model call");
  await until(() => document.querySelector('[data-engine-state="unavailable"] button'), "retry state visible");
  flushSync(() => document.querySelector('[data-engine-state="unavailable"] button').click());
  await until(() => readied > 0 && !document.querySelector(".autoedit-engine-status"), "managed readiness commits safe reads and quiet UI");
  assert(!document.querySelector('[data-engine-state="ready"]') && !document.querySelector('.autoedit-engine-status'), "ready service is quiet, not a permanent notice");
  const list = await engineFetch("http://127.0.0.1:47321/api/presets");
  assert((await list.json())[0].id === "fixture", "API read reaches Main");
  const bytes = new Uint8Array(1024 * 1024 + 7).fill(97);
  const file = new File([bytes], "原片.mp4", { type: "video/mp4" });
  const progress = [];
  const upload = await uploadVideo(file, ratio => progress.push(ratio));
  assert(upload === "assets/uploads/fixture.mp4" && progress.at(-1) === 1, "chunked upload completes exactly once");
  const material = await uploadMaterial(new File([new Uint8Array([1,2,3])], "image.png", { type:"image/png" }), null, () => {});
  assert(material.id === "fixture-material", "material upload uses same bounded channel");
  const form = new FormData();form.append("kind", "image");form.append("file", new File([new Uint8Array([4,5])], "photo.png", { type:"image/png" }));
  const uploaded = await engineFetch("http://127.0.0.1:47321/api/cloud/content/uploads", { method:"POST", body:form });
  assert((await uploaded.json()).ok, "multipart cloud upload uses the bridge");
  const image = document.createElement("img");image.alt="fixture preview";image.src=editingMediaUrl("/files/assets/test.png");document.body.append(image);
  await until(() => image.complete && image.naturalWidth === 1, "custom media protocol renders real image under CSP");
  assert(image.src.startsWith(window.piDesktop.engineMediaOrigin), "media never uses renderer loopback");
  const font = new FontFace("fixture-caption-font", 'url("'+editingMediaUrl("/files/assets/fonts/fixture.woff2")+'")');
  await font.load();document.fonts.add(font);assert(font.status === "loaded","caption font loads through protocol CORS under strict CSP");
  const cancel = new AbortController();
  const pending = engineFetch("http://127.0.0.1:47321/api/jobs/slow", { signal: cancel.signal });
  cancel.abort();
  let cancelled = false;try { await pending; } catch (e) { cancelled=e.name === "AbortError"; }
  assert(cancelled, "cancelled IPC request settles as AbortError");
  return { status:true, retry:true, api:true, rawUpload:true, materialUpload:true, multipart:true, media:true, font:true, cancelled:true };
};
` },
    outfile: join(temp, "renderer.js"), bundle: true, platform: "browser", format: "esm", jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"', "import.meta.env.DEV": "false" },
    alias: { "@pi-desktop/shared": join(root, "packages/shared/src"), "@pi-desktop/i18n": join(root, "packages/i18n/src"), ...Object.fromEntries(["react", "react-dom", "i18next", "react-i18next"].map(name => [name, join(root, "apps/desktop/node_modules", name)])) },
    plugins: [{ name:"vite-url", setup(plugin) {
      plugin.onResolve({filter:/\?url$/},a=>({path:a.path,namespace:"fixture-url"}));
      plugin.onLoad({filter:/.*/,namespace:"fixture-url"},()=>({contents:'export default "unused.js"',loader:"js"}));
    }}], loader:{".png":"dataurl"}, nodePaths:[join(root,"apps/desktop/node_modules")],
  });
  const csp = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' nexcut-engine:; media-src 'self' nexcut-engine:; font-src 'self' nexcut-engine:; connect-src 'self'; frame-src 'none'";
  await writeFile(join(temp, "index.html"), `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="renderer.css"><style>body{margin:0;padding:20px;background:#171717;color:#fafafa;font-family:sans-serif}.autoedit-engine-status{display:flex;flex-wrap:wrap;gap:8px}</style><div id="root"></div><script type="module" src="renderer.js"></script>`);
  await build({
    stdin:{resolveDir:root,loader:"ts",contents:`
import { app, BrowserWindow, ipcMain, protocol } from "electron";
import { join } from "node:path";
import { writeFileSync, readFileSync } from "node:fs";
import { EngineTransport, serveEngineMedia, ENGINE_MEDIA_SCHEME_PRIVILEGES, engineMediaOrigin, ENGINE_MEDIA_ARGUMENT } from "./apps/desktop/electron/main/nexcut-engine/transport";
import { EngineUploads } from "./apps/desktop/electron/main/nexcut-engine/uploads";
import { registerNexcutEngineIpc } from "./apps/desktop/electron/main/ipc/nexcut-engine-ipc";
app.setPath("userData",join(${JSON.stringify(temp)},"profile"));
protocol.registerSchemesAsPrivileged([ENGINE_MEDIA_SCHEME_PRIVILEGES]);
let state={state:"unavailable",code:"NEXCUT_ENGINE_NOT_CONFIGURED"};
const calls=[];
const ensure=async()=>state;
const fake=async(url,init={})=>{
  const path=String(url).replace("http://127.0.0.1:47321","");
  if(path==="/api/jobs/slow") return new Promise((_,reject)=>{const cancel=()=>reject(new DOMException("aborted","AbortError"));init.signal?.addEventListener("abort",cancel,{once:true});if(init.signal?.aborted)cancel();});
  if(path.endsWith("fixture.woff2"))return new Response(readFileSync(join(${JSON.stringify(temp)},"fixture.woff2")),{headers:{"content-type":"font/woff2"}});
  if(path.startsWith("/files/"))return new Response(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=","base64"),{headers:{"content-type":"image/png"}});
  const body=init.body?await new Response(init.body).arrayBuffer():new ArrayBuffer(0);
  calls.push({path,method:init.method??"GET",bytes:body.byteLength});
  if(path==="/api/presets")return new Response('[{"id":"fixture"}]');
  if(path.startsWith("/api/uploads?"))return new Response('{"upload":"assets/uploads/fixture.mp4"}');
  if(path.startsWith("/api/materials/upload?"))return new Response('{"id":"fixture-material"}');
  if(path==="/api/cloud/content/uploads")return new Response('{"ok":true}');
  throw Error("Unexpected fixture request "+path);
};
const transport=new EngineTransport({ensure,fetchImpl:fake,timeoutMs:3000});
const uploads=new EngineUploads(transport,{tempDir:${JSON.stringify(temp)}});
app.whenReady().then(async()=>{
 const win=new BrowserWindow({show:process.platform==="linux",width:1280,height:800,webPreferences:{preload:join(${JSON.stringify(temp)},"preload.cjs"),sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false,additionalArguments:[ENGINE_MEDIA_ARGUMENT]}});
 const errors=[];win.webContents.on("console-message",event=>{if(event.level==="error")errors.push(event.message)});
 protocol.handle("nexcut-engine",request=>serveEngineMedia(request,{ensure,fetchImpl:fake}));
 registerNexcutEngineIpc({handleWithEvent(channel,handler){ipcMain.handle(channel,async(event,...args)=>{try{return {ok:true,data:await handler(event,...args)}}catch(e){return {ok:false,error:{code:e.errorCode??"INTERNAL",message:e.message}}}})},assertMainWindowSender(event){if(event.sender!==win.webContents)throw Error("not main")}}, {ensure:async retry=>{if(retry)state={state:"ready",source:"managed"};return state},transport,uploads});
 try{
  await win.loadFile(join(${JSON.stringify(temp)},"index.html"));
  const result=await win.webContents.executeJavaScript("window.managedProbe()");
  if(calls.filter(x=>x.path.startsWith("/api/uploads?")).length!==1||calls.find(x=>x.path.startsWith("/api/uploads?")).bytes!==1024*1024+7)throw Error("Raw upload corrupted or repeated");
  if(calls.some(x=>x.path==="/api/jobs"&&x.method!=="GET"))throw Error("Forbidden paid submission");
  win.webContents.debugger.attach("1.3");
  for(const width of [1280,390]){
   await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride",{width,height:800,deviceScaleFactor:1,mobile:false});
   if(await win.webContents.executeJavaScript("document.documentElement.scrollWidth>innerWidth"))throw Error("Engine status overflow");
   const image=await win.webContents.debugger.sendCommand("Page.captureScreenshot",{format:"png"});writeFileSync(join(${JSON.stringify(temp)},"engine-"+width+".png"),Buffer.from(image.data,"base64"));
  }
  if(errors.length)throw Error(errors.join("\\n"));
  console.log("MANAGED_PATH "+JSON.stringify({...result,calls:calls.length,strictCsp:true,noPaidWork:true}));uploads.dispose();transport.dispose();app.exit(0);
 }catch(e){console.error(e.stack);uploads.dispose();transport.dispose();app.exit(1)}
});
`},outfile:join(temp,"main.cjs"),bundle:true,platform:"node",format:"cjs",external:["electron"],alias:{"@pi-desktop/shared":join(root,"packages/shared/src")},
  });
  const env={...process.env,HOME:join(temp,"home")};delete env.ELECTRON_RUN_AS_NODE;
  const child=spawn(resolveElectronBinary(root).electronBinary,[join(temp,"main.cjs")],{env,stdio:["ignore","pipe","pipe"]});
  let output="";for(const stream of [child.stdout,child.stderr]){stream.setEncoding("utf8");stream.on("data",x=>{output+=x})}
  const timer=setTimeout(()=>child.kill("SIGKILL"),45000);
  let code;try{code=await new Promise((resolve,reject)=>{child.once("error",reject);child.once("close",resolve)})}finally{clearTimeout(timer)}
  assert.equal(code,0,output.slice(-12000));assert.match(output,/MANAGED_PATH .*"strictCsp":true/);
  console.log("Managed engine strict-CSP CDP artifacts: "+temp);
});
