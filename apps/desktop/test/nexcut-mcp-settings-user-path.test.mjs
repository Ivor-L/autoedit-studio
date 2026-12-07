import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { repositoryRoot, resolveElectronBinary } from "../../../scripts/e2e/boot.mjs";

const root = repositoryRoot();
const { build } = createRequire(join(root, "packages/agent-runtime/package.json"))("esbuild");
const fixture = String.raw`
import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { catalogs } from "@pi-desktop/i18n";
import { IPC } from "@pi-desktop/shared";
import { SystemSettings } from "../../apps/desktop/src/features/settings/pages/SystemSettings";

const flat = (value, prefix = "", out = {}) => {
  for (const [key, entry] of Object.entries(value)) {
    const next = prefix ? prefix + "." + key : key;
    if (typeof entry === "string") out[next] = entry;
    else flat(entry, next, out);
  }
  return out;
};
await i18n.use(initReactI18next).init({ lng: "en", fallbackLng: "en", keySeparator: false,
  resources: { en: { translation: flat(catalogs.en) }, "zh-CN": { translation: flat(catalogs["zh-CN"]) } },
  interpolation: { escapeValue: false } });
const text = key => i18n.t("settings.nexcutMcp." + key);
let state = { enabled: false, allowEdits: false, name: "Fixture computer", connected: false, mcpUrl: "https://fixture.invalid/mcp" };
let grants = [], calls = [], clipboard = [], tokens = [], delayed = false, release, fail = false;
Object.defineProperty(navigator, "clipboard", { configurable: true, value: { async writeText(value) { clipboard.push(value); } } });
window.piDesktop = { platform: "darwin", on: () => () => {}, async invoke(channel, ...args) {
  const input = args[0]; calls.push({ channel, input });
  if (fail && channel === IPC.invoke.nexcutMcpCreateGrant) return { ok: false, error: { code: "INTERNAL", message: "private-provider-error-secret" } };
  let data;
  switch(channel) {
    case IPC.invoke.storageGet: data = { managed: false, dataPath: "/fixture", browserPath: "/fixture", cacheBytes: 0, backupPaths: [] }; break;
    case IPC.invoke.nexcutMcpStatus: data = { ...state }; break;
    case IPC.invoke.nexcutMcpConfigure:
      state = { ...state, ...input, connected: input.enabled, deviceId: input.enabled ? "device-fixture" : undefined };
      if (!input.enabled) { state.allowEdits = false; grants = []; }
      data = { ...state }; break;
    case IPC.invoke.nexcutMcpGrants: data = grants.map(grant => ({ ...grant })); break;
    case IPC.invoke.nexcutMcpCreateGrant: {
      const grantId = "grant-" + (tokens.length + 1), token = "synthetic-one-time-" + grantId;
      tokens.push(token); grants.push({ grantId, name: input.name, allowEdits: input.allowEdits, expiresAt: "2027-03-01T00:00:00Z", revoked: false });
      if (delayed) await new Promise(resolve => { release = resolve; });
      data = { grantId, token, mcpUrl: state.mcpUrl, expiresAt: "2027-03-01T00:00:00Z" }; break;
    }
    case IPC.invoke.nexcutMcpRevokeGrant: grants.find(grant => grant.grantId === input).revoked = true; break;
    default: throw new Error("Unexpected external IPC " + channel);
  }
  return { ok: true, data };
} };
const host = createRoot(document.getElementById("root"));
function mount() { flushSync(() => host.render(React.createElement(SystemSettings, {
  settings: { theme: "light", language: "en", developerMode: false, networkProxy: { mode: "system" } },
  platform: "darwin", saveSettings: async () => { throw new Error("Connector must not write app settings"); },
}))); }
const tick = () => new Promise(requestAnimationFrame);
async function wait(predicate, message) {
  for (let n = 0; n < 120; n++) { await tick(); if (predicate()) return; }
  throw new Error(message);
}
const button = key => [...document.querySelectorAll("button")].find(node => node.textContent.trim() === text(key));
const toggle = key => document.querySelector('[role="switch"][aria-label="' + text(key) + '"]');
const input = key => document.querySelector('input[aria-label="' + text(key) + '"]');
function fill(key, value) {
  const node = input(key);
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(node, value);
  flushSync(() => node.dispatchEvent(new Event("input", { bubbles: true })));
}
async function ready() { await wait(() => button("refresh") && !button("refresh").disabled, "Settings did not settle"); }
async function click(key) { flushSync(() => button(key).click()); await ready(); }
async function flip(key) { flushSync(() => toggle(key).click()); await ready(); }
window.editingMcpProbe = async () => {
  mount(); await ready();
  const defaultOff = toggle("enabled").getAttribute("aria-checked") === "false" && toggle("allowEdits").getAttribute("aria-checked") === "false";
  const sectionInSystem = document.body.innerText.includes(text("title"));
  const visibleWarnings = document.body.innerText.includes(text("costWarning")) && document.body.innerText.includes(text("disableWarning"));
  fill("deviceName", "My editing computer"); await click("saveName");
  const renamed = state.name === "My editing computer";
  await flip("enabled");
  fill("clientName", "My MCP client");
  const editLocked = button("createEdit").disabled;
  await click("createRead");
  const readToken = input("token").value;
  const onceAndNoAutoCopy = input("token").type === "password" && clipboard.length === 0 && document.body.innerText.includes(text("once"));
  await click("copyToken"); await click("copyUrl");
  const explicitCopy = clipboard[0] === readToken && clipboard[1] === state.mcpUrl;
  await click("dismissToken");
  const dismissed = !input("token");
  await flip("allowEdits"); await click("createEdit");
  const editGrant = grants.some(grant => grant.allowEdits === true);
  flushSync(() => host.render(null)); mount(); await ready();
  const tokenGoneAfterLeaving = !input("token");
  fill("clientName", "My MCP client");
  const revoke = document.querySelector('button[aria-label="' + i18n.t("settings.nexcutMcp.revokeNamed", { name: "My MCP client" }) + '"]');
  flushSync(() => revoke.click()); await ready();
  const revoked = grants[0].revoked && document.body.innerText.includes(text("revoked")) && !input("token");
  delayed = true;
  flushSync(() => button("createRead").click());
  await wait(() => typeof release === "function", "Delayed token was not requested");
  flushSync(() => host.render(null)); mount(); await ready();
  release(); await tick(); await tick();
  const staleTokenIgnored = !input("token");
  delayed = false;
  fill("clientName", "My MCP client");
  fail = true; await click("createRead"); fail = false;
  const safeError = document.body.innerText.includes(text("actionError")) && !document.body.innerText.includes("private-provider-error-secret");
  state = { ...state, enabled: false, allowEdits: false, connected: false, errorCode: "revocation_pending" };
  await click("refresh");
  const pendingRevocationVisible = document.body.innerText.includes(text("revocationPending")) && toggle("enabled").disabled;
  await click("retryDisable");
  const retriedDisable = calls.some(call => call.channel === IPC.invoke.nexcutMcpConfigure && call.input.enabled === false);
  state.errorCode = undefined;
  await click("refresh");
  const disabled = !state.enabled && !state.allowEdits && !input("token") && grants.length === 0;
  await i18n.changeLanguage("zh-CN"); await tick();
  const chinese = document.body.innerText.includes("剪辑 MCP") && document.body.innerText.includes("此权限不是消费上限");
  const stored = JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage });
  const noPersistence = tokens.every(token => !stored.includes(token)) && !calls.some(call => call.channel === IPC.invoke.settingsSet);
  const requests = calls.filter(call => call.channel.startsWith("pi-desktop/nexcut/mcp/"));
  const correctInputs = requests.some(call => call.channel === IPC.invoke.nexcutMcpCreateGrant && call.input.allowEdits === false)
    && requests.some(call => call.channel === IPC.invoke.nexcutMcpCreateGrant && call.input.allowEdits === true)
    && requests.every(call => !JSON.stringify(call.input ?? {}).includes("synthetic-one-time"));
  flushSync(() => host.unmount());
  return { defaultOff, sectionInSystem, visibleWarnings, renamed, editLocked, onceAndNoAutoCopy,
    explicitCopy, dismissed, editGrant, revoked, staleTokenIgnored, tokenGoneAfterLeaving, pendingRevocationVisible, retriedDisable, safeError, disabled, chinese, noPersistence, correctInputs };
};
`;

test("System → editing MCP: opt in, name, scoped tokens, explicit copy, revoke, stale cleanup and disable", {
  timeout: 60_000,
  skip: process.platform === "linux" && !process.env.DISPLAY ? "Isolated Electron fixture needs a display" : false,
}, async () => {
  assert.ok(process.env.PI_SCRATCH_DIR, "Use session scratch, not a source checkout, for fixture state");
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR, "editing-settings-ui-"));
  try {
    await build({ stdin: { contents: fixture, resolveDir: join(root, "scripts/e2e"), loader: "tsx" },
      outfile: join(temp, "renderer.js"), bundle: true, platform: "browser", format: "esm", jsx: "automatic",
      define: { "process.env.NODE_ENV": '"production"' },
      alias: { "@pi-desktop/i18n": join(root, "packages/i18n/src"), "@pi-desktop/shared": join(root, "packages/shared/src/index.ts"),
        react: join(root, "apps/desktop/node_modules/react"), "react-dom": join(root, "apps/desktop/node_modules/react-dom"),
        i18next: join(root, "apps/desktop/node_modules/i18next"), "react-i18next": join(root, "apps/desktop/node_modules/react-i18next") },
      nodePaths: [join(root, "apps/desktop/node_modules")],
    });
    await writeFile(join(temp, "index.html"), `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'self'; style-src 'self' 'unsafe-inline'"><div id="root"></div><script type="module" src="renderer.js"></script>`);
    await writeFile(join(temp, "main.cjs"), `const {app,BrowserWindow,session}=require("electron");
      const path=require("node:path"); app.setPath("userData",path.join(__dirname,"profile"));
      app.whenReady().then(async()=>{
        session.defaultSession.webRequest.onBeforeRequest({urls:["http://*/*","https://*/*"]},(_d,cb)=>cb({cancel:true}));
        const win=new BrowserWindow({show:false,width:1000,height:900,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}});
        win.webContents.on("console-message",event=>console.error(event.message));
        try { await win.loadFile(path.join(__dirname,"index.html"));
          const result=await win.webContents.executeJavaScript("window.editingMcpProbe()");
          console.log("EDITING_SETTINGS_PROBE "+JSON.stringify(result)); app.exit(0);
        } catch(error){console.error(error.stack);app.exit(1);}
      });`);
    const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
    const child = spawn(resolveElectronBinary(root).electronBinary, [join(temp, "main.cjs")], { env, stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    for (const stream of [child.stdout, child.stderr]) { stream.setEncoding("utf8"); stream.on("data", chunk => { output += chunk; }); }
    const timer = setTimeout(() => child.kill("SIGKILL"), 45_000);
    let code;
    try { code = await new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); }); }
    finally { clearTimeout(timer); }
    assert.equal(code, 0, output.slice(-6000));
    const line = output.split(/\r?\n/).find(line => line.startsWith("EDITING_SETTINGS_PROBE "));
    assert.ok(line, output.slice(-6000));
    const result = JSON.parse(line.slice("EDITING_SETTINGS_PROBE ".length));
    for (const [key, value] of Object.entries(result)) assert.equal(value, true, key);
    assert.equal(Object.keys(result).length, 19);
  } finally { await rm(temp, { recursive: true, force: true }); }
});
