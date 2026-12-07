import assert from "node:assert/strict";
import test from "node:test";
import { register } from "node:module";
import { mkdtemp, mkdir, readFile, writeFile, rm, symlink } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";
register(new URL("./helpers/ts-import-hooks.mjs", import.meta.url));
const { EditingMcpExecutor } = await import("../electron/main/nexcut-mcp/executor.ts");
const { NexcutMcpService } = await import("../electron/main/nexcut-mcp/service.ts");
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
const sha = data => createHash("sha256").update(data).digest("hex");
const token = owner => `header.${Buffer.from(JSON.stringify({ sub: owner })).toString("base64url")}.signature`;
async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), "editing-mcp-core-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const engineRoot = join(root, "engine"); await mkdir(engineRoot);
  let submits = 0, uncertain = false, malicious = false;
  const video = Buffer.from("synthetic-video");
  const fetchImpl = async (url, init = {}) => {
    const path = new URL(url).pathname;
    if (path === "/api/health") return json({ ok: true, ready: true, service: "nexcut-editing-engine", protocolVersion: 1, root: engineRoot, features: { localDirector: false } });
    if (path === "/api/presets") return json([{ id: "default", title: "Default", privateKey: "never-return" }]);
    if (path === "/api/uploads") { assert.equal(new URL(url).hostname, "127.0.0.1"); assert.equal(init.redirect, "error"); return json({ upload: "assets/uploads/mcp-fixture.mp4" }); }
    if (path === "/api/jobs") {
      submits += 1;
      if (uncertain) throw new Error("synthetic lost response apiKey=never-expose");
      const out = join(engineRoot, "productions", "job-fixture", "out"); await mkdir(out, { recursive: true });
      await writeFile(join(out, "result.mp4"), video);
      return json({ id: "job-fixture" });
    }
    if (path === "/api/jobs/job-fixture") return json({ status: "done", progress: 1, output: "video", video: malicious ? "/files/private.mp4" : "/files/productions/job-fixture/out/result.mp4", drafts: ["safe-draft", "/private/path"], error: null });
    throw new Error("Unexpected test URL " + path);
  };
  const gateway = async (path, init = {}) => {
    if (path.endsWith("/assets/asset-1")) return new Response(video);
    if (path.endsWith("/jobs/job-1/output")) {
      assert.equal(init.headers["X-Content-SHA256"], sha(video));
      assert.deepEqual(Buffer.from(await init.body.arrayBuffer()), video);
      return json({ ok: true, data: { size_bytes: video.length, sha256: sha(video) } });
    }
    throw new Error("Unexpected gateway path");
  };
  const executor = new EditingMcpExecutor({ stateDir: join(root, "state"), engineRoot, fetchImpl });
  const submit = { call_id: "call-1", lease_token: "lease-1", operation: "submit_edit", arguments: {
    request_id: "request-1", asset_id: "asset-1", preset_id: "default", confirm_cost: true,
  }, context: { grant_id: "grant-1", job_id: "job-1", asset: { asset_id: "asset-1", filename: "fixture.mp4", size_bytes: video.length, sha256: sha(video), download_path: "/api/nexcut/mcp/device/device-1/assets/asset-1" } } };
  return { root, engineRoot, executor, submit, gateway, video, fetchImpl, submits: () => submits,
    setUncertain: () => { uncertain = true; }, setMalicious: () => { malicious = true; } };
}
const signal = () => new AbortController().signal;

test("editing executor performs synthetic upload -> submit -> owned output and deduplicates", async t => {
  const f = await fixture(t);
  const run = call => f.executor.execute(call, "device-1", true, f.gateway, signal());
  const replies = await Promise.all([run(f.submit), run(f.submit), run(f.submit)]);
  const accepted = replies[0];
  assert.deepEqual(replies[1], accepted);
  assert.deepEqual(accepted, { local_job_id: "job-fixture", status: "accepted" });
  assert.deepEqual(await run(f.submit), accepted);
  assert.equal(f.submits(), 1);
  const completed = await run({ ...f.submit, operation: "get_job", arguments: { job_id: "job-1", local_job_id: "job-fixture" }, context: { grant_id: "grant-1" } });
  assert.equal(completed.status, "completed"); assert.equal(completed.output_uploaded, true);
  assert.deepEqual(completed.drafts_on_mac, ["safe-draft"]);
  assert.ok(!JSON.stringify(completed).includes(f.engineRoot));
  await assert.rejects(run({ ...f.submit, operation: "get_job", arguments: { job_id: "job-1", local_job_id: "job-fixture" }, context: { grant_id: "grant-2" } }), /job_not_found/);
  f.setMalicious();
  await assert.rejects(run({ ...f.submit, operation: "get_job", arguments: { job_id: "job-1", local_job_id: "job-fixture" }, context: { grant_id: "grant-1" } }));
});

test("editing executor rejects full Agent, readonly writes, paths, wrong hashes and uncertain replay", async t => {
  const f = await fixture(t);
  const run = (call, allowed = true) => f.executor.execute(call, "device-1", allowed, f.gateway, signal());
  await assert.rejects(run({ ...f.submit, operation: "pi_agent_prompt" }), /operation_not_allowed/);
  await assert.rejects(run(f.submit, false), /editing_disabled/);
  await assert.rejects(run({ ...f.submit, arguments: { ...f.submit.arguments, video_path: "/etc/passwd" } }), /invalid_input/);
  await assert.rejects(run({ ...f.submit, context: { ...f.submit.context, asset: { ...f.submit.context.asset, download_path: "https://evil.example/file" } } }), /invalid_asset/);
  assert.equal(f.submits(), 0);
  const f2 = await fixture(t); f2.setUncertain();
  await assert.rejects(f2.executor.execute(f2.submit, "device-1", true, f2.gateway, signal()), /submission_uncertain/);
  await assert.rejects(f2.executor.execute(f2.submit, "device-1", true, f2.gateway, signal()), /submission_uncertain/);
  assert.equal(f2.submits(), 1);
});

test("editing executor read-only schemas and root symlink defense", async t => {
  const f = await fixture(t);
  const status = await f.executor.execute({ call_id: "a", lease_token: "b", operation: "get_device_status", arguments: {}, context: { grant_id: "g" } }, "d", false, f.gateway, signal());
  assert.equal(status.execution_mode, "nexcut_cloud"); assert.equal(status.edits_enabled, false);
  const presets = await f.executor.execute({ call_id: "a", lease_token: "b", operation: "list_presets", arguments: {}, context: { grant_id: "g" } }, "d", false, f.gateway, signal());
  assert.ok(!JSON.stringify(presets).includes("never-return"));
  const link = join(f.root, "redirected"); await symlink(f.engineRoot, link);
  const bad = new EditingMcpExecutor({ stateDir: join(f.root, "new"), engineRoot: link, fetchImpl: f.fetchImpl });
  await assert.rejects(bad.execute({ call_id: "a", lease_token: "b", operation: "get_device_status", arguments: {}, context: { grant_id: "g" } }, "d", false, f.gateway, signal()), /engine_mismatch/);
});

test("desktop connector starts disabled, encrypts device credential, grants/revokes and stops", async t => {
  const f = await fixture(t);
  let owner = "owner-1", polls = 0, deleted = 0, disabled = 0;
  const fetchImpl = async (url, init = {}) => {
    const path = new URL(url).pathname;
    if (!path.startsWith("/api/nexcut/mcp")) return f.fetchImpl(url, init);
    assert.equal(init.redirect, "error"); assert.equal(new Headers(init.headers).get("Authorization"), `Bearer ${token(owner)}`);
    if (path === "/api/nexcut/mcp/devices") return json({ ok: true, data: { device_id: "device-1", device_secret: "device-secret-" + "a".repeat(40) } });
    if (path.endsWith("/poll")) { polls += 1; return json({ ok: true, data: { call: null } }); }
    if (init.method === "PATCH") { disabled += 1; return json({ ok: true, data: {} }); }
    if (path.endsWith("/grants") && init.method === "POST") return json({ ok: true, data: { grant_id: "grant-1", token: "connector-only-" + "b".repeat(40), mcp_url: "https://nexcut-mcp.atomx.top/mcp", expires_at: "2027-01-01T00:00:00Z" } });
    if (path.endsWith("/grants")) return json({ ok: true, data: { grants: [] } });
    if (init.method === "DELETE") { deleted += 1; return json({ ok: true, data: { revoked: true } }); }
    throw new Error("Unexpected request");
  };
  const service = new NexcutMcpService({ dataDir: f.root, engineRoot: f.engineRoot, fetchImpl,
    account: { loggedIn: async () => true, accessToken: async () => token(owner), expireAccessToken: async () => {}, apiBase: async () => "https://gateway.example" },
    protect: value => Buffer.from(value).toString("base64"), unprotect: value => Buffer.from(value, "base64").toString(), pollIntervalMs: 1000,
  });
  t.after(() => service.dispose());
  assert.equal((await service.status()).enabled, false); assert.equal(polls, 0);
  const enabled = await service.configure({ enabled: true, allowEdits: false, name: "My Mac" });
  assert.equal(enabled.enabled, true);
  const raw = await readFile(join(f.root, "nexcut-mcp/device.json"), "utf8");
  assert.ok(!raw.includes("device-secret-")); assert.ok(!raw.includes(token(owner)));
  assert.ok(!JSON.stringify(await service.status()).includes("secret"));
  await assert.rejects(service.createGrant({ name: "Client", allowEdits: true }), /editing_disabled/);
  const grant = await service.createGrant({ name: "Client", allowEdits: false }); assert.ok(grant.token.startsWith("connector-only-"));
  assert.ok(!(await readFile(join(f.root, "nexcut-mcp/device.json"), "utf8")).includes(grant.token));
  await service.revokeGrant("grant-1"); assert.equal(deleted, 1);
  owner = "owner-2"; await assert.rejects(service.grants(), /account_changed/);
  owner = "owner-1";
  await writeFile(join(f.root, "nexcut-mcp/receipt.json"), JSON.stringify({ encrypted: "old-receipt-fixture" }));
  const stopped = await service.configure({ enabled: false, allowEdits: false, name: "My Mac" });
  assert.equal(stopped.enabled, false); assert.equal(stopped.deviceId, undefined); assert.equal(disabled, 1);
  assert.deepEqual(JSON.parse(await readFile(join(f.root, "nexcut-mcp/receipt.json"), "utf8")), {});
});


test("connector polls real executor, retries only a persisted receipt and halts on account switch", async t => {
  const f = await fixture(t);
  let owner = "owner-1", claimed = false, sends = 0, polls = 0;
  let resolveDone;
  const done = new Promise(resolve => { resolveDone = resolve; });
  const service = new NexcutMcpService({ dataDir: f.root, engineRoot: f.engineRoot, pollIntervalMs: 1,
    account: { loggedIn: async () => true, accessToken: async () => token(owner), expireAccessToken: async () => {}, apiBase: async () => "https://gateway.example" },
    protect: value => Buffer.from(value).toString("base64"), unprotect: value => Buffer.from(value, "base64").toString(),
    fetchImpl: async (url, init = {}) => {
      const path = new URL(url).pathname;
      if (!path.startsWith("/api/nexcut/mcp")) return f.fetchImpl(url, init);
      if (path === "/api/nexcut/mcp/devices") return json({ ok: true, data: { device_id: "device-1", device_secret: "secret-" + "a".repeat(48) } });
      if (path.endsWith("/poll")) {
        polls += 1;
        if (!claimed) { claimed = true; return json({ ok: true, data: { call: { call_id: "read-call", lease_token: "read-lease", operation: "list_presets", arguments: {}, context: { grant_id: "grant-1" } } } }); }
        resolveDone(); return json({ ok: true, data: { call: null } });
      }
      if (path.endsWith("/result")) {
        sends += 1;
        assert.ok(!String(init.body).includes("never-return"));
        assert.equal(JSON.parse(init.body).result.presets[0].id, "default");
        if (sends === 1) throw new Error("synthetic lost acknowledgement");
        return json({ ok: true, data: { accepted: true } });
      }
      throw new Error("Unexpected gateway endpoint");
    },
  });
  t.after(() => service.dispose());
  await service.configure({ enabled: true, allowEdits: false, name: "Mac" });
  await Promise.race([done, new Promise((_, reject) => { const timer = setTimeout(() => reject(new Error("No receipt recovery")), 3000); timer.unref(); })]);
  service.dispose();
  assert.equal(sends, 2); assert.equal(f.submits(), 0); assert.ok(polls >= 2);
  assert.deepEqual(JSON.parse(await readFile(join(f.root, "nexcut-mcp/receipt.json"), "utf8")), {});
  owner = "owner-2";
  await assert.rejects(service.grants(), /account_changed/);
});

test("encryption failure prevents remote device creation", async t => {
  const f = await fixture(t); let requests = 0;
  const service = new NexcutMcpService({ dataDir: f.root, engineRoot: f.engineRoot,
    account: { loggedIn: async () => true, accessToken: async () => token("owner-1"), expireAccessToken: async () => {}, apiBase: async () => "https://gateway.example" },
    protect: () => { throw new Error("secure storage unavailable"); }, unprotect: () => { throw new Error("not used"); },
    fetchImpl: async () => { requests += 1; throw new Error("must not connect"); },
  });
  await assert.rejects(service.configure({ enabled: true, allowEdits: false, name: "Mac" }), /secure storage unavailable/);
  assert.equal(requests, 0); assert.equal((await service.status()).enabled, false);
});
