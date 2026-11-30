# Quiet smart-edit outcomes and latest failure diagnosis

## Goal and scope

Remove smart-edit navigation unread dots, sidebar-triggered result dialogs and
native generated-result notifications. Preserve authoritative status updates,
existing jobs/log/error detail, account fencing, model selections and non-edit
presenter/calendar/automation notices. No task replay, paid request or data deletion.

## Root causes

Creator observer persists active-to-terminal edit notices. Navigation unread state
remains until the exact result is acknowledged; clicking smart edit opens the
result-list modal instead of simply navigating. New edit completions also invoke
the native notification path. Retained old test notices therefore keep the dot.

The latest failed job job-20261129-234053-5db4 uses the owner's original video bytes
and computes the same ASR identity as the 28 Nov failed/refunded operation. It reads
that terminal failed receipt immediately, never invoking a new transcription,
roughcut/director/render. Server GET and charge state confirm original failure,
finished phase/audio deletion and refunded 2-credit hold. This is failure-cache reuse,
not a fresh provider/renderer failure and not evidence that the backend fix failed.
Do not delete/reset old ledger, silently remux source or automatically resubmit.
A future explicit failed-ASR retry needs fresh consent/identity while unknown stays
GET-only; that paid retry behavior is not part of this requested diagnosis.

## Alternatives and selected implementation

Reject marking all notices read/deleting history (changes data and reappears for
new jobs), globally disabling notices (unrelated behavior), or stopping observation
(hides current task state). Suppress only edit-kind terminal announcement, filter
legacy edit notices out of attention projections and remove edit-nav dialog/dot
wiring. Retain all stored history and typed exact-result routes. Other notice
kinds remain unchanged, including account/generation/dedupe/persistence fences.

## Steps and acceptance

1. Red regression for silent edit success/failure with current status retained;
   historical unread edit data does not display a dot/modal, clicks navigate.
2. Minimal observer/unread/nav change; preserve other outcome tests and mocks.
3. Real isolated Electron/CDP interaction, desktop/narrow view, no console errors,
   no new paid requests; latest failed job details remain accessible.
4. Lint/typecheck/build/docs/relevant regression, internal .5 rebuild/sign/normal
   installation after idle/quit, preserve .4 and user data. Commit branch/PR only,
   no main merge/tag/public release. Verify exact current-source/runtime resources.

## Risks and rollback

Persisted edit notice history is retained and intentionally not reactivated by UI.
Snapshots still update done/failed so no false success is introduced. Rollback
source/App only; never restore/delete user DB/media/tasks/ASR holds. Ad-hoc internal
macOSarm64 remains unnotarized; macOS may require user-approved Desktop access.
No backend/engine/schema/billing change and no auto retry of the failed user task.


## Executed verification and internal .5 delivery

- Old implementation failed the new edit completion/failure and historical-dot
  regressions. The focused set passed 18 tests after correction. The expanded
  focused set passed 69/69 without skips, including real creator M2/shell CDP
  user paths at 1280/390 widths in EN/zh, consent, model ownership, locale,
  bootstrap and singleton checks. The separate real Electron navigation path
  also passed with two retained legacy edit notice records.
- Updated the historical M2 fixture that still required a linked edit native
  notification; it now asserts silent completion and no unread attention while
  preserving the exact-task inspection, explicit submit and quote-race sequence.
- Browser CDP at desktop 1280 and narrow 820 confirmed zero smart-edit dots and
  dialogs, no horizontal overflow and no Console errors after supplying the
  disposable fixture favicon. These are navigation fixtures, not paid generation.
- Workspace TypeScript, Biome, desktop lint/typecheck, renderer/main build,
  agent bundle, locked/offline release Host build, architecture/policy/version
  guards, docs (575 pages at initial execution) and diff checks passed.
- .5 is assembled with the .4 engine unchanged byte-for-byte: all 10495 files,
  manifest and 181 existing engine native signatures remain identical/valid.
  Signed 24 other native files and eight framework/helper bundles, then sealed
  and deep/strict verified the App. Both mounted DMG and extracted ZIP separately
  passed version/signature/full engine inventory checks before installation.
- After user approval and a fresh idle check, .4 App/Host/engine quit normally.
  The old App is retained at Desktop/nexcut-backups/20261130-edit-notices/
  NexCut-0.23.1-qwen.4.app. Installed .5 App/Host protocol 11 health passed after
  the user personally approved the macOS Desktop-folder prompt. Managed engine
  ready, zh-CN auto locale and seven configured models were retained.
- On the installed default profile, Smart edit had no dot/result popup, and
  the exact latest failed task opened its retained asr_failed details and run
  log. No new task was submitted; 15 existing tasks remain, latest task credits
  are zero. Both DB inodes remained 29915498 (NexCut) and 22030284 (PI-Desktop).
- A second normal quit/reopen removed the temporary debug port. One default
  NexCut main/Host/managed engine remains, with no data-directory override;
  PI-Desktop remains separate and running. No backend/engine/schema deployment,
  failed-ASR retry, ledger reset, new consent or paid generation was performed.

Internal macOS arm64 artifacts (ad-hoc, not notarized):

- DMG: 615473825 bytes, SHA256
  6d0ebf8b03f09fbac2df3553e0a8f7914688e0e2503d9654a7cef27e73f34331
- ZIP: 532281364 bytes, SHA256
  b5b17f6f86d901ce0b8eb4d254d3da59df76f6668d3452c70fc60a912ec85011

## Additional requested thumbnail diagnosis (not repaired in .5)

Installed-app Console recorded legacy hook-blur.jpg and hook-tear.jpg 404s.
EditOptions.tsx HookTile hardcodes /files/library/effects/hook-<mode>.jpg/.mp4
instead of reading the authoritative /api/effects image/video URLs. The portable
bundle/profile has no legacy effect-media files; its licensed preview media is
already installed under library/cloud/media/<hash>. The five Hook entries from
the existing effects API return valid cached JPEG/video URLs, including blur,
tear, frame, circle and spot. Both poster and hover video use the obsolete
hardcoded paths, so all five opening tiles can fail (in shared Smart edit/Work/
conversation options); rendering component selection is not affected.

The installed engine does not implement HEAD (501), so diagnosis uses bounded
GET with Range rather than interpreting HEAD as an asset failure. Read-only GETs
verify all five current JPEG and MP4 URLs serve bytes, while the legacy paths
are absent/rejected. This is a renderer path-integration defect, not missing
provider downloads, a billing failure or an ASR failure. No user media/cache was
modified to mask it. Recommended bounded repair: consume existing effects API
URLs in the shared options, preserve hook selections, and use an honest glyph
when preview media is absent. Do not synthesize cloud hashes or copy files into
user data. That repair is not included in the installed .5 notification-only
package; the user requested investigation of this additional issue.
