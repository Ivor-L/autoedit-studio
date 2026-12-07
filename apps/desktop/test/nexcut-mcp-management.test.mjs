import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";

const root = new URL("../../../", import.meta.url).pathname;
const { build } = createRequire(join(root, "packages/agent-runtime/package.json"))("esbuild");
const scratch = process.env.PI_SCRATCH_DIR;
assert.ok(scratch, "PI_SCRATCH_DIR must isolate all candidate state");
const temp = await mkdtemp(join(scratch, "editing-management-"));
const bundle = join(temp, "management.mjs");
await build({
  stdin: { contents: `export * from "./apps/desktop/electron/main/ipc/nexcut-mcp-ipc";
    export * from "./apps/desktop/electron/main/nexcut-mcp/lifecycle";
    export * from "./apps/desktop/electron/main/nexcut-mcp/service";
    export * from "./apps/desktop/electron/main/bootstrap/confirmed-quit";
    export { createMcpControlController } from "./apps/desktop/electron/main/mcp-control";
    export { IPC, IPC_WHITELIST } from "@pi-desktop/shared";`, resolveDir: root, loader: "ts" },
  bundle: true, platform: "node", format: "esm", outfile: bundle,
  alias: { "@pi-desktop/shared": join(root, "packages/shared/src/index.ts") },
});
const { registerNexcutMcpIpc, createNexcutMcpProtection, disableNexcutMcpForLogout,
  NexcutMcpService, IPC, IPC_WHITELIST, createMcpControlController, onConfirmedQuit, runConfirmedQuitTeardown, resetConfirmedQuitForTests } = await import(pathToFileURL(bundle));
test.after(() => rm(temp, { recursive: true, force: true }));

const response = (data, status = 200) => new Response(JSON.stringify({ ok: status === 200, data }), { status });
async function fixture(t) {
  const dataDir = await mkdtemp(join(temp, "state-"));
  let loggedIn = true, revocationFails = false, revoked = false;
  const requests = [], grants = [];
  const deviceSecret = "synthetic-device-" + "a".repeat(40);
  const account = { loggedIn: async () => loggedIn,
    accessToken: async () => `header.${Buffer.from(JSON.stringify({ sub: "owner" })).toString("base64url")}.signature`,
    expireAccessToken: async () => {}, apiBase: async () => "https://fixture.invalid" };
  const service = new NexcutMcpService({ dataDir, account, pollIntervalMs: 60_000,
    protect: plain => Buffer.from("encrypted:" + plain).toString("base64"),
    unprotect: cipher => Buffer.from(cipher, "base64").toString().slice(10),
    fetchImpl: async (url, init = {}) => {
      const path = new URL(url).pathname;
      assert.equal(new URL(url).origin, "https://fixture.invalid");
      assert.equal(init.redirect, "error");
      requests.push({ path, method: init.method });
      if (path.endsWith("/devices")) return response({ device_id: "device-fixture", device_secret: deviceSecret });
      assert.equal(new Headers(init.headers).get("X-Nexcut-Device-Secret"), deviceSecret);
      if (path.endsWith("/poll")) return response({ call: null });
      if (init.method === "PATCH") {
        if (revocationFails) return response({}, 503);
        if (JSON.parse(init.body).enabled === false) { revoked = true; for (const grant of grants) grant.revoked = true; }
        return response({});
      }
      if (path.endsWith("/grants") && init.method === "POST") {
        const input = JSON.parse(init.body), grantId = "grant-" + (grants.length + 1);
        grants.push({ grant_id: grantId, name: input.name, allow_edits: input.allow_edits, expires_at: "2027-03-01T00:00:00Z", revoked: false });
        return response({ grant_id: grantId, token: "synthetic-once-" + grantId, mcp_url: "https://fixture.invalid/mcp", expires_at: "2027-03-01T00:00:00Z" });
      }
      if (path.endsWith("/grants")) return response({ grants });
      if (init.method === "DELETE") { grants.find(grant => path.endsWith("/" + grant.grant_id)).revoked = true; return response({ revoked: true }); }
      throw new Error("Unexpected synthetic gateway operation");
    },
  });
  t.after(() => service.dispose());
  const handlers = new Map();
  registerNexcutMcpIpc({ service, logout: async () => {
    assert.equal(revoked, true, "device must be remotely revoked before OAuth logout");
    loggedIn = false;
    return { loggedIn: false };
  }, registrar: {
    handleWithEvent: (channel, handler) => handlers.set(channel, handler),
    assertMainWindowSender: event => { if (event.sender?.id !== 7) throw Object.assign(new Error("Untrusted"), { errorCode: "PERMISSION_DENIED" }); },
  } });
  const frame = { url: "file:///fixture/index.html" };
  const trusted = { senderFrame: frame, sender: { id: 7, mainFrame: frame, getURL: () => frame.url } };
  const call = (name, ...args) => handlers.get(IPC.invoke[name])(trusted, ...args);
  return { service, handlers, trusted, call, dataDir, requests, grants,
    revokeFails: value => { revocationFails = value; }, revoked: () => revoked,
    logout: () => { loggedIn = false; } };
}

test("real connector through trusted IPC: enable, read/edit grants, revoke, disable", async t => {
  const f = await fixture(t);
  assert.equal((await f.call("nexcutMcpStatus")).enabled, false);
  assert.equal(f.requests.length, 0);
  await f.call("nexcutMcpConfigure", { enabled: true, allowEdits: false, name: " My computer " });
  assert.equal((await f.call("nexcutMcpStatus")).name, "My computer");
  await assert.rejects(f.call("nexcutMcpCreateGrant", { name: "client", allowEdits: true }));
  const created = await f.call("nexcutMcpCreateGrant", { name: "client", allowEdits: false });
  assert.ok(created.token);
  const listed = await f.call("nexcutMcpGrants");
  assert.equal(listed[0].allowEdits, false);
  assert.equal(JSON.stringify(listed).includes(created.token), false);
  assert.equal((await readFile(join(f.dataDir, "nexcut-mcp/device.json"), "utf8")).includes(created.token), false);
  await f.call("nexcutMcpConfigure", { enabled: true, allowEdits: true, name: "My computer" });
  assert.ok((await f.call("nexcutMcpCreateGrant", { name: "editor", allowEdits: true })).token);
  await f.call("nexcutMcpRevokeGrant", created.grantId);
  assert.equal((await f.call("nexcutMcpGrants"))[0].revoked, true);
  assert.deepEqual(await f.call("nexcutLogout"), { loggedIn: false });
  assert.equal(f.revoked(), true, "disable happens while OAuth is still present");
  assert.equal((await f.service.status()).enabled, false);
});

test("all management/logout handlers deny foreign, missing, nested and wrong-URL frames before side effects", async t => {
  const f = await fixture(t);
  for (const [channel, handler] of f.handlers) {
    assert.ok(IPC_WHITELIST.has(channel), "preload whitelist includes editing management");
    const events = [{}, { ...f.trusted, sender: { ...f.trusted.sender, id: 8 } },
      { ...f.trusted, senderFrame: null }, { ...f.trusted, senderFrame: { ...f.trusted.senderFrame } },
      { ...f.trusted, sender: { ...f.trusted.sender, getURL: () => "file:///other.html" } }];
    for (const event of events) await assert.rejects(handler(event), error => error.errorCode === "PERMISSION_DENIED");
  }
  for (const input of [null, {}, [], { enabled: true, allowEdits: false, name: "" },
    { enabled: true, allowEdits: false, name: "name", apiBase: "https://evil.invalid" },
    { enabled: true, allowEdits: "true", name: "name" }, { enabled: true, allowEdits: false, name: "a\n" }]) {
    await assert.rejects(f.call("nexcutMcpConfigure", input), error => error.errorCode === "INVALID_ARGUMENT");
  }
  await assert.rejects(f.call("nexcutMcpRevokeGrant", "../another-device"), error => error.errorCode === "INVALID_ARGUMENT");
  assert.equal(f.requests.length, 0);
});

test("safeStorage rejects unavailable encryption honestly and round-trips encrypted base64", () => {
  let available = true;
  const storage = { isEncryptionAvailable: () => available,
    encryptString: value => Buffer.from("cipher:" + value), decryptString: value => value.toString().slice(7) };
  const protection = createNexcutMcpProtection(storage);
  const encrypted = protection.protect("synthetic-secret");
  assert.notEqual(encrypted, "synthetic-secret");
  assert.equal(protection.unprotect(encrypted), "synthetic-secret");
  available = false;
  assert.throws(() => protection.protect("no-fallback"), error => error.errorCode === "SECURE_STORAGE_UNAVAILABLE");
  assert.throws(() => protection.unprotect(encrypted), error => error.errorCode === "SECURE_STORAGE_UNAVAILABLE");
});

test("logout preserves credentials for explicit retry if remote revocation is pending", async t => {
  const f = await fixture(t);
  await f.call("nexcutMcpConfigure", { enabled: true, allowEdits: false, name: "My computer" });
  f.revokeFails(true);
  await assert.rejects(f.call("nexcutLogout"), error => error.errorCode === "MCP_REVOCATION_PENDING");
  assert.equal((await f.service.status()).enabled, false);
  assert.equal((await f.service.status()).errorCode, "revocation_pending");
  f.revokeFails(false);
  assert.deepEqual(await f.call("nexcutLogout"), { loggedIn: false });
  assert.equal(f.revoked(), true);
});

test("confirmed quit disposes exactly once; cancelled/unconfirmed quit leaves connector live", async t => {
  const f = await fixture(t);
  resetConfirmedQuitForTests();
  t.after(resetConfirmedQuitForTests);
  let disposed = 0;
  const dispose = f.service.dispose.bind(f.service);
  f.service.dispose = () => { disposed++; dispose(); };
  onConfirmedQuit(() => f.service.dispose());
  assert.equal(disposed, 0);
  runConfirmedQuitTeardown({ app: () => {} });
  runConfirmedQuitTeardown({ app: () => {} });
  assert.equal(disposed, 1);
});


test("editing management never enters the full desktop-control catalog or generic invoker", async () => {
  let called = false;
  const controller = createMcpControlController({ channels: IPC.invoke, invoke: async () => { called = true; } });
  const channels = ["nexcutMcpStatus", "nexcutMcpConfigure", "nexcutMcpGrants", "nexcutMcpCreateGrant", "nexcutMcpRevokeGrant", "nexcutLogout"];
  for (const key of channels) {
    assert.equal(controller.operations.some(operation => operation.channel === IPC.invoke[key]), false);
    await assert.rejects(controller.invoke({ operation: key, args: [], confirm: true }), error => error.code === "NOT_FOUND");
    await assert.rejects(controller.invoke({ operation: IPC.invoke[key], args: [], confirm: true }), error => error.code === "NOT_FOUND");
  }
  assert.equal(called, false);
});
