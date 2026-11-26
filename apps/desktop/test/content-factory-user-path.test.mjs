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
const PAGES = ["inspiration", "projects", "project", "project-new", "avatars", "styles", "style-detail", "idea-detail", "radar", "radar-add", "radar-settings"];

test("content factory: an idea becomes a project run on one page — script, presenter, edit — with confirmations and degraded cloud", { timeout: 90000 }, async () => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "content-factory-ui-"));
  await mkdir(join(temp, "home"));
  const source = await readFile(join(root, "scripts/e2e/content-factory.tsx"), "utf8");
  await build({
    stdin: { contents: source, resolveDir: join(root, "scripts/e2e"), sourcefile: "content-factory.tsx", loader: "tsx" },
    outfile: join(temp, "renderer.js"), bundle: true, platform: "browser", format: "esm", jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"', "import.meta.env.DEV": "false" },
    alias: {
      "@pi-desktop/i18n": join(root, "packages/i18n/src"),
      react: join(root, "apps/desktop/node_modules/react"),
      "react-dom": join(root, "apps/desktop/node_modules/react-dom"),
      i18next: join(root, "apps/desktop/node_modules/i18next"),
      "react-i18next": join(root, "apps/desktop/node_modules/react-i18next"),
    },
    plugins: [{ name: "vite-url-assets", setup(plugin) {
      plugin.onResolve({ filter: /\?url$/ }, (args) => ({ path: args.path, namespace: "vite-url" }));
      plugin.onLoad({ filter: /.*/, namespace: "vite-url" }, () => ({ contents: 'export default "unused-fixture-worklet.js"', loader: "js" }));
    } }],
    loader: { ".png": "dataurl" },
    nodePaths: [join(root, "apps/desktop/node_modules")],
  });
  const assets = join(root, "apps/desktop/out/renderer/assets");
  const css = (await readdir(assets)).find((name) => /^index-.*\.css$/.test(name));
  assert.ok(css, "Build desktop before running this UI test");
  await writeFile(join(temp, "global.css"), await readFile(join(assets, css)));
  await writeFile(join(temp, "index.html"), '<!doctype html><html data-theme="dark" data-platform="darwin"><meta charset="utf-8"><link rel="stylesheet" href="global.css"><link rel="stylesheet" href="renderer.css"><body><div id="root"></div><script type="module" src="renderer.js"></script></body></html>');
  await writeFile(join(temp, "main.cjs"), `
const { app, BrowserWindow } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
app.setPath("userData", path.join(__dirname, "profile"));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, width: 1280, height: 820, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  win.webContents.session.webRequest.onBeforeRequest({ urls: ["http://*/*", "https://*/*"] }, (_details, callback) => callback({ cancel: true }));
  win.webContents.on("console-message", (event) => console.error(event.message));
  try {
    await win.loadFile(path.join(__dirname, "index.html"));
    const result = await win.webContents.executeJavaScript("window.uiProbe()");
    for (const page of ${JSON.stringify(PAGES)}) {
      await win.webContents.executeJavaScript("window.setFactoryPage(" + JSON.stringify(page) + ")");
      await win.webContents.executeJavaScript("new Promise((resolve) => setTimeout(resolve, 300))");
      fs.writeFileSync(path.join(__dirname, page + ".png"), (await win.webContents.capturePage()).toPNG());
    }
    win.setSize(640, 850);
    await win.webContents.executeJavaScript('window.setFactoryPage("radar")');
    const narrow = await win.webContents.executeJavaScript('({ width: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth, cards: document.querySelectorAll("[data-radar-kind]").length })');
    if (narrow.scroll > narrow.width || !narrow.cards) throw new Error("Narrow radar layout overflow: " + JSON.stringify(narrow));
    fs.writeFileSync(path.join(__dirname, "radar-narrow.png"), (await win.webContents.capturePage()).toPNG());
    console.log("CONTENT_FACTORY_PROBE " + JSON.stringify(result));
    app.exit(0);
  } catch (error) { console.error(error?.stack ?? error); app.exit(1); }
});
`);
  const env = { ...process.env, HOME: join(temp, "home") };
  delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(resolveElectronBinary(root).electronBinary, [join(temp, "main.cjs")], { env, stdio: ["ignore", "pipe", "pipe"] });
  let output = "";
  for (const stream of [child.stdout, child.stderr]) { stream.setEncoding("utf8"); stream.on("data", (chunk) => { output += chunk; }); }
  const timer = setTimeout(() => child.kill("SIGKILL"), 75000);
  let code;
  try { code = await new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); }); }
  finally { clearTimeout(timer); }
  assert.equal(code, 0, output.slice(-7000));
  const line = output.split(/\r?\n/).find((entry) => entry.startsWith("CONTENT_FACTORY_PROBE "));
  assert.ok(line, output.slice(-7000));
  const result = JSON.parse(line.slice("CONTENT_FACTORY_PROBE ".length));
  assert.deepEqual(result, {
    ideas: true,
    radarManagement: true,
    manualProjects: true,
    localStyleDetails: true,
    recommendationProject: true,
    alternativeProject: true,
    automationNotice: true,
    linkPolled: true,
    confirmDelete: true,
    projectFlow: true,
    presenterBody: { avatarId: "a1", script: "大家好，今天讲讲口播开头怎么写。", language: "zh-CN", voiceUrl: null, keyed: true },
    oldEngine: true,
    loginHint: true,
  });
  console.log("Content factory UI artifacts: " + temp);
});
