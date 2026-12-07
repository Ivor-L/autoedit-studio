import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { closeSync, existsSync, ftruncateSync, mkdirSync, mkdtempSync, openSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { register } from "node:module";
import test from "node:test";
register(new URL("./helpers/ts-import-hooks.mjs", import.meta.url));
const { bundledEngineConfig } = await import("../electron/main/nexcut-engine/bundle.ts");
const { readBundle, verifyBundle } = await import("../../../scripts/check-nexcut-engine-bundle.mjs");

function fixture(t) {
  const base = mkdtempSync(join(process.env.PI_SCRATCH_DIR, "bundled-engine-test-"));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const root = join(base, "resources", "nexcut-engine"); mkdirSync(root, { recursive: true });
  const backend = process.platform === "darwin" && process.arch === "arm64" ? "mlx-whisper" : "faster-whisper";
  const data = { version: 1, platform: process.platform, arch: process.arch, backend, python: "runtime/python", ffmpeg: "runtime/ffmpeg", ffprobe: "runtime/ffprobe", files: [] };
  const paths = ["tools/engine.py", "tools/engine_runtime.py", "tools/platform_env.py", "tools/engine_transcriptions.py", "tools/transcription_media.py", "tools/local_transcription_runner.py", "tools/transcription_bundle.py", data.python, data.ffmpeg, data.ffprobe, "licenses/ASR.txt", "licenses/MODEL.txt", "licenses/PYTHON.txt", "licenses/FFMPEG.txt"];
  const folder = backend === "mlx-whisper" ? "models/mlx-whisper-large-v3-turbo" : "models/faster-whisper-large-v3-turbo";
  paths.push(folder + "/config.json", folder + (backend === "mlx-whisper" ? "/weights.safetensors" : "/model.bin"));
  if (backend !== "mlx-whisper") paths.push(folder + "/tokenizer.json");
  for (const path of paths) {
    const target = join(root, path); mkdirSync(join(target, ".."), { recursive: true }); writeFileSync(target, path.startsWith("tools/") ? "# synthetic fixture" : "{}", { mode: 0o755 });
    if (/weights|model\.bin/.test(path)) { const fd = openSync(target, "r+"); ftruncateSync(fd, 100 * 1024 * 1024); closeSync(fd); }
    const bytes = readFileSync(target); data.files.push({ path, bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") });
  }
  const save = () => writeFileSync(join(root, "bundle.json"), JSON.stringify(data)); save();
  return { base, root, data, save, folder };
}

test("installation resolves only matching bundled runtime/model, never mutable resource code", async t => {
  const f = fixture(t);
  assert.equal((await verifyBundle(f.root, process.platform, process.arch)).data.backend, f.data.backend);
  const config = bundledEngineConfig(join(f.base, "resources"), join(f.base, "user-data"));
  assert.equal(config.entry, join(f.root, "tools/engine.py"));
  assert.equal(config.python, join(f.root, f.data.python));
  assert.equal(config.bundled.model, join(f.root, f.folder));
  assert.ok(existsSync(join(config.root, "productions")));
  assert.ok(!relative(f.root, config.root).startsWith("models"), "mutable data is separate from installation resources");
  assert.equal(bundledEngineConfig(join(f.base, "missing"), join(f.base, "data")), null);
});

test("incomplete/different-platform/corrupt installation assets block packaging", async t => {
  const f = fixture(t);
  f.data.arch = process.arch === "arm64" ? "x64" : "arm64"; f.save();
  assert.throws(() => readBundle(f.root, process.platform, process.arch), /mismatch/);
  f.data.arch = process.arch; f.data.files = f.data.files.filter(row => row.path !== "licenses/MODEL.txt"); f.save();
  assert.throws(() => readBundle(f.root), /Missing/);
  const license = join(f.root, "licenses/MODEL.txt"); const bytes = readFileSync(license);
  f.data.files.push({ path: "licenses/MODEL.txt", bytes: bytes.length, sha256: "0".repeat(64) }); f.save();
  await assert.rejects(verifyBundle(f.root, process.platform, process.arch), /digest mismatch/);
});

test("bundled executable/model paths cannot escape or follow user symlinks", t => {
  const f = fixture(t);
  f.data.python = "../external"; f.save();
  assert.throws(() => bundledEngineConfig(join(f.base, "resources"), join(f.base, "data")));
  f.data.python = "runtime/python"; f.save();
  const asset = join(f.root, f.folder, "config.json"); rmSync(asset); const outside = join(f.base, "external"); writeFileSync(outside, "{}"); symlinkSync(outside, asset);
  assert.throws(() => readBundle(f.root), /symlink/i);
});
