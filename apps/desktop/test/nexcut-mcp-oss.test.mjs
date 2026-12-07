import assert from "node:assert/strict";
import test from "node:test";
import { register } from "node:module";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
register(new URL("./helpers/ts-import-hooks.mjs", import.meta.url));
const { validateOssTransfer, fileChecksums } = await import("../electron/main/nexcut-mcp/oss-transfer.ts");
const { withEditingLease } = await import("../electron/main/nexcut-mcp/lease.ts");
const { EditingMcpExecutor } = await import("../electron/main/nexcut-mcp/executor.ts");
const json = data => new Response(JSON.stringify({ ok: true, data }), { headers: { "Content-Type": "application/json" } });
const sha = data => createHash("sha256").update(data).digest("hex");
const md5 = data => createHash("md5").update(data).digest("base64");
const media = Buffer.concat([Buffer.from([0,0,0,24]),Buffer.from("ftypisom"),Buffer.from("synthetic-no-real-render".repeat(8))]);
const host = "synthetic-mcp-private.oss-cn-shenzhen.aliyuncs.com";
function signed(method, changes = {}) {
  const date = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const query = new URLSearchParams({ "x-oss-signature-version": "OSS4-HMAC-SHA256", "x-oss-date": date,
    "x-oss-expires": method === "GET" ? "60" : "900", "x-oss-credential": `test/${date.slice(0,8)}/cn-shenzhen/oss/aliyun_v4_request`,
    "x-oss-signature": "a".repeat(64), ...(method === "PUT" ? { "x-oss-additional-headers": "cache-control;content-length" } : {}) });
  return { storage: "oss", method, allowed_host: host, [method === "GET" ? "download_url" : "upload_url"]: `https://${host}/mcp-temp/v1/synthetic/${method.toLowerCase()}?${query}`,
    [method === "GET" ? "download_headers" : "upload_headers"]: method === "GET" ? {} : {
      "Content-Length": String(media.length), "Content-MD5": md5(media), "Content-Type": "application/octet-stream", "Cache-Control": "private, no-store",
      "x-oss-meta-upload-policy": "private-aes256-no-overwrite-v1", "x-oss-meta-sha256": sha(media), "x-oss-object-acl": "private", "x-oss-server-side-encryption": "AES256", "x-oss-forbid-overwrite": "true" },
    size_bytes: media.length, sha256: sha(media), ...changes };
}
const checksum = { size: media.length, sha256: sha(media), contentMd5: md5(media) };
const signal = () => new AbortController().signal;

test("OSS transfer accepts canonical short signed URLs and exact private upload headers", () => {
  assert.equal(validateOssTransfer(signed("GET"), "GET").headers.has("Authorization"), false);
  const put = validateOssTransfer(signed("PUT"), "PUT", checksum);
  assert.equal(put.headers.get("content-md5"), md5(media));
  assert.equal(put.headers.get("content-length"), String(media.length));
  for (const change of [
    { upload_headers: { ...signed("PUT").upload_headers, Authorization: "Bearer do-not-send" } },
    { upload_headers: { ...signed("PUT").upload_headers, "Content-Length": "1" } },
    { upload_headers: { ...signed("PUT").upload_headers, "x-oss-object-acl": "public-read" } },
    { upload_headers: { ...signed("PUT").upload_headers, "x-oss-server-side-encryption": "none" } },
    { upload_headers: { ...signed("PUT").upload_headers, "x-oss-forbid-overwrite": "false" } },
    { upload_headers: { ...signed("PUT").upload_headers, "Content-MD5": md5(Buffer.from("wrong")) } },
  ]) assert.throws(() => validateOssTransfer(signed("PUT", change), "PUT", checksum), /invalid_oss_transfer/);
  const noLengthSignature = signed("PUT");
  noLengthSignature.upload_url = noLengthSignature.upload_url.replace("cache-control%3Bcontent-length", "cache-control");
  assert.throws(() => validateOssTransfer(noLengthSignature, "PUT", checksum), /invalid_oss_transfer/);
});

test("OSS transfer rejects arbitrary, internal, credential-bearing, expired and ambiguous URLs", () => {
  const original = signed("GET");
  for (const url of [
    original.download_url.replace("https:", "http:"), original.download_url.replace(host, "127.0.0.1"),
    original.download_url.replace(host, "metadata.internal"), original.download_url.replace("oss-cn-shenzhen", "oss-cn-shenzhen-internal"),
    original.download_url.replace(host, `${host}.evil.example`), original.download_url.replace("https://", "https://user:pass@"),
    original.download_url.replace("/mcp-temp/v1/", "/private/"), original.download_url + "&x-oss-expires=60",
    original.download_url.replace("x-oss-expires=60", "x-oss-expires=900"),
  ]) assert.throws(() => validateOssTransfer({ ...original, download_url: url }, "GET"));
  const expired = new URL(original.download_url); expired.searchParams.set("x-oss-date", "20200101T000000Z");
  expired.searchParams.set("x-oss-credential", "test/20200101/cn-shenzhen/oss/aliyun_v4_request");
  const internal = original.download_url.replace("oss-cn-shenzhen", "oss-cn-shenzhen-internal");
  assert.throws(() => validateOssTransfer({ ...original, download_url: internal, allowed_host: new URL(internal).hostname }, "GET"), /invalid_oss_transfer/);
  const normalized = original.download_url.replace("/synthetic/", "/synthetic/../");
  assert.throws(() => validateOssTransfer({ ...original, download_url: normalized }, "GET"), /invalid_oss_transfer/);
  assert.throws(() => validateOssTransfer({ ...original, download_url: expired.href }, "GET"), /expired_oss_transfer/);
});

async function fixture(t, corrupt = false, input = "oss", output = "oss") {
  const root = await mkdtemp(join(tmpdir(), "editing-oss-native-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const engineRoot = join(root, "engine"); await mkdir(engineRoot);
  let submits = 0, ossGets = 0, ossPuts = 0, prepare = 0, complete = 0;
  let ready = false;
  const fetchImpl = async (raw, init = {}) => {
    const url = new URL(raw);
    if (url.hostname === host) {
      assert.equal(init.redirect, "error"); assert.equal(new Headers(init.headers).has("Authorization"), false);
      assert.equal(new Headers(init.headers).has("X-Nexcut-Device-Secret"), false);
      if (init.method === "GET") { ossGets += 1; return new Response(corrupt ? Buffer.alloc(media.length) : media); }
      ossPuts += 1;
      assert.equal(new Headers(init.headers).get("Content-MD5"), md5(media));
      assert.deepEqual(Buffer.from(await init.body.arrayBuffer()), media);
      ready = true; return new Response(null, { status: 200 });
    }
    assert.equal(url.hostname, "127.0.0.1");
    if (url.pathname === "/api/health") return new Response(JSON.stringify({ ok: true, ready: true, service: "nexcut-editing-engine", protocolVersion: 1, root: engineRoot, features: { localDirector: false } }));
    if (url.pathname === "/api/uploads") { assert.deepEqual(Buffer.from(await init.body.arrayBuffer()), media); return new Response(JSON.stringify({ upload: "assets/uploads/native-oss.mp4" })); }
    if (url.pathname === "/api/jobs") {
      submits += 1; await mkdir(join(engineRoot, "productions/job-native/out"), { recursive: true });
      await writeFile(join(engineRoot, "productions/job-native/out/result.mp4"), media);
      return new Response(JSON.stringify({ id: "job-native" }));
    }
    if (url.pathname === "/api/jobs/job-native") return new Response(JSON.stringify({ status: "done", output: "video", progress: 1, video: "/files/productions/job-native/out/result.mp4" }));
    throw new Error("Unexpected engine request");
  };
  const gateway = async (path, init = {}) => {
    if (path === "/api/nexcut/mcp/device/device-1/assets/asset-1") return input === "oss" ? json(signed("GET")) : new Response(media);
    if (path.endsWith("/output")) { assert.equal(output, "local"); assert.deepEqual(Buffer.from(await init.body.arrayBuffer()), media); return json({}); }
    const body = JSON.parse(init.body);
    assert.equal(body.call_id, "get-call"); assert.equal(body.lease_token, "get-lease");
    assert.equal(body.sha256, sha(media)); assert.equal(body.content_md5, md5(media));
    if (path.endsWith("/output/prepare")) { prepare += 1; return json(signed("PUT", { already_ready: ready })); }
    if (path.endsWith("/output/complete")) { complete += 1; assert.ok(ready); return json({ size_bytes: media.length, sha256: sha(media) }); }
    throw new Error("Unexpected gateway request");
  };
  const executor = new EditingMcpExecutor({ stateDir: join(root, "state"), engineRoot, fetchImpl });
  const submit = { call_id: "submit-call", lease_token: "submit-lease", operation: "submit_edit", arguments: { request_id: "request-1", asset_id: "asset-1", preset_id: "default", confirm_cost: true },
    context: { grant_id: "grant-1", job_id: "job-1", output_storage: output, asset: { asset_id: "asset-1", filename: "native.mp4", size_bytes: media.length, sha256: sha(media), storage: input, download_path: "/api/nexcut/mcp/device/device-1/assets/asset-1" } } };
  const get = { call_id: "get-call", lease_token: "get-lease", operation: "get_job", arguments: { job_id: "job-1", local_job_id: "job-native" }, context: { grant_id: "grant-1" } };
  return { root, executor, submit, get, gateway, counts: () => ({ submits, ossGets, ossPuts, prepare, complete }) };
}

test("native OSS pipeline validates input then direct-uploads output, never proxies video through gateway", async t => {
  const f = await fixture(t);
  assert.deepEqual(await f.executor.execute(f.submit, "device-1", true, f.gateway, signal()), { local_job_id: "job-native", status: "accepted" });
  const result = await f.executor.execute(f.get, "device-1", true, f.gateway, signal());
  assert.equal(result.status, "completed"); assert.equal(result.output_uploaded, true);
  await f.executor.execute(f.get, "device-1", true, f.gateway, signal());
  assert.deepEqual(f.counts(), { submits: 1, ossGets: 1, ossPuts: 1, prepare: 2, complete: 2 });
  assert.ok(!JSON.stringify(result).includes("aliyuncs.com"));
  const checks = await fileChecksums(join(f.root, "engine/productions/job-native/out/result.mp4"), media.length, signal());
  assert.deepEqual(checks, checksum);
});

test("corrupted OSS input never reaches paid engine submission", async t => {
  const f = await fixture(t, true);
  await assert.rejects(f.executor.execute(f.submit, "device-1", true, f.gateway, signal()), /invalid_asset/);
  assert.equal(f.counts().submits, 0);
});

test("renewal is serialized and failure aborts current operation with no success", async () => {
  let renews = 0, concurrent = 0, maximum = 0;
  let resolveExecution;
  const completed = new Promise(resolve => { resolveExecution = resolve; });
  const result = await withEditingLease(signal(), async () => {
    concurrent += 1; maximum = Math.max(maximum, concurrent); renews += 1; concurrent -= 1;
    if (renews === 3) resolveExecution("finished");
  }, () => completed, 1, 1000);
  assert.equal(result, "finished"); assert.equal(maximum, 1); assert.equal(renews, 3);
  await assert.rejects(withEditingLease(signal(), async () => { throw new Error("revoked"); },
    current => new Promise((_, reject) => current.addEventListener("abort", () => reject(current.reason), { once: true })), 1, 1000), /lease_lost/);
});

test("parent disable aborts transfers and stops renewal", async () => {
  const controller = new AbortController(); let renews = 0;
  const running = withEditingLease(controller.signal, async () => { renews += 1; controller.abort(new Error("disabled")); },
    current => new Promise((_, reject) => current.addEventListener("abort", () => reject(current.reason), { once: true })), 1, 1000);
  await assert.rejects(running, /disabled/); assert.equal(renews, 1);
});

const { NexcutMcpService } = await import("../electron/main/nexcut-mcp/service.ts");
test("connector loses renewal: aborts active engine read and never writes a success receipt", async t => {
  const root = await mkdtemp(join(tmpdir(), "editing-lease-lost-"));
  const engineRoot = join(root, "engine"); await mkdir(engineRoot);
  let claimed = false, renews = 0, receipts = 0, aborted = false, resolveRecovered;
  const recovered = new Promise(resolve => { resolveRecovered = resolve; });
  const token = `fixture.${Buffer.from(JSON.stringify({ sub: "owner-1" })).toString("base64url")}.fixture`;
  const service = new NexcutMcpService({ dataDir: root, engineRoot, pollIntervalMs: 1, leaseRenewIntervalMs: 1,
    account: { loggedIn: async () => true, accessToken: async () => token, expireAccessToken: async () => {}, apiBase: async () => "https://gateway.example" },
    protect: value => Buffer.from(value).toString("base64"), unprotect: value => Buffer.from(value, "base64").toString(),
    fetchImpl: async (raw, init = {}) => {
      const path = new URL(raw).pathname;
      if (path === "/api/health") return new Response(JSON.stringify({ ok: true, ready: true, service: "nexcut-editing-engine", protocolVersion: 1, root: engineRoot, features: { localDirector: false } }));
      if (path === "/api/presets") return new Promise((_, reject) => {
        const abort = () => { aborted = true; reject(init.signal.reason); };
        if (init.signal.aborted) abort(); else init.signal.addEventListener("abort", abort, { once: true });
      });
      if (path === "/api/nexcut/mcp/devices") return json({ device_id: "device-1", device_secret: "fixture-" + "a".repeat(48) });
      if (path.endsWith("/poll")) {
        if (claimed) { resolveRecovered(); return json({ call: null }); }
        claimed = true; return json({ call: { call_id: "read-call", lease_token: "read-lease", operation: "list_presets", arguments: {}, context: { grant_id: "grant-1" } } });
      }
      if (path.endsWith("/renew")) { renews += 1; return new Response("{}", { status: 403 }); }
      if (path.endsWith("/result")) { receipts += 1; return json({ accepted: true }); }
      throw new Error("Unexpected fixture request");
    },
  });
  t.after(async () => { service.dispose(); await rm(root, { recursive: true, force: true }); });
  await service.configure({ enabled: true, allowEdits: false, name: "Lease test" });
  await Promise.race([recovered, new Promise((_, reject) => { const timer = setTimeout(() => reject(new Error("No abort recovery")), 3000); timer.unref(); })]);
  service.dispose();
  assert.equal(renews, 1); assert.equal(receipts, 0); assert.equal(aborted, true);
  await assert.rejects(readFile(join(root, "nexcut-mcp/receipt.json")), { code: "ENOENT" });
});


for (const [input, output] of [["local", "oss"], ["oss", "local"]]) {
  test(`storage migration ${input} input -> ${output} output follows independent job binding`, async t => {
    const f = await fixture(t, false, input, output);
    await f.executor.execute(f.submit, "device-1", true, f.gateway, signal());
    const result = await f.executor.execute(f.get, "device-1", true, f.gateway, signal());
    assert.equal(result.output_uploaded, true);
    assert.equal(f.counts().ossGets, input === "oss" ? 1 : 0);
    assert.equal(f.counts().ossPuts, output === "oss" ? 1 : 0);
    assert.equal(f.counts().submits, 1);
  });
}
