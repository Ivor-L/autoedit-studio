/** Isolated Electron user path; no live profile, engine, provider or paid calls. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdir, mkdtemp, open, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import ts from "typescript";
import { repositoryRoot, resolveElectronBinary } from "../../../scripts/e2e/boot.mjs";

const root = repositoryRoot();
const { build } = createRequire(join(root, "packages/agent-runtime/package.json"))("esbuild");
const fixture = String.raw`
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { catalogs, flattenCatalog } from "@pi-desktop/i18n";
import { serializeComposerFileReferences } from "@pi-desktop/shared";
import { useComposerDraft } from "./apps/desktop/src/features/chat/composer/hooks/useComposerDraft";
import { useComposerAttachments } from "./apps/desktop/src/features/chat/composer/hooks/useComposerAttachments";
import { readComposerDraft } from "./apps/desktop/src/lib/composer-draft-cache";
import "./apps/desktop/src/styles/ui-kit.css";
import { useAppStore } from "./apps/desktop/src/stores/app-store";
import { api } from "./apps/desktop/src/lib/api";
await i18n.use(initReactI18next).init({ lng: "en", keySeparator: false,
  resources: { en: { translation: flattenCatalog(catalogs.en) } }, interpolation: { escapeValue: false } });
const home = __HOME_MEDIA_PICKER__;
useAppStore.setState({ activeSessionId: home ? undefined : "picker-source", workspace: home ? null : { path: "/fixture/project", name: "Fixture" }, sessions: home ? [] : [{ id: "picker-source" }],
  restorePendingPlan: async () => {}, restorePendingInteractive: async () => {} });
let draft, attachments;
function Fixture() {
  const activeSessionId = useAppStore(state => state.activeSessionId);
  const sessions = useAppStore(state => state.sessions);
  draft = useComposerDraft({ variant: "docked", activeSessionId, workspacePath: home ? undefined : "/fixture/project",
    sessions, composerPrefill: null, clearComposerPrefill() {},
    t: i18n.t.bind(i18n), invalidateComposerTransforms() {}, inputBlocked: false });
  attachments = useComposerAttachments({ inputBlocked: false, activeSessionId, draftKey: draft.draftKey,
    largePasteThreshold: 10000, t: i18n.t.bind(i18n), draft });
  return <><button id="add" onClick={() => { window.pickDone = attachments.pickAndAttach(); }}>Add files</button>
    <div id="editor" ref={draft.ref} contentEditable suppressContentEditableWarning /></>;
}
flushSync(() => createRoot(document.getElementById("root")).render(<Fixture />));
function check(value, message) { if (!value) throw new Error(message); }
const frames = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
window.mediaPickerProbe = async () => {
  await frames();
  // No renderer File or ArrayBuffer participates in the picker route.
  File.prototype.arrayBuffer = () => { throw new Error("renderer media bytes read"); };
  document.getElementById("add").click();
  await window.pickDone; await frames();
  const saved = readComposerDraft("picker-source");
  check(saved?.fileReferences?.length === 3, "three ordered picker chips must be saved");
  check(useAppStore.getState().activeSessionId === "picker-source", "home selection did not materialize its owning session");
  if (home) check(useAppStore.getState().workspace === null, "home import must not invent or adopt a project");
  check(!useAppStore.getState().toasts.some(toast => toast.variant === "error"), "attachment import showed an error");
  check(saved.fileReferences.every(ref => ref.localReference && ref.size === 2147483649), "reference id and exact size lost in draft");
  check(document.getElementById("editor").textContent.includes("2 GiB"), "size chip not displayed");
  const content = serializeComposerFileReferences(saved.text, saved.fileReferences);
  check(content.includes("@"), "paths not serialized");
  // A too-large drop is rejected before arrayBuffer and explains the native picker.
  let reads = 0;
  await attachments.attachDroppedItems([{ file: { name: "huge.mp4", size: 2147483649, type: "video/mp4", arrayBuffer() { reads++; throw new Error("large drop buffered"); } }, isDirectory: false, path: "/untrusted/huge.mp4" }]);
  check(reads === 0, "large drop buffered before admission");
  check(useAppStore.getState().toasts.some(toast => toast.message.includes("Add files")), "picker guidance missing");
  const sent = await api.prompt({ sessionId: "picker-source", content, attachments: saved.fileReferences });
  return { passed: true, count: saved.fileReferences.length, sent };
};
`;

for (const home of [false, true]) test(`Add files from ${home ? "projectless home" : "local project"} sends large media without renderer buffers`, { timeout: 90_000 }, async () => {
  const temp = await realpath(await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "media-picker-electron-")));
  try {
    await mkdir(join(temp, "project"));
    for (const name of ["scene A.mp4", "scene B.mov", "music.mp3"]) {
      const file = await open(join(temp, name), "wx"); await file.truncate(2147483649); await file.close();
    }
    await build({ stdin: { contents: fixture.replace("__HOME_MEDIA_PICKER__", JSON.stringify(home)), resolveDir: root, loader: "tsx" }, outfile: join(temp, "renderer.js"),
      bundle: true, platform: "browser", format: "esm", jsx: "automatic", define: { "process.env.NODE_ENV": '"production"' },
      alias: { "@pi-desktop/i18n": join(root, "packages/i18n/src"), "@pi-desktop/shared": join(root, "packages/shared/src"),
        react: join(root, "apps/desktop/node_modules/react"), "react-dom": join(root, "apps/desktop/node_modules/react-dom"),
        i18next: join(root, "apps/desktop/node_modules/i18next"), "react-i18next": join(root, "apps/desktop/node_modules/react-i18next") },
      nodePaths: [join(root, "apps/desktop/node_modules")] });
    await build({ entryPoints: { references: join(root, "apps/desktop/electron/main/composer-file-references.ts"),
      picker: join(root, "apps/desktop/electron/main/composer-picker.ts"), prompt: join(root, "apps/desktop/electron/main/prompt-attachments.ts"),
      preload: join(root, "apps/desktop/electron/preload/index.ts") }, outdir: temp, outExtension: { ".js": ".cjs" },
      bundle: true, platform: "node", format: "cjs", external: ["electron"] });
    const source = await readFile(join(root, "apps/desktop/electron/main/ipc/workspace-ipc.ts"), "utf8");
    const tree = ts.createSourceFile("workspace.ts", source, ts.ScriptTarget.Latest, true);
    let callback;
    function visit(node) {
      if (ts.isCallExpression(node) && node.arguments[0]?.getText(tree) === "IPC.invoke.composerImportFiles") callback = node.arguments[1];
      ts.forEachChild(node, visit);
    }
    visit(tree); assert.ok(callback);
    const handler = ts.transpileModule(`(${callback.getText(tree)})`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
    await writeFile(join(temp, "index.html"), '<!doctype html><meta charset="utf-8"><div id="root"></div><script type="module" src="renderer.js"></script>');
    await writeFile(join(temp, "main.cjs"), `
const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("node:path"), fs = require("node:fs/promises"), assert = require("node:assert/strict");
const { importComposerSelection, referenceComposerFiles } = require("./references.cjs");
const { rememberComposerPickerSelection, consumeComposerPickerSelection } = require("./picker.cjs");
const { preparePromptAttachments, appendPromptFallbackPaths } = require("./prompt.cjs");
app.setPath("userData", path.join(__dirname, "profile"));
const dataDir = __dirname;
const host = { call: async (_method, input) => ({ session: input.id === "picker-source" ? ${home ? "{}" : '{ projectPath: path.join(__dirname, "project") }'} : null }) };
const ErrorCodes = { NOT_FOUND: "NOT_FOUND", INVALID_ARGUMENT: "INVALID_ARGUMENT" };
let win;
const assertMainWindowSender = event => assert.equal(event.sender.id, win.webContents.id);
const handler = ${handler.replace(/;\s*$/, "")};
const ok = data => ({ ok: true, data });
ipcMain.handle("pi-desktop/session/create", (_event, input) => {
  assert.equal(input.projectPath, undefined, "home must not create a local project");
  return ok({ session: { id: "picker-source", mode: "agent", title: "Attachment fixture", messageCount: 0, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() } });
});
ipcMain.handle("pi-desktop/composer/pickFiles", event => ok({ canceled: false, token: rememberComposerPickerSelection(["scene A.mp4", "scene B.mov", "music.mp3"].map(name => path.join(__dirname, name)), event.sender.id) }));
ipcMain.handle("pi-desktop/composer/importFiles", async (event, input) => ok(await handler(event, input)));
ipcMain.handle("pi-desktop/agent/prompt", async (event, input) => {
  assertMainWindowSender(event);
  const prepared = await preparePromptAttachments(dataDir, input.sessionId, ${home ? "undefined" : 'path.join(__dirname, "project")'}, input.attachments, false, input.content);
  const context = appendPromptFallbackPaths(input.content, prepared);
  assert.equal(prepared.length, 3);
  assert(prepared.every(item => item.message.localReference && !item.inlineData));
  assert(context.includes("2147483649 bytes"));
  for (const name of ["scene A.mp4", "scene B.mov", "music.mp3"]) assert(context.includes(path.join(__dirname, name)));
  assert.equal((await fs.readdir(path.join(__dirname, "composer-file-references"))).length, 3);
  await assert.rejects(fs.stat(path.join(__dirname, "scratch")), error => error.code === "ENOENT");
  return ok({ accepted: true });
});
app.whenReady().then(async () => {
  win = new BrowserWindow({ show: false, width: 900, height: 700, webPreferences: { preload: path.join(__dirname, "preload.cjs"), sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, offscreen: process.platform === "win32" } });
  win.webContents.session.webRequest.onBeforeRequest((details, callback) => callback({ cancel: /^https?:/.test(details.url) }));
  const errors=[];
  win.webContents.on("console-message", event => { if(event.level==="error")errors.push(event.message); });
  try {
    await win.loadFile(path.join(__dirname, "index.html"));
    const result = await win.webContents.executeJavaScript("window.mediaPickerProbe()");
    assert.equal(result.passed, true); assert.equal(result.count, 3);
    assert.deepEqual(errors,[]);
    const evidence=path.join(process.env.PI_SCRATCH_DIR ?? require("node:os").tmpdir(),"home-media-evidence");
    await fs.mkdir(evidence,{recursive:true});
    win.webContents.debugger.attach("1.3");
    for(const width of[1280,390]){
      await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride",{width,height:700,deviceScaleFactor:1,mobile:false});
      const shot=await win.webContents.debugger.sendCommand("Page.captureScreenshot",{format:"png"});
      await fs.writeFile(path.join(evidence,${JSON.stringify(home ? "home" : "project")}+"-"+width+".png"),Buffer.from(shot.data,"base64"));
    }
    win.webContents.debugger.detach();
    await fs.writeFile(path.join(evidence,${JSON.stringify(home ? "home" : "project")}+"-result.json"),JSON.stringify({...result,errors},null,2));
    console.log("MEDIA_PICKER_USER_PATH passed"); app.exit(0);
  } catch(error) { console.error(error.stack || error); app.exit(1); }
});`);
    const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
    const child = spawn(resolveElectronBinary(root).electronBinary, [join(temp, "main.cjs")], { env, stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    for (const stream of [child.stdout, child.stderr]) { stream.setEncoding("utf8"); stream.on("data", chunk => { output += chunk; }); }
    const timer = setTimeout(() => child.kill("SIGKILL"), 60_000);
    let code;
    try { code = await new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); }); }
    finally { clearTimeout(timer); }
    assert.equal(code, 0, output.slice(-8000));
    assert.match(output, /MEDIA_PICKER_USER_PATH passed/);
  } finally { await rm(temp, { recursive: true, force: true }); }
});
