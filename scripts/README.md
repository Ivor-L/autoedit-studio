# scripts

Repository automation. Every script here is invoked from a `package.json`
script, from a GitHub workflow, or by hand during a release; the alias column
gives the invocation the rest of the documentation quotes.

## Release gates

These are the checks that block a release. `release.mjs` runs the
release-documentation gate itself and refuses to tag while any version surface
disagrees, so a green `check:release-docs` is a precondition, not a substitute.

| Script | Alias | Purpose |
|---|---|---|
| `release.mjs` | `node scripts/release.mjs <version> [--tag]` | Bump every workspace version surface, commit, and optionally create the `vX.Y.Z` tag the Release workflow builds from |
| `check-release-docs.mjs` | `pnpm check:release-docs` | Verify the models.dev catalog, changelog and test list, `APP_VERSION`, workspace versions, Cargo versions, and both README release lines agree |
| `check-agent-policy-sync.mjs` | `pnpm check:agent-policy` | Verify `AGENTS.md` and `CLAUDE.md` share the same `Policy-Sync` token, cross-references, and non-negotiable policy anchors |
| `check-marketplace-catalog.mjs` | `pnpm check:marketplace -- --url <url> --plugin <id>` | Marketplace catalog preflight; rejects a version record missing a checksum, package URL, size, or permissions, and a catalog `author` that is not a string |
| `check-style-tokens.mjs` | run by the desktop `lint` script | Fail renderer styles that hardcode values instead of design-system tokens |

## Packaging

NexCut packages require a platform-native `apps/desktop/resources/nexcut-engine/`
bundle. Cloud v2 contains portable Python/Jianying dependencies, Node/Hypit,
Chromium, ffmpeg/ffprobe, compiled macOS helpers and original licenses; it requires
no Whisper model/MLX. Legacy local-model v1 remains supported. Build-time assembly:
`node scripts/stage-nexcut-engine.mjs --engine /reviewed/release --runtime
/portable/native-runtime --licenses /reviewed/licenses --output /new/nexcut-engine`.
`runtime.json` selects the exact relative runtime paths and backend. Only v1 needs
`--model /fixed/model`. No installs/downloads occur. The app-local `build/check-nexcut-engine-bundle.mjs` beforePack entry delegates to
the same strict inventory/digests/architecture gate; macOS staging checks native linkage and
offline imports. See [the exact v2 input/env contract](../docs/20261128-cloud-runtime-contract.md).
New helper `nexcut-cloud-contract.mjs` owns v2 build-time schema/native/license checks. The engine resource component
package and the runtime-resolved `@lab/scenes` package must have identical inventories
and hashes; a stale, missing or extra runtime component blocks packaging.

| Script | Alias | Purpose |
|---|---|---|
| `prepare-nexcut-windows-kit.py` | `python -B scripts/prepare-nexcut-windows-kit.py --archive <zip> --sha256 <approved-digest> --output <new-absolute-directory>` | Safely extract a pinned, privately prepared Windows kit; HTTPS secret download is optional and never logged |
| `assemble-nexcut-windows-engine.mjs` | `node scripts/assemble-nexcut-windows-engine.mjs --kit <absolute-directory> --output <new-absolute-directory>` | Native win32/x64-only assembly through the unchanged strict stager, plus portable Python 3.11, RapidOCR, MODNet inference, media DLL and PE checks; invokes `probe-nexcut-windows-runtime.py` |
| `verify-nexcut-windows-package.mjs` | `node scripts/verify-nexcut-windows-package.mjs <app-directory> [portable-executable]` | Check packaged engine/Host/native addons and isolated NexCut boot without inherited provider credentials; does not prove full engine editing acceptance |
| `notarize-and-staple-macos-release-dmg.sh` | `scripts/notarize-and-staple-macos-release-dmg.sh [release-dir]` | Submit the single DMG a native macOS job produced to Apple's notary service (`xcrun notarytool submit --wait`), require `status: Accepted`, then attach and validate the ticket (`xcrun stapler staple` / `validate`); run by the Release workflow when `sign_macos` is set. electron-builder only notarizes the `.app`, so the DMG needs this separate submission |
| `macos-stapler-retry-shim.sh` | injected by `macos-signing-watchdog.mjs` when `PI_STAPLER_MAX_ATTEMPTS` is set; also called by the DMG notarization and release verification scripts | Retry `xcrun stapler staple` and `xcrun stapler validate` up to the configured bound; all other `xcrun` commands pass through unchanged |
| `verify-macos-release.sh` | `scripts/verify-macos-release.sh [release-dir]` | Fail unless the one `PI-Desktop.app` and DMG under the release directory are Developer ID-signed, notarized, and stapled; run by the Release workflow after stapling |
| `macos-signing-diagnostics.sh` | `scripts/macos-signing-diagnostics.sh [--require-identity]` | Print the non-secret signing baseline before packaging (system, `codesign`, keychain identities/list/default, Xcode notary tools, Apple timestamp reachability). Informational by default, because the Developer ID identity is imported from `CSC_LINK` during packaging; `--require-identity` makes a missing Developer ID fatal |
| `macos-bundle-inventory.mjs` | `node scripts/macos-bundle-inventory.mjs <app-or-release-dir>` | Count what the signing phase has to touch: entries, Mach-O binaries, `.dylib`/`.node`/frameworks/nested bundles, per-directory cost, and the largest binaries (`signing-candidates`). Informational; run after every macOS package build |
| `macos-signing-watchdog.mjs` | `node scripts/macos-signing-watchdog.mjs [options] -- <command>` | Run a long silent phase (`electron-builder` signing, `notarytool submit --wait`) with a heartbeat, phase tracking, stall diagnostics (last file, `ps` state, codesign log tail), per-file codesign timings, optional bounded app stapler retries, and a hard timeout that fails instead of hanging; it forwards the child output and exit code unchanged and redacts `CSC_KEY_PASSWORD`/`APPLE_APP_SPECIFIC_PASSWORD`/`CSC_LINK` values plus `--password` arguments |
| `macos-codesign-shim.sh` | used by `macos-signing-watchdog.mjs` | PATH shim that timestamps every `codesign` invocation and then executes the real `codesign`; inert unless `PI_CODESIGN_LOG` is set |
| `export-linux-asar.mjs` | `node scripts/export-linux-asar.mjs` | Copy the Linux `linux-unpacked/resources/app.asar` into the versioned release asset used for system-Electron repackaging |
| `build-desktop-release.mjs` | called by the desktop `dist` / `dist:win` scripts | Build the native runner target without publishing; Windows runs separate NSIS and ZIP passes and stamps their updater distribution metadata |
| `check-linux-host-glibc.mjs` | `node scripts/check-linux-host-glibc.mjs [bin]` | Fail a Linux host-core binary whose needed glibc is above 2.35 |
| `make-icon.py` | `python3 scripts/make-icon.py` | Derive the package PNG, the macOS tray template, and the iconset/ICNS from the canonical PNG |
| `publish-screenshots.py` | `python3 scripts/publish-screenshots.py` | Publish documentation screenshots |


The manual-only `.github/workflows/nexcut-windows-package.yml` uses a protected
environment and approved private Windows input ZIP, not a private Git checkout.
No raw runtime/source/cache/log is uploaded. Installer upload defaults off and
requires a separate public-distribution digest approval. See [Windows preparation,
input contract and remaining blockers](../docs/20261202-windows-packaging.md).
Contract tests: `python -B scripts/test_prepare_nexcut_windows_kit.py` (Python 3.11+)
and `node --test scripts/nexcut-windows-package.test.mjs`.
## Development

| Script | Alias | Purpose |
|---|---|---|
| `dev-electron.mjs` | `pnpm dev`, through `predev` | Launch Electron against the dev server. On macOS it builds and reuses the fingerprinted branded host bundle under `.cache/electron-dev/` |

## End-to-end

`e2e/asset-hub-tabs.tsx` is the offline asset navigation/style fixture used by
`node --test apps/desktop/test/asset-hub-tabs.test.mjs`; it compares the actual hub
tabs with shared SegmentedControl styling, routes, remembered tabs and CDP keyboard/layout.


Run relevant task-candidate E2E from the dedicated request worktree, reusing
the provisioned host environment as required by `AGENTS.md`. `verify:ui:*`,
live providers, paid APIs, and the user's running desktop require explicit
request authorization. Use isolated profiles and deterministic local fixtures.
The scenarios are specified in
[the E2E test plan](../docs/spec/06-delivery/04-e2e-test-plan.md).

| Script | Alias | Purpose |
|---|---|---|
| `e2e-tool-admission.mjs` | `node scripts/e2e-tool-admission.mjs` | Isolated real-host tool admission: queued Bash burst leaves capacity for another session's Read/Write and recovers all counters |
| `e2e-window-snap.mjs` | `pnpm test:e2e:window-snap [--matrix --artifacts <new-directory>] [--baseline] [--external-pointer] [--prepare <directory>]` | Windows shell snapping, native frame pixels, resize/minimums, maximize/restore and fullscreen through production Main/Host services; [independent replay](../docs/project/windows-native-snap-replay.md) |
| `e2e/run-window-snap.ps1` | Portable fixture `run.ps1 -Matrix -ArtifactDirectory <new-directory>` | Interactive baseline/candidate job with source/binary provenance and retained results, logs and pixel artifacts |
| `e2e-smoke.mjs` | `pnpm test:e2e` | Protocol-level E2E against host-core, plus an optional live model |
| `e2e-plan.mjs` | `pnpm test:e2e:plan` | Plan state, checkpoint artifact, and approval transitions |
| `e2e-transcript-cache.mjs` | `pnpm test:e2e:transcript-cache` | Isolated Host RPC regression for large transcript cache creation, append plus middle Task rewrite, legacy cache recovery, paging, message navigation, invalid UTF-8 recovery, and process restart |
| `e2e-plan-ui.mjs` | `pnpm test:e2e:plan-ui` | Plan approval through the rendered UI |
| `e2e-electron-boot.mjs` | `pnpm test:e2e:boot` | Electron boot probe |
| `e2e-computer-use-device.mjs` | `PI_DESKTOP_COMPUTER_USE_DEVICE=1 node scripts/e2e-computer-use-device.mjs` | Real-device computer-use acceptance against host-core: capabilities, window enumeration and its order, the automatic desktop grant, a real accessibility inspection, a rebind, the self-target/denylist/unknown-window refusals, and the Stop cooldown. Opt-in because it reads the operator's screen; `--act-app "<app>"` dispatches one real action, `--deny "<app>"` proves the denylist, `--titles` prints window titles (withheld by default). macOS only until stage 2 |
| `e2e-provider-client-certificate.mjs` | `pnpm test:e2e:provider-client-certificate` | Isolated Electron 43 model discovery with optional client certificates, authenticated proxy routing, redirects and cancellation |
| `e2e-provider-recovery.mjs` | `node scripts/e2e-provider-recovery.mjs` | Isolated desktop with a localhost fault-injection provider: socket failures, interrupted streams, Responses recovery, exhausted retries, Continue, and recovery across eleven real Read calls. Requires a built desktop/runtime and host binary (`PI_DESKTOP_HOST_BIN` when outside the checkout); retains screenshots and JSON under `.artifacts/issue-699/` |
| `e2e-settings-scroll.mjs` | `pnpm test:e2e:settings-scroll` | Production Settings component navigation, search anchoring, focus-on-mount, and scroll behavior |
| `e2e-transcript-render.mjs` | `pnpm test:e2e:transcript` | Production transcript render boundaries, runtime status geometry, and deterministic smooth-text cadence |
| `e2e-transcript-history-loading.mjs` | `node scripts/e2e-transcript-history-loading.mjs [--manual]` | Production transcript and `SessionPane`/store probe for unlocked ahead-loading prefetch (`100px` mid-IO scroll + `<= 2px` prepend anchor), adaptive speed/latency lead and unlocked hard-edge fallback, paired idle/running × tail/paginated smooth return-to-latest (`>= 3` intermediate frames, `<= 2px` reversal, no blank frame), native wheel input, and error/empty/hide recovery; included by `e2e-transcript-render.mjs`. `--manual` opens a disposable 1,000-message synthetic conversation (40 initially loaded, 100 per page) with page-complete/fail controls and request status; `--manual-smoke` verifies toolbar paging/reset and bidirectional native-wheel frame gaps; see [manual cases](../tests/history-loading-scroll-test-cases.md) |
| `e2e-transcript-anchor-repair.mjs` | `node scripts/e2e-transcript-anchor-repair.mjs` | Real React/Markdown/Chromium clamp, source/text/character reconstruction, native input/layout and boundary regressions; nonempty painted crops, `<2px` samples, `--inject-drift` negative control; isolated profile, no Host/providers; included in transcript-render CI |
| `manual-transcript-desktop.mjs` | `node scripts/manual-transcript-desktop.mjs [--smoke\|--interaction-smoke]` | Complete PI-Desktop sidebar/chat/Composer with scratch-isolated Host data and 1,000-message plus long-answer sessions. `--smoke` checks readiness; `--interaction-smoke` crosses a real Host page with native wheel input and checks the actual latest button, nonblank navigation and <=2px arrival drift. Automated modes confirm normal application quit; no provider is configured |
| `e2e-gen-ui.mjs` | `pnpm test:e2e:gen-ui` | Offline production GenUI card/protocol journey: slider, theme, expand/Escape, viewport cleanup, global frame quota, and response-level cross-session sandbox |
| `e2e-renderer-responsiveness.mjs` | `pnpm test:e2e:renderer-responsiveness` | Native Electron click, typing, session switching, disclosure, and scroll while an isolated child process streams large transcript deltas |
| `e2e-config-sync-multidevice.mjs` | `pnpm test:e2e:config-sync` | Four isolated host-core processes against a SigV4-validating local S3 fixture; covers credential opt-out, approvals, concurrent edits/conflict resolution, mapped skill resources, deletion, sync/backup restore, restart, password rewrap, encrypted storage and cleanup |
| `e2e-supervision.mjs` | `pnpm test:e2e:supervision` | Process supervision and restart behavior |
| `e2e-subagents.mjs` | `pnpm test:e2e:subagents` | Subagent registry over RPC, then through the real loader (D202) |
| `e2e-send-now-subagents.mjs` | `pnpm test:e2e:send-now-subagents` | Production Composer queue and Main IPC with real Rust Host/agent sidecar and a local SSE fixture; Send now wakes TaskWait, preserves two live delegates and reports, and retains ordinary FIFO input. Uses temporary HOME/data and accepts `PI_DESKTOP_HOST_BIN` for a reused Host binary. |
| `e2e-agent-live.mjs` | `node scripts/e2e-agent-live.mjs` | Live streaming chat through agent-runtime + host-core. Requires `PI_DESKTOP_TEST_API_KEY`, `PI_DESKTOP_TEST_BASE_URL`, and `PI_DESKTOP_TEST_MODEL` (no defaults), so it has no `pnpm` alias |

### Configuration-sync live S3 opt-in

Build the task's Host binary and shared package first, reusing the existing
development toolchain. Set `PI_DESKTOP_HOST_BIN` if the binary is outside the
worktree. The default command uses only local S3 and temporary Host profiles.
With explicit authorization, run:

```bash
node scripts/e2e-config-sync-multidevice.mjs --live-s3 --env-file /authorized/path/.env
```

Live administration needs an existing Python 3 + boto3 environment. The file
must provide `S3_HOST`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY`,
`S3_SECRET_KEY`, `S3_DOMAIN_MODE` (`false` = path-style), and optionally
`S3_SESSION_TOKEN`. Credentials stay in memory/stdin, never arguments or logs.
The harness creates its own UUID prefix under `pi-desktop-tests/`, checks
initial emptiness, then runs the same actual Host journey. It needs scoped
list/get/put/delete and bucket-versioning read permission; versioned buckets
also need version listing/deletion. It stops every Host before deleting only
the exact test-prefix inventory, including versions/delete markers, and checks
final emptiness. Failed preflight never grants cleanup ownership. No production
Desktop profile, model call or executable capability is used. Output records
the candidate/base and Host binary hash; uncommitted task changes are explicit.

## Continuous integration

`.github/workflows/ci.yml` runs two jobs on pushes to `main`, on pull requests,
and on manual dispatch, skipping both when a change touches only `docs/**` or
`**/*.md`:

- **JS build / typecheck / lint / test** — `pnpm install --frozen-lockfile`,
  `pnpm build:js`, `pnpm --filter @pi-desktop/desktop typecheck`, `pnpm lint`,
  `pnpm -r --if-present test`
- **Rust host-core test** — `cargo test -p host-core --locked`

`.github/workflows/docs-check.yml` covers the paths `ci.yml` ignores: it runs
`pnpm docs:check` (the docs locale pair check) when `docs/**`, the READMEs, the
shared changelog sources, or the check scripts change. `check:release-docs` is
deliberately not in CI because release branches must pass it with the stable
version explicitly supplied for a prerelease preview.

`.github/workflows/release.yml` builds on a `v*.*.*` tag. A `verify` job first
repeats the `ci.yml` checks (a tag push does not trigger `ci.yml`), and the
build matrix waits for it. Each platform runner then
validates the tag against `apps/desktop/package.json` before packaging, then
runs the native `dist:mac`, `dist:win`, or `dist:linux` command. The Linux
job uses Ubuntu 22.04 so host-core stays on glibc 2.35, then
`scripts/check-linux-host-glibc.mjs` refuses a binary that needs a newer
glibc. Each Linux runner (native x64 and arm64) also exports the exact
app.asar from its own unpacked tree as a versioned release asset; the macOS
matrix covers arm64 and Intel x64 and
the publish job assembles the GitHub Release. Tag builds Developer ID-sign,
notarize, and staple macOS artifacts; `workflow_dispatch` may set
`sign_macos: false` only for unsigned debug artifacts. See the [release
runbook](../docs/spec/06-delivery/06-release-runbook.md).

### Packaged startup regression

For a packaged startup check, run
`node scripts/e2e-electron-boot.mjs <packaged-executable>` after `pack`.
It exercises the installed layout with an isolated profile and the same boot
probe as `pnpm test:e2e:boot`.

### Provider certificate regression

- `node scripts/e2e-provider-certificates.mjs`: real desktop launcher and
  bundled sidecar against a loopback TLS model; tests trust, terminal failure,
  inherited extra CA, and hostname validation. Requires installed Electron.
- `node scripts/e2e-provider-certificate-ui.mjs`: production transcript error
  component, localized guidance and detail disclosure. Requires built desktop
  styles. Optional `PI_CERTIFICATE_EVIDENCE_DIR` saves a review screenshot;
  `--baseline` renders the `origin/main` error component for comparison.

## NexCut creator shell acceptance

`e2e/creator-shell-fixture.tsx` mounts real Sidebar, Composer, Work cards and error presentation against isolated API fixtures. `apps/desktop/test/creator-shell-user-path.test.mjs` validates model selection/send, unchanged permissions, collapsed error details and EN/zh desktop/narrow CDP evidence.

### Creator M2 acceptance

`node --test --test-concurrency=1 apps/desktop/test/creator-m2-services.test.mjs
apps/desktop/test/creator-m2-user-path.test.mjs apps/desktop/test/work-artifacts.test.mjs
apps/desktop/test/creator-job-observer.test.mjs apps/desktop/test/creator-native-notification.test.mjs`
uses the actual factory/cards/shared options/EditPage with isolated network/IPC boundaries.
`e2e/creator-m2-fixture.tsx` is its reusable renderer fixture; it never calls real models,
uses a private Electron profile, and captures EN/zh 1280/390 CDP evidence.

### Discovery sibling identity regression

`node --test apps/desktop/test/discovery-sibling-keys.test.mjs` bundles
`e2e/discovery-key-fixture.tsx` with React development diagnostics enabled.
Run the desktop build first for candidate-local styles. The isolated Electron
fixture covers preferences, account/observer cleanup and EN/zh 1280/390 CDP,
without reading user conversations or dispatching real mutations.

`node --test scripts/nexcut-installer-config.test.mjs` verifies NexCut installer
naming and the app-local strict beforePack delegate, including missing-engine rejection.

## Windows internal completion

`nexcut-windows-package.yml` is manual-only, branch-restricted and creates no
public artifacts/feed/tag. `run-nexcut-windows-internal.ps1` receives authenticated
encrypted reviewed inputs, builds a hash-pinned portable runtime natively,
assembles/qualifies it, builds NSIS/portable/ZIP and exercises actual packaged
Host/preload/update/engine IPC through `nexcut-packaged-cdp.mjs`. Failed/private
diagnostics are encrypted with the result via `nexcut-private-build-transfer.mjs`;
no OSS account credential is given to the runner. One-time capabilities are
scoped to input/output objects. See the [completion plan](../docs/20261202-windows-internal-build-plan.md).
