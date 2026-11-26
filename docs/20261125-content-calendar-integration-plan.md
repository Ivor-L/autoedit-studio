# NexCut calendar integration plan and contract

## Current implementation status (offline integration candidate)

The budget-adapter blocker is resolved in code for owned **photo/image avatars with a bound voice**, with configured Mandarin/Cantonese direct TTS/lipsync and controlled segment merge. Calendar reserves script plus maximum presenter credits exactly once; internal root/children/merge use trusted prepaid run binding, not a second legacy debit. Measured audio above the hard maximum stops later video stages. Unsupported video avatars/opaque workflows or missing config remain fail-closed.

Manual production is independent of the default-off automatic worker. Saving automatic consent does not charge; due admission revalidates frozen config/price/source/direction/voice and account limits within a 30-minute window, with missed windows visibly blocked rather than catch-up bursts. Unknown submissions retain holds and never auto-resubmit. Real owned final output is required before settling a video. Settled runs release editing locks; cancellation reconciles final output before deciding refunds.

Desktop related regression is 120/120, including 11 calendar test groups, a 16-scenario controlled Electron path and three planner lifecycle probes; lint/style/type/build and localized 1280px/390px CDP checks pass. Calendar backend focused acceptance is 124/124 including migration, actual internal production chain and failure/recovery paths. The final broader backend result is in [capped production verification](20261125-calendar-production-verification.md). No real PostgreSQL concurrency, packaged/live provider validation, commit, push, deployment or main merge is claimed.

## Goal and scope

Integrate the approved editing-choice and discovery sessions in isolated worktrees, then add persistent content scheduling, drag-in ideas, direct manual topics, reviewed AI calendar proposals, and explicitly authorized cloud presenter backfill. Preserve manual projects, source/brief identities, discovery consent, existing pricing and all historical data. No automatic publishing, production migration, deployment, paid/live provider tests or claim of app-closed local editing.

Desktop: `/Users/Admin/Desktop/PI-Desktop-worktrees/nexcut-content-calendar-20261125`, branch `feat/content-calendar-integration`; current remote main `6943625` plus existing prerequisites to `9e5afed`, session-A six and session-B ninety file snapshots (92 combined). Source worktrees remain untouched. Backend: `/Users/Admin/Desktop/xiaoyi-recovered-20261106/SubscriptionSystem-worktrees/nexcut-calendar-integration`, branch `feat/nexcut-calendar-integration`, on `52bb7d8` plus session-B thirty-file snapshot. Backend is an integration line; its known remote-main divergence is not silently resolved by dropping product commits.

## Alternatives and compatibility

1. Renderer-owned calendar/timers: small initial change, but does not survive shutdown and cannot own account budgets. Rejected for authoritative scheduling.
2. Server-owned SQLAlchemy calendar/claims, existing credit ledger and external generation, React calendar projection (selected). Electron/React remain renderer-only; FastAPI/SQLAlchemy/Alembic are the actual backend. No new Prisma/Supabase/Next.js/n8n service is added. Existing JSON project persistence remains compatible and merely associates calendar identities.

Custom dependency-free accessible calendar grid is selected over adding FullCalendar: existing React UI primitives, narrow week/list layout and product-specific idea sidebar require no new package/environment. FullCalendar external drag capability was verified from official docs in assessment, but no runtime POC has been claimed. Existing discovery contracts and one-shot worker/ledger are reusable evidence, not proof of final production.

## Product rules

Date/time means target publication intent, not actual publication. The server derives productionAt = target instant minus leadHours. IANA timezone is explicit; UTC serialization and DST validity are validated. Manual/confirmed items are locked by default. AI creates a separate draft and only fills empty days, never overwrites an item. Confirmation is atomic, idempotent and rejects calendar/direction drift. No topics are invented when owned candidates/ideas are insufficient. AI generation uses configured `nexcut_content_calendar_plan[:model]`; scripts use existing `nexcut_script_generate`; presenter uses its existing configured billing, with exactly one billing owner (never both workflow reservation and legacy presenter billing). Automatic trigger adds no price.

Automatic generation defaults off; each item requires independent bounded generation consent, avatar/voice, lead time and maximum credits. Preview freezes exact input, direction, avatar/model and configured prices; edit invalidates consent. Recheck owner, enabled/revision, source validity, price and budget before each new stage. Manual production uses the same server path and idempotency domain. One active production per item; an already completed artifact or in-flight task is observed, not duplicated. Uncertain external outcome is fenced, not blindly retried. Cloud backfill delivers a presenter video to review, not a published post or local smart edit. Default-off worker gate and workerAvailable are exposed. Accepted tasks can finish while new stages stop on cancellation. Account-scoped hard daily/monthly budgets include active reservations. No catch-up burst after downtime.

## Stable HTTP contract

All paths use `/api/nexcut/content` backend and existing `cloudRequest` desktop forwarding.

`CalendarInput`:
- title: string (1..200), date: YYYY-MM-DD, time: HH:MM (default 18:00), timezone: IANA string
- platform: string, notes: string (max 1000), inspirationId?: string, recommendationId?: string, projectId?: string
- locked: boolean (default true), autoGenerate: boolean (default false), leadHours: integer (0..168, default 24)
- generation?: `{avatarId: string, language: 'zh-CN'|'yue', durationSeconds: integer (15..180, hard maximum accepted audio duration for capped image production), requirement: string (max 1000), maxCredits: integer (positive), dailyCredits: integer, monthlyCredits: integer}`
- inspirationId and recommendationId mutually exclusive; server resolves owned canonical title/brief/evidence, never trusts a client brief. Local projectId is an opaque association, not authorization.

`CalendarItem` = CalendarInput plus `{id, revision, directionId: string|null, directionRevision: number|null, topicBrief?: TopicBrief, createdAt, updatedAt, productionAt: ISO UTC|null, status: 'planned'|'generating'|'ready'|'failed'|'blocked'|'uncertain', script?: string, presenterJobId?: string, videoUrl?: string, reason?: string, activeRunId?: string}`.

- GET `/calendar?from=YYYY-MM-DD&to=YYYY-MM-DD` -> `{items: CalendarItem[], workerAvailable: boolean, productionAvailable?: boolean, unavailableCode?: string, reason?: string}`. Bounded range, free read.
- POST `/calendar` `{input: CalendarInput, idempotencyKey: string, previewId?: string} -> {item}`. Free when autoGenerate false. Stable caller mutation key.
- PUT `/calendar/`{id}` {input, expectedRevision: number, previewId?: string} -> {item}`. Revisions required.
- DELETE `/calendar/`{id}`?expectedRevision=N` -> success. Cancel preserves underlying source/project and accepted task records; disable future work.
- POST `/calendar/preview` `{input, entryId?: string, expectedRevision?: number} -> {previewId, expiresAt, totalCredits, scriptCredits, videoCredits, balance, workerAvailable, productionAvailable, estimateOnly, consentAvailable, durationIsHardMaximum, supportedAvatarTypes, unavailableCode?, reason?}`. Free, no provider dispatch. Estimate-only previews are not generation authorization; confirmation must be disabled. Used for automatic consent or manual production.
- POST `/calendar/`{id}/produce` {expectedRevision, previewId, idempotencyKey} -> {item}`. Same path/identity for manual/worker admission, no duplicate charged generation.
- GET `/calendar/`{id}` -> {item}`. Polling can read/settle existing provider state, never submit a new provider request.
- POST `/calendar/`{id}/link` {expectedRevision, projectId, presenterJobId?: string} -> {item}`. Owned existing presenter job can satisfy/suppress backfill; a local projectId alone is not proof of final video. Active linked job is observed; completed needs real final URL. No arbitrary user URL accepted as cloud production proof.

`CalendarPlanInput` = `{startDate: YYYY-MM-DD, days: integer 7..31, perWeek: integer 1..7, weekdays: integer[] (Monday=0), time: HH:MM, timezone: IANA string, instruction: string max1000}`.
- POST `/calendar/plan/quote` `{input: CalendarPlanInput} -> DiscoveryQuote {quoteId,totalCredits,balance,expiresAt,modelKey}`.
- POST `/calendar/plan/run` `{quoteId,idempotencyKey}` -> CalendarPlanJob.
- GET `/calendar/plans/`{jobId}`` -> CalendarPlanJob.
- CalendarPlanJob = `{jobId,status:'queued'|'processing'|'completed'|'failed'|'cancelled',credits,error?:string, result?:{draftId:string, directionRevision:number, items: CalendarInput[], warnings:string[]}}`. Provider never writes schedule directly.
- POST `/calendar/plans/`{draftId}/confirm` {idempotencyKey} -> {items:CalendarItem[]}`. Atomic immutable draft only, one confirmation; reject occupied/changed dates and direction drift. No production consent is implied; all proposals autoGenerate false.

Implementation may add safe details/metadata but must not silently rename this contract. If an existing pricing/submission service cannot enforce unattended budget without duplicate billing, fail closed with actionable capability state and document the actual limitation rather than dispatching unsafe paid work.

## Milestones and ownership

1. Snapshot sessions with SHA256 manifests, merge four shared files, validate baseline. Desktop TypeScript and diff check already passed; remaining baseline tests to run.
2. Backend calendar models/migration, CRUD, owned source/brief resolution, quoted AI draft and confirmation, presenter preview/admission/worker; offline service/router/migration tests.
3. Desktop calendar model/client, month/week/list, idea drag + keyboard add, detail/editor, planning draft review/confirmation, automatic preview authorization, generation/observation and project association. Localized English/Chinese shared UI primitives.
4. Integrated regression, build/static checks and controlled Electron/CDP desktop/mobile screenshots, no console errors. Recheck source snapshots for late source changes; merge only identified task deltas, do not overwrite. Final local integration only; no remote push/deploy.

## Tests and acceptance

Cover date grids/month rollover/leap year/timezone DST; idea drag/click-add, direct creation, reschedule with rollback, cancel retaining source, reload persistence, account switch/unmount fencing; AI quote only on request, same-key response-loss replay, invalid output/foreign source/occupied date rejection, locked preservation, insufficient material warning; explicit preview/consent, changed price/avatar/direction/config, worker-off/insufficient balance/limits, concurrent manual+auto, restart/uncertain outcome, no duplicate charge/refund; owned artifact linking and final video criterion; additive migration upgrade/downgrade/metadata/read-write in isolated SQLite (PostgreSQL concurrency not claimed without running it). Existing discovery/edit option user paths remain passing. CDP desktop and 390px, key interactions, screenshot evidence and captured console errors.

## Risks and rollback

Automatic production is the highest-risk surface. Keep worker default-off; a missing safe provider capability remains blocked rather than reusing a browser JWT or bypassing budget. Disable worker/admission to roll back while preserving rows/history and settling accepted charges. Additive schema and optional local project fields do not rewrite old data. Source snapshots and original worktrees remain available; never reset another session. No installed-app/live-provider result is implied by controlled fixtures.

## Tech Debt

Backend remote main divergence, packaged CSP/engine reachability and production PostgreSQL-only concurrency need their own verified integration before release. Actual AI recommendation quality and provider media acceptance are not established by mocked tests. Local editing cannot run on a powered-off machine. Other sessions' historical logs do not constitute checks of this integrated candidate.
