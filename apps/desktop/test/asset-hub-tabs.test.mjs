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

test("asset hub tabs match shared track and flat items through navigation and keyboard", { timeout: 60000 }, async () => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "asset-hub-tabs-ui-"));
  await mkdir(join(temp, "home"));
  await build({ stdin: { contents: await readFile(join(root, "scripts/e2e/asset-hub-tabs.tsx"), "utf8"), resolveDir: join(root, "scripts/e2e"), sourcefile: "asset-hub-tabs.tsx", loader: "tsx" }, outfile: join(temp, "renderer.js"), bundle: true, platform: "browser", format: "esm", jsx: "automatic", define: { "process.env.NODE_ENV": '\"production\"', "import.meta.env.DEV": "false" }, alias: { "@pi-desktop/i18n": join(root, "packages/i18n/src"), ...Object.fromEntries(["react", "react-dom", "i18next", "react-i18next"].map(name => [name, join(root, "apps/desktop/node_modules", name)])) }, plugins: [{ name: "vite-url-assets", setup(plugin) { plugin.onResolve({ filter: /\?url$/ }, args => ({ path: args.path, namespace: "url" })); plugin.onLoad({ filter: /.*/, namespace: "url" }, () => ({ contents: 'export default "unused.js"', loader: "js" })); } }], loader: { ".png": "dataurl" }, nodePaths: [join(root, "apps/desktop/node_modules")] });
  const assets = join(root, "apps/desktop/out/renderer/assets");
  const css = (await readdir(assets)).find(name => /^index-.*\.css$/.test(name)); assert.ok(css, "Existing candidate build styles required");
  await writeFile(join(temp, "global.css"), await readFile(join(assets, css)));
  await writeFile(join(temp, "index.html"), '<!doctype html><html data-theme="light" data-platform="darwin"><meta charset="utf-8"><link rel="stylesheet" href="global.css"><link rel="stylesheet" href="renderer.css"><body><div id="root"></div><script type="module" src="renderer.js"></script></body></html>');
  await writeFile(join(temp, "main.cjs"), `
const { app, BrowserWindow } = require("electron"), path = require("node:path"), fs = require("node:fs");
app.setPath("userData", path.join(__dirname, "profile"));
app.whenReady().then(async () => {
 const win = new BrowserWindow({ show: false, width: 1280, height: 820, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
 const errors=[];win.webContents.on("console-message", event => { if(event.level === "error") errors.push(event.message); });
 win.webContents.session.webRequest.onBeforeRequest({urls:["http://*/*","https://*/*"]},(_d,done)=>done({cancel:true}));
 try {
  await win.loadFile(path.join(__dirname,"index.html"));win.webContents.debugger.attach("1.3");
  const results=[];
  for(const theme of ["light","dark"])for(const language of ["zh-CN","en"])for(const width of [1280,390]){
   await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride",{width,height:820,deviceScaleFactor:1,mobile:false});
   await win.webContents.executeJavaScript('window.assetTabsSetup('+JSON.stringify(theme)+','+JSON.stringify(language)+')');
   results.push(await win.webContents.executeJavaScript("window.assetTabsProbe()"));
   await win.webContents.debugger.sendCommand("Input.dispatchKeyEvent",{type:"keyDown",key:"Tab",code:"Tab",windowsVirtualKeyCode:9});
   await win.webContents.debugger.sendCommand("Input.dispatchKeyEvent",{type:"keyUp",key:"Tab",code:"Tab",windowsVirtualKeyCode:9});
   await win.webContents.executeJavaScript('document.querySelector("#nexcut-hub-tab-styles").focus()');
   await win.webContents.debugger.sendCommand("Input.dispatchKeyEvent",{type:"keyDown",key:"Enter",code:"Enter",windowsVirtualKeyCode:13,text:"\\r",unmodifiedText:"\\r"});
   await win.webContents.debugger.sendCommand("Input.dispatchKeyEvent",{type:"keyUp",key:"Enter",code:"Enter",windowsVirtualKeyCode:13});
   const keyboard=await win.webContents.executeJavaScript('(() => {const tab=document.querySelector("#nexcut-hub-tab-styles");return {selected:tab.getAttribute("aria-selected"),focus:tab.matches(":focus-visible"),outline:getComputedStyle(tab).outlineWidth}})()');
   if(keyboard.selected!=="true"||!keyboard.focus||keyboard.outline!=="2px")throw Error("Asset tab keyboard "+JSON.stringify(keyboard));
   await win.webContents.executeJavaScript('window.assetTabsSetup('+JSON.stringify(theme)+','+JSON.stringify(language)+')');
   await win.webContents.executeJavaScript('document.activeElement?.blur()');
   const image=await win.webContents.debugger.sendCommand("Page.captureScreenshot",{format:"png"});fs.writeFileSync(path.join(__dirname,theme+"-"+language+"-"+width+".png"),Buffer.from(image.data,"base64"));
  }
  if(errors.length)throw Error(errors.join("\\n"));fs.writeFileSync(path.join(__dirname,"result.json"),JSON.stringify({results,consoleErrors:errors},null,2));console.log("ASSET_TABS_OK");app.exit(0);
 }catch(error){console.error(error.stack);app.exit(1);}
});
`);
  const env = { ...process.env, HOME: join(temp, "home") }; delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(resolveElectronBinary(root).electronBinary, [join(temp, "main.cjs")], { env, stdio: ["ignore", "pipe", "pipe"] });
  let output = ""; for (const stream of [child.stdout, child.stderr]) { stream.setEncoding("utf8"); stream.on("data", chunk => { output += chunk; }); }
  const timer = setTimeout(() => child.kill("SIGKILL"), 45000);
  let code; try { code = await new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); }); } finally { clearTimeout(timer); }
  await writeFile(join(temp, "electron.log"), output); console.log("Asset hub tab evidence: " + temp);
  assert.equal(code, 0, output.slice(-7000)); assert.match(output, /ASSET_TABS_OK/);
});
