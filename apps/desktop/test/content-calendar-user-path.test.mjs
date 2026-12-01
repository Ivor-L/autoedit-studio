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

test("calendar: drag, revisions, recovery, AI review, production consent and account user paths", { timeout: 90000 }, async () => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "content-calendar-ui-"));
  await mkdir(join(temp, "home"));
  await build({
    stdin: { contents: await readFile(join(root, "scripts/e2e/content-calendar.tsx"), "utf8"), resolveDir: join(root, "scripts/e2e"), sourcefile: "content-calendar.tsx", loader: "tsx" },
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
  win.webContents.session.webRequest.onBeforeRequest({ urls: ["http://*/*", "https://*/*"] }, (_details, callback) => callback({ cancel: true }));
  win.webContents.on("console-message", (event) => { console.error(event.message); if (event.level === "error") errors.push(event.message); });
  try {
    await win.loadFile(path.join(__dirname, "index.html"));
    const result = await win.webContents.executeJavaScript("window.calendarProbe()");
    const dragScopes = await win.webContents.executeJavaScript("window.calendarDragScopeProbe()");
    if (dragScopes.scenarios !== 3) throw new Error("Calendar drag scope checks incomplete");
    const lifecycle = await win.webContents.executeJavaScript("window.calendarLifecycleProbe()");
    if (lifecycle.scenarios !== 3) throw new Error("Calendar lifecycle checks incomplete");
    win.webContents.debugger.attach("1.3");
    await win.webContents.debugger.sendCommand("Emulation.setFocusEmulationEnabled", { enabled: true });
    await win.webContents.debugger.sendCommand("Runtime.enable");
    win.webContents.debugger.on("message", (_event, method, params) => { if (method === "Runtime.exceptionThrown") errors.push(JSON.stringify(params.exceptionDetails)); });
    const native = await win.webContents.executeJavaScript("window.calendarNativeDragSetup()");
    let intercepted;
    const captureDrag = (_event, method, params) => { if (method === "Input.dragIntercepted") intercepted = params.data; };
    win.webContents.debugger.on("message", captureDrag);
    await win.webContents.debugger.sendCommand("Input.setInterceptDrags", { enabled: true });
    const nativeDrag = async targetSelector => {
      intercepted = undefined;
      const stateBefore = await win.webContents.executeJavaScript("window.calendarNativeDragResult()");
      const points = await win.webContents.executeJavaScript('(() => { const source = document.querySelector("[data-calendar-item]"), target = document.querySelector(' + JSON.stringify(targetSelector) + '); if (!source || !target) return { missing: true, source: !!source, target: !!target, dates: [...document.querySelectorAll("[data-calendar-date]")].map(node => node.dataset.calendarDate) }; const a = source.getBoundingClientRect(), b = target.getBoundingClientRect(); return { x: a.left + a.width / 2, y: a.top + Math.min(a.height / 2, 25), tx: b.left + b.width / 2, ty: b.top + 25 }; })()');
      if (points.missing) throw Error("Missing native drag geometry: " + JSON.stringify({ points, stateBefore, targetSelector }));
      await win.webContents.debugger.sendCommand("Input.dispatchMouseEvent", { type: "mouseMoved", x: points.x, y: points.y });
      await win.webContents.debugger.sendCommand("Input.dispatchMouseEvent", { type: "mousePressed", button: "left", buttons: 1, clickCount: 1, x: points.x, y: points.y });
      for (let step = 1; step <= 5; step++) await win.webContents.debugger.sendCommand("Input.dispatchMouseEvent", { type: "mouseMoved", button: "left", buttons: 1, x: points.x + step * 5, y: points.y + step * 3 });
      const deadline = Date.now() + 4000;
      while (!intercepted && Date.now() < deadline) await new Promise(resolve => setImmediate(resolve));
      if (!intercepted) throw new Error("Native calendar drag was not intercepted");
      for (const type of ["dragEnter", "dragOver", "drop"]) await win.webContents.debugger.sendCommand("Input.dispatchDragEvent", { type, x: points.tx, y: points.ty, data: intercepted });

    };
    await nativeDrag('[data-calendar-date="' + native.targetDate + '"]');
    await win.webContents.executeJavaScript('new Promise((resolve, reject) => { const end = Date.now() + 5000; const check = () => { const node = document.querySelector(' + JSON.stringify('[data-calendar-date="' + native.targetDate + '"] [data-calendar-item]') + '); if (node) resolve(); else if (Date.now() > end) reject(Error("Native date move failed")); else requestAnimationFrame(check); }; check(); })');
    await win.webContents.executeJavaScript('new Promise((resolve, reject) => { const deadline = Date.now() + 5000; const ready = () => { const card = document.querySelector("[data-calendar-item]"); if (card?.getAttribute("draggable") === "true" && !document.querySelector("[data-action=add-calendar-entry]").disabled) requestAnimationFrame(() => requestAnimationFrame(resolve)); else if (Date.now() >= deadline) reject(Error("Native moved card readiness timed out")); else requestAnimationFrame(ready); }; ready(); })');
    const beforeNativeCancel = await win.webContents.executeJavaScript("window.calendarNativeDragResult()");
    if (beforeNativeCancel.entries[0].date !== native.targetDate) throw new Error("Native drag did not change the date");
    await nativeDrag(native.outside);
    await win.webContents.executeJavaScript('new Promise((resolve, reject) => { const end = Date.now() + 5000; const check = () => { if (!document.querySelector("[data-calendar-item]")) resolve(); else if (Date.now() > end) reject(Error("Native outside cancellation failed")); else requestAnimationFrame(check); }; check(); })');
    const afterNativeCancel = await win.webContents.executeJavaScript("window.calendarNativeDragResult()");
    if (afterNativeCancel.entries.length || afterNativeCancel.deletes !== beforeNativeCancel.deletes + 1) throw new Error("Native drag cancellation duplicated or lost");
    await win.webContents.debugger.sendCommand("Input.setInterceptDrags", { enabled: false });
    win.webContents.debugger.off("message", captureDrag);
    await win.webContents.executeJavaScript("window.calendarRestoreScreenshots()");
    for (const mode of ["default", "worker-off", "zh", "editor", "editor-zh", "estimate", "estimate-zh", "production", "production-zh"]) {
      await win.webContents.executeJavaScript("window.calendarScreenshot(" + JSON.stringify(mode) + ")");
      for (const width of [1280, 390]) {
        await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width, height: 1000, deviceScaleFactor: 1, mobile: false });
        if (mode.startsWith("estimate") || mode.startsWith("production")) await win.webContents.executeJavaScript('document.querySelector("[data-calendar-preview]")?.scrollIntoView({ block: "center" })');
        const metrics = await win.webContents.executeJavaScript('({ width: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth, panels: document.querySelectorAll("[data-calendar-workspace]").length, dialogOverflow: Array.from(document.querySelectorAll("[data-calendar-editor], .cf-calendar-quote")).some((element) => element.scrollWidth > element.clientWidth) })');
        if (metrics.scroll > metrics.width || metrics.panels !== 1 || metrics.dialogOverflow) throw new Error("Calendar layout overflow: " + JSON.stringify(metrics));
        const actions = await win.webContents.executeJavaScript('(() => { const nodes = [...document.querySelectorAll(".cf-calendar-actions > button")]; return { count: nodes.length, tops: nodes.map(node => node.getBoundingClientRect().top), right: Math.max(...nodes.map(node => node.getBoundingClientRect().right)), width: innerWidth, refresh: !!document.querySelector("[data-action=refresh-calendar]") }; })()');
        if (actions.count !== 2 || actions.refresh || Math.max(...actions.tops) - Math.min(...actions.tops) > 1 || actions.right > actions.width) throw new Error("Horizontal calendar actions: " + JSON.stringify(actions));
        if (mode.startsWith("editor")) {
          await win.webContents.debugger.sendCommand("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
          await win.webContents.debugger.sendCommand("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
          await win.webContents.executeJavaScript('document.querySelector("#calendar-avatar-avatar-b").focus()');
          const keyboard = await win.webContents.executeJavaScript('({ focus: document.activeElement.matches(":focus-visible"), outline: getComputedStyle(document.activeElement).outlineWidth, images: [...document.querySelectorAll(".cf-calendar-avatar-thumb img")].filter(node => node.naturalWidth > 0).length })');
          if (!keyboard.focus || keyboard.outline !== "2px" || keyboard.images < 2) throw new Error("Avatar keyboard/image verification: " + JSON.stringify(keyboard));
          await win.webContents.debugger.sendCommand("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\\r", unmodifiedText: "\\r" });
          await win.webContents.debugger.sendCommand("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
          const selected = await win.webContents.executeJavaScript('document.querySelector("#calendar-avatar-avatar-b").getAttribute("aria-checked")');
          if (selected !== "true") throw new Error("Avatar keyboard selection did not update");
        }
        const screenshot = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
        fs.writeFileSync(path.join(__dirname, "calendar-" + mode + "-" + width + ".png"), Buffer.from(screenshot.data, "base64"));
        if (["default", "zh"].includes(mode)) {
          const pool = await win.webContents.executeJavaScript('(() => { const node = document.querySelector(".cf-calendar-ideas"); node.scrollIntoView({ block: "start" }); const r = node.getBoundingClientRect(); return { left: r.left, right: r.right, width: innerWidth, buttons: node.querySelectorAll(".cf-calendar-idea button").length, selectedAdd: !!document.querySelector("[data-action=add-selected-calendar]") }; })()');
          if (pool.left < 0 || pool.right > pool.width || pool.buttons || pool.selectedAdd) throw new Error("Project pool layout or removed controls: " + JSON.stringify(pool));
          const picture = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
          fs.writeFileSync(path.join(__dirname, "project-pool-" + mode + "-" + width + ".png"), Buffer.from(picture.data, "base64"));
        }
      }
    }
    await win.webContents.executeJavaScript('window.calendarScreenshot("zh")');
    for (const theme of ["dark", "light"]) for (const width of [1280, 390]) {
      await win.webContents.executeJavaScript('document.documentElement.dataset.theme = ' + JSON.stringify(theme));
      await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width, height: 1000, deviceScaleFactor: 1, mobile: false });
      const quiet = await win.webContents.executeJavaScript('(() => { const planned = [...document.querySelectorAll(".cf-calendar-event.is-planned")], candidates = [...document.querySelectorAll(".cf-calendar-idea")]; return { planned: planned.length, candidates: candidates.length, eventsClean: planned.every(node => [...node.children].every(child => child.matches("time,strong,.cf-calendar-auto-mark"))), candidatesClean: candidates.every(node => node.children.length === 1 && node.firstElementChild.tagName === "STRONG"), overflow: document.documentElement.scrollWidth > innerWidth }; })()');
      if (!quiet.planned || !quiet.candidates || !quiet.eventsClean || !quiet.candidatesClean || quiet.overflow) throw new Error("Quiet calendar cards: " + JSON.stringify(quiet));
      await win.webContents.executeJavaScript('document.querySelector("[data-calendar-item]").scrollIntoView({ block: "center" })');
      let picture = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png" });
      fs.writeFileSync(path.join(__dirname, "quiet-events-" + theme + "-" + width + ".png"), Buffer.from(picture.data, "base64"));
      await win.webContents.executeJavaScript('document.querySelector(".cf-calendar-ideas").scrollIntoView({ block: "start" })');
      picture = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png" });
      fs.writeFileSync(path.join(__dirname, "quiet-candidates-" + theme + "-" + width + ".png"), Buffer.from(picture.data, "base64"));
    }
    for (const theme of ["dark", "light"]) for (const width of [1280, 390]) {
      await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width, height: 1000, deviceScaleFactor: 1, mobile: false });
      await win.webContents.executeJavaScript('document.documentElement.dataset.theme = ' + JSON.stringify(theme));
      await win.webContents.executeJavaScript('window.calendarScreenshot("editor-zh")');
      const footer = await win.webContents.executeJavaScript('(() => { const remove = document.querySelector("[data-action=remove-calendar-entry]"), close = document.querySelector("[data-action=close-calendar-editor]"), save = document.querySelector("[data-action=save-calendar-entry]"), foot = remove.closest(".autoedit-dialog-foot"), token = document.createElement("span"); token.style.color = "var(--ds-error)"; document.body.append(token); const expected = getComputedStyle(token).color; token.remove(); const r = remove.getBoundingClientRect(), c = close.getBoundingClientRect(), s = save.getBoundingClientRect(), f = foot.getBoundingClientRect(); return { color: getComputedStyle(remove).color, expected, background: getComputedStyle(remove).backgroundColor, allInside: r.left >= f.left && r.right <= f.right && c.left >= f.left && s.right <= f.right, separated: r.top < c.top || r.right <= c.left, rawTime: !!document.querySelector("[data-calendar-production-details]"), noSidebarForm: !document.querySelector(".cf-calendar-new-idea") }; })()');
      if (footer.color !== footer.expected || footer.background !== "rgba(0, 0, 0, 0)" || !footer.allInside || !footer.separated || !footer.rawTime || !footer.noSidebarForm) throw new Error("Calendar footer style: " + JSON.stringify(footer));
      await win.webContents.debugger.sendCommand("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
      await win.webContents.debugger.sendCommand("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
      await win.webContents.executeJavaScript('document.querySelector("[data-action=remove-calendar-entry]").focus()');
      await win.webContents.debugger.sendCommand("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\\r", unmodifiedText: "\\r" });
      await win.webContents.debugger.sendCommand("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
      const armed = await win.webContents.executeJavaScript('document.querySelector("[data-action=remove-calendar-entry]").textContent.includes("确认取消排期") && document.querySelector("[data-action=remove-calendar-entry]").matches(":focus-visible")');
      if (!armed) throw new Error("Red cancellation keyboard confirmation unavailable");
      const picture = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png" });
      fs.writeFileSync(path.join(__dirname, "editor-footer-" + theme + "-" + width + ".png"), Buffer.from(picture.data, "base64"));
    }
    win.webContents.debugger.detach();
    if (errors.length) throw new Error("Renderer console errors: " + errors.join("\\n"));
    console.log("CALENDAR_PROBE " + JSON.stringify(result)); app.exit(0);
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
  const line = output.split(/\r?\n/).find((entry) => entry.startsWith("CALENDAR_PROBE "));
  assert.ok(line, output.slice(-12000));
  const result = JSON.parse(line.slice("CALENDAR_PROBE ".length));
  assert.equal(result.scenarios, 16);
  assert.equal(result.noRealNetwork, true);
  assert.equal(result.productionCalls, 2);
  console.log("Calendar UI artifacts: " + temp);
});

