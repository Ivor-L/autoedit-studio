# Minimal calendar editor and visual avatar selection

## Goal and scope
Remove the highlighted redundant calendar heading/subtitle/worker notice/footer timezone
copy. Remove date/time/timezone/platform/notes/locked and lead/budget/requirement inputs
from CalendarEditor, along with repetitive default safety explanations. Keep title, a
compact date context, automatic-generation switch and optional avatar/language/duration.
Use picture/name avatar cards. No backend/pricing/dependency/schema change or paid test.
Preserve unrelated dirty runtime worktree changes; no commit/push/deployment.

## Alternatives and compatibility / investigation
1. Collapse the old long form: still leaves unnecessary configuration. Rejected.
2. Render only essential controls; preserve the original input object and existing
   defaults for hidden fields, with bounded explicit quote confirmation. Selected.
Existing CalendarInput/recovery contracts include all fields; removing controls must not
reset old timezones, notes, locks, lead hours or budgets, and never raises historical limits.
The server still owns price; the existing conservative default caps are not a final price.
Quoted maximum, balance and automatic limits remain visible at authorization time; detailed
scope information moves into an optional confirmation disclosure. No free-save charging.

For avatar selection compare extending the dropdown with custom picture rows versus shared
SegmentedControl picture cards. Cards reuse existing React primitives and semantic roles,
avoid a global menu API change and show identity without opening another popup. Extend its
existing option contract with an optional disabled field; default callers are unchanged.
Use Avatar imageUrl/avatar fallback, an icon for missing/broken image, and disabled reasons
for video/unvoiced/imageless avatars. No new image-generation or network service.

## Milestones
1. Snapshot current files and establish baseline; add compact-editor/hidden-value tests.
2. Remove highlighted UI only, add picture selector, keep existing admission/recovery keys,
   explicit quotes, hard maximum and disabled worker behavior. Sync specs.
3. Validate both languages, selection, failure/retry/fallback, preserved hidden fields,
   cancellation/account switching, conservative limits and estimate-only denial. Run
   calendar/factory regressions, lint/type/build and CDP desktop/narrow screenshots.

## Risks / rollback / acceptance
- Never auto-enable, auto-submit, auto-price or silently broaden paid authorization.
- Hidden fields retain exact existing values; corrupt/outdated requests still fail closed.
- Current unavailable avatar remains visible/selected but cannot authorize new production.
- Opening/configuring/selecting avatars only reads data; saving manual schedules is free.
- Header still has an accessible calendar name and actions; real errors remain visible.
- Roll back only these task hunks from scratch; no unrelated reset or cross-worktree writes.
- Acceptance includes no removed fields/copy, visible loaded thumbnails/selected marker,
  disabled unsupported choices, keyboard focus, 1280/390px with no clipped controls/errors.

## Verification outcome

- Baseline compact-editor test reproduced 5 inputs instead of the intended title-only form;
  the picture-selector test failed before implementation. Both now pass.
- 31 final calendar/model/project/recovery/page/full-factory tests passed, zero failures/skips.
  Covers removed fields/copy, unchanged historical time/timezone/notes/platform/locked/lead,
  project/recommendation drag identity, image loads/selection/disabled unsupported options,
  read failure/retry, image-error fallback, exact admission/replay and estimate-only denial.
- Direct installed Biome lint (150 files), style-token checks, desktop typecheck/build and
  diff whitespace check passed. The existing large-chunk build warning remains. Root pnpm
  lint wrapper is not claimed; linked shared dependencies require direct installed checks.
- CDP English/Chinese desktop 1280px and narrow 390px covers the compact editor, quote and
  calendar. Real keyboard focus/Enter selects the photo card with loaded thumbnails;
  no overflow/captured renderer errors. Factory additionally covers both themes at
  1280/1024/390px. Browser inspection confirms removed heading, date/time inputs and
  textareas, four loaded image fixtures, selected avatar and zero console messages.
- Final artifacts in session scratch: `content-calendar-ui-2dLCCS`,
  `content-factory-ui-JUlxWT`, `calendar-simple-final-tests.log`,
  `calendar-simple-build.log`, `calendar-simple-before.log`.
- No dependency/schema/pricing/backend change, user schedule edit, worker activation,
  real model/collection/production request, commit, push, deployment or merge.

## Follow-up: horizontal actions, quiet material list and precise availability

Remove the redundant calendar refresh action, restore horizontal plan/add buttons, remove
raw-library scope prose/generic material heading, preserve search/sort/target filtering.
The layout cause is the obsolete header first-child grid rule now targeting the action row.
Remove that rule rather than stack another broad override. Retain error-only read retry and
existing polling; reads never authorize work. Tests refresh isolated external state by
remounting the actual calendar, not by relying on the removed UI action.

Read-only local investigation: GET automation reports workerAvailable=false,
legacyScheduleActive=false, config=null; radar reports serviceAvailable=true and
scheduleBillingEnabled=false. Thus unavailable automation is currently an executor gate,
not a detected legacy conflict. Its defaults collect=true/recommend=true; the current
client separately blocks legacy coexistence to avoid duplicate collection/billing. Use
precise localized copy rather than claiming recommendation/collection inherently conflict
or the whole feature is unimplemented. Preserve both gates; no backend/worker activation,
schedule pause/migration or paid request. A recommendation-only scheduler is not silently
introduced in this UI cleanup. Alternatives: lift gates in frontend (unsafe/rejected),
explain exact server gate without changing execution (selected).

Acceptance: two action buttons on one horizontal row at 1280/390px, no normal refresh,
error retry remains; no generic material heading/scope paragraph, target clear still works;
automation worker-off and legacy conflict tests retain fail-closed behavior. Run affected
calendar/factory/automation checks, static/build and CDP screenshots. Roll back only task
hunks from scratch. Preserve unrelated worktree changes and do not commit/push.

### Horizontal actions / material-list verification

- 28 distinct calendar/model/page/full-factory/phase-three tests passed; final calendar
  journey rerun after adding error-only read retry also passed. Zero failures/skips.
- Desktop 1280px and narrow 390px CDP asserts exactly two actions on the same top coordinate,
  no normal refresh, bounded right edge. Plan/add flows, explicit error retry, safe reads,
  source search/sort/filter/clear and automatic-topic worker/legacy gates remain covered.
- Direct installed Biome (150 files), style-token check, desktop typecheck/build and
  whitespace checks passed. Root pnpm wrapper is not claimed because host dependencies
  are shared via links. Existing large-chunk build warning remains.
- Browser light-theme inspection confirms same-row plan/add positions, no refresh and no
  console messages. Artifacts: `content-calendar-ui-vWP1FO`, `content-factory-ui-grfA2X`,
  `content-discovery-phase3-ui-S80I6b`; logs `factory-actions-tests.log`,
  `factory-actions-retry-tests.log`, `factory-actions-build.log` in session scratch.
- Read-only service state still identifies the actual activation blocker: automatic-topic
  executor disabled, no active legacy schedule/config. No server enablement, plan pause,
  source mutation, charge, commit, push or deployment was performed.


## Follow-up: quiet calendar event and candidate cards

Remove platform rows and the redundant Planned/Scheduled badge from ordinary calendar
events; mirror planned-status removal in selected-date rows. Candidate cards retain the
title only, with no My project/Recommended topic, platform or Scheduled metadata.
Compare CSS-hiding metadata (leaves hidden layout/contracts) with render-only removal
(selected). Existing underlying platform/status/source identities, calendar fields, drag
payloads, search, explicit save, production/error gates and account isolation are unchanged.
Keep generating, ready, failed, blocked and uncertain event badges because those states
are actionable. No API/schema/dependency/price/deployment changes.

Acceptance: failing candidate/grid assertions first, real calendar drag/save/move/open/
remove/search/production/recovery journey, hidden historical fields, both locales/themes
desktop/390px CDP screenshots and Console, lint/tokens/typecheck/build/diff. Restore only
follow-up hunks from scratch; preserve all unrelated dirty work. No real schedule changes,
paid calls, commit/push or deployment.

### Quiet-card verification

- Regression-first tests reproduced platform/origin/scheduled metadata in grid and
  candidates. Final 17 calendar model/project/recovery/full-user-path tests passed,
  no failures/skips. Existing hidden historical platform/time/timezone/notes values,
  source/project ids, drag/save/move/open/remove, search and capped consent remain.
- Both locales: ordinary events keep exact time/title without platform/Planned badge;
  selected-day planned rows follow suit. Candidates keep title only. Generating/ready/
  failed/blocked/uncertain event badges are explicitly asserted to remain.
- Final calendar user-path rerun verifies dark/light 1280/390px clean rendered children,
  no overflow and no renderer Console errors, with grid/candidate screenshots.
- Installed Biome lint (150 configured files), style-token check, desktop typecheck/build
  and git diff whitespace check passed. Existing >500kB chunk warning remains. No schema,
  dependency, API/pricing/worker or actual schedule changes; no model/production calls,
  commit/push or deployment. No remaining blocker.
- Artifacts in session scratch: content-calendar-ui-n7mhIv; logs
  calendar-card-cleanup-red.log, calendar-card-cleanup-tests.log,
  calendar-card-cleanup-final-ui.log and calendar-card-cleanup-build.log.


## Follow-up: drag rescheduling/cancellation and editor footer

Remove the sidebar Add project form; keep the existing top Add a topic action. Existing
entry drag to another date reschedules through revision-checked update, preserving all
hidden fields and disabling old automatic authorization for explicit review. Drop an
owned, movable entry outside the date grid inside this document cancels only its schedule
through the existing revision-checked delete. Never cancel on dragleave/dragend alone,
Escape, dropping in a date grid, foreign payloads, source-candidate drags, text fields or
dialogs. Compare dragend-coordinate deletion (ambiguous OS/Escape cancellation, rejected)
with explicit outside drop handling (selected). Only active own entry drags enable the
non-date drop target and a temporary cancellation cue. Failed requests retain the card;
double drops coalesce, generating/uncertain/active-run entries cannot move or cancel.

Reorganize CalendarEditor footer: destructive red text on the left, close/save on the
right; keep second-click confirmation, busy/uncertain gates and original project/artifacts.
Move raw production timestamp to readable localized optional details; compact project
and explicit generation actions remain in their own section. Hide ordinary planned badge
from date context. No API/schema/dependency/price/worker change or production mutation.

Regression-first: no sidebar create form, footer destructive placement, drag into dates
versus outside drop, Escape/no dragend deletion, same-day/foreign/busy/active-run guards,
revision failure retains original, exact source/project preservation and account/unmount
fencing. Verify CDP native drag, pointer/keyboard footer, dates/timezones, both themes
1280/390px screenshot/Console and calendar recovery/admission tests, lint/type/build/diff.
Rollback only follow-up snapshot hunks, preserve unrelated changes, no commit/push/deploy.

### Drag / footer verification

- Regression-first reproduced the duplicate sidebar form and cancellation outside the
  footer. Final calendar model (11), project (4), recovery (2), and full UI journey (1)
  passed: 18 tests, zero failures/skips. The 17 non-UI tests were rerun independently to
  obtain a complete summary after a previous combined command timed out.
- The isolated UI journey passed separately after that timeout. Real CDP native drag
  moves an entry to another day and then cancels it outside the grid. Assertions cover
  server rejection retaining the original date/card, exact expectedRevision, duplicate
  drop coalescing, project/source retention, Escape/dragend/same-day/foreign no-ops and
  generating/active-run guards. Three drag account/unmount/late-response scenarios and
  three existing lifecycle/recovery scenarios also passed within the UI test.
- English/Chinese screenshots at 1280/390px; dark/light footer and quiet-card evidence.
  Footer uses transparent red error-token text, separated actions and visible keyboard
  focus; Enter arms second confirmation. Production details format the original time in
  its timezone. Candidate search remains and the duplicate sidebar form is absent.
  The UI runner captured no Console errors; browser fixture replay also returned 16
  scenarios, no real network, correct footer/time and no duplicate form.
- Direct installed Biome lint (150 files), style-token check, desktop typecheck and
  git diff whitespace check passed. Desktop build completed in 1m44s with only the existing
  >500kB chunk warning. The root pnpm lint wrapper is not claimed because dependencies are
  shared via links; no reinstall or lockfile change. No source changed after this build.
- Final evidence in session scratch: content-calendar-ui-ZUM4DG,
  calendar-drag-cancel-final-ui.log, calendar-drag-date-final-regression.log,
  calendar-drag-date-final-static.log, calendar-drag-cancel-final-build.log and
  calendar-drag-date-gallery.html. Earlier failed/interrupted runs are not claimed green.
- No backend/API/schema/price/worker change, real schedule/source mutation, production,
  collection/model call, commit, push, tag, merge, package release or deployment. This is
  local uncommitted worktree verification, not a PR/release integration candidate.
