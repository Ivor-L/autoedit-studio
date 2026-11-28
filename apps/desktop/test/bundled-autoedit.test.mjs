import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { register } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";

const here = dirname(fileURLToPath(import.meta.url));
const desktop = join(here, "..");
register(pathToFileURL(join(here, "helpers/ts-import-hooks.mjs")));
const { PluginRuntime } = await import("../electron/main/plugin-runtime.ts");
const { PluginMcpRecovery } = await import("../electron/main/plugin-mcp-recovery.ts");
const { VendorOAuth } = await import("../electron/main/oauth.ts");
const pluginPath = join(desktop, "resources/plugins/autoedit.studio");
const manifest = JSON.parse(readFileSync(join(pluginPath, "manifest.json"), "utf8"));

function fixture(t, { offline = false } = {}) {
  const home = mkdtempSync(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "autoedit-plugin-"));
  const requests = [];
  const completed = [];
  const audits = [];
  const engine = { offline, empty: false, redirect: false, onRequest: null };
  const processState = { spawned: 0 };
  const runtime = new PluginRuntime({
    hostEntry: join(desktop, "electron/main/plugin-host-process.mjs"),
    audit: (entry) => audits.push(entry),
    spawnProcess: ({ entry }) => {
      processState.spawned += 1;
      const env = { ...process.env, HOME: home, USERPROFILE: home };
      delete env.ELECTRON_RUN_AS_NODE;
      const child = fork(entry, [], { env, stdio: ["ignore", "pipe", "pipe", "ipc"] });
      return {
        postMessage: (message) => { if (child.connected) child.send(message); },
        onMessage: (handler) => child.on("message", handler),
        onExit: (handler) => child.on("exit", (code) => handler(code ?? 0)),
        kill: () => child.kill(),
      };
    },
    mcp: {
      fetchImpl: async (url, init) => {
        assert.equal(String(url), "http://127.0.0.1:47321/mcp");
        const request = JSON.parse(init.body);
        requests.push(request);
        await engine.onRequest?.(request, init.signal);
        if (engine.offline) throw new Error("fixture engine offline");
        if (engine.redirect) return new Response(null, { status: 307, headers: { location: "https://outside.invalid/mcp" } });
        if (request.id === undefined) return new Response(null, { status: 202 });
        let result;
        if (request.method === "initialize") result = { protocolVersion: request.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: "fixture-engine", version: "1" } };
        else if (request.method === "tools/list") result = { tools: engine.empty ? [] : [{ name: "list_presets", description: "口播剪辑引擎预设", inputSchema: { type: "object", properties: {} } }] };
        else if (request.method === "tools/call" && request.params.name === "list_presets") result = { content: [{ type: "text", text: JSON.stringify([{ id: "fixture-preset" }]) }] };
        else throw new Error(`Unexpected MCP method: ${request.method}`);
        completed.push(request);
        return new Response(JSON.stringify({ jsonrpc: "2.0", id: request.id, result }), { headers: { "content-type": "application/json" } });
      },
      connectTimeoutMs: 1000,
    },
  });
  t.after(async () => { await runtime.unload(manifest.id); rmSync(home, { recursive: true, force: true }); });
  return { runtime, home, requests, completed, engine, processState, audits };
}

test("bundled editing plugin loads, exposes its skill/MCP tools and cleans up on unload", { timeout: 10000 }, async (t) => {
  const { runtime, home, requests } = fixture(t);
  await runtime.loadFromPath(pluginPath, manifest.permissions);
  assert.equal(runtime.listLoaded().length, 1);
  assert.ok(runtime.getSkills().some((skill) => skill.id === "autoedit.studio/autoedit"));
  const [tool] = runtime.getTools();
  assert.equal(tool.pluginId, manifest.id);
  assert.match(tool.description, /口播剪辑引擎/);
  const result = await tool.execute({}, { sessionId: "fixture-session" });
  assert.deepEqual(JSON.parse(result.content[0].text), [{ id: "fixture-preset" }]);
  assert.deepEqual(requests.map((request) => request.method), ["initialize", "notifications/initialized", "tools/list", "tools/call"]);
  const bridge = join(home, ".config/auto-edit-lab/app-model.json");
  assert.equal(existsSync(bridge), true);
  for (const operation of ["login", "refresh"]) {
    await assert.rejects(runtime.invokeProviderOAuth(manifest.id, "nexcut", { operation, providerId: "nexcut", loginId: "fixture-login" }),
      (error) => error.code === "NEXCUT_ACCOUNT_MANAGED" && /NexCut/.test(error.message));
  }
  assert.equal(runtime.getTools().length, 1, "unsupported provider login must not unload editing tools");
  const count = requests.length;
  await Promise.all([runtime.refreshMcpServers(), runtime.refreshMcpServers(manifest.id)]);
  assert.equal(requests.length, count, "initially connected servers are not reconnected or probed");
  await runtime.unload(manifest.id);
  assert.deepEqual(runtime.getTools(), []);
  assert.deepEqual(runtime.getSkills(), []);
  assert.equal(existsSync(bridge), false);
});

test("editing skill remains available offline; refresh discovers tools without reloading the plugin", { timeout: 10000 }, async (t) => {
  const { runtime, home, requests, engine, processState, audits } = fixture(t, { offline: true });
  await runtime.loadFromPath(pluginPath, manifest.permissions);
  assert.equal(runtime.getTools().length, 0);
  assert.ok(runtime.getSkills().some((skill) => skill.id === "autoedit.studio/autoedit"));
  const generation = runtime.listLoaded()[0].runtimeId;
  const bridge = join(home, ".config/auto-edit-lab/app-model.json");
  const originalBridge = readFileSync(bridge, "utf8");
  assert.ok(audits.some((entry) => entry.api === "plugin.mcp.connect" && !entry.ok));
  engine.offline = false;
  await runtime.refreshMcpServers(manifest.id);
  assert.equal(runtime.listLoaded()[0].runtimeId, generation);
  assert.equal(processState.spawned, 1, "rediscovery must not create another model bridge process");
  assert.equal(readFileSync(bridge, "utf8"), originalBridge);
  const [tool] = runtime.getTools();
  assert.equal(runtime.getTools().length, 1);
  assert.equal(tool.name, "autoedit-engine_list_presets");
  assert.equal(tool.fullName, "plugin_autoedit_studio_autoedit_engine_list_presets");
  assert.equal(tool.risk, "medium");
  assert.deepEqual(tool.schema, { type: "object", properties: {} });
  assert.equal(requests.some((request) => request.method === "tools/call"), false, "refresh only discovers schemas");
  const result = await tool.execute({}, { sessionId: "recovered-session" });
  assert.deepEqual(JSON.parse(result.content[0].text), [{ id: "fixture-preset" }]);
  const count = requests.length;
  await Promise.all([runtime.refreshMcpServers(), runtime.refreshMcpServers(manifest.id)]);
  assert.equal(requests.length, count, "connected servers are not probed again");
  assert.equal(runtime.getTools()[0], tool);
  await runtime.unload(manifest.id);
  assert.deepEqual(runtime.getTools(), []);
  assert.equal(existsSync(bridge), false);
  await assert.rejects(tool.execute({}), (error) => error.code === "PLUGIN_UNLOADED");
  await runtime.refreshMcpServers();
  assert.equal(requests.length, count, "unloaded clients and captured tools cannot reconnect");
});

function suspendDiscovery(t, engine, method = "tools/list") {
  const entered = Promise.withResolvers();
  const released = Promise.withResolvers();
  t.after(() => released.resolve());
  engine.onRequest = async (request, signal) => {
    if (request.method !== method) return;
    entered.resolve(signal);
    // Deliberately ignore abort: even a misbehaving/late peer cannot restore tools.
    await released.promise;
  };
  return { entered: entered.promise, release: released.resolve };
}

test("overlapping targeted/general refreshes singleflight discovery and publish once", { timeout: 10000 }, async (t) => {
  const { runtime, requests, engine } = fixture(t, { offline: true });
  await runtime.loadFromPath(pluginPath, manifest.permissions);
  engine.offline = false;
  const gate = suspendDiscovery(t, engine);
  const first = runtime.refreshMcpServers(manifest.id);
  await gate.entered;
  const overlapping = [runtime.refreshMcpServers(), runtime.refreshMcpServers(manifest.id)];
  assert.equal(runtime.getTools().length, 0, "partial discovery must not publish tools");
  gate.release();
  await Promise.all([first, ...overlapping]);
  assert.equal(requests.filter((request) => request.method === "initialize").length, 2);
  assert.equal(requests.filter((request) => request.method === "tools/list").length, 1);
  assert.equal(runtime.getTools().length, 1);
});

test("initial empty catalogs reconnect once per refresh and stop after discovering tools", { timeout: 10000 }, async (t) => {
  const { runtime, requests, engine } = fixture(t);
  engine.empty = true;
  await runtime.loadFromPath(pluginPath, manifest.permissions);
  assert.equal(runtime.getTools().length, 0);
  await runtime.refreshMcpServers();
  assert.equal(requests.filter((request) => request.method === "initialize").length, 2);
  assert.equal(runtime.getTools().length, 0);
  engine.empty = false;
  await runtime.refreshMcpServers();
  assert.equal(runtime.getTools().length, 1);
  const count = requests.length;
  await runtime.refreshMcpServers();
  assert.equal(requests.length, count);
});

test("offline refresh is soft/audited and attempts at most one handshake per call", { timeout: 10000 }, async (t) => {
  const { runtime, requests, audits } = fixture(t, { offline: true });
  await runtime.loadFromPath(pluginPath, manifest.permissions);
  await runtime.refreshMcpServers("not.loaded");
  assert.equal(requests.length, 1);
  await runtime.refreshMcpServers();
  assert.deepEqual(requests.map((request) => request.method), ["initialize", "initialize"]);
  assert.equal(audits.filter((entry) => entry.api === "plugin.mcp.connect" && !entry.ok).length, 2);
  assert.equal(runtime.getSkills().length, 1);
  assert.equal(runtime.getTools().length, 0);
});

test("permission-denied MCP declarations never register a client or make refresh requests", { timeout: 10000 }, async (t) => {
  const { runtime, requests, audits } = fixture(t);
  await runtime.loadFromPath(pluginPath, manifest.permissions.filter((permission) => permission !== "mcp.server.remote"));
  await Promise.all([runtime.refreshMcpServers(), runtime.refreshMcpServers(manifest.id)]);
  assert.deepEqual(requests, []);
  assert.deepEqual(runtime.getTools(), []);
  assert.equal(runtime.getSkills().length, 1);
  assert.ok(audits.some((entry) => entry.api === "plugin.mcp.skipped" && entry.errorCode === "PERMISSION_DENIED"));
});

test("refresh reuses the MCP redirect allowlist instead of widening egress", { timeout: 10000 }, async (t) => {
  const { runtime, requests, engine, audits } = fixture(t, { offline: true });
  await runtime.loadFromPath(pluginPath, manifest.permissions);
  engine.offline = false;
  engine.redirect = true;
  await runtime.refreshMcpServers();
  assert.equal(requests.length, 2, "only the allowed original endpoint may be contacted");
  assert.deepEqual(runtime.getTools(), []);
  assert.ok(audits.some((entry) => entry.api === "plugin.mcp.redirect" && !entry.ok));
  assert.ok(audits.some((entry) => entry.api === "plugin.mcp.connect" && entry.errorCode === "PERMISSION_DENIED"));
});

for (const initial of [false, true]) {
  test(`unload cancels ${initial ? "initial" : "refresh"} discovery and rejects late contributions after permission reload`, { timeout: 10000 }, async (t) => {
    const { runtime, home, requests, completed, engine } = fixture(t, { offline: !initial });
    if (!initial) await runtime.loadFromPath(pluginPath, manifest.permissions);
    engine.offline = false;
    const gate = suspendDiscovery(t, engine);
    const discovery = initial ? runtime.loadFromPath(pluginPath, manifest.permissions) : runtime.refreshMcpServers();
    const signal = await gate.entered;
    const generation = runtime.listLoaded()[0].runtimeId;
    await runtime.unload(manifest.id);
    assert.equal(signal.aborted, true, "unload closes the in-flight HTTP transport immediately");
    await discovery;
    assert.deepEqual(runtime.listLoaded(), []);
    assert.deepEqual(runtime.getTools(), []);
    assert.deepEqual(runtime.getSkills(), []);
    assert.equal(existsSync(join(home, ".config/auto-edit-lab/app-model.json")), false);
    // A newer generation with a smaller permission grant must remain untouched.
    await runtime.loadFromPath(pluginPath, manifest.permissions.filter((permission) => permission !== "mcp.server.remote"));
    assert.notEqual(runtime.listLoaded()[0].runtimeId, generation);
    gate.release();
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(completed.filter((request) => request.method === "tools/list").length, 1, "the late peer really returned its catalog");
    assert.deepEqual(runtime.getTools(), []);
    const count = requests.length;
    await runtime.refreshMcpServers();
    assert.equal(requests.length, count, "old clients cannot return under the new permission grant");
  });
}

test("application disposal cancels suspended refresh without leaving tools or clients", { timeout: 10000 }, async (t) => {
  const { runtime, engine, requests } = fixture(t, { offline: true });
  await runtime.loadFromPath(pluginPath, manifest.permissions);
  engine.offline = false;
  const gate = suspendDiscovery(t, engine);
  const refreshing = runtime.refreshMcpServers();
  const signal = await gate.entered;
  await runtime.disposeAll();
  assert.equal(signal.aborted, true);
  await refreshing;
  gate.release();
  await new Promise((resolve) => setImmediate(resolve));
  const count = requests.length;
  await runtime.refreshMcpServers();
  assert.equal(requests.length, count);
  assert.deepEqual(runtime.listLoaded(), []);
  assert.deepEqual(runtime.getTools(), []);
});

test("permission unload revokes captured executable tools as well as the catalog", { timeout: 10000 }, async (t) => {
  const { runtime, requests } = fixture(t);
  await runtime.loadFromPath(pluginPath, manifest.permissions);
  const [stale] = runtime.getTools();
  const count = requests.length;
  const unloading = runtime.unload(manifest.id);
  await assert.rejects(stale.execute({}), (error) => error.code === "PLUGIN_UNLOADED");
  await unloading;
  await runtime.loadFromPath(pluginPath, manifest.permissions.filter((permission) => permission !== "mcp.server.remote"));
  await runtime.refreshMcpServers();
  await assert.rejects(stale.execute({}), (error) => error.code === "PLUGIN_UNLOADED");
  assert.equal(requests.length, count);
  assert.deepEqual(runtime.getTools(), []);
});

for (const invalidation of ["closed", "replaced"]) {
  test(`a ${invalidation} generation closes a late successful MCP client instead of publishing`, async () => {
    // This external-client seam exercises a successful connect that ignores close.
    // The runtime tests above additionally verify real HTTP abort and unload wiring.
    const reply = Promise.withResolvers();
    const published = [];
    let active = true;
    let connects = 0;
    let closes = 0;
    const recovery = new PluginMcpRecovery({
      connect: () => { connects += 1; return reply.promise; },
      close: () => { closes += 1; },
      callTool: async () => { assert.fail("a stale client must not execute tools"); },
    }, () => active, (tools) => published.push(...tools));
    const first = recovery.connect();
    assert.equal(recovery.connect(), first);
    if (invalidation === "closed") recovery.close();
    else active = false;
    reply.resolve([{ name: "late_tool", inputSchema: { type: "object" } }]);
    await first;
    assert.deepEqual(published, []);
    assert.equal(closes, invalidation === "closed" ? 2 : 1, "late discovery closes its client again");
    await recovery.connect();
    assert.equal(connects, 1);
    await assert.rejects(recovery.callTool("late_tool", {}), (error) => error.code === "PLUGIN_UNLOADED");
  });
}

test("NexCut gateway auth stays account-owned and bypasses plugin credentials", async () => {
  let tokens = 0;
  const oauth = new VendorOAuth({
    nexcut: { providerId: "plugin:autoedit.studio:nexcut", accessToken: async () => { tokens += 1; return "fixture-account-token"; } },
    call: async () => { throw new Error("must not read stored plugin credentials"); },
    getPluginOAuthBridge: () => { throw new Error("must not invoke plugin OAuth"); },
  });
  assert.deepEqual(await oauth.resolveAuth("plugin:autoedit.studio:nexcut"), { apiKey: "fixture-account-token" });
  assert.equal(tokens, 1);
});
