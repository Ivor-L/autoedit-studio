import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { repositoryRoot, resolveElectronBinary } from "../../../scripts/e2e/boot.mjs";
const root = repositoryRoot();
const { build } = createRequire(join(root, "packages/agent-runtime/package.json"))("esbuild");

test("real Electron net.fetch accepts spooled video/material/multipart uploads without forbidden length headers", { timeout: 45000 }, async () => {
  const temp = await mkdtemp(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), "engine-upload-network-"));
  await mkdir(join(temp, "home"));
  await build({ stdin: { resolveDir: root, loader: "ts", contents: `
import { app, net, session } from "electron";
import { createServer } from "node:http";
import { join } from "node:path";
import { readdirSync } from "node:fs";
import { EngineTransport } from "./apps/desktop/electron/main/nexcut-engine/transport";
import { EngineUploads } from "./apps/desktop/electron/main/nexcut-engine/uploads";
app.setPath("userData", join(${JSON.stringify(temp)}, "profile"));
app.whenReady().then(async () => {
  await session.defaultSession.setProxy({ mode: "direct" });
  const received = [], dispatch = [];
  let transport, uploads;
  const server = createServer(async (req, res) => {
    const chunks = []; for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks); received.push({ path: req.url, body, length: req.headers["content-length"], type: req.headers["content-type"] });
    res.setHeader("content-type", "application/json");
    res.end(req.url.startsWith("/api/uploads") ? '{"upload":"assets/uploads/fixture.mp4"}' : req.url === "/api/jobs" ? '{"id":"fake-job","status":"queued"}' : '{"ok":true}');
  });
  try {
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    const base = "http://127.0.0.1:" + server.address().port;
    // Production installMainFetch replaces the global with net.fetch. Only the
    // fixed engine origin is remapped to our isolated ephemeral test server.
    globalThis.fetch = ((url, init) => {
      if (!String(url).startsWith("http://127.0.0.1:47321/")) throw Error("Forbidden external request");
      dispatch.push({ path: String(url), length: init.headers?.["Content-Length"] });
      return net.fetch(String(url).replace("http://127.0.0.1:47321", base), init);
    });
    transport = new EngineTransport({ ensure: async () => ({ state: "ready" }), timeoutMs: 4000 });
    uploads = new EngineUploads(transport, { tempDir: ${JSON.stringify(temp)} });
    const raw = Buffer.alloc(1024 * 1024 + 7, 97);
    const image = Buffer.from([1, 2, 3, 4, 5]);
    const multipart = Buffer.from("--fixture-boundary\\r\\nContent-Disposition: form-data; name=kind\\r\\n\\r\\nimage\\r\\n--fixture-boundary--\\r\\n");
    const cases = [
      { path: "/api/uploads?name=%E5%8E%9F%E7%89%87.mp4", type: "application/octet-stream", body: raw },
      { path: "/api/materials/upload?name=image.png", type: "application/octet-stream", body: image },
      { path: "/api/cloud/content/uploads", type: "multipart/form-data; boundary=fixture-boundary", body: multipart },
    ];
    for (let index = 0; index < cases.length; index++) {
      const fixture = cases[index], id = "network-upload-" + index;
      uploads.begin(1, { id, path: fixture.path, size: fixture.body.length, contentType: fixture.type });
      for (let offset = 0; offset < fixture.body.length; offset += 1024 ** 2) uploads.append(1, id, offset, fixture.body.subarray(offset, offset + 1024 ** 2));
      const reply = await uploads.commit(1, id);
      if (reply.status !== 200 || !received[index].body.equals(fixture.body) || received[index].type !== fixture.type) throw Error("Upload body or multipart type corrupted");
      if (Number(received[index].length) !== fixture.body.length) throw Error("Electron must calculate the correct content length");
    }
    // Submission uses synthetic data and a synthetic server, not real jobs/billing.
    const result = await transport.request(1, { id: "fake-submission-001", path: "/api/jobs", method: "POST", body: JSON.stringify({ upload: "assets/uploads/fixture.mp4" }) });
    if (result.status !== 200 || JSON.parse(result.body).id !== "fake-job") throw Error("Synthetic job submission failed");
    if (received.length !== 4 || dispatch.some(call => call.length !== undefined)) throw Error("No forbidden Content-Length or mutation retries");
    if (readdirSync(${JSON.stringify(temp)}).some(name => name.startsWith("nexcut-upload-"))) throw Error("Temporary upload spool leaked");
    console.log("UPLOAD_NETWORK " + JSON.stringify({ raw: true, material: true, multipart: true, syntheticSubmit: true, calls: received.length, noPaidWork: true }));
    uploads.dispose(); transport.dispose(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); app.exit(0);
  } catch (error) {
    console.error(error?.stack ?? error); uploads?.dispose(); transport?.dispose(); server.closeAllConnections(); server.close(); app.exit(1);
  }
}).catch(error => { console.error(error); app.exit(1); });
` }, outfile: join(temp, "main.cjs"), bundle: true, platform: "node", format: "cjs", external: ["electron"] });
  const env = { ...process.env, HOME: join(temp, "home") }; delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(resolveElectronBinary(root).electronBinary, [join(temp, "main.cjs")], { env, stdio: ["ignore", "pipe", "pipe"] });
  let output = "";
  for (const stream of [child.stdout, child.stderr]) { stream.setEncoding("utf8"); stream.on("data", chunk => { output += chunk; }); }
  const timer = setTimeout(() => child.kill("SIGKILL"), 35000);
  let code; try { code = await new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); }); } finally { clearTimeout(timer); }
  assert.equal(code, 0, output.slice(-7000));
  assert.match(output, /UPLOAD_NETWORK .*"calls":4,"noPaidWork":true/);
});
