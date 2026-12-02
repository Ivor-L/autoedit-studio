import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import test from "node:test";

const root = fileURLToPath(new URL("../../..", import.meta.url));
const require = createRequire(new URL("../package.json", import.meta.url));
const { build } = require("esbuild");

// Real React mounts and DOM error events. Only IPC/network and media decoding are fixtures;
// the cache service, hook, idea page and detail component are production modules.
const renderer = String.raw`
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { catalogs, flattenCatalog } from "@pi-desktop/i18n";
import { api } from "./apps/desktop/src/lib/api";
import { baselineProfile } from "./apps/desktop/src/features/content-factory/profiles";
import { loadProfiles } from "./apps/desktop/src/features/content-factory/profileStore";
import { saveIdeaMedia, forgetIdeaMedia, useIdeaMedia } from "./apps/desktop/src/features/content-factory/ideaMedia";
import { InspirationDetail } from "./apps/desktop/src/features/content-factory/InspirationDetail";
import { InspirationPage } from "./apps/desktop/src/features/content-factory/InspirationPage";
import { factoryText } from "./apps/desktop/src/features/content-factory/text";
import { primePolledCache } from "./apps/desktop/src/features/content-factory/shared";
import { resetFactoryForTests } from "./apps/desktop/src/features/content-factory/store";

await i18n.use(initReactI18next).init({ lng: "en", fallbackLng: "en", keySeparator: false,
  resources: { en: { translation: flattenCatalog(catalogs.en) } }, interpolation: { escapeValue: false } });

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const check = (value, message) => { if (!value) throw new Error(message); };
const local = (id, kind = "cover") => "nexcut-media://ideas/" + id + "/" + kind + (kind === "cover" ? ".jpg" : ".mp4");
const node = document.getElementById("root");
const root = createRoot(node);
const calls = [];
let save = async (id) => ({ cover: local(id), video: local(id, "video") });
api.saveNexcutIdeaMedia = async (id, sources) => { calls.push({ id, sources }); return save(id, sources); };
api.removeNexcutIdeaMedia = async () => {};
api.loadNexcutFactory = async () => null;
api.saveNexcutFactory = async () => {};
globalThis.fetch = () => { throw new Error("real network is forbidden"); };
let lastMedia;
function Probe({ item }) {
  const media = useIdeaMedia(item, true);
  lastMedia = media;
  return <><img data-cover src={media.cover ?? undefined} onError={() => media.onError("cover", media.cover)} /><video data-video src={media.video ?? undefined} onError={() => media.onError("video", media.video)} /></>;
}
const render = async (element) => { await act(async () => root.render(element)); };
const error = async (selector) => { await act(async () => node.querySelector(selector).dispatchEvent(new Event("error"))); };
const tx = factoryText("en");

window.probe = async () => {
  // A mount without any remote source still discovers disk media, as does a later remount.
  const offline = { id: "offline", title: "Offline video", body: "", mediaType: "video" };
  await render(<Probe item={offline} />);
  check(node.querySelector("img").getAttribute("src") === local("offline"), "discover cover without source URLs");
  check(node.querySelector("video").getAttribute("src") === local("offline", "video"), "discover video without sources");
  check(Object.keys(calls.at(-1).sources).length === 0, "disk-only IPC has empty sources");
  await render(null);
  const beforeRemount = calls.length;
  await render(<Probe item={offline} />);
  check(calls.length > beforeRemount, "every mount rechecks disk");

  // Reuse the same hook instance for another id; its old local state must not leak one frame.
  const a = { id: "a", coverUrl: "https://remote.invalid/a.jpg", videoUrl: "https://remote.invalid/a.mp4" };
  await render(<Probe item={a} />);
  const gate = Promise.withResolvers();
  save = async id => id === "b" ? gate.promise : { cover: local(id) };
  await render(<Probe item={{ id: "b", coverUrl: "https://remote.invalid/b.jpg" }} />);
  check(node.querySelector("img").getAttribute("src") === "https://remote.invalid/b.jpg", "never show previous idea's local cover");
  await act(async () => gate.resolve({ cover: local("b") }));
  check(node.querySelector("img").getAttribute("src") === local("b"), "new idea receives its own cache");

  // The real detail wires URL-specific image/video errors, including the first note picture.
  save = async id => ({ cover: local(id), ...(["note", "cover-only"].includes(id) ? {} : { video: local(id, "video") }) });
  const item = { id: "detail", title: "Video", body: "", mediaType: "video", coverUrl: "https://remote.invalid/c.jpg", videoUrl: "https://remote.invalid/v.mp4" };
  const detail = value => <InspirationDetail item={value} tx={tx} hasProject={false} onBack={() => {}} onUse={() => {}} onDelete={() => {}} />;
  await render(detail({ id: "disk-only-video", title: "Offline", body: "" }));
  check(node.querySelector("video").getAttribute("src") === local("disk-only-video", "video"), "disk-only discovered video is displayed without remote metadata");
  await render(detail(item));
  check(node.querySelector("video").getAttribute("src") === local("detail", "video"), "detail uses local video");
  await error("video");
  check(node.querySelector("video").getAttribute("src") === item.videoUrl, "failed local video falls back remotely");
  await error("video");
  check(node.querySelector("video").getAttribute("src") === item.videoUrl, "remote video error never loops back");
  const note = { id: "note", title: "Note", body: "", mediaType: "image", coverUrl: "https://remote.invalid/note.jpg", mediaUrls: ["https://remote.invalid/p1.jpg", "https://remote.invalid/p2.jpg"] };
  await render(detail(note));
  check(node.querySelector("img").getAttribute("src") === local("note"), "first note image uses saved cover");
  check(node.querySelectorAll("img")[1].getAttribute("src") === note.mediaUrls[1], "additional note pictures stay remote");
  await error("img");
  check(node.querySelector("img").getAttribute("src") === note.coverUrl, "note cover falls back");
  await error("img");
  check(node.querySelector("img").getAttribute("src") === note.coverUrl, "remote image errors do not loop");
  await render(detail({ id: "cover-only", title: "Cover", body: "", coverUrl: "https://remote.invalid/only.jpg" }));
  await error("img");
  check(node.querySelector("img").getAttribute("src") === "https://remote.invalid/only.jpg", "standalone cover error is wired");

  // User path: list card shows cached cover, recovers from error, opens cached detail.
  const card = { ...item, id: "card", sourceType: "keyword", sourceLabel: "video" };
  api.nexcutAccountStatus = async () => ({ loggedIn: true, user: { id: "media-owner" }, billing: true });
  globalThis.fetch = async (input, init = {}) => {
    check(!init.method || init.method === "GET", "media inspection must not mutate cloud state");
    const path = new URL(String(input)).pathname;
    const reply = data => new Response(JSON.stringify({ ok: true, data }));
    if (path === "/api/cloud/content/profiles") return reply({ profiles: [{ ...baselineProfile("Media fixture", "Useful content"), id: "default", revision: 1, createdAt: "2026-12-01", updatedAt: "2026-12-01" }], defaultProfileId: "default", activeProfileId: "default", maxProfiles: 5 });
    if (path === "/api/cloud/content/inspirations") return reply({ items: [card], nextCursor: null });
    if (path === "/api/cloud/content/inspirations/card") return reply({ inspiration: card });
    if (path === "/api/cloud/content/topics/library") return reply({ items: [], nextCursor: null });
    if (path === "/api/cloud/content/calendar") return reply({ items: [], workerAvailable: false });
    if (path === "/api/jobs") return new Response("[]");
    throw new Error("Unexpected fixture HTTP: " + path);
  };
  resetFactoryForTests();
  await act(async () => { await loadProfiles(); });
  primePolledCache("inspirations", [card]);
  await render(<InspirationPage />);
  await act(async () => [...node.querySelectorAll('[role="tab"]')].find(tab => tab.textContent === "Find material").click());
  check(node.querySelector('[data-inspiration="card"] img').getAttribute("src") === local("card"), "list card prefers disk");
  await error('[data-inspiration="card"] img');
  check(node.querySelector('[data-inspiration="card"] img').getAttribute("src") === card.coverUrl, "list cover fallback is wired");
  await act(async () => node.querySelector('[data-inspiration="card"] .cf-idea-open').click());
  check(node.querySelector('[data-idea-detail="card"] video').getAttribute("src") === local("card", "video"), "opening card discovers local detail media");
  await error("video");
  check(node.querySelector("video").getAttribute("src") === card.videoUrl, "opened detail recovers video error");

  // Forget while IPC is pending: no stale result can repopulate saved, including queued work.
  await render(null);
  const stale = Promise.withResolvers();
  const began = Promise.withResolvers();
  save = async () => { began.resolve(); return stale.promise; };
  const pending = saveIdeaMedia({ id: "deleted", coverUrl: "https://remote.invalid/old.jpg" }, false);
  await began.promise;
  forgetIdeaMedia("deleted");
  stale.resolve({ cover: local("deleted") });
  check(Object.keys(await pending).length === 0, "forgotten IPC result is empty");
  save = async () => ({});
  await render(<Probe item={{ id: "deleted" }} />);
  check(!node.querySelector("img").hasAttribute("src"), "forgotten promise did not restore saved cache");

  const held = Array.from({ length: 3 }, () => Promise.withResolvers());
  const starts = Promise.withResolvers();
  let started = 0;
  save = async () => { const index = started++; if (started === 3) starts.resolve(); return held[index].promise; };
  const busy = [0, 1, 2].map(index => saveIdeaMedia({ id: "busy" + index }, false));
  await starts.promise;
  const queued = saveIdeaMedia({ id: "queued" }, false);
  forgetIdeaMedia("queued");
  held.forEach(gate => gate.resolve({}));
  await Promise.all([...busy, queued]);
  check(started === 3, "deleted queued work must never invoke Main");

  // No state update or handler action after unmount, and no cross-id IPC URL acceptance.
  await render(null);
  const unmounted = Promise.withResolvers();
  save = async () => unmounted.promise;
  await render(<Probe item={{ id: "unmounted", coverUrl: "https://remote.invalid/u.jpg" }} />);
  const staleHandler = lastMedia.onError;
  await render(null);
  await act(async () => { unmounted.resolve({ cover: local("unmounted") }); });
  await act(async () => staleHandler("cover", local("unmounted")));
  save = async () => ({ cover: local("wrong-id") });
  await render(<Probe item={{ id: "correct-id", coverUrl: "https://remote.invalid/correct.jpg" }} />);
  check(node.querySelector("img").getAttribute("src") === "https://remote.invalid/correct.jpg", "foreign id IPC media is ignored");
  await act(async () => root.unmount());
  return { discovery: true, idIsolation: true, fallback: true, listDetailPath: true, deletionRace: true, queuedDeletion: true, unmount: true };
};
`;

test("idea media renderer: disk discovery, list/detail error fallback, identity, delete and unmount races", { timeout: 60000 }, async () => {
  assert.ok(process.env.PI_SCRATCH_DIR, "test artifacts require PI_SCRATCH_DIR");
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR, "nexcut-media-renderer-"));
  await mkdir(join(temp, "home"));
  await build({
    stdin: { contents: renderer, sourcefile: "media-regression.tsx", resolveDir: root, loader: "tsx" },
    outfile: join(temp, "renderer.js"), bundle: true, platform: "browser", format: "esm", jsx: "automatic",
    define: { "process.env.NODE_ENV": '"development"', "import.meta.env.DEV": "false" },
    alias: { react: join(require.resolve("react/package.json"), ".."), "react-dom": join(require.resolve("react-dom/package.json"), ".."), "@pi-desktop/i18n": join(root, "packages/i18n/src") },
    plugins: [{ name: "vite-url", setup(plugin) {
      plugin.onResolve({ filter: /\?url$/ }, args => ({ path: args.path, namespace: "fixture-url" }));
      plugin.onLoad({ filter: /.*/, namespace: "fixture-url" }, () => ({ contents: 'export default "unused.js"', loader: "js" }));
    } }],
    nodePaths: [join(root, "apps/desktop/node_modules")], loader: { ".png": "dataurl", ".woff2": "dataurl", ".woff": "dataurl", ".ttf": "dataurl" },
  });
  await writeFile(join(temp, "index.html"), '<!doctype html><meta charset="utf-8"><div id="root"></div><script type="module" src="renderer.js"></script>');
  await writeFile(join(temp, "main.cjs"), `
const { app, BrowserWindow, protocol } = require("electron");
const path = require("node:path");
app.setPath("userData", path.join(__dirname, "profile"));
protocol.registerSchemesAsPrivileged([{ scheme: "nexcut-media", privileges: { standard: true, secure: true, stream: true } }]);
app.whenReady().then(async () => {
  const errors = [];
  const win = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  win.webContents.session.webRequest.onBeforeRequest({ urls: ["http://*/*", "https://*/*"] }, (_, done) => done({ cancel: true }));
  protocol.handle("nexcut-media", () => new Response(new Uint8Array([0]), { headers: { "content-type": "application/octet-stream" } }));
  win.webContents.on("console-message", event => { if (event.level === "error" && !/Failed to load resource|ERR_BLOCKED_BY_CLIENT|ERR_REQUEST_RANGE_NOT_SATISFIABLE/.test(event.message)) errors.push(event.message); });
  try {
    await win.loadFile(path.join(__dirname, "index.html"));
    const result = await win.webContents.executeJavaScript("window.probe()");
    if (errors.length) throw new Error(errors.join("\\n"));
    console.log("MEDIA_RENDERER " + JSON.stringify(result));
    app.exit(0);
  } catch (error) { console.error(error?.stack ?? error); app.exit(1); }
});
`);
  const env = { ...process.env, HOME: join(temp, "home") };
  delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(require("electron"), [join(temp, "main.cjs")], { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
  let output = "";
  for (const stream of [child.stdout, child.stderr]) { stream.setEncoding("utf8"); stream.on("data", chunk => { output += chunk; }); }
  const timer = setTimeout(() => child.kill("SIGKILL"), 45000);
  let code;
  try { code = await new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); }); }
  finally { clearTimeout(timer); }
  assert.equal(code, 0, output.slice(-8000));
  const line = output.split(/\r?\n/).find(line => line.startsWith("MEDIA_RENDERER "));
  assert.ok(line, output.slice(-8000));
  assert.deepEqual(JSON.parse(line.slice("MEDIA_RENDERER ".length)), {
    discovery: true, idIsolation: true, fallback: true, listDetailPath: true, deletionRace: true, queuedDeletion: true, unmount: true,
  });
  console.log("Media renderer artifacts: " + temp);
});
