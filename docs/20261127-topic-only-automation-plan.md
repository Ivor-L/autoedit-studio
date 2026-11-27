# Recommendation-only automation and scoped enablement

## Approved goal and scope
Implement the host-approved plan `拆分纯自动选题并启用云端执行器-20261127-1106.md`:
automatic topics use existing owned evidence, never collect, coexist with independent
collection schedules, and become available through a real scoped server executor.
No commits/push/tags, installer release, other service changes, immediate paid trial or
account-plan enablement. Preserve all unrelated dirty worktree changes. API-only deployment
and the new topic executor configuration are explicitly approved after validation.

## Design and compatibility
Compare a frontend-only toggle/global worker activation (rejected: server conflicts and
legacy combined execution) with existing durable coordination plus per-stage authorization
(selected). Reuse configured `nexcut_topic_recommend[:model]`, existing owner/revision/quote/
ledger/run/notice records. No new dependency/provider/schema or flat final price.

Backend isolated worktree: `nexcut-topic-only-20261127`, base `2dd461e`. Add free pure-topic
preview returning normalized collect=false/recommend=true input and explicit proposed caps;
only newly confirmed recommendation_only_v1 authorization can use the new default-off
NEXCUT_TOPIC_RECOMMENDATION_WORKER_ENABLED flag. Keep old combined flag and record behavior.
Remove radar-only details from pure consent; collection changes cannot invalidate it.
Collection scheduler guards only configs that actually collect; malformed JSON fails closed.

Desktop uses new capability and pure preview/save paths. Keep simple time/frequency/notify
controls; confirmation displays server cost and per-run/day/month caps plus previous caps
when changed. No background preview/enable/run; cancellation saves nothing. Legacy enabled
combined plans require explicit mode conversion consent, not silent changes. Free disable
and pause remain reachable. Historical collection stages remain visible only where real.

## Milestones
1. Snapshot, isolated backend worktree, exact runtime/access baseline.
2. Backend stage-scoped gates, pure preview/save, worker, ledger and coexistence tests.
3. Client capability/quotes/consent, localized copy, interaction/contract regressions.
4. Static/build, isolated backend/PostgreSQL/renderer/CDP validation.
5. Drift-preserving API-only candidate update, scoped executor enablement and free health/
   authenticated status verification. Stop if access/drift/gates prevent safe deployment.

## Risks / rollback / acceptance
No broad worker activation or unauthorized user schedule creation. Existing prices/caps
cannot silently rise. No sources -> skipped with net zero and no auto-collection. Preserve
accepted work/recovery; turn off new admissions separately, never discard ledger/history or
replay unknown supplier outcomes. Retain exact runtime/rollback definitions privately.
Acceptance: pure scheduling with active independent collection, zero collection jobs/costs,
model/price/direction fences, concurrent/idempotent UTC budgets, both-theme desktop/390px
UI, actual server executor available and user config remains unenabled until explicit
review. Never equate mock/provider-free verification with paid model quality.


## Implementation verification

- Backend exact candidate: 316 server image tests passed, zero skipped, including isolated
  PostgreSQL 15 pure admission concurrency/legacy due, workflow reservation/refund and
  credit-consumption cases. Runtime is the live Python 3.11 image plus five changed files;
  external providers mocked, internal network test DB only, no production credentials.
- Local backend initial regression: 305 passed, 6 PostgreSQL skips (subsequently covered
  in exact candidate); bounded review fixes add inactive-owner isolation and explicit
  saved-config recommendationOnlyAuthorized eligibility. Focused local rerun 150 passes,
  1 PostgreSQL skip. Collection route test uses public OpenAPI (15 local passes), avoiding
  dependence on FastAPI's internal included-router representation.
- Desktop final related regression 35/35 passed. Direct Biome (150 files), style tokens,
  typecheck, production build and diff check passed. Root pnpm lint wrapper not claimed
  because shared linked dependency wrappers are incompatible; no dependency/lockfile edits.
- Real component/CDP: both themes, 1280/390px, legacy collection active/old worker off,
  exact pure preview/save, new-account configured-price caps (not old 1-credit placeholder),
  old/new cap disclosure, canceled/invalid/expired/stale/over-balance quote, disabled saves,
  pauses, history/notices/account-switch/unmount/read deadlines; no errors/overflow/paid work.
- Final UI artifacts: `content-discovery-phase3-ui-c5rbU6`, `content-factory-ui-wElWqR`;
  logs `topic-only-desktop-reviewed.log`, `topic-only-build-reviewed.log` in session scratch.
- Backend migrations remain `20261125calendarcaps`; no schema/model/migration changes.
- Workbench's upload OSS relay failed (NoSuchKey); bounded terminal chunks with full SHA256
  delivered exact source/test assets. Missing prior test-only files were supplied; migration
  assets and a public-route test compatibility fix recovered candidate checks without changing
  production dependencies or skipping gates.

Production outcome is recorded in the deployment verification document after final health
and authenticated capability read. No user plan is created/enabled or paid trial dispatched.


## Delivery outcome

Pure-topic cloud executor enabled after 316 exact candidate tests and 35 desktop regressions.
See [deployment verification](20261127-topic-only-deployment-verification.md) for image,
health, unchanged services, backup/rollback, recovered concurrent-deployment checks and actual
account state. Free real-client reads confirm recommendationOnlyAvailable=true; no user
plan/paid run. Current account needs saved Content preferences before its own enable/quote.
