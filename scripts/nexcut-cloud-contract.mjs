// Shared build-time v2 contract. No downloads, install hooks or runtime discovery.
import { openSync, readSync, closeSync, readFileSync, statSync } from 'node:fs';
import { join, posix } from 'node:path';
import { spawnSync } from 'node:child_process';
import { contextualSoundContract } from './contextual-sound-contract.mjs';

export const RUNTIME_KEYS = ['python', 'ffmpeg', 'ffprobe', 'node', 'hypit', 'chromium'];
export const CLOUD_LICENSES = ['ASR.txt', 'PYTHON.txt', 'FFMPEG.txt', 'NODE.txt', 'HYPIT.txt', 'CHROMIUM.txt', 'RESOURCES.txt'];
export const RELEASE_PATHS = ['tools', 'assets', 'library', 'styles', 'packages', 'requirements', 'models', 'licenses', 'LICENSE', 'package.json', 'package-lock.json', 'hypit.runtime.json'];
export const CLOUD_REQUIRED = ['tools/runtime_paths.py', 'tools/cloud_asr.py', 'tools/render.py', 'tools/export_jianying.py', 'package.json', 'package-lock.json', 'hypit.runtime.json', 'styles/default.json', 'packages/lab-scenes/package.json', 'library/jianying_sfx.json'];
const LIBRARY_FILES = new Set(['ai_styles.json', 'bgm.json', 'sfx.json', 'jianying_sfx.json', 'TYPE_AND_SFX.md', 'caption-preview.jpg', 'placeholder-doc.png', 'placeholder-photo.jpg', 'placeholder-reel.mp4', 'placeholder-reel.thumb.jpg', 'effects.json']);
export const NATIVE_HELPERS = ['tools/bin/ocr', 'tools/bin/person_matte', 'tools/bin/jy_open_draft'];

export function runtimeContract(root, config, platform, arch, localPath) {
  const allowed = ['version', 'platform', 'arch', 'backend', ...RUNTIME_KEYS];
  if (!config || Object.keys(config).length !== allowed.length || Object.keys(config).some(key => !allowed.includes(key)) || config.version !== 2 || config.backend !== 'qwen-cloud' || config.platform !== platform || config.arch !== arch) throw new Error('Invalid cloud runtime v2 schema/platform/architecture');
  for (const key of RUNTIME_KEYS) localPath(root, config[key]);
  for (const key of ['ffmpeg', 'ffprobe', 'node']) if (config[key].split('/').at(-1) !== key + (platform === 'win32' ? '.exe' : '')) throw new Error('Bundled PATH tools must retain canonical executable names');
  if (!/\.(?:mjs|cjs|js)$/.test(config.hypit) || !config.hypit.includes('node_modules/')) throw new Error('Hypit must be its installed JavaScript CLI, not a shell/env shim');
  return config;
}

/** Refuse scripts and wrong native architectures before executing build inputs. */
export function nativeArchitecture(file, platform, arch, executable = true) {
  const buffer = Buffer.alloc(4096), fd = openSync(file, 'r');
  let bytes;
  try { bytes = readSync(fd, buffer, 0, buffer.length, 0); } finally { closeSync(fd); }
  const cpu = { arm64: 0x100000c, x64: 0x1000007, ia32: 7 }[arch];
  let matches = false;
  if (platform === 'darwin' && bytes >= 8) {
    const magic = buffer.readUInt32LE(0);
    if (magic === 0xfeedfacf || magic === 0xfeedface) matches = buffer.readUInt32LE(4) === cpu;
    else if (buffer.readUInt32BE(0) === 0xcafebabe) {
      const count = buffer.readUInt32BE(4);
      for (let i = 0; i < Math.min(count, 64) && 8 + i * 20 + 4 <= bytes; i++) if (buffer.readUInt32BE(8 + i * 20) === cpu) matches = true;
    }
  } else if (platform === 'linux' && buffer.subarray(0, 4).equals(Buffer.from([127, 69, 76, 70]))) {
    matches = (buffer[5] === 1 ? buffer.readUInt16LE(18) : buffer.readUInt16BE(18)) === ({ arm64: 183, x64: 62, ia32: 3 }[arch]);
  } else if (platform === 'win32' && buffer.toString('ascii', 0, 2) === 'MZ' && bytes > 64) {
    const offset = buffer.readUInt32LE(60);
    matches = offset + 6 < bytes && buffer.toString('ascii', offset, offset + 4) === 'PE\0\0' && buffer.readUInt16LE(offset + 4) === ({ arm64: 0xaa64, x64: 0x8664, ia32: 0x14c }[arch]);
  }
  if (!matches) throw new Error(`Bundled executable is not native ${platform}/${arch}: ${file}`);
  if (executable && platform !== 'win32' && !(statSync(file).mode & 0o111)) throw new Error('Bundled native executable is not executable');
}

export function cloudManifest(bundle, localPath) {
  const { root, data, index } = bundle;
  const expectedKeys = ['version', 'platform', 'arch', 'backend', ...RUNTIME_KEYS, 'licenses', 'files'];
  if (Object.keys(data).length !== expectedKeys.length || Object.keys(data).some(key => !expectedKeys.includes(key))) throw new Error('Invalid cloud bundle schema');
  const runtime = localPath(root, 'runtime/runtime.json');
  if (statSync(runtime).size > 16384) throw new Error('Oversized runtime manifest');
  const config = runtimeContract(join(root, 'runtime'), JSON.parse(readFileSync(runtime, 'utf8')), data.platform, data.arch, localPath);
  for (const key of RUNTIME_KEYS) if (data[key] !== `runtime/${config[key]}`) throw new Error('Bundle/runtime path mismatch');
  const hypitParts = data.hypit.split('/');
  const moduleIndex = hypitParts.lastIndexOf('node_modules');
  const scenesManifest = posix.join(...hypitParts.slice(0, moduleIndex + 1), '@lab/scenes/package.json');
  if (!index.has(scenesManifest)) throw new Error(`Missing installed cloud resource: ${scenesManifest}`);
  // Both resource initialization and Hypit's package resolver must use one build.
  const sourcePrefix = 'packages/lab-scenes/';
  const runtimePrefix = scenesManifest.slice(0, -'package.json'.length);
  const sourceFiles = [...index.keys()].filter(path => path.startsWith(sourcePrefix));
  const runtimeFiles = [...index.keys()].filter(path => path.startsWith(runtimePrefix));
  if (!sourceFiles.length || sourceFiles.length !== runtimeFiles.length) throw new Error('Engine/runtime component package inventory differs');
  for (const path of sourceFiles) {
    const expected = index.get(path), actual = index.get(runtimePrefix + path.slice(sourcePrefix.length));
    if (!actual || expected.bytes !== actual.bytes || expected.sha256 !== actual.sha256) throw new Error(`Engine/runtime component package differs: ${path}`);
  }

  const licenses = CLOUD_LICENSES.map(name => `licenses/${name}`);
  if (!Array.isArray(data.licenses) || data.licenses.length !== licenses.length || licenses.some(path => !data.licenses.includes(path))) throw new Error('Missing cloud runtime/license notices');
  for (const path of [...CLOUD_REQUIRED, ...licenses, 'runtime/runtime.json', ...(data.platform === 'darwin' ? NATIVE_HELPERS : [])]) if (!index.has(path) || index.get(path).bytes <= 0) throw new Error(`Missing installed cloud resource: ${path}`);
  for (const path of [...RUNTIME_KEYS.filter(key => key !== 'hypit').map(key => data[key]), ...(data.platform === 'darwin' ? NATIVE_HELPERS : [])]) nativeArchitecture(localPath(root, path), data.platform, data.arch);
  for (const path of index.keys()) {
    if (path.startsWith('models/') && !/^models\/(?:yunet|modnet)\//.test(path)) throw new Error('Cloud release must not include ASR models or model caches');
    if (path.startsWith('assets/') && !/^assets\/(?:fonts|bgm|sfx)\//.test(path)) throw new Error('Unreviewed assets/user media in cloud release');
    if (path.startsWith('library/') && !path.startsWith('library/iso-icons/') && !LIBRARY_FILES.has(path.slice(8))) throw new Error('Unreviewed library/personal preset resource');
    if (path.startsWith('packages/') && !path.startsWith('packages/lab-scenes/')) throw new Error('Unreviewed engine component package');
    if (/\.(?:json|pth|pem)$/.test(path) || /(?:^|\/)pyvenv\.cfg$/.test(path)) {
      if (statSync(localPath(root, path)).size > 32 * 1024 * 1024) throw new Error('Oversized runtime configuration file');
      {
        const text = readFileSync(localPath(root, path), 'utf8');
        if (/\/(?:Users|home)\/|[A-Za-z]:\\{1,2}Users\\|\/opt\/homebrew\/|\/usr\/local\/Cellar\//.test(text)) throw new Error(`Non-relocatable developer path in manifest: ${path}`);
        if (/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|["'](?:accessToken|refreshToken|apiKey|api_key|clientSecret)["']\s*:\s*["'][^"']+["']/.test(text)) throw new Error(`Credential material in manifest: ${path}`);
      }
    }
  }
  for (const row of index.values()) {
    if (row.path === 'library/sfx.json' || row.path === 'library/bgm.json') {
      const library = JSON.parse(readFileSync(localPath(root, row.path), 'utf8'));
      const items = row.path === 'library/sfx.json' ? library.sounds : library.tracks;
      if (!Array.isArray(items)) throw new Error('Invalid packaged audio library');
      for (const item of items) {
        if (!index.has(item.file) || !Number.isFinite(item.lufs) || !Number.isFinite(item.duration) || item.duration <= 0) throw new Error('Missing audio asset or invalid measured audio metadata');
        if (row.path === 'library/sfx.json' && !Number.isFinite(item.peak_db)) throw new Error('Invalid measured effect peak');
      }
    }
    if (/^styles\/[^/]+\.json$/.test(row.path)) {
      const style = JSON.parse(readFileSync(localPath(root, row.path), 'utf8'));
      if (style.official !== true || style.cloud) throw new Error('Only reviewed official styles may ship');
      if (typeof style.font !== 'string' || !index.has(style.font)) throw new Error('Missing installed style font');
    }
  }
  contextualSoundContract(root, index, localPath);
  if (!index.has('assets/fonts/SourceHanSerifSC-Bold.otf')) throw new Error('Missing built-in caption font');
  const notice = readFileSync(localPath(root, 'licenses/ASR.txt'), 'utf8');
  if (!/Qwen/i.test(notice) || !/service/i.test(notice) || !/cloud/i.test(notice)) throw new Error('ASR.txt must describe the Qwen cloud service, not claim a bundled model license');
}

export function forbiddenName(name) {
  return /^(?:\.env(?:\..*)?|account\.json|settings\.json|auth\.json|credentials(?:\.json)?|\.npmrc|\.pypirc|\.netrc|\.nexcut-engine\.lock)$/i.test(name) || /\.(?:key|p12|pfx)$/i.test(name);
}

/** Native smoke on a developer host must not accidentally accept Homebrew dylibs. */
export function nativeLinkage(root, paths, platform) {
  if (platform !== 'darwin') return;
  const files = new Set(paths);
  for (const path of files) {
    const file = join(root, path), header = Buffer.alloc(4), fd = openSync(file, 'r');
    try { readSync(fd, header, 0, 4, 0); } finally { closeSync(fd); }
    if (![0xfeedfacf, 0xfeedface, 0xbebafeca, 0xcafebabe].includes(header.readUInt32LE(0))) continue;
    nativeArchitecture(file, platform, process.arch, false);
    for (const args of [['-L', file], ['-l', file]]) {
      const result = spawnSync('/usr/bin/otool', args, { encoding: 'utf8', timeout: 15000, maxBuffer: 4 * 1024 * 1024 });
      if (result.status !== 0) throw new Error(`Cannot inspect native linkage: ${path}`);
      const references = args[0] === '-L' ? result.stdout.split('\n').filter(line => /^\s+\S/.test(line)).map(line => line.trim().split(' (')[0])
        : [...result.stdout.matchAll(/\bpath (.+) \(offset /g)].map(match => match[1]);
      for (const reference of references) {
        if (reference.startsWith('/') && !reference.startsWith('/usr/lib/') && !reference.startsWith('/System/Library/')) throw new Error(`Non-relocatable native dependency: ${path}`);
        if (/\/(?:Users|home)\/|\/opt\/homebrew\//.test(reference)) throw new Error(`Developer native dependency: ${path}`);
      }
    }
  }
}
