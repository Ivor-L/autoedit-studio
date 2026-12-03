// Build-time native Windows qualification. Never downloads dependencies.
import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { localPath, verifyBundle } from './check-nexcut-engine-bundle.mjs';
import { CLOUD_LICENSES, nativeArchitecture, runtimeContract } from './nexcut-cloud-contract.mjs';
import { stage } from './stage-nexcut-engine.mjs';

const here = dirname(fileURLToPath(import.meta.url));

export function validateMetadata(data) {
  const keys = ['version', 'platform', 'arch', 'engineCommit', 'pythonVersion', 'nodeVersion', 'hypitVersion'];
  if (!data || typeof data !== 'object' || Array.isArray(data) || Object.keys(data).length !== keys.length || keys.some(key => !(key in data)) ||
      data.version !== 1 || data.platform !== 'win32' || data.arch !== 'x64' ||
      typeof data.engineCommit !== 'string' || !/^[a-f0-9]{40}$/.test(data.engineCommit) ||
      typeof data.pythonVersion !== 'string' || !/^3\.11\.\d+$/.test(data.pythonVersion) ||
      typeof data.nodeVersion !== 'string' || !/^\d+\.\d+\.\d+$/.test(data.nodeVersion) || Number(data.nodeVersion.split('.')[0]) < 24 ||
      data.hypitVersion !== '0.3.2') throw new Error('Invalid pinned Windows kit metadata');
  return data;
}

export function validateKit(kit) {
  if (!isAbsolute(kit) || lstatSync(kit).isSymbolicLink() || !statSync(kit).isDirectory()) throw new Error('Use an absolute materialized kit directory');
  const metadataFile = localPath(kit, 'windows-kit.json');
  if (statSync(metadataFile).size > 16384) throw new Error('Oversized Windows kit metadata');
  const metadata = validateMetadata(JSON.parse(readFileSync(metadataFile, 'utf8')));
  const runtime = join(kit, 'runtime'), engine = join(kit, 'engine'), licenses = join(kit, 'licenses');
  const runtimeFile = localPath(kit, 'runtime/runtime.json');
  if (statSync(runtimeFile).size > 16384) throw new Error('Oversized Windows runtime metadata');
  const config = runtimeContract(runtime, JSON.parse(readFileSync(runtimeFile, 'utf8')), 'win32', 'x64', localPath);
  localPath(engine, 'tools/engine.py');
  localPath(engine, 'tools/ocr.py');
  localPath(engine, 'tools/person_matte_onnx.py');
  const model = localPath(engine, 'models/modnet/model.onnx');
  if (statSync(model).size < 1024 * 1024) throw new Error('Windows MODNet model is incomplete');
  for (const name of CLOUD_LICENSES) localPath(licenses, name);
  const modules = config.hypit.slice(0, config.hypit.lastIndexOf('node_modules/') + 'node_modules/'.length);
  const hypit = JSON.parse(readFileSync(localPath(runtime, `${modules}@hypit/hypit/package.json`), 'utf8'));
  if (hypit.version !== metadata.hypitVersion) throw new Error('Hypit package/version mismatch');
  return { metadata, config, runtime, engine, licenses };
}

export function verifyWindowsPayloads(root) {
  const pending = [root];
  let files = 0;
  while (pending.length) {
    const directory = pending.pop();
    for (const name of readdirSync(directory)) {
      const file = join(directory, name), info = lstatSync(file);
      if (++files > 100000 || info.isSymbolicLink()) throw new Error('Unsafe Windows native payload tree');
      if (info.isDirectory()) pending.push(file);
      else if (!info.isFile()) throw new Error('Special Windows payload file');
      else if (/\.(exe|dll|pyd|node)$/i.test(name)) nativeArchitecture(file, 'win32', 'x64', false);
    }
  }
}

export async function assemble({ kit, output }) {
  if (process.platform !== 'win32' || process.arch !== 'x64') throw new Error('Windows kit assembly requires native win32/x64; cross-qualification is forbidden');
  if (!output || !isAbsolute(output) || existsSync(output)) throw new Error('Output must be a new absolute directory');
  const input = validateKit(kit);
  verifyWindowsPayloads(input.runtime); // Reject foreign wheels/DLLs before execution.
  const home = mkdtempSync(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), 'nexcut-windows-probe-'));
  let staged = false;
  try {
    const result = await stage({ engine: input.engine, runtime: input.runtime, licenses: input.licenses, output });
    staged = true;
    const bundle = await verifyBundle(output, 'win32', 'x64');
    const env = { SYSTEMROOT: process.env.SYSTEMROOT ?? 'C:\\Windows', HOME: home, USERPROFILE: home,
      LOCALAPPDATA: home, APPDATA: home, TEMP: home, TMP: home, PYTHONDONTWRITEBYTECODE: '1',
      HF_HUB_OFFLINE: '1', TRANSFORMERS_OFFLINE: '1', HF_HUB_DISABLE_TELEMETRY: '1',
      AUTOEDIT_ROOT: home, AUTOEDIT_BUNDLED_RUNTIME: '1', AUTOEDIT_BUNDLED_BACKEND: 'qwen-cloud',
      AUTOEDIT_RUNTIME_MANIFEST: join(output, 'runtime/runtime.json'),
      PATH: [dirname(join(output, bundle.data.python)), dirname(join(output, bundle.data.ffmpeg)),
        dirname(join(output, bundle.data.ffprobe)), dirname(join(output, bundle.data.node)),
        join(process.env.SYSTEMROOT ?? 'C:\\Windows', 'System32')].join(';') };
    const probe = spawnSync(join(output, bundle.data.python), ['-I', '-B', join(here, 'probe-nexcut-windows-runtime.py'), output, home, input.metadata.pythonVersion],
      { cwd: home, env, timeout: 180000, encoding: 'utf8', maxBuffer: 65536 });
    if (probe.status !== 0) { console.error(probe.stderr.slice(-16000)); throw new Error('Windows Python/OCR/MODNet/media/engine offline qualification failed (inspect privately)'); }
    const node = spawnSync(join(output, bundle.data.node), ['--version'], { cwd: home, env, timeout: 15000, encoding: 'utf8' });
    if (node.status !== 0 || node.stdout.trim() !== `v${input.metadata.nodeVersion}`) throw new Error('Windows Node version differs from pinned kit');
    await verifyBundle(output, 'win32', 'x64'); // Imports must not mutate installed inputs.
    return { ...result, engineCommit: input.metadata.engineCommit, pythonVersion: input.metadata.pythonVersion, nodeVersion: input.metadata.nodeVersion };
  } catch (error) {
    if (staged) rmSync(output, { recursive: true, force: true }); // Only our successfully staged new output.
    throw error;
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.length !== 4 || args[0] !== '--kit' || args[2] !== '--output') throw new Error('Use --kit <absolute-directory> --output <new-absolute-directory>');
  console.log(JSON.stringify(await assemble({ kit: args[1], output: args[3] })));
}
