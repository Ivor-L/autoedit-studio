import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { createHash } from "node:crypto";
import { repositoryRoot, resolveElectronBinary } from "../../../scripts/e2e/boot.mjs";

const root = repositoryRoot(), baseline = "97a87e5";
const { build } = createRequire(join(root, "packages/agent-runtime/package.json"))("esbuild");
const scenarios = ["button", "button-fast-output", "ordinary-unowned", "pending-queue", "pending-steer", "pending-rejected", "consumed", "revoke-remount", "consumed-remount", "revoke-restart", "consumed-restart", "repair-fenced", "repair-late-reject", "format-fenced", "format", "check", "send-false", "send-402", "timeout", "malformed", "visual"];

test("P2.3: only the button-owned user turn can adopt; ordinary Composer old-id output stays a candidate", { timeout: 300000 }, async t => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "write-turn-ui-"));
  const source = await readFile(join(root, "apps/desktop/test/write-turn-user-path-fixture.tsx"), "utf8");
  const oldSources = new Map(["ProjectAgent.tsx", "projectAgent.ts", "store.ts", "writeRun.ts", "writeRecovery.ts"].map(name => {
    const path = "apps/desktop/src/features/content-factory/" + name;
    return [path, execFileSync("git", ["show", baseline + ":" + path], { cwd: root, encoding: "utf8" })];
  }));
  for (const candidate of ["baseline", "current"]) {
    const output = join(temp, candidate); await mkdir(output);
    if (candidate === "baseline") for (const [path, content] of oldSources) { const target = join(output, "source-overlay", path); await mkdir(dirname(target), { recursive: true }); await writeFile(target, content); }
    const loadedSources = new Map();
    const bundled = await build({ metafile: true, stdin: { contents: source, resolveDir: join(root, "apps/desktop/test"), sourcefile: "write-turn-user-path-fixture.tsx", loader: "tsx" }, outfile: join(output, "renderer.js"), bundle: true, platform: "browser", format: "esm", jsx: "automatic",
      define: { "process.env.NODE_ENV": '"production"', "import.meta.env.DEV": "false" },
      alias: { "@pi-desktop/i18n": join(root, "packages/i18n/src"), ...Object.fromEntries(["react", "react-dom", "i18next", "react-i18next"].map(name => [name, join(root, "apps/desktop/node_modules", name)])) },
      plugins: [{ name: "baseline-source-overlay", setup(plugin) {
        plugin.onLoad({ filter: /content-factory\/.*\.(?:ts|tsx)$/ }, async args => {
          const path = relative(root, args.path);
          const contents = candidate === "baseline" && oldSources.has(path) ? oldSources.get(path) : await readFile(args.path, "utf8");
          loadedSources.set(path, contents);
          return { contents, resolveDir: dirname(args.path), loader: args.path.endsWith(".tsx") ? "tsx" : "ts" };
        });
      } }, { name: "url-assets", setup(plugin) {
        plugin.onResolve({ filter: /\?url$/ }, args => ({ path: args.path, namespace: "url" }));
        plugin.onLoad({ filter: /.*/, namespace: "url" }, () => ({ contents: 'export default "unused-fixture-worklet.js"', loader: "js" }));
      } }], loader: { ".png": "dataurl", ".woff": "dataurl", ".woff2": "dataurl", ".ttf": "dataurl" }, nodePaths: [join(root, "apps/desktop/node_modules")],
    });
    // writeTurn.ts is new after 97a87e5: overlay every old importer, never invent an old helper stub.
    if (candidate === "baseline") assert.ok(!Object.keys(bundled.metafile.inputs).some(path => path.endsWith("/writeTurn.ts")), "Baseline must not import the current-only ownership helper");
    const inputs = Object.keys(bundled.metafile.inputs).filter(path => path.includes("content-factory/") && /\.(?:ts|tsx)$/.test(path));
    await writeFile(join(output, "source-manifest.json"), JSON.stringify({ candidate, head: execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim(), baseline, fixtureSha256: createHash("sha256").update(source).digest("hex"), inputs: inputs.map(path => ({ path, sha256: createHash("sha256").update(loadedSources.get(path)).digest("hex") })) }, null, 2));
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
      for (const language of ["en", "zh-CN"]) for (const theme of ["light", "dark"]) for (const width of [1280, 390]) {
        await win.loadFile(path.join(__dirname, candidate, "index.html"));
        await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width, height: 1000, deviceScaleFactor: 1, mobile: false });
        await win.webContents.executeJavaScript("document.documentElement.dataset.theme=" + JSON.stringify(theme));
        await win.webContents.executeJavaScript("window.writeTurnVisual(" + JSON.stringify(language) + ")");
        await win.webContents.executeJavaScript("document.querySelector('.work-script-body').scrollIntoView({block:'center'}); document.querySelector('.cf-project-agent-candidates').scrollIntoView({block:'nearest'})");
        const layout = await win.webContents.executeJavaScript("window.writeTurnLayout()");
        const label = language + "-" + theme + "-" + width; metrics.push({ label, ...layout });
        if (layout.rootWidth > width + 1 || layout.overflow.length || !layout.composer || !layout.pane || !layout.panel || !layout.candidate || !layout.body || !layout.add) throw Error("Candidate layout missing or overflowing: " + label + " " + JSON.stringify(layout));
        for (const item of [layout.panel, layout.candidate, layout.add, layout.write, layout.body]) if (item.x < -1 || item.right > width + 1 || item.width <= 0) throw Error("Work/candidate control horizontal clipping: " + label);
        if (!layout.bodyUnchanged || !layout.bodyUnlocked || !layout.writeUnlocked) throw Error("Current body/Write not preserved and unlocked: " + label);
        if (layout.add.y < -1 || layout.add.bottom > 1001) throw Error("Candidate Add is not visible: " + label);
        if (width > 760 && layout.main.right > layout.panel.x + 1 || width <= 760 && layout.main.bottom > layout.panel.y + 1) throw Error("Discussion overlays Work: " + label);
        if (layout.pane.bottom > layout.composer.y + 1) throw Error("Transcript overlaps shared Composer: " + label);
        const screenshot = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
        fs.writeFileSync(path.join(output, label + ".png"), Buffer.from(screenshot.data, "base64"));
      }
      fs.writeFileSync(path.join(output, "geometry.json"), JSON.stringify(metrics, null, 2));
      win.webContents.debugger.detach(); result = { scenario, variants: metrics.length };
    } else {
      result = await win.webContents.executeJavaScript("window.writeTurnProbe(" + JSON.stringify(scenario) + ")");
      if (result.restart) {
        // A new document destroys module-local imported-ID sets, effects and stores.
        // Factory data comes back through its real normalizer; host session IPC is rehydrated.
        await win.loadFile(path.join(__dirname, candidate, "index.html"));
        result = { ...await win.webContents.executeJavaScript("window.writeTurnAfterRestart()"), scenario, restarted: true };
      }
    }
    if (errors.length) throw Error("Console errors: " + errors.join("; "));
    if (realNetwork) throw Error("Unexpected real network: " + realNetwork);
    const final = { ...result, candidate, consoleErrors: errors.length, realNetwork };
    fs.writeFileSync(path.join(output, "result.json"), JSON.stringify(final, null, 2)); console.log("WRITE_TURN_PROBE " + JSON.stringify(final)); app.exit(0);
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
  for (const scenario of ["pending-queue", "consumed", "revoke-remount", "repair-late-reject"]) await t.test("old-code red 97a87e5: " + scenario, async () => {
    const result = await run("baseline", scenario);
    assert.notEqual(result.code, 0, "Old renderer must fail the same public user path");
    assert.match(result.output, /P2\.3: (?:ordinary Composer dispatch revokes pending button ownership|requestId-bearing ordinary reply remains a visible candidate|ordinary chat revokes an in-flight repair|late repair rejection fallback cannot adopt the superseded answer|ordinary discussion must not replace the selected body)/, result.output.slice(-6000));
    const failure = JSON.parse(await readFile(join(result.outputDir, "failure.json"), "utf8"));
    assert.deepEqual(failure.consoleErrors, []); assert.equal(failure.realNetwork, 0);
  });
  for (const scenario of scenarios.filter(value => !process.env.WRITE_TURN_SCENARIOS || process.env.WRITE_TURN_SCENARIOS.split(",").includes(value))) await t.test(scenario, { timeout: 45000 }, async () => {
    const result = await run("current", scenario); assert.equal(result.code, 0, result.output.slice(-9000));
    const data = JSON.parse(await readFile(join(result.outputDir, "result.json"), "utf8"));
    assert.equal(data.consoleErrors, 0); assert.equal(data.realNetwork, 0);
    if (scenario === "visual") assert.equal(data.variants, 8); else { assert.equal(data.realStoreActions, true); assert.equal(data.unexpectedBoundaries, 0); }
  });
  console.log("Write-turn CDP and old-code evidence: " + temp);
});
