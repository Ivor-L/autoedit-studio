# Creator UI correction plan — 2026-12-01

## Goal and user-approved scope
Correct actual installed-screen usability, not only spacing: standalone Profiles destination;
compact Works board without search/type/archive filters or library video intake; editor-first
Work script page with compact visible header/steps and accessible discussion/actions.
No backend, billing, data migration or model selection semantics change.

## Alternatives and compatibility
1. Keep the sidebar selector and restyle it: rejected; user explicitly requested a dedicated
navigation module with asset-style cards. Reuse profileStore/editor, separate inspection/switch.
2. Add more board filters/collapsed upload: rejected by latest explicit user feedback. Remove
library controls and video intake; retain Smart edit destination and Work-level recording.
3. Editor-first layout with collapsed optional settings: selected over large full-page form.
Keep one bound Agent, inert open, consent, version/adoption and current model semantics.

React/Electron/shared primitives and token CSS remain unchanged; no dependency/schema change.

## Milestones and ownership
- Profiles/navigation: page route/types, bilingual card list/current indicator/new/edit/switch;
  existing three-step onboarding and memory/enhancement reused, inspect/edit never switch.
- Works: remove requested controls, compact title/status cards and non-overlap idea composer.
- Work editor: visible title/compact steps, readable central prose, collapsed optional settings,
  explicit primary write/next, useful discussion affordance and preserved dock lifecycle.
- Aggregate static/interaction/CDP checks, signed local App update without user-data overrides.

## Risks, rollback and acceptance
Preserve current active profile, account/session/draft/model and all saved Works. Preserve
same-branch ongoing task changes. Rollback only App/source, never restore old data or backend.
Asset/card editing and profile switch are distinct actions. No paid call during UI acceptance.

Required: en/zh light/dark desktop1280 and narrow390 screenshots; no clipped header/overflow/
footer overlap; keyboard/focus/IME; creation/edit/switch/error/stale-account paths; old relevant
workflow suites remain. Lint, desktop types, build and scoped regressions must pass before
installed App replacement. Old installed App retained; final package only, scratch intermediates
removed. No push/deploy authorized by this UI correction.

## Tech Debt
Earlier iteration UI fixtures accepted broad mocked date ranges and missed installed layout
constraints. New tests assert actual public calendar limits and geometric UI invariants.

## Source acceptance executed

- Profiles independent route/card page: real onboarding/memory/enhancement/nav and inspect/edit
  inactive-card no-switch, explicit switch, max-five/stale-owner regression passed. Complete
  application CSS is required in the fixture; early unstyled screenshots were rejected, not
  treated as visual acceptance. Final8 EN/zh light/dark1280/390 profile screenshots use the
  actual built global stylesheet and scoped page CSS (`iteration-ui-9fVatO`).
- Works:5 focused suites passed,24 measured layout cases/16 screenshots; all requested toolbar
  controls and library video intake absent, compact inline chips and non-overlay idea footer.
  `library-board-layout-o393yP`, `smart-edit-board-ui-aSXa7A`, `content-factory-ui-IbYSI2`.
- Script/editor:39 regression tests passed,20 measured variants/28 screenshots, no console
  errors;260px empty editor,840px reading cap, visible title/footer, collapsed settings,
  keyboard focus/reduced motion and preserved dock/model/adoption semantics.
  `work-workspace-ui-wGQIiC/{layout-metrics.json,console.json,gallery.html}`.
- Parent final profile/services15 passed; page/profile16 passed after replacing only the
  obsolete requirements-before-style DOM-order assertion with collapsed-disclosure/content
  invariants. No source/requirements preservation checks removed.
- Aggregate lint, whole-desktop types, full JS/docs build and runtime bundle passed before
  packaging. Native Host0.23.1-internal.8 built offline in cloned scratch target. Final
  installed-App checks and package checksum appended only after execution.

## Installed acceptance and local delivery

The user reiterated the broken Script screen with an installed screenshot. During actual
internal.8 screenshot inspection, the page's header was still hidden by the opaque46px shell
chrome even though DOM rectangles existed. The earlier fixture incorrectly reserved that
space in its fake chrome. This was rejected as acceptance, not explained away.

- Reproduction: change the fixture to the actual absolute `.main-titlebar` and assert the
  Work title/back/discussion below its bottom. It failed on the uncorrected page
  (`ui-header-repro.log`). Fix: Work reserves `--ds-toolbar-height` itself. No global shell,
  billing, model, session or persistence behavior changes.
- Regression:33 related tests passed, including20 measured workspace variants and28
  screenshots, real disclosure keyboard input, dock resize/model/adoption safety and both
  locales/themes at1280/390. Final evidence: `work-workspace-ui-fLcFN1`,
  `ui-header-regression.log`. These overlap previous suites; do not sum them as unique tests.
- Final lint, whole-desktop typecheck and desktop build passed:
  `ui-header-{lint,types,build}.log`. Prior full JS/docs/runtime build remains recorded above.
- Actual installed1470×871 app: profiles independent navigation, one styled current card,
  old picker absent; Works33 cards/three columns without toolbar or video intake; Script
  header top46/bottom106, footer bottom871,840px sheet, settings initially collapsed and
  expansion/collapse/back functional. Full screenshots were visually inspected after the
  fix; runtime exceptions/visible alerts empty, no horizontal overflow. Evidence:
  `ui8-installed-acceptance.json`, `ui8-installed-{profiles,works,script,script-settings}.png`.
- Installed `/Applications/NexCut.app` version `0.23.1-internal.8`, bundle
  `top.atomx.nexcut`. Host protocol11, managed engine ready, account still logged in.
  No paid task submitted. Existing data `/Users/Admin/.nexcut` retained: six Works/six scripts,
  original SQLite inode29915498/462848bytes. No data move, restore or rewrite.
- Debug instance quit normally. Normal launch clears inherited development overrides and
  uses `--pi-managed-storage` only. Port9347 closed, engine health ready/protocol1, running
  signature deep/strict valid; no Python bytecode in the signed engine bundle.
- Previous installed internal.7 retained at
  `~/Desktop/nexcut-backups/20261201-iteration/NexCut-0.23.1-internal.7.app`.
- Final local archive:
  `apps/desktop/release/iteration-internal/NexCut-0.23.1-internal.8-arm64.zip`,532587822bytes.
  SHA256 `81fee0c8b554ad57c27104d98ecdf78abe16564af4b50a3afbd15f68081825d6`.
  ZIP integrity, extracted version/signature and10497-file engine inventory passed. Native
  unpack metadata/hashes checked for13 files when packing. ASAR header SHA256:
  `5c8cd7e4e423d0e93d0698e8c914fcf7f6e377b21196e35ffed66853e2147ff9`.
- This is an authorized macOS arm64 local ad-hoc build, not a notarized public release.
  No Windows/Linux, live paid quality or generic Host-smoke qualification is claimed.
  Source remains in `feat/nexcut-iteration-complete-20261201`, uncommitted per repository
  commit-only-on-request policy; no push/PR/merge/public updater release.


## Follow-up simplification requested after internal.8

### Goal and scope
The latest explicit user feedback supersedes earlier board/manual-action/wizard/discussion
requirements. Factory excludes standalone Smart edit tasks and type badges; whole-card
navigation and actual stage tags replace start/complete/archive and manual drag status.
AI discussion is open on Work entry; the existing shell top-right panel toggle is the only
visibility control. Delete belongs to the left content header, which is compact and does not
span the discussion. Topic entry starts with one sentence. Profile cards open read-only detail; explicit create/edit uses a compact four-step guided
form with convenient choices, not an operational-control dump.

### Local reference and alternatives
Read-only reference: `/Users/Admin/Desktop/软件开发/Easel-main/web/frontend/src/components/`
`OnboardingWizard.tsx` and `ProfilePage.tsx`, plus project README. Easel separates identity,
style/audience and boundaries, makes homepage optional, and preserves inspect-vs-switch.
Do not copy its automatic paid enhancement or raw markdown implementation.
1. Hide the existing giant form under one disclosure: rejected; still exposes operational
   settings that the user explicitly removed. Use a small set of meaningful profile fields in guided steps,
   platform/tone/goal choices and optional homepages instead. Preserve all omitted wire fields.
2. Replace typed profile/topic models with one unstructured text blob: rejected; loses
   provenance/context, breaks backend compatibility and existing saved values.
3. Keep structured storage and condense its presentation: selected. Topic sentence is the
   only required starting input; optional angle/context/evidence remains accessible without
   requiring all fields. Profile name/direction required, other creator preferences optional.

### Ownership and milestones
Board: exclude engine-only tasks, remove type labels/manual status controls, whole-card
keyboard/pointer open, automatic status-derived columns/stage labels, source dedup/scope.
Profiles: card-click read-only detail, explicit prefilled guided edit; four compact steps for
basics, optional homepages, intent, preferences/boundaries. Keep explicit switch and existing
fields/data/revision/owner safety. The user clarified guided point-selection after rejecting
the parent's mistaken one-screen interpretation.
Parent Work: default-open inert shared discussion, compact left header/delete, one-sentence
topic-first view, actual local workspace admission, retained model/consent/version safety.
Aggregate regression/static/build/CDP and authorized local App replacement follow.

### Risks, rollback and acceptance
No schema, billing or backend deployment. Never clear hidden automation/defaults/memory/source
values on profile save. Never auto-submit a model prompt on Work entry or create tasks just by
opening cards. Historical archived records remain preserved; manual completion flags no longer
drive displayed automatic production status. Scope/account changes continue to fail closed.
Test standalone Smart edit absence without breaking Smart edit destination; whole-card Enter/
Space and pointer; every production stage and failures; one-sentence topic continuation and
optional data round-trip; compact profile create/update/cancel/invalid/stale/no-switch; actual
shell chrome, default discussion and only shell toggle; en/zh light/dark1280/390 no clipping.
Local App-only rollback, previous App backup retained, user data untouched. Public release,
paid live quality evaluation, commit/push/PR and production changes are outside this follow-up.


### Floating-input follow-up
The user further clarified that the idea input floats above the cards, without a full-width
bottom plate/divider or pointer-focus black outline. Use transparent pointer-pass-through
positioning, measure composer height for scroll-tail clearance, and a subtle keyboard-only
focus cue. Preserve input classification, IME, Enter/Shift+Enter, submission/error guards.


### Input/output plates follow-up
The user requests explicit outcomes for topic as for presenter/editing: two content columns,
form and output, both on shared Panel surfaces; actions below the relevant form rather than
fixed at viewport bottom. Adopt this pattern for topic/script/presenter/edit/cover. Stack when
content width is insufficient beside discussion. Topic output shows only current saved topic,
angle/outline/known facts; empty/incomplete is not fabricated. No additional tutorial paragraphs.
Keep quotes/explicit consent/errors and actual output/source provenance. This supersedes the
previous persistent Work footer acceptance. Geometry checks now prove actions in the form's
normal flow and reachable via scroll, not fixed at viewport bottom.

Final clarification: topic input is one sentence ONLY, no collapsed extended form. Agent or
explicit selected breakdown supplies topic output. User further requests no extra explanatory
copy; remove page/wizard hints, retaining labels/errors/paid consent. Previous optional-topic
form and fixed-footer acceptance is historical, superseded by this final instruction.


## Final internal.9 follow-up acceptance

### Final observable contract
- Factory excludes standalone Smart edit jobs; six existing owned Works appear with whole-card
  detail navigation. Actual-stage badges are the bottom card row. No type labels, manual
  start/complete/archive controls or drag-to-change-status.
- Work uses compact46px left title/back/delete, default-open discussion and only the existing
  shell toggle. Topic input is exactly one sentence, with Agent or chosen-breakdown output;
  no extended input form. Topic/script/presenter/edit/cover use input and output Panels, with
  actions in normal form flow. No repeated completion badge on topic output.
- Chat has no visible discussion title. Icon quick actions sit directly above Composer and
  follow the current stage: topic→angle; script→natural speech/review; presenter/edit→none;
  cover→cover text; publish→titles/opening. No duplicate Write shortcut and no implicit send.
- Profiles cards open read-only detail, Edit explicitly opens four guided steps with convenient
  platform/stage/goal/format/tone choices. Omitted values/provenance survive save. No duplicate
  per-step heading or tutorial copy. Account-stage choices fit their labels (installed156px
  versus602px form), not a full-width strip.
- Idea input floats without full-width bottom plate/divider or pointer outline; measured
  scroll-tail reserve and keyboard-only focus cue. Credits sit below and left-aligned to name.
  Completed steps use neutral gray surface, dark check and stronger text, explicitly no green.

### Executed final checks
-63 scoped core/ownership/provenance/state tests passed: `ui9-final-regressions.log`.
-7 end-to-end component/user-path suites passed after full aggregate build:
  `ui9-final-ui.log`. Final additional presentation changes independently rerun:
  `ui9-final-polish-tests.log`13passed, `ui9-context-tests.log`15passed,
  `ui9-neutral-tests-green.log`1passed. These overlap; do not sum unique test counts.
- Aggregate lint, whole-desktop types, full JS/docs build and Agent bundle passed:
  `ui9-final-{lint,types,build,runtime}.log`. Subsequent final renderer changes passed
  lint/types/desktop build in `ui9-{final-polish,context,neutral}-*.log`.
- Full application CSS and scoped styles; en/zh light/dark1280/390 with console/real network
  zero. Final profile72cases: `compact-profile-ui-I5Jfhe`; board16screenshots/24layouts:
  `library-board-layout-CWs2en`; final neutral Work: `work-workspace-ui-SdUzCO`; Agent
  lifecycle/approval: `project-agent-ui-ThszSz`; sidebar/calendar: `iteration-feedback-ui-ZtMUNr`.
- Actual installed App: `ui9-installed-acceptance.json`, screenshots `ui9-installed-*.png`.
  One profile, six Factory cards, zero standalone edits/manual controls, one topic field,
  real Composer default open, static actions inside input Panel, no overflow/visible alerts/
  runtime exceptions. Profile detail has zero inputs; wizard four steps/eight platform choices.
  `ui9-installed-polish.json` records all six stage action sets, bottom badge, no repeat title/
  completion badge, credits alignment. `ui9-neutral-installed-check.json` confirms completed
  background `rgb(249,249,249)`, text weight600 and check icon. No paid task submitted.
- Main prepares a fixed plain-directory Documents/NexCut/创作空间 only when no existing local
  workspace exists. Trusted-frame IPC and symlink/stale/navigation/remote-scope guards passed.
  Opening a Work creates/selects only its scoped local session, never a model prompt.

### Installed artifact and preserved data
`/Applications/NexCut.app` version `0.23.1-internal.9`, bundle `top.atomx.nexcut`; Host protocol11,
managed engine ready/protocol1. Correct data root `/Users/Admin/.nexcut`; six Works/six scripts,
SQLite inode29915498/462848bytes preserved. Previous internal.8 App backup retained at
`~/Desktop/nexcut-backups/20261201-iteration/NexCut-0.23.1-internal.8.app`.
Final normal launch uses `--pi-managed-storage` only, development overrides cleared and
port9347 closed. Deep/strict ad-hoc signature valid after run,10497engine files verified,
zero pyc. Archive ZIP integrity and extracted version/signature/inventory passed;13native
unpack metadata and payload hashes equal installed App.

Archive: `apps/desktop/release/iteration-internal/NexCut-0.23.1-internal.9-arm64.zip`,532526190bytes.
SHA256 `92d3739fc9419e956eb608ceed4990c94d128ef32a32266b475a7e45779ada82`.
ASAR header SHA256 `26b171844fc821f7088966f864da9854536e3e049acf4877f977df220a179976`.
Superseded local internal.8ZIP and own staging/native/extraction intermediates removed after
verification; old installed-App backups and final evidence remain.

### Observed separate lifecycle defect
A real intermittent shutdown/startup stall occurred during installed follow-up. Main sampled
blocked in synchronous file open; Host RPC/normal AppleEvent quit timed out. Exact cause was
not established and no lifecycle fix is claimed. Samples retained as `ui9-{main,host}-stall.sample.txt`.
User explicitly authorized forced exit; only the current NexCut main and its exact current
children were terminated, never historical independent processes. Recovery retained account,
Works and data; final normal launch and engine/signature checks passed. A later normal quit
also stalled, so the authorized force-exit recovery was used to remove the debug instance.
This shutdown reliability issue remains; it must not be described as fixed by UI styling.
No backend deployment, dependency install, paid model evaluation, public release, commit,
push, PR or merge was performed in this UI follow-up. Desktop/engine source stays uncommitted
under repository policy; backend production report remains its only uncommitted file.


## UI regression correction after ordered fixes
The user observed two confirmed reversions in installed internal.10. P2.1 rendered seven
structured topic fields plus source/reference controls, and P2.12 reconnected independent
editing tasks/type filters to Inspiration. These contradicted the already accepted final
simplification above. This is integration requirement drift, not an old binary rollback.

Restore creator-only Inspiration with no independent job reader/type filter, and one-sentence
Work topic input without an advanced disclosure. Preserve all typed topic/reference/evidence,
script/history, own-Work edit completion and independent Smart edit destination. No schema,
backend, pricing or data deletion. Regression must fail on b1203cd for mixed-board/expanded
input behavior, then pass on actual public components and installed UI. Run targeted tests
and affected renderer/types only; no new full suite, multires matrix or lifecycle loop.
