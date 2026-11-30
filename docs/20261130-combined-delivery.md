# Combined internal 6 delivery — 2026-11-30

## Goal and scope

Combine committed changes from three user sessions in independent release branches.
Do not copy unfinished source, merge main or implicitly deploy the production API.
One internal macOS arm64 installer: NexCut-0.23.1-internal.6-arm64.dmg and matching
ZIP. The installer filename does not name the transcription provider. Internal
source protocol version remains unchanged by this packaging-only naming choice.
Preserve profiles, media/tasks, paid identities, user model choice and locale.

## Frozen inputs

- Desktop creator correction: 0a608c6ae517963b521971aa48adea739c0631ce.
- Desktop asset tabs: 0122fade567a4d457c04e046c03d0ef9915e36a5.
- Engine terminal-failed edit retry: 96e107f3b197f787ec867fbcd86ae6a548110d15.
- Engine director billing: 7076501186288c665e5cfbf7215daa766a5ee95b.
- Backend director billing: f86f52652ab70736e57f4c6ab13553a750920650, on existing
  deployed zero-suffix fix 0e1be4788307c434cf0940df823de88ce7b7a20c.

Prior MG/serif/runtime/startup delivery is the stacked committed baseline. All three
integration branches use release/nexcut-combined-20261130. No source task worktree
is deleted while its commits remain unmerged remotely.

## Steps and acceptance

1. Verify clean task commits; merge in independent worktrees, retain both document
   additions in index conflicts. No executable-code conflict occurred.
2. Integrated renderer static/build plus real desktop/narrow Electron/CDP; full
   isolated engine and API-to-actual-engine billing contract regression.
3. Copy the qualified installed runtime; overlay only six reviewed engine Python
   files; recompute complete inventory. Preserve all native runtime/components.
4. Nested signatures, inventory, outer seal; verify mounted DMG and extracted ZIP,
   actual source hashes and no unlisted resources/private profiles.
5. User-authorized idle/normal quit, App backup, replace and restart; personally
   approved macOS prompts only. App/Host/managed-engine health and actual UI checks.
6. Commit/push integration branches, draft PRs only. No main merge, tag or updater.

## Verification before packaging

- Creator regression 108/108; final selection rerun 24/24. Integrated asset/factory/
  navigation/all-five-preview user paths 4/4, including real decode and CDP captures.
- Desktop Biome, lint/typecheck, renderer/main and offline Host builds passed.
- Integrated engine: 295 discovered, 286 passed, nine optional/environment skips,
  zero failures/errors. Fake account/provider, scratch HOME/TMPDIR, external denial.
- API billing/gateway/edit-plan + actual integrated engine contract: 33 passed;
  SQLite and fake suppliers, no new provider/debit/refund. Synthetic short JWT test
  keys emit warnings; no production credentials/config are used.
- One bounded ASR read-only review found no concrete send/account/crash blocker.
- Historical whole-working-tree guards are replaced only for intentionally changed
  modules with AST equality of frozen ASR/preexisting job functions. Protected
  source/queue modules and isolated-child checks remain.

## Rollout boundary, risks and rollback

Director billing needs its new backend endpoint. Production currently returns 404;
engine compatibility reports incomplete/pending, never zero/free. This task merges
and tests API source but does not deploy it or claim corrected historical totals.
No schema/pricing migration, supplemental charge or refund is performed.

Only a fresh explicit edit production may select a new attempt after exact GET
confirms the previous failure. Same-production/unknown/sending/uncertain recovery
retains original operation/task/hold GET-only. Old failures/refunds/media persist.
No paid generation is submitted for packaging acceptance; users initiate paid work.

Rollback App/source only, never user databases/holds/materials. Keep prior App backup.
Internal ad-hoc arm64 remains unnotarized; Hypit internal restrictions and disabled
updater remain. Native Windows lock/production PG concurrent settlement are not
claimed by these macOS/SQLite checks. Packaging/install checks are recorded after
execution, not assumed from source tests.
