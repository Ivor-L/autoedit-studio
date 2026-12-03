# Anchored form dropdowns

## Goal and scope
Replace OS-centered form select popups in NexCut content/asset/edit forms with the
existing themed menu behavior. Chevron has explicit 14px right inset; options align
with trigger width and open below its bottom edge, never centered on the current row.
Retain native backing control for existing value/onChange/form/test contracts and
unsupported multi-row select mode. Existing Settings compact selectors stay unchanged.
No data/host/protocol, schema, pricing, dependency, runtime or user configuration change.
Preserve unrelated existing worktree edits; authorized current worktree only, no commit/push.

## Alternatives / POC
1. CSS-only appearance:none improves chevron but cannot place macOS native popup.
2. Reuse SettingsMenuSelect + AnchoredMenu and a form-value adapter: selected. Existing
menu already owns portal, close/resize/scroll/current-check semantics. Add opt-in
strict-below placement/matching width; defaults unchanged for other menus. Extract cx
to a tiny dependency-free helper to avoid ui->menu->ui cycles. Backing select stays
hidden/non-tab-focusable; visible button is the sole accessible control.

## Milestones and invariants
1. Preserve source snapshots; document existing primitive and layout constraints.
2. Add opt-in menu sizing/placement and keyboard Home/End/typeahead/Tab handling;
   form adapter accepts existing option children, controlled/uncontrolled numeric/string
   values, disabled/fieldset states, native change events and data attributes.
3. Migrate remaining raw NexCut form dropdowns to shared Select, add accessible names.
   Force-below menus shrink/scroll within viewport; modal portals stay above scrims.
4. Unit/SSR + real Electron interaction tests, all form consumers/regressions, screenshot
   and CDP desktop/390px, arrows/Enter/Escape/outside/disabled/scroll/resize/form updates;
   validate 14px chevron inset and bottom placement, no overflow/console errors.

## Risk / rollback / acceptance
- Preserve option disabled values and existing handler event.currentTarget.value.
- No synthetic generation/paid action from selecting a value; normal form actions only.
- Avoid duplicate accessible/focusable controls; current value/check remains visible.
- Keep field height equal to inputs and preserve per-surface responsive sizing.
- Opt-in placement must not change existing composer/settings menu defaults.
- Rollback only these menu/form/task hunks; no dependency install.


## Verification outcome

- 38 distinct final targeted tests passed: 30 page/calendar/loading/direction/field-height/
  anchored-surface/remote-project tests, plus 8 form-select/phase-two/phase-three/full-factory
  tests. Additional review-history/settings/surface tests passed in the initial adjacent run;
  its old phase-two selector failure was diagnosed and replaced with visible menu selection,
  then retested successfully. No failed gate is claimed as a pass.
- Dedicated real Electron path checks controlled/uncontrolled updates, native change event
  and FormData serialization, current check, disabled option/fieldset, dynamic disable and
  re-enable, reset synchronization, label propagation, compact toolbar height, Arrow/Home/
  End/typeahead/Escape/Tab, focus return/next control, outside dismissal, modal hit-testing,
  and viewport-limited long lists. Isolated external edges only, no network or paid action.
- CDP screenshots at 1280/390px cover field/modal/long-list menus. Current actual script
  duration inspected: 14px arrow inset, menu 6px below field, matching width and no overflow.
  Console capture has no errors. Factory/phase2/automation/calendar consumer paths pass.
- One bounded review found label association and compact review toolbar issues; fixed via
  visible-first trigger, inherited Field label context and compact trigger metric, retested.
  Special/custom-child selects retain native rendering to preserve existing review content.
- Final Biome lint (150 files), style-token guard, desktop typecheck and build passed.
  Existing >500kB chunk warning remains; no dependency/lockfile/schema/host/pricing changes.
  `git diff --check` passed. No commit, push, release or real user data mutation.
- Session artifacts: `form-select-ui-fwgfIu`, `content-factory-ui-NrSwhu`,
  `content-calendar-ui-YKCrtE`, `content-discovery-phase2-ui-7JIxHt`,
  `content-discovery-phase3-ui-d5qTQo`, and dropdown-* validation logs.
