import { createHash } from 'node:crypto';
import { createReadStream, existsSync, lstatSync, readFileSync, realpathSync, readdirSync, statSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';

import { cloudManifest, forbiddenName } from './nexcut-cloud-contract.mjs';

const REQUIRED_TOOLS = ['engine.py', 'engine_runtime.py', 'platform_env.py', 'engine_transcriptions.py', 'transcription_media.py', 'local_transcription_runner.py', 'transcription_bundle.py'];
const LIMITS = { files: 100000, manifestBytes: 16 * 1024 * 1024 };
export function localPath(root, value) {
  if (typeof value !== 'string' || !value || /[\x00-\x1f:]/.test(value) || isAbsolute(value) || value.includes('\\') || value.split('/').some(part => !part || part === '.' || part === '..')) throw new Error('Invalid bundled resource path');
  const path = resolve(root, value), suffix = relative(root, path);
  if (suffix.startsWith(`..${sep}`) || suffix === '..' || isAbsolute(suffix)) throw new Error('Bundled resource escapes install root');
  let current = root;
  for (const part of suffix.split(sep)) {
    current = join(current, part);
    if (lstatSync(current).isSymbolicLink()) throw new Error('Bundled resource must not use symlinks');
  }
  if (!statSync(path).isFile()) throw new Error('Bundled resource must be a regular file');
  return path;
}
export function readBundle(root, platform = process.platform, arch = process.arch) {
  root = realpathSync(root);
  const file = localPath(root, 'bundle.json');
  if (statSync(file).size > LIMITS.manifestBytes) throw new Error('Bundled engine manifest too large');
  const data = JSON.parse(readFileSync(file, 'utf8'));
  const expected = platform === 'darwin' && arch === 'arm64' ? 'mlx-whisper' : 'faster-whisper';
  if (!((data.version === 1 && data.backend === expected) || (data.version === 2 && data.backend === 'qwen-cloud')) || data.platform !== platform || data.arch !== arch || !Array.isArray(data.files) || !data.files.length || data.files.length > LIMITS.files) throw new Error('Bundled engine platform/architecture mismatch');
  const index = new Map();
  for (const row of data.files) {
    if (!row || Object.keys(row).length !== 3 || row.path === 'bundle.json' || typeof row.path !== 'string' || index.has(row.path) || !/^[a-f0-9]{64}$/.test(row.sha256) || !Number.isSafeInteger(row.bytes) || row.bytes < 0) throw new Error('Invalid bundled resource inventory');
    const path = localPath(root, row.path);
    if (statSync(path).size !== row.bytes) throw new Error(`Bundled resource size mismatch: ${row.path}`);
    index.set(row.path, row);
  }
  const cloud = data.version === 2;
  const required = [...REQUIRED_TOOLS.map(name => `tools/${name}`), data.python, data.ffmpeg, data.ffprobe, 'licenses/ASR.txt', ...(cloud ? [] : ['licenses/MODEL.txt']), 'licenses/PYTHON.txt', 'licenses/FFMPEG.txt'];
  const model = cloud ? [] : data.backend === 'mlx-whisper' ? ['models/mlx-whisper-large-v3-turbo/config.json', 'models/mlx-whisper-large-v3-turbo/weights.safetensors'] : ['models/faster-whisper-large-v3-turbo/config.json', 'models/faster-whisper-large-v3-turbo/model.bin', 'models/faster-whisper-large-v3-turbo/tokenizer.json'];
  for (const path of [...required, ...model]) if (!index.has(path) || index.get(path).bytes <= 0) throw new Error(`Missing installed engine/model/runtime resource: ${path}`);
  const minimumModel = model[1];
  if (!cloud && index.get(minimumModel).bytes < 100 * 1024 * 1024) throw new Error('ASR model artifact is incomplete');
  for (const path of [data.python, data.ffmpeg, data.ffprobe]) {
    if (!path.startsWith('runtime/')) throw new Error('Runtime executables must be bundled');
    const file = localPath(root, path);
    if (platform !== 'win32' && (statSync(file).mode & 0o111) === 0) throw new Error('Bundled runtime executable is not executable');
  }
  if (JSON.stringify(data).includes('/Users/') || JSON.stringify(data).includes('C:\\Users\\')) throw new Error('Developer paths must not ship in bundle manifest');
  const bundle = { root, data, index };
  if (cloud) cloudManifest(bundle, localPath);
  return bundle;
}
async function digest(file) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}
export async function verifyBundle(root, platform, arch) {
  const bundle = readBundle(root, platform, arch);
  for (const row of bundle.data.files) if (await digest(localPath(bundle.root, row.path)) !== row.sha256) throw new Error(`Bundled resource digest mismatch: ${row.path}`);
  // The inventory must cover every shipped file, not just a checked subset.
  const stack = [bundle.root]; let count = 0;
  while (stack.length) {
    const directory = stack.pop();
    for (const name of readdirSync(directory)) {
      const file = join(directory, name), stat = lstatSync(file);
      if (++count > LIMITS.files || stat.isSymbolicLink() || forbiddenName(name)) throw new Error('Unsafe or oversized bundled runtime');
      if (stat.isDirectory()) stack.push(file);
      else if (!stat.isFile() || (relative(bundle.root, file).split(sep).join('/') !== 'bundle.json' && !bundle.index.has(relative(bundle.root, file).split(sep).join('/')))) throw new Error('Uninventoried bundled resource');
    }
  }
  return bundle;
}
export default async function beforePack(context) {
  const root = join(context.packager.projectDir, 'resources', 'nexcut-engine');
  if (!existsSync(root)) throw new Error('NexCut installation requires a platform engine + native runtime bundle (cloud v2 or legacy local v1). Stage resources/nexcut-engine before packaging; runtime downloads are forbidden.');
  const architecture = typeof context.arch === 'number' ? ['ia32', 'x64', 'armv7l', 'arm64', 'universal'][context.arch] : context.arch;
  await verifyBundle(root, context.electronPlatformName, architecture);
}
