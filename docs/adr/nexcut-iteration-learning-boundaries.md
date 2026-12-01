# ADR: NexCut iteration learning and private media boundaries

## Status

Accepted for this source candidate (2026-12-01); live qualification pending.

## Context

Interactive writing needs local original samples and user-chosen models. Calendar jobs
must continue without the App. Learning needs reversible, explicit promotion and recording
ASR must not become a generic private-engine capability exposed to the renderer.

## Alternatives

1. Upload the complete style directory and use server writing everywhere: rejected for
   unnecessary private-file disclosure, weak local-agent continuity and visual/prose mixing.
2. Move calendar execution into renderer timers: rejected because closing the App loses
   scheduled production and renderer must not own provider credentials/authoritative jobs.
3. Keep existing owners and add bounded snapshots/commands: selected. Main retains its
   existing NexCut JSON/file responsibility (not SQLite), Agent runtime executes inference,
   backend owns durable cloud phases and calendar, engine owns immutable media/ASR tasks.

## Decision

Use additive discriminated IPC for local learning and bounded sample snapshots, explicit
DNA adoption/version rollback, and user-confirmed four-field calendar uploads. Owned vs
AI provenance and observed vs kept remain separate. Persist admissions before inference;
uncertain receipts are observed, never automatically replayed. Reuse configured billing
per actual paid stage and account/profile ownership fencing at asynchronous boundaries.

Independent recording routes require a Main-only managed-engine owner capability with
an exact route/method allowlist. No arbitrary headers/filesystem paths enter renderer
contracts. Notifications use existing typed ID targets and durable unread state.

## Consequences and rollback

No frozen process topology, SQLite ownership, generic Agent permission or Plugin SDK
contract changes. Old clients omit new optional fields and use default profile semantics.
Local files are additive and preserved if older UI ignores them; keep backups before
manually downgrading DNA files. Disable new worker gates before backend rollback; populated
nondefault scopes require explicit archive/export before schema downgrade. Reverting the
source/UI must not delete user corpus, Works, receipts, holds or profile revisions.

Offline tests validate owner/route/persistence/idempotency boundaries. Live paid quality,
PostgreSQL concurrency, OS permission behavior and schema review remain release gates.


## P2.4 direct preference clarification
Version choice is an observation of the actual chosen/rejected text pair, not evidence of
an authored edit or a generalized style rule. Prefer additive `record-pick` and optional
bounded `pickSignals` in the existing style file over running a model or fabricating a
`propose-adjustment` rule. Final inference remains behind the explicit final snapshot.
Old files omit the new collection; older UI ignores it without deleting corpus or rules.
Record before applying the selected body and validate the echoed pair; retries reuse the
same deterministic ID, while mismatched payloads fail closed. Existing asynchronous queue,
atomic writes and trusted-frame IPC ownership remain unchanged.
