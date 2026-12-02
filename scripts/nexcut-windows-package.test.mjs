import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { assemble, validateKit, validateMetadata, verifyWindowsPayloads } from './assemble-nexcut-windows-engine.mjs';
import { assertBootProbe, probeEnvironment } from './verify-nexcut-windows-package.mjs';
import { CLOUD_LICENSES } from './nexcut-cloud-contract.mjs';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const metadata = { version: 1, platform: 'win32', arch: 'x64', engineCommit: '2'.repeat(40),
  pythonVersion: '3.11.9', nodeVersion: '24.20.0', hypitVersion: '0.3.2' };
const runtime = { version: 2, platform: 'win32', arch: 'x64', backend: 'qwen-cloud',
  python: 'python/python.exe', ffmpeg: 'bin/ffmpeg.exe', ffprobe: 'bin/ffprobe.exe', node: 'node/node.exe',
  hypit: 'node/node_modules/@hypit/hypit/bin/hypit.mjs', chromium: 'chromium/chrome.exe' };
function temporary(t) {
  const dir = mkdtempSync(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), 'windows-kit-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
function put(dir, name, data) {
  const path = join(dir, name);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, typeof data === 'object' && !Buffer.isBuffer(data) ? JSON.stringify(data) : data);
}
function kit(t) {
  const dir = temporary(t);
  put(dir, 'windows-kit.json', metadata);
  put(dir, 'runtime/runtime.json', runtime);
  for (const key of ['python', 'ffmpeg', 'ffprobe', 'node', 'hypit', 'chromium']) put(dir, `runtime/${runtime[key]}`, 'fixture');
  put(dir, 'runtime/node/node_modules/@hypit/hypit/package.json', { version: '0.3.2' });
  for (const name of ['engine.py', 'ocr.py', 'person_matte_onnx.py']) put(dir, `engine/tools/${name}`, '# fixture');
  put(dir, 'engine/models/modnet/model.onnx', Buffer.alloc(1024 * 1024));
  for (const name of CLOUD_LICENSES) put(dir, `licenses/${name}`, 'fixture notice, not legal approval');
  return dir;
}
function pe(machine = 0x8664) {
  const data = Buffer.alloc(128);
  data.write('MZ'); data.writeUInt32LE(64, 60); data.write('PE\0\0', 64); data.writeUInt16LE(machine, 68);
  return data;
}

test('pinned metadata rejects foreign/unpinned runtime versions and unknown keys', () => {
  assert.deepEqual(validateMetadata(metadata), metadata);
  for (const bad of [null, { ...metadata, platform: 'darwin' }, { ...metadata, arch: 'arm64' },
    { ...metadata, pythonVersion: '3.12.1' }, { ...metadata, nodeVersion: '22.0.0' },
    { ...metadata, hypitVersion: '^0.3.2' }, { ...metadata, engineCommit: 'main' }, { ...metadata, secret: 'no' }]) {
    assert.throws(() => validateMetadata(bad), /metadata/);
  }
});

test('complete native kit contract resolves explicit paths; missing model and wrong Hypit fail', t => {
  const dir = kit(t);
  assert.equal(validateKit(dir).metadata.engineCommit, metadata.engineCommit);
  put(dir, 'engine/models/modnet/model.onnx', 'truncated');
  assert.throws(() => validateKit(dir), /MODNet/);
  put(dir, 'engine/models/modnet/model.onnx', Buffer.alloc(1024 * 1024));
  put(dir, 'runtime/node/node_modules/@hypit/hypit/package.json', { version: '0.3.1' });
  assert.throws(() => validateKit(dir), /Hypit/);
  put(dir, 'runtime/runtime.json', { ...runtime, node: '../system/node.exe' });
  assert.throws(() => validateKit(dir), /path/);
});

test('PE scan checks native wheels, DLLs and addon architecture before execution', t => {
  const dir = temporary(t);
  for (const name of ['python.exe', 'module.pyd', 'vcruntime140.dll', 'addon.node']) put(dir, name, pe());
  verifyWindowsPayloads(dir);
  put(dir, 'module.pyd', pe(0xaa64));
  assert.throws(() => verifyWindowsPayloads(dir), /not native win32\/x64/);
  put(dir, 'module.pyd', '# shell wrapper is not Python');
  assert.throws(() => verifyWindowsPayloads(dir), /not native/);
});

test('linked kits cannot bypass materialization', { skip: process.platform === 'win32' ? 'Windows symlink privilege not guaranteed' : false }, t => {
  const dir = kit(t), link = join(temporary(t), 'link');
  symlinkSync(dir, link);
  assert.throws(() => validateKit(link), /materialized/);
});

test('assembly on a foreign host fails closed without writing/deleting output', { skip: process.platform === 'win32' && process.arch === 'x64' }, async t => {
  const dir = temporary(t), output = join(dir, 'existing');
  mkdirSync(output); put(output, 'keep.txt', 'unchanged');
  await assert.rejects(assemble({ kit: dir, output }), /cross-qualification/);
  assert.equal(readFileSync(join(output, 'keep.txt'), 'utf8'), 'unchanged');
});

const probe = () => ({ ok: true, appName: 'NexCut', platform: 'win32', maximized: true, menuCount: 0, ctrlRBlocked: true,
  projectRemove: { ok: true, removed: false, sessionsRemoved: 0 }, sessionList: { complete: true, capabilitiesConsistent: true,
    returnedCount: 800, listDurationsMs: Array(8).fill(20), maxMainGapMs: 30, heartbeatDurationsMs: [10, 20] } });
test('packaged boot probe rejects wrong branding, broken preload/Host and slow/missing readings', () => {
  assert.doesNotThrow(() => assertBootProbe(probe(), 0));
  for (const mutate of [p => { p.appName = 'PI-Desktop'; }, p => { p.platform = 'darwin'; },
    p => { p.ctrlRBlocked = false; }, p => { p.projectRemove.removed = true; },
    p => { p.sessionList.returnedCount = 0; }, p => { p.sessionList.listDurationsMs = []; },
    p => { p.sessionList.listDurationsMs[0] = 1000; }, p => { p.sessionList.maxMainGapMs = NaN; },
    p => { p.sessionList.heartbeatDurationsMs = []; }]) {
    const bad = probe(); mutate(bad); assert.throws(() => assertBootProbe(bad, 0), /probe failed/);
  }
  assert.throws(() => assertBootProbe(probe(), 1), /probe failed/);
  assert.throws(() => assertBootProbe(undefined, 0), /probe failed/);
});

test('boot environment has isolated profile and no inherited provider/injection variables', () => {
  const env = probeEnvironment('C:/isolated');
  assert.equal(env.PI_DESKTOP_DATA_DIR.replaceAll('\\', '/'), 'C:/isolated/desktop');
  assert.equal(env.PI_DESKTOP_CAPTURE, '1');
  for (const key of ['OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'NODE_OPTIONS', 'PYTHONPATH', 'GH_TOKEN', 'ELECTRON_RUN_AS_NODE', 'HTTP_PROXY']) {
    assert.equal(key in env, false);
  }
});

test('internal native workflow has no public artifact/release/feed upload and restricts private capabilities', () => {
  const workflow = readFileSync(join(root, '.github/workflows/nexcut-windows-package.yml'), 'utf8');
  assert.match(workflow, /workflow_dispatch:/);
  assert.match(workflow, /environment: nexcut-windows-build/);
  assert.match(workflow, /runs-on: windows-2025/);
  assert.match(workflow, /NEXCUT_WINDOWS_TRANSFER/);
  assert.match(workflow, /persist-credentials: false/);
  assert.match(workflow, /run-nexcut-windows-internal.ps1/);
  const jobEnv = workflow.split("    env:\n")[1].split("    steps:")[0];
  assert.doesNotMatch(jobEnv, /runner\.temp/);
  assert.doesNotMatch(workflow, /pull_request:|push:|actions\/cache|rust-cache|gh release|contents: write|upload-artifact|secrets\.GH_TOKEN/);
});

test('Windows browser qualification uses sandboxed CDP execution and actual rendering', () => {
  const stage = readFileSync(join(root, 'scripts/stage-nexcut-engine.mjs'), 'utf8');
  const producer = readFileSync(join(root, 'scripts/build-nexcut-windows-runtime.py'), 'utf8');
  const probe = readFileSync(join(root, 'scripts/probe-nexcut-browser.mjs'), 'utf8');
  assert.match(stage, /await probeBrowser/); assert.match(producer, /probe-nexcut-browser.mjs/);
  assert.match(probe, /Page.captureScreenshot/); assert.match(probe, /Runtime.evaluate/);
  assert.doesNotMatch(probe, /--no-sandbox/);
});

test('Windows runtime removes upstream build-only tsconfig files rather than relaxing path gates', () => {
  const producer = readFileSync(join(root, 'scripts/build-nexcut-windows-runtime.py'), 'utf8');
  assert.match(producer, /rglob\("\*tsconfig\*\.json"\)/);
  const contract = readFileSync(join(root, 'scripts/nexcut-cloud-contract.mjs'), 'utf8');
  assert.match(contract, /Non-relocatable developer path in manifest/);
});

test('native installer builds explicit workspace outputs before bundling', () => {
  const source = readFileSync(join(root, 'scripts/run-nexcut-windows-internal.ps1'), 'utf8');
  assert.match(source, /packages\/shared\/dist\/index\.js/);
  assert.ok(source.indexOf("Run-Native 'workspace'") < source.indexOf("Run-Native 'desktop'"));
});

test('internal Windows delivery builds setup and ZIP in one pass without optional portable recompression', () => {
  const source = readFileSync(join(root, 'scripts/run-nexcut-windows-internal.ps1'), 'utf8');
  assert.match(source, /electron-builder --win nsis zip/);
  assert.doesNotMatch(source, /run dist:win|Run-Native 'portable'/);
  assert.match(source, /Run-Native 'installed'/); assert.match(source, /Run-Native 'zip'/);
});

test('NSIS target uses canonical Windows separators and waits for installed executable', () => {
  const source = readFileSync(join(root, 'scripts/run-nexcut-windows-internal.ps1'), 'utf8');
  assert.match(source, /System\.IO\.Path\]::GetFullPath/);
  assert.match(source, /NSIS target executable did not appear/);
});

test('internal artifacts survive installer failures and installer process has a bounded wait', () => {
  const source = readFileSync(join(root, 'scripts/run-nexcut-windows-internal.ps1'), 'utf8');
  assert.match(source, /WaitForExit\(240000\)/);
  assert.match(source, /if \(Test-Path "\$base\/delivery"\)/);
  assert.doesNotMatch(source, /Start-Process .*Uninstall/);
});

test('private result packaging streams large installer files without PowerShell archive buffering', () => {
  const source = readFileSync(join(root, 'scripts/run-nexcut-windows-internal.ps1'), 'utf8');
  assert.match(source, /archive-nexcut-windows-result.py/); assert.doesNotMatch(source, /Compress-Archive/);
});
