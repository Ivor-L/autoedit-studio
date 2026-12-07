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


## Final native and installation outcome

Executable merge134f18ad344177410fcb806c0b1cb82b47fc683e preserves internal.13
and merges MCP65895b7. Content-factory fixture failure independently reproduced
unchanged on clean internal.13: inherited, not a new MCP regression; no content
factory code changed. Product group55 passed/1 skipped/1 inherited failure;
MCP/engine/attachment group88 and i18n31 passed. Fresh locked offline Host build,
internal Vite/sidecar/typecheck, docs602, policy and architecture passed.

Complete native App: ad-hoc deep/strict signature, all10,528 engine resources,
portable Python/tools/arm64 ABI148 addons, independent19542 engine health/idle/
authorized shutdown passed. Real packaged GUI App and Host report internal.14,
protocol11; updates/MCP/paid-edits off; isolated managed engine ready; login at
1280/390px without overflow or renderer errors. Native-only model/provider calls0.

Final archives have ZIP CRC and10,840-file/symlink parity, read-only DMG mount
signature/version/ASAR/Host parity. Files apps/desktop/release/internal.14/:

| File | SHA256 |
| --- | --- |
| NexCut-0.23.1-internal.14-arm64.dmg | 79cea956e23d632bfae99f6b088601006aafd52e926ba51d4605dde63e0eb04a |
| NexCut-0.23.1-internal.14-arm64.zip | 340d24a77981308957dccfcba3fba2cdd47800db11667a8346c29a8437e4be2e |

User-authorized replacement completed at /Applications/NexCut.app, original
identitytop.atomx.nexcut. Old app and online SQLite backup retained under
~/Library/Application Support/NexCut Backups/20261207-before-internal14/. No
user-data reset or token copying. Installed real-preload check verified App/Host
internal.14, engine ready at ~/.nexcut/nexcut-engine, MCP/paid edits off and updates
disabled. Launcher inherited current agent PI_DESKTOP_DATA_DIR on first attempt;
that instance was stopped normally, then relaunched with own product root and
finally empty override/default profile. No data was moved or reset. Final normal
launch has no debug flags or debugger listeners; window visible and engine ready.

Superseded task-only0.23.0 MCP app/ZIP/launcher removed after acceptance; isolated
profiles retained, own native/package intermediates cleaned. Original daily app
backup retained for rollback. Scratch120MiB at final native acceptance. No public
updater, Developer-ID/notarization, actual MCP enable/token generation or paid edit.
