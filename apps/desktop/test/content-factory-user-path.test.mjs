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
    loader: { ".png": "dataurl", ".woff2": "dataurl", ".woff": "dataurl", ".ttf": "dataurl" },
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
  const errors = [];
  win.webContents.on("console-message", (event) => { console.error(event.message); if (event.level === "error") errors.push(event.message); });
  try {
    await win.loadFile(path.join(__dirname, "index.html"));
    const result = await win.webContents.executeJavaScript("window.uiProbe()");
    for (const page of ${JSON.stringify(PAGES)}) {
      await win.webContents.executeJavaScript("window.setFactoryPage(" + JSON.stringify(page) + ")");
      await win.webContents.executeJavaScript("new Promise((resolve) => setTimeout(resolve, 300))");
      fs.writeFileSync(path.join(__dirname, page + ".png"), (await win.webContents.capturePage()).toPNG());
    }
    await win.webContents.executeJavaScript('window.setFactoryPage("radar")');
    win.webContents.debugger.attach("1.3");
    await win.webContents.debugger.sendCommand("Emulation.setFocusEmulationEnabled", { enabled: true });
    for (const width of [1280, 390]) {
      await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width, height: 850, deviceScaleFactor: 1, mobile: false });
      const layout = await win.webContents.executeJavaScript('({ width: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth, heights: [...document.querySelectorAll(".cf-radar-keyword")].map(node => node.getBoundingClientRect().height), icons: document.querySelectorAll(".cf-radar-keyword-open svg").length })');
      if (layout.scroll > layout.width || !layout.heights.length || layout.heights.some(height => height > 48) || layout.icons) throw new Error("Keyword chip layout: " + JSON.stringify(layout));
      const radarHead = await win.webContents.executeJavaScript('(() => { const head = document.querySelector(".cf-radar-head"), actions = head.querySelector(".cf-radar-actions"); return { title: Boolean(head.querySelector("h2")), meta: Boolean(head.querySelector(".cf-meta")), buttons: actions.querySelectorAll("button").length, direction: getComputedStyle(actions).flexDirection }; })()');
      if (radarHead.title || radarHead.meta || radarHead.buttons !== 3 || radarHead.direction !== "row") throw new Error("Radar header must contain only collection actions: " + JSON.stringify(radarHead));
      await win.webContents.executeJavaScript('window.setFactoryPage("radar-add")');
      const addKind = await win.webContents.executeJavaScript('(() => { const segment = document.querySelector(".cf-radar-add-kind"), parent = segment.parentElement; return { width: segment.getBoundingClientRect().width, parent: parent.getBoundingClientRect().width }; })()');
      if (width === 1280 && addKind.width >= addKind.parent * .8) throw new Error("Add-kind switch must hug its labels: " + JSON.stringify(addKind));
      const compactShot = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
      fs.writeFileSync(path.join(__dirname, "radar-compact-kind-" + width + ".png"), Buffer.from(compactShot.data, "base64"));
      await win.webContents.executeJavaScript('(() => { const option = [...document.querySelectorAll(".cf-radar-add-kind button")].find(button => button.textContent.includes("账号")); option.click(); })()');
      const profileForm = await win.webContents.executeJavaScript('new Promise(resolve => requestAnimationFrame(() => { const form = document.querySelector("[data-creator-homepage-only]"), root = document.documentElement; resolve({ fields: form.querySelectorAll("input").length, selectors: form.querySelectorAll("select").length, label: form.innerText, width: root.clientWidth, scroll: root.scrollWidth }); }))');
      if (profileForm.fields !== 1 || profileForm.selectors || profileForm.scroll > profileForm.width) throw new Error("Creator follow needs only one homepage field: " + JSON.stringify(profileForm));
      const profileShot = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
      fs.writeFileSync(path.join(__dirname, "radar-profile-only-" + width + ".png"), Buffer.from(profileShot.data, "base64"));
      await win.webContents.executeJavaScript('window.setFactoryPage("radar")');
      const image = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
      fs.writeFileSync(path.join(__dirname, "radar-keywords-" + width + ".png"), Buffer.from(image.data, "base64"));
    }
    for (const width of [1280, 390]) {
      await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width, height: 850, deviceScaleFactor: 1, mobile: false });
      await win.webContents.executeJavaScript('window.setFactoryPage("idea-detail")');
      const back = await win.webContents.executeJavaScript('(() => { const node = document.querySelector("[data-action=idea-back]"), route = node.closest(".route-scroll"); route.scrollTop = 650; const rect = node.getBoundingClientRect(), frame = route.getBoundingClientRect(); return { text: node.innerText, visible: rect.top >= frame.top - 1 && rect.bottom <= frame.bottom, width: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth }; })()');
      if (!back.visible || back.scroll > back.width) throw new Error("Detail return must remain visible: " + JSON.stringify(back));
      const image = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
      fs.writeFileSync(path.join(__dirname, "source-detail-back-" + width + ".png"), Buffer.from(image.data, "base64"));
      await win.webContents.executeJavaScript('window.setFactoryPage("radar")');
      const list = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
      fs.writeFileSync(path.join(__dirname, "source-metadata-" + width + ".png"), Buffer.from(list.data, "base64"));
    }
    for (const width of [1280, 1024, 390]) {
      await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width, height: 1000, deviceScaleFactor: 1, mobile: false });
      await win.webContents.executeJavaScript('window.setFactoryPage("composer-focus")');
      const focus = await win.webContents.executeJavaScript('(() => { const input = document.querySelector(".cf-composer-input"); input.focus(); return { shadow: getComputedStyle(input).boxShadow, innerBorder: getComputedStyle(input).borderTopWidth, outerBorder: getComputedStyle(input.parentElement).borderTopWidth }; })()');
      if (focus.shadow !== "none" || focus.innerBorder !== "0px" || focus.outerBorder !== "1px") throw new Error("Duplicate composer focus: " + JSON.stringify(focus));
      let image = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
      fs.writeFileSync(path.join(__dirname, "composer-focus-" + width + ".png"), Buffer.from(image.data, "base64"));
      await win.webContents.executeJavaScript('window.setFactoryPage("script-options")');
      const options = await win.webContents.executeJavaScript('({ bodyEditor: !!document.querySelector("[data-ai-script-editor] textarea[aria-label=正文]"), options: document.querySelectorAll("[data-script-version]").length, selected: document.querySelectorAll("[data-script-version][aria-pressed=true]").length, width: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth })');
      if (options.bodyEditor || options.options !== 2 || options.selected !== 1 || options.scroll > options.width) throw new Error("Script options layout: " + JSON.stringify(options));
      const vertical = await win.webContents.executeJavaScript('(() => { const step = document.querySelector("[data-step=script]"), next = document.querySelector("[data-step=presenter]"), choices = document.querySelector("[data-script-options]"), settings = document.querySelector("[data-script-step=choose] .cf-script-request"); const s = step.getBoundingClientRect(), n = next.getBoundingClientRect(), c = choices.getBoundingClientRect(), f = settings.getBoundingClientRect(); return { stepBottom: s.bottom, nextTop: n.top, choicesBottom: c.bottom, settingsBottom: f.bottom, choicesTop: c.top }; })()');
      if (width <= 1100 && (vertical.stepBottom > vertical.nextTop || vertical.choicesBottom > vertical.stepBottom || vertical.settingsBottom > vertical.choicesTop)) throw new Error("Script options must not overlap other steps: " + JSON.stringify(vertical));
      image = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
      fs.writeFileSync(path.join(__dirname, "script-options-" + width + ".png"), Buffer.from(image.data, "base64"));
      await win.webContents.executeJavaScript('window.setFactoryPage("radar-settings")');
      image = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
      fs.writeFileSync(path.join(__dirname, "platform-selection-" + width + ".png"), Buffer.from(image.data, "base64"));
      await win.webContents.executeJavaScript('window.setFactoryPage("quiet-summary")');
      const summary = await win.webContents.executeJavaScript('(() => { const node = document.querySelector("[data-creation-reference] .cf-idea-summary"); return { titleCopies: node.textContent.split("AI真的可以剪视频吗").length - 1, snippet: !!node.querySelector(".cf-snippet"), typeLabel: node.textContent.includes("文本"), width: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth }; })()');
      if (summary.titleCopies !== 1 || summary.snippet || summary.typeLabel || summary.scroll > summary.width) throw new Error("Redundant inspiration summary: " + JSON.stringify(summary));
      image = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
      fs.writeFileSync(path.join(__dirname, "quiet-summary-" + width + ".png"), Buffer.from(image.data, "base64"));
    }
    for (const theme of ["dark", "light"]) {
      await win.webContents.executeJavaScript('document.documentElement.dataset.theme = ' + JSON.stringify(theme));
      for (const width of [1280, 1024, 390]) {
        await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width, height: 1000, deviceScaleFactor: 1, mobile: false });
        const ideaBar = await win.webContents.executeJavaScript('window.ideaComposerLayoutProbe(' + JSON.stringify(theme) + ')');
        if (!ideaBar.height || !ideaBar.font) throw Error("Idea composer probe incomplete");
        const ideaShot = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
        fs.writeFileSync(path.join(__dirname, "idea-bar-" + theme + "-" + width + ".png"), Buffer.from(ideaShot.data, "base64"));
        await win.webContents.executeJavaScript('window.projectAuthoringLayoutProbe(' + JSON.stringify(theme) + ')');
        let authoringShot = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
        fs.writeFileSync(path.join(__dirname, "authoring-focus-" + theme + "-" + width + ".png"), Buffer.from(authoringShot.data, "base64"));
        await win.webContents.executeJavaScript('window.setFactoryPage("script-options")');
        authoringShot = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
        fs.writeFileSync(path.join(__dirname, "authoring-results-" + theme + "-" + width + ".png"), Buffer.from(authoringShot.data, "base64"));
        const count = await win.webContents.executeJavaScript('window.selectionProbe()');
        if (count < 15) throw new Error("Selection coverage too small: " + count);
        const metrics = await win.webContents.executeJavaScript('({ width: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth })');
        if (metrics.scroll > metrics.width) throw new Error("Selection overflow: " + JSON.stringify(metrics));
        await win.webContents.executeJavaScript('document.activeElement?.blur()');
        await win.webContents.debugger.sendCommand("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
        await win.webContents.debugger.sendCommand("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
        await win.webContents.executeJavaScript('document.querySelector(".cf-workspace-tabs button:nth-child(2)").focus()');
        const focus = await win.webContents.executeJavaScript('({ visible: document.activeElement.matches(":focus-visible"), outline: getComputedStyle(document.activeElement).outlineStyle, width: getComputedStyle(document.activeElement).outlineWidth })');
        if (!focus.visible || focus.outline !== "solid" || focus.width !== "2px") throw new Error("Keyboard focus: " + JSON.stringify(focus));
        await win.webContents.debugger.sendCommand("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\\r", unmodifiedText: "\\r" });
        await win.webContents.debugger.sendCommand("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
        const selected = await win.webContents.executeJavaScript('document.activeElement.getAttribute("aria-selected")');
        if (selected !== "true") throw new Error("Keyboard activation did not select tab");
        await win.webContents.debugger.sendCommand("Input.dispatchMouseEvent", { type: "mouseMoved", x: 0, y: 0 });
        await win.webContents.executeJavaScript('window.selectionPaintProbe()');
        const clipped = await win.webContents.executeJavaScript('[...document.querySelectorAll(".settings-segment-contrast")].filter(node => { const r = node.getBoundingClientRect(); return r.width > 0 && (r.left < 0 || r.right > innerWidth); }).length');
        if (clipped) throw new Error("Selection control clipped at " + width);
        const image = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
        fs.writeFileSync(path.join(__dirname, "selection-" + theme + "-" + width + ".png"), Buffer.from(image.data, "base64"));
      }
    }
    win.webContents.debugger.detach();
    if (errors.length) throw new Error("Renderer console errors: " + errors.join("\\n"));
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
    presenterBody: { avatarId: "a1", script: "大家好，今天讲讲口播开头怎么写。\n\n先讲一个真实的问题。", language: "zh-CN", voiceUrl: null, keyed: true },
    oldEngine: true,
    loginHint: true,
  });
  console.log("Content factory UI artifacts: " + temp);
});
