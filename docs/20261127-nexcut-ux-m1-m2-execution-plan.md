# NexCut UX M1 / M2 execution plan

## Goal and confirmed overrides

Implement M1, validate it, then implement M2 from `20261127-nexcut-ux-overhaul-plan.md`.
The user's explicit correction supersedes every proposal to hide model selection:
**keep the model picker visible, interactive and user-owned in both ordinary chat and Work discussion. Never silently substitute a selected model.**
Use Works / Work in English and 作品 in Chinese. Hide only NexCut developer-facing mode/permission controls, without changing effective permissions or approvals. Save to Work is an explicit click, never automatic persistence, generation or billing.

## Protected baseline

Dedicated candidate: `feat/nexcut-ux-m1-m2`, based on main `5d951ca5ff07f3d3148a62b8b515368336d18748`.
206 current modified/untracked source inputs were snapshotted with SHA256 hashes before importing into the candidate. The original runtime worktree, engine, profile, chats, databases and credentials remain untouched.
Reuse provisioned dependencies/runtime by links; no dependency installation, real paid generation, production deployment, commit or push is included.

## Scope and milestones

### M1 — creator shell and truthful feedback

- Rename content-facing Project to Work, reference collection to Find inspiration, presenter stage to Presenter / 口播. Keep code IDs, DTOs, storage and pi catalog project labels unchanged.
- NexCut-only flat recent conversations without workspace headers/badges. Preserve local/remote/native identities and existing session selection semantics; do not migrate historical workspaces.
- Derive readable first-prompt titles after stripping path references; display New conversation while unnamed.
- Keep model/reasoning picker; hide only operating/permission controls. No runtime permission/default changes.
- Shared error presentation with a concise localized message, an available safe action and collapsed original details. No automatic retry of mutations.
- Draft scripts must not be shown as running. Replace unexplained progress marks with readable stage state.
- Move generic scheduled navigation into Settings without disabling existing schedules.
- Gate: unit/component/user-path tests, lint/types/build, EN + zh desktop/narrow CDP screenshots, model selection preservation and no console errors.

### M2 — intentional Work handoff

- Inspect existing ProjectAgent session/revision integration and reuse it. New discussions inherit the user's actual selected chat model; existing discussions keep their persisted binding. Explicit model changes remain available.
- Completed script/media cards offer explicit save/open Work actions with source identity deduplication; never auto-create or charge. Avoid a second persistence owner.
- Reuse one edit option component/default/serializer on smart edit, Work and conversation confirmation surfaces.
- Task outcome observation is app-owned, not Agent polling. Deduplicate completion/failure notifications and navigate only to the originating Work/task; preserve account/lifecycle isolation and native notification preferences.
- Display estimates from current configured-credit quote contracts. Do not hardcode prices, add a billing owner or treat an estimate as paid consent. If a required backend quote is absent, add the minimal compatible read-only contract in a separate candidate.
- Gate: service/contract/race tests plus relevant integration and EN/zh desktop/narrow CDP evidence. No real paid task.

M2 starts only after the M1 gate passes. M3 page redesign and section 10 input classification are excluded.

## Alternatives and compatibility

1. Rewrite the shell and persistence around a new Work entity: rejected because it risks historical data, permissions and duplicate ownership.
2. Brand-gated presentation and existing factory/session/notification/credit services: selected; additive local metadata only if required, existing DTO names and storage version remain stable.

The app is Electron/React with a Rust host, Python editing engine and FastAPI backend; Next.js/Prisma changes are not needed. Existing IPC/media security and configured-credit charging remain authoritative. Uncertain M2 contracts are checked by read-only source inspection and isolated mocked POCs before implementation.

## Risks and rollback

- Concurrent source edits: compare candidate inputs against the immutable manifest; never copy candidate over the source wholesale.
- Model drift: test explicit selection against competing recent/default bindings, reopen, send and account/session races.
- Duplicate saves/notifications/submissions: stable source identities, single-flight admission and lifecycle guards; retries never imply a new paid authorization.
- Presentation rollback: return to the previous runtime code through normal Quit/start. Do not restore databases, delete Work data or reset a ledger.

## Acceptance record

M1 passed: 89/89 relevant tests, lint/style/types/build/architecture/docs/diff checks and isolated EN/zh 1280/390 CDP. See [M1 verification](20261127-nexcut-ux-m1-verification.md). M2 passed the 212-test combined gate and static/build checks; see [M2 verification](20261127-nexcut-ux-m2-verification.md). No production or paid task was triggered.

## Tech Debt

The original UX proposal still contains Chinese historical design discussion. Its model-hiding proposal is superseded by this confirmed override. Existing delivery docs contain legacy unconditional commit/local-main language; root AGENTS.md takes precedence (commit only on request, no local-main integration for validation).
