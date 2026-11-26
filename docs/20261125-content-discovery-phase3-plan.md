# Content discovery phase-three implementation plan

## Goal and scope

Implement opt-in, server-owned budgeted collection/recommendation schedules, durable run
history, safe pause/restart and in-app notifications. Preserve phases one/two. No actual
production enablement, scheduled paid run, OS/WeChat push, publishing metrics or automatic
project/script/video creation. Published-performance learning remains deferred until a real
authorized metrics integration exists; never invent performance data.

## Baseline / alternatives / compatibility

Continue the approved multi-phase dedicated worktrees (desktop 9e5afed with preserved task
changes; backend NexCut integration 52bb7d8). The existing legacy radar scheduler handles
collection only, has no per-user discovery budget, and cannot safely represent this scope.
Alternatives: renderer timers (rejected: app-closed/restart failure), extend legacy free/
paid collection toggle globally (rejected: mixed users/permission semantics), dedicated
opt-in coordinator reusing collection and discovery ledger/jobs (selected). Server routes,
model and Alembic changes are additive; no Prisma/Supabase/n8n/Next.js migration.

## Contract and product rules

The additive `automation.ts` desktop DTO/client is the exact wire contract. Config is
account-owned, revisioned and disabled by default. One schedule per account, daily/weekly
at HH:MM in a validated IANA timezone. UTC day/month budgets are explicitly labeled,
independent from schedule timezone to prevent timezone-switch budget resets. Separate
collect/recommend toggles, bounded requests/run, per-run/daily/monthly credits and daily/
monthly request caps. At least one stage when enabled.

Preview is free and never calls a provider. It freezes direction revision, radar plan/
settings, current configured model/pricing, concise optional local style rules and config
inputs with a short expiry. Explicit enable confirmation consumes this preview, not a
hardcoded price. User can lower caps but cannot enable when costs exceed authorization.
Missing/disabled pricing or provider config, insufficient credits, invalid direction/plan,
and legacy-scheduler conflict block enable/admission. A pause endpoint disables without
starting a job. No Run now button is added in this phase.

Each due slot has one durable account/config/slot identity. Claim under owner lock, reserve
budget before dispatch, persist stage handles and quote/charge ids before external calls.
Budget includes active reservations in every current UTC window. Attempted requests stay
in their individual UTC dispatch windows; reconciled net charges enter their UTC settlement
window as the hold is released, including completion across midnight/month boundaries.
Recheck enabled/revision/consented direction+radar+price+model and remaining limits at each
new stage. No concurrent slots for one account. One overdue run maximum, no backlog burst.
Pausing stops new stages; already accepted work is observed/settled, not silently killed
or resubmitted. Interrupted external calls become explicit failed/uncertain with unused
reservation refund after lease, never repeated just because a worker restarts. New stages
may resume only when durable predecessor completion proves safe. Late completion fenced.

Legacy radar schedules must not double collect: if legacy schedule is active, enable fails
with an actionable conflict. New legacy schedule saves while automation enabled are rejected,
legacy worker skips active automation owners, and config changes require review before next
slot. Existing mini-program users with no automation row remain unchanged.

Worker is server-side and off behind NEXCUT_DISCOVERY_AUTOMATION_WORKER_ENABLED (default
false), using existing lifespan cancellation ownership. Configured row enabled alone does
not imply deployment worker enabled; state reports workerAvailable explicitly. Production
activation requires an explicit release/config instruction, not this implementation.

Durable user notifications are created once for useful recommendation completion and
budget/service/error/review states; no notification spam for empty/no-change slots.
Owned paging/read acknowledgements are free. Notification action opens run detail or For
you; no app can create a project automatically. Only concise rule snapshots are sent to AI,
not raw corpora or full local projects. Read/poll never dispatches paid work.

## Milestones

1. Freeze DTOs, budget/consent/failure semantics and plan; add versioned config/run/notice
   models and migration chained to 20261125discovery, tests before business wiring.
2. Implement preview/enable/pause/history/notice routes, atomic budget accounting, due-slot
   claim, two-stage coordinator and recover/settle paths reusing configured existing feature
   keys nexcut_radar_fetch and nexcut_topic_recommend; scheduling itself adds no price.
3. Add shared-primitives localized automation panel with preview confirmation, explicit
   UTC budgets/timezone, worker status, pause, history/detail and notification acknowledgement.
4. Validate migration schema/up/down/read-write, fake-clock concurrent due claims, midnight/
   month/timezone/DST budgets, price/direction/radar changes, insufficient credits, pause,
   collection/recommend failure/refund, restart/late result fencing and account isolation.
   Run phase1/2 regression, type/lint/build and isolated Electron/CDP desktop/narrow UI.

## Risks / rollback / acceptance

Budget enforcement and admission must use one authoritative server transaction/owner lock,
not UI checks. Schema is additive, no existing profile/radar/job rewrite. Reuse only safe
one-shot external boundaries; tests replace real network/provider calls. Controlled POC
proves lifecycle and caps, not actual recommendation usefulness/provider acceptance.
Rollback disables new worker/admission while preserving run/charge history and settling
accepted stages; do not remove rows/unknown reservations. DB rollback migration is only
qualified in isolated tests, never run against production for this task.

Acceptance: disabled default; settings reads create no paid task; exact preview consent
required to enable, no stale authorization; hard request/credit caps including reservations
under concurrency; app-closed server ownership; one slot/job per identity; durable pause/
recovery; no legacy scheduler duplicates; useful notifications only, owned paging and read
acks; phase1/2 manual and paid user paths remain valid. No live model/collection/production
calls, commit/push/merge/deploy authorized.

## Tech Debt and release gates

Previous live-model quality, PostgreSQL-only ledger checks, packaged-app checks and backend
main divergence remain. Native PostgreSQL concurrency/production migration is not proven
by SQLite. In-app notices do not imply OS/WeChat notification support or publication-metric
learning. Worker availability must be exposed, and default-off deployment gate remains.


## Local validation outcome (2026-11-25)

All three scoped phases are implemented in the existing dedicated worktrees. This is an
uncommitted local implementation, not a released/integrated candidate or production rollout.
Desktop base: `9e5afede0067503ece8540a87ccb62cfb7ef1732` on
`feat/content-factory-recovery`; backend base: `52bb7d85845013b3ab65db5b30337770572f6577`
on `feat/nexcut-topic-discovery`. No commit/push/merge/deployment or real paid provider call.

- Desktop final Node/Electron regression: **122 passed, 0 failed, 0 skipped**, sequential
  file execution. Covers content factory/manual/radar/style/script flows, discovery phases
  one/two/three, cached notice-to-recommendations refresh, project-brief identity, media IPC/
  security/races and navigation/bootstrap paths. The final rerun includes the route-scroll
  reachability regression for both 1280px and 390px.
- Static: installed Biome lint, desktop TypeScript `--noEmit`, style-token guard and both
  worktrees' `git diff --check` passed. Installed executables were invoked directly; no
  dependency installation or package-manager shim rewrite was performed.
- Final `electron-vite` production build passed. Existing large-chunk warnings remain;
  this does not qualify an installed/signed app package or the unrelated full Host boot.
- Backend primary offline regression: **199 passed, 3 skipped** across
  `test_nexcut_automation.py`, `test_nexcut_automation_recovery.py`,
  `test_nexcut_discovery.py`, `test_nexcut_discovery_phase2.py`, `test_nexcut_content.py`,
  `test_nexcut_billing.py`, `test_workflow_credits.py`, `test_workflow_credit_admin.py`
  and `test_xiaoyi_collection_contract.py`. Includes **64 new automation cases**.
- Separate existing consumption projection regression: **6 passed, 2 skipped** in
  `test_credit_consumption.py`. These disjoint runs total **205 passed, 5 skipped**;
  all five skips require isolated PostgreSQL via `TEST_AGENT_DATABASE_URL` (workflow
  credits at lines 20/38/70, consumption projection at lines 172/186). Skipped is not passed.
- All 13 task backend Python files compiled without writing bytecode. Alembic reports the
  sole head `20261125automation`, after `20261125discovery`. Isolated tests exercised
  additive upgrade/downgrade, model/migration comparison and new-table write/read.
  No real database migration/status operation was performed.
- Real route/DTO offline fixture traversed state -> preview -> explicit enable -> due claim
  -> fake collection/recommendation -> history/detail/notices. The completed run releases
  reservation and its stored batch matches the useful-result notice.
- Targeted Electron interaction tests cover ten phase-three scenario groups: default-off/
  no-charge bounded reads, explicit quote/cancel/consent, disabled saves, pause, worker-off/
  legacy conflicts, error/retry, stale/expired consent, history/notices, account-switch/
  unmount races and graceful unsupported-server fallback. Numeric bounds now align with
  server positive-integer caps and validated IANA timezone input.
- Additional Ego/CDP acceptance used only the local synthetic preview: 1280px desktop and
  390px narrow viewports, default disabled state, user input, free preview cancellation
  retaining the form, worker unavailable/pause entry, history/detail, read acknowledgement
  and saved recommendation entry. No document/route horizontal overflow, page exception or
  console error was observed. Screenshots retained; temporary page/server closed.
  The preview fixture was corrected to use the production route-scroll container, with
  an automated assertion that bottom actions remain reachable; no product scroll workaround.
- Original recovery-source manifest rechecked: all **36 files unchanged**. All 80 desktop
  and 20 backend pre-phase-three snapshot paths remain present. Existing task changes were
  preserved rather than reset/replaced.

Evidence in the session scratch directory:
`phase3-desktop-final.log`, `phase3-final-lint.log`, `phase3-final-typecheck.log`,
`phase3-build-final.log`, `phase3-full.log`, `phase3-credit-consumption-final.log`,
`phase3-api-wire.json`, `phase3-cdp-events.json`, and
`phase3-cdp-{default-desktop,preview-desktop,preview-narrow,history-desktop,history-narrow,notices-narrow,worker-off-narrow}.png`.

### Remaining release gates / rollback

- `NEXCUT_DISCOVERY_AUTOMATION_WORKER_ENABLED` remains default **false**; no production
  worker/settings were enabled. Apply/qualify the additive migration before running the
  updated backend, and enable only under an explicit release instruction.
- Qualify native PostgreSQL migration/locking/ledger concurrency in an isolated database.
  SQLite/fake-clock success cannot prove native PostgreSQL behavior.
- Real provider acceptance, recommendation helpfulness/source fidelity under live inputs,
  latency/token/cost evaluation and installed-package qualification remain unperformed.
- Backend current NexCut integration and remote main have a previously recorded divergent
  baseline; no reset/rebase/merge was attempted. This local result is not PR integration
  evidence against a current main.
- Existing unrelated Host sandbox/revision, provider-profile startup, plugin OAuth-hook and
  branding smoke limitations remain outside scope; no fully green release gate is claimed.
- No OS/WeChat push, publishing-performance integration, automatic project/script/video
  creation, or proportional partial-collection refund guarantee is added.
- Rollback: keep new admission/worker disabled, retain consent/run/notice/ledger records and
  settle accepted work. Never replay unknown external work or delete history to reset caps.
