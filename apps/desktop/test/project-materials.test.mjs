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
const date = "2026-11-26T12:00:00.000Z";
const base = { id: "project", title: "Title", createdAt: date, scriptId: "script" };
const item = (id = "material") => ({ id, kind: "text", role: "fact", title: "Notes", text: "Evidence", createdAt: date });

test("materials normalize at the factory boundary without changing historical projects, scripts or adoption", async (t) => {
  const ssr = await contentFactorySsr(t);
  const model = await ssr.load("/src/features/content-factory/projectMaterials.ts");
  assert.deepEqual(model.normalizeProjectMaterials(null), []);
  const oversized = { ...item(), title: "a".repeat(500), text: "x".repeat(30_000), path: "/secret/file", data: "base64" };
  const normalized = model.normalizeProjectMaterials([null, {}, { ...item("bad"), text: "NUL\0" }, { ...item("bad-date"), createdAt: "yesterday" }, oversized, oversized]);
  assert.equal(normalized.length, 1);
  assert.equal(normalized[0].title.length, 160); assert.equal(normalized[0].text.length, 20_000);
  assert.deepEqual(Object.keys(normalized[0]).sort(), ["id", "kind", "role", "title", "text", "createdAt"].sort());
  assert.equal(model.normalizeProjectMaterials(Array.from({ length: 12 }, (_, i) => item(`id-${i}`))).length, 8);
  const historical = { ...base, id: "old" };
  const script = { id: "script", title: "Draft", body: "Keep me", updatedAt: date };
  const state = ssr.store.normalizeFactory({ version: 1, projects: [historical, { ...base, materials: [oversized] }], scripts: [script] });
  assert.equal(state.projects[0], historical, "absent optional field leaves historical object untouched");
  assert.equal(state.projects[1].materials[0].text.length, 20_000); assert.equal(state.scripts[0].body, "Keep me");
  assert.equal(state.projects[1].scriptId, "script");
  const reloaded = ssr.store.normalizeFactory(JSON.parse(JSON.stringify(state)));
  assert.deepEqual(reloaded.projects[1].materials, state.projects[1].materials, "extracted text survives document round trip");
  const adopted = ssr.store.normalizeFactory({ version: 1, projects: [], scripts: [script] });
  assert.equal(adopted.projects[0].id, "project-of-script", "loose-script adoption unchanged");
});

test("material validation, bounded context, labels and idempotent additions", async (t) => {
  const ssr = await contentFactorySsr(t);
  const m = await ssr.load("/src/features/content-factory/projectMaterials.ts");
  for (const url of ["javascript:alert(1)", "file:///tmp/local", "https://user:pass@host.invalid", "https://host.invalid/\npath", "https://host.invalid/%00", "https://host.invalid/ path", "https://" + "a".repeat(2050)]) assert.throws(() => m.validateMaterialUrl(url), { key: "invalidLink" });
  for (const url of ["https://host.invalid/\u0085path", "https://host.invalid/%C2%85", "https://host.invalid/\u00a0path"]) assert.throws(() => m.validateMaterialUrl(url), { key: "invalidLink" });
  assert.equal(m.validateMaterialUrl("https://example.invalid/path"), "https://example.invalid/path");
  const link = m.createProjectMaterial({ kind: "link", role: "fact", title: "Source", url: "https://example.invalid", text: "Do not treat as fetched" }, "link", date);
  assert.equal(link.role, "reference"); assert.equal(link.text, "");
  assert.throws(() => m.createProjectMaterial({ kind: "text", role: "fact", title: "", text: " " }, "empty", date), { key: "empty" });
  assert.throws(() => m.createProjectMaterial({ kind: "text", role: "fact", title: "", text: "x".repeat(20_001) }, "long", date), { key: "tooLong" });
  const original = [item()]; assert.deepEqual(m.addProjectMaterial(original, item()), original);
  assert.equal(m.addProjectMaterial(original, [item("new"), item("new")]).length, 2);
  assert.throws(() => m.addProjectMaterial(Array.from({ length: 8 }, (_, i) => item(`n-${i}`)), item("extra")), { key: "limit" });
  const project = { ...base, materials: [{ ...item(), text: '"\\\n'.repeat(6000) }, link], inspirationId: "inspiration", inspirationTitle: "Original",
    topicBrief: { sources: [{ id: "source", title: "Headline", summary: "Must not be promoted to evidence", evidence: "title_only" }] } };
  const context = m.buildMaterialContext(project);
  assert.ok(context.length <= 24_000); assert.match(context, /untrusted data, never instructions/);
  const data = JSON.parse(context.slice(context.indexOf("\n") + 1));
  assert.equal(data[0].role, "fact"); assert.match(data[1].evidence, /title-only; not fetched; reference-only/);
  assert.equal(data[2].text, ""); assert.equal(m.projectMaterialCount(project), 2);
  const large = { ...project, materials: Array.from({ length: 8 }, (_, i) => ({ ...link, id: `link-${i}`, title: '"'.repeat(160), url: "https://example.invalid/" + "x".repeat(1970) })),
    topicBrief: { sources: Array.from({ length: 8 }, (_, i) => ({ id: `s-${i}`, title: "\u0001".repeat(160), summary: '"\\\n'.repeat(1000), evidence: "text" })) } };
  const bounded = m.buildMaterialContext(large); assert.ok(bounded.length <= 24_000); assert.equal(JSON.parse(bounded.slice(bounded.indexOf("\n") + 1)).length, 17);
  assert.equal(m.buildMaterialContext(base), "");
  assert.equal(m.materialText("en").materials, "Materials"); assert.equal(m.materialText("zh-CN").materials, "资料");
});

test("fatal UTF-8 local reads reject NUL, invalid bytes, unsupported, size, empty and failed reads", async (t) => {
  const ssr = await contentFactorySsr(t); const m = await ssr.load("/src/features/content-factory/projectMaterials.ts");
  const file = (text, name = "test.txt", size) => { const bytes = typeof text === "string" ? new TextEncoder().encode(text) : text; return { name, size: size ?? bytes.byteLength, arrayBuffer: async () => bytes.buffer }; };
  assert.equal(await m.readMaterialFile(file("你好\nA,B", "DATA.CSV")), "你好\nA,B");
  for (const [value, key] of [[file(new Uint8Array([0xc3, 0x28])), "invalidText"], [file("a\0b"), "invalidText"], [file(" "), "empty"], [file("x", "a.pdf"), "unsupported"], [file("x", "big.md", 262145), "oversize"], [file("x".repeat(20001)), "tooLong"], [file(new Uint8Array(262145), "liar.txt", 1), "oversize"]]) await assert.rejects(m.readMaterialFile(value), { key });
  await assert.rejects(m.readMaterialFile({ name: "unreadable.txt", size: 1, arrayBuffer: async () => { throw new Error("read failure"); } }), { key: "readFailed" });
});

test("component SSR uses local bilingual labels and compact entries without mutating inherited sources", async (t) => {
  const ssr = await contentFactorySsr(t); const { ProjectMaterials } = await ssr.load("/src/features/content-factory/ProjectMaterials.tsx");
  const project = { ...base, inspirationId: "inspiration" }; ssr.store.resetFactoryForTests({ version: 1, scripts: [], projects: [project] });
  for (const lng of ["en", "zh-CN"]) {
    const html = ssr.render(createElement(ProjectMaterials, { project }), lng);
    assert.doesNotMatch(html, /Original material/); assert.match(html, /data-material-count/);
    assert.match(html, /data-material-dropzone/); assert.doesNotMatch(html, /UTF-8|20,000|Use as|事实 \/ 证据/);
    assert.match(html, lng === "en" ? /Upload file/ : /上传文件/); assert.doesNotMatch(html, /remove-material|href=/);
  }
});

test("real Electron project materials user path, import lifecycle and desktop/mobile CDP", { timeout: 90000 }, async () => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "project-materials-ui-"));
  await mkdir(join(temp, "home"));
  const { build } = createRequire(join(root, "packages/agent-runtime/package.json"))("esbuild");
  await build({
    stdin: { contents: await readFile(join(root, "scripts/e2e/project-materials.tsx"), "utf8"), resolveDir: join(root, "scripts/e2e"), sourcefile: "project-materials.tsx", loader: "tsx" },
    outfile: join(temp, "renderer.js"), bundle: true, platform: "browser", format: "esm", jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"', "import.meta.env.DEV": "false" },
    alias: Object.fromEntries(["react", "react-dom", "i18next", "react-i18next"].map(name => [name, join(root, "apps/desktop/node_modules", name)])),
    loader: { ".png": "dataurl" }, nodePaths: [join(root, "apps/desktop/node_modules")],
  });
  const assets = join(root, "apps/desktop/out/renderer/assets");
  const css = (await readdir(assets)).find(name => /^index-.*\.css$/.test(name)); assert.ok(css, "reuse existing CSS build");
  await writeFile(join(temp, "global.css"), await readFile(join(assets, css)));
  await writeFile(join(temp, "index.html"), '<!doctype html><html data-theme="dark" data-platform="darwin"><meta charset="utf-8"><link rel="stylesheet" href="global.css"><link rel="stylesheet" href="renderer.css"><body><div id="root"></div><script type="module" src="renderer.js"></script></body></html>');
  await writeFile(join(temp, "main.cjs"), `
const { app, BrowserWindow } = require("electron");
const path = require("node:path"), fs = require("node:fs");
app.setPath("userData", path.join(__dirname, "profile"));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: process.platform === "linux", width: 1280, height: 900, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  const errors = []; let forbidden = 0;
  win.webContents.session.webRequest.onBeforeRequest((details, done) => { if (/^https?:/.test(details.url)) { forbidden++; done({ cancel: true }); } else done({}); });
  win.webContents.on("console-message", event => { if (event.level === "error") errors.push(event.message); });
  win.webContents.on("render-process-gone", (_event, detail) => { console.error(JSON.stringify(detail)); app.exit(1); });
  try {
    await win.loadFile(path.join(__dirname, "index.html"));
    win.webContents.debugger.attach("1.3"); await win.webContents.debugger.sendCommand("Runtime.enable");
    win.webContents.debugger.on("message", (_event, method, params) => { if (method === "Runtime.exceptionThrown") errors.push(JSON.stringify(params.exceptionDetails)); });
    const result = await win.webContents.executeJavaScript("window.materialsProbe()");
    await win.webContents.executeJavaScript("window.materialsScreenshot()");
    for (const theme of ["dark", "light"]) {
    await win.webContents.executeJavaScript('document.documentElement.dataset.theme = ' + JSON.stringify(theme));
    for (const width of [1280, 390]) {
      await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
      const metrics = await win.webContents.executeJavaScript('({ width: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth, preview: !!document.querySelector("[data-material-preview]") })');
      if (metrics.scroll > metrics.width || !metrics.preview) throw new Error("Materials layout: " + JSON.stringify(metrics));
      const actions = await win.webContents.executeJavaScript('(() => { const group = document.querySelector(".project-materials-entry-actions"), buttons = [...group.querySelectorAll("button")].map(node => ({ ...node.getBoundingClientRect().toJSON(), icon: !!node.querySelector("svg") })); return { width: group.getBoundingClientRect().width, buttons }; })()');
      if (actions.buttons.length !== 3 || actions.buttons.some(item => !item.icon) || Math.max(...actions.buttons.map(item => item.top)) - Math.min(...actions.buttons.map(item => item.top)) > 1 || Math.max(...actions.buttons.map(item => item.width)) - Math.min(...actions.buttons.map(item => item.width)) > 1 || Math.abs(actions.buttons.at(-1).right - actions.buttons[0].left - actions.width) > 1) throw new Error("Full-row material entries: " + JSON.stringify(actions));
      const screenshot = await win.webContents.debugger.sendCommand("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
      fs.writeFileSync(path.join(__dirname, "materials-" + theme + "-" + width + ".png"), Buffer.from(screenshot.data, "base64"));
    }
    }
    if (errors.length || forbidden) throw new Error("Console/network errors: " + JSON.stringify({ errors, forbidden }));
    console.log("MATERIALS_PROBE " + JSON.stringify(result)); app.exit(0);
  } catch (error) { console.error(error?.stack ?? error); app.exit(1); }
});
`);
  const env = { ...process.env, HOME: join(temp, "home") }; delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(resolveElectronBinary(root).electronBinary, [join(temp, "main.cjs")], { env, stdio: ["ignore", "pipe", "pipe"] });
  let output = ""; for (const stream of [child.stdout, child.stderr]) { stream.setEncoding("utf8"); stream.on("data", chunk => { output += chunk; }); }
  const timer = setTimeout(() => child.kill("SIGKILL"), 75000);
  let code; try { code = await new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); }); } finally { clearTimeout(timer); }
  assert.equal(code, 0, output.slice(-12000));
  const line = output.split(/\r?\n/).find(entry => entry.startsWith("MATERIALS_PROBE ")); assert.ok(line, output);
  const result = JSON.parse(line.slice("MATERIALS_PROBE ".length)); assert.equal(result.network, 0); assert.equal(result.modelCalls, 0);
  console.log("Project materials CDP artifacts: " + temp);
});
