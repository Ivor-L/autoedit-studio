# P3.3 repeat publication correction plan

## Goal and scope
Allow repeated real publication of one Work on the same platform while preserving exact
retry idempotency, old IDs, snapshot foreign keys and account/profile ownership. Accept
safe Bilibili public publication URLs offered by Desktop without claiming that the existing
public-metric collector supports Bilibili. No production deployment.

## Alternatives and compatibility
1. Minimal follow-on migration drops the old project/platform uniqueness, adds a lookup
   index, and uses account-locked application admission with a deterministic new-record
   identity from owner/profile/Work/platform/URL/UTC publication instant. Legacy IDs remain
   unchanged and old exact payload replay still resolves before insertion.
2. Add a publication-key column with expand/batched backfill/unique-index stages. Strong
   explicit key but wider schema/backfill than this bounded correction requires.
Choose the smallest integrity-preserving variant after a local migration/API POC. Do not
rewrite the already deployed iteration migration or client persisted state. PATCH preserves
record ID and checks another existing publication identity instead of merging its evidence.

## Milestones
1. Reproduce old schema/API repeat rejection and Bilibili URL422 with real regression tests.
2. Implement safe follow-on migration, identity/retry/PATCH ownership and bounded safe URL
   validation; preserve other platform/collector behavior.
3. Upgrade a legacy fixture with publication/snapshot evidence, test new writes/reads,
   compare current metadata, downgrade safety and re-upgrade; full NexCut regression.
4. Desktop actual publication form repeat/Bilibili/client integration and relevant static
   gates; independent P3.3 commits and existing PR updates.

## Risk and rollback
No records deleted or rewritten. Concurrent explicit retries must resolve one receipt;
no same-platform evidence coalescing. URL/time edits cannot steal another record or move
profile/Work/platform identity. Roll back application before schema. Schema downgrade must
refuse any duplicate old project/platform key, retaining all data; operators reconcile or
retain schema rather than deleting history. No production/real supplier/paid calls. Local
PostgreSQL is unavailable; SQLite migration evidence does not qualify PostgreSQL locks.

## Acceptance
Old behavior regressions fail; repeat publication gives distinct records, exact replays
same ID, snapshots remain isolated, zero side effects for malformed/foreign inputs.
Safe Bilibili watch/short links accepted only for B station publication, credential-bearing
or spoofed hosts rejected. Migration has one follow-on head and original source recovery
ancestry remains. Full tests, Desktop lint/types/build when applicable, true UI/CDP checks.

## Tech Debt
The current public collector supports only its existing observed counters/platforms.
Publication acceptance is not a promise of Bilibili public-metric collection. Final isolated
PostgreSQL and installed App/20-cycle gates remain explicit, not replaced by SQLite tests.
