import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { register } from 'node:module';
import test from 'node:test';
register(new URL('./helpers/ts-import-hooks.mjs', import.meta.url));
const { bundledEngineConfig } = await import('../electron/main/nexcut-engine/bundle.ts');
const { engineEnvironment } = await import('../electron/main/nexcut-engine/supervisor.ts');
const { verifyBundle } = await import('../../../scripts/check-nexcut-engine-bundle.mjs');
const { CLOUD_REQUIRED, NATIVE_HELPERS, CLOUD_LICENSES, nativeArchitecture } = await import('../../../scripts/nexcut-cloud-contract.mjs');
const { stage } = await import('../../../scripts/stage-nexcut-engine.mjs');

function fixture(t) {
  const base = mkdtempSync(join(process.env.PI_SCRATCH_DIR, 'cloud bundle spaced '));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const root = join(base, 'resources/nexcut-engine');
  const config = { version: 2, platform: process.platform, arch: process.arch, backend: 'qwen-cloud', python: 'python/bin/python3', ffmpeg: 'bin/ffmpeg', ffprobe: 'bin/ffprobe', node: 'bin/node', hypit: 'node/node_modules/@hypit/hypit/bin/hypit.mjs', chromium: 'browser/chrome' };
  const data = { ...config, ...Object.fromEntries(['python', 'ffmpeg', 'ffprobe', 'node', 'hypit', 'chromium'].map(key => [key, `runtime/${config[key]}`])), licenses: CLOUD_LICENSES.map(name => `licenses/${name}`), files: [] };
  const put = (path, text) => {
    const file = join(root, path); mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, text, { mode: 0o755 });
    const bytes = readFileSync(file);
    data.files = data.files.filter(row => row.path !== path);
    data.files.push({ path, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') });
  };
  const native = Buffer.alloc(64);
  // Synthetic headers are only parser fixtures, never executed by these tests.
  if (process.platform === 'darwin') { native.writeUInt32LE(0xfeedfacf); native.writeUInt32LE(process.arch === 'arm64' ? 0x100000c : 0x1000007, 4); }
  else if (process.platform === 'linux') { native.set([127, 69, 76, 70]); native[5] = 1; native.writeUInt16LE(process.arch === 'arm64' ? 183 : 62, 18); }
  for (const path of [...CLOUD_REQUIRED, 'tools/engine.py', 'tools/engine_runtime.py', 'tools/platform_env.py', 'tools/engine_transcriptions.py', 'tools/transcription_media.py', 'tools/local_transcription_runner.py', 'tools/transcription_bundle.py', ...data.licenses]) put(path, 'synthetic reviewed resource');
  put('licenses/ASR.txt', 'Qwen cloud ASR is a remote service; no Qwen/Whisper model weights are distributed. Service terms apply.');
  for (const key of ['python', 'ffmpeg', 'ffprobe', 'node', 'chromium']) put(data[key], native);
  for (const path of process.platform === 'darwin' ? NATIVE_HELPERS : []) put(path, native);
  put('packages/lab-scenes/package.json', '{"name":"@lab/scenes"}');
  put('runtime/node/node_modules/@lab/scenes/package.json', '{"name":"@lab/scenes"}');
  put('packages/lab-scenes/src/index.js', 'export const revision = "current";');
  put('runtime/node/node_modules/@lab/scenes/src/index.js', 'export const revision = "current";');
  put(data.hypit, '// synthetic JS CLI');
  put('styles/default.json', JSON.stringify({ official: true, font: 'assets/fonts/default.ttf' }));
  put('assets/fonts/default.ttf', 'synthetic font');
  put('assets/fonts/SourceHanSerifSC-Bold.otf', 'synthetic caption font');
  put('runtime/runtime.json', JSON.stringify(config));
  const save = () => writeFileSync(join(root, 'bundle.json'), JSON.stringify(data)); save();
  return { base, root, data, config, put, save, resolve: dataDir => bundledEngineConfig(join(base, 'resources'), dataDir ?? join(base, 'user data')) };
}

test('cloud v2 qualifies without local model and propagates trusted absolute runtime paths', async t => {
  const f = fixture(t);
  assert.equal((await verifyBundle(f.root, process.platform, process.arch)).data.version, 2);
  const launch = f.resolve();
  const env = engineEnvironment(launch);
  assert.equal(launch.python, join(f.root, f.data.python));
  assert.equal(env.AUTOEDIT_ASR_PYTHON, launch.python);
  assert.equal(env.AUTOEDIT_RUNTIME_MANIFEST, join(f.root, 'runtime/runtime.json'));
  assert.equal(env.AUTOEDIT_BUNDLED_BACKEND, 'qwen-cloud');
  assert.equal(env.AUTOEDIT_NODE, join(f.root, f.data.node));
  assert.equal(env.AUTOEDIT_CHROMIUM, join(f.root, f.data.chromium));
  assert.equal(env.AUTOEDIT_BUNDLED_ASR_MODEL, undefined);
  assert.ok(env.PATH.includes(join(f.root, 'runtime/bin')));
  assert.ok(env.PATH.includes('/usr/bin'));
  assert.ok(!env.PATH.includes('/opt/homebrew'));
  assert.equal(env.PYTHONPATH, undefined);
  assert.equal(env.NODE_OPTIONS, undefined);
  assert.equal(env.DASHSCOPE_API_KEY, undefined);
});

test('cloud v2 rejects foreign runtime manifest, paths, architecture, unlisted files and corruption', async t => {
  const f = fixture(t);
  f.data.node = '/usr/bin/node'; f.save();
  assert.throws(() => f.resolve(), /mismatch|path/i);
  f.data.node = 'runtime/' + f.config.node;
  f.config.python = '../developer/python'; f.put('runtime/runtime.json', JSON.stringify(f.config)); f.save();
  assert.throws(() => f.resolve(), /mismatch|path/i);
  f.config.python = 'python/bin/python3'; f.put('runtime/runtime.json', JSON.stringify(f.config)); f.save();
  const wrong = Buffer.alloc(64); wrong.writeUInt32LE(0xfeedfacf); wrong.writeUInt32LE(7, 4);
  f.put(f.data.node, wrong); f.save();
  await assert.rejects(verifyBundle(f.root, process.platform, process.arch), /not native/);
});

test('cloud v2 refuses symlinks, installed data-root overlap and shell shim executables', t => {
  const f = fixture(t);
  assert.throws(() => f.resolve(join(f.root, 'mutable')), /installation/);
  assert.throws(() => f.resolve(join(f.root, '..')), /installation/);
  const node = join(f.root, f.data.node); rmSync(node); symlinkSync('/usr/bin/true', node);
  assert.throws(() => f.resolve(), /Symlink/);
  const fake = join(f.base, 'fake-node'); writeFileSync(fake, '#!/usr/bin/env node\n', { mode: 0o755 });
  assert.throws(() => nativeArchitecture(fake, process.platform, process.arch), /not native/);
});

test('cloud v2 strict inventory rejects digest mutations, uninventoried files and credentials', async t => {
  const f = fixture(t);
  writeFileSync(join(f.root, 'styles/default.json'), 'mutated');
  await assert.rejects(verifyBundle(f.root, process.platform, process.arch), /mismatch/);
  f.put('styles/default.json', JSON.stringify({ official: true, font: 'assets/fonts/default.ttf' })); f.save();
  writeFileSync(join(f.root, 'runtime/unreviewed'), 'unlisted');
  await assert.rejects(verifyBundle(f.root, process.platform, process.arch), /Uninventoried/);
  rmSync(join(f.root, 'runtime/unreviewed'));
  f.put('runtime/.env.production', 'SYNTHETIC_SECRET=not-a-key'); f.save();
  await assert.rejects(verifyBundle(f.root, process.platform, process.arch), /Unsafe/);
});

test('stager accepts cloud manifest without --model but rejects unsafe source before running any tool', async t => {
  const f = fixture(t);
  const runtime = join(f.root, 'runtime');
  symlinkSync('/usr/bin/true', join(runtime, 'external-link'));
  await assert.rejects(stage({ engine: f.root, runtime, licenses: join(f.root, 'licenses'), output: join(f.base, 'new staging') }), /symlink/i);
});

test('cloud manifests remain relative when the installation is relocated to a spaced path', async t => {
  const f = fixture(t);
  const resources = join(f.base, 'Relocated App With Spaces', 'resources');
  mkdirSync(resources, { recursive: true });
  const relocated = join(resources, 'nexcut-engine');
  renameSync(f.root, relocated);
  await verifyBundle(relocated, process.platform, process.arch);
  const config = bundledEngineConfig(resources, join(f.base, 'clean relocated data'));
  assert.equal(config.python, join(relocated, f.data.python));
  assert.equal(engineEnvironment(config).AUTOEDIT_RUNTIME_MANIFEST, join(relocated, 'runtime/runtime.json'));
  assert.ok(!JSON.stringify(f.data).includes(f.base));
});

test('cloud qualification rejects embedded developer manifests and credential values', async t => {
  const f = fixture(t);
  f.put('runtime/node_modules/fixture/package.json', JSON.stringify({ name: 'fixture', prefix: '/Users/developer/.venv' })); f.save();
  await assert.rejects(verifyBundle(f.root, process.platform, process.arch), /developer path/);
  f.put('runtime/node_modules/fixture/package.json', JSON.stringify({ name: 'fixture', apiKey: 'synthetic-not-a-real-key' })); f.save();
  await assert.rejects(verifyBundle(f.root, process.platform, process.arch), /Credential/);
});


test('cloud contract derives component resolution from the declared nested Hypit installation', async t => {
  const f = fixture(t);
  const actual = 'runtime/node/node_modules/@lab/scenes/package.json';
  f.data.files = f.data.files.filter(row => row.path !== actual); f.save();
  await assert.rejects(verifyBundle(f.root, process.platform, process.arch), /runtime\/node\/node_modules\/@lab\/scenes/);
});


test('cloud audio metadata must be finite and reference an installed recording', async t => {
  const f = fixture(t);
  f.put('library/sfx.json', JSON.stringify({ sounds: [{ file: 'assets/sfx/absent.wav', duration: .8, lufs: -22, peak_db: -10 }] })); f.save();
  await assert.rejects(verifyBundle(f.root, process.platform, process.arch), /Missing audio asset/);
  f.put('assets/sfx/test.wav', 'synthetic recording');
  f.put('library/sfx.json', '{"sounds":[{"file":"assets/sfx/test.wav","duration":0.8,"lufs":-Infinity,"peak_db":-10}]}'); f.save();
  await assert.rejects(verifyBundle(f.root, process.platform, process.arch), /JSON|Unexpected token/);
});


test('cloud qualification refuses stale or extra runtime component code', async t => {
  const f = fixture(t);
  f.put('runtime/node/node_modules/@lab/scenes/src/index.js', 'export const revision = "previous";'); f.save();
  await assert.rejects(verifyBundle(f.root, process.platform, process.arch), /component package differs/);
  f.put('runtime/node/node_modules/@lab/scenes/src/index.js', 'export const revision = "current";');
  f.put('runtime/node/node_modules/@lab/scenes/src/old.js', 'export {};'); f.save();
  await assert.rejects(verifyBundle(f.root, process.platform, process.arch), /component package inventory differs/);
});


test('contextual audio gates real catalog/media, source notices and forbidden sweeps', async t => {
  const f = fixture(t);
  const file = 'assets/sfx/contextual/soft-click.wav';
  const audio = 'synthetic contextual recording';
  const item = { id: 'soft-click', kind: 'click', title: 'Soft click', file,
    license: 'CC0-1.0', sourcePack: 'interface', purposes: ['arrival'], fit: 'Small label landing', avoid: 'Ordinary speech',
    duration: .1, lufs: -28, peak_db: -10, peakAt: .01,
    sha256: createHash('sha256').update(audio).digest('hex') };
  const catalog = () => { f.put('assets/sfx/contextual/catalog.json', JSON.stringify({ version: 1, sounds: [item] })); f.save(); };
  f.put('tools/sound_design.py', '# contextual executor');
  f.put(file, audio);
  f.put('assets/sfx/contextual/LICENSE-interface.txt', 'Creative Commons Zero CC0');
  f.put('assets/sfx/contextual/SOURCES.json', '{}'); catalog();
  await verifyBundle(f.root, process.platform, process.arch);
  item.sha256 = '0'.repeat(64); catalog();
  await assert.rejects(verifyBundle(f.root, process.platform, process.arch), /Contextual sound integrity/);
  item.sha256 = createHash('sha256').update(audio).digest('hex'); item.kind = 'whoosh'; catalog();
  await assert.rejects(verifyBundle(f.root, process.platform, process.arch), /Muted sweep/);
  item.kind = 'click'; item.license = 'unknown'; catalog();
  await assert.rejects(verifyBundle(f.root, process.platform, process.arch), /Unreviewed contextual sound/);
  item.license = 'CC0-1.0'; item.file = 'assets/sfx/contextual/missing.wav'; catalog();
  await assert.rejects(verifyBundle(f.root, process.platform, process.arch), /Missing contextual sound recording/);
});
