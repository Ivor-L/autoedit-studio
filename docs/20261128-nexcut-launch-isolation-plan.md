# NexCut default launch identity correction

## Goal and reproduced root cause

The installed .2 application exits0 immediately while PI-Desktop is running.
Both bundles use net.aiuo.pi-desktop and the same Chromium userData/SingletonLock,
and NexCut defaults its Host database to ~/.pi-desktop. The normal launch loses
the upstream app's lock and quits before any window. Prior installer acceptance
used explicit test-profile overrides and did not qualify default launch.

## Scope and alternatives

Bypassing the lock or closing PI-Desktop is rejected: it masks cross-product
database ownership and risks concurrent writers. Correct product isolation is
selected: app ID top.atomx.nexcut, Chromium/storage anchor NexCut, Host data
~/.nexcut, development NexCut Dev and ~/.nexcut-dev. Explicit test overrides remain
compatible. No automatic legacy profile copy/adoption/migration, since upstream
may actively own it. Preserve all old data and the installed .2 application.

## Steps and acceptance

1. Reproduce normal installed launch, prove lock owner and add failing regression.
2. Correct shared/package identity and default roots; retain same-product lock
ordering/duplicate protection and storage safety. Unit/static/type/build gates.
3. Internal .3 App/Host build, existing immutable engine resources unchanged;
nested sign -> inventory -> seal. Retain original app backup before replacement.
4. Install and open actual /Applications/NexCut.app with no data/userData/HOME
overrides while PI-Desktop continues running; verify window, Host, .3 versions,
independent lock and ~/.nexcut database. Same-product duplicate reopens same window.
5. Rebuild DMG/ZIP with signed application, checksums/signature/mount/extract gates;
commit validated fix, push/request review without merging or public release.

## Risks and rollback

This intentionally stops sharing upstream profiles; old NexCut state that was
previously stored in PI-Desktop's tree is retained, not silently imported. New
NexCut starts with its separate profile and may require sign-in. Never delete,
reset, restore an old database or stop the user's PI-Desktop/external engine.
Rollback only the normally-quit application bundle, preserving both product roots.
No backend, billing, ASR, motion or engine changes.

## Verification boundary

All claims must distinguish isolated test launch from default installed launch.
Ad-hoc internal signing remains unnotarized. No security-control disable/quarantine
removal workaround is allowed. .3 retains internal updates-disabled policy.

## Follow-up: system language and ready catalogs

Normal installation also exposed two independent defects. Electron getLocale
reported the bundle language en-US while macOS preferred zh-Hans-CN. All renderer
surfaces, native menus and recovery dialogs now use one injectable OS-preference
resolver; absent/auto follows the first system preference, explicit manual choice
wins. English remains the source/fallback, never a forced stored preference.

The first Host snapshot could time out while macOS waited for Desktop-folder
consent, and account readiness could arrive after the provider snapshot. The
account-keyed catalog observer refreshes available providers after Main has
synchronized readiness. It does not read/replace session or draft bindings,
settings, model, thinking or fast mode. Generation/account/disposal fences reject
late responses. Bootstrap recovery retains navigation and unsent draft selection.

Alternatives rejected: hardcoded Chinese, copying upstream credentials, disabling
provider readiness, silently choosing a different model, deleting local state,
bypassing engine-root safety. The existing external engine was incompatible with
the separate installed data root; after explicit user permission and verification
of no queued/running jobs, extractions or child processes, the old engine received
standard SIGTERM (SIGINT had no effect). No data or history was deleted. The
installed app now owns the ready bundled engine at ~/.nexcut/nexcut-engine.

Verification: 192 focused desktop regressions pass; direct Biome, desktop lint,
typecheck/build, architecture and policy gates pass, docs572 verified. System
locale-specific tests include actual BrowserWindow argument expressions (red5,
then green), auto/manual lazy catalogs, invalid/throwing/empty APIs and readiness.
Catalog tests cover account/logout/disposal, latest generation, preserved choices,
failure preservation; actual bootstrap test reproduces timeout then ready recovery.

Actual /Applications/NexCut.app was normally quit, backed up and replaced with the
new signed .3. Normal default HOME/profile retained. Real CDP observes locale
zh-Hans-CN/document zh-CN, seven available model rows and no JS errors. The user
personally approved Desktop-folder access again after the ad-hoc signature changed;
Host health then returned ok. Earlier timeout diagnostics must not be represented
as persistent failures. Existing PI-Desktop remains running and both DB inodes are
unchanged. Page data now loads from the managed engine; a fresh empty local library
is not an automatic import of old-engine materials. Some old remote image URLs
returned404 before the final run; no cloud records were deleted or rewritten.

## Internal installer artifacts

Actual signed .3 application, mounted DMG, extracted ZIP and installed runtime
inventories pass all10495 hashes; deep strict App signatures remain valid after
real execution. DMG integrity verify passed. This round supplements192 focused
regressions with22 navigation/content/creator user-path tests, including desktop
and narrow-view CDP evidence. No all-workspace test claim.

- `NexCut-0.23.1-qwen.3-arm64-internal.dmg`: 616982041 bytes, SHA256 `83de57e90a01d27ea853f6335f9a47a9d61aae20e130baf71a11a5c1291e9a0a`.
- `NexCut-0.23.1-qwen.3-arm64-internal.zip`: 532276570 bytes, SHA256 `d1db597c2a4bc6dfb17fb4ca5a789c1464d2a31f1c93c2395f3208d0c1ee6557`.
- `README.txt`: 1336 bytes, SHA256 `3af9068e500735b6c975587aea02464b182bf5e12a6d745ce5d5b40b213c6b28`.

Outputs are ignored under apps/desktop/release/launch-fix-internal. Unnotarized
ad-hoc/private only; no public update, tag or release.
