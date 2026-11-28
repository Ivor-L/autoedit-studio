# NexCut complete source delivery, production API and installer plan

## Goal and authorized scope

Commit and push every valid change in the NexCut desktop/engine/backend task chain,
deploy the compatible backend to the existing production API, and generate the native
macOS arm64 installer. User authorization is explicit. No public GitHub Release, minimum
version enforcement, unrelated service redeployment or paid provider test is implied.
Protected source worktrees remain intact. Personal media/model caches/credentials and
unrelated research outputs are not source changes and are excluded.

## Candidate inputs

Dedicated `release/nexcut-20261127` worktrees start from current remote main:
desktop `5d951ca5ff07f3d3148a62b8b515368336d18748`, engine
`029381b450c482337f88abc3a8fc652a57ac2da9`, backend
`2dd461e1e29ddbf1078e9d1b47ecd022136c92ff`. SHA256 input snapshots cover
265 desktop, 69 engine and 33 backend paths before any delivery modifications.
Later engine source edits are compared with immutable prior inputs; only newer deltas
are imported. Preserve managed code/data separation while merging quality/performance fixes.

## Milestones and gates

1. Inventory remote/source deltas, production image/schema, package resources and signing.
2. Complete source candidates, configured credits and additive migration compatibility.
   Run relevant desktop lint/types/build/architecture/docs and UI regression; engine offline
   suite with fake accounts/no external sockets; backend offline API/billing/transcription/
   automation suite plus isolated PostgreSQL migration/read-write/rollback compatibility.
3. Stage explicit reviewed source paths, scan for secrets/user data/large artifacts, commit
   with scope/reason/impact/validation and bug root cause, push three request branches.
   Use repository PR/integration gates before merging main; never force push or local-main
   intermediate integration.
4. Production: API only, currently `nexskill-api:nexcut-topics-only-20261127-r1`, schema
   `20261125calendarcaps`. Server-only private backup/runtime snapshot, incrementally build
   from live image retaining live drift, isolated candidate verification, additive migrate,
   guarded API switch preserving runtime options/networks/workers and other 37 containers.
   Verify health/readiness/OpenAPI/auth boundaries, migration and runtime hashes. No paid jobs.
5. Installer: reuse provisioned toolchains/resources, no automatic model downloads. Validate
   platform-native runtime/model/ffmpeg/licenses inventory before package; inspect installed
   layout and isolated first launch, checksum artifacts, record signed/notarized status truthfully.

## Risks, recovery and rollback

- Late source drift: unique anchors/SHA256 guards, new snapshots, never overwrite sources.
- Billing/unknown tasks: preserve idempotency/revisions/holds, observe rather than replay.
- Migration: additive tables/columns only; rollback API image, never restore production DB
  or downgrade data to hide task state. Preserve existing authorization/worker flags/prices.
- Deployment: disk headroom check, stop on failed backup/schema/service gate, retain old image
  and private runtime definition. Other services and customer data stay untouched.
- Packaging: missing relocatable runtime/model/licenses or signing is a real blocker; do not
  bypass beforePack, ship stubs, embed user data or claim a developer venv is portable.

## Acceptance and evidence

Each result must name tested candidate/commit, command/result, production image/schema,
container runtime invariants and package path/hash/signing. Commit/push/deploy/package are
reported independently; partial completion never implies a public release or installer success.

## Tech Debt

Legacy docs conflict on unconditional commit/local-main workflows: root AGENTS wins.
Provisioned pnpm bin shims may refer to older worktrees; use exact compatible installed
binaries rather than creating another environment. Existing large renderer chunks are
warnings, not new blockers. Native Windows/Linux/Intel packaging requires their own valid
runtime/model inventory and is not inferred from an arm64 build.

## Final desktop/source/API outcome

All original task inputs are represented; protected source trees are unchanged.
Full desktop baseline: 5556 discovered, 5534 passed, 17 failed, 5 conditional skips.
All 17 failing fixtures/contracts were reproduced and fixed without relaxing production
behavior; final combined recovery plus related creator tests passed 69/69. Configured
lint, style tokens, desktop types, build, architecture, agent-policy and documentation
checks pass. No high-confidence secret patterns or credential/database filenames
were found in the reviewed source set. See full-delivery-verification for exact limits.

Engine and backend release branches are pushed. Production API switched successfully
at 2026-11-27T16:28:05Z, new schema 20261127localasr, healthy/restart0, 37 other
containers unchanged. No public Release/tag/main merge. Installer generation is
blocked by missing qualified portable engine/runtime/notices and install-root wiring;
actual beforePack gate fails as designed. No incomplete installer is claimed.
