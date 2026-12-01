import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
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

test("project outputs retain independent presenter and final sources and truthful progress", async t => {
  const f = await contentFactorySsr(t);
  const { ProjectVideoOutputs, outputPercent } = await f.load("/src/features/content-factory/ProjectVideoOutputs.tsx");
  const { factoryText } = await f.load("/src/features/content-factory/text.ts");
  const { DEFAULT_EDIT_CHOICES } = await f.load("/src/features/autoedit/EditOptions.tsx");
  const project = { id: "p", title: "P", presenterJobId: "presenter", editJobId: "edit" };
  const progress = { stages: { inspiration: "done", script: "done", presenter: "done", edit: "done" }, presenterProgress: 100, presenterError: null, presenterVideo: "https://fixture.invalid/presenter.mp4", presenterCover: null, edit: null, finalVideo: "https://fixture.invalid/final.mp4", thumb: null, error: null };
  for (const lng of ["zh-CN", "en"]) {
    const tx = factoryText(lng);
    const html = f.render(createElement(ProjectVideoOutputs, { project, progress, choices: DEFAULT_EDIT_CHOICES, tx }), lng);
    assert.match(html, /data-output="presenter"/); assert.match(html, /data-output="edit"/);
    assert.ok(html.includes(tx.presenterVideoTitle) && html.includes(tx.editedVideoTitle));
    assert.match(html, /src="https:\/\/fixture.invalid\/presenter.mp4"/); assert.match(html, /src="https:\/\/fixture.invalid\/final.mp4"/);
  }
  assert.equal(outputPercent(null), null); assert.equal(outputPercent(NaN), null); assert.equal(outputPercent(Infinity), null);
  assert.equal(outputPercent(-2), 0); assert.equal(outputPercent(101), 100); assert.equal(outputPercent(32.8), 33);
});

test("project video panels: actual decode, play, independent motion, failure and responsive reduced motion", { timeout: 90000 }, async () => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "project-video-ui-"));
  await mkdir(join(temp, "home"));
  const media = join(temp, "fixture.webm");
  const ffmpeg = spawnSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc2=size=160x240:rate=5", "-t", "0.6", "-an", "-c:v", "libvpx", media], { encoding: "utf8" });
  assert.equal(ffmpeg.status, 0, ffmpeg.stderr);
  await build({
    stdin: { contents: await readFile(join(root, "scripts/e2e/project-video-outputs.tsx"), "utf8"), resolveDir: join(root, "scripts/e2e"), sourcefile: "project-video-outputs.tsx", loader: "tsx" },
    outfile: join(temp, "renderer.js"), bundle: true, platform: "browser", format: "esm", jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"', "import.meta.env.DEV": "false", __VIDEO_BASE64__: JSON.stringify((await readFile(media)).toString("base64")) },
    alias: { "@pi-desktop/i18n": join(root, "packages/i18n/src"), ...Object.fromEntries(["react", "react-dom", "i18next", "react-i18next"].map(name => [name, join(root, "apps/desktop/node_modules", name)])) },
    plugins: [{ name: "vite-url-assets", setup(plugin) {
      plugin.onResolve({ filter: /\?url$/ }, args => ({ path: args.path, namespace: "vite-url" }));
      plugin.onLoad({ filter: /.*/, namespace: "vite-url" }, () => ({ contents: 'export default "unused.js"', loader: "js" }));
    } }], loader: { ".png": "dataurl", ".woff": "dataurl", ".woff2": "dataurl", ".ttf": "dataurl" }, nodePaths: [join(root, "apps/desktop/node_modules")],
  });
  const assets = join(root, "apps/desktop/out/renderer/assets");
  const css = (await readdir(assets)).find(name => /^index-.*\.css$/.test(name)); assert.ok(css, "Existing build styles required");
  await writeFile(join(temp, "global.css"), await readFile(join(assets, css)));
  await writeFile(join(temp, "index.html"), '<!doctype html><html data-theme="dark" data-platform="darwin"><meta charset="utf-8"><link rel="stylesheet" href="global.css"><link rel="stylesheet" href="renderer.css"><body><div id="root"></div><script type="module" src="renderer.js"></script></body></html>');
  await writeFile(join(temp, "main.cjs"), `
const { app, BrowserWindow } = require("electron"), path = require("node:path"), fs = require("node:fs");
app.setPath("userData", path.join(__dirname, "profile"));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1280, height: 1000, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  win.webContents.session.webRequest.onBeforeRequest({ urls: ["http://*/*", "https://*/*"] }, (_details, done) => done({ cancel: true }));
  const errors = []; win.webContents.on("console-message", event => { if (event.level === "error") errors.push(event.message); });
  try {
    await win.loadFile(path.join(__dirname, "index.html"));
    const result = await win.webContents.executeJavaScript("window.videoOutputsProbe()");
    win.webContents.debugger.attach("1.3");
    for (const theme of ["dark", "light"]) for (const width of [1280, 390]) {
      await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width, height: 1000, deviceScaleFactor: 1, mobile: false });
      for (const mode of ["generating", "editing", "done"]) {
        await win.webContents.executeJavaScript('window.videoOutputPage(' + JSON.stringify(mode) + ',' + JSON.stringify(theme) + ')');
        const layout = await win.webContents.executeJavaScript('(() => { const a = document.querySelector("[data-output=presenter]").getBoundingClientRect(), b = (document.querySelector("[data-output=edit]") ?? document.querySelector("[data-step=edit] .cf-step-body")).getBoundingClientRect(), pa = document.querySelector("[data-step=presenter]").getBoundingClientRect(), pb = document.querySelector("[data-step=edit]").getBoundingClientRect(); return { a: a.toJSON(), b: b.toJSON(), pa: pa.toJSON(), pb: pb.toJSON(), scroll: document.documentElement.scrollWidth, width: innerWidth, flow: document.querySelectorAll(".cf-generation-flow").length }; })()');
        // Stage cards: each output lives inside its own card; the cards never overlap.
        const inside = (r, c) => r.left >= c.left - 1 && r.right <= c.right + 1;
        const apart = layout.pa.right <= layout.pb.left + 1 || layout.pa.bottom <= layout.pb.top + 1;
        if (layout.scroll > layout.width || layout.a.width <= 0 || layout.b.right > layout.width || !inside(layout.a, layout.pa) || !inside(layout.b, layout.pb) || !apart) throw Error("Video output layout: " + JSON.stringify(layout));
        if (width === 1280 && !(layout.pa.right <= layout.pb.left + 1)) throw Error("Desktop shows the presenter and edit cards side by side");
        await win.webContents.executeJavaScript('Promise.all(document.getAnimations().filter(animation => animation.effect?.getComputedTiming().iterations !== Infinity).map(animation => animation.finished.catch(() => {})))');
        await win.webContents.executeJavaScript('document.querySelector("[data-step=presenter]").scrollIntoView({ block: "start" })');
        const screenshot = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png" });
        fs.writeFileSync(path.join(__dirname, mode + "-" + theme + "-" + width + ".png"), Buffer.from(screenshot.data, "base64"));
      }
    }
    await win.webContents.debugger.sendCommand("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    await win.webContents.executeJavaScript('window.videoOutputPage("generating", "light")');
    const reduced = await win.webContents.executeJavaScript('({ reduced: matchMedia("(prefers-reduced-motion: reduce)").matches, animation: [...document.querySelectorAll(".cf-generation-base,.cf-generation-flow,.cf-generation-flow>span")].map(node => getComputedStyle(node).animationName), transition: getComputedStyle(document.querySelector(".cf-generation-media")).transitionDuration })');
    if (!reduced.reduced || reduced.animation.some(value => value !== "none") || reduced.transition !== "0s") throw Error("Reduced motion: " + JSON.stringify(reduced));
    fs.writeFileSync(path.join(__dirname, "reduced-motion.png"), (await win.webContents.capturePage()).toPNG());
    if (errors.length) throw Error(errors.join("\\n"));
    fs.writeFileSync(path.join(__dirname, "result.json"), JSON.stringify({ ...result, reduced, consoleErrors: errors }, null, 2));
    console.log("VIDEO_OUTPUT_PROBE " + JSON.stringify(result)); app.exit(0);
  } catch (error) { console.error(error.stack); app.exit(1); }
});
`);
  const env = { ...process.env, HOME: join(temp, "home") }; delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(resolveElectronBinary(root).electronBinary, [join(temp, "main.cjs")], { env, stdio: ["ignore", "pipe", "pipe"] });
  let output = ""; for (const stream of [child.stdout, child.stderr]) { stream.setEncoding("utf8"); stream.on("data", chunk => { output += chunk; }); }
  const timer = setTimeout(() => child.kill("SIGKILL"), 75000);
  let code; try { code = await new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); }); } finally { clearTimeout(timer); }
  await writeFile(join(temp, "electron.log"), output);
  assert.equal(code, 0, output.slice(-12000)); assert.match(output, /VIDEO_OUTPUT_PROBE/);
  console.log("Project video UI evidence: " + temp);
});
