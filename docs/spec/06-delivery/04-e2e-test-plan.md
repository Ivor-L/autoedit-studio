# 04. E2E Test Plan

## 1. Goals

- Document every user-visible and protocol-visible behavior that MVP must verify.
- Provide a scenario catalog that maps to acceptance criteria (A–H) and milestones (M1–M6).
- Serve as the traceability backbone: scenario ID ↔ acceptance criterion ↔ spec.
- Define the required E2E gate for code-bearing task candidates containing the
  latest `origin/main`, before the pull request; do not merge into local `main`.
- Keep validation evidence tied to the commit the gate ran on, plus any later
  commit that changes the landed executable content.

## Scenario catalogs

Scenarios are grouped by product domain. Add a new scenario to the file
that owns its domain; keep its ID unique across all files.

| Domain | Catalog |
|---|---|
| Release, Platform, and Storage | [`e2e/release-and-platform.md`](e2e/release-and-platform.md) |
| Providers and Models | [`e2e/providers-and-models.md`](e2e/providers-and-models.md) |
| Conversation and Sessions | [`e2e/conversation.md`](e2e/conversation.md) |
| Tools, Permissions, and Workspace | [`e2e/tools-and-workspace.md`](e2e/tools-and-workspace.md) |
| Plugins and Extensions | [`e2e/plugins-and-extensions.md`](e2e/plugins-and-extensions.md) |
| Plans, Goals, Modes, and Automations | [`e2e/plans-goals-automation.md`](e2e/plans-goals-automation.md) |
| UI Shell | [`e2e/ui-shell.md`](e2e/ui-shell.md) |
| Live Sessions and Remote Control | [`e2e/live-and-remote.md`](e2e/live-and-remote.md) |

The isolated [editing-only MCP candidate](e2e/live-and-remote.md#e2e-editing-mcp-settings-and-trusted-management)
adds a six-tool editing scenario, not broader Agent/Gateway/WebUI control.

---

## 2. Non-goals

- Full UI-driven automated coverage; protocol and source-contract automation is
  active while the broader desktop suite remains planned.
- General performance / stress testing (post-MVP); bounded regression checks
  for desktop responsiveness are covered by the relevant functional scenarios.
- Native Windows/Linux release qualification (published artifacts exist; native
  qualification gaps remain documented).
- Hostile-plugin sandbox scenarios. Publisher provenance and the marketplace
  download boundary are now in scope (E2E-024R through E2E-024V); basic
  browse/install/update flows were already part of the catalog.
- Remote Gateway / browser control remains out of scope (ADR 0004 / baseline
  #20); the bounded local loopback MCP control plane is covered by E2E-220.

---

## 3. Test Pyramid

```
        ╱  E2E  ╲           — few, high-value, cross-system
       ╱ Integration ╲      — IPC/RPC contracts, host↔renderer
      ╱    Unit       ╲     — per-module, fast, isolated
```

| Level | Scope | Count target | Tooling |
|---|---|---|---|
| **Unit** | Single module, no IPC | Many | Vitest / Rust #[test] |
| **Integration** | IPC contract, host↔renderer, host↔sidecar | Moderate | Vitest + IPC mocks or live Electron |
| **E2E** | Full user journey through the desktop app | 100+ functional + US-UI visual catalog | protocol smoke + Electron probes now; Playwright later |

**Strategy**: document all E2E scenarios; add or update unit/integration tests
alongside code when change risk makes them necessary; use selective, high-value
E2E suites for every code-bearing pull request. Lower-level tests localize
correctness, while E2E validates cross-process runtime behavior; passing lower
levels does not waive the relevant E2E gate.

---

## 4. Tooling Intent

| Tool | Purpose | Status |
|---|---|---|
| **Vitest** | Unit + integration (TS side) | Active (`pnpm test`, shared package) |
| **Rust #[test]** | Host-core unit tests | Active (`cargo test -p host-core`) |
| **Protocol smoke** | Host RPC + tools + plugins headless | Active (`test:e2e`, 22 checks) |
| **Electron probes** | Boot bridge, session-list responsiveness, and crash supervision | Active (`test:e2e:boot`, `test:e2e:supervision`) |
| **Playwright** | Full UI-driven journeys | Planned (post-M5) |

> Decision: protocol smoke and Electron probes are active validation assets;
> broader desktop journeys remain scenario-specific and must be recorded as
> environment-limited when their required platform is unavailable.

---

## 5. Environment Requirements

| Requirement | Detail |
|---|---|
| Platform | macOS arm64 and Intel x64, Windows x64, and Linux x64 and arm64 release targets (D126/D285, D638 / ADR 0318) |
| Profile | Clean `~/.pi-desktop` profile (no prior config) |
| Fixtures | Sample project directory (`examples/fixtures/sample-project/`) |
| Sample plugin | `examples/plugins/hello` loaded from local path |
| Provider | At least one provider with a valid key (test account) |
| Display | Headless-capable Electron or real display |

---

## 6. Scenario Template

Each scenario is documented in this format:

```markdown
### E2E-<ID>: <title>

- **Preconditions**: what must be true before steps start
- **Steps**: ordered list of user / system actions
- **Expected**: observable outcome that proves correctness
- **Specs linked**: relevant spec file(s)
- **Acceptance criterion**: which A–H letter(s) this verifies
- **Milestone**: M1–M6 target
- **Status**: Draft | Documented | Partially automated | Automated | Passed
```

---

## E2E Main Integration Validation

Every code-bearing change must pass the E2E suites relevant to its regression
surface on a candidate that already contains the latest `origin/main`, before
the request branch is pushed and the pull request is opened. Code-bearing
changes include Renderer, Electron Main, Preload, Agent Runtime, Rust
host-core, sessions, transcripts, plans, plugins, MCP, permissions,
provider/model runtime, persistence, process lifecycle, packaging/runtime
startup, and build or CI behavior that affects application execution.
Documentation-only changes are exempt when they do not alter executable
behavior.

Run the selected suites from the request worktree after `pnpm check:pr-base`
passes. An E2E run on a branch that is behind `origin/main` is exploratory and
does not satisfy this gate. Do not merge the task into local `main` to create
the candidate.

### E2E environment reuse

Task-candidate E2E runs from the request worktree after the candidate is
prepared, but uses the host development environment already provisioned in the
primary checkout. Reuse the compatible Node/pnpm toolchain, `node_modules`,
Electron, Rust/Cargo targets, package-manager stores, build caches, and ignored
configuration by reference or link when needed.

Do not run `pnpm install`, `npm install`, or create a second dependency/runtime
environment solely for E2E. Isolate only mutable test state: temporary
profiles, data directories, sockets, ports, logs, and artifacts. Install or
rebuild dependencies only when the host environment is missing or incompatible
and record the reason. Clean CI and release runners may install from lockfiles.

Use the root `package.json` as the source of truth for executable commands.
The minimum selection is:

- Cross-cutting runtime, host, or IPC: `pnpm test:e2e`.
- Electron startup, preload, or window lifecycle: `pnpm test:e2e` and
  `pnpm test:e2e:boot`. For packaged-startup regressions, also run
  `node scripts/e2e-electron-boot.mjs <packaged-executable>` against the
  installed-layout artifact with an isolated profile.
- Session-list refresh or model capability lookup: `pnpm test:e2e` and
  `pnpm test:e2e:boot`, including the synthetic large-list responsiveness check.
- Settings/composer/plugin search theme surfaces: `pnpm build:js` followed by
  `pnpm test:e2e:theme-surfaces`.
- Composer clipboard representation and text insertion: `pnpm test:e2e:composer-paste`.
- Composer slash-menu name/description layout: `pnpm build:js` followed by
  `pnpm test:e2e:composer-autocomplete`.
- Transcript render boundaries and cross-part delegation display: `pnpm test:e2e:transcript`.
- Plan host/runtime behavior: `pnpm test:e2e` and `pnpm test:e2e:plan`.
- Plan UI behavior: `pnpm test:e2e:plan` and `pnpm test:e2e:plan-ui`.
- Host supervision, crash recovery, or restart behavior: `pnpm test:e2e` and
  `pnpm test:e2e:supervision`.
- Subagent lifecycle: `pnpm test:e2e` and `pnpm test:e2e:subagents`.
- Imported-extension dependency installation or registry-boundary changes: `pnpm test:e2e:plugin-import-deps`.
- Trusted extension or plugin-extension changes: `pnpm test:e2e:trusted-extensions`.
- Session collaboration / Session Orchestrator: `pnpm test:e2e:collaboration`.
- Completion-notice silence or the silent-turn contract (D193 / D446): `pnpm test:e2e:session-completion`.
- Changes spanning multiple surfaces use the union of the applicable suites.

`pnpm test:e2e` is the default cross-system smoke suite for host RPC, IPC,
agent execution, plugins, persistence integration, and shared runtime
contracts. A required suite that cannot run because of a missing display,
platform, credential, hardware resource, or other environment capability must
be recorded as `NOT RUN` with its reason, alternative validation, and remaining
risk. The pull request may still be opened with that record so the change can
be validated in a capable environment, but the gate is not satisfied and
delivery remains incomplete until the suite passes against the integrated
`main` that carries the change.

Required results must apply to the executable commit the gate ran on, and any
later commit that changes the landed executable content requires a rerun of
the affected suites (landing fixes, conflict resolution, or commits added
during review). Otherwise the recorded result stands. Report each command,
result, tested commit, and any relevant environment limitation; never claim an
unexecuted suite passed.

## E2E Failure Policy

A failed required E2E blocks the branch push, the pull request, and declaring
the integrated delivery complete until the failure is classified as an
implementation regression, test regression, environment failure, or known
flaky infrastructure. Fix the product or test defect and rerun the affected
suite against the integrated `main`. Do not delete scenarios, weaken
assertions, or add retries that hide a deterministic failure. When a scenario
is not automated on the required platform, keep its status documented and
identify the platform validation still needed.

## 8. Traceability Matrix

| Acceptance | Scenarios |
|---|---|
| C / E / F / Security / Quality — Explicit cloud source ASR consent | E2E-NEXCUT-CLOUD-ASR-CONSENT |
| C / E / Quality — Opaque dialog/account panels and contextual account actions | E2E-NEXCUT-opaque-panels-integrated-account |
| C / E / Quality — Sidebar slot bounds, black-opening local frames and true capsule controls | E2E-NEXCUT-sidebar-bounds-black-opening-and-capsules |
| C / E / Quality — Asset tabs share the factory pill track and flat items | E2E-NEXCUT-asset-tabs-shared-pill |
| C / E / Quality — Project materials, five headlines, revisions and scoped Agent conversation | E2E-NEXCUT-project-authoring-materials-and-discussion |
| C / E / Quality — Chat-width long-bar idea entry with readable text and multiline growth | E2E-NEXCUT-compact-idea-chat-bar |
| C / E / Quality — Library-owned floating input, first Add project tile and compact cards | E2E-NEXCUT-library-dock-add-tile-compact-cards |
| C / E / Quality — Direct idea-to-project handoff and full-row material entry icons | E2E-NEXCUT-direct-idea-handoff-and-material-entry-row |
| C / E / Quality — Independent presenter/edit output plates and decode-aware generation overlay | E2E-NEXCUT-independent-video-outputs-and-generation-overlay |
| C / E / Quality — One persisted Idea/Creative brief with no added black focus stroke | E2E-NEXCUT-merged-creation-brief-quiet-focus |
| C / E / Quality — Smart-edit card/detail shared generation background and truthful status | E2E-NEXCUT-smart-edit-shared-generation-background |
| C / E / F / Quality — Historical smart-edit plan inspection and confirmed deletion | E2E-NEXCUT-smart-edit-historical-plan-actions |
| C / F / Quality / Security — Pure topic automation beside collection | E2E-NEXCUT-recommendation-only-automation |
| C / E / F / Quality — Horizontal calendar actions and quiet material list | E2E-NEXCUT-quiet-calendar-actions-and-material-list |
| C / E / Quality — Smart-edit light badge and full-width output/music choices | E2E-NEXCUT-edit-light-surface-and-option-width |
| C / E / F / Quality — Minimal calendar editor and visual avatar choice | E2E-NEXCUT-calendar-minimal-editor |
| C / F / Quality — Calendar project candidates and drag-only source scheduling | E2E-NEXCUT-calendar-project-pool |
| C / F / Quality — Title/time-only calendar cards and title-only candidate cards | E2E-NEXCUT-calendar-quiet-event-and-candidate-cards |
| C / E / F / Quality — Calendar drag rescheduling, safe outside cancellation and footer | E2E-NEXCUT-calendar-drag-reschedule-cancel-footer |
| C / E / Quality — NexCut visible text selection | E2E-NEXCUT-visible-selection |
| Quality / Security — NexCut update delivery disabled without a release feed | E2E-UPDATE-nexcut-no-release-feed |
| C / E / Security / Quality — Gemini work setup | E2E-LIVE-VOICE-gemini-work-schema |
| C / Quality — Continue after malformed tool output | E2E-RUNTIME-malformed-tool-call-continue-recovery |
| B / Security / Quality — Optional provider client certificate requests | E2E-PROVIDER-optional-client-certificate |
| C / E / F / Quality / Security — Session Todo checklist | E2E-CHAT-session-todo-checklist |
| C / E / Security / Quality — Live Voice four-stage interaction | E2E-LIVE-VOICE-four-stage-ui |
| C / F — Hourly task updates | E2E-SCHEDULED-manual-to-hourly |
| C / F / Quality — Saved project isolation | E2E-SCHEDULED-manual-workspace-binding |
| C / F / Quality — Desktop automations | E2E-SCHEDULED-desktop-automation-lifecycle |
| F / Security / Quality — Portable configuration sync | E2E-CONFIG-SYNC-s3-portable-configuration |
| A / C — Unicode stdio framing | E2E-RPC-unicode-separators |
| C / G / Quality — Plugins navigation | E2E-NAV-plugins-button-goes-back |
| C / D / Quality — Sidebar row states | E2E-LAYOUT-sidebar-row-states |
| E / Quality — Browser screenshot timeout recovery | E2E-BROWSER-capture-resize |
| A / C / Quality — Sidebar material and settings return | E2E-LAYOUT-sidebar-settings |
| C / Quality — Destination loading and focus | E2E-087b |
| A / H / Quality — Renderer process crash recovery | E2E-RUNTIME-renderer-crash-recovery |
| C / F / Quality — Project folder with chats detaches and deletes safely | E2E-048c |
| B / F / Security — Provider copy | E2E-PROVIDER-copy-config-without-credentials |
| C / Quality — Self-hosted endpoint receives the session id | E2E-PROVIDER-custom-endpoint-session-identity |
| B / F / Quality — Selected model order | E2E-MODEL-selected-order-persists |
| E / F / Quality — MCP server timeout override | E2E-261 |
| A — App startup | E2E-001, E2E-002, E2E-003, E2E-004, E2E-067, E2E-076, E2E-079, E2E-092, E2E-097, E2E-143, E2E-150, E2E-168, E2E-204 |
| A / C / F / Quality — Tray session navigation | E2E-TRAY-bounded-session-navigation |
| B — Model config | E2E-005, E2E-PROVIDER-custom-endpoint-no-api-key, E2E-006, E2E-007, E2E-038, E2E-050, E2E-052, E2E-055, E2E-066, E2E-080, E2E-082, E2E-102c, E2E-102d, E2E-102e, E2E-151, E2E-154, E2E-163, E2E-166, E2E-172, E2E-174, E2E-197, E2E-005G, E2E-005J, E2E-199, E2E-201, E2E-202, E2E-203, E2E-205, E2E-206, E2E-209, E2E-PLUGIN-provider-catalog-add-service |
| C — Conversation & stream | E2E-CHAT-long-history-stream-keeps-responsive, E2E-CHAT-running-status-survives-output-pauses, E2E-008, E2E-008d, E2E-008e, E2E-008a, E2E-009, E2E-010, E2E-011, E2E-011a, E2E-011b, E2E-011d, E2E-011e, E2E-011g, E2E-031, E2E-040, E2E-047, E2E-048, E2E-048A, E2E-049, E2E-052, E2E-053, E2E-054, E2E-055, E2E-059, E2E-059a, E2E-060c, E2E-060d, E2E-061, E2E-061a, E2E-062, E2E-064, E2E-065, E2E-068, E2E-071, E2E-073, E2E-074, E2E-075, E2E-081, E2E-083, E2E-084, E2E-086, E2E-087, E2E-088, E2E-088b, E2E-089, E2E-090, E2E-COMPOSER-narrow-controls, E2E-094, E2E-095, E2E-096, E2E-097, E2E-098, E2E-099, E2E-102, E2E-102a, E2E-102b, E2E-102c, E2E-102d, E2E-102g, E2E-106, E2E-109, E2E-111, E2E-114, E2E-116, E2E-117, E2E-118, E2E-119, E2E-120, E2E-121, E2E-218, E2E-259, E2E-219, E2E-AGENTS-001, E2E-142, E2E-144, E2E-145, E2E-146, E2E-146a, E2E-147, E2E-151, E2E-154, E2E-155, E2E-158, E2E-159, E2E-161, E2E-162, E2E-166, E2E-172, E2E-173, E2E-174, E2E-177, E2E-178, E2E-179, E2E-180, E2E-182, E2E-183, E2E-187, E2E-198, E2E-199, E2E-202, E2E-203, E2E-207, E2E-208, E2E-CHAT-content-width-handles, E2E-250, E2E-102i, E2E-PLUGIN-session-orchestrator-real-workers, E2E-SUBAGENT-settlement-updates-before-parent-poll, E2E-SUBAGENT-resume-a-settled-delegation |
| C — Conversation & stream (composer drafts) | E2E-011c, E2E-011c-1, E2E-011c-2 |
| D — Workspace | E2E-012, E2E-013, E2E-022B, E2E-024I, E2E-047, E2E-049, E2E-057, E2E-058, E2E-060, E2E-068, E2E-075, E2E-078, E2E-153, E2E-158, E2E-182, E2E-187, E2E-252 |
| C / D / Quality — Project session history resets after collapse | E2E-263 |
| D — Workspace (project ordering) | E2E-253 |
| E — Tools & permissions | E2E-008a, E2E-014, E2E-015, E2E-016, E2E-017, E2E-018, E2E-019, E2E-024I, E2E-024K, E2E-040, E2E-049, E2E-074, E2E-093, E2E-097, E2E-099, E2E-100, E2E-101, E2E-102, E2E-102d, E2E-102e, E2E-102g, E2E-103, E2E-105, E2E-106, E2E-107, E2E-111, E2E-112, E2E-113, E2E-114, E2E-115, E2E-116, E2E-119, E2E-121, E2E-122, E2E-142, E2E-145, E2E-147, E2E-155, E2E-158, E2E-166, E2E-181, E2E-PLUGIN-imported-pi-package-skills |
| F — Persistence | E2E-020, E2E-021, E2E-021a, E2E-038, E2E-SETTINGS-inline-capability-imports, E2E-040, E2E-042, E2E-047, E2E-048, E2E-051, E2E-054, E2E-056, E2E-061, E2E-062, E2E-064, E2E-066, E2E-068, E2E-071, E2E-072, E2E-073, E2E-082, E2E-084, E2E-096, E2E-098, E2E-102, E2E-102b, E2E-102c, E2E-102d, E2E-102g, E2E-102i, E2E-103, E2E-AGENTS-001, E2E-061a, E2E-073a, E2E-104, E2E-106, E2E-107, E2E-108, E2E-109, E2E-110, E2E-112, E2E-118, E2E-119, E2E-120, E2E-121, E2E-123, E2E-142, E2E-146, E2E-146a, E2E-148, E2E-151, E2E-158, E2E-160, E2E-168, E2E-171, E2E-177, E2E-178, E2E-183, E2E-186, E2E-005J, E2E-PROVIDER-custom-endpoint-no-api-key, E2E-PLUGIN-session-orchestrator-real-workers, E2E-PLUGIN-provider-catalog-add-service, E2E-SESSION-outbox-unclassifiable-failure-does-not-stall-the-queue |
| F — Persistence (project ordering) | E2E-251 |
| G / Security — Fetch redirect policy | E2E-PLUGIN-fetch-redirect-policy |
| G — Plugins | E2E-022, E2E-022A, E2E-022B, E2E-022C, E2E-023, E2E-024, E2E-024B, E2E-024C, E2E-024D, E2E-024AA, E2E-024E, E2E-024W, E2E-024F, E2E-024G, E2E-024H, E2E-024I, E2E-024J, E2E-024K, E2E-024L, E2E-024M, E2E-024N, E2E-024O, E2E-024P, E2E-025, E2E-026, E2E-105, E2E-117, E2E-120, E2E-122, E2E-123, E2E-024Q, E2E-148, E2E-152, E2E-153, E2E-PLUGIN-imported-pi-package-skills, E2E-PLUGIN-imported-pi-package-wrapper, E2E-PLUGIN-import-extension-installs-dependencies, E2E-PLUGIN-import-extension-reports-missing-dependency, E2E-PLUGIN-global-shortcut-owns-only-its-own-command, E2E-PLUGIN-permission-gate-for-real-time-capabilities, E2E-PLUGIN-background-audio-and-realtime-connection, E2E-PLUGIN-fs-root-follows-the-calling-session, E2E-PLUGIN-provider-catalog-add-service, E2E-PLUGIN-reviews-public-reads |
| H — Diagnostics | E2E-027, E2E-031, E2E-034, E2E-042, E2E-096, E2E-098, E2E-104, E2E-107, E2E-108, E2E-109, E2E-110, E2E-113, E2E-115, E2E-116, E2E-118, E2E-121, E2E-146, E2E-146a, E2E-155, E2E-159, E2E-176, E2E-194, E2E-195 |
| Security | E2E-SETTINGS-inline-capability-imports, E2E-028, E2E-029, E2E-030, E2E-024J, E2E-024K, E2E-024M, E2E-049, E2E-068, E2E-086, E2E-102c, E2E-102d, E2E-102e, E2E-105, E2E-106, E2E-107, E2E-108, E2E-109, E2E-110, E2E-112, E2E-113, E2E-115, E2E-116, E2E-117, E2E-119, E2E-121, E2E-122, E2E-123, E2E-142, E2E-148, E2E-151, E2E-153, E2E-158, E2E-187, E2E-196c, E2E-196b, E2E-196, E2E-PROVIDER-custom-endpoint-no-api-key, E2E-PLUGIN-fs-root-follows-the-calling-session, E2E-PLUGIN-provider-catalog-add-service, E2E-PLUGIN-reviews-public-reads |
| Quality | E2E-SETTINGS-inline-capability-imports, E2E-CHAT-long-history-stream-keeps-responsive, E2E-CHAT-running-status-survives-output-pauses, E2E-032, E2E-033, E2E-039, E2E-043, E2E-044, E2E-045, E2E-046, E2E-047, E2E-048, E2E-048A, E2E-049, E2E-050, E2E-053, E2E-055, E2E-056, E2E-057, E2E-058, E2E-059, E2E-060, E2E-061, E2E-062, E2E-063, E2E-064, E2E-065, E2E-066, E2E-067, E2E-068, E2E-069, E2E-070, E2E-071, E2E-072, E2E-073, E2E-074, E2E-075, E2E-076, E2E-077, E2E-078, E2E-079, E2E-080, E2E-081, E2E-082, E2E-083, E2E-084, E2E-085, E2E-086, E2E-092, E2E-093, E2E-094, E2E-095, E2E-096, E2E-097, E2E-098, E2E-099, E2E-100, E2E-101, E2E-102, E2E-102a, E2E-102b, E2E-102c, E2E-102d, E2E-102e, E2E-103, E2E-AGENTS-001, E2E-021a, E2E-024N, E2E-059a, E2E-060b, E2E-060c, E2E-061a, E2E-073a, E2E-111, E2E-114, E2E-117, E2E-118, E2E-119, E2E-120, E2E-122, E2E-123, E2E-142, E2E-143, E2E-144, E2E-145, E2E-146, E2E-147, E2E-148, E2E-150, E2E-151, E2E-153, E2E-155, E2E-158, E2E-159, E2E-160, E2E-161, E2E-162, E2E-163, E2E-168, E2E-172, E2E-173, E2E-174, E2E-011g, E2E-176, E2E-177, E2E-178, E2E-179, E2E-180, E2E-181, E2E-182, E2E-183, E2E-186, E2E-187, E2E-194, E2E-195, E2E-196a, E2E-196b, E2E-196c, E2E-198, E2E-199, E2E-200, E2E-196, E2E-201, E2E-204, E2E-202, E2E-203, E2E-205, E2E-206, E2E-207, E2E-208, E2E-209, E2E-210, E2E-UPDATE-preference-and-once-only-reminder, E2E-218, E2E-259, E2E-219, E2E-250, E2E-252, E2E-102i, E2E-SUBAGENT-settlement-updates-before-parent-poll, E2E-PLUGIN-imported-pi-package-skills, E2E-PLUGIN-fs-root-follows-the-calling-session, E2E-SUBAGENT-resume-a-settled-delegation, E2E-PLUGIN-provider-catalog-add-service |
| Quality (sidebar menu placement) | E2E-021c |
| Quality (project ordering) | E2E-253 |
| Quality (work-panel tab close visibility) | E2E-WORK-PANEL-active-tab-close-visibility |
| Quality (turn changed-files disclosure) | E2E-CHAT-turn-changed-files-summary |
| C / E / G / Quality — Pi kernel upgrade | E2E-PI-130-kernel-upgrade |
| C / E / G / Quality — Pi kernel upgrade | E2E-PI-140-kernel-upgrade |
| C — Conversation & stream (IME slash alias) | E2E-255 |
| E — Tools & permissions (Skill residency) | E2E-254 |
| Quality (Skill residency and IME slash alias) | E2E-254, E2E-255 |
| C / E / F / Quality — Built-in skill activation | E2E-SKILL-builtin-activation |
| Quality — Market catalog retry recovery | E2E-MARKET-CATALOG-RETRY |
| C — Conversation & stream (plugin session import visibility) | E2E-257 |
| F — Persistence (plugin session import visibility) | E2E-257 |
| G — Plugins (session import visibility) | E2E-257 |
| Quality (plugin session import visibility) | E2E-257 |
| Quality (Windows updater cache) | E2E-260 |
| G — Plugins (Session Orchestrator) | E2E-PLUGIN-session-orchestrator-real-workers |
| Security (Session Orchestrator) | E2E-PLUGIN-session-orchestrator-real-workers |
| Quality (Session Orchestrator) | E2E-PLUGIN-session-orchestrator-real-workers |
| C — Conversation & stream (Session list responsiveness) | E2E-SESSION-list-refresh-keeps-desktop-responsive |
| Quality (Session list responsiveness) | E2E-SESSION-list-refresh-keeps-desktop-responsive |
| Security (imported extension dependencies) | E2E-PLUGIN-import-extension-installs-dependencies, E2E-PLUGIN-import-extension-reports-missing-dependency |
| Quality (imported extension dependencies) | E2E-PLUGIN-import-extension-installs-dependencies, E2E-PLUGIN-import-extension-reports-missing-dependency |
| F / G / Security / Quality — Imported extension npm recovery | E2E-PLUGIN-import-extension-recovers-missing-npm |
| G — Plugins (desktop tool dispatch budget) | E2E-PLUGIN-slow-tool-is-not-cut-off-by-host-dispatch |
| C — Conversation & stream (Independent session communication) | E2E-SESSION-independent-top-level-communication |
| D — Plugin security (Independent session communication) | E2E-SESSION-independent-top-level-communication |
| G — Plugins (Independent session communication) | E2E-SESSION-independent-top-level-communication |
| Quality (Independent session communication) | E2E-SESSION-independent-top-level-communication, E2E-SESSION-hover-card-model-and-links |
| C — Conversation & stream (Hover card model and links) | E2E-SESSION-hover-card-model-and-links |
| C — Conversation & stream (Chat file references) | E2E-CHAT-shorthand-file-ref-opens-the-matching-file, E2E-CHAT-file-ref-opens-the-surface-that-owns-it |
| C / Quality / Security (Conversation MP4 attachments) | E2E-CHAT-mp4-attachment-opens-in-system-player |
| G — Plugins (Chat file references) | E2E-CHAT-file-ref-opens-the-surface-that-owns-it, E2E-PLUGIN-file-view-collapse-persists |
| Quality (Chat file references) | E2E-CHAT-shorthand-file-ref-opens-the-matching-file, E2E-CHAT-file-ref-opens-the-surface-that-owns-it, E2E-PLUGIN-file-view-collapse-persists |
| C / Quality (Composer deep file mentions) | E2E-COMPOSER-deep-file-mentions |
| G — Plugins (project folder roots) | E2E-PLUGIN-file-view-switches-folder-per-project |
| Security (project folder roots) | E2E-PLUGIN-file-view-switches-folder-per-project |
| Quality (project folder roots) | E2E-PLUGIN-file-view-switches-folder-per-project |
| D — Workspace (project delete) | E2E-PROJECT-delete-removes-project-and-owned-sessions |
| F — Persistence (project delete) | E2E-PROJECT-delete-removes-project-and-owned-sessions |
| Quality (project delete) | E2E-PROJECT-delete-removes-project-and-owned-sessions |
| Quality (two-click delete) | E2E-SESSION-two-click-delete-arms-first |
| Security (plugin real-time capabilities) | E2E-PLUGIN-global-shortcut-owns-only-its-own-command, E2E-PLUGIN-permission-gate-for-real-time-capabilities, E2E-PLUGIN-background-audio-and-realtime-connection |
| C — Conversation & stream (disclosure reading position) | E2E-CHAT-disclosure-toggle-keeps-reading-position |
| E — Tools & permissions (disclosure reading position) | E2E-CHAT-disclosure-toggle-keeps-reading-position |
| D (surfaces) / Quality — Remote-host Add and Pair form disclosure | E2E-REMOTE-HOST-settings-compact-inventory |
| E — Tools & permissions (capability level move) | E2E-CAPABILITY-move-across-levels |
| F — Persistence (capability level move) | E2E-CAPABILITY-move-across-levels |
| Quality (capability level move) | E2E-CAPABILITY-move-across-levels |

| Milestone | Scenarios |
|---|---|
| Post-MVP experimental interaction maintenance | E2E-LIVE-VOICE-four-stage-ui |
| M1 | E2E-001, E2E-002, E2E-003, E2E-028, E2E-029 |
| M2 | E2E-004, E2E-005, E2E-006, E2E-007, E2E-008, E2E-008d, E2E-008e, E2E-009, E2E-010, E2E-011, E2E-011a, E2E-011b, E2E-011d, E2E-011e, E2E-011g, E2E-020, E2E-021, E2E-021a, E2E-027, E2E-031, E2E-042, E2E-087, E2E-088, E2E-088b, E2E-089, E2E-090, E2E-COMPOSER-narrow-controls, E2E-144, E2E-005J, E2E-201, E2E-202, E2E-207, E2E-206 |
| M2 (sidebar menu placement) | E2E-021c |
| M3 | E2E-012, E2E-013, E2E-014, E2E-015, E2E-016, E2E-017, E2E-018, E2E-019, E2E-040 |
| M4 | E2E-022, E2E-023, E2E-024, E2E-025, E2E-026, E2E-030, E2E-038 |
| M5 | E2E-CHAT-long-history-stream-keeps-responsive, E2E-CHAT-running-status-survives-output-pauses, E2E-008a, E2E-032, E2E-033, E2E-034, E2E-039, E2E-043, E2E-044, E2E-045, E2E-046, E2E-047, E2E-048, E2E-048A, E2E-049, E2E-050, E2E-051, E2E-052, E2E-053, E2E-054, E2E-055, E2E-056, E2E-057, E2E-058, E2E-059, E2E-060, E2E-061, E2E-062, E2E-063, E2E-064, E2E-065, E2E-066, E2E-067, E2E-068, E2E-069, E2E-070, E2E-071, E2E-072, E2E-073, E2E-074, E2E-075, E2E-076, E2E-077, E2E-078, E2E-079, E2E-080, E2E-081, E2E-082, E2E-083, E2E-084, E2E-085, E2E-086, E2E-092, E2E-093, E2E-096, E2E-097, E2E-098, E2E-099, E2E-100, E2E-101, E2E-102, E2E-102a, E2E-102b, E2E-102c, E2E-102d, E2E-102e, E2E-AGENTS-001, E2E-059a, E2E-060b, E2E-060c, E2E-061a, E2E-073a, E2E-094, E2E-095, E2E-143, E2E-145, E2E-146, E2E-146a, E2E-147, E2E-177, E2E-178, E2E-180, E2E-181, E2E-182, E2E-183, E2E-186, E2E-187, E2E-194, E2E-195, E2E-204, E2E-208, E2E-CHAT-content-width-handles, E2E-250, E2E-252, E2E-102i, E2E-BROWSER-capture-resize |
| M5 (project ordering) | E2E-253 |
| M2 (IME slash alias) | E2E-255 |
| M5 (Skill residency) | E2E-254 |
| M6 | E2E-104, E2E-105, E2E-106, E2E-107, E2E-108, E2E-109, E2E-110, E2E-111, E2E-112, E2E-113, E2E-114, E2E-115, E2E-116, E2E-117, E2E-118, E2E-119, E2E-120, E2E-103, E2E-172 |
| M6+ | E2E-121, E2E-122, E2E-148, E2E-150, E2E-151, E2E-154, E2E-155, E2E-158, E2E-159, E2E-160, E2E-161, E2E-162, E2E-163, E2E-166, E2E-168, E2E-173, E2E-174, E2E-176, E2E-179, E2E-196a, E2E-196b, E2E-196c, E2E-198, E2E-199, E2E-200, E2E-202, E2E-203, E2E-205, E2E-209, E2E-SETTINGS-inline-capability-imports, E2E-210, E2E-UPDATE-preference-and-once-only-reminder, E2E-212, E2E-213, E2E-214, E2E-215, E2E-216, E2E-217, E2E-218, E2E-259, E2E-219, E2E-257, E2E-SUBAGENT-settlement-updates-before-parent-poll, E2E-PLUGIN-fs-root-follows-the-calling-session, E2E-SUBAGENT-resume-a-settled-delegation |
| M6+ (Session Orchestrator) | E2E-PLUGIN-session-orchestrator-real-workers |
| M6+ (Selected model order) | E2E-MODEL-selected-order-persists |
| M6+ (MCP server timeout override) | E2E-261 |
| M6+ (Destination loading and focus) | E2E-087b |
| M6+ (Session list responsiveness) | E2E-SESSION-list-refresh-keeps-desktop-responsive |
| M6+ (Windows updater cache) | E2E-260 |
| M6+ (Independent session communication) | E2E-SESSION-independent-top-level-communication, E2E-SESSION-hover-card-model-and-links |
| M5 (Chat file references) | E2E-CHAT-shorthand-file-ref-opens-the-matching-file, E2E-CHAT-file-ref-opens-the-surface-that-owns-it |
| M5 (Composer deep file mentions) | E2E-COMPOSER-deep-file-mentions |
| M5 (Conversation MP4 attachments) | E2E-CHAT-mp4-attachment-opens-in-system-player |
| M6+ (Chat file references) | E2E-PLUGIN-file-view-collapse-persists |
| M6+ (project folder roots) | E2E-PLUGIN-file-view-switches-folder-per-project |
| Post-MVP | E2E-022A, E2E-022B, E2E-022C, E2E-024I, E2E-024J, E2E-024K, E2E-024L, E2E-024M (plugin roadmap R2/R3/R6) |
| Post-baseline local automation | E2E-220 |
| Post-baseline local automation (MCP `pi_session_get` large compaction) | E2E-MCP-session-get-projects-large-compaction |
| Post-MVP remote control | E2E-221, E2E-222, E2E-223, E2E-224, E2E-225, E2E-226, E2E-227, E2E-228, E2E-229, E2E-230, E2E-231, E2E-232, E2E-REMOTE-HOST-settings-compact-inventory |
| Trusted extensions (R7 v1) | E2E-DIALOG-long-text-boundaries, E2E-241, E2E-242, E2E-HOOKS-prompt-chain, E2E-HOOKS-context-every-request, E2E-HOOKS-cancel-and-dispose, E2E-TRUSTED-EXTENSION-custom-agent-stream-and-binding, E2E-243, E2E-TRUSTED-EXTENSION-temporary-session-cwd-is-scratch, E2E-244, E2E-245, E2E-PLUGIN-imported-pi-package-skills, E2E-PLUGIN-import-extension-installs-dependencies, E2E-PLUGIN-import-extension-reports-missing-dependency, E2E-PLUGIN-declared-provider-appears-in-the-native-provider-list, E2E-PLUGIN-provider-catalog-add-service |
| Trusted extensions (R7 v1 npm recovery) | E2E-PLUGIN-import-extension-recovers-missing-npm |
| Post-MVP regression coverage (plugin tool dispatch) | E2E-PLUGIN-slow-tool-is-not-cut-off-by-host-dispatch |
| M6+ (Project delete) | E2E-PROJECT-delete-removes-project-and-owned-sessions |
| M6+ (Two-click delete) | E2E-SESSION-two-click-delete-arms-first |
| C — Conversation & stream (model fallback) | E2E-SUBAGENT-ordered-model-fallback-preserves-work |
| Quality (model fallback isolation) | E2E-SUBAGENT-ordered-model-fallback-preserves-work |
| C — Conversation & stream (legacy subagent turn limit) | E2E-SUBAGENT-legacy-turn-limit-frontmatter-is-ignored |
| Quality (legacy subagent turn limit) | E2E-SUBAGENT-legacy-turn-limit-frontmatter-is-ignored |
| M6+ (disclosure reading position) | E2E-CHAT-disclosure-toggle-keeps-reading-position |
| M6+ (capability level move) | E2E-CAPABILITY-move-across-levels |
| E — Tools & permissions (builtin subagent defaults) | E2E-SUBAGENT-settings-lists-builtin-defaults |
| Quality (builtin subagent defaults) | E2E-SUBAGENT-settings-lists-builtin-defaults |
| C — Conversation & stream (opaque floating surfaces) | E2E-CHAT-opaque-floating-decision-and-retry-surfaces |
| Quality (opaque floating surfaces) | E2E-CHAT-opaque-floating-decision-and-retry-surfaces |
| M6 (opaque floating surfaces) | E2E-CHAT-opaque-floating-decision-and-retry-surfaces |
| B — Model config (catalog window provenance) | E2E-MODEL-catalog-window-correction-reaches-saved-bindings |
| F — Persistence (catalog window provenance) | E2E-MODEL-catalog-window-correction-reaches-saved-bindings |
| Quality (catalog window provenance) | E2E-MODEL-catalog-window-correction-reaches-saved-bindings |
| M6+ (catalog window provenance) | E2E-MODEL-catalog-window-correction-reaches-saved-bindings |
| C — Conversation & stream (delegate context budget) | E2E-SUBAGENT-context-overflow-compacts-before-failing, E2E-SUBAGENT-context-overflow-reports-actionable-failure, E2E-SUBAGENT-resume-seeds-within-context-budget |
| Quality (delegate context budget) | E2E-SUBAGENT-context-overflow-compacts-before-failing, E2E-SUBAGENT-context-overflow-reports-actionable-failure, E2E-SUBAGENT-resume-seeds-within-context-budget |
| M6+ (delegate context budget) | E2E-SUBAGENT-context-overflow-compacts-before-failing, E2E-SUBAGENT-context-overflow-reports-actionable-failure, E2E-SUBAGENT-resume-seeds-within-context-budget |
| C / F / Quality — The context estimate stays safe (calibration) | E2E-CONTEXT-estimate-calibration-stays-safe |
| C — Conversation & stream (unique tool-call ids) | E2E-RUNTIME-unique-tool-call-ids-per-request |
| F — Persistence (stored model binding array) | E2E-PROVIDER-stored-binding-array-reads-entry-by-entry |
| Quality (stored model binding array) | E2E-PROVIDER-stored-binding-array-reads-entry-by-entry |
| Quality (unique tool-call ids) | E2E-RUNTIME-unique-tool-call-ids-per-request |
| C — Conversation & stream (system update during a tool call, restored) | E2E-RUNTIME-system-update-during-tool-call-restore |
| Quality (system update during a tool call, restored) | E2E-RUNTIME-system-update-during-tool-call-restore |
| C — Conversation & stream (loop context ownership) | E2E-RUNTIME-loop-context-ownership |
| C / F / Quality — Transcript invalid UTF-8 recovery | E2E-TRANSCRIPT-invalid-utf8-window-remains-readable |
| Quality (loop context ownership) | E2E-RUNTIME-loop-context-ownership |
| G — Plugin host lifecycle (crash report) | E2E-PLUGIN-crash-report-names-the-exit-code |
| Quality (crash report) | E2E-PLUGIN-crash-report-names-the-exit-code |
| C / E / F / Quality — Background Bash tasks outlive their turn | E2E-265 |

The `US-UI-*` visual scenarios (§UI shell visual scenarios) trace to the
Codex parity decisions in [decisions-log §D](../08-meta/decisions-log.md)
rather than the A–H criteria; their gold source is the capture suite.

The release artifact paths are covered by E2E-192, E2E-192a, E2E-196a,
E2E-196b, E2E-196c, and E2E-200 (Quality, M6+).

---

## 9. How AI Must Update This Doc

When adding or changing a feature that affects user-visible or protocol-visible behavior:

1. **Add a new scenario** using the template in §6 to the domain catalog that
   owns it (see [Scenario catalogs](#scenario-catalogs)). Assign the next available ID
   (`E2E-<N>`). IDs retired by ADR 0268 are never reused.
2. **Link it** to the relevant acceptance criterion (A–H) and milestone (M1–M6
   or M6+ for the current product increment).
3. **Set status** to `Draft` unless an automated test already exists.
4. **Update the traceability matrix** in §8.
5. **Commit** the update as part of the change (per [ai-development-workflow](03-ai-development-workflow.md) R3).

---

## 10. Future Automation Mapping

When E2E automation is implemented (post-M5):

- Each `Draft` scenario → Playwright test file.
- Scenario ID becomes test case name: `e2e-001-app-launches`.
- Fixtures and test data paths defined in a `tests/e2e/fixtures/` directory.
- CI gate: all E2E scenarios must pass before release.

Automation section will be expanded in a future ADR when the tooling decision is finalized.

---

## 11. Acceptance Criteria

This test plan spec is accepted when:

- [ ] All MVP acceptance criteria (A–H) have at least one E2E scenario.
- [ ] All security acceptance items have at least one E2E scenario.
- [ ] Every scenario links to at least one spec document.
- [ ] Traceability matrix is complete (scenarios ↔ acceptance ↔ milestones).
- [ ] Scenario template is defined and all entries follow it.
- [ ] AI update rules are documented and cross-linked to workflow spec.
- [ ] Environment requirements match baseline (native macOS arm64/Intel x64,
  clean profile).

## NexCut December iteration candidate

These focused suites are isolated candidate probes; they never attach to the user's App
or call paid providers. All HTTP/IPC suppliers are fixture edges; internal store/services/
components remain real. They supplement, not replace, live §6.6 writing-quality acceptance.

| Scenario | Public entry / observable acceptance | Repeatable suite |
|---|---|---|
| E2E-NEXCUT-iteration-profiles | guided baseline, automatic server generation/direct debit,402retention, restart/retry, sourced editing, real owned corpus-to-local asset and no cross-profile state | `profile-generation-user-path.test.mjs`, `profile-generation.test.mjs`, `iteration-user-path.test.mjs`, `enhancement-style.test.mjs` |
| E2E-NEXCUT-topic-board | saved/source/calendar/origin dedupe, non-ready disabled, structured topic and reference, no original-title topic | `iteration-user-path.test.mjs`, `content-factory-flows.test.mjs` |
| E2E-NEXCUT-work-six-steps | inert open, one explicit write, nonblocking question, dock/collapse/resize, adoption vs candidate, skips and publication | `work-stepper-user-path.test.mjs` |
| E2E-NEXCUT-recording-intake | actual upload boundary, one owned Work with empty prose, reference prefill and immutable mappings | `work-m0-intake-user-path.test.mjs`, `work-m0-integration.test.mjs` |
| E2E-NEXCUT-recording-asr | quote-only mount, durable explicit submission, GET completion, real ASR provenance, edited draft candidate, uncertain no-auto-retry | `recording-card-user-path.test.mjs`, `recording-transcription.test.mjs`, `nexcut-engine-supervisor.test.mjs` |
| E2E-NEXCUT-learning | exact edit thresholds, scoped observed/kept rules, admission/restart, preview/adopt/history/rollback | `style-learning.test.mjs`, `style-discussion.test.mjs`, `style-edit-analysis.test.mjs`, `style-redistillation.test.mjs` |
| E2E-NEXCUT-feedback | local snapshot preview/explicit cloud upload, packaging observation, scale template through durable breakdown, bounded week | `iteration-feedback.test.mjs`, `iteration-feedback-ui.test.mjs` |
| E2E-NEXCUT-analytics | explicit publication, missing/zero, OCR preview/confirm, public provenance, insufficient samples, explicit actions/memory | `analytics-user-path.test.mjs`, `publish-analytics.test.mjs`, `iteration-integration.test.mjs` |
| E2E-NEXCUT-reporting | persisted completion and revision, interval union, restart same operation, stale-owner/failed sync independent of notices | `project-reporting.test.mjs` |
| E2E-NEXCUT-smart-edit-board | verified account/default-only historical mapping, linked dedupe, shared controls, exact existing detail with no paid mutation/native notice | `smart-edit-board.test.mjs`, `smart-edit-board-user-path.test.mjs` |
| E2E-NEXCUT-retained-assets | style CRUD/raw samples, radar config/homepage, input method, EditOptions and narrow layouts remain functional | `content-factory-user-path.test.mjs`, `content-factory-radar.test.mjs`, `creator-m2-user-path.test.mjs` |

Tests are under `apps/desktop/test/`; run `node --test` against the listed files after
building shared packages. Screenshots/logs and exact final counts are recorded in the
[verification matrix](../../20261201-iteration-verification.md). Record a working-tree
fingerprint when the user has not authorized commits; do not claim a committed or remote
integration candidate. Use root AGENTS.md for workflow precedence; do not merge local main.

### E2E-NEXCUT-installed-ui-correction

- Independent Profiles navigation, card list, baseline creation, inactive-card inspect/edit
  without switching, explicit switch and max-five/stale-account behavior:
  `iteration-user-path.test.mjs`, `nexcut-hubs-account.test.mjs`.
- Compact Works without requested-removed toolbar/video intake; composer cannot cover cards:
  real isolated library CDP regression. Individual workflows remain covered by factory and
  smart-edit board tests; the old filter UI is intentionally removed, not a bypassed feature.
- Editor-first Script with visible header/steps and collapsed settings, explicit local write,
  one response adoption, preserved options/dock/model/resize: Work stepper/dock user paths.
- Capture both locales/themes at1280/390, assert no clipped header/horizontal overflow/footer
  overlap and no unexpected console errors or paid dispatch on mount/navigation.


### Follow-up creator simplification
- Factory card pointer/Enter/Space opens exact details without auto-writing; standalone engine
  jobs never read/mounted, no manual status controls/type badge. Verify actual six-stage labels,
  failure/retry status, scoped dedup and archived preservation. P1.5 restores explicit manual
  completion/Move back and owned-project drag-to-Done per the corrective list below.
- Work entry default-open discussion has no duplicate toggle; only shell toggle closes/reopens
  preserving draft/model and no send. Check account/session switches suspend, approval denial,
  canonical candidate adoption, local workspace prepare failure/stale navigation/symlink denial.
- Topic sentence alone enables continuation; optional brief/reference/materials disclosures
  retain old provenance and edited values, never require missing personal evidence.
- Profiles: whole-card detail has no form; edit/create uses four guided steps, native/shared
  platform/stage/goal/format/tone choices, optional skip/back, prefilled custom values, original
  hidden data preserved, no implicit profile switch/paid enhancement, max-five/stale/save errors.
- Floating input: no full-width opaque footer/divider; actual pointer click without dark outline,
  keyboard focus cue; multiline expansion + scroll end keeps last card reachable. IME and
  submit/retry/error guards unchanged. Cover en/zh light/dark1280/390 with full global CSS.

### E2E-NEXCUT-profile-generation-correction (P1.1)
- Real ProfilesPage/editor/store/observer/detail sequence: create → direct generate → full
  completion reload → edit/delete inferred field → regenerate; user edits persist.
- HTTP/IPC supplier edges only:402retains profile, lost acknowledgement/malformed admission
  reuses operation, bounded timeout, malformed/wrong-job GET fails closed, partial failure
  retries existing root, unknown accepted stage only observes, late account response ignored.
- Owned homepage corpus offers explicit local style distillation, once across remount; foreign
  or unverified corpus cannot create/admit a style. Generated detail shows eight blocks.
- Built global CSS plus current scoped CSS:24CDP screenshots across en/zh, light/dark,
  1280/390 and detail/generating/credits; no overflow, console errors or real network.
- Backend API/ORM tests cover both authenticated generate paths, immediate debit, concurrent
  single admission, per-stage refund/retry, strict output, verified ASR, legacy compatibility,
  user edits/deletions and real radar persistence with suppliers mocked at HTTP.

### E2E-NEXCUT-write-recovery (P1.2)
- Public Work writing path: missing block/requestId, malformed JSON, duplicate script blocks
  or question-only terminal answer causes exactly one durable format repair. A second invalid
  turn exposes Retry, while an accepted corrected block adopts the body and actual titles.
- Repair admission failure and aborted/error turns fail visibly. Controlled clock proves the
  fifteen-minute inactivity deadline including sessions with no output; fresh output resets it.
- Real parser/check/writeRun regression proves a two-title body is delivered with a visible
  localized title-count warning; stale failed requests cannot adopt and corrupt persisted
  recovery metadata is bounded. No paid provider call is part of this isolated acceptance.
- Repeatable model suite: `apps/desktop/test/write-recovery.test.mjs`; existing Work/drawer
  browser suites remain applicable. Added recovery user-path suite records separate evidence.

### E2E-NEXCUT-style-final-events-and-async-files (P1.3)
- Public Confirm final freezes the current body; generated-draft adoption, subsequent typing,
  rename/progress/task polling and remount never duplicate final learning. Presenter job and
  new publication records create explicit keyed events; identical operations deduplicate.
- Durable submitted/unknown receipts cannot auto-replay; concurrent final events drain safely,
  malformed stored receipts are bounded and owner/unmount guards stop late admission.
- Style mutation/Agent-idle events drive background collection; no periodic30-second style
  filesystem timer. Test real observers/store with mocked IPC/HTTP supplier boundaries.
- Main actual filesystem tests cover async return/event-loop responsiveness, per-style serial
  read/write ordering, independent-style parallelism, queue recovery, atomic round-trip and
  retained symlink/hardlink/size/permission guards. Trusted top-frame checks remain required.
- Relevant suites: `style-final-events.test.mjs`, `style-final-user-path.test.mjs`,
  `nexcut-style-learning-async.test.mjs`, existing local/learning/workspace regressions.
- Final installed20launch/20quit results remain required after all fixes and new packaging.


### E2E-NEXCUT-refund-reconciliation (P1.4)
- Known TikHub/LLM/visual network,4xx/5xx/timeout and invalid JSON failures refund once;
  only affirmative accepted-task evidence holds a standard stage as uncertain.
- Controlled worker clock: expired process leases and30-minute accepted-unknown deadline
  converge to failed/refunded, synchronize the source card and permit an explicit new
  operation. Completed stages are preserved; late success cannot settle a refunded ledger.
- Verify ASR accepted-task recovery observes without resubmit, source/profile/owner fences,
  free GET observation,402before suppliers, and custom profile-generation receipts remain
  owned by their dedicated lifecycle. No live paid supplier or production data is used.
- Real BreakdownInspector path: failed card exposes Retry; mount only GET-observes. Topic
  and visual failed receipts rotate their operations, including after remount. Malformed,
  timeout,402and uncertain acknowledgements keep durable identity, never auto-dispatch.
- Suites: backend `test_nexcut_iteration_reconciliation.py`, desktop
  `iteration-user-path.test.mjs`, existing feedback/integration/ASR/profile-generation suites.


### E2E-NEXCUT-board-completion (P1.5)
- Actual edit done/completed or manual done enters Done without cover/publication. Legacy
  finished output upgrades correctly. Title edits retain topic completion and finished edit.
- Native detail button retains pointer/Enter/Space navigation without auto-writing. Separate
  hover/focus completion and manual Move back controls never nest buttons; touch can use them.
- Manual completion/time survives persistence; clearing the override returns derived state
  but does not erase a real edited result or its completion time. Account timeout/malformed
  status/owner changes do not mutate the Work. Completion has no402/paid supplier branch.
- Only an actual owned current-scope project drag can set manual done. Forged drops, stale
  profile/owner and unready/nondraggable source cards cannot mutate. Preparing/failed sources
  stay Todo. Existing dedup, archive storage and composer/header geometry remain covered.
- Model/page/service regressions plus library-board-layout CDP en/zh light/dark1280/390;
  built global/current CSS, zero unexpected console/network, keyboard and reduced motion.


### E2E-NEXCUT-link-credits-card (P1.6)
- Zero balance valid link → retained scoped credits source, jobId=null, no charge/job/provider;
  repeat paste reuses card. Unsupported/malformed/unpermitted input cannot create or charge.
- Direct retry stays402until recharge; after recharge explicit retry creates one durable
  root. GET observes only and another owner cannot read the retained source.
- Real composer inserts the returned card without fake PendingLinkCard. Top up validates
  current account and only opens billing; explicit Retry validates the source receipt.
  402, timeout and malformed response retain the card and never report success.
- Eight CDP locale/theme/viewport variants confirm visible status and Top up/Retry; no
  console or external network. Suites `test_nexcut_link_credits.py`, iteration-user-path,
  factory-board-model, library-board-layout and existing iteration failure/credit guards.


### E2E-NEXCUT-work-paid-action-boundary (P1.8)
- Public Work session creation persists a typed discussion restriction. Host temp-database
  tests cover restart/fork/delete, ordinary sessions, malformed policy, permission-auto/
  session grants and direct paid/Bash/alias execution with zero dispatch before approval.
- Runtime fake-provider path keeps text/Skill/free checks working but denies paid tools,
  cached/fixed/retained catalog objects, inherited Task calls, shell/unknown aliases and
  mixed batches without ordering deadlock. Reuse and trusted extensions respect purpose.
- Main launch/dispatch tests validate legacy factory bindings before ordinary Chat entry,
  asynchronous read failure, stale/foreign binding, and plugin plus user-MCP boundaries.
  Main must not introduce synchronous file I/O.
- Public card -> Review -> original Work form -> separate explicit submit. Mount/quote/
  Review/remount never submits; repeated/streaming/delegated/malformed proposals fail
  closed. Cover 402, timeout, malformed/insufficient quote, failed/unknown submit and
  account/session/unmount/collapse/proposal changes, including late responses.
- Built global/current scoped CSS across en/zh, light/dark,1280/390; inspect actual card
  and confirmation screenshots, no clipping, unexpected console errors or real suppliers.
- Suites include project-agent, work-paid-actions and work-paid-actions-user-path plus
  focused Host/runtime/Main policy tests. Old-source failures and final combined checks
  are recorded in the corrective execution ledger. No production/paid supplier required.


### E2E-NEXCUT-work-topic-editor (P2.1)
- Start from a title alone, edit every structured field and source, and reopen normalized
  persistence. Reason/missing evidence are visible. Invalid links cannot persist.
- A long angle edit retains its original snapshot once, no-op edits are inert, and choosing
  an alternative preserves the selected script/history while showing the rewrite hint.
  A stale Agent angle response cannot overwrite newly edited evidence or angle.
- Existing reference shows original title/link, actual summary/timeline and mode switch.
  Remove/add affects one validated ready current-profile reference only. Foreign, pending
  or malformed breakdowns are unavailable; no implicit paid request or model send.
- Reference reads cover402/timeout/malformed replies and explicit retry; owner/unmount
  changes fence late replies. Use real ProjectPage/store/model with external API edges.
- Old00ab012 page/field/history regressions fail before the fix. Test suites include
  work-topic-editor, content-discovery-projects and the public topic-editor/browser path,
  with existing Work user path retained. Built global/current CSS en/zh light/dark1280/390
  screenshots must be inspected; no overflow, unexpected console errors or real traffic.


### E2E-NEXCUT-script-body-history (P2.2)
- Begin with a user-edited body absent from options; adopt a write answer, choose an older
  option, replace only the opening and adopt genuine recording ASR. Each replacement keeps
  its previous body recoverable with metadata. A full12option list and a long original
  survive normalized persistence; repeated focus typing does not evict the original.
- A running write makes the public body read-only and rejects actual input and version/
  opening mutation without blocking navigation; a failed request unlocks. Late ASR/user
  edits remain candidates rather than overwrite, preserving existing guards.
- Failed402/timeout/malformed external acknowledgements preserve text and history, never
  automatically replay. Test public editor/store/reducers with external suppliers mocked.
- Old10829b0four behavior regressions fail; long-script normalization also fails before fix.
  Suites include script-body-history and its public browser path, recording-transcription,
  write-run/store and existing Work flow. Inspect localized/theme desktop/narrow CDP images
  with full built global CSS; zero unexpected console/network/paid dispatch.


### E2E-NEXCUT-write-turn-ownership (P2.3)
- Public Write uses the real ProjectPage, shared Composer/store and host-event transcript.
  The button response adopts once; bounded format/check repairs still adopt corrected prose.
- During pending writing or repair, ordinary Composer send/steer withdraws automatic
  adoption. A later canonical block with the old ID is addable as a candidate only; current
  body remains unchanged and editable. Reject/402/timeout cannot revive withdrawn authority.
- After adoption, replay the same requestId in a normal chat and across normalize/remount.
  No automatic replacement or repair occurs; explicit candidate import does not select it.
- Wrong session/user-row, historical output, consumed or malformed binding fail closed.
  No request bookkeeping is exposed as model authority. Existing owner/session races,
  malformed output, one repair, explicit retry and fifteen-minute inactivity remain tested.
- CDP uses full application/scoped CSS in en/zh, light/dark, 1280/390; verify candidates,
  preserved editable body, keyboard/pointer actions, no clipping/console errors/real traffic.


### E2E-NEXCUT-script-pick-preference (P2.4)
- Select a real stored version through the Work editor. Record exactly one observed
  `source: pick` pair; no analysis session/prompt, corpus admission or edit-ratio signal.
  Preserve previous body recovery, selected AI baseline and ASR provenance.
- Edit selected prose then explicitly confirm final. Only that event freezes selected AI
  baseline -> actual final and permits the existing bounded analysis; later edits cannot
  mutate the snapshot or repeat admission.
- Reject/402/timeout/malformed pick acknowledgement preserves selection/history. Explicit
  retry reuses the same preference ID. Duplicate clicks, late owner/body/write changes
  cannot select a stale candidate. Main async queue/read/reopen and payload conflict tested.
- CDP verifies en/zh light/dark1280/390, current/selected version actions, retained body,
  error/retry, no clipping or console errors/real network. Installed OS lifecycle is separate.


### E2E-NEXCUT-style-learning-detail (P2.5)
- Open actual style learning, start its bound discussion, receive a completed style-rule
  proposal, click Adopt and observe Adopted without a second confirmation. Keep DNA as preview.
- Exercise402, timeout, malformed propose/confirm receipts, same-proposal explicit retry,
  double click, account change and unmount before acknowledgement; no inference on adoption.
- Configure cheap/premium/image/unknown-price models; idle preview selects the cheapest
  configured known-cost text model only. Admission persists before sending; unknown response
  is not replayed, and completed preview never auto-adopts DNA.
- Corrupt one persisted adjustment while retaining valid neighbors; context/writing remains
  available, but malformed whole JSON, invalid top-level arrays and unsafe files still fail.
  Unknown corpus IDs skip only their references; known IDs remain in preview coverage.
- Inject kept scoped format-ranked rules, avoid priority and actual bounded raw texts with
  historical provenance; verify no visual DNA or metadata-only sample substitution.
- Full CSS en/zh light/dark1280/390 geometry, click targets, screenshots, Console and denied
  network checks. Tests: style-learning-details, style-learning-resilience and public details.


### E2E-NEXCUT-calendar-script-checks (P2.6)
- Run the byte-identical canonical fixture in Python, App and bundled plugin. Assert fixed
  normalized expectations, not only pairwise agreement: Unicode codepoints, length bounds,
  explicit avoid/allow collision, patterns, 0.2/0.25 overlap in all modes, punctuation,
  long-sentence copying and title/cover limits. Pin the unchanged shared rule snapshot.
- Real generation and strict provider JSON decoder: clean first result, repaired pass,
  twice-failed deterministic check delivers the valid second body with residual warning.
  Preserve at most two generations and one targeted repair; no format-error fallback.
- Real calendar HTTP production carries checks and warning into existing persisted run state
  and entry GET/list, after completion/rescheduling as well. Replaying admission/worker does
  not repeat generation or billing. Rejected402/malformed/timeout repair never delivers a
  previous body as success; uncertainty stays observation-only without blind replay.
- No new Main I/O, rules/pricing/schema/dependencies, paid calls or production deployment.


### E2E-NEXCUT-source-board (P2.7)
- Paste a supported link through real IdeaComposer/InspirationPage. Before completion, one
  authoritative card exists even when list polling also returns it; no temporary job card.
  Repost it and focus the same source/Work with no further paid admission.
- Feed fetching/transcribing/analyzing/credits/no_content/failed/ready through real board;
  verify distinct localized labels, hover/focus/touch actions and visible failure reasons.
  Execute cancel, explicit retry, recharge-only external navigation and supplement submission.
- Advance controlled observation past five minutes, retaining active status and continued
  list/detail reads. Transient read failures recover; terminal/scope/unmount stops owned polls.
- Exercise402, timeout, malformed acknowledgement, retry, duplicate click and late-owner/
  unmount results at HTTP/IPC edges only. Never claim malformed success or automatic replay.
- Overlong media uses real bounded decode/measurement and pipeline error handling: explicit
  video-too-long source failure with no paid dispatch; exact limit remains valid, unrelated
  malformed/network/credit errors preserve semantics and retry retains source/completed work.
- Inspect full global/scoped CSS, en/zh light/dark1280/390 CDP screenshots, pointer/keyboard
  actions, overflow/hit targets and console/network. Installed lifecycle remains a final gate.


### E2E-NEXCUT-breakdown-evidence (P2.8)
- Admit a real source, generate normalized hook text and +/-1second segment boundaries through
  real HTTP worker/strict provider decoder/billing. Deliver original output, one charge and
  idempotent POST/GET/worker replay. No semantic quote rewrite or exact-timing fabrication.
- Reject empty/unrelated/currency-different quote, just-outside one second, no source times,
  nonfinite/negative/reversed data, bad structure and invented comments.
- Timeout/402/malformed provider and invalid evidence refund, never silently retry; an explicit
  retry uses a fresh failed-stage receipt and can succeed with tolerant but valid evidence.
- Regression against d79ff8e must fail behaviorally; no supplier call or UI/Main change.


### E2E-NEXCUT-retopics-transaction (P2.9)
- From an owned ready source, choose another profile and regenerate topics. Inspect the
  real provider edge: no fetching/transcribing/analyzing clone; one reserved configured
  topic charge, no fetch/ASR/full-analysis dispatch, source fields remain unchanged.
- Initial402/configuration failure leaves no clone/receipt/debit. Supplier402, timeout,
 500, malformed/prose/trailing JSON or invalid topics refund and leave retained evidence
  non-running. Same failed operation only observes; explicit new operation succeeds once.
- Cancel during delivery, then replay the completed receipt: late success cannot undo
  cancellation; explicit replay restores ready without another debit. Generic source Retry
  also preserves completed stages. Active/accepted-unknown receipts reject new operations;
  GET never authorizes work, expiry refunds, refunded late replies cannot deliver.
- App source-card Retry accepts a well-formed uncertain receipt and reloads the source,
  preserving failed/non-running state and avoiding automatic replay. Reject missing
  receipt identity, wrong source, unknown status; exercise402/timeout/malformed retries.
- Cover same/cross profile, ownership/credit scope/conflicting operation, frozen context
  and profile edits during provider await. SQLite tests do not prove PostgreSQL row locks.


### E2E-NEXCUT-detail-handoff (P2.10)
- See [source detail actions and script reference acceptance](e2e/ui-shell.md#e2e-nexcut-p2-10).
- Header Start focuses real topic choices; source title is never adopted as a topic.
  Visual preset request is explicit and reconciles unknown admission before separate retry.
  Work Script reference summary is above the editor and expands read-only.
- Hold account preflight, then close/unmount/change source: no late POST or pending receipt.
  Preserve request402/timeout/invalid fields, duplicate/scope/remount and readonly cases.


### E2E-NEXCUT-saved-topic-start (P2.11)
- Inspect a saved candidate: no Work/model request. Explicit Create Work must retain the
  brief and reference, open the Work Script stage and submit one actual button-owned
  writing request through the existing discussion. Remount must not submit again.
- Exercise feedback402, timeout and malformed/foreign acknowledgement. No navigation or
  writing authority before exact selected receipt; explicit retry reuses one Work and
  one handoff even under double-click. Ordinary board opening/completion remain inert.
- The board fixture's original drag/manual completion/scope/keyboard/18screenshot assertions
  remain. FullCSS en/zh light/dark1280/390, Console0/network0 and real coordinate CTA.


### E2E-NEXCUT-board-type-filter (P2.12)
- Compile the 535e1d6 overlay: missing shared filter and standalone jobs fail behaviorally.
- Production Factory: All / Avatar / Smart edit, exact counts, one linked representation,
  proven owner/profile, default-only untagged jobs and the 500-entry bound.
- GET-only deadline/402/503/timeout/malformed failures stop polling; explicit Retry,
  scope/owner changes and disposal reject late data. Open the exact existing cut.
- Capture/repost a link while Smart edit is selected: All reveals and focuses the source;
  duplicate admission remains zero, new capture admits once, later filtering stays local.
- Preserve manual completion/drag, source actions, P2.11 saved automatic writing and
  existing workspace interactions. Full global/scoped CSS, en/zh light/dark1280/390,
  coordinate/keyboard controls, bounds/hit targets and Console0/network0.


### E2E-NEXCUT-discussion-rail (P2.13)
- Compile c75da15 ProjectAgent/CSS overlay: a collapsed focusable rail is absent.
- Close actual ProjectAgent, deliver real assistant events: unread dot, open via rail,
  clear dot, no sends/new session. Replay/status-only/user/tool/delegated outputs stay quiet.
- Account/session/Work/workspace invalidation cannot retain another scope unread. Exercise
  account402/timeout/malformed read and explicit Retry, retaining chosen model/draft.
- Full global/scoped CSS: en/zh light/dark1280/390,44px reserved rail, bounded dot and
  hit targets, actual CDP coordinate and Enter/Space activation, opened pane/Composer
  boundaries, Console0/network0. Preserve paid-action and button-owned write regressions.


### E2E-NEXCUT-completion-titles (P2.14)
- Real /notices includes completed/failed owned source titles and profile names; resolved
  aliases, selected scope, missing/empty/long/foreign sources and combined limits tested.
- Malformed old receipts skip only themselves. Repeated GET does not admit/reconcile/bill.
- Real provider-boundary timeout/402/malformed failure/refund and explicit retry retain
  stable target IDs and readable titles. Old340b7e7 route/helper fails18new cases.
- Existing Desktop observer persists supplied titles once and retains exact inspiration/
  profile targets, account/profile invalidation and restart deduplication.


### E2E-NEXCUT-multi-source-metric-merge (P3.1)
- Actual publication→public/manual/confirmedOCR evidence→cohorts/review/weekly; all6source
  orders, latest field correction, captured_at/ID ties, null/missing/zero and rate unknowns.
- Raw source/operation/OCR history unchanged after repeated GET and remount; one publication
  is one sample, no account/profile/window/record leakage, frozen review replay unchanged.
- Real public/OCR/review adapter timeout402500badJSON/refund/retry preserve old evidence
  and charge once on success. Oldf788585 analytics overlay37behavioral failures/2passes,
  current39new cases and full1256pass/5isolatedPGskips.
- Existing Desktop raw-history/client/cohort presentation8tests pass without runtime edits.
  Adapter public views remain unsupported; persisted edge fixture does not claim capture.


### E2E-NEXCUT-review-own-cohort-threshold (P3.2)
- Old Desktop0f89ff1 compiled confirmation overlay fails small/ambiguous/selected-small
  group actions; old service admits4unproven mutations. Current service and UI reject
  despite a misleading global memoryEligible flag; real four-sample profile PATCH succeeds.
- Exact five-key selector, legacy unique fallback, missing/ambiguous/null/foreign groups,
  actual observed metric count, project scope and insufficient conclusion remain closed.
- Real profile-client/store HTTP402/timeout/malformed response→visible error→explicit Retry,
  duplicate submission, account change and disposal while PATCH pending. No model calls.
- Full global/scoped CSS16CDP locale/theme/viewport/eligible variants, actual coordinate
  disabled/enabled confirmation, card/button bounds/hit targets and Console0/network0.
- Backend covers own-vs-unrelated4sample cohorts, strict provider selectors and frozen
  legacy memory admission without rebilling; exact old/new/full results recorded in ledger.


### E2E-NEXCUT-repeat-publication (P3.3)
- Real HTTP: same Work/platform distinct URL/time creates separate publication IDs; exact
  double/concurrent retry reuses ID, material identity conflict rejects without overwrite.
- Legacy random ID/JSON/FKs survive replay, PATCH, collision, DB failure and explicit retry;
  snapshot/cohort/delete-one isolation remains per publication and owner/profile.
- B station menu→safe Bilibili publication succeeds; malformed/credential/spoof/platform
  mismatch rejects. Collection capability unchanged, no publication network or charges.
- Exact frozen SQLite legacy schema upgrade/write/read/metadata/FK checks; unsafe downgrade
  refuses before DDL, safe downgrade/reupgrade preserves data. Newhead descends production.
- Oldbf09fa9 overlay16behavioral failures/31passes/1newmetadata case deselected; current48
  cases, full1404pass/5PGgates skipped. PostgreSQL offline SQL is not live qualification.
- Desktop actual shared menu and form retains3independent publication links and original
  snapshots; consumer tests pass without a second client data model/runtime change.


### E2E-NEXCUT-review-publication-attribution (P3.4)
- Actual Desktop publication freezes chosen title/body opening, own topic/avatar/preset;
  unselected candidates and recording-stale avatar cannot masquerade as actual choices.
- Old6500675 AnalyticsWorkspace compiled overlay fails actual opening freeze; current
  real form/client/store path passes. Publication402/timeout/malformed response and explicit
  retry retain attribution; raw source history and repeated publications remain separate.
- Backend per-record UTC time and bounded frozen attribution reach baseline/model/weekly;
  missing legacy fields remain unknown, unsafe arbitrary blobs excluded, owner/profile/
  publication/window isolation and frozen completed review replay tested.
- True provider timeout/402/malformed failure/refund/explicit retry remains; final old/new
  and full results in execution ledger. No extra AI call or current-Work historical lookup.


### E2E-NEXCUT-scale-saved-topic (P3.5)
- Old4f82453 actual scale path creates a Work; compiled public overlay fails saved-Todo
  behavior. Current Confirm→free structured idea→actual InspirationPage/TopicBoard Todo
  leaves Work/scripts unchanged and persists real review origin/series.
- Inspect detail without creation; later explicit Use creates one Work with inherited
  series/origin and empty draft, no implicit model or production. Platform adaptation
  preserves existing original-script/version flow and profile guards.
-402/timeout/malformed/foreign-profile/invalidbrief/missingseries/time→visible error→
  explicit retry, created-but-response-lost and remount dedup; duplicate/lateowner/Work
  change/unmount and account-preflight cancellation tested through real clients/stores.
- Full global/scoped CSS en/zh light/dark1280/390,8variants16before/after screenshots,
  actual coordinate and Enter confirmation, bounded controls and Console0/network0.
- Existing backend owned review-source origin save/list/replay/profileaccount fences and
  zerojob/charge verified with isolated realHTTP; no backend change is needed.


### E2E-NEXCUT-interaction-median-fallback (P3.6)
- Missing/null views with complete observed interactions uses same-profile comparable
  median; true0 numerator,0/unknown denominator, incomplete counts and actual0views stay
  distinct. No invented views/rates, raw snapshots unchanged, one publication one vote.
- Compare owner/profile/platform/type/series/sponsor/window and merged multi-source data;
  preview/model/weekly/frozen replay and provider exception/refund/retry preserve evidence.
- Old1d4dd4a AnalyticsWorkspace compiled overlay fails localized multiplier display;
  current actual analytics path renders en/zh label and × units. Fixed old attribution
  overlay remains a separate regression, no import/compile/setup failure counted.
- Full global/scoped CSS8locale/theme/viewport comparison views, actual statistics bounds/
  overflow checks, screenshots inspected, Console0/network0; final results in ledger.


### E2E-NEXCUT-analytics-failed-retry (P3.7)
- Actual public metrics/OCR/paid review buttons: terminal failed receipt→visible error→
  explicit retry gets a new operation; exact completed replay keeps its operation.
-400/402/422 rejection releases identity. Timeout/malformed/5xx/conflict and unknown/
  accepted states keep it; no automatic dispatch. Late failure cannot delete newer key.
- Oldf311a3e compiled AnalyticsWorkspace overlay fails actual new-operation assertion,
  not an import/fixture failure. Old attribution/comparison red overlays remain intact.
- Real clients/stores, externalHTTP only; paid public/OCR/review402/timeout/malformed
  manual retry and operation identity, local model and adjacent publication/cohort/scale
  paths, lint/types/build/docs; no backend change or paid-provider calls.


### E2E-NEXCUT-durable-weekly-review (P3.8)
- Backend due notice persistence across API restart/week advance, scoped dedup/concurrency/
  rollback, no paid tasks/debits/profile revision; bounded retained list and safe migration.
- Multi-cohort observed strongest normalized per own group, zero/missing/tie/profile/time
  boundaries, latest owned frozen weekly review without prompt recursion or automatic AI.
- Actual Desktop report GET/quote is free; explicit AI weekly review then independent
  confirmed memory save, cached small/foreign results blocked, insufficient data readable.
-402/timeout/malformed/terminal failure explicit review retry, memory failure retry without
  recharging, double click, account/week/unmount and preflight cancellation tested.
- Persist real local notice once, activate exact older week/profile through actual hub,
  mark read only after visible load, zero model/memory dispatch merely from opening.
  Old378ce21 compiled hub route overlay fails exact-week opening behavior.
- FullCSS8locale/theme/viewport states16before/after screenshot views with actual memory
  pointer/Enter action, bounds/hit and Console0/network0; final backend/Desktop results
  and migration limits recorded in execution ledger.
