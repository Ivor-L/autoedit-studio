# Internal.12 Mac installer refresh

## Goal and frozen scope

Build a new darwin/arm64 Mac internal installer from desktop release 37bed41
plus the mechanical internal.12 version/notes update. Integrate committed engine
0a67805 (confirmed orphan ASR operation recovery) and 643b580 (bounded long-gap
editing) into the latest tested release engine, preserving Windows/Vlog/audio
and ownership/billing guards. Do not copy stale dirty primary worktrees.

## Milestones and acceptance

1. Integrate exact committed fixes in the private engine release branch; resolve
   bounded conflicts, run new focused and complete offline engine regressions,
   export current code using the reviewed built-ins and original licenses.
2. Bump workspace/Cargo/protocol to 0.23.1-internal.12, retain stable-preview
   0.23.1 notes across shipped locales. Compile fresh arm64 Host, bundle runtime
   and build Electron with internal updates disabled. Stage native resources
   with unchanged inventory/digest/architecture/linkage/scene parity checks.
3. Sign ad-hoc internally, refresh signed resource hashes, verify native tools,
   addons and engine offline lifecycle using separate scratch profiles/ports.
   Build DMG/ZIP with publish never, inspect mounted DMG and ZIP byte parity,
   record checksums and remove owned intermediate/old superseded Mac artifacts.

## Risks, rollout and rollback

Private source and internal binaries remain private/local. No public Release,
Actions artifact, version tag or update feed. No installed app/profile rewrite,
customer task replay, paid model call or database/ledger change. This task does
not deploy the cloud director: client pre-admission/trim/recovery fixes ship
locally, while cloud prompt/round/style changes still need separate rollout.
No Developer ID identity/notarization is available; label ad-hoc truthfully.
Rollback uses the prior source/version, never deleting user data or receipts.

## Verification plan

Direct provisioned lint/style/typecheck, stable-preview release gate and locale
notes tests; fresh locked Host/internal Vite builds; native package inventory,
actual isolated packaged Host/update IPC, login rendering/console, native engine
health/authorized shutdown, and installer archive/hash verification. Previously
known broad Linux UI fixture failures are not claimed fixed by this package-only
refresh. No authenticated/paid flow or old-profile upgrade acceptance is implied.

## Verified delivery

- Desktop executable candidate: `c10d3ea`; engine:
  `c55ca9a842112b0b75ff46a01078704149df6d29`, preserving both exact fix commits
  and the release contextual/Vlog/Windows compatibility ancestry.
- Engine focused tests: 115 passed / one optional skip; full pytest: **456 passed,
  nine skipped, 357 subtests**; unittest: 455 run / 446 passed / nine skipped.
  Reviewed minified export/source parity and private-material scan passed.
- Desktop lint/style, all ten workspace builds, desktop typecheck, agent bundle,
  internal Vite and fresh locked arm64 Host release build passed. Packaging and
  version checks: 18 passed; changelog: five passed; hidden-creator policy/actual
  Electron user paths: four passed. Stable-preview release gate passed.
- Mac runtime donor: all 10,161 inventoried runtime files matched their original
  digests. Newly generated untracked Python caches were excluded from the owned
  scratch copy; installed resources were not modified. Current scene package
  matches the exported engine. All three reused compiled Swift helpers have
  exactly matching committed source hashes.
- Staged/signed bundle: **10,528 resources**, every hash and architecture checked.
  Ad-hoc `codesign --verify --deep --strict` passed. Package Python imports,
  FFmpeg/ffprobe/Node/Chromium/Hypit and arm64 native addons loaded under Electron
  ABI 148. Offline engine independent-port health/root/PID, idle and authorized
  graceful shutdown passed; no existing different-root engine was stopped.
- Actual packaged app reports app/Host `0.23.1-internal.12`, protocol 11 and update
  mode `disabled`. Isolated login renders at 1280/390px without overflow or console
  errors. The QA script's hidden-window animation wait and historical capture-mode
  failure were corrected only in scratch; no product behavior was changed.
- DMG checksum and ZIP CRC passed. Read-only mounted DMG app signature, exact ASAR
  and all native inventory hashes passed. ZIP file/symlink byte parity: **10,839**.
- Final artifacts are local/ignored under `apps/desktop/release/internal.12/`:

| File | Bytes | SHA256 |
| --- | ---: | --- |
| `NexCut-0.23.1-internal.12-arm64.dmg` | 522632308 | `0766eaa1fbcbfc5cb5cf1e196c10c60c35460eb93ddf9e76bd7eac86f182ddd9` |
| `NexCut-0.23.1-internal.12-arm64.zip` | 526954310 | `0fee9af3aeb745ebc49d2145a397820e2966ac4c9db17fe8ded1db77b2abb309` |

Both retained files passed local `shasum -a 256 -c SHA256SUMS.txt`. Sibling
`INTERNAL-TEST.txt` records internal/ad-hoc signing and paid/upgrade/cloud-rollout
limits. No public binary/tag/feed or production deployment. Superseded owned Mac
internal.11 artifacts were removed only after new verification; Windows artifacts
remain. Isolated test processes and mounted image were stopped/detached; owned
native staging/runtime/Host build intermediates were removed after delivery.
