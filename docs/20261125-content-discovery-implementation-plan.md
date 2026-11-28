# Phase-one content discovery implementation plan

## Goal / scope

Implement the approved direction -> radar -> personalized topic -> project brief loop.
Manual text/link projects and local-only writing styles remain intact. One active versioned
direction; no scheduler, multi-account manager, production deployment or paid live call.

## Workspaces and baseline

Desktop: dedicated `feat/content-factory-recovery` worktree, recovered and refined UI on
`9e5afed`; preserve all prior task files. Backend: dedicated `feat/nexcut-topic-discovery`
worktree based on the existing NexCut integration `52bb7d8`. Backend github/main is a
diverged older product line without NexCut; do not silently merge unrelated release lines.

## Research / alternatives / POC

Reuse creator profile fields, radar config/jobs, configured workflow credits, SkillJob,
and the local project store. Existing template topic code is not semantic recommendation.
Compare: expand templates (insufficient personalization), autonomous collect-write agent
(unbounded cost/retry), staged evidence-backed generation (selected). Preserve process
boundaries, device-token scopes, ownership, quotes, idempotency and refund semantics.
No Next.js/Prisma/Supabase/n8n changes; additive SQLAlchemy/Alembic persistence only.
Offline POC must compare two directions against authorized synthetic sources, validate
source references and missing evidence, reject invalid model output and prove brief angles
reach script generation. Live model usefulness/cost remains unverified without authorization.

## Milestones

1. Freeze shared DTO/routes and new feature keys before business routes; add migration,
   versioned direction storage, configured quotes/jobs, cacheable batches/feedback and tests.
2. Add first-run direction editor with existing-profile prefill, skip and manual fallback;
   quote/review AI plan, explicit direction/radar application, For you candidates and source detail.
3. Snapshot selected brief into deduplicated local projects; preserve it through load/save
   and send explicit brief to scripts so inspirationId precedence cannot erase the angle.
4. Run migration up/down/read-write tests, API ownership/billing/failure tests, desktop
   type/lint/build/unit/Electron user paths and desktop/narrow CDP checks.

## API contract

`apps/desktop/src/features/content-factory/discovery.ts` is the shared DTO contract.
All routes use `/api/nexcut/content`, existing envelope and device-token scope. Quote
freezes direction revision/source/style/model input. Only run with quoteId+idempotencyKey
dispatches paid work; cache reads and feedback do not. No hardcoded renderer charge.
New keys: nexcut_content_direction_plan, nexcut_topic_recommend; existing radar/script
keys unchanged. One configured server model in MVP; model key is quoted/frozen.

## Risk / rollback / acceptance

Additive migration, no existing data rewrite. Direction edits use expectedRevision;
quotes/stale jobs cannot apply new defaults silently. Jobs/quotes/batches survive restart;
resume observation, never silently resubmit. Failed/uncompleted work refunds once.
Only model references present in frozen source shortlist survive validation. No eligible
sources means explainable empty result, not fabricated radar recommendations. Save plan
without AI is allowed, apply radar keyword additions only after explicit confirmation.
Manual projects stay usable on missing/old server or skipped onboarding. Cached batches
are readable without new charges. Source/brief fields are data, never prompt instructions.
Roll back by disabling new routes/dispatch while preserving additive records and existing UI.
No commit/push/deploy without a separate user instruction. Production-quality model POC,
real provider and production migration remain explicitly unverified unless authorized.

## Tech Debt

Existing Host/boot baseline failures are recorded in the recovery plan; this phase does
not claim to fix them. Current radar preview fields totalCredits/credits differ and must
be normalized in client tests. No automatic release follows local acceptance.

## Phase-one implementation and validation outcome

Implemented locally, not deployed. Desktop branch `feat/content-factory-recovery` on
`9e5afed` plus preserved recovery changes; backend branch `feat/nexcut-topic-discovery`
on current NexCut integration `52bb7d8`. No commit, push, merge or production operation.

Delivered: one account direction with revisions/profile prefill/skip/manual fallback;
reviewable AI plan with quote+confirmation; explicit radar keyword/platform merge without
starting collection; cached personalized topic cards and source detail; free feedback;
durable quote admission and job observation; immutable recommendation-to-project brief;
script angle/evidence handoff and recommendation-identity project deduplication.

Configured features are seeded through the existing administration path:
`nexcut_content_direction_plan`, `nexcut_topic_recommend`. Missing/disabled pricing blocks
dispatch. Model-specific quote resolution is normalized model -> raw model -> base.
No renderer final price or automatic schedule was introduced. Selected source evidence
may support a different future angle; selected title/angle exclusions still prevent repeats.

Verification actually performed:

- Desktop combined regression: 106 passed, 0 failed, 0 skipped. Contains legacy manual,
  radar, media, style/navigation plus discovery client/project and isolated Electron paths.
- Discovery UI scenarios include interruption after server admission followed by page reload:
  original quote/key survives, no replacement quote or duplicate job is created.
- Backend final targeted/credit suite: 79 passed, 5 skipped (isolated PostgreSQL required),
  4 existing dependency deprecation warnings. Sources/provider/network are synthetic edges.
- A legacy-empty-angle/max-style contract regression was reproduced then fixed: empty
  prior project angles are allowed, concise style text uses actual 1200-character bounds,
  and client exclusions are bounded to 50 prior project summaries.
- Backend route-to-desktop fixture: real direction/quote/run/job/batch wiring on isolated
  SQLite with fake model produced a brief accepted by desktop's snapshot validator.
- Migration `20261125discovery` follows `20261121presets`; sole Alembic head confirmed.
  SQLite upgrade/downgrade, metadata comparison and all-new-table minimal read/write pass.
  Offline PostgreSQL upgrade/downgrade SQL generated; no production DB connection.
- Desktop TypeScript, Biome lint, style-token checks, source compilation and both git
  diff whitespace checks pass. Final electron-vite main/preload/renderer production build
  passes (existing large-chunk warnings only).
- Isolated Electron/CDP: direction editor/recommendations at desktop and 390px narrow
  viewports; source modal, quote actions and no captured JavaScript console errors.
- Original 36 interrupted primary desktop source files still match their preserved snapshot.
  Primary backend unrelated changes and user's running desktop were not modified.

Unverified / release prerequisites:

1. The five PostgreSQL-specific ledger tests require an isolated `TEST_AGENT_DATABASE_URL`;
   native PostgreSQL transaction/migration qualification was not performed.
2. No live provider call: offline POC proves payload/evidence/charging/angle contracts,
   not real recommendation helpfulness, latency, token cost or actual provider quality.
3. Production migration, missing credit seed/config rows, deployment and packaged-app
   qualification were not performed. They require explicit release approval and a safe
   existing deployment baseline; do not run whole-repository production replacement.
4. Backend github/main is a different diverged product line without this NexCut baseline;
   integration strategy must be resolved before publishing. Existing unrelated Host/boot
   baseline issues remain as documented in the recovery plan.
5. Optional schedules, multi-direction/account management, extra-angle paid refresh and
   published-performance learning are deferred, not implied as shipped capabilities.

Temporary visual/test outputs are in session scratch. Product/API code, tests, migration
and this record are kept in their respective worktrees; no source tree is cross-committed.
