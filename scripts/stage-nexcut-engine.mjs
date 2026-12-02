// Build-time only. Runtime never downloads dependencies/models or accepts these paths.
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, copyFileSync, chmodSync, statSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { RUNTIME_KEYS, CLOUD_LICENSES, RELEASE_PATHS, runtimeContract, forbiddenName, nativeLinkage } from './nexcut-cloud-contract.mjs';
import { verifyBundle } from './check-nexcut-engine-bundle.mjs';

function source(value) {
  if (!value || !isAbsolute(value) || !statSync(value).isDirectory()) throw new Error('Build inputs must be explicit existing absolute directories');
  return realpathSync(value);
}
function safeRelative(root, value) {
  if (typeof value !== 'string' || !value || /[\x00-\x1f:]/.test(value) || isAbsolute(value) || value.includes('\\') || value.split('/').some(part => !part || part === '.' || part === '..')) throw new Error('Invalid build input path');
  const path = join(root, value); let current = root;
  for (const part of value.split('/')) { current = join(current, part); if (lstatSync(current).isSymbolicLink()) throw new Error('Portable runtime cannot reference developer symlinks'); }
  if (!statSync(path).isFile()) throw new Error('Build input must be a regular file');
  return path;
}
function copyTree(from, to, budget) {
  if (++budget.count > 100000) throw new Error('Engine bundle is too large');
  const info = lstatSync(from);
  if (info.isSymbolicLink()) throw new Error('Engine/runtime build artifacts must not contain symlinks');
  if (info.isDirectory()) {
    mkdirSync(to, { recursive: true });
    for (const name of readdirSync(from)) {
      if (name === '__pycache__' || name === '.DS_Store' || name.endsWith('.pyc')) continue;
      if (forbiddenName(name)) throw new Error('User data/credentials must not enter an engine bundle');
      copyTree(join(from, name), join(to, name), budget);
    }
  } else if (info.isFile()) { mkdirSync(dirname(to), { recursive: true }); copyFileSync(from, to); chmodSync(to, info.mode & 0o777); }
  else throw new Error('Special files must not enter engine bundles');
}
async function inventory(root) {
  const rows = [], stack = [root];
  while (stack.length) {
    const directory = stack.pop();
    for (const name of readdirSync(directory)) {
      const path = join(directory, name), info = lstatSync(path);
      if (info.isDirectory()) stack.push(path);
      else {
        const hash = createHash('sha256');
        for await (const part of createReadStream(path)) hash.update(part);
        rows.push({ path: relative(root, path).split(sep).join('/'), bytes: info.size, sha256: hash.digest('hex') });
      }
    }
  }
  return rows.sort((a, b) => a.path.localeCompare(b.path));
}
export async function stage(options) {
  const engine = source(options.engine), runtime = source(options.runtime), licenses = source(options.licenses);
  const platform = options.platform ?? process.platform, arch = options.arch ?? process.arch;
  if (platform !== process.platform || arch !== process.arch) throw new Error('Stage and qualify the engine on its matching native platform/architecture');
  const configFile = safeRelative(runtime, 'runtime.json');
  if (statSync(configFile).size > 16384) throw new Error('Runtime manifest too large');
  const config = JSON.parse(readFileSync(configFile, 'utf8'));
  const cloud = config.version === 2;
  if (cloud) runtimeContract(runtime, config, platform, arch, safeRelative);
  if (![1, 2].includes(config.version) || config.platform !== platform || config.arch !== arch) throw new Error('Runtime artifact architecture mismatch');
  for (const key of ['python', 'ffmpeg', 'ffprobe']) safeRelative(runtime, config[key]);
  const model = cloud ? null : source(options.model);
  const backend = cloud ? 'qwen-cloud' : platform === 'darwin' && arch === 'arm64' ? 'mlx-whisper' : 'faster-whisper';
  const names = cloud ? [] : backend === 'mlx-whisper' ? ['config.json', 'weights.safetensors'] : ['config.json', 'model.bin', 'tokenizer.json', 'vocabulary.json', 'preprocessor_config.json'];
  for (const name of names) if (!existsSync(join(model, name))) throw new Error(`Missing ASR artifact: ${name}`);
  for (const name of (cloud ? CLOUD_LICENSES : ['ASR.txt', 'MODEL.txt', 'PYTHON.txt', 'FFMPEG.txt'])) safeRelative(licenses, name);
  const output = resolve(options.output);
  if (!isAbsolute(options.output) || existsSync(output)) throw new Error('Output must be a new absolute directory; existing output is never removed');
  for (const input of [engine, runtime, model, licenses].filter(Boolean)) {
    const child = relative(input, output);
    if (!child || (!child.startsWith(`..${sep}`) && child !== '..' && !isAbsolute(child))) throw new Error('Staging output cannot be inside a build input');
  }
  mkdirSync(dirname(output), { recursive: true });
  const temporary = `${output}.staging-${process.pid}`;
  if (existsSync(temporary)) throw new Error('Staging path already exists');
  mkdirSync(temporary);
  const smokeHome = mkdtempSync(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), 'nexcut-offline-smoke-'));
  const smokeEnv = { PATH: process.platform === 'win32' ? (process.env.SYSTEMROOT ?? 'C:\\Windows') + '/System32' : '/usr/bin:/bin:/usr/sbin:/sbin',
    SYSTEMROOT: process.env.SYSTEMROOT ?? '', HOME: smokeHome, USERPROFILE: smokeHome, TMPDIR: smokeHome, TMP: smokeHome, TEMP: smokeHome,
    HF_HUB_OFFLINE: '1', HF_HUB_DISABLE_TELEMETRY: '1', TRANSFORMERS_OFFLINE: '1', PYTHONDONTWRITEBYTECODE: '1' };
  try {
    const budget = { count: 0 };
    // Use a reviewed engine release artifact, not the developer checkout/data root.
    for (const name of (cloud ? RELEASE_PATHS : ['tools', 'assets', 'library', 'styles', 'packages', 'requirements'])) if (existsSync(join(engine, name))) copyTree(join(engine, name), join(temporary, name), budget);
    if (!existsSync(join(temporary, 'tools', 'engine.py'))) throw new Error('Engine release artifact is incomplete');
    copyTree(runtime, join(temporary, 'runtime'), budget);
    copyTree(licenses, join(temporary, 'licenses'), budget);
    const modelFolder = backend === 'mlx-whisper' ? 'mlx-whisper-large-v3-turbo' : 'faster-whisper-large-v3-turbo';
    const targetModel = join(temporary, 'models', modelFolder); if (!cloud) mkdirSync(targetModel, { recursive: true });
    // HF snapshots use blob links. Materialize ONLY explicitly selected model files,
    // never copy the cache or its metadata/credentials into an installation.
    for (const name of names) {
      const path = realpathSync(join(model, name));
      if (!statSync(path).isFile()) throw new Error('Model artifact is not a regular file');
      copyFileSync(path, join(targetModel, name));
    }
    const manifest = { version: cloud ? 2 : 1, platform, arch, backend,
      ...Object.fromEntries((cloud ? RUNTIME_KEYS : ['python', 'ffmpeg', 'ffprobe']).map(key => [key, `runtime/${config[key]}`])),
      ...(cloud ? { licenses: CLOUD_LICENSES.map(name => `licenses/${name}`) } : {}), files: await inventory(temporary) };
    writeFileSync(join(temporary, 'bundle.json'), JSON.stringify(manifest));
    await verifyBundle(temporary, platform, arch);
    if (cloud) nativeLinkage(temporary, manifest.files.map(row => row.path), platform);
    // A copied venv with absolute developer paths is not a portable Python runtime.
    // Test from the staged directory with HOME and import/network environment removed.
    const localScript = 'import sys,socket,importlib.util,pathlib; sys.dont_write_bytecode=True; socket.socket.connect=lambda *a,**k: (_ for _ in ()).throw(RuntimeError("offline")); expected=pathlib.Path(sys.argv[1]).resolve(); assert pathlib.Path(sys.prefix).resolve().is_relative_to(expected); assert pathlib.Path(sys.executable).resolve().is_relative_to(expected); assert importlib.util.find_spec("numpy"); assert importlib.util.find_spec(sys.argv[2]); import numpy; __import__(sys.argv[2])';
    const cloudScript = 'import sys,socket,pathlib; sys.dont_write_bytecode=True; socket.socket.connect=lambda *a,**k: (_ for _ in ()).throw(RuntimeError("offline")); expected=pathlib.Path(sys.argv[1]).resolve(); assert pathlib.Path(sys.prefix).resolve().is_relative_to(expected); assert pathlib.Path(sys.executable).resolve().is_relative_to(expected); import PIL.Image,cv2,pyJianYingDraft,pymediainfo,imageio,fontTools.subset';
    const script = cloud ? cloudScript : localScript;
    const probe = spawnSync(join(temporary, manifest.python), ['-I', '-B', '-c', script, join(temporary, 'runtime'), backend === 'mlx-whisper' ? 'mlx_whisper' : 'faster_whisper'], { cwd: temporary, env: smokeEnv, timeout: 60000, maxBuffer: 65536, encoding: 'utf8' });
    if (probe.status !== 0) throw new Error('Staged Python runtime is not relocatable/importable offline; prepare a native portable runtime first');
    for (const key of ['ffmpeg', 'ffprobe']) {
      const result = spawnSync(join(temporary, manifest[key]), ['-version'], { cwd: temporary, env: smokeEnv, timeout: 10000, maxBuffer: 65536 });
      if (result.status !== 0) throw new Error(`Staged ${key} cannot run independently`);
    }
    if (cloud) {
      for (const key of ['node', 'chromium']) {
        const args = key === 'chromium' && platform === 'win32' ? ['--headless', '--disable-gpu', '--no-first-run', '--no-default-browser-check', `--user-data-dir=${join(smokeHome, 'chrome-probe')}`, '--dump-dom', 'about:blank'] : ['--version'];
        const result = spawnSync(join(temporary, manifest[key]), args, { cwd: temporary, env: smokeEnv, timeout: 30000, maxBuffer: 65536 });
        if (result.status !== 0) throw new Error(`Staged ${key} cannot run independently`);
      }
      const result = spawnSync(join(temporary, manifest.node), [join(temporary, manifest.hypit), '--help'], { cwd: temporary, env: smokeEnv, timeout: 30000, maxBuffer: 65536 });
      if (result.status !== 0) throw new Error('Staged Hypit CLI cannot load offline with package Node');
    }
    // Recheck inventoried files after smoke; no hidden mutation is accepted.
    await verifyBundle(temporary, platform, arch);
    renameSync(temporary, output);
    return { output, platform, arch, backend, files: manifest.files.length };
  } catch (error) { rmSync(temporary, { recursive: true, force: true }); throw error; } finally { rmSync(smokeHome, { recursive: true, force: true }); }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const options = {};
  for (let i = 2; i < process.argv.length; i += 2) {
    const key = process.argv[i]?.replace(/^--/, '');
    if (!['engine', 'runtime', 'model', 'licenses', 'output', 'platform', 'arch'].includes(key) || !process.argv[i + 1]) throw new Error('Use --engine --runtime [--model (legacy v1 only)] --licenses --output [--platform --arch]');
    options[key] = process.argv[i + 1];
  }
  console.log(JSON.stringify(await stage(options)));
}
