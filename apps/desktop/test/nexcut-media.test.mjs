import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { register, registerHooks } from "node:module";
register(new URL("./helpers/ts-import-hooks.mjs", import.meta.url));
const transportState = { session: null };
// Production Electron imports still use the real media wiring, only the session edge is fake.
globalThis.__nexcutMediaTransport = transportState;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "electron") return { url: "data:text/javascript,export const session = { get defaultSession() { return globalThis.__nexcutMediaTransport.session; } };", shortCircuit: true };
    return next(specifier, context);
  },
});
const media = await import("../electron/main/nexcut-media.ts");
const network = { lookupImpl: async () => [{ address: "93.184.216.34" }], routeImpl: async () => "DIRECT" };
const save = (root, id, sources, fetchImpl, options = {}) => media.saveIdeaMedia(root, id, sources, fetchImpl, { ...network, ...options });

async function scratch(t) {
  const root = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "nexcut-media-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}

const reply = (bytes, type) => async () => new Response(bytes, { status: 200, headers: { "content-type": type } });

test("idea media is saved once, typed by its content, and served from nexcut-media://", async (t) => {
  const root = await scratch(t);
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    return url.includes("cover") ? reply(new Uint8Array([1, 2, 3]), "image/webp")() : reply(new Uint8Array(10), "video/mp4")();
  };
  const first = await save(root, "idea_1", { cover: "https://cdn.example/cover", video: "https://cdn.example/v" }, fetchImpl);
  assert.deepEqual(first, { cover: "nexcut-media://ideas/idea_1/cover.webp", video: "nexcut-media://ideas/idea_1/video.mp4" });
  await save(root, "idea_1", { cover: "https://cdn.example/cover", video: "https://cdn.example/v" }, fetchImpl);
  assert.equal(calls.length, 2, "stored media is not downloaded again");
  assert.deepEqual((await readdir(join(root, "idea_1"))).sort(), ["cover.webp", "video.mp4"]);

  const whole = await media.serveMediaRequest(root, new Request("nexcut-media://ideas/idea_1/video.mp4"));
  assert.equal(whole.status, 200);
  assert.equal(whole.headers.get("content-type"), "video/mp4");
  const part = await media.serveMediaRequest(root, new Request("nexcut-media://ideas/idea_1/video.mp4", { headers: { range: "bytes=2-5" } }));
  assert.equal(part.status, 206);
  assert.equal(part.headers.get("content-range"), "bytes 2-5/10");
  assert.equal((await part.arrayBuffer()).byteLength, 4);

  media.removeIdeaMedia(root, "idea_1");
  assert.deepEqual(media.localIdeaMedia(root, "idea_1"), {});
});

test("failed or unsafe sources are skipped, and only stored files can be requested", async (t) => {
  const root = await scratch(t);
  const fetchImpl = async (url) => url.includes("expired") ? new Response("", { status: 498 })
    : url.includes("html") ? new Response("<html>", { headers: { "content-type": "text/html" } })
      : reply(new Uint8Array([1]), "image/jpeg")();
  assert.deepEqual(await save(root, "i2", { cover: "https://x/expired" }, fetchImpl), {}, "an expired link keeps the remote URL");
  assert.deepEqual(await save(root, "i2", { cover: "https://x/html" }, fetchImpl), {}, "a page is not an image");
  assert.deepEqual(await save(root, "i2", { cover: "http://x/plain.jpg" }, fetchImpl), {}, "only https sources");
  assert.deepEqual(await save(root, "i2", { video: "https://x/video" }, fetchImpl), {}, "an image is not a video");
  assert.throws(() => media.assertIdeaId("../etc"), /idea id/);
  // Dot segments are resolved by URL parsing; whatever remains stays inside the media folder.
  for (const url of ["nexcut-media://ideas/../secret/cover.jpg", "nexcut-media://ideas/i2/../../x/cover.jpg", "nexcut-media://ideas/%2e%2e/cover.jpg"]) {
    const resolved = media.resolveMediaRequest(root, url);
    assert.ok(resolved === null || resolved.path.startsWith(root + "/"), url);
  }
  for (const url of [
    "nexcut-media://ideas/i2/..%2F..%2Fx.jpg",
    "nexcut-media://ideas/i2/notes.txt",
    "nexcut-media://other/i2/cover.jpg",
    "nexcut-media://ideas/i2/cover.jpg/extra",
  ]) {
    assert.equal(media.resolveMediaRequest(root, url), null, url);
  }
  assert.equal((await media.serveMediaRequest(root, new Request("nexcut-media://ideas/i2/cover.jpg"))).status, 404);
});


test("malformed URL escapes return 404 instead of throwing URIError", async (t) => {
  const root = await scratch(t);
  for (const path of ["%/cover.jpg", "i/cover%ZZ.jpg", "%E0%A4%A/cover.jpg"]) {
    const url = `nexcut-media://ideas/${path}`;
    assert.equal(media.resolveMediaRequest(root, url), null);
    assert.equal((await media.serveMediaRequest(root, new Request(url))).status, 404);
  }
});

test("cache root, idea directory and media file symlinks cannot read or write outside", async (t) => {
  const base = await scratch(t);
  const outside = join(base, "outside");
  await mkdir(join(outside, "idea"), { recursive: true });
  await writeFile(join(outside, "idea", "cover.jpg"), "private");
  await writeFile(join(outside, "cover.jpg"), "private");
  for (const level of ["root", "idea", "file", "parent"]) {
    const docs = join(base, level);
    await mkdir(docs);
    const root = media.ideaMediaRoot(docs);
    if (level === "parent") await symlink(outside, join(docs, "NexCut"));
    else {
      await mkdir(join(docs, "NexCut"));
      if (level === "root") await symlink(outside, root);
      else {
        await mkdir(root);
        if (level === "idea") await symlink(outside, join(root, "idea"));
        else {
          await mkdir(join(root, "idea"));
          await symlink(join(outside, "cover.jpg"), join(root, "idea", "cover.jpg"));
        }
      }
    }
    assert.deepEqual(media.localIdeaMedia(root, "idea"), {}, level);
    assert.equal((await media.serveMediaRequest(root, new Request("nexcut-media://ideas/idea/cover.jpg"))).status, 404, level);
    await save(root, "idea", { cover: "https://cdn.example/cover" }, reply("public", "image/jpeg"));
    assert.equal(await readFile(join(outside, "cover.jpg"), "utf8"), "private", level);
    assert.equal(await readFile(join(outside, "idea", "cover.jpg"), "utf8"), "private", level);
    try { media.removeIdeaMedia(root, "idea"); } catch { /* refusing the unsafe path is valid */ }
    assert.equal(await readFile(join(outside, "idea", "cover.jpg"), "utf8"), "private", level);
  }
});

test("a legitimate Documents alias is supported, but directories are not media files", async (t) => {
  const base = await scratch(t);
  await mkdir(join(base, "actual-documents"));
  await symlink(join(base, "actual-documents"), join(base, "Documents"));
  const root = media.ideaMediaRoot(join(base, "Documents"));
  const result = await save(root, "idea", { cover: "https://cdn.example/c" }, reply("image", "image/jpeg"));
  assert.ok(result.cover);
  assert.equal(await (await media.serveMediaRequest(root, new Request(result.cover))).text(), "image");
  await mkdir(join(root, "folder", "cover.jpg"), { recursive: true });
  await writeFile(join(root, "folder", "cover.jpg", "nonempty"), "not an image");
  assert.deepEqual(media.localIdeaMedia(root, "folder"), {});
});

test("third-party media rejects loopback, private DNS, credentials and internal redirects before fetch", async (t) => {
  const root = await scratch(t);
  let calls = [];
  const fetchImpl = async (url, init) => {
    calls.push(url);
    assert.equal(init.redirect, "manual");
    assert.ok(init.signal instanceof AbortSignal);
    return new Response(null, { status: 302, headers: { location: "https://internal.example/secret" } });
  };
  const lookupImpl = async (host) => [{ address: host === "cdn.example" ? "93.184.216.34" : "10.0.0.2" }];
  for (const url of ["https://127.0.0.1/c", "https://[::1]/c", "https://internal.example/c", "https://user:pass@cdn.example/c"]) {
    assert.deepEqual(await save(root, "blocked", { cover: url }, fetchImpl, { lookupImpl }), {});
    assert.equal(calls.length, 0, url);
  }
  assert.deepEqual(await save(root, "redirect", { cover: "https://cdn.example/c" }, fetchImpl, { lookupImpl }), {});
  assert.deepEqual(calls, ["https://cdn.example/c"]);
});

test("proxy routes are judged per redirect hop without bypassing private-address checks", async (t) => {
  const root = await scratch(t);
  const routes = [];
  let calls = 0;
  const result = await save(root, "proxied", { cover: "https://cdn.example/c" }, async (_, init) => {
    assert.equal(init.redirect, "manual");
    if (calls++ === 0) return new Response(null, { status: 302, headers: { location: "/final" } });
    return reply("image", "image/jpeg")();
  }, { lookupImpl: async () => [{ address: "198.18.0.1" }], routeImpl: async (url) => { routes.push(url); return "PROXY 127.0.0.1:7890"; } });
  assert.ok(result.cover);
  assert.deepEqual(routes, ["https://cdn.example/c", "https://cdn.example/final"]);
});

test("delete invalidates a suspended save, including its remaining video and root-scoped inflight work", async (t) => {
  const root = await scratch(t);
  let release;
  const started = Promise.withResolvers();
  const gate = new Promise(resolve => { release = resolve; });
  const calls = [];
  const old = save(root, "deleted", { cover: "https://cdn.example/c", video: "https://cdn.example/v" }, async url => {
    calls.push(url); started.resolve(); await gate; return reply("old", "image/jpeg")();
  });
  await started.promise;
  media.removeIdeaMedia(root, "deleted");
  release();
  assert.deepEqual(await old, {});
  assert.deepEqual(calls, ["https://cdn.example/c"]);
  assert.deepEqual(await readdir(root), [], "late bytes cannot resurrect the deleted directory");
  assert.ok((await save(root, "deleted", { cover: "https://cdn.example/new" }, reply("new", "image/jpeg"))).cover, "an explicit new save has a new generation");

  const otherRoot = await scratch(t);
  const [a, b] = await Promise.all([
    save(root, "same", { cover: "https://cdn.example/a" }, reply("a", "image/jpeg")),
    save(otherRoot, "same", { cover: "https://cdn.example/b" }, reply("b", "image/jpeg")),
  ]);
  assert.ok(a.cover && b.cover, "different roots never share a download");
});

test("stream size limits and timeout cancel downloads and leave no partial files", async (t) => {
  const root = await scratch(t);
  let cancelled = false;
  const stream = new ReadableStream({
    pull(controller) { controller.enqueue(new Uint8Array(1024 * 1024)); },
    cancel() { cancelled = true; },
  });
  assert.deepEqual(await save(root, "large", { cover: "https://cdn.example/c" }, async () => new Response(stream, { headers: { "content-type": "image/jpeg" } })), {});
  assert.equal(cancelled, true);
  assert.deepEqual(await readdir(join(root, "large")), []);

  const controller = new AbortController();
  let deadlineMs;
  t.mock.method(AbortSignal, "timeout", ms => { deadlineMs = ms; return controller.signal; });
  let bodyStarted = Promise.withResolvers();
  const timeout = save(root, "timeout", { cover: "https://cdn.example/c" }, async () => new Response(new ReadableStream({
    pull() { bodyStarted.resolve(); return new Promise(() => {}); },
  }), { headers: { "content-type": "image/jpeg" } }));
  await bodyStarted.promise;
  assert.equal(deadlineMs, 120_000, "the whole download has a default deadline");
  controller.abort(new DOMException("test deadline", "TimeoutError"));
  assert.deepEqual(await timeout, {});
  assert.deepEqual(await readdir(join(root, "timeout")).catch(error => { if (error.code === "ENOENT") return []; throw error; }), []);
});


test("production uses the Chromium session with manual public-only redirects, not an init-dropping wrapper", async (t) => {
  const root = await scratch(t);
  const calls = [];
  transportState.session = {
    resolveProxy: async () => "DIRECT",
    fetch: async (url, init) => {
      calls.push(url);
      assert.equal(init.redirect, "manual");
      assert.equal(init.credentials, "omit");
      assert.ok(init.signal instanceof AbortSignal);
      return new Response(null, { status: 302, headers: { location: "https://127.0.0.1/private" } });
    },
  };
  const result = await media.saveIdeaMedia(root, "production", { cover: "https://93.184.216.34/cover" }, () => assert.fail("legacy wrapper drops init"));
  assert.deepEqual(result, {});
  assert.deepEqual(calls, ["https://93.184.216.34/cover"], "the internal redirect never reaches Chromium");
});


test("delete during a body read removes partial bytes and a newer save wins over the stale body", async (t) => {
  const root = await scratch(t);
  const began = Promise.withResolvers();
  let finish;
  const old = save(root, "body-delete", { cover: "https://cdn.example/c" }, async () => new Response(new ReadableStream({
    start(controller) { finish = () => { try { controller.enqueue(new Uint8Array([9])); controller.close(); } catch { /* already cancelled */ } }; },
    pull() { began.resolve(); return new Promise(() => {}); },
  }), { headers: { "content-type": "image/jpeg" } }));
  await began.promise;
  media.removeIdeaMedia(root, "body-delete");
  const fresh = await save(root, "body-delete", { cover: "https://cdn.example/new" }, reply("new", "image/jpeg"));
  finish();
  assert.deepEqual(await old, {});
  assert.ok(fresh.cover);
  assert.equal(await readFile(join(root, "body-delete", "cover.jpg"), "utf8"), "new");
  assert.deepEqual(await readdir(join(root, "body-delete")), ["cover.jpg"]);
});

test("a cache directory replaced by a symlink during a suspended body cannot receive a committed file", async (t) => {
  const root = await scratch(t);
  const outside = await scratch(t);
  const began = Promise.withResolvers();
  let body;
  const task = save(root, "swapped", { cover: "https://cdn.example/c" }, async () => new Response(new ReadableStream({
    start(controller) { body = controller; },
    pull() { began.resolve(); return new Promise(() => {}); },
  }), { headers: { "content-type": "image/jpeg" } }));
  await began.promise;
  await rm(join(root, "swapped"), { recursive: true, force: true });
  await symlink(outside, join(root, "swapped"));
  body.enqueue(new Uint8Array([1]));
  body.close();
  assert.deepEqual(await task, {});
  assert.deepEqual(await readdir(outside), []);
});

test("media IPC still requires the trusted Main top frame, including disk-only discovery and deletion", async (t) => {
  const { registerNexcutLocalIpc } = await import("../electron/main/ipc/nexcut-local-ipc.ts");
  const { IPC } = await import("@pi-desktop/shared");
  const docs = await scratch(t);
  const root = media.ideaMediaRoot(docs);
  await save(root, "ipc", { cover: "https://cdn.example/c" }, reply("image", "image/jpeg"));
  const handlers = new Map();
  registerNexcutLocalIpc({
    documentsDir: () => docs, dataDir: docs, openPath: async () => "",
    registrar: {
      handleWithEvent: (channel, handler) => handlers.set(channel, handler),
      assertMainWindowSender: event => { if (!event.trusted) throw new Error("Denied"); },
    },
  });
  const frame = { url: "file:///synthetic/index.html" };
  const trusted = { trusted: true, senderFrame: frame, sender: { mainFrame: frame, getURL: () => frame.url } };
  for (const channel of [IPC.invoke.nexcutIdeaMediaSave, IPC.invoke.nexcutIdeaMediaRemove]) {
    await assert.rejects(handlers.get(channel)({}, "ipc", {}), /Denied/);
    await assert.rejects(handlers.get(channel)({ ...trusted, senderFrame: { url: frame.url } }, "ipc", {}), /top frame/);
  }
  assert.ok((await handlers.get(IPC.invoke.nexcutIdeaMediaSave)(trusted, "ipc", {})).cover);
  await handlers.get(IPC.invoke.nexcutIdeaMediaRemove)(trusted, "ipc");
  assert.deepEqual(media.localIdeaMedia(root, "ipc"), {});
});
