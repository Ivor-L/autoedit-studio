# Capped calendar production implementation and verification

## Current scope

The code-level calendar budget-adapter blocker is removed for **owned photo/image avatars with a bound voice**, using the server-controlled direct TTS -> measured audio -> lipsync -> optional segment merge path. Mandarin and Cantonese use their configured workflows. Video-avatar and opaque legacy presenter webhook graphs are deliberately unsupported, not silently run without budget enforcement.

This is an uncommitted local integration candidate in the dedicated desktop/backend calendar worktrees, not a production deployment. No source-session writes, real paid provider calls, production migration, main merge, push or tag were performed. Existing independently submitted presenter jobs keep their historical billing and can still be linked/read.

## Billing and authorization

- Free `/calendar/preview` freezes canonical input/source, current direction/model, owned image/voice, configured script/presenter prices, TTS/lipsync workflow IDs, provider/merge/callback endpoints, instance type and retry policy. No credentials are persisted or returned.
- `durationSeconds` is a **hard maximum accepted generated-audio duration**, not just an approximate target. Actual audio must decode to a positive finite duration within this limit before lipsync. An already accepted TTS supplier call cannot itself be promised a strict output-duration/dollar cap; the guarantee is the customer's credit ceiling and stopping later stages when over cap.
- Explicit manual admission atomically reserves script and maximum presenter credits from existing configured `nexcut_script_generate` and `digital_human_image[:per_second]` prices. No timer fee or hardcoded final price. Calendar owns the two workflow-stage ledger postings; trusted root/children/merge jobs have `billing_mode=calendar_prepaid` and `credit_cost=0`, never a second legacy debit.
- Flat presenter price covers the existing TTS/segments/merge package. Per-second price reserves the maximum and settles to `ceil(actual audio seconds * frozen rate)` after a complete final artifact. Unused confirmed credits are returned once. Successful script generation remains charged if later production stops; known unused/failed video exposure is refunded once. Accepted work that finishes after schedule cancellation still bills its actual authorized completion, not a free render.
- Account UTC day/month budgets include all outstanding/uncertain holds across boundaries plus timestamped settled stages, subject to the strictest active consent. Admission locks owner before revision/run/quote/ledger changes. Manual and automatic work share one run identity and one active-run constraint.
- Unknown external submissions or expired in-flight claims remain fenced with their unresolved hold. No automatic re-send or refund merely because a response was lost. A valid original merge callback can reconcile the same accepted task. Reading a calendar item never dispatches providers.

## Production and lifecycle

A durable script claim exists before the model request; a durable supplier claim exists before TTS/lipsync/child/retry/merge POSTs. Each new stage rechecks account/run binding, frozen consent/revision, cancellation, current source/direction/voice/config/price and held video envelope. Generic client input cannot create a prepaid calendar context. Zero-credit children and merge inherit a DB-verified owner/root/batch relationship. Packaging stays explicitly off.

Completed output is ready for review only when the owned complete root/merge has a final HTTPS video URL. A segment or completed status alone is insufficient. Settled terminal runs release the active marker while retaining immutable run/mutation identities. Cancellation first reconciles any already completed artifact, even without a prior calendar GET. Separate rotating queued/processing/uncertain recovery scans prevent a permanent uncertain backlog from starving later accepted work. Completed schedules can then be rescheduled or associated with a local project without producing another video. A terminal same-revision admission cannot resurrect a settled run.

Automatic consent is independent and defaults off. Saving it does not reserve/debit credits. Only `NEXCUT_CALENDAR_WORKER_ENABLED=true` permits due automatic admission; already accepted manual stages recover with the automatic gate off. Eligible automatic rows need their frozen authorization and a current due time within 30 minutes. Missed windows become visibly blocked rather than a catch-up burst. Configuration/price/source/voice drift invalidates consent before new work.

## HTTP contract and renderer

Existing endpoint and DTO names remain stable. Additive preview/capability fields:

- `productionAvailable`: direct image capability configuration is present; the exact owned preview remains authoritative.
- `workerAvailable`: production capability and the explicit automatic worker gate are both on.
- `consentAvailable=true`, `estimateOnly=false`, `durationIsHardMaximum=true`, `supportedAvatarTypes=["IMAGE"]`: a successful exact capped preview.
- `unavailableCode`/`reason`: actionable configuration/unsupported failures. Unsupported or missing configurations never receive a fake accepted production authorization.

The renderer requires all explicit capped authorization fields before confirming. Old estimate-only/missing-hard-maximum responses cannot dispatch. It labels maximum audio duration, supported photo avatars, maximum credits, reservation/refund/unknown-outcome rules, and distinguishes automatic consent saving from immediate manual admission. Worker off does not disable explicit manual confirmation; existing auto consent can still be turned off when the service is unavailable.

## Configuration

The existing server settings are reused, without loading or copying real credentials during this task:

- Script model: existing LITE_COPY / MINIAPP_ASSISTANT / RUNNINGHUB_LLM settings and confirmed direction model.
- `RUNNINGHUB_API_KEY`; `RUNNINGHUB_DIGITAL_HUMAN_INDEXTTS_WORKFLOW_ID` (Mandarin) or `RUNNINGHUB_DIGITAL_HUMAN_CANTONESE_TTS_WORKFLOW_ID`; `RUNNINGHUB_DIGITAL_HUMAN_LIPSYNC_WORKFLOW_ID`.
- Existing RunningHub base URL and `RUNNINGHUB_DIGITAL_HUMAN_IMAGE_INSTANCE_TYPE`.
- `N8N_DIGITAL_HUMAN_MERGE_WEBHOOK` (or existing merge alias), existing public callback base and enabled `digital_human_image` callback credential. No opaque presenter graph is used; this endpoint is the controlled segment merge only.
- Positive enabled script and presenter SkillConfig prices; an explicitly disabled per-second price does not silently fall back to a different price.
- Automatic worker: `NEXCUT_CALENDAR_WORKER_ENABLED=false` by default. Changing this alone cannot bypass missing configuration/ownership/consent/budget.

## Migration and main implementation paths

Additive revision `20261125calendarcaps` follows `20261125calendar`; earlier migration files are unchanged. It adds nullable `frozen_json`, `state_json`, and `quote_id` metadata to run records so pre-existing rows are preserved. Upgrade/downgrade, metadata comparison and persisted read/write are exercised in isolated SQLite, including an old-run round trip. A full historical PostgreSQL upgrade/concurrency result is not inferred from that.

- `apps/api/app/services/nexcut_calendar_production.py`: quote, atomic admission, stage settlement, script claims, read-only observation and terminal release.
- `apps/api/app/services/nexcut_calendar_presenter.py`: trusted run/batch binding, frozen config, per-stage guard, hard-duration check and prepaid root.
- `apps/api/app/services/nexcut_calendar_worker.py`: pending manual recovery, due-window automatic admission and no catch-up burst.
- `skill_runner.py`, `runninghub_submission.py`, `digital_human_batch.py`: narrowly scoped prepaid guards/recovery; legacy absent-context behavior retained.
- `workflow_credits.py`: backwards-compatible optional bounded partial settlement/refund.
- Desktop calendar DTO/editor/text/fixture: hard maximum, supported presets, explicit single-owner authorization and lifecycle recovery.

## Verification

Final combined acceptance: **653 passed, 62 skipped, zero failures**. All 62 skips explicitly require `TEST_AGENT_DATABASE_URL` pointing at an isolated PostgreSQL instance (historical Lite production/independent-stage/credit tests). No PostgreSQL result is claimed. The 124 calendar tests, including additive migration upgrade/downgrade/metadata/persisted read-write and actual internal bounded production chain, passed. Desktop remains **120/120**, with lint/style/type/build and controlled localized 1280px/390px CDP evidence. Build has only the existing >500 kB chunk warning. Python syntax-without-output, both repository diff checks and new document links also passed.

A single bounded safety review found two concrete defects, both reproduced by failing tests and fixed: cancellation now reconciles already completed output before releasing video holds (single and merged outputs), and separate rotating queued/processing/uncertain recovery scans prevent unresolved backlogs from starving new admissions. Earlier completion-marker release, frozen instance type and cancellation-before-final-callback settlement regressions also pass. No further broad review pass was started. All tests use the existing shared Python/Node installations and session scratch for mutable test state. Python dotenv/plugin/bytecode caches are disabled; actual SQL sessions are isolated SQLite and external model/provider/media edges are mocked. Real RunningHub, real account credentials, installed application and production DB are not test targets.

The full backend command includes the four calendar suites, discovery/automation/content/billing/edit-plan/catalog/gateway, legacy direct presenter/submission/batch/packaging, generic skill/miniapp contracts, public generation/voice/delivery/media/maintenance/limits, Lite production and credit regressions. A temporary worktree `.venv` symlink references the already-provisioned venv for maintenance subprocess tests and is removed afterwards. Host ffmpeg/ffprobe are included via PATH, not installed again.

Evidence is under the session scratch `/Users/Admin/.pi-desktop/scratch/a42bb61c-fa01-4fe5-acfb-4a5ebf75ce93`:

- `calendar-capped-complete-focused.log`: 124 calendar tests after terminal-marker/instance/cancelled-final-settlement fixes.
- `run-calendar-capped-full.sh`, `calendar-capped-all-acceptance.log`: complete isolated backend command/results.
- `calendar-capped-environment-recheck.log`: earlier missing-Python/PATH environment failures rechecked, 22 maintenance/media tests passed.
- `calendar-capped-frontend-regression.log`, `calendar-capped-frontend-build.log`: final desktop tests/static/build.
- `calendar-capped-ui-review.html` and associated `content-calendar-ui-*` screenshots: controlled Electron/CDP 1280px/390px English/Chinese consent and unavailable states; no overflow/captured console errors. Screenshots were visually reviewed, not a live-provider claim.

## Remaining release boundaries and rollback

No automatic publishing, powered-off local editing, arbitrary existing-job UI picker, video-avatar capped adapter or opaque-workflow budget guarantee is added. Before release, validate real PostgreSQL migration/concurrency, engine forwarding/packaged CSP and explicitly authorized bounded provider/media quality. Backend remote-main divergence must be integrated without losing product history. No main merge or deployment is implied by offline acceptance.

Rollback by disabling automatic/admission capability, not deleting run/ledger history. Preserve unresolved holds and observe already accepted jobs; never reset account data or blindly retry unknown provider outcomes. Optional renderer fields remain compatible with historical projects and unsupported older servers fail closed.


## Repository-wide delivery candidate (2026-11-26)

The user explicitly authorized integrating all current NexCut task changes, committing/pushing and updating the local development application. Source worktrees remain preserved, without resetting their uncommitted files. Generated artifacts, credentials and user runtime data are excluded. The desktop candidate includes the independent editing-plugin OAuth/local video-preview repair. The backend candidate also includes expired-cover fallback, Dola script provider identity/config freezing and owned-storage video mirroring. Old duplicated branches are not blindly reapplied over newer product behavior.

Final desktop acceptance: 213 targeted tests passed, existing dependency packages built, lint/style/type/build and controlled localized desktop/narrow CDP evidence passed. Full VitePress build and 536-page docs checks passed after quoting literal protocol objects; the existing bundled-plugin Rust test was formatted, cargo fmt check passed, and its test passed. Full backend candidate acceptance: 763 passed, 62 historical isolated-PostgreSQL-only cases skipped (not passing). Incoming remote-main miniapp conflicts retain current managed app/pricing/history behavior; provider switching invalidates frozen calendar consent.

PR integration trees matched the tested candidate trees before the documentation/format-only follow-up. Repository PR checks and actual merge/local restart outcomes are tracked on desktop PR #12 and backend PR #15; no backend production deployment is implied by this delivery. The local development update retains its existing data/profile and may resume previously authorized work during normal startup. No newly triggered paid test is part of verification.


## CI compatibility follow-up (2026-11-26)

Backend PR #15 has merged into remote main at
`2dd461e1e29ddbf1078e9d1b47ecd022136c92ff`, without deploying the production
service or migrating its database. Desktop PR #12 remains gated on its new
integration candidate. The local development NexCut has restarted from the
integrated product code, retaining the original SQLite file and browser
profile; version/bridge/host health checks passed.

The initial repository-wide desktop CI exposed stale pre-NexCut branding,
home/navigation and protocol/resource assertions, generic model fixtures that
inherited the branded gateway, and Linux renderer/test scratch setup. The
follow-up changes only test fixtures, CI environment and this verification
record. They do not restore removed product screens, weaken production gateway
or permission checks, or change runtime application behavior.

The complete 34-file failure list was rerun successfully locally with bounded
concurrency, including calendar/discovery CDP interactions, media lifecycle,
provider launch, OAuth-related contracts and navigation tests. The generic
provider subset also passed with an inherited enforced gateway setting; its
override is scoped and restored within the test process. Trusted-extension
Electron E2E passed all 54 checks against loopback account/model fixtures and a
temporary HOME; it checks the real OAuth IPC lifecycle and token isolation
without re-enabling the intentionally hidden independent Models settings.

Biome lint, style tokens, Desktop TypeScript, architecture budgets, agent-policy
sync, current-main ancestry, both docs checks (536 pages) and diff whitespace
checks passed. Evidence: `all-ci-failed-regression.log`,
`all-ci-contract-repairs.log`, `all-ci-repair-static.log` and
`all-trusted-extensions-e2e.log` in the session scratch. Linux CI outcomes must
still be observed on the new pushed head before merging; local macOS results
are not claimed as a substitute. PostgreSQL-only, real paid provider, signed
packaged application and backend production deployment boundaries remain
unchanged.
