# P3.8 durable weekly report correction plan

## Goal and scope
Persist weekly notice identity across API restarts, make strongest content available with
multiple comparable cohorts, and expose deliberate paid weekly interpretation followed by
separate explicit profile-memory confirmation. No automatic models, publication or production.

## Alternatives and compatibility
- Dedicated additive weekly-notice table: explicit owner/profile/week identity with unique
  key, due timestamp and immutable notice ID; no profile revision churn, no job/billing misuse.
- Store receipts in profile JSON or fabricate a free paid-review row: fewer tables but
  conflates profile semantic revisions or paid interpretation evidence with notifications.
Choose explicit durable notification ownership. Add a forward child of20261202pubrepeat,
not a historical migration edit; no user backfill or production migration in this task.
Existing weekly reminder response remains compatible while returning retained notice rows.

## Milestones
1. Backend old-code red for notice restart retention and multi-cohort strongest content;
   implement bounded durable receipts, shared weekly projection and latest owned review.
2. Desktop weekly report surface and exact profile/week notification route, shared quote,
   explicit paid weekly review and independent memory confirmation using P3.2 evidence.
3. Real HTTP/store/component regressions, failure/retry/scope/disposal and persistence;
   frozen metadata migration upgrade/downgrade/re-upgrade checks and complete local gates.
4. Full CSS CDP en/zh light/dark desktop/narrow, actual interactions/screenshots, independent
   commits and existing PR updates. No production deployment.

## Invariants and risks
Compare within platform/type/series/sponsorship/window. Global strongest may use normalized
within-cohort evidence, never raw cross-platform views as causal proof; selection is
observational with explicit basis and deterministic ties. Unknown/zero baselines stay unknown.
Notification reads may idempotently materialize free durable notice receipts but cannot
create paid tasks/debits or mutate profile memory. Late responses cannot cross scope/week.
Old completed paid review results stay frozen and missing evidence cannot gain eligibility.
Retain only bounded recent weeks in listing without deleting durable historical receipts.

## Rollback
Roll back application first and retain additive notice rows/schema. Schema downgrade must
not silently lose durable notices; archive/reconcile explicitly or refuse populated-table
downgrade. No data/ledger restoration or production downgrade. Existing IDs/targets remain.

## Acceptance
Old behavior fails real regression; restarted API still lists retained weekly notices, one
identity per owner/profile/week. Multiple-cohort strongest is deterministic and scoped,
with clear basis. Notice opens exact report/week and marks read only after actual view.
Opening/reading/quote creates no paid task. Explicit AI review uses configured credits,
refund/retry/idempotency boundaries; separate confirmed memory action respects own-cohort
sample threshold and refreshes profile revision. All relevant local tests/static/CDP pass;
PostgreSQL unavailability remains explicit, not replaced by SQLite lock claims.

## Tech Debt
No real paid-quality or multi-platform release claim. Final installed chain and20normal
start/quit cycles remain outstanding final-iteration gates.
