import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { repositoryRoot, resolveElectronBinary } from "../../../scripts/e2e/boot.mjs";

const root = repositoryRoot(), baseline = "1581c3a";
const { build } = createRequire(join(root, "packages/agent-runtime/package.json"))("esbuild");
const scenarios = ["presenter", "edit", "missing-media", "missing-duration", "foreign-media", "stale-input", "duplicates", "close-discussion", "project-review", "session-review", "proposal-replaced", "402", "timeout", "malformed", "insufficient", "owner-quote", "owner-admit", "owner-submit", "late-paid", "session", "unmount", "paid-402", "paid-timeout", "visual"];

test("Work paid proposals: public card → existing confirmation → explicit paid submit", { timeout: 180000 }, async t => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "work-paid-actions-ui-"));
  const source = await readFile(join(root, "apps/desktop/test/work-paid-actions-user-path-fixture.tsx"), "utf8");
  const oldPath = "apps/desktop/src/features/content-factory/ProjectAgent.tsx";
  const oldSource = execFileSync("git", ["show", baseline + ":" + oldPath], { cwd: root, encoding: "utf8" });
  const overlay = join(temp, "baseline/source-overlay", oldPath); await mkdir(dirname(overlay), { recursive: true }); await writeFile(overlay, oldSource);
  for (const candidate of ["baseline", "current"]) {
    const output = join(temp, candidate); await mkdir(output, { recursive: true });
    await build({ stdin: { contents: source, resolveDir: join(root, "apps/desktop/test"), sourcefile: "work-paid-actions-user-path-fixture.tsx", loader: "tsx" }, outfile: join(output, "renderer.js"), bundle: true, platform: "browser", format: "esm", jsx: "automatic",
      define: { "process.env.NODE_ENV": '"production"', "import.meta.env.DEV": "false" },
      alias: { "@pi-desktop/i18n": join(root, "packages/i18n/src"), ...Object.fromEntries(["react", "react-dom", "i18next", "react-i18next"].map(name => [name, join(root, "apps/desktop/node_modules", name)])) },
      plugins: [{ name: "old-project-agent-overlay", setup(plugin) {
        if (candidate === "baseline") plugin.onLoad({ filter: /ProjectAgent\.tsx$/ }, args => relative(root, args.path) === oldPath ? { contents: oldSource, resolveDir: dirname(args.path), loader: "tsx" } : undefined);
      } }, { name: "url-assets", setup(plugin) {
        plugin.onResolve({ filter: /\?url$/ }, args => ({ path: args.path, namespace: "url" }));
        plugin.onLoad({ filter: /.*/, namespace: "url" }, () => ({ contents: 'export default "unused-fixture-worklet.js"', loader: "js" }));
      } }], loader: { ".png": "dataurl", ".woff": "dataurl", ".woff2": "dataurl", ".ttf": "dataurl" }, nodePaths: [join(root, "apps/desktop/node_modules")],
    });
    const assets = join(root, "apps/desktop/out/renderer/assets"), css = (await readdir(assets)).find(name => /^index-.*\.css$/.test(name));
    assert.ok(css, "Existing full built application CSS required");
    await writeFile(join(output, "global.css"), await readFile(join(assets, css)));
    await writeFile(join(output, "index.html"), '<!doctype html><html data-theme="dark" data-platform="darwin"><meta charset="utf-8"><link rel="stylesheet" href="global.css"><link rel="stylesheet" href="renderer.css"><style>html,body,#root{height:100%;margin:0}.fixture-shell{height:100%;display:flex;flex-direction:column;min-height:0}.fixture-chrome{height:46px;flex:none;padding:12px 24px;box-sizing:border-box}</style><body><div id="root"></div><script type="module" src="renderer.js"></script></body></html>');
  }
  await writeFile(join(temp, "main.cjs"), `
const { app, BrowserWindow, session } = require("electron");
const fs = require("node:fs"), path = require("node:path");
const candidate = process.argv[2], scenario = process.argv[3], output = process.argv[4];
app.setPath("userData", path.join(output, "profile"));
app.whenReady().then(async () => {
  let realNetwork = 0; const errors = [];
  session.defaultSession.webRequest.onBeforeRequest({ urls: ["http://*/*", "https://*/*", "ws://*/*", "wss://*/*"] }, (_request, done) => { realNetwork++; done({ cancel: true }); });
  const win = new BrowserWindow({ show: false, width: 1280, height: 1000, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("console-message", event => { if (event.level === "error") errors.push(event.message); });
  try {
    await win.loadFile(path.join(__dirname, candidate, "index.html")); let result;
    if (scenario === "visual") {
      win.webContents.debugger.attach("1.3"); const metrics = [];
      for (const language of ["en", "zh-CN"]) for (const theme of ["light", "dark"]) for (const width of [1280, 390]) for (const state of ["card", "review"]) {
        await win.loadFile(path.join(__dirname, candidate, "index.html"));
        await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width, height: 1000, deviceScaleFactor: 1, mobile: false });
        await win.webContents.executeJavaScript("document.documentElement.dataset.theme=" + JSON.stringify(theme));
        await win.webContents.executeJavaScript("window.paidActionVisual(" + JSON.stringify(language) + "," + JSON.stringify(state) + ")");
        const layout = await win.webContents.executeJavaScript("window.paidActionLayout()");
        const label = language + "-" + theme + "-" + width + "-" + state; metrics.push({ variant: label, ...layout });
        const r = layout.rect;
        if (layout.rootWidth > width + 1 || r.x < -1 || r.right > width + 1 || r.y < -1 || r.bottom > 1001 || r.width <= 0 || layout.disabled || !layout.hitTarget || layout.paid) throw Error("Paid review clipped, disabled or dispatched: " + label + " " + JSON.stringify(layout));
        if (state === "card" && !layout.label.includes(language === "en" ? "Review and confirm" : "查看并确认")) throw Error("Review localization: " + label);
        const screenshot = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
        fs.writeFileSync(path.join(output, label + ".png"), Buffer.from(screenshot.data, "base64"));
      }
      fs.writeFileSync(path.join(output, "geometry.json"), JSON.stringify(metrics, null, 2));
      win.webContents.debugger.detach(); result = { scenario, variants: metrics.length };
    } else result = await win.webContents.executeJavaScript("window.paidActionProbe(" + JSON.stringify(scenario) + ")");
    if (errors.length) throw Error("Console errors: " + errors.join("; "));
    if (realNetwork) throw Error("Unexpected real network: " + realNetwork);
    const final = { ...result, candidate, consoleErrors: errors.length, realNetwork };
    fs.writeFileSync(path.join(output, "result.json"), JSON.stringify(final, null, 2)); console.log("WORK_PAID_PROBE " + JSON.stringify(final)); app.exit(0);
  } catch (error) { fs.writeFileSync(path.join(output, "failure.json"), JSON.stringify({ candidate, scenario, message: error.message, consoleErrors: errors, realNetwork }, null, 2)); console.error(error.stack || error); app.exit(1); }
});
`);
  const run = async (candidate, scenario) => {
    const outputDir = join(temp, candidate + "-" + scenario); await mkdir(join(outputDir, "home"), { recursive: true });
    const env = { ...process.env, HOME: join(outputDir, "home") }; delete env.ELECTRON_RUN_AS_NODE;
    const child = spawn(resolveElectronBinary(root).electronBinary, [join(temp, "main.cjs"), candidate, scenario, outputDir], { env, stdio: ["ignore", "pipe", "pipe"] });
    let output = ""; for (const stream of [child.stdout, child.stderr]) { stream.setEncoding("utf8"); stream.on("data", chunk => { output += chunk; }); }
    const timer = setTimeout(() => child.kill("SIGKILL"), 40000); let code;
    try { code = await new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); }); } finally { clearTimeout(timer); }
    await writeFile(join(outputDir, "process.log"), output); return { code, output, outputDir };
  };
  await t.test("old-code red: 1581c3a ProjectAgent lacks paid proposal cards", async () => {
    const result = await run("baseline", "presenter");
    assert.notEqual(result.code, 0, "Old ProjectAgent must fail the public paid proposal journey");
    assert.match(result.output, /Public paid proposal card must exist/, result.output.slice(-6000));
  });
  for (const scenario of scenarios) await t.test(scenario, { timeout: 45000 }, async () => {
    const result = await run("current", scenario); assert.equal(result.code, 0, result.output.slice(-9000));
    const data = JSON.parse(await readFile(join(result.outputDir, "result.json"), "utf8"));
    assert.equal(data.consoleErrors, 0); assert.equal(data.realNetwork, 0);
    if (scenario === "visual") assert.equal(data.variants, 16); else { assert.equal(data.realActions, true); assert.equal(data.unexpectedBoundaries, 0); }
  });
  console.log("Work paid actions CDP and old-code evidence: " + temp);
});
