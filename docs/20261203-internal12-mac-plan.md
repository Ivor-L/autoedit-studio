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
