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
passes are not this repair's acceptance. Desktop/engine initial changes were preserved in the P0.3 baseline commits.

## Item ledger
| Item | State | Red evidence | Green evidence | Commit / PR |
|---|---|---|---|---|
| P0.1 | Complete | `fix-p0.1-red.log`, missing dispatcher import red |74passed; sole head20261201iterprod | Backend1b765e7; NexSkill#20 |
| P0.2 | Complete | `fix-p0.2-red.log` unsafe github/main | gate + isolated Git regression pass | Backend96ae9e3; NexSkill#20 |
| P0.3 | Complete | `fix-p0.3-red.json` initial dirty task baseline | desktop lint/types/build +3UI suites; engine178tests/157subtests/1skip | Desktopc15634b/#20; Engine3493654/#9 |
| P1.1 | Complete | backend8failures; desktop4failures; transport12failures; legacy array provenance red | desktop34targeted +79adjacent; backend1008pass/5PGskips; lint/types/build/docs/CDP | Desktop1c41fb6; Backend0933ec8; same draft PRs |
| P1.2 | Complete | old1c41fb6public Write path fails; malformed/clock/admission/metadata red logs |47adjacent;24recovery+Work; lint/types/build/docs/CDP | Desktop875e3fd; persistence follow-upc3b7e8a |
| P1.3 | Complete | Main875e3fd6/7initial regressions fail; renderer final/progress5fail; old public final button absent |72combined +45adjacent; Main32; lint/types/build/docs/CDP | Desktop60f2998 |
| P1.4 | Complete | backend0933ec8replay20fail; desktop60f2998refunded retry red | backend1034pass/5PGskips; desktop14; lint/types/build/docs/CDP | Desktop85eacd8; Backendb0e2ce1 |
| P1.5 | Complete | 85eacd8model7fail; public old board regression |51combined pass; lint/types/build/docs;18CDP screenshots | Desktop2cae109 |
| P1.6 | Complete | backend61f5d02two credits capture failures; desktop2cae109missing recharge action | backend1037pass/5PGskips; desktop19pass; lint/types/build/docs/CDP | Separate desktop/backend P1.6 commits |

## P1.1 profile generation verification
- Desktop baseline `c15634b`, backend baseline `96ae9e3`. Old-code failures are retained in
  `fix-p1.1-desktop-red.log`, `fix-p1.1-backend/red.log` and transport/provenance red logs.
- Final desktop: lint → desktop typecheck → full build:js passed;34targeted tests passed,
  including real guided creation/automatic generation/observer/details/edit/regenerate,
  malformed/wrong-job GET,402, interrupted acknowledgements, bounded timeout, same-root retry,
  scope changes and verified homepage style admission.79adjacent tests passed separately.
-24CDP screenshots from built global CSS plus scoped styles: en/zh × light/dark ×1280/390
  × detail/generating/credits. Geometry and console checks pass; zero real-network dispatch.
  Evidence: `fix-p1.1-final2-desktop.log`, `profile-generation-ui-Xfbm5d/visual/`.
- Backend:1008passed/5existing PostgreSQL-dependent skips;39focused generation+transport
  cases pass. Sole Alembic head `20261201iterprod`; no new DDL. See sibling backend
  `docs/20261201-profile-generation-backend.md`. Strict JSON applies to both actual transports.
- docs:check verifies584pages after fixing the existing iteration ADR header/status syntax.
- No Main filesystem change, engine source change, production mutation, live paid call,
  installation or new package in this item. Installed20startup/20quit remains a final gate.
- P1.2 and all later items are not completed by this commit. PostgreSQL skips, live-output
  quality and installed full-flow/lifecycle acceptance remain explicit final qualification.

## P1.2 write completion recovery verification
- Baseline desktop `1c41fb6`. Pure regressions initially3fail; new public Write path against
  a scratch-only five-file old-source overlay fails awaiting automatic format repair.
- Persistent one-format-repair budget, terminal failure/retry,15-minute inactivity, actual
  short title delivery/review, malformed persisted metadata, explicit host admission refusal,
  failed-turn stop before user retry, and owner/session fences are covered.
- `write-recovery-user-path-final.log`:24pass (new user-path + recovery model + existing Work).
  `fix-p1.2-delivery-regression.log`:47pass across parser/write/store/queue/Work/drawer; overlaps
  the24and must not be summed. Baseline/red evidence remains under session scratch.
-16CDP variants en/zh × light/dark ×1280/390 ×failed/retry with built global CSS, no geometry
  overflow, console errors or real network. `write-recovery-ui-ryq95R/current-visual/`.
- Final lint/types/full build:js/docs:check pass. No Main I/O, backend/engine source change,
  real paid call, installation or deployment. P1.3 is next, not included in this item.

### P1.2 persisted-title follow-up
A boundary check during P1.3 preparation reproduced normalization dropping the delivered
short title group on reopen. `fix-p1.2-persistence-red.log` fails on875e3fd; the compatible
0–5title-array load fix passes20store/write/recovery tests plus lint/types. This is committed
separately before continuing P1.3; no Main async changes are included in that follow-up.

## P1.3 event/I/O verification
- Main baseline875e3fdinitial async regression:6failed/1passed. Final12-case scratch
  baseline replay:10failed/2passed (`p13-red-full.log`), with complete import dependencies.
  Main final32pass includes per-style queue ordering, independent
  progress, concurrent reads/writes/corpus/history, atomic write/flush/rename errors, unsafe
  targets, malformed/oversized state, IPC seeding/workspace/save await and queue recovery.
- Renderer initial5fail plus specific corrupt-event/concurrent-event/remount red probes.
  Real oldc3b7e8apublic Work path lacks Confirm final. Explicit frozen final events replace
  factory-wide learning scans, writing progress patches only changed semantics, and idle
  style observation follows mutations/session events, never a30-second filesystem timer.
- `fix-p1.3-combined-final.log`:72pass before the last2Main cases were added, no skips. `fix-p1.3-adjacent-third.log`:45pass,
  overlapping and not cumulative. Later immediate account-event invalidation rerun:
  `fix-p1.3-userpath-parent.log`23pass; final combined includes these same guards.
-8CDP variants from built global CSS/current scoped styles, en/zh × light/dark ×1280/390,
  visible and usable Confirm final, zero console errors/real network. Latest evidence:
  `style-final-ui-GIewys/current-visual/`. Screenshots were inspected in a scratch gallery.
- Whole desktop lint → typecheck → build:js and docs:check pass; dedicated Main TypeScript
  gate passes. New local/style modules have zero synchronous filesystem calls; node:fs is
  imported for constants/types only. Existing top-frame and file safety boundaries retained.
- No production/backend/engine mutation, paid-provider call, package or installed lifecycle
  acceptance. Real20startup/20quit remains pending after all fixes and final packaging.

Final P1.3 commit gate: `fix-p1.3-commit-{lint,types,electron-types,build,combined}.log`,72tests pass; docs584pages pass.


## P1.4 refund/reconciliation verification
- Desktop baseline60f2998: `fix-p1.4-desktop-red.log` fails the real inspector assertion
  that a confirmed refunded failure must create a new operation after remount.
- A validated failed receipt now clears the durable topic/visual operation. Malformed
  receipts are not accepted as terminal proof;402, transport timeout and uncertain replies
  retain the prior operation. Explicit failed-card Retry is visible and mount never POSTs.
- `fix-p1.4-desktop-adjacent.log`:14passed across real iteration/feedback UI and adjacent
  feedback/integration contracts. Both quoted visual and topic retry identities are covered.
- Backend baseline0933ec8final expanded replay:20failed/6passed; final26focused pass,
  all NexCut1034pass/5existing PostgreSQL-only skips; sole head20261201iterprod.
  Evidence `p14-final-{red,target,all}.log`, `p14-alembic.log`; sibling backend README
  records receipt ownership, always-on reconciliation and real ASR/ledger boundaries.
- Desktop lint/typecheck/full build:js and docs584pages pass.8CDP refunded-card variants
  cover en/zh ×light/dark ×1280/390; no overflow/console errors or real supplier traffic.
  Final screenshots use actual server refund wording, not an invented English status.
- P1.1 follow-up discovered here: custom generation ASR upload identity violates the
  provider audio-key contract. Fix independently before P1.5; do not claim profile
  video-corpus acceptance from mocked upload calls.
- No Main filesystem change, installation, live paid supplier or production deployment.


### P1.1 upload identity follow-up
Backend61f5d02corrects deterministic private audio IDs using the existing account-scoped
ASR operation helper. The real provider audio-key validator remains active at upload and
cleanup. Oldb0e2ce1video case fails; text/empty pass.194profile/transport/ASR/reconciliation
cases pass. No schema/pricing/accepted-task identity change or production deployment.

## P1.5 board completion verification
- Baseline85eacd8model/page regression:7failed/14passed (`fix-p1.5-model-red.log`).
  The public board baseline overlay also fails missing completion/drag contract; exact
  scratch artifact is recorded by the browser test task.
- Done means actual edit done/completed or manual done. Cover/publication is not required;
  manual Move back clears only that override, preserves completed edit/time. Nonempty topic
  titles override old idle/done steps; editing titles retains history and finished outputs.
- Source preparation/failure cards remain Todo. Only current-profile project dragstart can
  authorize drop-to-Done; forged, ended, mismatched, stale and non-Done drops are inert.
  Explicit completion is account-checked; timeout/malformed/account-switch cannot mutate.
- Final combined `fix-p1.5-final-combined.log`:51passed/0skipped. Separate Work workspace
  UI replay passed in `fix-p1.5-adjacent2.log`. Groups overlap, not cumulative.
- lint → desktop typecheck → full build:js pass; docs584pages. Browser evidence:
  `library-board-layout-JgaR7e/`:16locale/theme/viewport screenshots +2hover states,
  header/composer reserved space, pointer/Enter/Space, reduced motion, no console errors
  or real network. No Main source or backend/engine changes in this item.
- Broader `content-discovery-projects.test.mjs` retains the known missing reason/evidence
  failure explicitly assigned to P2.1; no assertion weakened and no full-suite pass claimed.


## P1.6 retained link card verification
- Backend baseline61f5d02: default/new-profile zero-balance link capture fails2cases;
  invalid/unpermitted link guard passes. A valid source is now committed with credits
  status and no job/charge/authorization; the response has jobId=null. Direct breakdown
  still returns402; after recharge explicit retry admits one root and retains the card.
- Desktop baseline2cae109public board fails missing recharge action. Paste-link without
  a job inserts the returned card; Top up opens only verified current-account billing,
  Retry is explicit and validates the admission receipt.402/timeout/malformed reply leaves
  the card intact without claiming successful retry. Visible label is Insufficient credits.
- Final desktop19passed in `fix-p1.6-desktop-final.log`, lint/types/full build:js passed.
  Eight credits-card CDP variants in `iteration-ui-aE9PFG/` en/zh light/dark1280/390,
  no clipping/console errors or real network; broader board navigation/drag tests pass.
- Backend focused48pass, full NexCut1037pass/5existing PostgreSQL-only skips; no DDL.
  Evidence `fix-p1.6-backend-{red,green2,all}.log`. No Main I/O or production deployment.
