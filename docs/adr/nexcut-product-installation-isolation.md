# ADR: Isolate NexCut product installation from upstream PI-Desktop

- Status: Accepted
- Date: 2026-11-28
- Scope: NexCut fork product identity and default installation roots

## Context

NexCut .2 retained upstream bundle ID, Chromium lock/storage anchor and Host data
root. With PI-Desktop running, a normal NexCut launch lost its single-instance
lock and exited0 before readiness. Test profiles bypassed that conflict. Merely
bypassing the lock would allow concurrent database writers.

## Decision

NexCut uses top.atomx.nexcut, application-data folder NexCut and Host root ~/.nexcut.
Development uses NexCut Dev and ~/.nexcut-dev. Set identity/Chromium paths before
requestSingleInstanceLock, then prepareStorage only if this product owns the lock.
Explicit PI_DESKTOP_DATA_DIR/--user-data-dir contracts remain deliberate overrides.
No automatic copying/adoption of upstream PI-Desktop profiles, databases, credentials
or storage pointers. Legacy shared data remains untouched for a separately
confirmed migration, not guessed as safe ownership.

## Consequences

PI-Desktop and NexCut can run concurrently with separate storage/locks. Duplicate
NexCut launches still focus the existing NexCut window. Existing upstream data is
preserved but is not automatically shown in the newly independent NexCut profile;
users may need to sign in. Internal .3 installer must be qualified through its
real default launch, not only test overrides. No protocol or database schema change.

## Alternatives

Disable singleton/quit PI-Desktop: rejected for writer safety. Keep shared database
while changing only bundle ID: rejected for hidden storage contamination. Silent
legacy migration: rejected because the source profile may be actively owned.
