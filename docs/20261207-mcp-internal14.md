# NexCut internal.14 — correct product-line MCP integration

## Baseline correction

The earlier c02d045 MCP ZIP used remote main0.23.0/net.aiuo.pi-desktop rather
than the user's newer local NexCut release. It is superseded and must not be
installed as a daily-product upgrade. User requested correction and installation.

This candidate starts from current fetched origin/main5d951ca, fast-forwards to
latest committed internal.13 `9fd0f9fece6a00523c98201b0c6bc5f1e9c18ffc` (includes
internal.12 `0435f0d`), then merges MCP `65895b7`. No other worktree's uncommitted
files are copied. All content-factory/creator, managed-engine and attachment
hotfix code remains from internal.13. Six merge conflicts retain both additive
registrations/exports/docs. Product identity remains top.atomx.nexcut/NexCut,
Host data ~/.nexcut and Chromium NexCut, not the running upstream PI-Desktop.

## Version and safety contract

Workspace/Cargo/APP_VERSION are `0.23.1-internal.14`. Fresh native Host compiled
from this candidate, not the old source's Host. Main binds MCP engineRoot to the
trusted managed-engine root (fallback dataDir/nexcut-engine), preserving custom
storage and configuration isolation. Disable/quit do not expand engine authority.
MCP/paid edits default OFF; unchanged safeStorage/trusted IPC/six-tool/lease/OSS
boundaries. No user credential copying, automatic account migration, paid editing,
provider requests or production updater publication during qualification.

The exact already-qualified engine source remains `c55ca9a`, native arm64,
qwen-cloud. All10,528 inventoried file hashes match the installed donor; source
manifest hash19e8287cd6b9af2eef571dc92ce1b9522001afc8e90b975a6e0a34bbf7959871
matches the qualified internal.13 ZIP. Task-owned staging includes only the exact
manifest files, excluding195 Python cache extras created in the installed bundle.
Original app resources were never edited. Staged strict inventory passes.

Build with `NEXCUT_INTERNAL_INSTALLER=1 VITE_NEXCUT_HIDE_CREATOR_MODULES=1`, keep
production updater disabled, complete portable runtime resources and native host.
Internal ad-hoc signing only, no Developer-ID/notarization claim. Both app and Host
must report internal.14/protocol11, managed engine ready, MCP disabled by default.
Native isolated profile/port/media integrity/IPC checks precede any real install.

## Checks before packaging

- MCP/engine-supervisor/transport/attachment/release-baseline group88 passed.
- Candidate-local ten dependency builds, Desktop TypeScript, sidecar and Vite pass.
- i18n31 passed; docs602 pages, agent policy and architecture pass.
- Product regression55 passed/1 skipped/1 failure: content-factory inspection
  fixture; compare untouched internal.13 baseline before classifying. The skipped
  real-process test requires explicit isolated engine/Python paths; native package
  probe covers actual bundled engine instead. No result fabricated.
- Initial test build lacked shared dist; rebuilt in correct order. Accidental
  unscoped Vitest run was stopped and not counted; scoped i18n final31 passed.
- Full native/package/install outcomes and final hashes recorded after acceptance.

## Installation and rollback

Quit existing NexCut gracefully; confirm engine idle before replacement. Preserve
old complete app by rename, never overlay-copy stale files; back up SQLite using
its online backup mechanism, not copy an active WAL. Never reset ~/.nexcut or copy
PI-Desktop data. Preserve login/models/projects; no new data schema is introduced
by MCP JSON state. Verify installed version, Host, managed engine and default-off
MCP through real preload before calling installation complete. User token
creation/paid edit remains explicit. Superseded task-only test app/launcher is
removed only after new package verified; no user Downloads/installations deleted.
