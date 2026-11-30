# NexCut runtime investigation and bounded repair verification

## Request and tested candidate

The user requested production backend deployment and an investigation of the separately started editing service and slow Agent capability discovery. Desktop repair worktree: `nexcut-runtime-integration-20261126`, base `5d951ca5ff07f3d3148a62b8b515368336d18748`. Production deployment has its own worktree/record and must not be inferred from this desktop validation.

## Confirmed causes

- The bundled editing plugin connects to an already-running HTTP MCP engine at loopback port 47321; Desktop does not package or supervise the Python engine. Its plugin model bridge is not an engine process launcher.
- The engine performs job recovery before binding its port. Blindly starting another process could change existing task state before encountering a port collision. The existing external engine was not restarted or killed.
- Production renderer CSP rejects direct renderer-to-engine requests. This remains an unresolved release-path limitation; it was not bypassed with broad CSP or disabled web security.
- A failed initial MCP discovery leaves tools absent; starting the engine later does not automatically rediscover them in the current plugin lifecycle.
- The smart-edit error panel required both jobs and presets to fail. Once polled jobs recovered, a failed one-shot preset read left no Retry action and kept Start unavailable.
- The creator persona referenced an obsolete skill name instead of its stable ID. The skill omitted precise deferred executable-name guidance, newer feature boundaries, local Writing DNA routing and current-price confirmation. The default persona was already a creator assistant, not an accidental coding persona.

## Bounded repairs

- The persona names `autoedit.studio/autoedit` and `nexcut.writing-dna/nexcut-writing-style` exactly, instructs one exact-leaf ToolSearch and use of the returned declared executable/schema, and reuses activated tools instead of repeatedly rediscovering them.
- Creator guidance now maps available flows and distinguishes UI-only direction/recommendations/calendar from actual declared tools. It does not fabricate conversational tools or permit shell/private-state workarounds.
- Local drafting/style writing is separate from explicitly chosen and separately billed cloud script generation. Neither ordinary model usage nor business operations are called free. Fixed historical prices and completion-time promises were removed.
- Unknown submission outcomes remain observational, never blindly resubmitted. Calendar arrangement confirmation is not production authorization; default-off automation remains independent.
- Retry remains visible while either smart-edit read fails and reloads both safe GETs. Failure copy no longer asserts the engine must be stopped or tells the user to launch Python manually. It never replays a job submission.
- Bundled editing plugin version is `0.1.1`, so the new bundled guidance supersedes older `0.1.0` copies under the existing registry rule. User enablement/scope and higher-version overrides remain governed by the unchanged registry.

## Baseline and executed verification

Failing reproductions before the fixes:

- New persona regression failed on the missing actual skill ID.
- Skill contract checks failed on missing executable-name/feature-boundary guidance.
- Isolated Electron user path timed out waiting for Retry while jobs had recovered and presets still failed.

After repair:

- Full agent-runtime suite: **2050 passed** across 136 files; includes custom-system-prompt replacement/append and activation/permission behavior.
- Creator guidance, bundled plugin lifecycle/auth and content-factory pages: **16 passed**.
- Smart-edit real synthetic-video Electron/CDP path: **1 passed**, including partial-read failure, Retry, recovery, paused/muted real still frame, replacement, decode failure and object-URL cleanup. It asserts zero upload/task writes. Desktop 1280px and narrow 390px screenshots, bilingual selected states, overflow and console-error checks pass in the isolated fixture.
- Biome lint, style tokens, Desktop TypeScript, agent-runtime TypeScript/build, architecture guard, agent-policy sync, 537-page docs check and whitespace checks passed.
- Final Electron Vite production build passed; existing >500 kB chunk warnings remain.

Evidence is in the session scratch under `runtime-*-before.log`, `runtime-full-after.log`, `runtime-delivery-final-checks.log`, `runtime-final-static.log`, `runtime-final-build-runtime.log` and `smart-edit-preview-np3XsY/`. No live provider/model-quality or measured conversation-speed claim is made from deterministic tests.

## Local update actually performed

The previously running development NexCut was healthy with no active Host tool calls, its original SQLite was privately backed up, and the app exited through its normal Quit IPC. The repair worktree was then launched with the existing branded Electron binary, shared Rust host binary and original user profile. It did not create another environment or restart the external editing engine.

Metadata-only health after startup confirms a mounted main renderer, working IPC bridge, NexCut/Host `0.23.0`, protocol 11 and healthy Host. The original SQLite inode remains `20418637`. Startup logs show the repair worktree's sidecar and editing MCP connection with **25 tools**. No user conversation, token or account file was read; no paid task was triggered. Startup may resume work previously authorized by the user through the application's normal behavior.

## Remaining architecture work and rollout limits

A complete integrated engine needs either a Main-owned versioned supervisor plus bounded IPC/protocol, or an installed per-user companion service. Ownership/single-instance checks must precede engine recovery; packaged code and mutable data need an explicit compatible contract. Required tests include duplicate launch, occupied port, missing/slow/incompatible engine, active edits during quit/restart and built-CSP transport. The current bounded repair does **not** implement this architecture, MCP rediscovery or a calendar conversational tool.

The application worktree is intentionally retained while it runs. Source worktrees and unrelated user changes remain preserved. These desktop follow-ups have not been committed/pushed/merged as part of this deployment request; remote delivery requires the normal repository gate and authorization. Roll back by normally quitting this app and restarting the earlier validated worktree with the same profile; no destructive data restore is needed.

## Subsequent completed delivery

The requested first home shortcut was removed, retaining only `script`,
`presenter`, `edit` in original relative order. Desktop is three columns and
390px narrow layout is one column. The added interaction fixture exercises
both languages and all three prompts, pending/duplicate-click protection,
console errors and CDP screenshots. Combined home/isolation/branding tests:
25 passed; lint, style and Desktop types passed. The live development renderer
reports exactly those three keys; no real prompt/model dispatch was used.
Evidence: `home-three-acceptance.log` and `home-three-ui-final.log`.

Backend production deployment completed at 2026-11-26 08:00:08 UTC with
`nexskill-api:nexcut-calendar-20261126-r1` and revision
`20261125calendarcaps`. Public health/readiness and free authenticated local
engine reads of direction/calendar/automation returned 200. The server reports
manual production capability available, automatic workers off. Approved new
prices are configured; no paid submission was made. Backend release evidence
and rollback instructions live in its
`docs/20261126-production-deployment-verification.md`. No complete integrated
engine-supervision or real-model latency result is claimed.

## Superseding managed-engine implementation

The user subsequently selected Main-owned engine supervision. The implementation,
code/data separation, bounded IPC/media bridge and initial-offline MCP recovery
are now complete locally; see [managed engine verification](20261126-managed-engine-verification.md)
for actual tests, local update evidence and remaining platform/runtime-packaging
limits. Earlier sections describe the bounded repair before that implementation,
not the current service-ownership capability. The running legacy external engine
was retained, not interrupted; automatic managed startup was tested with isolated
processes and the compatible new engine code.
