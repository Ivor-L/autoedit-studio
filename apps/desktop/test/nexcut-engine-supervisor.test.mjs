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
const { NexcutEngineSupervisor } = await import("../electron/main/nexcut-engine/supervisor.ts");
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
      assert.ok(url === `${BASE}/api/health` || url === `${BASE}/api/runtime/shutdown`);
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
