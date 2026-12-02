# NexCut December iteration implementation plan

## Goal and scope
Implement the approved 2026-12-01 iteration design (M0–M3), including the retained v2 primary flow. The authoritative design remains in the separate design worktree at `docs/20261201-nexcut-iteration-design.md`. Preserve all other worktrees and uncommitted work. No production migration, deployment, paid-provider test, push, tag or merge is authorized by this implementation request.

## Frozen baselines and isolation
Branch in all three repositories: `feat/nexcut-iteration-complete-20261201`.
- Desktop: current origin/main `5d951ca`, fast-forward to committed iteration `cbb22d4` (combined baseline plus local script checker).
- Backend: current github/main `2dd461e`, fast-forward to combined `203cb6c`.
- Engine: current origin/main `029381b`, fast-forward to combined `a807ae4`.
Paths: `~/Desktop/nexcut-worktrees/{desktop,backend,engine}/20261201-iteration-complete`.
Other ongoing work at `20261201-iteration` and primary checkouts is not an implementation dependency.

## Minimal research and decisions
1. Profiles: compare replacing shared Xiaoyi configuration with independent profiles versus additive profile storage plus compatibility adapters. Choose additive storage: old clients and the default profile retain current shared configuration; additional profiles never mutate shared Xiaoyi rows. Validate owner isolation, default upgrade and switching with DB/API tests.
2. Breakdown: compare renderer-owned orchestration versus durable backend jobs. Choose backend-owned stage state with configured-credit idempotency; cloud stages survive app closure. Local Whisper remains explicitly dependent on the desktop. Never infer content from a title alone.
3. Writing: compare cloud multi-call generation versus local agent plus deterministic validation. Follow approved local-agent flow for interactive writing; retain a single-version checked server path for calendar automation. Reuse bundled licensed skills without edits.
4. Persistence: extend existing project/style contracts additively; preserve unknown/legacy fields. Authoritative local filesystem writes remain in the existing main-process adapter; renderer performs no direct filesystem/SQLite access.
5. Analytics: compare LLM-only scores versus deterministic compatible cohorts plus optional paid interpretation. Choose median/P75 cohorts, null-preserving metrics and explicit sample thresholds. No automatic publishing or platform login.
Compatibility: Electron/React/TypeScript desktop, FastAPI/SQLAlchemy/Alembic backend and existing Python engine; no changes to Content Factory Web Prisma/Supabase schema or n8n contracts.
Defaults: five profiles maximum with no separate profile fee, underscore feature keys, existing server calendar production, user-confirmed learning changes only.

## Milestones
- M0: script-check integration, full step workspace and docked chat, structured topic editing, one-button local-agent writing, own recorded-video intake, cover/publish workspace, server script alignment.
- M1: profile migration/CRUD/selection, stage context, isolation across recommendations/calendar/projects/collection, three-step onboarding and separately quoted optional enhancement.
- M2: unified topic board and origin deduplication, durable staged breakdown and configured credits, shared breakdown inspector, reference modes and propagation, style corpus/adjustments/versioning/edit-ratio feedback and confirmed incremental redistillation.
- M3: publish records, manual/public/screenshot metrics, compatible snapshots/cohorts, six review outcomes, actionable experiments, profile weekly reports and memory confirmation.
- Integration: focused user-path/contract tests, desktop lint/typecheck/build, backend/engine offline regressions, schema upgrade/downgrade, isolated browser/CDP desktop/mobile checks with screenshots and console evidence.

## Acceptance and evidence
Track each milestone as implemented, offline-verified, or requiring authorized live validation; do not equate source presence with acceptance. Test ownership and profile boundaries, old-data upgrade, duplicate actions, cancellation/restart, 402 short-circuit, no duplicate billing, unavailable content, generation retries, corpus provenance, null metrics and sample thresholds. Record exact commands, candidate SHAs and evidence paths. Paid multi-model blind evaluation from design §6.6 and human schema review remain explicit release gates if not authorized/performed.

## Risks and rollback
Additive migrations require human review before production and must support downgrade without deleting existing user data. Retain old shared rows/default mapping. New features fail closed on auth/credits and preserve completed stages. Roll back feature commits in reverse milestone order; revert application code before downgrading schema. Retain old DNA until explicit adoption and keep prior versions for rollback. No generated installer is required for source completion; if one is built, use scratch and remove intermediates immediately.

## Tech Debt
- Prior iteration has uncommitted overlapping M0 UI changes: preserve them; only consume committed baselines.
- Desktop instruction drift: root AGENTS requires commits only when explicitly asked, while global policy requests local incremental commits. Follow the closest root instruction; do not silently push, merge or claim local commits.
- Legacy direction/automation uniqueness and shared Xiaoyi configuration need compatibility coverage rather than destructive replacement.

## Progress
- Baselines inspected and isolated; source design fully read.
- M0–M3 source integration implemented with dedicated desktop/backend/engine regressions.
- One final bounded review found three concrete provenance/revision defects; all fixed and retested.
- Retained style/radar/IME/EditOptions coverage restored rather than deleting still-valid scenarios.
- Safe smart-edit board mapping completed and verified; lint, whole-desktop types and full JS/docs build passed.
- All M0–M3 source work is implemented. Live §6.6/provider/PostgreSQL/release gates and two unchanged generic Host smoke failures remain explicitly open, not implementation stubs.
- See `20261201-iteration-verification.md` for per-section acceptance, evidence and live gates.
