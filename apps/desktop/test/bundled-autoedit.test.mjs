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
const { VendorOAuth } = await import("../electron/main/oauth.ts");
const pluginPath = join(desktop, "resources/plugins/autoedit.studio");
const manifest = JSON.parse(readFileSync(join(pluginPath, "manifest.json"), "utf8"));

function fixture(t, { offline = false } = {}) {
  const home = mkdtempSync(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "autoedit-plugin-"));
  const requests = [];
  const runtime = new PluginRuntime({
    hostEntry: join(desktop, "electron/main/plugin-host-process.mjs"),
    spawnProcess: ({ entry }) => {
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
        if (offline) throw new Error("fixture engine offline");
        if (request.id === undefined) return new Response(null, { status: 202 });
        let result;
        if (request.method === "initialize") result = { protocolVersion: request.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: "fixture-engine", version: "1" } };
        else if (request.method === "tools/list") result = { tools: [{ name: "list_presets", description: "口播剪辑引擎预设", inputSchema: { type: "object", properties: {} } }] };
        else if (request.method === "tools/call" && request.params.name === "list_presets") result = { content: [{ type: "text", text: JSON.stringify([{ id: "fixture-preset" }]) }] };
        else throw new Error(`Unexpected MCP method: ${request.method}`);
        return new Response(JSON.stringify({ jsonrpc: "2.0", id: request.id, result }), { headers: { "content-type": "application/json" } });
      },
      connectTimeoutMs: 1000,
    },
  });
  t.after(async () => { await runtime.unload(manifest.id); rmSync(home, { recursive: true, force: true }); });
  return { runtime, home, requests };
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
  await runtime.unload(manifest.id);
  assert.deepEqual(runtime.getTools(), []);
  assert.deepEqual(runtime.getSkills(), []);
  assert.equal(existsSync(bridge), false);
});

test("editing skill remains available with the engine offline; reload discovers it when back", { timeout: 10000 }, async (t) => {
  const unavailable = fixture(t, { offline: true });
  await unavailable.runtime.loadFromPath(pluginPath, manifest.permissions);
  assert.equal(unavailable.runtime.getTools().length, 0);
  assert.ok(unavailable.runtime.getSkills().some((skill) => skill.id === "autoedit.studio/autoedit"));
  await unavailable.runtime.unload(manifest.id);
  const ready = fixture(t);
  await ready.runtime.loadFromPath(pluginPath, manifest.permissions);
  assert.equal(ready.runtime.getTools().length, 1);
});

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
