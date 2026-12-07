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

test("phase two: isolated Electron library, reasoned feedback, local reangle, restart and account paths", { timeout: 90000 }, async () => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "content-discovery-phase2-ui-"));
  await mkdir(join(temp, "home"));
  await build({
    stdin: { contents: await readFile(join(root, "scripts/e2e/content-discovery-phase2.tsx"), "utf8"), resolveDir: join(root, "scripts/e2e"), sourcefile: "content-discovery-phase2.tsx", loader: "tsx" },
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
    const result = await win.webContents.executeJavaScript("window.phase2Probe()");
    // CDP layout checks and screenshots in our isolated fixture, never the running user app.
    win.webContents.debugger.attach("1.3");
    for (const mode of ["library", "reangle", "feedback", "zh"]) {
      await win.webContents.executeJavaScript("window.phase2Screenshot(" + JSON.stringify(mode) + ")");
      for (const width of [1280, 390]) {
        await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width, height: 1000, deviceScaleFactor: 1, mobile: false });
        const metrics = await win.webContents.executeJavaScript('({ width: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth, cards: document.querySelectorAll("[data-topic], [data-direction-editor]").length })');
        if (metrics.scroll > metrics.width || !metrics.cards) throw new Error("Discovery layout overflow: " + JSON.stringify(metrics));
        const screenshot = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
        fs.writeFileSync(path.join(__dirname, "discovery-phase2-" + mode + "-" + width + ".png"), Buffer.from(screenshot.data, "base64"));
      }
    }
    win.webContents.debugger.detach();
    if (errors.length) throw new Error("Renderer console errors: " + errors.join("\\n"));
    console.log("PHASE2_PROBE " + JSON.stringify(result));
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
  const line = output.split(/\r?\n/).find((entry) => entry.startsWith("PHASE2_PROBE "));
  assert.ok(line, output.slice(-9000));
  const result = JSON.parse(line.slice("PHASE2_PROBE ".length));
  assert.equal(result.scenarios.length, 8);
  assert.equal(result.noRealNetwork, true);
  console.log("Discovery phase-two UI artifacts: " + temp);
});

test("phase-two pure boundaries preserve legacy reasons, stable order and account/candidate keys", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { mergeTopicItems } = await ssr.load("/src/features/content-factory/TopicLibraryPanel.tsx");
  const { boundedTopicExclusions, reangleCacheKey } = await ssr.load("/src/features/content-factory/TopicReangle.tsx");
  const { feedbackReasonText, feedbackCodes } = await ssr.load("/src/features/content-factory/TopicFeedbackDialog.tsx");
  const { discoveryPhase2Text } = await ssr.load("/src/features/content-factory/discoveryPhase2Text.ts");
  const a = { id: "a", feedback: "none" }, b = { id: "b", feedback: "saved" }, updated = { id: "a", feedback: "dismissed" };
  assert.deepEqual(mergeTopicItems([a, b], [updated, b]).map((item) => [item.id, item.feedback]), [["a", "dismissed"], ["b", "saved"]]);
  const bounds = boundedTopicExclusions([{ title: "", angle: "ignored" }, { title: "old", angle: "" }, ...Array.from({ length: 60 }, () => ({ title: "t".repeat(250), angle: "a".repeat(400) }))]);
  assert.equal(bounds.length, 50); assert.equal(bounds[0].angle, ""); assert.equal(bounds[1].title.length, 200); assert.equal(bounds[1].angle.length, 300);
  assert.notEqual(reangleCacheKey("a", "b"), reangleCacheKey("b", "a"));
  assert.notEqual(reangleCacheKey("a.x", "b"), reangleCacheKey("a", "x.b"));
  for (const language of ["en", "zh-CN"]) {
    const tx = discoveryPhase2Text(language);
    for (const code of feedbackCodes) assert.equal(feedbackReasonText(code, tx), tx[code]);
    assert.equal(feedbackReasonText("Legacy reason remains", tx), "Legacy reason remains");
    assert.equal(feedbackReasonText('other: More detail', tx), tx.other + ': More detail');
    assert.equal(feedbackReasonText('{"code":"missing_resources","text":"Camera"}', tx), tx.missing_resources + ': Camera');
  }
});

test("phase-two first frame is localized, latest by default and performs no synchronous reads", async (t) => {
  const ssr = await contentFactorySsr(t);
  const { TopicRecommendations } = await ssr.load("/src/features/content-factory/TopicRecommendations.tsx");
  const { discoveryPhase2Text } = await ssr.load("/src/features/content-factory/discoveryPhase2Text.ts");
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => { calls += 1; throw new Error("Forbidden HTTP"); });
  for (const language of ["en", "zh-CN"]) {
    const tx = discoveryPhase2Text(language);
    const html = ssr.render(createElement(TopicRecommendations, { accountId: "ssr", direction: null, existingTopics: [], onCreateTopic: async () => {}, onOpenRadar() {} }), language);
    for (const label of [tx.latest, tx.saved, tx.dismissed, tx.selected]) assert.ok(html.includes(label));
    assert.match(html, /role="radiogroup"/); assert.match(html, /aria-checked="true"/);
    assert.doesNotMatch(html, /data-topic-library=/);
    const { discoveryText } = await ssr.load("/src/features/content-factory/discoveryText.ts");
    const common = discoveryText(language);
    const refresh = html.match(/<button[^>]*data-action="generate-recommendations"[^>]*>([\s\S]*?)<\/button>/)?.[1] ?? "";
    assert.match(refresh, /<svg[^>]*aria-hidden="true"/);
    assert.ok(refresh.includes(language === "zh-CN" ? "生成新推荐" : "Generate new recommendations"));
    assert.doesNotMatch(refresh, /…|\.\.\./);
    for (const removed of [common.cached, common.styleDisclosure, common.excludeDisclosure, common.feedbackHint, common.noDirection]) assert.ok(!html.includes(removed), removed);
  }
  assert.equal(calls, 0);
});
