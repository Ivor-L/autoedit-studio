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


## Final package and default-install acceptance

- Final neutral filenames: NexCut-0.23.1-internal.6-arm64.dmg and matching ZIP.
  DMG 611600302 bytes, SHA256
  5c6d0d8a6a238955b34f9b8351b79e0b9b12ae8f0158efe530708230b76f3e0d.
  ZIP 532285119 bytes, SHA256
  132bb342cee6cb8bf6f5db03dc63816a7dda489b56f3a9ad9e89c9784b611e19.
- Final installed build includes the integration-owned Agent runtime bundle; an
  initial pack warning about absent dist-bundle was corrected by building it in
  this worktree and repacking before signing. No incomplete first pack was shipped.
- All six engine source hashes match integrated engine 162ef6f. The 10496-file
  inventory differs only in those six Python paths from qualified .5 resources.
  181 existing engine native signatures retained/verified; 24 other native files,
  eight framework/helper bundles and outer App ad-hoc seal passed strict/deep checks.
- DMG checksum verified; mounted App and extracted ZIP each independently passed
  version/signature/full inventory checks. Exact signed packaged code passed 27/27
  production-ASR retry and director billing tests with scratch data/fake services;
  post-test inventory remained valid, no paid/live request or original media replay.
- User-authorized idle check, normal App/Host/engine quit, .5 backup at
  Desktop/nexcut-backups/20261130-combined/NexCut-0.23.1-internal.5.app, and .6 install
  completed. User personally approved the Desktop-folder prompt. App/Host internal
  version 0.23.1-qwen.6, protocol 11 healthy, managed engine ready, zh-CN system locale
  and seven configured models retained. Provider naming is absent from filenames;
  the internal source version was not changed solely for packaging.
- Installed actual UI: no edit dot/result popup/save-to-Work/spend rows/standing
  submit notes; two real cached opening posters loaded and preview decoded 540x960,
  no Console errors. Four works and bottom composer remain, no add-work tile. All
  four asset tabs switch with normal weight/flat inactive border/shared capsule.
  Existing radar keyword delete is visible; real follow config was not mutated.
- Normal second quit/reopen removed the debug port. Exactly one default NexCut main,
  Host and managed engine remain with no data override. PI-Desktop remains running.
  DB inodes 29915498 and 22030284 preserved; existing 15 tasks retained, no new task
  created by acceptance. User task deletions before the update were not restored.
- Combined backend ASR/consent/billing/gateway/edit-plan and actual-engine contract
  expanded regression: 219 passed. No API deployment: old production director
  receipt route still returns 404, and installed summaries expose incomplete/pending
  rather than inventing a corrected full cost. That rollout remains outstanding.

## Remote validation status at delivery

Desktop draft PR 17 initially passed docs/base/Rust/mac-independent and Windows
checks, while JS remained running and Trusted extensions E2E failed. Exact job log
identified a missing PNG loader in scripts/e2e-transcript-anchor-repair.mjs reached
from the transcript-render chain, not a creator runtime failure. The integration
branch adds only the missing test-loader configuration and reruns the real anchor
E2E; remote rerun remains pending rather than claimed green. Engine/backend drafts
have no reported remote checks; local counts above are the executed evidence.

Drafts: desktop Ivor-L/autoedit-studio#17; engine Ivor-L/auto-edit-lab#8; backend
Ivor-L/NexSkill#17. No main merge, tag, updater upload or production deployment.
