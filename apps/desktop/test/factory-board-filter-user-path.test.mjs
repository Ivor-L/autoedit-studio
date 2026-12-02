import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { repositoryRoot, resolveElectronBinary } from "../../../scripts/e2e/boot.mjs";
const root = repositoryRoot(), baseline = "b1203cd";
const { build } = createRequire(join(root, "packages/agent-runtime/package.json"))("esbuild");
const scenarios = ["automatic-state", "standalone", "creator-records", "ownership", "source-open", "402", "503", "timeout", "malformed", "json", "hold", "unmount", "smart-destination"];
test("Inspiration keeps creator records separate from independent Smart edit tasks", { timeout: 180000 }, async t => {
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
  result=await run('window.factoryFilterProbe('+JSON.stringify(scenario)+')');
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
  await t.test("old-code red: independent editing tasks leak into Inspiration", async () => {
    const r = await run("baseline", "standalone"); assert.notEqual(r.code, 0);
    assert.match(r.output, /independent Smart edit task leaked into Inspiration|retired type filter returned to Inspiration/, r.output);
    const failure = JSON.parse(await readFile(join(r.outputDir, "failure.json"), "utf8")); assert.deepEqual(failure.errors, []); assert.deepEqual(failure.network, []);
  });
  const selected = process.env.NEXCUT_TEST_SCENARIOS?.split(",");
  for (const scenario of scenarios.filter(value => !selected || selected.includes(value))) await t.test(scenario, async () => {
    const r = await run("current", scenario); assert.equal(r.code, 0, r.output.slice(-10000));
    const data = JSON.parse(await readFile(join(r.outputDir, "result.json"), "utf8")); assert.deepEqual(data.errors, []); assert.deepEqual(data.network, []);
  });
  console.log("P2.12 old overlays, logs and CDP gallery: " + temp);
});
