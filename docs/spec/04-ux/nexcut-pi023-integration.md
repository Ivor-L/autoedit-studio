# NexCut PI 0.23 integration contract

## Product invariants

The PI 0.23 sidebar and modal Settings frame retain NexCut branding, editing,
presets, materials, enabled plugin panels and the creator draft home. Sidebar
New task has one entry and respects sidebar-module visibility. Editing entries
and plugin panels use the host sidebar-primary-item/sidebar-primary-label grid:
32px rows, matching icon and text columns, with no nested horizontal inset.
Settings overlays the current editing page without replacing its route or
navigation history. Escape closes it and restores focus; Tab stays in the modal.
New task and the brand return to draft home without persisting an empty local
session or losing pending Plans. Remote sessions retain their remote creation
path. Editing routes keep the work panel hidden.

Legacy application/data identity is unchanged. No confirmed NexCut release feed
exists, so product update delivery is disabled; upstream installer feeds must
not be packaged or used. The independent editing engine is not modified here.

## E2E-NEXCUT-pi023-navigation

Render the production Sidebar, SettingsDialog and app store in isolated Electron.
Visit editing, presets and materials; open Settings, close with Escape, and
assert route preservation, focus restoration and Tab containment. Open New task
and the brand, and assert draft focus with no empty session. Hide New task via
sidebar modules; editing routes remain reachable. Measure the icon/text columns
and 32px row height for all product, host and enabled plugin navigation entries.
The geometry test must fail when the editing group adds a nested horizontal
inset. External IPC is controlled; no model or editing job is dispatched.

Coverage: apps/desktop/test/nexcut-navigation-user-path.test.mjs,
apps/desktop/test/nexcut-navigation.test.mjs, and the existing sidebar/settings
and updater tests. Fixture: scripts/e2e/nexcut-navigation.tsx.

## Candidate status

This is an uncommitted isolated candidate based on NexCut 5266e0d and official
95df2e0, not an installed release. Build, typecheck, lint, 111 targeted Desktop
tests, 23 prompt/mode tests and 1332 Host tests passed (one Host test ignored).
The full-window renderer-to-engine read path still needs investigation: a
materials offline notice was observed although MCP and independent HTTP reads
succeeded. No paid provider, real job or production migration was tested.
Native packaging/signing, full JS tests, Clippy and historical-data migration
remain unverified; cargo fmt could not run because rustfmt is not installed.
