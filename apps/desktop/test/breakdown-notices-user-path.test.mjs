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

test("failed parsing stays silent across navigation, polling and reload; successful results still open", { timeout: 90000 }, async () => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "breakdown-notices-"));
  await build({ entryPoints: [join(root, "apps/desktop/test/breakdown-notices-fixture.tsx")], outfile: join(temp, "renderer.js"), bundle: true, platform: "browser", format: "esm", jsx: "automatic", conditions: ["style"],
    define: { "process.env.NODE_ENV": '\"production\"', "import.meta.env.DEV": "false" },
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
  const win = new BrowserWindow({ show:false, width:1280, height:900, webPreferences:{ sandbox:true, contextIsolation:true, nodeIntegration:false, backgroundThrottling:false } });
  win.webContents.on("console-message", e => { if(e.level === "error") errors.push(e.message); });
  const run = expression => win.webContents.executeJavaScript(expression);
  const ready = () => run('new Promise((resolve,reject)=>{const end=performance.now()+7000;const check=()=>window.breakdownNoticeFixture&&document.querySelector("[data-nav=autoedit-factory]")?resolve():performance.now()>end?reject(Error("Fixture missing")):requestAnimationFrame(check);check();})');
  const flow = async () => run(\`(async () => {
    const check = (value,message) => { if(!value) throw Error(message); };
    const frame = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const nav = () => document.querySelector('[data-nav="autoedit-factory"]');
    const fixture = window.breakdownNoticeFixture;
    for(let i=0;i<3;i++) {
      nav().click(); await frame();
      check(!document.querySelector('.creator-nav-unread'), 'failed breakdown lit unread dot');
      check(!document.querySelector('[role="dialog"]'), 'failed breakdown reopened result popup');
      await fixture.poll(); fixture.restore(); await frame();
    }
    const state=fixture.state();
    check(state.page !== 'chat', 'factory navigation failed');
    check(state.notices.length===2 && state.notices.every(n=>!n.readAt), 'failure history changed');
    check(state.notifications.length===0, 'failure sent native notification');
    await fixture.addSuccess(); await frame();
    check(!!document.querySelector('.creator-nav-unread'), 'success lost unread dot');
    nav().click(); await frame();
    check(document.querySelector('[role="dialog"]')?.textContent.includes('Useful result'), 'success result missing');
    check(!document.querySelector('[role="dialog"]')?.textContent.includes('Failed source'), 'failed result leaked into list');
    const close=[...document.querySelectorAll('[role="dialog"] button')].find(b=>b.textContent==='关闭');
    check(!!close,'close missing'); close.click(); await frame();
    check(!document.querySelector('[role="dialog"]'), 'close failed');
    nav().click(); await frame();
    check(!!document.querySelector('[role="dialog"]'), 'success cannot reopen');
    return fixture.state();
  })()\`);
  try {
    const results = [];
    for(const [name,width,height] of [["desktop",1280,900],["narrow",390,844]]) {
      win.setContentSize(width,height); await win.loadFile(path.join(__dirname,"index.html")); await ready();
      const result=await flow(); assert.deepEqual(result.errors,[]); assert.equal(result.notifications.length,0); results.push({name,...result});
      win.webContents.debugger.attach("1.3"); const shot=await win.webContents.debugger.sendCommand("Page.captureScreenshot",{format:"png"}); win.webContents.debugger.detach();
      fs.writeFileSync(path.join(__dirname,name+".png"),Buffer.from(shot.data,"base64"));
    }
    await new Promise(resolve => { win.webContents.once("did-finish-load", resolve); win.reload(); }); await ready();
    assert.equal(await run('!!document.querySelector(".creator-nav-unread")'),false);
    assert.deepEqual(errors,[]); assert.deepEqual(network,[]);
    fs.writeFileSync(path.join(__dirname,"result.json"),JSON.stringify({results,errors,network,reload:true},null,2)); app.exit(0);
  } catch(error) { console.error(error.stack); app.exit(1); }
});`);
  await mkdir(join(temp, "home"));
  const env = { ...process.env, HOME: join(temp, "home") }; delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(resolveElectronBinary(root).electronBinary, [join(temp, "main.cjs")], { env, stdio: ["ignore", "pipe", "pipe"] });
  let output = ""; for (const stream of [child.stdout, child.stderr]) { stream.setEncoding("utf8"); stream.on("data", chunk => output += chunk); }
  const timer = setTimeout(() => child.kill("SIGKILL"), 60000);
  let code;
  try { code = await new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); }); } finally { clearTimeout(timer); }
  await writeFile(join(temp, "process.log"), output);
  assert.equal(code, 0, output);
  const result = JSON.parse(await readFile(join(temp, "result.json"), "utf8"));
  assert.deepEqual(result.errors, []); assert.deepEqual(result.network, []); assert.equal(result.reload, true);
  console.log("Breakdown notice navigation/CDP evidence: " + temp);
});
