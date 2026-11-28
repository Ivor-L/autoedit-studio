# Two-preset motion integration into the Qwen internal installer

## Goal and scope

Integrate the owner's Claude-authored finance/default and serif motion updates
into the delivered Qwen standalone candidate without replacing source workspaces,
accounts, jobs, media or model/thinking choices. Base commits: desktop e79b996,
engine d4dcf95. Inputs are frozen with per-file SHA-256 in session scratch; the
original primary workspaces remain untouched. This is an internal/private arm64
installer iteration, not a public release or automatic production deployment.

## Alternatives and compatibility

1. Copy the entire primary engine tree: rejected. It contains old runtime/ASR
assumptions, user data and unrelated uncommitted material and would discard
installed-path, single-submit, bytecode and consent fixes.
2. File-scoped three-way integration from frozen source inputs onto the verified
Qwen code: selected. Resolve true overlaps using prior captured inputs, preserve
trusted code/data separation and -I -B subprocesses. Update materialized current
@lab/scenes in BOTH engine resources and portable Node runtime before hashing.

No API/schema migration or provider change is required. Preserve the existing
cloud director component-capability handshake and legacy fallback. Backend
reported catalog v3/worker support is existing state, not authorization to replace
production. No paid LLM/ASR/image request is needed for deterministic acceptance.

## Milestones

1. Freeze source inputs and create isolated desktop/engine worktrees from delivered
heads; document exact added/removed effect IDs and source responsibilities.
2. Integrate components/activation, preset parameters, compilation/material
resolution, caption fitting, effect catalog and component handshake. Preserve
Qwen pricing/consent/recovery and installed helper/runtime invariants. Add tests.
3. Run full isolated engine regression, component contract/render tests and
representative finance/serif synthetic media plans. Verify >80 new effect variants
compile/render as applicable, caption bounds, overlay placement and draft output.
4. Build internal version 0.23.1-qwen.2. Stage reviewed fonts/procedural audio and
project-owned preview resources only. No reference source media, personal plans,
provider secrets, local accounts or ASR models. Reuse qualified native toolchain.
5. Native nested ad-hoc signing -> recompute full inventory -> seal outer app.
Mount/check DMG, extract/start ZIP in spaced path + isolated HOME/PATH/profile,
verify versions/Host/update-disabled policy, render/export and unchanged signature.
Commit validated changes and publish task branches/PRs only when authorized.

## Risks and mitigations

- Concurrent Claude edits: consume frozen inputs, compare source hashes at end,
report any late changes instead of silently copying them.
- Overlapping compiler/job fixes: never overwrite current Qwen code wholesale;
assert cloud ASR files, account fences and installed-path policies remain intact.
- Existing profiles have copies of old built-ins: qualify compatible built-in
resource routing without overwriting custom user files or replacing profiles.
- Catalog v3 contains new modes on existing components: verify handshake/fallback
contracts, not only component name registration.
- Source-reported test failures: reproduce in isolated provisioned runtime and
resolve concrete integration defects; do not label them unrelated without proof.
- Signing changes native bytes: inventory only after nested signing; actual runtime
execution must not add bytecode/cache files under the app.
- Third-party distribution rights: keep all prior notices/internal restrictions;
no license claims for reference footage. Previous approved procedural audio and
unchanged Adobe SIL OFL fonts remain the package inputs.

## Rollback

Keep previous Qwen .1 installer and its branches. Roll back by replacing only a
normally-quit application bundle; keep all profiles, source worktrees, paid task
identities and server holds. No database restore or automatic task replay.

## Acceptance

Finance contains 73 effects (38 added, purple chest removed); serif contains 62
effects (42 added) and documented one-line caption parameters. Both preset paths
render from the actual installed runtime; old components still render, Qwen
consent/recovery tests pass, native inventory/signature is unchanged after use,
and the new installer visibly reports .2 without a public update feed. Exact
commands/results, skipped gates, artifact hashes and source branches are recorded.

## Tech Debt

Prior engine primary docs mix local experiments and release behavior. This task
imports only bounded owner motion changes, not production/reference directories.
Original primary files remain uncommitted owner inputs and are never cleaned.

## Parent integrated qualification

All80 actual component browser programs passed seven-frame execution; both
12-second synthetic preset films and Jianying drafts passed from staged and
signed installed runtime. Old .1 profile reads73/62 with custom/override bytes
preserved. One concrete Papers/native-caption overlap finding was fixed and
retested, not deferred. Final engine262/258pass/4skip; desktop84/83pass/1skip.
Native inventory10495 remains unchanged after render/draft; App .2 Host healthy,
updates disabled, normal quit. Backend/production and source primary untouched.
Final installer hashes/mount/extract/startup evidence is in desktop verification.
