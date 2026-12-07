# NexCut production deployment and runtime integration investigation

## Objective and scope

Deploy the merged NexSkill backend while preserving production-only behavior, user data, current configuration and unrelated services. Diagnose the separate editing-service lifecycle and excessive creator-tool discovery. Implement bounded, reproducible routing and recovery fixes without triggering paid tasks.

Desktop base: `5d951ca5ff07f3d3148a62b8b515368336d18748`.
Backend base: `2dd461e1e29ddbf1078e9d1b47ecd022136c92ff`.
Dedicated request worktrees are `nexcut-runtime-integration-20261126` and `nexcut-production-20261126`; the previously launched application worktree and all source worktrees remain untouched.

## Research and decisions

### Production deployment

A full repository Docker/Compose rebuild is simpler but unsafe: the production runbook documents source drift in `main.py`, independent worker images, configuration only present in private runtime definitions, and unrelated co-hosted services. Prefer a guarded additive candidate based on the actually running API image, preserving its runtime contract and applying reviewed changes only. Compare live files against the merged source and historical base; reconcile divergent files explicitly, rather than replacing them blindly.

Before a switch: confirm live image, free disk, in-flight work, migration revision and current service definitions; take and verify a private database backup; validate the exact candidate offline and against an isolated PostgreSQL instance; retain current-image rollback definitions. Apply only the intended additive migration chain after examining current state. Keep calendar/discovery automatic authorization defaults off; do not seed or change prices without verifying existing configuration. No production task generation is part of acceptance.

### Editing integration

Confirmed source issues: Desktop connects to a separately started Python engine, production CSP rejects renderer-to-loopback requests, initial-offline MCP discovery is not retried automatically, and the smart-edit Retry control disappears when jobs recover before presets. A Main-owned supervisor plus bounded IPC is the recommended complete integration; a per-user installed companion service is the alternative. Both require validated single-instance/state ownership before any recovery. Blind spawn is unsafe because the current engine recovers jobs before binding its port.

This bounded repair retains strict CSP and permissions, fixes the Retry dead end, and records the remaining lifecycle work rather than claiming that a prompt or page change implements engine packaging/supervision. A supervisor/IPC architecture change must be separately agreed and verified; do not weaken CSP or kill an external engine.

### Agent discovery

Option A (chosen): fix exact stable skill references, executable-name discovery instructions, creator feature/navigation boundaries, local-style versus cloud-script routing, current-price confirmation and offline guidance. This preserves lazy tool activation and custom system prompts.
Option B: additionally activate a small read-only allowlist after loading the skill. This saves one first-use discovery step but introduces product-specific runtime coupling and declaration overhead; not necessary to fix the proven instruction defects.

Compatibility: ordinary creator sessions only; native imported Pi sessions, custom SYSTEM.md, provider compatibility flags, mode checks, plugin permissions and Host approvals remain unchanged. UI-only calendar/direction operations are not advertised as callable conversational tools. Pricing remains server-configured, never an instruction-level fixed amount.

## Milestones

1. Complete production access/preflight and independent read-only investigations.
2. Prepare and validate a drift-preserving API candidate, verified backup, additive PostgreSQL migration and rollback definitions; switch only the API and verify public health/readiness/auth boundaries and unchanged unrelated containers.
3. Repair creator routing/skill documentation and smart-edit error recovery with deterministic no-provider tests. Update the relevant specs and E2E scenarios.
4. Run lint, style, types, relevant tests, build and controlled desktop/narrow CDP user paths as applicable. Update local NexCut only after checks; preserve the original profile and data.
5. Record actual deployment/candidate versions, verification, skipped checks and remaining architecture work. Never equate offline tests with paid-provider quality.

## Risks and rollback

Production source/schema drift, inadequate disk space and active accepted work can block switching until resolved. Never reset jobs, blindly retry unknown provider submissions, restore an old ledger snapshot, or run a local worker against production. Preserve encryption keys without printing/copying them into Git. Roll back only changed code/runtime configuration; additive tables can remain if old code is compatible. If accepted new tasks exist, retain the compatible recovery executor.

Instruction changes may become stale; tests must bind persona references to actual manifest skill IDs and assert unavailable/UI-only boundaries. Retry only performs safe GET reloads, never replays an edit submission. Roll back the bounded desktop changes by reverting them; no data migration is needed.

## Acceptance

- Exact production image/runtime, backup and migration evidence are recorded; API health/readiness and unauthorized new-route checks pass, unrelated services are unchanged, and rollback is usable.
- Exact creator skill ID loads through the existing Skill contract; tool names are discovered rather than guessed; current app features and limitations are described without fabricated APIs, hardcoded prices or unnecessary source/private-state exploration.
- With jobs already recovered but presets still failed, Retry remains visible and reloads both safe reads; no job is submitted by recovery.
- Existing local data/profile and source worktrees remain intact; no real paid model, presenter, image or edit task is created for testing.

## Tech Debt

- Independent engine distribution and mutable data root need a versioned ownership/protocol contract before integrated supervision.
- Initial-offline MCP tools need lifecycle-safe rediscovery and active-session catalog refresh, not only plugin reload.
- Production renderer transport needs a bounded IPC/protocol design rather than broad CSP exemptions.
- Cloud director availability is separate from API health; deploy-time worker checks are required until admission exposes readiness.
