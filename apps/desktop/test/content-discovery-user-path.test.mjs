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

test("discovery: isolated Electron onboarding, quotes, review, cached topics, failure and restart paths", { timeout: 90000 }, async () => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "content-discovery-ui-"));
  await mkdir(join(temp, "home"));
  await build({
    stdin: { contents: await readFile(join(root, "scripts/e2e/content-discovery.tsx"), "utf8"), resolveDir: join(root, "scripts/e2e"), sourcefile: "content-discovery.tsx", loader: "tsx" },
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
  assert.ok(css, "Existing renderer build required");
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
    const result = await win.webContents.executeJavaScript("window.discoveryProbe()");
    // CDP layout checks and screenshots in our isolated fixture, never the running user app.
    win.webContents.debugger.attach("1.3");
    for (const mode of ["home", "topics", "editor", "empty", "empty-zh"]) {
      await win.webContents.executeJavaScript("window.discoveryScreenshot(" + JSON.stringify(mode) + ")");
      for (const width of [1280, 390]) {
        await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width, height: 1000, deviceScaleFactor: 1, mobile: false });
        const metrics = await win.webContents.executeJavaScript('({ width: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth, cards: document.querySelectorAll("[data-discovery-workspace]").length })');
        if (metrics.scroll > metrics.width || !metrics.cards) throw new Error("Discovery layout overflow: " + JSON.stringify(metrics));
        const toolbar = await win.webContents.executeJavaScript('(() => { const workspace = document.querySelector("[data-discovery-workspace]"), tabs = workspace.querySelector("[role=tablist]"), actions = workspace.querySelector(".cf-workspace-actions"), title = workspace.querySelector("h1"); return { workspace: workspace.getBoundingClientRect().width, tabs: tabs.getBoundingClientRect().width, actionsRight: actions.getBoundingClientRect().right, titleRight: title.getBoundingClientRect().right, preferenceIcon: Boolean(workspace.querySelector("[data-action=edit-direction] svg")), preferenceFits: (() => { const button = workspace.querySelector("[data-action=edit-direction]"); return button.scrollWidth <= button.clientWidth; })(), automationAbsent: !workspace.querySelector("[data-automation-panel]"), controlsInHeader: actions.contains(workspace.querySelector("[data-action=edit-direction]")) }; })()');
        if (!toolbar.preferenceIcon || !toolbar.preferenceFits || !toolbar.automationAbsent || !toolbar.controlsInHeader || (width === 1280 && (toolbar.tabs >= toolbar.workspace * .8 || toolbar.actionsRight <= toolbar.titleRight))) throw new Error("Toolbar must stay compact and right-aligned: " + JSON.stringify(toolbar));
        const refresh = await win.webContents.executeJavaScript('(() => { const button = document.querySelector("[data-action=quote-recommendations]"); if (!button) return null; return { icon: Boolean(button.querySelector("svg")), label: button.textContent.trim(), fits: button.scrollWidth <= button.clientWidth, metadata: Boolean(document.querySelector("[data-topic-batch]")) }; })()');
        if (refresh && (!refresh.icon || !refresh.fits || /…|\\.\\.\\./.test(refresh.label) || refresh.metadata)) throw new Error("Recommendation toolbar must show full label/icon without metadata: " + JSON.stringify(refresh));
        const screenshot = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
        fs.writeFileSync(path.join(__dirname, "discovery-" + mode + "-" + width + ".png"), Buffer.from(screenshot.data, "base64"));
      }
    }
    win.webContents.debugger.detach();
    if (errors.length) throw new Error("Renderer console errors: " + errors.join("\\n"));
    console.log("DISCOVERY_PROBE " + JSON.stringify(result));
    app.exit(0);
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
  assert.equal(code, 0, output.slice(-9000));
  const line = output.split(/\r?\n/).find((entry) => entry.startsWith("DISCOVERY_PROBE "));
  assert.ok(line, output.slice(-9000));
  const result = JSON.parse(line.slice("DISCOVERY_PROBE ".length));
  assert.equal(result.scenarios.length, 11);
  assert.equal(result.noRealNetwork, true);
  console.log("Discovery UI artifacts: " + temp);
});


test("discovery first frame keeps manual work and one navigation in both languages without network", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { DiscoveryWorkspace } = await ssr.load("/src/features/content-factory/DiscoveryWorkspace.tsx");
  const { discoveryText } = await ssr.load("/src/features/content-factory/discoveryText.ts");
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => { calls += 1; throw new Error("No network in SSR"); });
  for (const language of ["zh-CN", "en"]) {
    const tx = discoveryText(language);
    const html = ssr.render(createElement(DiscoveryWorkspace, { view: "projects", onViewChange() {}, onOpenRadar() {}, onCreateTopic: async () => {}, existingTopics: [] }, createElement("div", { "data-manual": true }, "Manual work")), language);
    assert.match(html, /data-manual="true"/);
    assert.equal((html.match(/role="tablist"/g) ?? []).length, 1);
    for (const label of [tx.direction, tx.projects, tx.recommendations, tx.radar]) assert.ok(html.includes(label), label);
    const preferences = html.match(/<button[^>]*data-action="edit-direction"[^>]*>([\s\S]*?)<\/button>/)?.[1] ?? "";
    assert.match(preferences, /<svg[^>]*aria-hidden="true"/);
    assert.ok(preferences.includes(tx.direction), "preference label remains visible beside its icon");
    assert.doesNotMatch(html, /data-automation-panel|toggle-automation-details/);
  }
  assert.equal(calls, 0);
});

test("direction SSR editor uses progressive context, quiet initial validation and preserves optional fields", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { DirectionEditor, directionDraft, splitDirectionList } = await ssr.load("/src/features/content-factory/DirectionEditor.tsx");
  const { discoveryText } = await ssr.load("/src/features/content-factory/discoveryText.ts");
  assert.deepEqual(splitDirectionList("one, two\nthree，one、four"), ["one", "two", "three", "four"]);
  const draft = directionDraft({ identity: "My real expertise" });
  assert.equal(draft.audience, ""); assert.equal(draft.resources, "");
  for (const language of ["zh-CN", "en"]) {
    const tx = discoveryText(language);
    const html = ssr.render(createElement(DirectionEditor, { open: true, accountId: null, draft, state: { direction: null, suggestedProfile: {}, radarConfig: { keywords: [], creators: [], platforms: [], schedule: "manual" } }, onChange() {}, onSaved() {}, onClose() {} }), language);
    assert.ok(!html.includes(tx.required), "no preemptive validation");
    assert.ok(html.includes(tx.namePlaceholder) && html.includes(tx.context));
    assert.match(html, /data-action="save-direction"/);
    assert.doesNotMatch(html, /data-action="save-direction" disabled/);
    assert.match(html, /<details data-direction-context="true">/);
    assert.match(html, /<details data-direction-advanced="true">/);
    assert.doesNotMatch(html, /data-action="apply-direction-radar"/);
  }
});
