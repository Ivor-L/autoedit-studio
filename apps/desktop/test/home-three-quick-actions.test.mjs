import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { repositoryRoot, resolveElectronBinary } from "../../../scripts/e2e/boot.mjs";
const root = repositoryRoot();
const { build } = createRequire(join(root, "packages/agent-runtime/package.json"))("esbuild");

test("empty chat keeps three localized shortcuts with bounded dispatch and responsive layout", { timeout: 60000 }, async () => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "home-three-quick-actions-"));
  await mkdir(join(temp, "home"));
  await build({
    stdin: { resolveDir: root, loader: "tsx", contents: `
import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { AutoeditQuickActions } from "./apps/desktop/src/features/autoedit/AutoeditQuickActions";
import { useAutoeditText } from "./apps/desktop/src/features/autoedit/text";
import { useAppStore } from "./apps/desktop/src/stores/app-store";
const calls = [];
let release, tx;
useAppStore.setState({ sendPrompt: (prompt) => { calls.push(prompt); return new Promise(resolve => { release = resolve; }); } });
window.fetch = async () => { throw new Error("No network allowed in shortcut fixture"); };
function Fixture() { tx = useAutoeditText(); return <AutoeditQuickActions />; }
await i18n.use(initReactI18next).init({ lng: "zh-CN", fallbackLng: "en", resources: { en: { translation: {} }, "zh-CN": { translation: {} } } });
const rendererRoot = createRoot(document.getElementById("root"));
flushSync(() => rendererRoot.render(<Fixture />));
const assert = (value, message) => { if (!value) throw Error(message); };
const until = async (check) => { const end = Date.now() + 3000; while (!check()) { if (Date.now() > end) throw Error("Dispatch did not settle"); await new Promise(resolve => setTimeout(resolve, 10)); } };
window.shortcutProbe = async () => {
  const keys = ["script", "presenter", "edit"];
  for (const language of ["zh-CN", "en"]) {
    await i18n.changeLanguage(language);
    flushSync(() => rendererRoot.render(<Fixture key={language} />));
    await until(() => document.querySelector(".autoedit-quick")?.getAttribute("aria-label") === tx.quickLabel);
    const cards = [...document.querySelectorAll("[data-quick]")];
    assert(JSON.stringify(cards.map(x => x.dataset.quick)) === JSON.stringify(keys), "Only the three retained actions in original relative order");
    assert(!document.querySelector('[data-quick="video"]'), "Removed first shortcut stays absent");
    assert(!document.body.textContent.includes(tx.quick.video.title), "Removed title is not rendered");
    for (const key of keys) {
      const button = document.querySelector('[data-quick="' + key + '"]');
      assert(button.textContent.includes(tx.quick[key].title), "Localized title for " + key);
      const before = calls.length;
      flushSync(() => button.click());
      assert(calls.length === before + 1 && calls.at(-1) === tx.quick[key].prompt, "One correct request for " + language + ":" + key + " " + JSON.stringify({ before, calls, expected: tx.quick[key].prompt }));
      assert(cards.every(x => x.disabled), "All cards locked while prompt is pending");
      button.click();
      assert(calls.length === before + 1, "No duplicate dispatch");
      release();
      await until(() => cards.every(x => !x.disabled));
    }
  }
  await i18n.changeLanguage("zh-CN");
  flushSync(() => rendererRoot.render(<Fixture key="evidence" />));
  return { retained: keys, localized: true, correctPrompts: true, duplicateGuard: true, calls: calls.length, noPaidWork: true };
};
` },
    outfile: join(temp, "renderer.js"), bundle: true, platform: "browser", format: "esm", jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"', "import.meta.env.DEV": "false" },
    alias: { "@pi-desktop/i18n": join(root, "packages/i18n/src"), ...Object.fromEntries(["react", "react-dom", "i18next", "react-i18next"].map(name => [name, join(root, "apps/desktop/node_modules", name)])) },
    plugins: [{ name: "vite-url-assets", setup(plugin) {
      plugin.onResolve({ filter: /\?url$/ }, args => ({ path: args.path, namespace: "fixture-url" }));
      plugin.onLoad({ filter: /.*/, namespace: "fixture-url" }, () => ({ contents: 'export default "unused.js"', loader: "js" }));
    } }], loader: { ".png": "dataurl" }, nodePaths: [join(root, "apps/desktop/node_modules")],
  });
  const assets = join(root, "apps/desktop/out/renderer/assets");
  const css = (await readdir(assets)).find(name => /^index-.*\.css$/.test(name));
  assert.ok(css, "Build Desktop before the shortcut test");
  await writeFile(join(temp, "global.css"), await readFile(join(assets, css)));
  await writeFile(join(temp, "index.html"), '<!doctype html><html data-theme="dark"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="global.css"><link rel="stylesheet" href="renderer.css"><style>html,body{margin:0;min-height:100%;background:var(--ds-bg-primary);color:var(--ds-text-primary)}#root{box-sizing:border-box;padding:24px;width:100%;min-height:100vh}</style><div id="root"></div><script type="module" src="renderer.js"></script></html>');
  await writeFile(join(temp, "main.cjs"), `
const { app, BrowserWindow } = require("electron"), path = require("node:path"), fs = require("node:fs");
app.setPath("userData", path.join(__dirname, "profile"));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: process.platform === "linux", width: 1280, height: 800, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  const errors = []; win.webContents.on("console-message", e => { if (e.level === "error") errors.push(e.message); });
  win.webContents.session.webRequest.onBeforeRequest({ urls: ["http://*/*", "https://*/*"] }, (_, done) => done({ cancel: true }));
  try {
    await win.loadFile(path.join(__dirname, "index.html"));
    const result = await win.webContents.executeJavaScript("window.shortcutProbe()");
    win.webContents.debugger.attach("1.3");
    for (const width of [1280, 390]) {
      await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width, height: 800, deviceScaleFactor: 1, mobile: false });
      const state = await win.webContents.executeJavaScript('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve({ viewport: innerWidth, scroll: document.documentElement.scrollWidth, columns: getComputedStyle(document.querySelector(".autoedit-quick")).gridTemplateColumns.split(" ").length, cards: [...document.querySelectorAll("[data-quick]")].map(x => ({ key: x.dataset.quick, x: x.getBoundingClientRect().x, y: x.getBoundingClientRect().y, w: x.getBoundingClientRect().width })) }))))');
      if (state.cards.length !== 3 || state.scroll > width || state.columns !== (width > 720 ? 3 : 1)) throw Error("Shortcut layout mismatch " + JSON.stringify(state));
      if (width > 720 && !state.cards.every(x => x.y === state.cards[0].y)) throw Error("Desktop cards must share a row");
      if (width < 720 && !state.cards.every(x => x.x === state.cards[0].x)) throw Error("Narrow cards must share a column");
      const image = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png" });
      fs.writeFileSync(path.join(__dirname, "shortcuts-" + width + ".png"), Buffer.from(image.data, "base64"));
    }
    if (errors.length) throw Error(errors.join("\\n"));
    console.log("SHORTCUTS " + JSON.stringify(result)); app.exit(0);
  } catch (e) { console.error(e.stack); app.exit(1); }
});
`);
  const env = { ...process.env, HOME: join(temp, "home") }; delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(resolveElectronBinary(root).electronBinary, [join(temp, "main.cjs")], { env, stdio: ["ignore", "pipe", "pipe"] });
  let output = ""; for (const stream of [child.stdout, child.stderr]) { stream.setEncoding("utf8"); stream.on("data", chunk => { output += chunk; }); }
  const timer = setTimeout(() => child.kill("SIGKILL"), 45000);
  let code; try { code = await new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); }); } finally { clearTimeout(timer); }
  assert.equal(code, 0, output.slice(-9000));
  assert.match(output, /SHORTCUTS .*"calls":6/);
  console.log("Three-shortcut CDP evidence: " + temp);
});
