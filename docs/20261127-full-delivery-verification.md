# Full NexCut source/API delivery verification

## Scope and protected sources

The user explicitly authorized committing/pushing the complete task change chain,
production deployment and installer generation. Dedicated release worktrees use
`release/nexcut-20261127`; source worktrees/running profile remain protected.
Inputs were SHA256-snapshotted (265 desktop, 69 engine, 33 backend paths); later
engine quality/performance changes were reconciled without losing managed
code/data separation. User media, model caches, accounts and credentials are excluded.
No unrequested main merge, tag, public Release or forced client update is performed.

## Delivered repositories

- Engine `Ivor-L/auto-edit-lab`: `1d3e9df359a0389f52818053689e728d0921118d`
  plus documentation whitespace normalization `a957ccb`.
  Final isolated suite: 212 discovered, 206 passed, 6 conditional external/installed
  checks skipped. Changed Python AST and complete base-to-head diff check pass.
- Backend `Ivor-L/NexSkill`: runtime source
  `2210ea52b5bf6fb8e3f939df177f2f0e665a6dba`, followed by rollout evidence `493f3de`.
  Sanitized offline gates: 952 passed, 7 native PostgreSQL conditional skips, no failures.
  Exact server candidate: 451 API regression passes, two native-case skips, one native
  recommendation-concurrency pass and separate migration/write-read/roundtrip pass.
- Desktop `Ivor-L/autoedit-studio`: this candidate includes all creator/runtime/
  calendar/transcription/model-choice fixes and new development-mode sibling-key regression.
  Final source commit is recorded by Git delivery after the gates below.

## Desktop gate execution

Configured Biome lint (150 files), style tokens, desktop TypeScript, Electron Vite
main/preload/renderer build, architecture, agent-policy sync and docs pass. Existing
renderer chunks over 500 kB remain warnings. Exact installed binaries are used because
provisioned pnpm links share the existing host environment; no reinstall is needed.

Full desktop `node --test --test-concurrency=1 test/*.test.mjs` from apps/desktop:
5556 discovered, 5534 initially passed, 17 failed, 5 conditional process checks skipped.
The failed fixtures/contracts were individually reproduced and minimally corrected:
Work terminology, Scheduled moved to Settings, NexCut native branding, mandatory engine
resource inventory, trusted engine-font CSP, ARIA attribute order, preserve-route selection,
engine startup dependency, SSR window/i18n/font edges, read-only quote POST classification,
and bounded keyboard-focus/pagination fault-injection races. No production security,
permission/model selection or business assertion was weakened to obtain a pass.

The final combined failure-set/related creator regression passed **69/69**, zero skips or failures. All 17 failures from the full run are covered by this recovery run; it is not misreported as a second full-suite run.
Earlier component/CDP evidence remains in sibling-key/M1/M2 documents; final failures
also include real decoded video, remote tool restrictions and keyboard fallback actions.
EN/zh 1280/390 dark/light evidence comes from isolated Electron fixtures, not user chats.
A first run from the repository root was stopped when cwd-sensitive tests failed;
only the correct apps/desktop full run is quoted above. Logs remain in session scratch.

## Production outcome

API-only deployment verified at `2026-11-27T16:28:05Z` (November 28 00:28 CST):
`nexskill-api:nexcut-full-20261127-r1`, image
`sha256:877d1c6907a93d68d43d3389ec8ba35c3d3cdcb86eb7ac3156e201012af4b059`.
Alembic is `20261127localasr`; old collection schedules default to server mode.

Health/readiness/OpenAPI 200; new unauthenticated quote/transcription routes 401.
All 544 old routes remain, 553 total. API healthy/restart0, 18 runtime file hashes
match; environment/command/mounts/healthcheck/restart/three networks preserved.
37 other containers retained IDs/images. Recommendation-only worker remains enabled;
legacy combined/calendar workers remain off. No paid request or account schedule was made.
Only missing configured creator-resolution price was inserted (2 credits/request).

Server-private backup: 545442667 bytes; catalog and full pg_restore read passed;
SHA256 `1e948c4d079bfa0c52c61d0b45b801bbd10da8a91c921817511609c9896bf2ad`.
Evidence/private runtime remain `/root/nexcut-full-release-20261127-r1/`; never publish
or download customer backup or credentials. Rollback is API image only using the
private rollback.runtime.json; retain new schema/data and accepted-task recovery,
never restore an old ledger or replay uncertain work. No final switch rollback needed.

## Installer outcome — blocked, no fake artifact

Actual beforePack invocation fails as intended: installation requires a staged native
`resources/nexcut-engine` bundle. No usable DMG/ZIP installer was generated or published.
The existing developer venvs contain absolute links, not a qualified relocatable Python/
ASR/Jianying/Hypit distribution. Fixed model weights and standalone ffmpeg exist, but
materialized signed-off model/runtime/notices inventory is absent; full editing still
requires install-root asset/package wiring. No Developer ID Application identity exists.
Ad-hoc local signing does not cure missing runtime functionality or redistribution notices.

Do not bypass beforePack, embed user config/assets, silently download models on first
launch, upload ad-hoc latest.yml, or claim an unpacked developer build is an installer.
Native Windows/Linux/Intel runtime preparation and signing are also not qualified.
This is a genuine remaining delivery blocker, separate from successful source/API work.
