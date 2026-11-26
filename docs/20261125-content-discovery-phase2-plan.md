# Content discovery phase-two implementation plan

## Goal and scope

Improve the approved local phase-one discovery loop with alternative angles, a durable
cross-batch topic library, reasoned feedback, more diverse recommendations and direction
diff confirmation. No scheduler, notifications, multi-account product management or live
performance optimization. Preserve manual projects, local styles and phase-one APIs.

## Baseline / research / alternatives

Continue the same authorized multi-phase request worktrees, preserving all uncommitted
phase-one files. Desktop baseline `9e5afed`; backend NexCut integration `52bb7d8`.
Existing TopicCandidate feedback/feedback_reason plus durable frozen jobs can implement
phase two additively without another SQL schema migration. Reading saved items from only
the latest batch (rejected) loses useful work. Separate cross-batch query plus a quoted
reangle job (selected) reuses ownership, ledger, lease fencing and immutable project briefs.
No Next.js/Prisma/Supabase/n8n changes. No live provider calls; synthetic POC validates
source grounding and distinct angle contracts, not real model usefulness.

## Contract (additive)

- TopicCandidate adds optional feedbackReason and parentRecommendationId; phase-one brief
  bytes remain unchanged. Job kind adds `topic_reangle`.
- GET `/api/nexcut/content/topics/library?state=saved|dismissed|selected&limit=20&cursor=...`
  -> `{items: TopicCandidate[], nextCursor: string|null}`. Ownership, bounds and deterministic
  paging; no model call/charge. All batches remain available, stale derived from brief revision.
- POST `/topics/angles/quote` input `{candidateId, instruction?:string, limit:1..3,
  style?:WritingDnaProfile, styleName?:string, excludeTopics:{title,angle}[]}`. Quotes freeze
  owned original brief/evidence, current direction revision and prior angles/exclusions.
  Stale source direction must be explicitly refreshed/reselected rather than silently changed.
- POST `/topics/angles/run` -> existing DiscoveryJob by quoteId/idempotencyKey. New feature
  `nexcut_topic_reangle` configured/seeded before route; same quote/refund/restart rules.
  Cacheable new batch/candidate ids, optional parent metadata, never mutate original brief
  or project. Latest regular recommendations exclude reangle batches.
- Feedback reasons use bounded codes: off_direction, already_covered, too_difficult,
  missing_resources, unsupported_stance, other (optional user text up to 200 characters).
  Existing free-text reasons remain readable; structured code may be serialized into the
  existing reason string if no new persistence is needed. API continues accepting reason.

## Milestones

1. Add backend library/reangle feature and tests without breaking current auth or script path.
2. Add Latest / Saved / Dismissed / Selected views, free feedback reason dialog, and quoted
   reangle dialog with cached alternative results and source detail; shared primitives/i18n.
3. Add direction diff preview before revision save: changed fields, keyword additions/
   retained removals, unchanged creators/schedule, stale recommendations and preserved projects.
4. Run source/angle POC, billing/ownership/concurrency/replay/refund/paging tests, existing
   phase-one regression, desktop type/lint/build and isolated Electron/CDP layout/interaction.

## Rules / risks / rollback

Direction boundaries outrank style and requested angle; no invented experience, metrics,
source ids or transcripts. A reangle must differ from parent and previous sibling angles.
Fail/empty => explicit result and configured-stage refund; no collection recharge.
Reasoned feedback should avoid the exact topic/angle but not permanently blacklist an
entire source for resource/stance reasons; exclude clearly irrelevant sources conservatively.
Prompts must distinguish evidence from instructions and disclose missing evidence.
Diversity is deterministic stable clustering/reranking, never a fabricated viral probability.
Quotes bind to account/revision; pending reangle admissions survive reload with exact key.
Library mutations never remove a candidate just because a newer batch is generated.
Rollback disables reangle dispatch; existing directions, batches, briefs and feedback remain.
No commit, push, merge, production migration/seed/deploy or paid supplier call authorized.

## Acceptance

Saved candidates survive a new batch and app reopen; paging is owned and duplicate-free.
Dismissal reasons are optional, visible and reversible, failure retains input. Reangle
requires configured quote and confirmation, original stays intact, new distinct candidates
use only original frozen evidence and one job per quote; cached results can be reopened free.
New angle project uses recommendation identity and keeps its evidence/angle. Direction
edits show a before/after diff and require explicit confirmation, preserving radar settings
and all existing project snapshots. Phase-one paths and manual fallback remain green.

## Tech Debt / release boundaries

Phase-one live-model quality, PostgreSQL-only ledger checks, packaged qualification and
production rollout remain unverified. Backend main divergence is unchanged. No phase-two
mock success is proof that those release gates pass.

## Local implementation and validation result

Phase two is implemented in the same authorized multi-phase worktrees; not committed,
pushed, merged or deployed. Existing phase-one data and source changes were preserved.

Delivered: lazy cross-batch Saved/Dismissed/Selected keyset pages; free reversible reasoned
feedback; configured `nexcut_topic_reangle` quote/run with frozen parent evidence, distinct
alternative identities and cached result reopening; deterministic source-overlap diversity;
reviewable direction before/after/radar impact before explicit revision save. No new SQL
schema is required beyond phase one's additive migration.

Verification actually run:

- Desktop final combined Node/Electron suite: 115 passed, 0 failed, 0 skipped, including
  phase-one paths, eight phase-two interaction groups and direction review/service tests.
- Backend final discovery/content/billing/credit/admin suites: 126 passed, 5 skipped;
  skips require isolated PostgreSQL via TEST_AGENT_DATABASE_URL. Existing dependency
  deprecation warnings remain. Fake providers and isolated SQLite only.
- Two boundary defects were reproduced/fixed: optional other-reason text accepts all 200
  user characters without counting the prefix separator, and bare other is guidance-only
  rather than a blanket source exclusion. 201-character text remains rejected.
- Real backend quote/admission/job/library wiring with fake provider produced an alternative
  brief accepted by the desktop validator; parent relation and frozen evidence stayed intact.
- Full isolated factory path creates an independent real project from an alternative,
  preserving the original project's brief and source evidence; no auto script/render dispatch.
- Direct desktop TypeScript, Biome lint, style-token check, changed-Python compilation and
  both git whitespace checks passed. Final electron-vite main/preload/renderer build passed
  with existing large-chunk warnings only.
- Electron/CDP screenshots: library, feedback, alternative result and Chinese UI at 1280/390;
  additional browser clicks verified saved-source reangle quote/confirmation, no horizontal
  overflow and no captured JS errors. A helper evaluation wait timed out while the page
  stayed responsive; actual click path and final automated user paths passed.
- Original primary desktop's 36 interrupted files still match their saved snapshot.

Release limitations remain: no production migration/seed/config/deploy, no real model
helpfulness/latency/cost test, no PostgreSQL-only ledger qualification, no installed package
qualification. Backend main divergence and unrelated Host/boot baseline issues are unchanged.
Phase three (budgeted schedules/notifications/authorized performance metrics) is not enabled.
No raw style corpus, actual account or private production material was used in validation.
