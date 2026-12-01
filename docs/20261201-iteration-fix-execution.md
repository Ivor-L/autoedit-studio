# Iteration corrective execution — 2026-12-01

## Goal and authority
Complete `20261201-iteration-fix-list.md` in numeric P0→P4 order. Profile generation follows
`20261201-profile-generation-fix.md`: server execution, automatic after create, direct configured
credit admission, no quotation modal. These latest user-specified documents supersede prior
presentation decisions where they differ. Do not modify the supplied instructions.

## Scope and delivery
Use the existing three `feat/nexcut-iteration-complete-20261201` task worktrees only. Preserve
prior implementation and user files. Each numbered fix gets its own local commit after its
red/green regression and relevant gates. P0.3 may use baseline WIP commits explicitly allowed
by the user; subsequent fixes must not hide inside them. Explicit file-path staging only.
Push all three task branches and create PRs targeting main; never merge locally/remotely,
never deploy production or mutate production data. Read-only production source recovery is
required by P0.1. Ask the user before any future deployment.

## Alternatives and compatibility
- Production recovery: source from the verified running image instead of reconstructing drift
  from memory; recover required migration ancestors and import dependencies, preserve current
  application features. Existing PostgreSQL15 synthetic migration qualification can be reused
  as background evidence, not represented as this turn's execution.
- Profile generation: reuse durable enhancement admission/receipts and configured stages rather
  than duplicate scheduling/billing. New optional sourced fields preserve legacy clients and
  user edits. Strict whole-response validation; one active job/idempotent repeats,402 retained
  profile, stage-aware safe retries and progress/notification observation.
- Main I/O: use fs/promises and per-style queues instead of sync filesystem calls; no new sync
  calls in Main. Keep authoritative persistence/permission boundaries, avoid generic IPC paths.

## Milestones
1. P0.1 production source/migration recovery + failing graph/parity/import regression; commit,
   push backend branch and PR. P0.2 same-name upstream guard/documented config, separate commit.
   P0.3 preserve existing desktop/engine modules into verified baseline commits; push and PRs.
2. P1.1–1.8 in order: profiles, write termination, event/I/O lifecycle, failure refunds,
   board completion, retained402cards, worker admission, tool-level paid consent.
3. P2.1–2.14 in order: topic/reference, lossless versions, scoped adoption, learning,
   parity fixtures, durable breakdown UI/retry, validation, cross-profile retry, detail/actions,
   intended auto-write/filter/rail and readable notices.
4. P3.1–3.9 and P4.1–4.7 in order: metric merge/cohorts/publication/attribution/scale,
   snapshots/retry/weekly, migration/downgrade/defaultscope/modelkeys and persisted run state.
5. All required desktop/backend/engine suites green before internal packaging. Installed-App
   complete synthetic/authorized bounded real paths; record source/head/artifact identities,
  20startup +20exit cycle results, all branches/PRs, clean working trees and final package.

## Regression and failure evidence
Every fix establishes a repeatable failing old-code test before implementation. Keep the old
file/commit identity, exact test selection and red output in session scratch; persist compact
results and test paths in this record. Validate timeout/malformed/402/retry where applicable,
no deletion of valid tests. Tests mock external suppliers, never all internal collaborators.
No paid production task is a default test environment; do not deploy a new API to test it.
Installed lifecycle runs must not mask hangs with force-exit; any timeout is a failed cycle.

## Risks and rollback
Guard account/profile/workspace changes across awaits; preserve existing user choices, raw
source provenance, scripts/history/ledgers and unknown task receipts. Unknown upstream acceptance
is distinct from definite failure. Avoid double charging/replaying completed stages. New schema
changes require isolated upgrade/data preservation/downgrade guard tests, no production migration.
App rollback only to retained App backup, never user DB restore. All recoverable blockers handled
locally; genuine live-API/toolchain/user-approval blockers are recorded, not counted as passes.

## Tech debt
Known installed internal.9 synchronous-open/shutdown stall is an observed defect, not fixed by
prior UI work. Generic protocol smoke previously had two unresolved failures; prior partial
passes are not this repair's acceptance. Initial desktop/engine task changes are uncommitted.

## Item ledger
| Item | State | Red evidence | Green evidence | Commit / PR |
|---|---|---|---|---|
| P0.1 | Complete | `fix-p0.1-red.log`, missing dispatcher import red |74passed; sole head20261201iterprod | Backend1b765e7; NexSkill#20 |
| P0.2 | Complete | `fix-p0.2-red.log` unsafe github/main | gate + isolated Git regression pass | Backend same-name upstream; separate commit |
| P0.3 | Pending | Initial dirty worktrees recorded | Pending | Pending |
