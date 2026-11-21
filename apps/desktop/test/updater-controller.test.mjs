import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import test from "node:test";
import { dirname, join } from "node:path";
import { register } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
register(pathToFileURL(join(here, "helpers/ts-import-hooks.mjs")));
register(pathToFileURL(join(here, "helpers/updater-module-stubs.mjs")));

const { AppUpdaterController } = await import("../electron/main/updater.ts");
const { shell } = await import("./helpers/updater-electron-stub.mjs");

class FakeUpdater extends EventEmitter {
  autoDownload = false;
  autoInstallOnAppQuit = false;
  allowPrerelease = false;
  logger = null;
  nextVersion = "0.16.1";
  downloadStarts = [];
  cancellations = [];
  checks = 0;
  downloads = 0;
  installs = 0;

  async checkForUpdates() {
    this.checks += 1;
    this.emit("checking-for-update");
    const info = {
      version: this.nextVersion,
      files: [],
      path: "",
      sha512: "",
      releaseDate: "2026-10-03T00:00:00.000Z",
    };
    this.emit("update-available", info);
    const cancellationToken = {
      cancel: () => {
        this.cancellations.push(info.version);
        this.emit("update-cancelled", info);
      },
    };
    const downloadPromise = this.autoDownload
      ? (this.downloadStarts.push(info.version), Promise.resolve([]))
      : null;
    return { updateInfo: info, cancellationToken, downloadPromise };
  }

  async downloadUpdate() {
    this.downloads += 1;
    return [];
  }

  quitAndInstall() { this.installs += 1; }
}

function createController({ updater, settings = {}, persist = async () => {} }) {
  const logger = { app: () => {} };
  const sent = [];
  const controller = new AppUpdaterController({
    logger,
    send: (channel, payload) => sent.push({ channel, payload }),
    currentVersion: "0.16.0",
    platform: "darwin",
    isPackaged: true,
    autoUpdater: updater,
    deliveryPolicy: { enabled: true, releasesUrl: "https://updates.example.test/releases" },
    readUpdateSettings: async () => settings,
    persistDismissedVersion: persist,
  });
  return { controller, sent };
}

test("dismissing an in-app update cancels its download and disables install on quit", async () => {
  const updater = new FakeUpdater();
  const persisted = [];
  const { controller } = createController({
    updater,
    persist: async (version) => persisted.push(version),
  });

  await controller.check();
  assert.deepEqual(updater.downloadStarts, ["0.16.1"]);
  assert.equal(controller.getState().status, "downloading");

  await controller.dismiss();

  assert.deepEqual(updater.cancellations, ["0.16.1"]);
  assert.equal(updater.autoDownload, false);
  assert.equal(updater.autoInstallOnAppQuit, false);
  assert.equal(controller.getState().status, "available");
  assert.equal(controller.getState().dismissed, true);
  assert.deepEqual(persisted, ["0.16.1"]);
  controller.dispose();
});

test("a restored dismissal blocks that release and a newer release resumes automatic delivery", async () => {
  const updater = new FakeUpdater();
  const persisted = [];
  let clearDismissal;
  const cleared = new Promise((resolve) => {
    clearDismissal = resolve;
  });
  const { controller } = createController({
    updater,
    settings: { updatePreference: "automatic", updateDismissedVersion: "0.16.1" },
    persist: async (version) => {
      persisted.push(version);
      if (version === null) clearDismissal();
    },
  });

  await controller.check();
  assert.deepEqual(updater.downloadStarts, []);
  assert.equal(updater.autoDownload, false);
  assert.equal(updater.autoInstallOnAppQuit, false);
  assert.equal(controller.getState().dismissed, true);

  updater.nextVersion = "0.16.2";
  await controller.check();
  await cleared;
  assert.deepEqual(updater.downloadStarts, ["0.16.2"]);
  assert.equal(updater.autoDownload, true);
  assert.equal(updater.autoInstallOnAppQuit, true);
  assert.equal(controller.getState().dismissed, false);
  assert.deepEqual(persisted, [null]);
  controller.dispose();
});

test("an explicitly enabled test policy retains discovery, download, install, and safe release opening", async (t) => {
  const open = t.mock.method(shell, "openExternal");
  const updater = new FakeUpdater();
  const { controller } = createController({ updater, settings: { updatePreference: "manual" } });
  t.after(() => controller.dispose());
  await controller.check({ manual: true });
  assert.equal(controller.getState().mode, "manual");
  assert.equal(controller.getState().status, "available");
  assert.equal(updater.checks, 1);
  assert.equal(updater.downloads, 0);
  await controller.openReleases();
  assert.deepEqual(open.mock.calls[0].arguments, ["https://updates.example.test/releases"]);
  controller.setPreference("automatic");
  await controller.download();
  assert.equal(updater.downloads, 1);
  updater.emit("update-downloaded", { version: updater.nextVersion });
  controller.install();
  assert.equal(updater.installs, 1);
  assert.equal(controller.isInstallingUpdate(), true);
});

// A disabled delivery policy (no feed) must fail closed everywhere; NexCut's product policy now has a feed.
const NO_FEED = Object.freeze({ enabled: false, releasesUrl: null });

test("a disabled delivery policy disarms the default updater singleton before startup", async (t) => {
  const { autoUpdater } = await import("./helpers/updater-electron-updater-stub.mjs");
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  const controller = new AppUpdaterController({
    logger: { app: () => {} },
    send: () => {},
    currentVersion: "0.23.0",
    isPackaged: true,
    platform: "darwin",
    deliveryPolicy: NO_FEED,
  });
  t.after(() => controller.dispose());
  assert.equal(controller.getState().mode, "disabled");
  assert.equal(autoUpdater.autoDownload, false);
  assert.equal(autoUpdater.autoInstallOnAppQuit, false);
  controller.startAutoCheck();
  await assert.rejects(controller.check({ manual: true }), /no release feed is configured/);
  assert.deepEqual(autoUpdater.eventNames(), []);
});

for (const target of [
  { name: "macOS", platform: "darwin" },
  { name: "Windows NSIS", platform: "win32", distribution: "installed" },
  { name: "Windows ZIP", platform: "win32", distribution: "zip" },
  { name: "Windows portable", platform: "win32", distribution: "portable" },
  { name: "Linux AppImage", platform: "linux", appImage: "/fixture/NexCut.AppImage" },
  { name: "Linux system package", platform: "linux" },
]) {
  test(`a disabled delivery policy disables every update entry point on ${target.name}`, async (t) => {
    const previousAppImage = process.env.APPIMAGE;
    if (target.appImage) process.env.APPIMAGE = target.appImage;
    else delete process.env.APPIMAGE;
    t.after(() => {
      if (previousAppImage === undefined) delete process.env.APPIMAGE;
      else process.env.APPIMAGE = previousAppImage;
    });
    t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
    const timeout = t.mock.method(globalThis, "setTimeout");
    const interval = t.mock.method(globalThis, "setInterval");
    const open = t.mock.method(shell, "openExternal");
    const updater = new FakeUpdater();
    // Fail closed even if the library starts with automatic delivery enabled.
    updater.autoDownload = true;
    updater.autoInstallOnAppQuit = true;
    const sent = [];
    const controller = new AppUpdaterController({
      logger: { app: () => {} },
      send: (_channel, state) => sent.push(state),
      currentVersion: "0.23.0",
      platform: target.platform,
      distribution: target.distribution,
      isPackaged: true,
      autoUpdater: updater,
      updateCacheDirOverride: "/fixture/nexcut-update-cache",
      deliveryPolicy: NO_FEED,
      // Existing settings must not enable an updater whose delivery is disabled.
      readUpdateSettings: async () => ({ updatePreference: "automatic" }),
    });
    t.after(() => controller.dispose());
    const assertDisabled = () => {
      assert.equal(controller.getState().mode, "disabled");
      assert.equal(controller.getState().automaticSupported, false);
      assert.equal(controller.getState().defaultPreference, "manual");
      assert.equal(controller.getState().preference, "manual");
      assert.equal(controller.getState().releasesUrl, "");
      assert.equal(controller.getState().status, "idle");
      assert.equal(updater.autoDownload, false);
      assert.equal(updater.autoInstallOnAppQuit, false);
    };
    assertDisabled();
    controller.startAutoCheck();
    await controller.reclaimRelocatedUpdateCache();
    t.mock.timers.tick(7 * 60 * 60 * 1000);
    await Promise.resolve();
    for (const preference of ["automatic", "manual", "automatic"]) {
      controller.setPreference(preference);
      await assert.rejects(controller.check({ manual: true }), /no release feed is configured/);
      await assert.rejects(controller.check(), /no release feed is configured/);
      await assert.rejects(controller.download(), /not supported/);
      assert.throws(() => controller.install(), /no downloaded update/);
      await assert.rejects(controller.openReleases(), /no release feed is configured/);
      assertDisabled();
    }
    // Cached/library events cannot advertise or install an upstream release.
    updater.emit("update-available", { version: "99.0.0" });
    updater.emit("update-downloaded", { version: "99.0.0" });
    assertDisabled();
    assert.throws(() => controller.install(), /no downloaded update/);
    assert.equal(controller.isInstallingUpdate(), false);
    assert.equal(timeout.mock.callCount(), 0);
    assert.equal(interval.mock.callCount(), 0);
    assert.equal(updater.checks, 0);
    assert.equal(updater.downloads, 0);
    assert.equal(updater.installs, 0);
    assert.deepEqual(updater.eventNames(), []);
    assert.equal(open.mock.callCount(), 0);
    assert.ok(sent.every((state) => state.mode === "disabled" && state.releasesUrl === ""));
  });
}
