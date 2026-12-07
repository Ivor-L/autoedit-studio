import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { createElement } from "react";
import { contentFactorySsr } from "./helpers/content-factory-ssr.mjs";
import { repositoryRoot, resolveElectronBinary } from "../../../scripts/e2e/boot.mjs";
const root = repositoryRoot();
const { build } = createRequire(join(root, "packages/agent-runtime/package.json"))("esbuild");

test("phase three: real automation UI/client isolated Electron user paths and CDP desktop/390px", { timeout: 90000 }, async () => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "content-discovery-phase3-ui-"));
  await mkdir(join(temp, "home"));
  await build({
    stdin: { contents: await readFile(join(root, "scripts/e2e/content-discovery-phase3.tsx"), "utf8"), resolveDir: join(root, "scripts/e2e"), sourcefile: "content-discovery-phase3.tsx", loader: "tsx" },
    outfile: join(temp, "renderer.js"), bundle: true, platform: "browser", format: "esm", jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"', "import.meta.env.DEV": "false" },
    alias: Object.fromEntries(["react", "react-dom", "i18next", "react-i18next"].map((name) => [name, join(root, "apps/desktop/node_modules", name)])),
    plugins: [{ name: "vite-url-assets", setup(plugin) {
      plugin.onResolve({ filter: /\?url$/ }, (args) => ({ path: args.path, namespace: "vite-url" }));
      plugin.onLoad({ filter: /.*/, namespace: "vite-url" }, () => ({ contents: 'export default "unused-fixture-worklet.js"', loader: "js" }));
    } }], loader: { ".png": "dataurl" }, nodePaths: [join(root, "apps/desktop/node_modules")],
  });
  const assets = join(root, "apps/desktop/out/renderer/assets");
  const css = (await readdir(assets)).find((name) => /^index-.*\.css$/.test(name));
  assert.ok(css, "Existing renderer CSS build required");
  await writeFile(join(temp, "global.css"), await readFile(join(assets, css)));
  await writeFile(join(temp, "index.html"), '<!doctype html><html data-theme="dark" data-platform="darwin"><meta charset="utf-8"><link rel="stylesheet" href="global.css"><link rel="stylesheet" href="renderer.css"><body><div id="root"></div><script type="module" src="renderer.js"></script></body></html>');
  await writeFile(join(temp, "main.cjs"), `
const { app, BrowserWindow } = require("electron");
const path = require("node:path"), fs = require("node:fs");
app.setPath("userData", path.join(__dirname, "profile"));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: process.platform === "linux", width: 1280, height: 1000, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  const errors = [];
  win.webContents.on("console-message", (event) => { console.error(event.message); if (event.level === "error") errors.push(event.message); });
  try {
    await win.loadFile(path.join(__dirname, "index.html"));
    const result = await win.webContents.executeJavaScript("window.phase3Probe()");
    win.webContents.debugger.attach("1.3");
    await win.webContents.debugger.sendCommand("Runtime.enable");
    win.webContents.debugger.on("message", (_event, method, params) => { if (method === "Runtime.exceptionThrown") errors.push(JSON.stringify(params.exceptionDetails)); });
    for (const theme of ["dark", "light"]) {
    await win.webContents.executeJavaScript('document.documentElement.dataset.theme = ' + JSON.stringify(theme));
    for (const mode of ["default", "preview", "worker-off", "history", "zh", "unavailable-zh"]) {
      await win.webContents.executeJavaScript("window.phase3Screenshot(" + JSON.stringify(mode) + ")");
      for (const width of [1280, 390]) {
        await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width, height: 1000, deviceScaleFactor: 1, mobile: false });
        const metrics = await win.webContents.executeJavaScript('({ width: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth, panels: document.querySelectorAll("[data-automation-panel]").length, disabledConfirm: document.querySelector("[data-action=confirm-automation]")?.disabled })');
        if (metrics.scroll > metrics.width || metrics.panels !== 1) throw new Error("Automation layout overflow: " + JSON.stringify(metrics));
        const paint = await win.webContents.executeJavaScript('(() => { const dialog = document.querySelector("[data-automation-details]").closest("[role=dialog]"), style = getComputedStyle(dialog), canvas = document.createElement("canvas"); canvas.width = canvas.height = 1; const ctx = canvas.getContext("2d"); ctx.fillStyle = style.backgroundColor; ctx.fillRect(0, 0, 1, 1); const opacities = []; for (let node = dialog; node; node = node.parentElement) opacities.push(getComputedStyle(node).opacity); return { alpha: ctx.getImageData(0, 0, 1, 1).data[3], color: style.backgroundColor, opacities }; })()');
        if (paint.alpha !== 255 || paint.opacities.some(value => value !== "1")) throw new Error("Modal panel must be opaque in " + theme + ": " + JSON.stringify(paint));
        const scroll = await win.webContents.executeJavaScript('(() => { const route = document.querySelector("[data-automation-details]")?.closest(".autoedit-dialog-body") ?? document.querySelector("[data-automation-scroll]"); route.scrollTop = route.scrollHeight; const reachedEnd = route.scrollTop + route.clientHeight >= route.scrollHeight - 1; route.scrollTop = 0; return { reachedEnd, overflow: getComputedStyle(route).overflowY }; })()');
        if (!scroll.reachedEnd || scroll.overflow !== "auto") throw new Error("Automation actions must be scroll-reachable: " + JSON.stringify(scroll));
        if ((mode === "preview" || mode === "zh") && metrics.disabledConfirm) throw new Error("Preview should be confirmable");
        const screenshot = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
        fs.writeFileSync(path.join(__dirname, "automation-" + theme + "-" + mode + "-" + width + ".png"), Buffer.from(screenshot.data, "base64"));
      }
    }
    }
    win.webContents.debugger.detach();
    if (errors.length) throw new Error("Renderer console errors: " + errors.join("\\n"));
    console.log("PHASE3_PROBE " + JSON.stringify(result)); app.exit(0);
  } catch (error) { console.error(error?.stack ?? error); app.exit(1); }
});
`);
  const env = { ...process.env, HOME: join(temp, "home") }; delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(resolveElectronBinary(root).electronBinary, [join(temp, "main.cjs")], { env, stdio: ["ignore", "pipe", "pipe"] });
  let output = "";
  for (const stream of [child.stdout, child.stderr]) { stream.setEncoding("utf8"); stream.on("data", (chunk) => { output += chunk; }); }
  const timer = setTimeout(() => child.kill("SIGKILL"), 75000);
  let code;
  try { code = await new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); }); }
  finally { clearTimeout(timer); }
  assert.equal(code, 0, output.slice(-12000));
  const line = output.split(/\r?\n/).find((entry) => entry.startsWith("PHASE3_PROBE "));
  assert.ok(line, output.slice(-12000));
  const result = JSON.parse(line.slice("PHASE3_PROBE ".length));
  assert.equal(result.scenarios.length, 10);
  assert.equal(result.noRealNetwork, true);
  assert.equal(result.writes, 0);
  console.log("Automation phase-three UI artifacts: " + temp);
});

test("phase-three first frame is localized, disabled, manual-safe and does not read synchronously", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { AutomationPanel } = await ssr.load("/src/features/content-factory/AutomationPanel.tsx");
  const { automationText } = await ssr.load("/src/features/content-factory/automationText.ts");
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => { calls += 1; throw new Error("Forbidden HTTP"); });
  for (const language of ["en", "zh-CN"]) {
    const tx = automationText(language);
    const html = ssr.render(createElement(AutomationPanel, { accountId: null, direction: null, onOpenRecommendations() {} }), language);
    for (const label of [tx.title, tx.login]) assert.ok(html.includes(label));
    assert.match(html, /data-action="toggle-automation-details"[^>]*aria-expanded="false"[^>]*aria-haspopup="dialog"/);
    assert.doesNotMatch(html, /data-automation-details|data-automation-editor|role="dialog"/);
  }
  assert.equal(calls, 0);
});

test("phase-three pure draft validation never sends NaN, validates caps/stages, merges bounded stable IDs", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { defaultAutomationInput, parseAutomationDraft } = await ssr.load("/src/features/content-factory/AutomationEditor.tsx");
  const { mergeAutomationItems } = await ssr.load("/src/features/content-factory/AutomationHistory.tsx");
  const { automationText } = await ssr.load("/src/features/content-factory/automationText.ts");
  const tx = automationText("en"), defaults = defaultAutomationInput();
  assert.equal(defaults.enabled, false);
  const numbers = ["weekday", "maxRequestsPerRun", "perRunCredits", "dailyCredits", "monthlyCredits", "dailyRequests", "monthlyRequests", "topicLimit"];
  const draft = { ...defaults, ...Object.fromEntries(numbers.map((key) => [key, String(defaults[key])])) };
  assert.ok(parseAutomationDraft(draft, tx).input);
  for (const key of numbers.filter((key) => key !== "weekday")) for (const value of ["", "NaN", "Infinity", "-1", "0"]) assert.equal(parseAutomationDraft({ ...draft, [key]: value }, tx).input, null);
  for (const invalid of [{ enabled: true, collect: false, recommend: false }, { time: "24:00" }, { timezone: "" }, { weekday: "7" }, { topicLimit: "9" }, { dailyRequests: "1.5" }, { perRunCredits: "2" }]) assert.equal(parseAutomationDraft({ ...draft, ...invalid }, tx).input, null);
  for (const invalid of [
    { perRunCredits: "0.5" },
    { perRunCredits: "1", dailyCredits: "1.5", monthlyCredits: "2" },
    { monthlyCredits: "1000001" },
    { maxRequestsPerRun: "21", dailyRequests: "30", monthlyRequests: "40" },
    { dailyRequests: "1000001", monthlyRequests: "1000001" },
    { timezone: "Mars/Fake" },
  ]) assert.equal(parseAutomationDraft({ ...draft, ...invalid }, tx).input, null, JSON.stringify(invalid));
  assert.deepEqual(mergeAutomationItems([{ id: "a", n: 1 }, { id: "b", n: 2 }], [{ id: "a", n: 3 }]), [{ id: "a", n: 3 }, { id: "b", n: 2 }]);
  assert.equal(mergeAutomationItems([], Array.from({ length: 300 }, (_, index) => ({ id: String(index) }))).length, 200);
});
