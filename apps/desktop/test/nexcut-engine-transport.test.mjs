import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { register } from "node:module";
import test from "node:test";
register(new URL("./helpers/ts-import-hooks.mjs", import.meta.url));
const { checkedEnginePath, EngineTransport, serveEngineMedia, engineMediaOrigin } = await import("../electron/main/nexcut-engine/transport.ts");
const { EngineUploads } = await import("../electron/main/nexcut-engine/uploads.ts");
const { registerNexcutEngineIpc } = await import("../electron/main/ipc/nexcut-engine-ipc.ts");
const { IPC } = await import("@pi-desktop/shared");
const ready = async () => ({ state: "ready" });

test("only bounded engine endpoint families and raw safe segments are accepted", () => {
  for (const path of ["/api/jobs", "/api/jobs/job-1?x=1", "/api/cloud/content/calendar/plan/run", "/api/cloud/content/profiles", "/api/cloud/content/metrics?profileId=profile-a", "/api/cloud/content/publish-records", "/api/cloud/content/reviews/weekly", "/api/presets/a%20b", "/api/uploads?name=%E5%8E%9F%E7%89%87.mp4"]) assert.equal(checkedEnginePath(path), path);
  for (const path of ["https://evil.test/api/jobs", "//evil.test/api/jobs", "/api/../jobs", "/api/jobs/%2e%2e/x", "/api/jobs/%252e%252e", "/api/jobs/x%2fy", "/api/jobs/.config", "/api/jobs//x", "/api/jobs/x\\y", "/mcp", "/api/runtime/shutdown", "/api/cloud/admin/users", "/api/cloud/content/account", "/api/jobs#x"]) assert.throws(() => checkedEnginePath(path), undefined, path);
});

test("API relay waits readiness, targets fixed loopback, never forwards caller headers or retries", async () => {
  const calls = [];
  const transport = new EngineTransport({ ensure: ready, fetchImpl: async (url, init) => { calls.push({ url, init }); return new Response('{"id":"accepted"}', { status: 202 }); } });
  const reply = await transport.request(1, { id: "request-0001", path: "/api/jobs", method: "POST", body: "{}", headers: { Authorization: "do-not-forward" } });
  assert.equal(reply.status, 202); assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "http://127.0.0.1:47321/api/jobs");
  assert.equal(calls[0].init.redirect, "error");
  assert.deepEqual(calls[0].init.headers, { "Content-Type": "application/json" });
  const unavailable = new EngineTransport({ ensure: async () => ({ state: "incompatible" }), fetchImpl: async () => { throw Error("must not dispatch"); } });
  await assert.rejects(unavailable.request(1, { id: "request-0002", path: "/api/jobs" }));
  transport.dispose(); unavailable.dispose();
});

test("cancellation is owner-scoped and a cancelled readiness wait cannot dispatch", async () => {
  let release, sent = 0;
  const transport = new EngineTransport({ ensure: () => new Promise(resolve => { release = resolve; }), fetchImpl: async () => { sent++; return new Response("{}"); } });
  const pending = transport.request(1, { id: "request-0003", path: "/api/jobs" });
  transport.cancel(2, "request-0003"); transport.cancel(1, "request-0003");
  release({ state: "ready" });
  await assert.rejects(pending, /cancelled/); assert.equal(sent, 0); transport.dispose();
});

test("oversized API responses are aborted without retry", async () => {
  let calls = 0;
  const transport = new EngineTransport({ ensure: ready, maxResponse: 5, fetchImpl: async () => { calls++; return new Response("123456"); } });
  await assert.rejects(transport.request(1, { id: "request-0004", path: "/api/jobs" }), /too large/);
  assert.equal(calls, 1); transport.dispose();
});

test("uploads enforce owner, order, exact size, one commit and cleanup", async t => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "engine-upload-test-")); t.after(() => rm(temp, { recursive: true, force: true }));
  const calls = [];
  const transport = new EngineTransport({ ensure: ready, fetchImpl: async (url, init) => { calls.push({ url, data: await new Response(init.body).text(), headers: init.headers }); return new Response('{"upload":"assets/uploads/test.mp4"}'); } });
  const uploads = new EngineUploads(transport, { tempDir: temp }); t.after(() => { uploads.dispose(); transport.dispose(); });
  uploads.begin(1, { id: "upload-0001", path: "/api/uploads?name=test.mp4", size: 6, contentType: "application/octet-stream" });
  assert.throws(() => uploads.append(2, "upload-0001", 0, new Uint8Array([1])), /no longer/);
  assert.throws(() => uploads.append(1, "upload-0001", 2, new Uint8Array([1])), /order/);
  await assert.rejects(uploads.commit(1, "upload-0001"), /incomplete/);
  uploads.append(1, "upload-0001", 0, new TextEncoder().encode("abc"));
  uploads.append(1, "upload-0001", 3, new TextEncoder().encode("def"));
  const result = await uploads.commit(1, "upload-0001");
  assert.equal(result.status, 200); assert.equal(calls.length, 1); assert.equal(calls[0].data, "abcdef");
  assert.equal(calls[0].headers["Content-Length"], undefined, "Electron must own request framing");
  assert.equal(calls[0].headers["Content-Type"], "application/octet-stream");
  await assert.rejects(uploads.commit(1, "upload-0001"), /no longer/);
  assert.deepEqual(await readdir(temp), []);
  for (const path of ["/api/jobs", "/api/runtime/shutdown", "/files/a/b.mp4"]) assert.throws(() => uploads.begin(1, { id: "upload-0002", path, size: 3, contentType: "application/octet-stream" }));
});

test("owner cancellation and expiry remove partial upload files", async t => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "engine-upload-expiry-")); t.after(() => rm(temp, { recursive: true, force: true }));
  const transport = new EngineTransport({ ensure: ready }); const uploads = new EngineUploads(transport, { tempDir: temp, ttlMs: 25 });
  t.after(() => { uploads.dispose(); transport.dispose(); });
  uploads.begin(1, { id: "upload-0003", path: "/api/materials/upload?name=a.png", size: 3, contentType: "application/octet-stream" });
  uploads.append(1, "upload-0003", 0, new Uint8Array([1])); uploads.cancelOwner(1); assert.deepEqual(await readdir(temp), []);
  uploads.begin(1, { id: "upload-0004", path: "/api/uploads?name=a.mp4", size: 3, contentType: "application/octet-stream" });
  await new Promise(resolve => setTimeout(resolve, 40)); assert.deepEqual(await readdir(temp), []);
});

test("media requires current run capability and only serves safe media with Range", async () => {
  const calls = [];
  const options = { ensure: ready, fetchImpl: async (url, init) => { calls.push({ url, init }); return new Response("abc", { status: 206, headers: { "content-type": "text/html", "content-range": "bytes 0-2/3", "set-cookie": "secret=x" } }); } };
  const result = await serveEngineMedia(new Request(engineMediaOrigin + "/files/productions/job-1/final.mp4", { headers: { range: "bytes=0-2", Authorization: "no" } }), options);
  assert.equal(result.status, 206); assert.equal(await result.text(), "abc");
  assert.equal(result.headers.get("content-type"), "video/mp4"); assert.equal(result.headers.get("set-cookie"), null);
  assert.deepEqual(calls[0].init.headers, { Range: "bytes=0-2" }); assert.equal(calls[0].init.redirect, "error");
  for (const path of ["/api/jobs", "/files/.config/account.png", "/files/assets/test.html", "/files/assets/test.js", "/files/assets/%2fetc.png"]) assert.equal((await serveEngineMedia(new Request(engineMediaOrigin + path), options)).status, 404);
  assert.equal((await serveEngineMedia(new Request("nexcut-engine://old/files/assets/test.png"), options)).status, 404);
  assert.equal(calls.length, 1);
});

test("engine IPC rejects foreign windows/frames and cleans owner operations on navigation", async () => {
  const handlers = new Map(), calls = [];
  const web = Object.assign(new EventEmitter(), { id: 11, getURL: () => "file:///app/index.html" });
  web.mainFrame = { url: web.getURL() };
  const event = { sender: web, senderFrame: web.mainFrame };
  registerNexcutEngineIpc({ handleWithEvent: (name, fn) => handlers.set(name, fn), assertMainWindowSender: e => { if (e.sender !== web) throw Error("not main"); } }, {
    ensure: async () => ({ state: "ready" }), transport: { request: async (owner, data) => { calls.push([owner, data]); return {}; }, cancelOwner: owner => calls.push(["cancel", owner]) },
    uploads: { begin() {}, append() {}, commit() {}, cancel() {}, cancelOwner: owner => calls.push(["uploads-cancel", owner]) },
  });
  await handlers.get(IPC.invoke.nexcutEngineRequest)(event, { id: "request-0011", path: "/api/jobs" });
  await assert.rejects(handlers.get(IPC.invoke.nexcutEngineStatus)({ ...event, senderFrame: { url: web.getURL() } }));
  await assert.rejects(handlers.get(IPC.invoke.nexcutEngineStatus)({ ...event, sender: { id: 12 } }));
  web.emit("did-start-navigation", {}, "file:///other", false, true);
  assert.ok(calls.some(x => x[0] === "cancel" && x[1] === 11));
  assert.ok(calls.some(x => x[0] === "uploads-cancel" && x[1] === 11));
});

test("recording requests use only Main private transport; ordinary API/media never receive the capability", async () => {
  const publicCalls = [], privateCalls = [];
  const transport = new EngineTransport({ ensure: ready, fetchImpl: async (url, init) => { publicCalls.push({ url, init }); return new Response("{}"); }, privateFetch: async (path, init) => { privateCalls.push({ path, init }); return new Response('{"status":"queued"}'); } });
  await transport.request(1, { id: "recording-0001", path: "/api/recordings/transcriptions", method: "POST", body: "{}", headers: { "X-NexCut-Engine-Owner": "attacker" } });
  assert.equal(privateCalls.length, 1); assert.deepEqual(privateCalls[0].init.headers, { "Content-Type": "application/json" });
  await transport.request(1, { id: "ordinary-0001", path: "/api/jobs" }); assert.equal(publicCalls.length, 1); assert.deepEqual(publicCalls[0].init.headers, {});
  const external = new EngineTransport({ ensure: ready, fetchImpl: async () => { throw Error("must not send"); } });
  await assert.rejects(external.request(1, { id: "recording-0002", path: "/api/recordings/quote", method: "POST", body: "{}" }), /managed engine/);
  transport.dispose(); external.dispose();
});
