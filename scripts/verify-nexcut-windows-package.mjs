// Native packaged boot only. No provider calls or user's profile/environment.
import { probeDesktop } from './nexcut-packaged-cdp.mjs';
import { existsSync, mkdtempSync, readdirSync, rmSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyBundle } from './check-nexcut-engine-bundle.mjs';
import { nativeArchitecture } from './nexcut-cloud-contract.mjs';
import { verifyWindowsPayloads } from './assemble-nexcut-windows-engine.mjs';

export function assertBootProbe(probe, code) {
  const sessions = probe?.sessionList;
  if (code !== 0 || probe?.ok !== true || probe.appName !== 'NexCut' || probe.platform !== 'win32' ||
      probe.maximized !== true || probe.menuCount !== 0 || probe.ctrlRBlocked !== true ||
      probe.projectRemove?.ok !== true || probe.projectRemove.removed !== false || probe.projectRemove.sessionsRemoved !== 0 ||
      sessions?.complete !== true || sessions.capabilitiesConsistent !== true || !Number.isSafeInteger(sessions.returnedCount) || sessions.returnedCount < 800 ||
      !Array.isArray(sessions.listDurationsMs) || sessions.listDurationsMs.length !== 8 ||
      !sessions.listDurationsMs.every(value => Number.isFinite(value) && value >= 0 && value < 1000) ||
      !(sessions.maxMainGapMs >= 0 && sessions.maxMainGapMs < 1000) ||
      !Array.isArray(sessions.heartbeatDurationsMs) || !sessions.heartbeatDurationsMs.length ||
      !sessions.heartbeatDurationsMs.every(value => Number.isFinite(value) && value >= 0 && value < 1000)) {
    throw new Error('Native NexCut packaged boot/Host/preload responsiveness probe failed');
  }
}

export function probeEnvironment(home) {
  const system = process.env.SYSTEMROOT ?? 'C:\\Windows';
  return { SYSTEMROOT: system, WINDIR: system, COMSPEC: join(system, 'System32/cmd.exe'),
    PATH: join(system, 'System32'), PATHEXT: '.COM;.EXE;.BAT;.CMD', HOME: home, USERPROFILE: home,
    APPDATA: join(home, 'Roaming'), LOCALAPPDATA: join(home, 'Local'), TEMP: home, TMP: home,
    PI_DESKTOP_DATA_DIR: join(home, 'desktop'),
    PI_DESKTOP_START_MAXIMIZED: '1', PI_DESKTOP_CAPTURE: '1', ELECTRON_RENDERER_URL: '' };
}

export async function verifyPackage(app, executable = join(app, 'NexCut.exe')) {
  if (process.platform !== 'win32' || process.arch !== 'x64') throw new Error('Native Windows x64 required');
  // electron-builder uses a 32-bit NSIS wrapper even for an x64 portable payload.
  if (resolve(executable) !== resolve(join(app, 'NexCut.exe'))) {
    try { nativeArchitecture(executable, 'win32', 'ia32'); }
    catch { nativeArchitecture(executable, 'win32', 'x64'); }
  }
  nativeArchitecture(join(app, 'NexCut.exe'), 'win32', 'x64');
  nativeArchitecture(join(app, 'resources/bin/pi-desktop-host-core.exe'), 'win32', 'x64');
  await verifyBundle(join(app, 'resources/nexcut-engine'), 'win32', 'x64');
  const unpacked = join(app, 'resources/app.asar.unpacked');
  verifyWindowsPayloads(unpacked);
  const nativePaths = [];
  const walk = directory => {
    for (const row of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, row.name);
      if (row.isDirectory()) walk(path);
      else if (/\.(?:node|dll)$/i.test(row.name)) nativePaths.push(path.replaceAll('\\', '/'));
    }
  };
  walk(unpacked);
  for (const addon of ['transcribe', 'koffi', 'pvrecorder']) {
    if (!nativePaths.some(path => path.toLowerCase().includes(addon))) throw new Error(`Missing unpacked Windows native addon: ${addon}`);
  }
  for (const path of ['resources/app.asar', 'resources/agent-runtime/sidecar.js',
    'resources/agent-runtime/chunks/image-resize-worker.js', 'resources/agent-runtime/chunks/photon_rs_bg.wasm']) {
    if (!existsSync(join(app, path))) throw new Error('Missing packaged application/agent resource');
  }
  const home = mkdtempSync(join(process.env.PI_SCRATCH_DIR ?? tmpdir(), 'nexcut-package-boot-'));
  try {
    const result = await probeDesktop(executable, home, probeEnvironment(home));
    await verifyBundle(join(app, 'resources/nexcut-engine'), 'win32', 'x64');
    console.log(JSON.stringify(result));
    console.log('PASS NexCut native Windows packaged boot (isolated profile; no provider credentials)');
  } catch(error) {
    const evidence = join(process.env.PI_SCRATCH_DIR ?? tmpdir(), 'diagnostics', 'probe-' + Date.now());
    cpSync(home, evidence, { recursive: true, filter: path => !path.includes('chromium') && !path.includes('secrets') });
    throw error;
  } finally {
    try { rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 }); }
    catch { console.error('Owned Windows probe cleanup deferred to job cleanup'); }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length < 3 || process.argv.length > 4) throw new Error('Use <app-directory> [portable-executable]');
  await verifyPackage(resolve(process.argv[2]), process.argv[3] ? resolve(process.argv[3]) : undefined);
}
