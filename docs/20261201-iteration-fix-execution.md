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
| P1.6 | Complete | backend61f5d02two credits capture failures; desktop2cae109missing recharge action | backend1037pass/5PGskips; desktop19pass; lint/types/build/docs/CDP | Desktop1581c3a; Backend407f7a1 |
| P1.7 | Complete | old407f7a1five worker/503/log regressions fail |53focused;1042all NexCut/5PGskips; sole head | Backendd16095b |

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


## P1.7 dispatch availability verification
- Backend407f7a1fails all5new worker regressions. Default dispatch now enabled;
  explicit disabled values log a startup/admission error and reject new link/source/
  continuation tasks503without charge or orphan job. Existing active/ready receipts
  remain observable and idempotent. Reconciliation always runs, including dispatch-off.
- Real default worker/pipeline/ledger completes a task with only HTTP supplier edges
  mocked. Disabled worker refunds an expired held receipt, and re-enable allows retry.
  Rejected supplementation rolls back source changes. No arbitrary sleep/live provider.
- Focused53passed; full NexCut1042passed/5existing PostgreSQL-only skips; sole Alembic
  head20261201iterprod. Logs `fix-p1.7-{red,green,all}.log`. Committed/pushedd16095b.
- No Main/UI/engine change or production deployment. The test fixture enables admission
  explicitly without starting application lifespan/background workers.


## P1.8 minimal research and implementation boundary
- Rejected prompt-only/three-name filtering: tool activation, inherited handlers, shell,
  publishing regeneration, material tagging and arbitrary aliases bypass it. A dedicated
  SQL policy table is compatible but adds unnecessary migration surface. Chosen existing
  Host KV restriction + trusted session purpose + Host/runtime execution guards; no frozen
  ownership or billing change. See the Work action boundary ADR and scratch source report.
- Existing Main/runtime contracts have no durable Session systemPrompt/purpose shortcut.
  Existing KV repository and handler guards are proven integration seams. Parent creation
  regression fails on1581c3a(purpose absent and old permissive prompt), current7cases pass.
- UI public baseline1581c3a fails missing paid proposal card. The action-only parser rejects
  malformed/extra/duplicate parameters, streaming/delegated/error messages. The App resolves
  current Work inputs/estimates; Review opens the original Work form, never submits. Only
  the separate form submit starts presenter/edit. Quote402/timeout/malformed/insufficient,
  missing/foreign inputs, stale/replaced proposal, owner/session/unmount/collapse and late
  submission responses are covered. No provider/model parameters come from Agent JSON.
- Parent combined public replay `fix-p1.8-parent-ui-final.log`:40passed/0skipped, including
  parser/session cases and old-source red. Separate adjacent57pass overlaps, not cumulative.
  Latest16CDP images `work-paid-actions-ui-mRovUz/current-visual/` use full built global CSS,
  en/zh light/dark1280/390, no clipping/console errors/real suppliers. Parent viewed the
  latest actual gallery. Action-block display red/green is separate presentation evidence.
- Final parent lint -> desktop/shared/runtime/host-runtime typechecks -> full build:js
  passes; docs585pages and cargo fmt --check pass. Final runtime74cases include7policy,
  cached/fixed/retained/Task and supported batch-ticket cleanup cases; Main21cases pass.
- Host final current-source cargo test --locked --offline:1339pass/1ignored, including
 6policy/queued-delivery cases. Initial inherited-environment run had2unrelated failures;
  clean PI-Desktop variables and scratch TMPDIR resolve both without changing assertions
  or unrelated source. Host-runtime final192cases pass, including local-tool authority
  denial and existing Host-authorized GenerateImages/Computer behavior. No real providers.
- Old runtime1581c3a behavioral replay fails5cases; early overlay load errors are not red
  evidence. Old Host public RPC replay fails2cases; current6pass. New-session/prompt and
  old public Work card regressions also fail before this fix. Main legacy/corrupt/foreign/
  stale binding and plugin/user-MCP authority paths are tested through their real services.
- Protocol smoke still has the two known preexisting failures (path sandbox FILE_NOT_FOUND
  and revision not found),20/22pass with2live-model skips. Final qualification must not
  claim that suite green. Clippy cannot run: only installed stable toolchain has no
  cargo-clippy component; no dependencies/toolchain were installed to hide that limit.
- Fixed-source final gates (`fix-p1.8-fixed-*`): lint, desktop/shared/runtime/host-runtime
  and Electron Main typechecks, full build:js, docs585pages and cargo fmt pass. Runtime
  full2058pass, host-runtime192pass, public UI/Main55pass, Host1339pass/1ignored. Groups
  overlap earlier checks, not cumulative. Latest screenshots are in the public-test log.
  Provider-hosted web search is disabled for Work, including inherited model pins; normal
  chat remains unchanged. Exact bundled free-check provenance is rechecked at dispatch.
- P1.8 targeted candidate acceptance is complete, pending its independent local commit.
  General protocol smoke is unchanged on a rebuilt1581c3abaseline; final delivery must
  resolve or disclose it. Old binaries cannot enforce the policy; retain policy/user data.
  No new Main synchronous filesystem calls in diff. Production/installed app unchanged.


## P2.1 structured topic and reference restoration
- The corrective list supersedes the earlier one-sentence-only UI decision. Restore
  optional editable angle/audience/reason/outline/sources/missing-evidence/anchor while
  preserving one-title continuation and the existing Work workflow/Agent/paid boundary.
- Use existing local WorkTopicBrief/reference/history with shared inputs; no backend or
  schema/price change. Keep ready reference selection read-only, current-profile scoped,
  safe HTTP(S) links, one structural reference and current user topic. No auto breakdown.
- Coalesce an input edit around its frozen focus baseline so original angle history
  survives long edits; no-op updates do not write. Alternative angles update topic/history
  and show the existing rewrite hint; never send a rewrite automatically. Delayed button
  results require the whole original topic signature, not only title equality.
- Baseline00ab012 reason/evidence page regression fails; new field/history regressions
  fail2cases before implementation (`fix-p2.1-{existing,model}-red.log`). Public old-source
  fields/reference paths also fail behaviorally; both old bundles compile cleanly.
- Final `fix-p2.1-commit-tests.log`:41pass/0skip; broad adjacent46pass including storage,
  old Work upgrades, write recovery and real Composer/drawer. Groups overlap, not cumulative.
  lint -> desktop typecheck -> full build:js and docs585pages pass. No Main source/I/O,
  backend/schema/pricing change or real supplier/production operation.
- Public tests cover every field/source edit through host save/normalize/remount; reason/
  evidence output, title-only continuation, safe URLs, original reference/inspector, modes,
  ready-current-profile selection, history/body preservation and explicit-only rewrite.
 402/timeout/malformed list, explicit retry and late owner/unmount replies remain read-only.
- Latest16CDP variants `work-topic-editor-ui-jWuuc4/current-visual/` use full built/current
  CSS, en/zh light/dark1280/390; no overflow/console errors/real traffic. Parent inspected
  equivalent fixed-source44CXbLimages before this unchanged-source final replay. Final
  screenshots, old-code evidence and geometry remain in scratch. Installed app unchanged.


## P2.2 body replacement recovery
- Baseline10829b0fails all4new regressions: write adoption, version selection and ASR
  replacement lose the selected current body, and busy writing leaves the editor mutable.
  A separate long-script reload regression also fails before the normalization fix.
- Use one pure snapshot helper before body replacement, including public store upserts,
  write adoption and ASR reducers; preserve original title/titles/ASR provenance. A focus
  edit coalesces its original snapshot instead of evicting history on each keystroke.
  Existing12version bound remains; current body recovery takes priority over oldest options.
- Writing keeps body read-only and guards real input/version/opening replacement admission;
  navigation remains available and failed writes unlock editing. No style-pick learning
  semantic change here (P2.4), and no implicit final-learning event (P1.3 remains enforced).
- Long recovery bodies are bounded by the existing8MiB factory-document envelope rather
  than silently dropped at20kcharacters on reopen. Main limit/async/safety checks unchanged.
- Final `fix-p2.2-commit-tests.log`:46pass/0skip; earlier adjacent32/34/22groups overlap,
  not cumulative. lint -> desktop typecheck -> full build:js and docs585pages pass. No
  Main source/I/O or production changes. Existing selected-version learning remains forP2.4.
- Public old10829b0readonly/rewrite/opening journeys fail behaviorally; current16browser
  tests pass. Actual input/version adoption stays locked during writing; stage navigation
  works, explicit completed answer and public version choice retain full just-before body.
  Manual focus/paste keeps original snapshots, including normalize/remount. Opening memory
 402/timeout/malformed replies and write/owner races preserve text/history with no replay.
- Browser testing found malformed memory acknowledgements still allowed opening replacement;
  validate same operation/kind/stage/text before mutating body. Deterministic observation IDs
  and current body/scope guards remain. Focus-event/first-input baseline and script/busy
  cleanup protect manual edit sessions without per-keystroke history growth.
- Nine CDP images (8locale/theme/viewport writing +1recoverable state) in
  `script-body-history-ui-lVJkgR/current-visual/` use full built/current CSS. Parent viewed
  actual images; zero console errors/real traffic and no clipping. Final replay image path
  is recorded in the final test log. No new package/installed lifecycle claim.


## P2.3 automatic write ownership
- Root cause: matching requestId alone did not bind the response to the button's actual
  input; ordinary Composer context omitted the ID but left persisted adoption armed.
- Compared model echo/display turnId with actual local send binding. Select the actual
  sent user-message ID + session, persisted before response, without changing public IPC.
  Turn IDs are display grouping, not authorization. Revoke before normal send/steer, and
  claim once before adoption. Bounded App repairs rebind only while the request remains live.
- New ownership fields are optional for legacy in-flight documents; bad new bindings fail
  closed. No Main I/O, backend/schema, price, paid dispatch or production changes.
- Old97a87e5 fails both new decision regressions (`fix-p2.3-red.log`): consumed and ordinary
  chat replies incorrectly adopt. Four public old-source journeys also fail behaviorally,
  not due to import/runtime errors; baseline excludes the new-only helper entirely.
- Final `fix-p2.3-final-tests.log`:73pass/0skip, including public26old/current cases,
  write recovery, snapshots and storage; adjacent30pass overlaps and is not cumulative.
  lint -> desktop typecheck -> full build:js and docs585pages pass. No new Main I/O.
- Actual button-send user row/session binding is persisted before response; fast answers
  before admission acknowledgement work. Normal send/queue/steer withdraws authority even
  when rejected. Late format/check repair callbacks cannot rearm or replace the body.
 402, timeout, false admission, malformed output, both one-repair budgets and scoped races
  remain tested. Local consumed-message receipts hide applied exact messages after a fresh
  renderer/document reload; later same-ID replies remain addable, never auto-selected.
- Eight CDP variants `write-turn-ui-H8fz9o/current-visual/` use full built/scoped CSS,
  en/zh light/dark1280/390. Parent viewed actual gallery images; no clipping, console errors
  or real network. A separate final26case replay also passed with the same production hashes.
  Reopen evidence is renderer/module recovery, not installed OS lifecycle qualification.


## P2.4 explicit version preference
- Root cause: selecting generated alternatives invoked final-edit analysis with the old
  body as an AI baseline, confusing an AI-to-AI choice with authored final edits.
- Compare inferred `propose-adjustment` with direct structured preference storage. Choose
  additive `record-pick` / optional10recent `pickSignals`: preserve actual chosen/rejected
  pair without inventing a generalized rule or calling a model. Same Main file owner,
  async per-style queue/atomic file safety, no SQLite/public process ownership change.
- Await exact acknowledgement before selection, stable hashed pair ID, duplicate coalescing,
  payload conflict rejection and latest owner/body/style/write guards. Final analysis remains
  only on explicit final events, using the selected adoptedAiDraft against frozen final.
- Old0ad6211 has2behavioral renderer failures (analysis admitted and failed ack already
  changed body). Main2tests reject the new operation on old source. The early third renderer
  stale-edge fixture used an incompatible no-command read and is not counted as valid red.
- Final `fix-p2.4-final-tests.log`:72pass/0skip, including public13cases, final events,
  script/body recovery, real asynchronous Main persistence, learning and feedback. Earlier
 34/40/43groups overlap, not cumulative. lint -> desktop/shared/Main types -> full build:js
  and docs585pages pass. No synchronous Main I/O or real supplier use.
- Public old0ad6211fails missing direct pick observation; the same built current path passes
  real version selection -> manual input -> explicit final -> one analysis of selected AI
  versus frozen final. The first public retry wait observed a prior alert and was corrected;
  it is not counted as old-code evidence. 402/timeout/malformed receipt and explicit stable-ID
  retry, duplicate clicks, late owner/manual-edit/new-write and ASR provenance are covered.
- Eight full-CSS CDP variants `script-pick-ui-hBRBpZ/current-visual/` cover en/zh,
  light/dark1280/390. Parent viewed actual screenshots; no clipping, console errors or real
  network. Independent public-test delegate was stopped before writing; parent implemented
  and validated the new fixture/runner. Installed package/lifecycle remains a final gate.


## P2.5 style learning resilience and calibration
- Confirmed defects: explicit proposal adoption left the rule observed, idle distillation
  inherited the selected model, all-or-nothing adjustment validation blocked writing,
  unknown corpus IDs aborted preview collection, format was not used for ranking and
  PROJECT_DATA carried sample metadata rather than raw text.
- Compare a new hosted inference/pricing route with the existing configured local Agent.
  Keep the local owner and published model metadata: choose the lowest finite input+output
  price among configured runnable text models. Unknown price is not zero; no eligible price
  pauses observably without creating a session. Interactive discussions remain user-selected.
- Prefer existing safe `read-samples` over arbitrary file reads or new file IPC: five weighted
  indexed samples first, historical raw files fill remaining slots, bounded text injected
  as data. Historical samples calibrate voice only, not newly admitted owned corpus.
- Existing commands keep observation separate from explicit confirmation: the Adopt click
  performs propose+confirmed kept with account/lifecycle checks and exact rule receipt.
  Failed confirmation retains the proposal for explicit retry. No new models on adoption.
- Invalid individual adjustments are skipped; malformed document/shape/path/security still
  fail. Unknown corpus references are omitted from DNA preview coverage, never marked read.
- Kept scoped rules rank avoid first, then matching format, generic, other genre and recency.
  Missing raw text selects bundled lieflat-less-ai-tone at step4. No new Main sync I/O,
  dependencies, schema, automatic replay, production mutation or installed package changes.
- Old180ccea service regression:5behavioral failures in `fix-p2.5-renderer-red.log`.
  Main overlay compiles and has5behavioral failures/2passes in `p25-main-red-old180ccea.log`;
  current7specialized cases and40Main/security cases pass. Combined learning/context/final
  services69pass/0skip. Write/plugin/prompt34pass and final-event public14pass overlap,
  not cumulative. Old final-event fixture needed synthetic model prices for the new policy.
- Final `fix-p2.5-final-tests.log`:100pass/0skip, including public proposal15cases and
  final-event14cases, services, real Main persistence/security; earlier groups overlap.
  The public old180ccea panel fails because a first Adopt leaves observed. Its malformed
  proposal case exposed a missing evidence-ref check, now fixed/retested without weakening
  assertions. Existing rules keep original source provenance while adding this proposal's
  stable evidence. No inferred rules or model calls merely to adopt.
- Sixteen fullCSS screenshots en/zh light/dark1280/390 cover proposal+adopted states.
  Parent viewed `style-learning-ui-80my1E/current-visual` through the screenshot gallery;
  geometry, hit targets, console0/network0 pass. Final coordinate-click replay also passes
  at `style-learning-ui-Y0pAfw` with16screenshots and identical production source hashes.
  Both delegates have finished; no pending file writers. No installed lifecycle claim.
- lint, desktop/shared/Main types, full build:js and docs585pass; final rerun precedes commit.


## P2.6 calendar script-check delivery and three-runtime parity
- Root causes: backend allow exempted explicit avoid, close relaxed overlap to0.3 and topic
  skipped supplied references. A second valid but check-failing draft was thrown away, while
  calendar discarded successful checks entirely.
- Keep the existing checker/generator and run-state owner rather than add schema or a new
  pipeline. One repair remains bounded; a valid second body carries residual checks and
  SCRIPT_CHECKS_REMAIN, while strict JSON/structure/provider failures remain real failures.
- Canonical26fixed expected cases have identical bytes in backend and desktop fixtures;
  Python/App/plugin normalize only documented issue fields. The rule snapshot remains
 580ccaa7a4d0bba694b1f397435a8a40b9f09018b3bbf604d5d18fb93ce4083f.
- Desktop fixture/plugin suite:32pass/0skip. No App/plugin algorithm or UI changed; the
  old-code behavioral regressions are against backend d16095b, not already-correct clients.
- Old backend d16095b overlay:18behavioral failures/51passes, including avoid collisions,
  close/topic0.25overlap, twice-failed delivery, strict whole JSON and calendar projection.
  Parent reran154focused/adjacent tests successfully. Full NexCut1111pass/5PostgreSQL-gated
  skips; skips are not row-lock evidence. Single Alembic head20261201iterprod remains.
- Desktop lint -> typecheck and docs585pass; shared fixture/rules byte comparison passes.
  Both request branches contain latest main. No Main I/O, dependency, schema, price,
  installed package or production changes.


## P2.7 authoritative source cards and observation
- Root cause: a second pending-job card diverged from the server source, imposed a false
  five-minute failure and duplicated the real card; list polling independently expired.
  Generic source stage labels hid parsing/transcription/breakdown and lacked inline actions.
- Compare extending pending-card reconciliation with removing the duplicate owner. Choose
  existing source DTO/list as the sole card owner; validate capture, insert immediately and
  focus an exact already-scoped URL/associated Work without reauthorization. Backend owns
  canonical alias resolution. Remove pending/deadline code rather than add another receipt.
- Shared safe HTTP mutations remain explicit. Cards expose cancel/retry/credit/supplement,
  preserve errors and guard scope/unmount/duplicate clicks. Running-source/error-driven
  read polling has no elapsed-time failure; terminal lists stop it. No Main I/O added.
- Oldb57e8be model regression fails at missing Transcribing stage. Public old-source
  overlay independently fails exact labels, immediate authoritative capture and continued
  five-minute observation; same actual page path passes current code. New public19cases
  include capture/retry402/timeout/malformed, cancellation/supplement/topup, duplicate,
  owner/unmount and read recovery/detail polling with controlled time and no mutation replay.
- Existing layout fixture now distinguishes project completion controls from source actions,
  retaining every drag/scope/manual-completion invariant. Adjacent template coordinate
  click uncovered a pre-existing global pointer-events:none rule: scope board hiding and
  explicitly enable visible inspector actions. Old inspector overlay reproduces the failure;
  fixed same public template handoff passes without assertion removal.
- Final `fix-p2.7-final-tests.log`:48pass/0skip, overlapping component/public/adjacent
  groups. lint -> desktop types -> full build:js and docs585pass. Final8fullCSS CDP images
  `source-board-ui-SgtIrH/current-visual` cover en/zh light/dark1280/390; parent inspected
  screenshot1796157115466, viewport/card geometry and actual coordinate cancel pass,
  console0/network0. Early missing fixture min-width override and quote-escape errors were
  corrected and are not counted as product red evidence.
- Backend typed measured AudioTooLong applies only after full PCM validation, retaining
 600second public ASR bound and unrelated malformed/network/402 semantics. Oldda0f07a
  overlay6fail/10pass; current16pass (parent repeat16), focused306pass/4PGskips and full
  NexCut1127pass/5PGskips. No schema/pricing or production/installed lifecycle mutation.
- Initial public-test delegate stopped before writing; parent owns/validated final files.
  Backend delegate completed and returned ownership. Each repository commits this item alone.


## P2.8 real-evidence normalization and timestamp tolerance
- Exact byte inclusion and floating endpoint equality rejected valid quotes/rounding.
  Deterministic NFKC/casefold/whitespace/punctuation normalization is preferable to fuzzy
  semantic matching: a nonempty normalized quote must remain in actual source; preserve
  currency/operator symbols. No rewrite of the delivered quote or accepted timestamp.
- Compare every supplied endpoint with finite nonnegative source boundaries using inclusive
  one-second tolerance. Missing timestamps still forbid timing, and schema/comment guards
  are unchanged. No billing/pipeline ownership or cross-profile regeneration changes.
- Final compile-valid oldd79ff8e overlay25behavioral failures/12passes; fixed37pass,
  including independent unchanged-quote time tolerance. Real HTTP worker/
  validator/strict decoder/billing exercised; timeout/402/malformed/evidence failure refunds,
  explicit fresh receipt retry then one charge on successful replay. Initial fixture error
  expectation/quote mismatch corrected, not claimed as product evidence.
- Final fixed tests:full NexCut1164pass/5PostgreSQL-gated skips
  (`fix-p2.8-all-final.log`), unique head20261201iterprod, AST/compile/diffcheck pass.
  Desktop documentation-only lint/typecheck/docs585pass; no new UI/Main or engine change.
  No production deployment, installed package or final lifecycle acceptance claimed.


## P2.9 transactional cross-profile topic recovery
- Root cause: the backend committed a false analyzing clone before credit admission;
  failed admission/generation stranded it, and cancelled ready evidence could not recover
  completed topic receipts. Choose an atomic non-running retained evidence snapshot over
  deferred alternate identity; preserve configured billing and the original source.
- Pre-admission402/configuration rejection rolls back clone/receipt/debit. Admitted supplier
  failure refunds but retains evidence; accepted unknown remains the same durable receipt.
  Explicit retry never refetches, retranscribes or repeats full analysis. Account-locked
  result merge plus cancellation generation fences late delivery and duplicate accounting;
  completed replay restores ready without another charge. Strict whole JSON remains required.
- Exact compile-valid old263c13b overlay27behavioral failures/8passes; fixed35new cases,
  focused85pass and full NexCut1199pass/5PostgreSQL-gated skips. Parent reran35pass;
  unique Alembic head20261201iterprod. ProviderHTTP/accepted edge only replaced.
- Client generic retry must accept a nonempty-ID uncertain admission instead of treating
  valid observation as malformed. Old782646e fails the new receipt regression with
  Invalid breakdown admission. Fixed receipt and public source-card group23pass/0skip,
  including402/timeout/malformed, explicit retry and no automatic unknown redispatch.
- lint -> desktop types -> build:js and docs585pass. FullCSS8CDP en/zh light/dark1280/390,
  coordinate action, geometry, console0/network0; parent inspected screenshot1796158692799
  from source-board-ui-hU45SE. No Main I/O, schema, dependency, pricing or production change.
  Installed final package and20normalstart/20normalquit remain final-iteration gates.


## P2.10 source-detail actions and script reference summary
- Missing source-detail header action and script reference summary made the existing
  topic handoff difficult to discover. Reuse the genuine topic chooser and deduplicated
  projectForBreakdown/openTopicProject flow instead of silently choosing the first topic
  or treating a foreign source title as a topic. Manual and existing-Work paths remain.
- Usable owned visual evidence opens a shared-primitives form using the existing preset
  request endpoint, not another production path. Explicit submit validates bounded safe
  HTTP(S) input and exact pending receipt. Durable pre-POST input and explicit GET
  reconciliation protect the non-idempotent endpoint after402/timeout/malformed response
  or remount; a valid absence permits a separate deliberate retry. Never claim a pending
  request has produced a preset. Owner/profile/item/disposal and duplicate fences remain.
- Work Script shows usable owned oneLiner/hook/template above prose, for all reference
  modes. Expand uses the same read-only inspector and never mutates topic/reference/body
  or authorizes production. Hide unready/malformed/foreign references. No Main I/O change.
- Compile-valid d5773b7 public overlays independently fail at missing header Start,
  visual preset CTA and script summary, with Console0/network0. Final delegate group
 117pass/0skip includes public and adjacent flows/pages/cloud/iteration paths. Parent
  final rerun120pass/0skip additionally proves close/unmount/source-change during account
  preflight never dispatches or leaves a pending receipt (fix-p2.10-parent-final-tests.log).
- Full built global/scoped CSS CDP covers32locale/theme/viewport/state variants and64
  before/after coordinate-click screenshots. Parent viewed the summary/request/header
  gallery screenshot1796159739260; bounds, overflow, hit targets and Console0/network0
  pass. Early omitted IPC/editor selector/localStorage fixture failures were corrected,
  never counted as business red. lint/types/build:js/docs585pass; parent final gates
  precede the independent commit. No real paid request, installed lifecycle or deployment.


## P2.11 deliberate saved-topic automatic writing
- Root cause: saved-topic Create Work ended at ordinary openProject instead of the existing
  one-shot openTopicProject handoff. Reuse that entry; validate exact selected feedback
  before navigation/authority. Card inspection and ordinary Work open remain read-only.
- Old1b6b984 fails the public board exactly-once handoff assertion before the fix
  (fix-p2.11-red.log). A compile-valid TopicBoard-only1b6b984 overlay additionally
  exercises the full saved candidate → Work → real discussion flow; no internal mocks.
- Exercise feedback402/timeout/malformed, visible error, explicit retry/double click with
  one retained Work, no early writing. Successful ProjectPage creates a real button-owned
  user/session binding, dispatches once and does not replay on remount. Existing model
  restrictions remain; no cloud writing/production call or Main I/O added.
- The older Work workspace fixture mocked internal sendPrompt and no longer emitted the
  real user message required by P2.3. Replace those internal overrides with actual HTTP/IPC
  boundaries, load the real profile, preserve message history and provide valid reference
  and publication DTOs. Keep six-step/question/body adoption/suggestion/resize/publish/
  auto-start assertions; current cloud publication entry replaces the historical form.
- FullCSS board18screenshots en/zh light/dark1280/390, coordinate and keyboard actions,
  existing manual completion/drag/owner guards retained. Parent viewed gallery screenshot
 1796160748390; no console/network errors. Final static and combined regression results
  are recorded before the independent commit: final69pass/0skip, lint/types/build:js and
  docs585pass. Old TopicBoard overlay fails actual automatic-writing behavior, current
  full path dispatches once. Fixture missing batchId and per-open
  request-baseline errors were corrected, not claimed as product regressions.


## P2.12 board type filter and independent edit projection
- Root cause: the authoritative SmartEditBoard projection existed but Factory had no
  reader/filter/card wiring. Shared localized All / Avatar / Smart edit defaults to All.
  Creator records (including recorded Works, sources/candidates/calendar) remain Avatar;
  independently owned cuts occupy Smart edit. All unions selected counts and columns.
- Reuse exact ownership/default-only untagged/500-entry/ANY linked-project dedup rules,
  even archived/foreign-profile links. GET-only loading and15-second deadline/4-second
  active observation stop on error/terminal/scope/disposal. Explicit Retry never submits
  another task; stale/unmounted card clicks cannot navigate or write a notice.
- Compile-valid535e1d6 overlay fails missing filter and missing standalone cards, with
  Console0/network0. Real Factory/store/clients/EditPage, only HTTP/IPC edges replaced.
  HTTP402/503, timeout/deadline, malformed JSON/shape, retry, lateowner/profile/unmount
  covered. Preserve P1.5 completion/drag and P2.11 saved-start/receipt failures.
- Parent found capture/repost under Smart edit hid its source; two public tests first
  failed actual reveal behavior (fix-p2.12-focus-red.log), then passed after one-shot
  reveal to All and source focus. Later manual filtering is not overridden. Source group
 22pass/0skip; combined final103pass/0skip (fix-p2.12-final-tests.log). Parent lint/types/
  fullbuildJS/docs585 pass. No Main I/O or B/E change.
- FullCSS24CDP variants en/zh light/dark1280/390, real coordinates/Enter/Space/exact cut
  route and clipping/hit/Console0/network0 checks. Parent viewed UGVrMY gallery screenshot
 1796162542544. Existing board18screenshots and source/workspace paths retained.
  No installed-package/lifecycle/paid-provider or production claim.


## P2.13 collapsed discussion rail and scoped unread state
- Root cause: collapsed CSS forced zero width and tx.unread had no observer. Restore
 44px in-flow rail with shared localized accessible Button; mobile retains Work beside
  rail. No sending/adoption/paid authority or Main I/O changes. Existing shared state,
  Composer draft/model/approvals and real session binding remain authoritative.
- Extract bounded read-only observation from the large ProjectAgent: only fresh nonempty
  top-level assistant content in validated owner/workspace/Work/session marks unread.
  Opening clears; initial/replayed history/status-only/user/tool/delegate stays quiet;
  scope invalidation masks synchronously. No persisted format or store workflow added.
- New real-event fixture assertions first fail on old c75da15 missing rail; permanent
  compile-valid ProjectAgent/CSS overlay checks the same behavioral red with Console0/
  network0. Current close→output→dot→rail→clear preserves draft/model and never sends
  or creates again.402/timeout/malformed account observation plus explicit Retry tested.
- Targeted36pass/0skip (fix-p2.13-targeted-first.log) includes real dock, bounded/scoped
  read model, paid-action consent, button-owned write and six-stage workspace behavior.
  FullCSS8locale/theme/viewport variants with16screenshots, real CDP coordinates and
  Enter/Space, rail/dot/Work/hit/Composer bounds, Console0/network0. Parent screenshot
  review found an undefined dot color token; corrected to existing ds-error and added
  actual nontransparent color plus panel viewport/paint synchronization assertions.
  Existing workspace tests now require exactly one collapsed rail while still rejecting
  duplicate header/open-pane controls. Final visual3pass and workspace32variants retain
  all prior assertions. Parent viewed final31QIvK screenshot1796163374237. Final combined
 58pass/0skip (fix-p2.13-final-all.log), lint/types/buildJS/docs585 pass before commit.
- Stricter network assertions found an old missing profile HTTP fixture; replaced only
  external profiles/context with valid offline DTOs. Blocked request was not sent and
  this setup correction is not claimed as a product red. No installed lifecycle claim.


## P2.14 readable completion notice titles
- Root cause: /notices omitted title, so Desktop displayed sourceId/profileId fallback.
  Backend now batches existing owned source names (canonical resolved source wins),
  strict profile/account ownership,300character trim/bound and readable untitled fallback.
  Profile completion includes the owned name. Stable job IDs/targets/status/credits,
  combined order/limit and GET-only no-billing semantics remain. No schema/Main change.
- Real HTTP/ORM18regressions cover completion/failure, aliases, deleted/empty/foreign/
  long sources, bad persisted JSON, selected profiles and exact limits; real pipeline
  timeout/402/malformed refund and explicit retry retain readable titles/no double charge.
  Old340b7e7 compiled route/helper overlay18behavioral failures; current18passed.
- Desktop existing integration adds service-title pass-through assertions with unchanged
  durable deduplication and inspiration/profile routing;4pass/0skip. No UI runtime change.
  Final backend1217pass/5isolatedPGskips (177.14s), unique Alembic20261201iterprod;
  Desktop lint/types/docs585 and diffcheck pass before commits. Existing enhancement
  exact-field regression now requires title while preserving read-only/owner assertions.
  Earlier invalid fixture status/import timing fixed before claiming final business red.


## P3.1 fieldwise same-window metric evidence merge
- Root cause: cohort comparison selected only the last snapshot for each publication,
  losing earlier public/manual/confirmed screenshot fields and computable deep rates.
  Backend merges non-None fields in captured_at/id order per record/window at read time;
  latest explicit values win, including0. Missing/null never erase or become observations.
- Chosen over write-time materialization to retain raw source-local snapshots, provenance,
  operation idempotency/conflicts and frozen review receipts. GET snapshots remains raw
  evidence history with row-local derived values; merged cohort members claim no source.
  Existing account/profile/window/record grouping, sample thresholds and prices unchanged.
- New39realHTTP/ORM/provider-edge cases cover all6source orders, correction/tie/zero/null,
  owner/profile/record/window isolation, replay/conflict/remount/read-only evidence, derived
  stats/review/weekly/frozen replay. Provider public/OCR/review timeout402500badJSON and
  explicit retry/refund paths retain billing/provenance. No internal analytics mocks.
- Oldf788585 exact analytics overlay37behavioral failures/2passes; current39pass, focused96,
  fullNexCut1256pass/5isolatedPGskips203.86s (p31-all-nexcut-final.log). Parent39pass in
  fix-p3.1-parent-backend.log. Syntax/diffcheck and unique20261201iterprod head pass.
- Desktop existing client/raw-history/cohort presentation needs no runtime change; baseline
 8pass/0skip (fix-p3.1-desktop-baseline.log). Desktop lint/types/docs gates precede commit.
  Current TikHub adapter still does not emit public views: persisted provider-edge fixture
  tests that combination; separate actual public transport tests preserve observed-only
  counters. No new collector capability, Main I/O/schema/price/production/installer claim.


## P3.2 conclusion-owned four-sample profile changes
- Root cause: Desktop applied a pillar without checking evidence, and server eligibility
  could borrow an unrelated large cohort. Add exact optional conclusionCohort identity
  (platform/contentType/series/isSponsored/window), unique legacy fallback, conservative
  ambiguous/null/mismatched result. Use own group>=4 and views/interactions n>=4, never
  model-provided counts/booleans. Profile-mutation service and UI/observed memory entry
  share the same check. No Main I/O, P3.5 scale routing or other later-item changes.
- Four new Desktop service cases first fail actual missing rejection on old0f89ff1.
  Permanent compile-valid old confirmation overlay3behavioral reds with Console0/network0.
  Newmodel/service/public21pass, finaladjacent34pass (fix-p3.2-final-desktop-tests.log),
  tightened21pass exactemptyseries/trueboolean/id/conclusion guards. Valid four samples
  use real profile store/client PATCH. Bad402/timeout/malformed ack shows error; explicit
  retry only; duplicate once; owner/unmount late responses cannot close another proposal.
- Newpublic unmount test exposed actual old onClose after disposal; added component
  lifecycle/proposal/scope guard and reran green. Existing fixtures now include actual
  cohort members/stats instead of unproved globalflags, preserving all original assertions.
- FullCSS16CDP variants en/zh light/dark1280/390/blockedeligible, actual coordinate clicks,
  card/button geometry/hit, Console0/network0. Parent viewed SwLc3C screenshot1796166094579.
  Desktop lint/types/fullbuild/docs585pass. Backendnew100/focused196/full1356pass5PGskips
 228.94s (p32-all-nexcut-final-rerun.log); old0c44e1b analytics overlay76behavioral failures/
 24passes, no setup/syntax errors. Unique Alembic20261201iterprod and syntax/diffcheck pass.
  Omitted model selector has unique-only compatibility; explicit modelnull is invalid,
  refunded like other malformed selectors. Returnednull is unresolved omission. Frozen
  legacy receipt memory actions independently verify exact own evidence; no rewrite/rebill.
  Parent backend100 and Desktop final34 reruns precede independent commits.


## P3.3 independent repeat publications and safe B station links
- Root cause: one owner/profile/Work/platform unique record rejected second publication;
  publication validation reused collector capabilities and rejected the UI B station option.
  Follow-on20261202pubrepeat child of20261201iterprod removes only that unique key and
  adds lookup index. Original deployed migration stays byte-identical; IDs/FKs/data intact.
- Account-locked owner/profile/Work/platform/URL/UTC instant identity preserves exact
  replay including legacy random IDs; distinct URL or time creates another row. Conflicting
  same identity is409, PATCH retains ID/FKs and rejects collisions or Work/platform moves.
  Deterministic vacant-generation IDs cover a PATCH-retained old hash without overwrite.
- Safe offline exact Bilibili watch/short publication links accepted for B station only;
  spoof/credentials/ports/nonwatch/unsafe forms rejected. Collector unchanged, no B station
  public-metric capability or short-link resolution claimed. Publication remains free.
- Oldbf09fa9 compile-valid schema/model/service overlay16behavioral failures/31passes/
 1new-childmetadata comparison deselected; old valid second DB insert hits UNIQUE. New48,
  focused287/1PGskip, full1404pass/5PGskips231.13s (p33-full-final.log). Parent48pass
  fix-p3.3-parent-backend.log. SQLite frozenlegacyupgrade→repeatwrite/read→metadata match,
  preserved snapshots/FKs, unsafe downgrade refuses beforeDDL, safe downgrade/reupgrade.
  FK-onSQLite batch explicitly refuses; isolated FK-off transaction then re-enable/check.
- Newhead20261202pubrepeat and production ancestry, scratch metadata Alembiccheck no new
  operations, actual PostgreSQL offline revision-rangeSQL and ASTcompile pass. No livePG
  qualification/production migration. Future downgrade must not delete repeated evidence.
- Desktop real form now tests second same-platform and B station through shared menu, three
  separately inspectable records and original snapshot identities. Consumer4pass with no
  runtime/UI changes; broader final gates precede commit. Native-select setter fixture
  mistake was corrected to actual shared-menu clicks, not counted as product red.


## P3.4 frozen per-publication review attribution
- Root cause: cohort members discarded stored attribution/publishedAt; Desktop never
  froze the actual selected opening. Add small pure publicationAttribution snapshot from
  own selected script title/first bounded paragraph, structured own topic/avatar/preset
  and cloned existing relay/packaging data. Recorded Works omit stale avatar; no guessed
  generated opening, whole script, current-profile historical fallback or Main I/O.
- Desktop real publication test first fails actual opening freeze on old6500675; permanent
  compile-valid AnalyticsWorkspace-only overlay same business red, Console0/network0.
  Pure tests cover immutable clone, missing/foreign script, recordings, CRLF and bounds.
  Real form source/title/avatar/preset assertions plus publication402/timeout/malformed
  response→explicit Retry preserve actual attribution. Failed fixture setter/testfile/
  post-success sync were corrected, not counted as business reds.
- Desktop adjacent35pass/0skip before finaloverlay/exceptions, lint/types/fullbuild/docs586
  pass. Final Desktop35pass (fix-p3.4-desktop-last-tests.log), all static gates pass.
  FullCSS8locale/theme/viewport CDP views, parent screenshot1796169501481 and no console/
  network errors; no UI redesign. Backendnew34/focused278/full1438pass5PGskips278.76s
  (p34-full-final.log), old7c4269f exact overlay33behavioral failures/1pass; parent34rerun.
  Projection carries only bounded actualtopic/opening/title/avatar/preset plus frozen UTC
  publication time; excludes arbitrary nested blobs/steps/candidatepackaging, missingold
  fields remain unknown. Preview/model/weekly shareprojection, finishedreviewsstayfrozen.
  AST/diff/unique20261202pubrepeathead pass; no schema/pricing/production changes.


## P3.5 scale saves a same-series library Todo
- Root cause: Scale invoked createReviewWork immediately. NewreviewIdeas service uses
  existing free structured text idea endpoint, actual review origin/series, strict ack and
  singleflight; no local Work/script/model/paid task created. Actual source becomes Todo,
  inspection inert, later explicit Use creates deduplicated Work with series/review origin.
  Platform adaptation remains the only createReviewWork path, preserving original draft.
- Existing server contract independently verified via isolatedHTTP: owned review idea
  series/origin/list/replay sameID, foreignprofile/account404 andzerojobs/charges1pass
  (fix-p3.5-existing-api-contract.log). Backend code unchanged, no invented old API red.
- Old4f82453 integration first fails Workcount2instead1 (fix-p3.5-service-red.log); new
  permanent compile-valid WorkReviewAction/reviewActions overlay fails actual savedTodo
  handoff with Console0/network0. New public covers402/timeout/malformed/foreignprofile/
  badbrief/missingseries/time, createdunknown/remountsameoriginretry, duplicate, owner/
  Work change/unmount and preflightcancellation; laterexplicitUseinheritsseriesnoautowrite.
- Finaladjacent111pass/0skip before lastmetadata case; lastpublic23pass incl coordinate/
  Enter8variants16beforeafterscreens; finalcombined112pass/0skip, lint/types/buildJS/docs586
  pass. Parent screenshot review found blank after-state from missing fixture mainpane
  height; corrected and added actual saved-card viewport/size/hit assertions. Finalvisual
 20pass (fix-p3.5-visual-final.log), CudMej16screens, noConsole/network errors. Initial
  array-order fixture mismatch and optionalaccountIdTypeScriptfield fixed, no waivedgate.
  Parent directly completed after delegate5edc784b returnednoedits for lack of image tool.
  No Main I/O, backend/schema/pricing/production change.


## P3.6 interaction totals relative to profile-comparable median
- Missing/null views use complete observed likes/comments/saves/shares total divided by
  same-profile comparable-cohort median. Each merged publication votes once; no cross
  platform/type/series/sponsor/window, observedzero views is not missing. Positive median
  andzero numerator gives0×; zero/unknown median or missingcount is unknown, noInfinity.
- Desktop labels localized relativeinteraction statistic with×, not rawfield or rate.
  Old1d4dd4a compiled AnalyticsWorkspace overlay fails real label/multiplier assertion;
  old6500675 attribution overlay remains separately tested. Real appclient/store path
  and en/zh theme/viewport screenshot bounds/overflow/Console0/network0 retained.
- Desktop finaladjacent50pass/0skip (fix-p3.6-desktop-final-tests.log), lint/types/buildJS/
  docs586pass before finaldocs. Language render synchronization fixture corrected, not
  business red. Backendnew38/focused316/full1476pass5PGskips346.95s (p36-full-final.log),
  old09d1ef7 exact analytics overlay38behavioral failures, no setup/syntax errors. Parent38
  pass (fix-p3.6-parent-backend.log), unique20261202pubrepeathead/AST/diff pass. Rawderived/
  threshold/attribution/weeklystrongest/source/schema/pricing unchanged. Parent viewed
  latestmissingviewscomparison screenshot1796171468925; final Desktop50/staticgates pass.


## P3.7 new operations for explicit confirmed-failure retries
- Root cause: cached operations always returned old terminal failure. New small
  runAnalyticsOperation retains accepted/unknown/completed identity, releases only
  jobID-proven failed/cancelled or400/402/422reject; next explicit click gets newUUID.
  Noautomaticretry, timeout/malformed/5xx/conflict preserveidentity to avoiddoublecharge.
  Paidreview terminalfailure now visibleerror, not failedreceipt treatedascompletedreview.
- Oldf311a3e actualpublicbutton fails operationchange assertion (fix-p3.7-red.log);
  permanent compilevalidAnalyticsWorkspaceoverlay samebehaviorred. Actualpublic/OCR/
  review failure→explicitretry3cases and402/timeout/malformed each validate newvsretained
  identity, withnoautodispatch. Pure helper additionally400/422cancelledmissingID/conflict/
  latefailurecannotdeleteanewerkey. Account/profile/Workreset clearslocalcache.
- Public/model2pass (fix-p3.7-public-final.log) includesexistingattribution/comparisonold
  overlays and actual8variantfullCSSCDP,Console0/network0. Finaladjacent/static evidence
  final51pass/0skip (fix-p3.7-final-tests.log), lint/types/fullbuild/docs586pass before
  commit. NoMain/backend/schema/pricing/production changes.


## P3.8 durable weekly notices and explicit interpretation/memory
- Weekly report previously had only free totals, raw group-count-dependent strongest and
  no explicit interpretation/confirmed-memory surface. New WeeklyReportPanel reuses free
  GET/configuredquote/weeklyReview and independent applyProfileMemory confirmation, no
  automatic models. Exact-owned cached interpretation supported; small/foreign blocked.
  Insufficient free result readable without fabricated summary or memory authority.
- New WeeklyNoticeRoute consumes durable local weekly identity/profile/week, actual hub
  opens exact report, read only after loaded visible. Existing persistCreatorNotice flush/
  dedup preserved. Paidpreflight abort on leave/weekchange; late account/week/unmount
  cannot apply. Memoryretryneverrerunspaidreview;P3.7failedvsunknownidentityretained.
- Old378ce21 actual weeklyentry missing fails first (fix-p3.8-desktop-red.log); permanent
  compiledhub-onlyoverlay fails historicalnoticeexactweekroute withConsole0/network0.
  Realclient/store/factorypublic tests24passincl402timeoutmalformedfailedretry/memory
  retry/duplicate/lateownerweekunmount/preflight/cachedineligible/insufficient/noticeflush.
- Desktop adjacent76passbefore3finalcases, lint/types/fullbuild/docs587pass. FullCSS8
  variants16screens coordinate/Enter separateconfirmation, bounds/hit/Console0network0;
  parent screenshot1796173214350. FinalDesktop79pass0skip (fix-p3.8-last-desktop-tests.log),
  lint/types/fullbuild/docs587pass. New backend29/focused388+1PGskip/full1505+5PGskips
 390.98s (p38-full-final.log); old911c94c analytics/reporting/router overlay25behavioral
  failures/4passes withnewtablepresent(noimport/schemafalse-red). Parent29rerun.
- Backendpersistduepreviousweekunderaccountlock52boundedretainednoticeIDs, nofuture/backfill/
  paidjob/debit/profilememory/revisionchurn. Newhead20261202weeklynotice childpubrepeat;
  populateddowngraderefusesbeforeDDL,SQLitewriteTX/PGexclusivepreflight. RealSQLitechild
  migration/current/heads/check/minimalRW/safedownreup+PGofflineSQLpass, nolivePGclaim.
  Strongesthighestfiniteowncohortnormalizedscore+stableIDties, explicitbasis, no rawcross-
  platformviews comparison; latestvalidownedfrozenweeklyreview onlyatHTTPedge, nopromptchain.
  Originalfrozenreview/paidP3.2memoryguard and earlierdata/price/schemaunchangedoutsideaddition.


## Remaining-item validation cadence (user update)
For P3.9 and P4.1–P4.7, run only targeted regressions and valid old-behavior failures
per item. Aggregate lint/types/build/docs and responsive screenshot verification once
after all numbered fixes. Keep per-item commits. P4.1 documents future migration practice
only; do not alter deployed migrations. Final installed full-path and20normalstart/quit
acceptance remains mandatory. No production deployment.

## P3.9 one-use OCR snapshot evidence
- Bind completed owned OCR receipt input_json.metricSnapshotClaim to snapshot/record/
  window/operation in the same account-locked transaction. Exact operation replay returns
  the same snapshot; new operation/record/window or manual-label reuse rejects409.
  Deletion retains the receipt tombstone. Legacy history uses exact owned OCR IDs,
  never substring matching; duplicate old rows remain intact without electing a new owner.
- Insert/commit failure rolls back both claim and snapshot, explicit retry succeeds.
  Invalid metadata/claims/owner/profile/status fail closed; completed OCR replay retains
  original billing identity and result. No schema/model/migration/pricing changes.
- Targeted57pass (p39-green-valid-final.log), old exact3b79951 analytics overlay39behavior
  failures/18passes (p39-old-overlay-valid-final.log); focused402pass. Provider402/timeout/
  badJSON refund/retry, database failure, restart/deletion and real concurrency covered.
  Desktop existing OCR confirmation/client consumer4pass, no runtime change required.
- Prior full rerun1562pass5PGskips was completed before the cadence change; no additional
  full run is required for this item. AST/diff and unchanged20261202weeklynotice head pass.


## P4 targeted completion
- P4.1 future phased migration documentation only, no deployed upgrade edit (ee90f95).
- P4.2 default analytics/current+historical memory/weekly evidence refuses destructive
  downgrade;8oldfail→9targetedpass, upgrade AST unchanged (6486743).
- P4.3 owned default initialization before direct profile entry;2oldfail→4pass, no jobs
  or charges (0ef44a8). P4.4 stable tikhub-public pricing;oldfailure→7pass (9f85c4d).
- P4.5 returned topic/script summaries, answered wait and consumed publish action fixes;
 3oldfail→9targetedpass, no screenshot matrix (5d26fa0).
- P4.6 actual safe calendar run receipt in Work discussion; backend3oldfail→3pass,
  Desktopoldmissingcard→5targetedpass (2a55716/7ebaceb). No production replay.
- P4.7 XHS3+Douyin1 compatibility titles, actual short/legacy groups;oldfailure→7pass
  (9b44acb). Test fixture indexing corrected without weakening history coverage.

## Final aggregation
All numbered fixes committed; aggregate tests/static/build/screenshots now run once.
Candidate internal.10 rebuilds Host/Agent/engine from current source. Installed chain and
20normalstarts/20normalquits remain unverified until actually measured. No deployment.

### Aggregate repairs and evidence
- Initial unified lint, desktop typecheck, JavaScript build and documentation587 pass.
  Host unit suite1339pass/1ignored; formal source-built Host smoke23pass/2live-provider
  skips after real session.configure(ask) and explicit revision initialization.
- Cloud19/calendar1/stop-rule1/material-normalization1 targeted passes. Pure review-idea
  hydration extraction removes a service import cycle; calendar week no-op does not
  require a redundant GET. Cohort fixture supplies owned evidence; historical data
  comparison is structural, not an incidental object-reference contract (d34e215).
- Cold renderer fixture imports exceeded reporting15-second caps. Keep all assertions,
  budget120seconds; reporting12pass0skip. No product timeout changes (a427563).
- Real media regression: first note image lost local-cache preference/error fallback.
  Exact old source fails that assertion; current media1/local-client4/public-path1
  (13scenarios)pass. Fixtures use server-owned link admission, capability-gated legacy
  radar and actual nested board button (1d6e26c).
- Video component real decode/play/independent-source/failure/reduced-motion path passes;
  retired dual-output ProjectPage layout replaced by actual progress+output component
  fixture. Current six-stage workspace remains covered separately (a865fa7).
- Authorized source observation/read-only inspector targeted1pass; test current breakdown
  state rather than removed optional-ASR strip (51db46c). Plugin isolated rerun1pass;
  original aggregate failure was timeout under host load, assertions unchanged.
- Candidate version0.23.1-internal.10 anchors committed (7e63345). Source-built Agent,
  affected renderer and internal-update-disabled Main completed. Release Host and final
  backend/content-factory aggregation are still running; do not interpret this paragraph
  as package/sign/install/full-chain/lifecycle acceptance.
- Engine338distinctpass0fail after separately exercising two loopback API contracts.
  One real-edit receipt remains unavailable; backend5PostgreSQL gates need a live local
  PostgreSQL environment. No fabricated receipt/paid-provider result or production deploy.

### One-pass desktop aggregate closeout
- Raw unified run:108suitefiles,793testnodes,767pass/16fail/10cancel/0skip;
  final-content-factory.log records the unmodified original result. Do not relabel it green.
- Every raw failure/cancel now has targeted passing evidence: calendar1,cloud19,
  source/media6,stop1,plugin1,materials1,reporting12,video1,authorized-source1,
  existing-Work1,style-panel15,corrected-recovery3,work-panel30. These overlap and include
  parent nodes; do not sum them into a fabricated aggregate count.
- The last source-shape fixtures now reflect factory-specific discussion routing while
  preserving fixed toggle/exit lifecycle checks. Corrected recovery keeps first-Douyin
  compatibility title plus the entire two-title publishing group and visible count warning.
- Affected desktop typecheck passed after the media/pure-model changes; affected renderer
  and internal-update-disabled Main rebuilds passed. No new Main synchronous file I/O.
- Unified screenshots were retained and actually reviewed in final-ui-gallery.html.
  Only failed suites were rerun; no second full aggregation. Remaining final gates are
  release Host/package verification, backend completion and installed full-chain/lifecycle.

### Internal package and user-cancelled lifecycle qualification
- Backend final once-only NexCut suite1578pass/5isolated-PostgreSQLskips/0fail at
  7ebaceb; unique Alembic head20261202weeklynotice; nine changed P4Pythonfiles compile.
- Release Host built offline/locked from current source; unsigned buildSHA256
  b6d4bfd5e20686c5596265a2f324ffa27850283aab1dc7f6ad6d68fe7e94a43d.
- Final internal.10 App assembled from current desktop output and Agent bundle, release
  Host and current engine source. Only audited native/cloud runtime and public resources
  reused; personal presets/offline ASR configuration excluded. Official DingTalk font
  added after the verifier correctly rejected its absence. Runtime/source scene package
  copies match; post-native-signing inventory protects final bytes.
- Package verification passes:240desktopbuiltfiles,13nativeunpackedfiles,
  10519engineinventoryfiles,120enginesourcefiles, nativearchitecture/linkage,
  zeroPythonbytecode, asarheaderintegrity and deep/strict ad-hoc signature.
- Installed /Applications/NexCut.app internal.10. One read-only installed inspection:
  Hostversioninternal.10/protocol11,managedengineready,managed~/.nexcut,
  existingloginretained,nooverflow,noRuntimeexceptions. Original content-factory JSON
  unchanged; SQLiteinodeandfilesize preserved with normal startup writes. Before-data
  copies and hashes retained in session scratch; no accounts/caches deleted.
- ZIP: apps/desktop/release/iteration-internal/NexCut-0.23.1-internal.10-arm64.zip,
  534089079bytes, compressed-data test passes; SHA256
  aff0a761dbaad66fb326d67e3abee44b14c25e29bc727edf2bb51a74e9743637.
- User cancelled the20start/20quit requirement. Do not run it again or claim20/20.
  Raw observations before cancellation:2normalstarts/1fullquit; second Main exited but
  its owned engine remained after45seconds. Preserve failure evidence. A later SIGTERM
  cleaned that exact orphan only, not counted as a passing quit; no SIGKILL used.
- Installed paid end-to-end profile/recommendation/write/presenter/edit/cover/publication/
  analytics/review and pasted-link journeys remain unverified against this round's backend.
  No production deployment, migration or live paid-provider run performed to bypass this.
  Further live acceptance needs the user's separate deployment/test-environment approval.
- PRs stay Draft and unmerged. PostgreSQL-specific row-lock tests and one real edit receipt
  remain unavailable. Windows/Linux distribution and model/media quality are not proven.

### Sidebar identity-only follow-up
- User requested removing only the duplicated credits outside the avatar menu. Commit
  fb7dbbb restores32pxsingle-line avatar/name; the existing menu balance, recharge,
  profile editing and logout remain unchanged. Independent title badge is unchanged.
- Old sidebar regression fails;10targeted account/sidebar tests pass, including actual
  menu profile-save failure/retry/recharge/logout interactions. Affected typecheck and
  renderer build pass. No repeated full suite, screenshot matrix or lifecycle loop.
- Installed CDP check passes: no exterior balance, identity visible, existing menu keeps
  balance/recharge/logout/profile, no overflow. Updated App signed/deep-strict verified;
  same10519engineinventory and240desktopbuiltfiles verified before installation.
- This ZIP supersedes the earlier internal.10 artifact above:534089316bytes; SHA256
  fc6065d96a7cd50cfd1239b82d84cbdababa3a51f8310ad40f52fadf96674cb0.
  Path remains apps/desktop/release/iteration-internal/NexCut-0.23.1-internal.10-arm64.zip.

### Restore user-confirmed simplified UI
- User reported mixed Smart edit tasks in Inspiration and an expanded Work topic form.
  Installed inspection confirmed three type filters and seven topic inputs with source/
  reference editors. This was source integration drift: P2.12/P2.1 reconnected older
  requirements over the accepted final simplification, not an old packaged binary.
- Latest user instruction restores creator-only Inspiration (no independent jobs reader,
  cards, loading/errors or type filter) and exactly one sentence input with no advanced
  disclosure. Typed topic/evidence/reference, full script/history and own-Work editing
  status remain intact. Independent Smart edit destination is unchanged.
- Scope review: standalone Profiles/four-step edit, outside-credit removal, Work discussion,
  script editor and normal-flow input/output actions remain in current source. No unrelated
  broad rollback, database deletion, pricing/model change or backend deployment.
- Regression covers old b1203cd behavior, creator-only counts/account/profile/source paths,
  independent Smart edit route, sentence input, hidden brief/reference/script/history
  preservation and inert Next/angle/inspection boundaries. Focused evidence appended after
  the renderer rebuild and installed verification; no second full aggregation or lifecycle loop.
- Board14pass0skip (ui-restore-board-final.log), sourcecapture10pass0skip
  (ui-restore-source-final.log), adjacent Work/board13pass0skip. Topic public+helper16pass
  (ui-restore-topic-green.log): exact old10829b0 seven-input source fails the new sentence
  contract; b1203cd mixed-board overlay fails independent-task isolation. New source keeps
  only one input and no independent job reads, while saved brief/reference/body/history
  and the separate Smart edit route remain covered. Counts include parents/overlap.
- Headless topic test focus needed the public focusin event; without it intermediate edits
  had no React focus baseline. Generated-script quoting and stale version fixture shape
  were corrected; these fixture errors were not counted as business regression evidence.
- Affected desktop typecheck and renderer rebuild pass; no repeated full suite or multires
  matrix. Installed initial profile reads were slow, then recovered without clearing data.
- Actual installed result:18creatorcards,0independenteditcards,0typefilters;
  topic1textarea(title),noadvanceddisclosure/sourceeditor/referencepicker,
  outputanddiscussionpresent,nooverflow/noRuntimeexceptions. Existing avatar card balance/
  recharge/profile/logout kept, outsidebalanceabsent,32pxidentityrow. Parent reviewed
  ui-restore-gallery.html before/after screenshots. Normal quit confirmed through native
  sheet before App replacement; no forced termination or lifecycle loop.
- Source commits32a7a5e(board) andc8d61fb(topic); package matches their rebuilt renderer,
  deep/strict signature and240desktopfiles/13unpackednative/10519engineinventory pass.
  Updated ZIP534086173bytes SHA256
  448e806cbb891b87ffd87ef53ba53ad6a0ecb4a5f97fda986ab9abd4ea6b1fa1
  supersedes earlier internal.10 ZIP hashes; same release/iteration-internal path.

### Rich portrait and automatic status correction
- User rejected manual completion controls and requested Easel-style rich output based on
  four-step creator inputs. Automatic board8ce8bc5 removes buttons/drag and ignores legacy
  manual completion in projection without deleting stored data;25targetedpass.
- Local Easel builder/templates/backend/frontend/profile consumption traced read-only.
  Selected additive server-owned typed six-dimension portrait rather than short-field
  restyling or copying local Markdown/Agent write architecture. Optional liked-content/
  reference preferences fill the missing creator input; old profile fields remain.
- Desktop6819529 full prose/provenance view,lossless paragraph edits/failure/retry/reopen,
  four-step preferences and relevant-stage Work context. Parent red2,newportrait3/public1/
  neighbor15/legacy9pass,affectedtypes/renderbuild/CDPscreenshots pass. These overlap.
- Backend schema/output/persistence/context and plan-only12000tokenbudget targeted134pass,
  old7ebaceb7behaviorfail1pass. No DDL or new billing key; direct debit/unknown/no-replay/
  refunds/explicitretry retained. No automatic existing-profile regeneration or live paid
  provider verification. See20261202-rich-profile-plan.md for contract and source findings.
- Deployment remains a separate user decision. Installing the UI cannot enable rich server
  output on an old production backend; do not claim real generated quality from fixtures.
