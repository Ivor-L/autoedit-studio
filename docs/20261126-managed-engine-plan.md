# Main-owned NexCut editing engine — implementation plan

## Objective

Make the editing engine part of the NexCut application lifecycle instead of a manually launched terminal service. Preserve existing user jobs, materials, accounts and source worktrees. No production backend changes or paid provider tests.

## Decision and alternatives

The user selected a Main-owned supervisor over a separately installed resident service. Main resolves a trusted local engine configuration, probes compatibility and reuses an existing instance, or starts exactly one configured engine. The companion-service alternative is not implemented. Renderer/Plugin cannot supply executable commands, engine roots or arbitrary remote targets.

The frozen Electron Main / Rust persistence / Node Agent architecture is preserved: the supervisor is a thin native-process owner, not a second persistence layer or renderer workflow engine. The Python engine retains editing jobs/media ownership and its existing billing domain. See the matching ADR.

## Contract

- Config: private `<dataDir>/nexcut-engine.json` with absolute `root`, `python`, optional `codeRoot`; explicit development environment equivalents are supported. Existing compatible installations are reused by reference. No package install/download and no implicit data migration.
- Engine protocol 1: `GET /api/health` identifies `nexcut-editing-engine`, protocol version, canonical data root, PID and readiness; legacy external instances are accepted only with validated identity/root compatibility and are never killed.
- Launch is singleflight. Python obtains a data-root OS lock and binds loopback before any task recovery, refunds, material tagging or catalog sync. A collision cannot mutate jobs. Owner token is delivered through stdin only.
- Normal application quit asks only a self-launched, same-PID protocol-1 engine to shut down through its authenticated idle-only endpoint. Busy/uncertain/external engines survive; never force-kill them. Reattachment does not grant shutdown ownership. Unexpected exit is visible and does not blindly replay tasks.
- Main-window/top-frame validated IPC owns safe status/retry, API calls, cancellation and uploads. API forwarding has fixed loopback target, explicit path families/methods, bounded body/response/deadline, no caller Authorization, no redirects, no automatic mutation retry.
- File uploads are chunked to scratch under Main ownership, bounded and sequential; stale/cancelled/partial uploads are deleted. An upload commit is never automatically replayed.
- Media uses a dedicated read-only `nexcut-engine:` scheme with an unguessable per-run host published only to the trusted Main preload. Allow only engine `/files/` paths, supported media/font MIME types and bounded Range requests. No API/script/HTML proxy and no CSP bypass.
- Renderer defaults to these bridges in the real app; isolated test fixtures may inject their own existing fetch stubs. No real browser direct-loopback fallback when the managed bridge exists.
- On engine readiness, retry only missing MCP discovery. Already connected clients do not reconnect. Plugin disable/unload/generation fences reject late discovery; next session launch sees fresh tools without changing an active turn's schema or replaying calls.
- Unified status is starting/ready/unavailable/incompatible/failed; retry only rechecks/starts safely. Existing paid confirmations, default-off automation and no-unknown-replay rules remain unchanged.

## Milestones

1. Read actual engine/desktop code, preserve dirty sources; write plan and ADR.
2. Engine single-instance/bind-before-recovery, health identity and idle-only owner shutdown with deterministic temporary-root tests.
3. Main supervisor/config, secure IPC uploads/media, renderer adapters/status and MCP rediscovery.
4. Unit/contract tests for malicious paths/senders, occupied port, duplicate start, startup/quit races, cancellation, size limits, unload races, existing external instance and busy tasks.
5. Build/lint/type/style, built-CSP controlled Electron desktop/narrow user paths, then normally switch the local development app with original data/profile. Never start two live engines or run paid work for verification.

## Compatibility, risks and rollback

The initial rollout connects to the currently running legacy external engine without restarting it. Automatic managed startup requires protocol-1 code and an explicit existing compatible runtime configuration; absent dependencies remain actionable instead of secretly installing software. Platform-specific runtime packaging remains a distinct delivery step; this work must not claim a signed portable installer without assembling/testing its assets.

Rollback by normally switching Desktop back and preserving engine root/OS lock/job data; never restore stale ledgers or blindly restart unknown accepted provider work. Keep legacy protocol support connect-only, never infer a launch executable from a server health reply. High-version user plugin overrides and existing permissions/scopes remain authoritative.

## Acceptance

No extra service command for a configured, compatible installation; no duplicate recovery/refund on port/root collision. Main ownership never kills an external/busy engine. Full application API/upload/media paths work under production CSP without disabled sandbox/web security. Initially offline MCP tools recover on next launch/retry with permissions intact. Tests never contact paid providers or read user conversation/account secrets. Original user data/source files remain preserved.
