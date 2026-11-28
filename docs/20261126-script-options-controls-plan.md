# Clear script options, focus and collection controls

## Goal and scope
Fix nested composer focus decoration, make AI script generation a candidate-selection
flow rather than a blank editable document, strengthen collection-platform multi-select
and distinguish existing source collection schedules from scheduled AI topic curation.
Preserve all existing worktree changes/data/paid request ownership. No commit/push,
worker activation, real collection or generation. Current worktree is explicitly authorized.

## Alternatives / compatibility
1. Relabel the existing AI textarea: does not resolve the two-mode ambiguity.
2. AI settings -> candidate cards -> explicit selection, manual mode -> editable body:
   selected. Existing ScriptDraft.body remains the chosen content; no persistence schema
   or API change. Restored AI drafts are shown as selected candidates. Regeneration never
   overwrites the chosen script; only selection updates the body. Existing quote/idempotency
   and source/topicBrief precedence stay intact. Use shared UI controls and token CSS.

Composer keeps the shared Textarea with a scoped no-inner-ring override; the container
provides one focus-visible affordance. Platform selector keeps shared CheckboxGroup,
adds checkmarks and explicit selected border/fill, no multi-selection behavior change.

## Collection research / POC
Existing radar schedules support manual/daily/weekly source collection. The newer
server coordinator also schedules recommendations/notices and excludes concurrent legacy
collection. Current local status reports scheduleBillingEnabled=false and
workerAvailable=false, so UI schedule selection is not proof the server executes it.
Rename the newer entry to Automatic topics (自动选题), explain extra AI stage and use
source collection settings for collection-only intent. Never migrate/pause/enable users'
existing schedules or silently activate a deployment worker. No new paid feature/price.

## Milestones
1. Record current control/API contracts and save pre-change snapshots.
2. Implement own/AI render separation, explicit candidates and preserved selected draft;
   fix focus decoration and multi-select; clarify coordinator naming and purpose.
3. Add real sequence tests: generate -> multiple results -> explicit select -> regenerate
   preserves selection -> manual edit -> restore; double-click/error handling; focused
   composer and platform toggle persistence; desktop/390px CDP and console checks.
4. Run lint equivalents, desktop typecheck/build and affected regressions.

## Risks / rollback / acceptance
- Existing text/modes cannot be lost or auto-replaced; chosen text survives remount.
- Candidates may be transient but selected draft is persisted using existing store.
- Double clicks cannot submit duplicate paid jobs, existing pending keys stay authoritative.
- Scope CSS to content composer/platforms, do not change shared controls globally.
- No editable body in AI mode, candidates show selected state clearly and feed presenter.
- One composer focus border, explicit platform selection, no server opt-in side effects.
- Roll back only task hunks; preserve unrelated runtime and earlier UI changes.


## Verification outcome

- 58 final page/cloud/flow/store/schedule/automation/loading tests passed plus the
  complete real-component factory journey: 59 distinct tests, zero failures/skips.
- Factory journey covers AI mode without body input, 2 candidates, no implicit selection,
  explicit select/persist/presenter script, regeneration and failure preserve selected
  script, manual editing, duplicate-click admission, topicBrief/source precedence.
- CDP verifies one outer composer focus border (no inner shadow/border), platform
  selected fill/check opacity, aria-pressed toggle and preserved saves. Screenshots at
  1280/1024/390px, no horizontal overflow or captured renderer console errors.
- Visual inspection exposed inherited single-column fixed grid height causing vertical
  step overlap. Natural-height responsive tracks fixed it; final CDP explicitly asserts
  candidate containment and non-overlap with next step at 1024px/390px. Retest passed.
- Final direct Biome lint (150 files), style-token check, desktop typecheck and build
  passed. Existing chunk-size warning remains; no dependencies/schema/prices changed.
- Artifacts in session scratch: `content-factory-ui-nz3TFc` (script-options, focus and
  platform selection screenshots), `content-discovery-phase3-ui-xJefxi`,
  `content-factory-loading-ui-8UCaCi` and script-options-* logs.
- Current read-only local status reports radar scheduleBillingEnabled=false and newer
  workerAvailable=false. UI does not guarantee daily execution from stored schedule
  alone; no server worker activation, schedule migration, pause, paid run, commit/push.
- Newer automation entry is now Automatic topics (自动选题) and explains its additional
  AI recommendation/notification phase vs collection-only settings. Existing data and
  runtime/business flow changes remain untouched.

## Follow-up: visible, consistent selection

Confirmed baseline: workspace tabs use a raised surface on a similarly tinted track;
local script/edit selectors also use low-contrast fills. Two alternatives were compared:
change all Settings segments globally, or opt the NexCut selectors into one shared style.
Use the latter to preserve unrelated Settings. No architecture/schema/API/paid changes.

1. Reuse SegmentedControl for hand-written text-only selectors and apply one opt-in
   contrast class across factory navigation, library filters, script mode/count, calendar,
   radar kind/platforms, avatar type, asset navigation and edit/preset option groups.
2. Use primary-text fill, page-background ink and normal-weight selected labels; unselected
   stays transparent. Keep hover distinct, keyboard focus separate, disabled explicit.
3. Verify real click/keyboard state transitions and computed colors in light/dark themes,
   CDP screenshots at 1280/1024/390px, existing business regressions and static/build checks.

Risk: local selector overrides can dilute the shared treatment, so test computed styles,
not source strings. Rollback only follow-up hunks. No real network, paid calls, plan changes,
worker activation, commits or publishing. Existing request worktree remains authorized.

### Follow-up verification

- Shared contrast paint covers workspace/asset tabs, topic filters, script mode/count,
  calendar month/week, radar kind/platforms, avatar type, preset filters and edit options.
- Real selection probe covers clicks, ARIA state, exact token fill/ink and normal-weight text;
  CDP covers keyboard activation and separate focus at 1280/1024/390px in both themes.
- Screenshot inspection found the isolated fixture inheriting a 450px chat-column floor.
  Its local min-width is now zero; the final probe verifies genuine 390px route layout
  and checks selection-group bounds as well as document overflow. Production shell rules
  are unchanged. Screenshots wait for final selected colors, not transition midpoints.
- Direct Biome lint (150 files), style-token checks, desktop typecheck/build passed;
  existing build chunk warning remains. Root pnpm lint is not used because shared linked
  dependencies prevent its normal wrapper; the installed checks ran directly.
- Final related regressions: 26 tests passed, plus the complete factory/selection journey
  (27 distinct tests, zero failures/skips); `selection-final-regression.log` records the run.
- Final factory journey/selection/CDP artifacts: `content-factory-ui-iQ341F`;
  logs `selection-route-width-ui.log`, `selection-final-build.log` in session scratch.
- Existing business state/defaults/navigation and platform checkmarks are preserved.
  No dependency, schema, pricing, worker or real-account mutation; no commit/push.

### Follow-up: normal-weight selection labels

Selected and unselected NexCut text-option labels now share `--font-weight-normal`;
selection uses contrasting fill/ink only, without extra boldness. Exact computed-weight
assertions passed for light/dark at 1280/1024/390px, including click, keyboard focus and
activation; no captured console errors. Direct Biome/style-token checks, desktop
typecheck/build and diff whitespace checks passed. Existing build chunk warning only.
Artifacts: `content-factory-ui-lMZHUy`; logs: `selection-weight-ui.log` and
`selection-weight-build.log` in session scratch. No commit, push or paid action.

## Follow-up: light upload surface and full-column edit choices

The upload badge inherits a glass radial gradient/inset shadow in light theme; output/music
selectors lose grid display to the shared settings-segment rule and shrink to content.
Compare globally changing the glass badge (would change the approved dark surface) with a
light-theme-only token override (selected). Use a flat pale surface/subtle rim, no inset
shadow, same solid glyph ink at both gradient stops. Keep the dark declarations unchanged.

Restore full-width equal-column grid through specific shared-segment selectors: output
three columns and music two. Keep values, defaults, state, ARIA and generation unchanged.
No dependencies/schema/new paid capability. Screenshot/check computed styles and equal
item widths at 1280/390px in dark/light; click/keyboard and existing preview regressions.
Rollback only this follow-up's snapshot hunks. No commit, push, user data or paid calls.

### Light surface / option-width verification

- Baseline reproduced a content-width output group. Final computed-width tests subtract
  actual scrollbar space and verify full usable parent width, three/two equal item widths,
  contained labels and single-selection ARIA in dark/light at 1280/390px.
- Light badge has no background image or shadow and equal solid glyph stops; dark retains
  its existing radial gradient/inset shadow. Pointer and real CDP keyboard focus/Enter pass.
- 16 final smart-edit/page/full-factory tests passed, no skips/failures. Existing local-video
  decode/replacement/error/cleanup paths remain green; no upload or task submission.
- Direct Biome lint (150 files), style-token check, desktop typecheck/build and diff check
  passed. Normal root pnpm lint wrapper is not claimed because dependencies are shared via
  links; no dependency reinstall/lockfile change. Existing large-build-chunk warning only.
- Screenshots/console: `smart-edit-preview-Zy3wmE`, `content-factory-ui-7vILO0` in session
  scratch; logs `edit-surface-final-tests.log`, `edit-surface-build.log`, baseline
  `edit-surface-before.log`. Browser inspection confirms flat light badge, full-width
  660px groups with equal items, no console messages. No commit/push/deployment.


## Follow-up: opaque floating panels and contextual account actions

Baseline reproduced translucent panel alpha 245 in dark and a 70% white light-theme token.
Use existing opaque elevated token for dialog/account plates, leave translucency on the
backdrop via modal-veil. Alternative global token change would affect unrelated surfaces;
selected local primitive correction does not change theme token definitions.

Account card reuses shared Button: picture/name/email edits profile, Top up beside credits,
Sign out full-width below. Preserve profile/logout APIs, recharge URL and hover/click state.
No new feature/schema/price/dependency/backend operation. Roll back only follow-up hunks.
Acceptance: component journey/retry, native keyboard, rendered alpha 255 both themes,
1280/390px screenshots/bounds/console and relevant shared-modal regressions.


### Opaque account/dialog verification

- Baseline renderer tests reproduced translucent dark dialog/card alpha 245 and the
  inherited light elevated token at 70%. The final dialog and account plates measure
  alpha 255 with all ancestor opacity 1 in dark/light, desktop 1280px and narrow 390px.
- 13 final related tests passed, zero failures/skips: account user path, account/profile
  contracts, complete factory flow, calendar, automation and anchored form menus. Real
  CDP keyboard focus/Enter opens editing; avatar/name pointer activation, failed save
  retention/retry, configured top-up URL and full-width bottom logout passed.
- Installed Biome (150 files), style-token check, desktop typecheck/build and whitespace
  checks passed. Root pnpm wrapper not claimed due to shared linked dependencies; no
  dependency install/lockfile change. Existing large-build-chunk warning remains.
- Screenshot inspection confirms no background bleed and contextual actions. Browser
  console empty; isolated renderer captures no errors or overflow. Artifacts in session
  scratch: account-surface-ui-Wcqx0T, content-discovery-phase3-ui-mSDjbb,
  content-calendar-ui-52ATpH, content-factory-ui-HLEFfj, form-select-ui-ggEviY;
  logs opaque-account-baseline.log, opaque-account-final-tests.log, opaque-account-build.log.
- No real account update, payment, logout, paid task, backend change, commit or push.


## Follow-up: bounded sidebar card, useful local frames and capsule options

Confirmed baseline: sidebar and sidebar-body clip overflow, but account card uses a
300px viewport cap; prior fixture had no clip and missed it. Video readiness only checks
loadeddata at zero; a valid black opening appears successful. Local source/output/music
button overrides reduce the shared capsule radius. Keep the authorized existing task
worktree and preserve all earlier changes; no commit, push, real account action or deploy.

Alternatives: portal the account outside the sidebar versus fit its real account slot
(selected: compact width/padding/avatar, preserving hover and footer settings separation).
For video, server/native thumbnail extraction adds I/O/privacy/dependency boundaries;
bounded local decoded-frame inspection/seeking is selected. Treat only near-black frames
as candidates to skip, preserve dark/all-black valid media and never play/upload/edit it.
No persistence, IPC, configured pricing or backend changes; Electron Chromium/React
compatibility is exercised in the existing real-component fixtures.

1. Add failing regressions with real sidebar clip/slot, action hit-testing and generated
   black-opening media; preserve the existing invalid/replacement/unmount paths.
2. Fit the account card to its actual slot, compact rows, contain profile fields; use
   full-radius tokens on option tracks/items without changing widths or normal weights.
   Add bounded local seeks with cancellation, decode-error and timeout fallback.
3. Verify 240/275/360px sidebar widths, desktop/390px light/dark, keyboard and pointer,
   opacity, real media pixels, cleanup, zero paid writes, screenshots and Console.
   Run installed lint/token checks, desktop typecheck/build and relevant regressions.

Risks: clips may have long black introductions or unsupported codecs. Bounded sampling
is not scene analysis; all-black clips keep a real frame, failures keep the selected
file with unavailable status. Never fabricate cover art or silently change the source.
Rollback only this follow-up's snapshot hunks in session scratch; no global token changes.


### Sidebar / local-frame / capsule verification

- Red baselines: account 300px width inside a 184px real sidebar slot; generated black
  intro video marked ready at time 0 with zero bright pixels. Both fail before fixes.
- 28 distinct final related tests passed, no failures/skips: account + smart-edit media
  journeys, full factory journey, account/profile contracts, pages, calendar, automation
  and anchored selects. The media path covers short/black-opening/dim/all-black/corrupt
  clips, stalled seek timeout, rapid replacement/unmount and late events; no paid writes.
- Actual clipping sidebar fixture checks 240/275/360px, long names/large balances, card
  and action bounds/hit tests, profile field containment, avatar/name and native keyboard
  activation, failed save draft/retry, mock recharge/logout and alpha 255 in both themes.
- Light/dark desktop/390px CDP verifies complete capsule corners on tracks/items,
  full/equal widths, normal-weight text, single-selection and native focus/Enter. Browser
  computed controls measured 9999px radii and 400 weight; no browser console messages.
- Installed Biome (150 files), style-token check, desktop typecheck/build and diff
  whitespace check passed. Root linked-dependency wrapper not claimed; no reinstall or
  lockfile change. Existing >500kB chunk warning remains. No source-file edits/uploads,
  real account updates/payment/logout, task dispatch, backend change, commit or push.
- Final UI artifacts in session scratch: account-surface-ui-GaB4ax,
  smart-edit-preview-q3k9vk, content-factory-ui-BR8vY2, content-calendar-ui-YSG9EA,
  content-discovery-phase3-ui-CjIVoq, form-select-ui-48abRR. Logs: account-sidebar-red.log,
  smart-edit-preview-red.log, account-preview-final-ui.log, account-preview-regressions.log,
  account-preview-factory.log and account-preview-final-build.log. Sampling is bounded
  (three later positions, up to 3s; total deadline 8s), not a guarantee to find every long
  black introduction or support every codec. Unavailable preview keeps the selected file.


## Follow-up: compact script setup, separate results and quiet readiness

Confirmed baseline: fixed column stretch leaves a large empty script plate before any
result; candidates share that same plate. Shared textarea focus draws outside the field
and is clipped by zero-padding scrolling ancestors. Ready engine state is always visible.
Remove only the script chat entry, not generic chat capabilities or persisted data.

Alternatives: collapse the existing results within one tall card versus naturally sized
setup and a distinct result card below (selected). An opt-in inset textarea focus ring
is selected over altering every shared field or allowing all column overflow. Readiness
poll/callback remains active while the ready plate alone renders nothing; starting,
failure and retry remain visible. No architecture/API/schema/price/dependency change.

1. Add failing assertions for no chat entry/ready notice, distinct setup/result plates,
   no empty fill, and contained focus on requirement/manual text in both themes.
2. Render script header/settings in a natural-height plate and result candidates below;
   preserve selected draft, regeneration/failure, manual editing and idempotency.
3. Run real component journeys, strict-CSP engine retry/readiness, desktop/390px CDP
   screenshots and Console, lint/style tokens, typecheck/build and whitespace checks.

Risk/rollback: nested fixed-height column rules can still stretch settings or clip a
focus ring; verify computed geometry, not CSS text. Restore only this follow-up's hunks
from session scratch. No real generation, collection, user mutation, deploy, commit/push.
