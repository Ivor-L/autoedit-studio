import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { repositoryRoot, resolveElectronBinary } from "../../../scripts/e2e/boot.mjs";

const root = repositoryRoot();
const { build } = createRequire(join(root, "packages/agent-runtime/package.json"))("esbuild");
test("Publish analytics user path: publication, missing metrics, OCR confirmation, public provenance and style preference", { timeout: 90000 }, async () => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "analytics-ui-"));
  await mkdir(join(temp, "home"));
  const source = await readFile(join(root, "apps/desktop/test/analytics-user-path-fixture.tsx"), "utf8");
  const old = execFileSync("git", ["show", "6500675:apps/desktop/src/features/content-factory/AnalyticsWorkspace.tsx"], { cwd: root, encoding: "utf8" });
  await writeFile(join(temp, "baseline-AnalyticsWorkspace.tsx"), old);
  const options = {
    stdin: { contents: source, resolveDir: join(root, "apps/desktop/test"), sourcefile: "analytics-user-path-fixture.tsx", loader: "tsx" },
    outfile: join(temp, "renderer.js"), bundle: true, platform: "browser", format: "esm", jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"', "import.meta.env.DEV": "false" },
    alias: { "@pi-desktop/i18n": join(root, "packages/i18n/src"), react: join(root, "apps/desktop/node_modules/react"), "react-dom": join(root, "apps/desktop/node_modules/react-dom"), i18next: join(root, "apps/desktop/node_modules/i18next"), "react-i18next": join(root, "apps/desktop/node_modules/react-i18next") },
    plugins: [{ name: "vite-url-assets", setup(plugin) {
      plugin.onResolve({ filter: /\?url$/ }, args => ({ path: args.path, namespace: "vite-url" }));
      plugin.onLoad({ filter: /.*/, namespace: "vite-url" }, () => ({ contents: 'export default "unused-fixture-worklet.js"', loader: "js" }));
    } }], loader: { ".png": "dataurl", ".woff": "dataurl", ".woff2": "dataurl", ".ttf": "dataurl" }, nodePaths: [join(root, "apps/desktop/node_modules")],
  };
  await build(options);
  await build({ ...options, outfile: join(temp, "baseline.js"), plugins: [{ name: "6500675-attribution-overlay", setup(plugin) {
    plugin.onLoad({ filter: /AnalyticsWorkspace\.tsx$/ }, () => ({ contents: old, resolveDir: join(root, "apps/desktop/src/features/content-factory"), loader: "tsx" }));
  } }, ...options.plugins] });
  const priorComparison = execFileSync("git", ["show", "1d4dd4a:apps/desktop/src/features/content-factory/AnalyticsWorkspace.tsx"], { cwd: root, encoding: "utf8" });
  await writeFile(join(temp, "baseline36-AnalyticsWorkspace.tsx"), priorComparison);
  await build({ ...options, outfile: join(temp, "baseline36.js"), plugins: [{ name: "1d4dd4a-comparison-overlay", setup(plugin) {
    plugin.onLoad({ filter: /AnalyticsWorkspace\.tsx$/ }, () => ({ contents: priorComparison, resolveDir: join(root, "apps/desktop/src/features/content-factory"), loader: "tsx" }));
  } }, ...options.plugins] });
  const priorRetry = execFileSync("git", ["show", "f311a3e:apps/desktop/src/features/content-factory/AnalyticsWorkspace.tsx"], { cwd: root, encoding: "utf8" });
  await writeFile(join(temp, "baseline37-AnalyticsWorkspace.tsx"), priorRetry);
  await build({ ...options, outfile: join(temp, "baseline37.js"), plugins: [{ name: "f311a3e-retry-overlay", setup(plugin) {
    plugin.onLoad({ filter: /AnalyticsWorkspace\.tsx$/ }, () => ({ contents: priorRetry, resolveDir: join(root, "apps/desktop/src/features/content-factory"), loader: "tsx" }));
  } }, ...options.plugins] });
  const assets = join(root, "apps/desktop/out/renderer/assets");
  const css = (await readdir(assets)).find(name => /^index-.*\.css$/.test(name));
  assert.ok(css, "Existing desktop build styles are required");
  await writeFile(join(temp, "global.css"), await readFile(join(assets, css)));
  await writeFile(join(temp, "index.html"), '<!doctype html><html data-theme="dark" data-platform="darwin"><meta charset="utf-8"><link rel="stylesheet" href="global.css"><link rel="stylesheet" href="renderer.css"><body><div id="root"></div><script type="module" src="renderer.js"></script></body></html>');
  await writeFile(join(temp, "baseline.html"), '<!doctype html><html data-theme="dark" data-platform="darwin"><meta charset="utf-8"><link rel="stylesheet" href="global.css"><link rel="stylesheet" href="baseline.css"><body><div id="root"></div><script type="module" src="baseline.js"></script></body></html>');
  await writeFile(join(temp, "baseline36.html"), '<!doctype html><html data-theme="dark" data-platform="darwin"><meta charset="utf-8"><link rel="stylesheet" href="global.css"><link rel="stylesheet" href="baseline36.css"><body><div id="root"></div><script type="module" src="baseline36.js"></script></body></html>');
  await writeFile(join(temp, "baseline37.html"), '<!doctype html><html data-theme="dark" data-platform="darwin"><meta charset="utf-8"><link rel="stylesheet" href="global.css"><link rel="stylesheet" href="baseline37.css"><body><div id="root"></div><script type="module" src="baseline37.js"></script></body></html>');
  await writeFile(join(temp, "main.cjs"), `
const { app, BrowserWindow } = require("electron");
const path = require("node:path"), fs = require("node:fs");
const baseline = process.argv.includes("--baseline"), comparison = process.argv.includes("--comparison"), retry = process.argv.includes("--retry");
app.setPath("userData", path.join(__dirname, retry ? "baseline37-profile" : comparison ? "baseline36-profile" : baseline ? "baseline-profile" : "profile"));
app.setPath("sessionData", path.join(__dirname, retry ? "baseline37-session" : comparison ? "baseline36-session" : baseline ? "baseline-session" : "session"));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1280, height: 900, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  const network = [];
  win.webContents.session.webRequest.onBeforeRequest({ urls: ["http://*/*", "https://*/*", "ws://*/*", "wss://*/*"] }, (details, cb) => { network.push(details.url); cb({ cancel: true }); });
  const errors = [];
  win.webContents.on("console-message", event => { console.error(event.message); if (event.level === "error") errors.push(event.message); });
  try {
    await win.loadFile(path.join(__dirname, retry ? "baseline37.html" : comparison ? "baseline36.html" : baseline ? "baseline.html" : "index.html"));
    const result = await win.webContents.executeJavaScript("window.probe()");
    const retries = await win.webContents.executeJavaScript("window.publicationFailureProbe()");
    if (retries.retries !== 3) throw Error("Publication exception retry coverage");
    const paidRetries = await win.webContents.executeJavaScript("window.paidRetryProbe()");
    if (paidRetries.retries !== 3) throw Error("Paid operation retry coverage");
    await win.webContents.executeJavaScript("window.weeklyReportProbe()");
    win.webContents.debugger.attach("1.3");
    for (const language of ["en", "zh-CN"]) for (const theme of ["light", "dark"]) for (const width of [1280, 390]) {
      await win.webContents.executeJavaScript("window.language(" + JSON.stringify(language) + ")");
      await win.webContents.executeJavaScript('document.documentElement.dataset.theme=' + JSON.stringify(theme));
      await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
      await win.webContents.executeJavaScript("new Promise(resolve => setTimeout(resolve, 150))");
      const layout = await win.webContents.executeJavaScript('({ width:document.documentElement.clientWidth, scroll:document.documentElement.scrollWidth })');
      if (layout.scroll > layout.width) throw new Error("Responsive overflow: " + JSON.stringify(layout));
      fs.writeFileSync(path.join(__dirname, "analytics-" + language + "-" + theme + "-" + width + ".png"), (await win.webContents.capturePage()).toPNG());
      await win.webContents.executeJavaScript('document.querySelector("[data-stat-field=interactionsRelativeToProfileMedian]").scrollIntoView({block:"center"})');
      await win.webContents.executeJavaScript("new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))");
      const comparisonLayout = await win.webContents.executeJavaScript('(()=>{const n=document.querySelector("[data-stat-field=interactionsRelativeToProfileMedian]"),r=n.getBoundingClientRect();return {x:r.x,right:r.right,y:r.y,bottom:r.bottom,width:r.width,height:r.height,viewport:innerWidth,text:n.textContent,overflow:n.scrollWidth>n.clientWidth}})()');
      if (comparisonLayout.x < 0 || comparisonLayout.right > comparisonLayout.viewport || comparisonLayout.y < 0 || comparisonLayout.bottom > 900 || comparisonLayout.height < 10 || comparisonLayout.overflow) throw Error("Interaction comparison clipping " + JSON.stringify(comparisonLayout));
      fs.writeFileSync(path.join(__dirname, "comparison-" + language + "-" + theme + "-" + width + ".png"), (await win.webContents.capturePage()).toPNG());
      await win.webContents.executeJavaScript("window.scrollTo(0,0)");
    }
    if (errors.length || network.length) throw new Error("Console/network errors: " + JSON.stringify({ errors, network }));
    console.log("ANALYTICS_PROBE " + JSON.stringify(result)); app.exit(0);
  } catch (error) { fs.writeFileSync(path.join(__dirname, retry ? "baseline37-failure.json" : comparison ? "baseline36-failure.json" : baseline ? "baseline-failure.json" : "failure.json"), JSON.stringify({ message: error.message, errors, network })); console.error(error?.stack ?? error); app.exit(1); }
});`);
  const env = { ...process.env, HOME: join(temp, "home") }; delete env.ELECTRON_RUN_AS_NODE;
  const run = async (baseline, comparison = false, retry = false) => {
  const child = spawn(resolveElectronBinary(root).electronBinary, [join(temp, "main.cjs"), ...(retry ? ["--retry"] : comparison ? ["--comparison"] : baseline ? ["--baseline"] : [])], { env, stdio: ["ignore", "pipe", "pipe"] });
  let output = "";
  for (const stream of [child.stdout, child.stderr]) { stream.setEncoding("utf8"); stream.on("data", chunk => { output += chunk; }); }
  const timer = setTimeout(() => child.kill("SIGKILL"), 75000);
  let code;
  try { code = await new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); }); }
  finally { clearTimeout(timer); }
  await writeFile(join(temp, retry ? "baseline37-process.log" : comparison ? "baseline36-process.log" : baseline ? "baseline-process.log" : "process.log"), output);
  return { code, output };
  };
  const red = await run(true); assert.notEqual(red.code, 0); assert.match(red.output, /P3\.4 publication freezes actual selected opening/);
  const failure = JSON.parse(await readFile(join(temp, "baseline-failure.json"), "utf8")); assert.deepEqual(failure.errors, []); assert.deepEqual(failure.network, []);
  const comparisonRed = await run(false, true); assert.notEqual(comparisonRed.code, 0);
  assert.match(comparisonRed.output, /P3\.6 missing-view comparison has localized relative-interaction label and multiplier/);
  const comparisonFailure = JSON.parse(await readFile(join(temp, "baseline36-failure.json"), "utf8")); assert.deepEqual(comparisonFailure.errors, []); assert.deepEqual(comparisonFailure.network, []);
  const retryRed = await run(false, false, true); assert.notEqual(retryRed.code, 0);
  assert.match(retryRed.output, /P3\.7 explicit retry after terminal failure uses new operation/);
  const retryFailure = JSON.parse(await readFile(join(temp, "baseline37-failure.json"), "utf8")); assert.deepEqual(retryFailure.errors, []); assert.deepEqual(retryFailure.network, []);
  const green = await run(false); assert.equal(green.code, 0, green.output.slice(-8000));
  assert.match(green.output, /ANALYTICS_PROBE/);
  console.log("Publish analytics UI evidence: " + temp);
});
