import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { chmodSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { register } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import test from "node:test";

register(new URL("./helpers/ts-import-hooks.mjs", import.meta.url));
const { resolveEngineConfig } = await import("../electron/main/nexcut-engine/config.ts");
const { NexcutEngineSupervisor, isEngineCommand } = await import("../electron/main/nexcut-engine/supervisor.ts");
const BASE = "http://127.0.0.1:47321";
const features = { localDirector: false, localExtract: true };
const refused = () => { throw Object.assign(new Error("test connection refused"), { cause: { code: "ECONNREFUSED" } }); };
const reply = value => Response.json(value);
const legacy = root => ({ ok: true, root, features });
const modern = (root, pid = 4123, ready = true) => ({ ...legacy(root), service: "nexcut-editing-engine", protocolVersion: 1, pid, ready });

function fixture(t) {
  const base = realpathSync(mkdtempSync(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "nexcut-supervisor-")));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const root = join(base, "root");
  const dataDir = join(base, "desktop-data");
  mkdirSync(join(root, "tools"), { recursive: true });
  mkdirSync(dataDir);
  const entry = join(root, "tools", "engine.py");
  const python = join(base, process.platform === "win32" ? "python.exe" : "python");
  writeFileSync(entry, "# Isolated fixture: never executed\n");
  writeFileSync(python, "# Isolated executable fixture: never executed\n", { mode: 0o700 });
  const config = { root, entry, python };
  const resolve = (env = {}, isPackaged = false) => resolveEngineConfig({ dataDir, env, isPackaged, resourcesPath: base });
  const save = value => writeFileSync(join(dataDir, "nexcut-engine.json"), typeof value === "string" ? value : JSON.stringify(value));
  return { base, root, dataDir, entry, python, config, resolve, save };
}

function child(pid = 4123) {
  const result = new EventEmitter();
  result.pid = pid;
  result.stdin = new PassThrough();
  result.stdout = new PassThrough();
  result.stderr = new PassThrough();
  result.input = "";
  result.stdin.on("data", value => { result.input += value.toString(); });
  result.kills = 0;
  result.unrefs = 0;
  result.kill = () => { result.kills++; throw new Error("Tests forbid process signals"); };
  result.unref = () => { result.unrefs++; };
  for (const stream of [result.stdin, result.stdout, result.stderr]) {
    stream.unrefs = 0;
    stream.unref = () => { stream.unrefs++; };
  }
  return result;
}

function setup(t, config, options = {}) {
  const calls = [], spawns = [], changes = [];
  let readyCount = 0;
  const engine = new NexcutEngineSupervisor({
    config, probeTimeoutMs: 20, startTimeoutMs: 100, pollMs: 5,
    onReady: () => { readyCount++; },
    onChange: status => changes.push(status),
    ...options,
    fetchImpl: async (url, init) => {
      assert.ok(url === `${BASE}/api/health` || url === `${BASE}/api/runtime/shutdown` || url === `${BASE}/api/runtime/state`);
      assert.equal(init.redirect, "error");
      assert.ok(init.signal instanceof AbortSignal);
      if (url.endsWith("/api/health")) assert.equal(init.headers, undefined, "No owner token on health");
      calls.push({ url, init });
      return (options.fetchImpl ?? refused)(url, init);
    },
    spawnImpl: (...args) => {
      spawns.push(args);
      return (options.spawnImpl ?? (() => { throw new Error("Unexpected spawn"); }))(...args);
    },
  });
  t.after(() => engine.dispose());
  return { engine, calls, spawns, changes, readyCount: () => readyCount };
}

// Advance only controlled timers; setImmediate is an event-loop/microtask barrier, not a sleep.
const flush = () => new Promise(resolve => setImmediate(resolve));
async function settle(t, promise, limit = 60) {
  let done = false, value, failure;
  promise.then(result => { done = true; value = result; }, error => { done = true; failure = error; });
  for (let index = 0; index < limit && !done; index++) {
    await flush();
    if (!done) t.mock.timers.tick(5);
  }
  assert.ok(done, "Lifecycle promise must be bounded");
  if (failure) throw failure;
  return value;
}
function clock(t) { t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1000 }); }

// Configuration only reads the explicit non-secret fixture, never a profile or user engine.
test("missing configuration stays missing in development and packaged builds", t => {
  const f = fixture(t);
  assert.equal(f.resolve(), null);
  assert.equal(f.resolve({}, true), null);
  assert.equal(f.resolve({ PATH: f.base }), null);
});

test("explicit config canonicalizes links and supports separate code/data roots in packaged builds", t => {
  const f = fixture(t);
  const data = join(f.base, "engine-data");
  mkdirSync(data);
  const alias = join(f.base, "code-alias");
  symlinkSync(f.root, alias, process.platform === "win32" ? "junction" : "dir");
  f.save({ root: data, python: f.python, codeRoot: alias });
  assert.deepEqual(f.resolve({}, true), { root: data, python: f.python, entry: f.entry });
  assert.deepEqual(f.resolve({ NEXCUT_ENGINE_CODE_ROOT: alias, NEXCUT_ENGINE_PYTHON: f.python }, true), f.config);
});

test("explicit environment takes precedence without merging partial paths from disk", t => {
  const f = fixture(t);
  f.save({ root: f.root, python: f.python });
  assert.deepEqual(f.resolve({ NEXCUT_ENGINE_ROOT: f.root, NEXCUT_ENGINE_PYTHON: f.python }), f.config);
  assert.throws(() => f.resolve({ NEXCUT_ENGINE_ROOT: f.root }), { code: "NEXCUT_ENGINE_CONFIG_INVALID" });
});

test("invalid configuration fails actionably, never allowing PATH commands, extra args, missing files or escaping entry", t => {
  const f = fixture(t);
  for (const value of ["{", "[]", { root: "relative", python: f.python }, { root: f.root, python: "python3" }, { root: f.root, python: f.python, args: ["-c", "unsafe"] }, { root: f.root, python: join(f.base, "missing") }, { root: f.base, python: f.python }]) {
    f.save(value);
    assert.throws(() => f.resolve(), error => error.code === "NEXCUT_ENGINE_CONFIG_INVALID" && /NEXCUT_ENGINE_PYTHON/.test(error.message));
  }
  if (process.platform !== "win32") {
    f.save({ root: f.root, python: f.python });
    chmodSync(f.python, 0o600);
    assert.throws(() => f.resolve(), /executable/);
    chmodSync(f.python, 0o702);
    assert.throws(() => f.resolve(), { code: "NEXCUT_ENGINE_CONFIG_INVALID" });
    chmodSync(f.python, 0o700);
  }
  rmSync(f.entry);
  symlinkSync(f.python, f.entry);
  f.save({ root: f.root, python: f.python });
  assert.throws(() => f.resolve(), /inside codeRoot/);
});

test("absent engine without config returns actionable unavailable and never spawns", async t => {
  const s = setup(t, null);
  assert.deepEqual(await s.engine.ensure(), { state: "unavailable", code: "NEXCUT_ENGINE_NOT_CONFIGURED" });
  assert.equal(s.spawns.length, 0);
  assert.equal(s.readyCount(), 0);
});

for (const configured of [false, true]) {
  test(`compatible legacy external is reused, never launched/shut down (configured=${configured})`, async t => {
    const f = fixture(t);
    const s = setup(t, configured ? f.config : null, { fetchImpl: () => reply(legacy(f.root)) });
    assert.deepEqual(await s.engine.ensure(), { state: "ready", source: "external" });
    await s.engine.ensure();
    const copy = s.engine.status();
    copy.state = "failed";
    assert.equal(s.engine.status().state, "ready");
    assert.equal(s.readyCount(), 1);
    await s.engine.dispose();
    assert.equal(s.calls.length, 1);
    assert.equal(s.spawns.length, 0);
    assert.deepEqual(await s.engine.ensure(true), { state: "stopped" });
  });
}

test("unconfigured health cannot create launch configuration or accept an arbitrary nonexistent engine root", async t => {
  const f = fixture(t);
  const s = setup(t, null, { fetchImpl: () => reply(legacy(f.base)) });
  assert.equal((await s.engine.ensure()).code, "NEXCUT_ENGINE_INVALID_ROOT");
  assert.equal(s.spawns.length, 0);
});

for (const [name, response, code] of [
  ["root mismatch", f => reply(modern(f.base)), "NEXCUT_ENGINE_ROOT_MISMATCH"],
  ["protocol mismatch", f => reply({ ...modern(f.root), protocolVersion: 2 }), "NEXCUT_ENGINE_PROTOCOL_MISMATCH"],
  ["partial new protocol cannot downgrade to legacy", f => reply({ ...legacy(f.root), ready: true }), "NEXCUT_ENGINE_PROTOCOL_MISMATCH"],
  ["occupied HTTP port", () => new Response("not an engine", { status: 404 }), "NEXCUT_ENGINE_OCCUPIED_PORT"],
  ["malformed body", () => new Response("{private body"), "NEXCUT_ENGINE_INVALID_HEALTH"],
  ["oversized health", () => new Response("x".repeat(32769)), "NEXCUT_ENGINE_INVALID_HEALTH"],
  ["non-boolean features", f => reply({ ...modern(f.root), features: { localDirector: 1, localExtract: true } }), "NEXCUT_ENGINE_INVALID_HEALTH"],
  ["ambiguous network failure", () => { throw new TypeError("private network error"); }, "NEXCUT_ENGINE_PROBE_FAILED"],
]) {
  test(`${name} never authorizes spawn or shutdown`, async t => {
    const f = fixture(t);
    const s = setup(t, f.config, { fetchImpl: () => response(f) });
    assert.deepEqual(await s.engine.ensure(), { state: "incompatible", code });
    await s.engine.dispose();
    assert.equal(s.spawns.length, 0);
    assert.equal(s.calls.length, 1);
    assert.ok(!JSON.stringify(s.changes).includes("private"));
  });
}

test("new protocol external ready:false waits singleflight for readiness without spawning", async t => {
  clock(t);
  const f = fixture(t);
  let reads = 0;
  const s = setup(t, f.config, { fetchImpl: () => reply(modern(f.root, 999, ++reads >= 3)) });
  const first = s.engine.ensure();
  assert.equal(s.engine.ensure(), first);
  assert.deepEqual(await settle(t, first), { state: "ready", source: "external" });
  assert.equal(s.spawns.length, 0);
  assert.equal(s.readyCount(), 1);
  assert.deepEqual(s.changes.map(status => status.state), ["starting", "ready"]);
});

test("external starting endpoint that disappears times out without ever spawning", async t => {
  clock(t);
  const f = fixture(t);
  let reads = 0;
  const s = setup(t, f.config, { fetchImpl: () => ++reads === 1 ? reply(modern(f.root, 999, false)) : refused() });
  assert.equal((await settle(t, s.engine.ensure())).code, "NEXCUT_ENGINE_START_TIMEOUT");
  await s.engine.ensure();
  assert.equal(s.spawns.length, 0);
});

test("managed representative user path: singleflight launch, readiness, refresh, owner-authorized idle disposal", async t => {
  clock(t);
  const f = fixture(t), c = child();
  let reads = 0, postedToken;
  const s = setup(t, f.config, {
    spawnImpl: () => c,
    fetchImpl: (url, init) => {
      if (url.endsWith("shutdown")) { postedToken = init.headers["X-NexCut-Engine-Owner"]; return new Response(null, { status: 200 }); }
      if (++reads === 1) return refused();
      return reply(modern(f.root, c.pid, reads >= 3));
    },
  });
  const first = s.engine.ensure();
  assert.equal(s.engine.ensure(true), first);
  assert.deepEqual(await settle(t, first), { state: "ready", source: "managed" });
  assert.equal(s.readyCount(), 1);
  assert.equal(s.spawns.length, 1);
  const [python, args, options] = s.spawns[0];
  assert.equal(python, f.python);
  assert.deepEqual(args, ["-I", f.entry, "--port", "47321", "--data-root", f.root, "--owner-token-stdin"]);
  assert.equal(options.cwd, f.root);
  assert.equal(options.env.AUTOEDIT_ROOT, f.root);
  assert.equal(options.env.AUTOEDIT_PY, f.python);
  assert.equal(options.windowsHide, true);
  assert.equal(options.detached, true);
  assert.deepEqual(options.stdio, ["pipe", "ignore", "ignore"]);
  assert.equal(options.env.PYTHONPATH, undefined);
  const token = c.input.trim();
  assert.match(token, /^[a-f0-9]{64}$/);
  assert.equal(c.input, `${token}\n`);
  c.stderr.write(`${token} private stderr ${"x".repeat(64000)}`);
  assert.ok(!JSON.stringify({ args, options, statuses: s.changes, status: s.engine.status() }).includes(token));
  assert.ok(!JSON.stringify(s.engine).includes(token), "Private capability must not serialize from the supervisor");
  const disposal = s.engine.dispose();
  assert.equal(s.engine.dispose(), disposal);
  await disposal;
  assert.equal(postedToken, token);
  assert.equal(c.kills, 0);
  assert.equal(c.unrefs, 1);
  assert.equal(c.listenerCount("exit"), 0);
  assert.equal(c.stderr.listenerCount("data"), 0);
  assert.deepEqual(s.engine.status(), { state: "stopped" });
});

for (const legacyRace of [false, true]) {
  test(`compatible raced external stays external and never receives owner token (legacy=${legacyRace})`, async t => {
    clock(t);
    const f = fixture(t), c = child();
    let reads = 0;
    const s = setup(t, f.config, { spawnImpl: () => c, fetchImpl: () => ++reads === 1 ? refused() : reply(legacyRace ? legacy(f.root) : modern(f.root, 9876)) });
    assert.deepEqual(await settle(t, s.engine.ensure()), { state: "ready", source: "external" });
    c.emit("exit", 1, null);
    assert.equal(s.engine.status().state, "ready", "Losing launch must not invalidate the reused external endpoint");
    await s.engine.dispose();
    assert.ok(s.calls.every(call => call.init.method === "GET"));
    assert.equal(c.kills, 0);
  });
}

test("spawn error is handled, ordinary ensure does not restart, explicit retry can recover", async t => {
  clock(t);
  const f = fixture(t), firstChild = child(undefined), secondChild = child(4124);
  firstChild.pid = undefined;
  let live, launches = 0;
  const s = setup(t, f.config, {
    fetchImpl: () => live ? reply(modern(f.root, live.pid)) : refused(),
    spawnImpl: () => {
      if (++launches === 1) { queueMicrotask(() => firstChild.emit("error", new Error("private spawn failure"))); return firstChild; }
      live = secondChild;
      return secondChild;
    },
  });
  assert.equal((await settle(t, s.engine.ensure())).state, "failed");
  await s.engine.ensure();
  assert.equal(launches, 1);
  assert.deepEqual(await settle(t, s.engine.ensure(true)), { state: "ready", source: "managed" });
  assert.equal(launches, 2);
  assert.equal(s.readyCount(), 1);
});

test("synchronous spawn failure is code-only and requires explicit retry", async t => {
  const f = fixture(t);
  const s = setup(t, f.config, { spawnImpl: () => { throw new Error("private secret"); } });
  assert.equal((await s.engine.ensure()).code, "NEXCUT_ENGINE_START_FAILED");
  await s.engine.ensure();
  assert.equal(s.spawns.length, 1);
  assert.ok(!JSON.stringify(s.changes).includes("secret"));
});

test("owned startup timeout keeps unknown child and refuses even explicit duplicate launch", async t => {
  clock(t);
  const f = fixture(t), c = child();
  const s = setup(t, f.config, { spawnImpl: () => c });
  assert.equal((await settle(t, s.engine.ensure())).code, "NEXCUT_ENGINE_START_TIMEOUT");
  await settle(t, s.engine.ensure(true));
  assert.equal(s.spawns.length, 1);
  assert.equal(c.kills, 0);
  await s.engine.dispose();
  assert.equal(c.unrefs, 1);
});

test("owned ready process exit cleans monitor, marks failed, never auto-restarts", async t => {
  clock(t);
  const f = fixture(t), c = child();
  let reads = 0;
  const s = setup(t, f.config, { spawnImpl: () => c, fetchImpl: () => ++reads === 1 ? refused() : reply(modern(f.root)) });
  await settle(t, s.engine.ensure());
  c.emit("exit", 0, null);
  assert.equal(s.engine.status().state, "failed");
  assert.equal(s.engine.status().code, "NEXCUT_ENGINE_PROCESS_EXITED");
  assert.equal(c.listenerCount("exit"), 0);
  assert.equal(c.stderr.listenerCount("data"), 0);
  await s.engine.ensure();
  assert.equal(s.spawns.length, 1);
  const calls = s.calls.length;
  await s.engine.dispose();
  assert.equal(s.calls.length, calls);
});

for (const phase of ["before-probe", "in-probe", "after-spawn"]) {
  test(`dispose ${phase} cancels startup, prevents late spawn/ready and clears timers`, async t => {
    clock(t);
    const f = fixture(t), c = child();
    const gate = Promise.withResolvers();
    let reads = 0;
    const s = setup(t, f.config, {
      spawnImpl: () => c,
      fetchImpl: () => {
        reads++;
        if (phase === "in-probe") return gate.promise;
        return refused();
      },
    });
    const pending = s.engine.ensure();
    if (phase !== "before-probe") await flush();
    const disposal = s.engine.dispose();
    gate.resolve(reply(modern(f.root)));
    await settle(t, disposal);
    assert.deepEqual(await pending, { state: "stopped" });
    assert.equal(s.spawns.length, phase === "after-spawn" ? 1 : 0);
    assert.equal(s.readyCount(), 0);
    const calls = reads;
    t.mock.timers.tick(100_000);
    await flush();
    assert.equal(reads, calls);
    assert.equal(c.kills, 0);
  });
}

for (const shutdown of [409, 503, "timeout", "replaced", "startup-busy"]) {
  test(`dispose preserves busy/unknown own engine (${shutdown}), without kill or pipe destruction`, async t => {
    clock(t);
    const f = fixture(t), c = child();
    let reads = 0, disposing = false;
    const s = setup(t, f.config, {
      spawnImpl: () => c,
      fetchImpl: url => {
        if (url.endsWith("shutdown")) return shutdown === "timeout" ? new Promise(() => {}) : new Response(null, { status: typeof shutdown === "number" ? shutdown : 409 });
        if (++reads === 1) return refused();
        if (shutdown === "startup-busy" && !disposing) return reply(modern(f.root, c.pid, false));
        return reply(modern(f.root, disposing && shutdown === "replaced" ? 9999 : c.pid));
      },
    });
    if (shutdown === "startup-busy") {
      const pending = s.engine.ensure();
      await flush();
      disposing = true;
      await settle(t, s.engine.dispose());
      await pending;
    } else {
      await settle(t, s.engine.ensure());
      disposing = true;
      await settle(t, s.engine.dispose());
    }
    assert.equal(c.kills, 0);
    assert.equal(c.unrefs, 1);
    for (const stream of [c.stdout, c.stderr]) {
      assert.equal(stream.destroyed, false);
      assert.equal(stream.unrefs, 1);
    }
    if (shutdown === "replaced") assert.ok(s.calls.every(call => call.init.method === "GET"));
    assert.equal(s.engine.status().state, "stopped");
  });
}

test("probe header timeout alone permits one managed launch; body timeout never does", async t => {
  clock(t);
  const f = fixture(t), c = child();
  let reads = 0;
  const s = setup(t, f.config, { spawnImpl: () => c, fetchImpl: () => ++reads === 1 ? new Promise(() => {}) : reply(modern(f.root)) });
  assert.equal((await settle(t, s.engine.ensure())).source, "managed");
  assert.equal(s.spawns.length, 1);
  const blocked = setup(t, f.config, { fetchImpl: () => new Response(new ReadableStream({ start() {} })) });
  assert.equal((await settle(t, blocked.engine.ensure())).code, "NEXCUT_ENGINE_INVALID_HEALTH");
  assert.equal(blocked.spawns.length, 0);
});

test("onReady callback failure stays code-only, does not duplicate readiness or disrupt disposal", async t => {
  const f = fixture(t);
  let callbacks = 0;
  const s = setup(t, f.config, { fetchImpl: () => reply(modern(f.root)), onReady: async () => { callbacks++; throw new Error("private callback failure"); } });
  await s.engine.ensure();
  await flush();
  assert.equal(s.engine.status().code, "NEXCUT_ENGINE_READY_CALLBACK_FAILED");
  await s.engine.ensure();
  assert.equal(callbacks, 1);
  assert.ok(!JSON.stringify(s.changes).includes("private"));
});

test("losing startup child exits before external readiness and the bounded probe still reuses the winner", async t => {
  clock(t);
  const f = fixture(t), c = child();
  let reads = 0;
  const s = setup(t, f.config, {
    spawnImpl: () => { queueMicrotask(() => c.emit("exit", 1, null)); return c; },
    fetchImpl: () => ++reads === 1 ? refused() : reply(modern(f.root, 9876)),
  });
  assert.deepEqual(await settle(t, s.engine.ensure()), { state: "ready", source: "external" });
  assert.equal(s.spawns.length, 1);
  await s.engine.dispose();
  assert.ok(s.calls.every(call => call.init.method === "GET"));
});

test("an error with a live PID is uncertainty, not authorization to duplicate the process", async t => {
  clock(t);
  const f = fixture(t), c = child();
  const s = setup(t, f.config, {
    spawnImpl: () => { queueMicrotask(() => c.emit("error", new Error("private process error"))); return c; },
  });
  assert.equal((await settle(t, s.engine.ensure())).code, "NEXCUT_ENGINE_PROCESS_ERROR");
  await settle(t, s.engine.ensure(true));
  assert.equal(s.spawns.length, 1);
  await s.engine.dispose();
  assert.equal(c.unrefs, 1);
  assert.equal(c.kills, 0);
});

test("config schema rejects null and unsafe config file shapes without fallback", t => {
  const f = fixture(t);
  for (const value of [{ root: null, codeRoot: f.root, python: f.python }, { root: f.root, codeRoot: null, python: f.python }, { root: f.root, python: null }, { root: f.root, python: f.python, codeRoot: "" }]) {
    f.save(value);
    assert.throws(() => f.resolve(), { code: "NEXCUT_ENGINE_CONFIG_INVALID" });
  }
  f.save(" ".repeat(16385));
  assert.throws(() => f.resolve(), /16 KiB/);
  const file = join(f.dataDir, "nexcut-engine.json");
  rmSync(file);
  const target = join(f.base, "linked-config.json");
  writeFileSync(target, JSON.stringify({ root: f.root, python: f.python }));
  symlinkSync(target, file);
  assert.throws(() => f.resolve(), /regular file/);
});

test("health streams are cancelled when oversized or stalled; no spawn and no late work", async t => {
  clock(t);
  const f = fixture(t);
  for (const stalled of [false, true]) {
    let cancelled = 0;
    const stream = new ReadableStream({
      start(controller) { if (!stalled) controller.enqueue(new Uint8Array(32769)); },
      cancel() { cancelled++; },
    });
    const s = setup(t, f.config, { fetchImpl: () => new Response(stream) });
    assert.equal((await settle(t, s.engine.ensure())).state, "incompatible");
    await flush();
    assert.equal(cancelled, 1);
    assert.equal(s.spawns.length, 0);
    await s.engine.dispose();
  }
});

test("attached engine loss is observable without automatic spawn or task recovery", async t => {
  const f = fixture(t); let online = true;
  const s = setup(t, f.config, { fetchImpl: () => online ? reply(modern(f.root)) : refused() });
  assert.equal((await s.engine.ensure()).state, "ready");
  online = false;
  assert.equal((await s.engine.recheck()).code, "NEXCUT_ENGINE_CONNECTION_LOST");
  assert.equal((await s.engine.ensure()).state, "failed");
  assert.equal(s.spawns.length, 0);
});

test("Python virtualenv entry symlinks keep their invocation path after target validation", t => {
  if (process.platform === "win32") return;
  const f = fixture(t), bin = join(f.base, "venv", "bin");
  mkdirSync(bin, { recursive: true });
  const python = join(bin, "python"); symlinkSync(f.python, python);
  f.save({ root: f.root, python });
  assert.equal(f.resolve().python, python);
});

test("explicit retry reuses a retained child after startup timeout or transient loss", async t => {
  clock(t);
  const f = fixture(t), c = child(); let online = false;
  const s = setup(t, f.config, { spawnImpl: () => c, fetchImpl: () => online ? reply(modern(f.root,c.pid)) : refused() });
  assert.equal((await settle(t,s.engine.ensure())).code,"NEXCUT_ENGINE_START_TIMEOUT");
  online = true;
  assert.deepEqual(await settle(t,s.engine.ensure(true)),{state:"ready",source:"managed"});
  online = false;
  assert.equal((await settle(t,s.engine.recheck())).state,"failed");
  online = true;
  assert.equal((await settle(t,s.engine.ensure(true))).state,"ready");
  assert.equal(s.spawns.length,1);assert.equal(c.kills,0);
});

// A separate exact recording allowlist keeps the lifecycle-only setup() strict.
function recordingSetup(t, f) {
  const c = child(), requests = [];
  let healthReads = 0;
  const engine = new NexcutEngineSupervisor({
    config: f.config, probeTimeoutMs: 20, startTimeoutMs: 100, pollMs: 5,
    spawnImpl: () => c,
    fetchImpl: async (url, init) => {
      assert.equal(init.redirect, "error");
      if (url === `${BASE}/api/health`) {
        assert.equal(init.headers, undefined, "Health never carries ownership");
        return ++healthReads === 1 ? refused() : reply(modern(f.root, c.pid));
      }
      if (url === `${BASE}/api/runtime/shutdown`) {
        assert.equal(init.headers["X-NexCut-Engine-Owner"], c.input.trim());
        return new Response(null, { status: 200 });
      }
      const path = url.slice(BASE.length);
      assert.ok(url.startsWith(BASE) && (
        init.method === "POST" && ["/api/recordings/quote", "/api/recordings/transcriptions"].includes(path)
        || (init.method === "GET" || init.method === undefined) && /^\/api\/recordings\/transcriptions\/[A-Za-z0-9_-]{1,200}$/.test(path)
      ), "Only exact recording routes reach fixture HTTP");
      requests.push({ url, init });
      return reply({ fixture: path });
    },
  });
  t.after(() => engine.dispose());
  return { engine, c, requests };
}

test("recordingRequest permits exactly three routes; managed owner replaces all caller headers", async t => {
  clock(t);
  const f = fixture(t), s = recordingSetup(t, f);
  assert.deepEqual(await settle(t, s.engine.ensure()), { state: "ready", source: "managed" });
  const token = s.c.input.trim();
  assert.match(token, /^[a-f0-9]{64}$/);
  const routes = [
    ["/api/recordings/quote", "POST", JSON.stringify({ upload: "assets/uploads/own.mp4" })],
    ["/api/recordings/transcriptions", "POST", JSON.stringify({ confirmed: true, operationId: "stable-operation" })],
    ["/api/recordings/transcriptions/ASR_safe-42", "GET", undefined],
    [`/api/recordings/transcriptions/${"a".repeat(200)}`, undefined, undefined],
  ];
  const callerHeaders = { "X-NexCut-Engine-Owner": "caller-forged-owner", Authorization: "caller-secret", Cookie: "caller-cookie", "Content-Type": "text/plain", "X-Extra": "not-forwarded" };
  for (const [index, [path, method, body]] of routes.entries()) {
    const headers = index === 0 ? callerHeaders : index === 1 ? new Headers(callerHeaders) : Object.entries(callerHeaders);
    const controller = new AbortController();
    const response = await s.engine.recordingRequest(path, { ...(method ? { method } : {}), headers, ...(body !== undefined ? { body } : {}), signal: controller.signal, redirect: "follow" });
    assert.deepEqual(await response.json(), { fixture: path });
    const call = s.requests.at(-1);
    assert.equal(call.url, `${BASE}${path}`);
    assert.equal(call.init.method, method);
    assert.equal(call.init.body, body);
    assert.equal(call.init.signal, controller.signal);
    assert.deepEqual([...new Headers(call.init.headers)], [
      ...(body === undefined ? [] : [["content-type", "application/json"]]),
      ["x-nexcut-engine-owner", token],
    ]);
    assert.equal(call.init.redirect, "error");
  }
  assert.equal(callerHeaders["X-NexCut-Engine-Owner"], "caller-forged-owner", "Caller input is not mutated");
  assert.equal(s.requests.length, routes.length);
  assert.ok(!JSON.stringify(s.engine.status()).includes(token));
});

test("recordingRequest rejects every other method/path before HTTP, including unsafe job IDs", async t => {
  clock(t);
  const f = fixture(t), s = recordingSetup(t, f);
  await settle(t, s.engine.ensure());
  const invalid = [
    ["/api/recordings/quote", undefined], ["/api/recordings/quote", "GET"],
    ["/api/recordings/transcriptions", "GET"], ["/api/recordings/transcriptions/safe", "POST"],
    ["/api/recordings/transcriptions/safe", "DELETE"], ["/api/recordings/quote", "post"],
    ["/api/health", "POST"], ["/api/runtime/shutdown", "POST"],
    ["http://127.0.0.1:47321/api/recordings/quote", "POST"],
    ["https://foreign.invalid/api/recordings/quote", "POST"],
    ...["/", "?x=1", "#fragment", "/../quote", "/%2e%2e", "/a/b", "/a%2fb", "/a.b", "/a b", "/中文", "/" + "a".repeat(201), "//safe"].map(suffix => ["/api/recordings/transcriptions" + suffix, "GET"]),
    ["/api/recordings/quote/", "POST"], ["/api/recordings/quote?x=1", "POST"],
  ];
  for (const [path, method] of invalid) {
    await assert.rejects(s.engine.recordingRequest(path, { ...(method ? { method } : {}) }), /endpoint is not permitted/, `${method ?? "default GET"} ${path}`);
  }
  assert.equal(s.requests.length, 0);
});

test("recordingRequest denies absent ownership, attached external, not-ready owned and disposed engines without HTTP", async t => {
  clock(t);
  const f = fixture(t);
  const deny = async engine => {
    for (const [path, method] of [["/api/recordings/quote", "POST"], ["/api/recordings/transcriptions", "POST"], ["/api/recordings/transcriptions/safe", "GET"]]) {
      await assert.rejects(engine.recordingRequest(path, { method, headers: { "X-NexCut-Engine-Owner": "forged" } }), /requires the managed engine/);
    }
  };
  const unowned = setup(t, f.config);
  await deny(unowned.engine);
  assert.equal(unowned.calls.length, 0);
  assert.equal(unowned.spawns.length, 0);
  const external = setup(t, f.config, { fetchImpl: () => reply(modern(f.root, 9876)) });
  assert.deepEqual(await external.engine.ensure(), { state: "ready", source: "external" });
  const externalCalls = external.calls.length;
  await deny(external.engine);
  assert.equal(external.calls.length, externalCalls);
  let raceReads = 0;
  const raced = setup(t, f.config, { spawnImpl: () => child(), fetchImpl: () => ++raceReads === 1 ? refused() : reply(modern(f.root, 9876)) });
  assert.deepEqual(await settle(t, raced.engine.ensure()), { state: "ready", source: "external" });
  const racedCalls = raced.calls.length;
  await deny(raced.engine);
  assert.equal(raced.calls.length, racedCalls, "A retained losing child does not authorize the attached external engine");
  const retained = setup(t, f.config, { spawnImpl: () => child() });
  assert.equal((await settle(t, retained.engine.ensure())).code, "NEXCUT_ENGINE_START_TIMEOUT");
  const retainedCalls = retained.calls.length;
  await deny(retained.engine);
  assert.equal(retained.calls.length, retainedCalls);
  const managed = recordingSetup(t, f);
  await settle(t, managed.engine.ensure());
  const disposal = managed.engine.dispose();
  await deny(managed.engine);
  await disposal;
  await deny(managed.engine);
  assert.equal(managed.requests.length, 0);
});

// Installed builds: an engine left on the port with another runtime (seen 2026-12-08: an orphan
// without AUTOEDIT_BUNDLED_BACKEND=qwen-cloud failed every render) must not be reused.
const cloudConfig = f => ({ ...f.config, bundled: { backend: "qwen-cloud", asrPython: f.python, ffmpeg: f.python, ffprobe: f.python, manifest: join(f.root, "runtime", "runtime.json") } });
const engineCommand = "/Applications/NexCut.app/Contents/Resources/nexcut-engine/runtime/python/bin/python3 -I tools/engine.py --port 47321";

function staleSetup(t, f, { busy = false, command = engineCommand, exits = true, backend } = {}) {
  const c = child(5555), signals = [], looked = [];
  let stopped = false;
  const s = setup(t, cloudConfig(f), {
    spawnImpl: () => c,
    processCommandImpl: async pid => { looked.push(pid); return command; },
    signalImpl: (pid, signal) => { signals.push([pid, signal]); if (exits) stopped = true; },
    fetchImpl: url => {
      if (url.endsWith("/api/runtime/state")) return reply({ busy });
      if (url.endsWith("/api/runtime/shutdown")) return new Response(null, { status: 409 });
      if (!stopped) return reply({ ...modern(f.root, 4123), ...(backend ? { backend } : {}) });
      if (!s.spawns.length) return refused();
      return reply({ ...modern(f.root, c.pid), backend: "qwen-cloud" });
    },
  });
  return { ...s, c, signals, looked };
}

for (const backend of [undefined, "source", "local"]) {
  test(`idle engine with the wrong runtime (${backend ?? "unreported"}) is stopped once and replaced by a managed one`, async t => {
    clock(t);
    const f = fixture(t);
    const s = staleSetup(t, f, { backend });
    assert.deepEqual(await settle(t, s.engine.ensure()), { state: "ready", source: "managed" });
    assert.deepEqual(s.looked, [4123]);
    assert.deepEqual(s.signals, [[4123, "SIGTERM"]]);
    assert.equal(s.spawns.length, 1);
    assert.equal(s.spawns[0][2].env.AUTOEDIT_BUNDLED_BACKEND, "qwen-cloud");
    assert.ok(s.calls.some(call => call.url.endsWith("/api/runtime/state")));
    assert.equal(s.calls.filter(call => call.url.endsWith("/api/runtime/state")).every(call => call.init.headers === undefined), true, "No owner token to a stale engine");
  });
}

for (const [name, options, code] of [
  ["busy", { busy: true }, "NEXCUT_ENGINE_STALE_BUSY"],
  ["not a Python engine process", { command: "/usr/bin/some-other-server --port 47321" }, "NEXCUT_ENGINE_STALE_UNVERIFIED"],
  ["unreadable", { command: null }, "NEXCUT_ENGINE_STALE_UNVERIFIED"],
]) {
  test(`wrong-runtime engine that is ${name} is left alone and reported`, async t => {
    clock(t);
    const f = fixture(t);
    const s = staleSetup(t, f, options);
    assert.deepEqual(await settle(t, s.engine.ensure()), { state: "incompatible", code });
    assert.deepEqual(s.signals, []);
    assert.equal(s.spawns.length, 0);
  });
}

test("wrong-runtime engine that ignores SIGTERM is reported, never killed harder or duplicated", async t => {
  clock(t);
  const f = fixture(t);
  const s = staleSetup(t, f, { exits: false });
  assert.deepEqual(await settle(t, s.engine.ensure(), 200), { state: "incompatible", code: "NEXCUT_ENGINE_STALE_STOP_FAILED" });
  assert.deepEqual(s.signals, [[4123, "SIGTERM"]]);
  assert.equal(s.spawns.length, 0);
});

test("legacy engine without a pid cannot be replaced in an installed build", async t => {
  const f = fixture(t);
  const legacyOnly = setup(t, cloudConfig(f), {
    processCommandImpl: async () => { throw new Error("must not inspect"); },
    signalImpl: () => { throw new Error("must not signal"); },
    fetchImpl: () => reply(legacy(f.root)),
  });
  assert.deepEqual(await legacyOnly.engine.ensure(), { state: "incompatible", code: "NEXCUT_ENGINE_BACKEND_MISMATCH" });
  assert.equal(legacyOnly.spawns.length, 0);
});

test("engine already running the bundled runtime is reused without inspection", async t => {
  const f = fixture(t);
  const s = setup(t, cloudConfig(f), {
    processCommandImpl: async () => { throw new Error("must not inspect"); },
    signalImpl: () => { throw new Error("must not signal"); },
    fetchImpl: () => reply({ ...modern(f.root), backend: "qwen-cloud" }),
  });
  assert.deepEqual(await s.engine.ensure(), { state: "ready", source: "external" });
  assert.equal(s.calls.length, 1);
});

test("attached engine whose runtime changes is reported on recheck", async t => {
  const f = fixture(t);
  let backend = "qwen-cloud";
  const s = setup(t, cloudConfig(f), { fetchImpl: () => reply({ ...modern(f.root), backend }) });
  assert.equal((await s.engine.ensure()).state, "ready");
  backend = "source";
  assert.deepEqual(await s.engine.recheck(), { state: "incompatible", source: "external", code: "NEXCUT_ENGINE_BACKEND_MISMATCH" });
});

test("engine command check only accepts a Python process running engine.py", () => {
  assert.equal(isEngineCommand(engineCommand), true);
  assert.equal(isEngineCommand("python3 /x/tools/engine.py"), true);
  assert.equal(isEngineCommand("C:\\nexcut\\python.exe -I C:\\nexcut\\tools\\engine.py --port 47321"), true);
  assert.equal(isEngineCommand("python3 tools/engine.py.bak"), false);
  assert.equal(isEngineCommand("node server.js engine.py"), false);
  assert.equal(isEngineCommand("python3 -m http.server 47321"), false);
});
