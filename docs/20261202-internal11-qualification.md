# NexCut internal.11 native qualification

## Candidate and distribution

- Version: `0.23.1-internal.11`; stable-preview notes: `0.23.1`.
- Desktop branch: `release/nexcut-20261202`, based on main `5d951ca`.
- Engine executable source: `27974483c6f22f8c2504855821094fbf69dfefc5`.
- Backend source follow-up: `67739cf`; PR 21 includes both Claude topic commits,
  including the persisted 24-hour context. This is not a new production deploy.
- Internal testing only. Do not publish these installers, updater metadata,
  private engine/runtime trees or diagnostic logs to public Releases or Actions.
  No release tag or updater upload is part of this delivery.
- Mac target: Apple Silicon (`darwin/arm64`). Ad-hoc signature, not Developer ID
  signed or notarized. Installed applications and existing profiles were not replaced.

## Included product changes

Content factory and Profiles are hidden centrally, including navigation,
restored/history/native routes, Work-saving entry points and hidden background
observers. Data and dormant implementations are retained. Editing, assets,
conversations and known active media jobs remain supported. Generation animations
are restored and failed video-breakdown notifications are quiet. Claude topic
changes and committed Vlog/media-picker changes are integrated without copying
stale primary-worktree snapshots over newer security or recording code.

Native package naming uses NexCut and architecture-qualified filenames. The
application-local beforePack entry delegates to the same strict engine validator,
fixing electron-builder's prohibition on loading hook paths outside projectDir.
There is no relaxed inventory, architecture or resource-license check.

## Verification evidence

- Direct provisioned Biome lint, style-token lint, desktop/shared TypeScript
  checks and internal Electron Vite build passed. pnpm automatic installation
  was not used against shared dependency links.
- Fresh arm64 Host release build with `--locked`; packaged Host and app IPC
  report `0.23.1-internal.11`, protocol 11.
- Packaging/version/private-Windows-kit Node checks: 30 passed. Changelog locale
  and version alignment: five tests passed; stable-preview release gate passed.
- Targeted hidden-creator, local-topic, generation-animation and quiet-breakdown
  suites: 15 passed, including offline Electron clicks/history/reload and
  desktop/390px Chinese/English hidden-surface checks.
- Strict packaged engine inventory: 10,527 resources, all SHA256 values verified
  after ad-hoc signing and native execution. `codesign --verify --deep --strict`
  passed. Arm64 Koffi and PvRecorder addons load under Electron ABI 148/N-API 10.
- Portable Python imports (Pillow/OpenCV/Jianying/MediaInfo/imageio/fontTools),
  FFmpeg/ffprobe, Node, Chromium and Hypit CLI load from package resources.
- Packaged engine ran on an independent loopback port with external socket
  connections denied. Health/root/PID/protocol, idle state and capability-owned
  graceful shutdown passed; the existing different-root engine was not stopped.
- Isolated packaged renderer: sandbox bridge, Host/version and update-state IPC
  passed; login renders at 1280px and 390px with no console errors. Internal
  updater mode is `disabled`, automatic support false. No login bypass or real
  provider credentials were used.
- Architecture/policy checks and documentation links/locales passed. Scoped
  source-secret scan found no leaks. Runtime input and logs remain untracked.

## Explicit qualification limits

- The upstream 800-session boot probe was attempted, but its empty-provider
  precondition conflicts with NexCut's built-in provider. It was not relaxed or
  reported as passing. Separate real packaged Host/IPC acceptance is recorded
  above; this does not prove the 800-session responsiveness stress scenario.
- The fresh package remains at the login page without an authenticated test
  account. Authenticated paid workflows and old-profile upgrade acceptance were
  not run. Hidden-module user paths were exercised in the actual offline
  Electron component fixture, not by bypassing packaged login.
- Windows is prepared, not delivered: no approved win32/x64 portable runtime
  input kit, private download secret or protected build environment is configured.
  A public runner is now available; a Mac runtime is not a substitute. No Windows
  installer or native editing/signing qualification is claimed.
- Contextual-audio API source is integrated, but production lacks matching API
  negotiation and director-worker catalogs. Legacy plans remain compatible;
  end-to-end contextual planning is not deployed.
- Production ASR correction remains the previously verified API-only deployment.
  No new paid task, job replay, migration, pricing or ledger change occurred.

## Rollback

Restore the prior installer/source candidate, not user data. Re-enable dormant
creator surfaces only via the reviewed build flag. Backend rollback remains
API-image-only. Keep unrelated dirty primary checkouts and task worktrees intact.

## Windows completion update

Actual Windows x64 setup and ZIP are now natively qualified and privately
retrieved. The earlier missing-kit/preparation-only statement is historical;
see [Windows delivery evidence](20261202-windows-internal-delivery.md) for
exact files/hashes, successful native run, cleanup and remaining coverage limits.
