# NexCut editing MCP gateway — candidate contract

Status: local implementation candidate, not a production or installer gate.
See the [decision](../../adr/editing-only-mcp-gateway.md) for the narrow exception
to the frozen general-Gateway/remote-Agent exclusion.

## Scope and identity

Server name: `nexcut-editing`. Exactly six client-neutral tools:
`get_device_status`, `list_presets`, `prepare_upload`, `get_asset`, `submit_edit`,
`get_job`. No Agent/session/shell/browser/CDP, arbitrary IPC, arbitrary local
paths, generic account keys or port 37123 access. Offline means waiting for
this user's device, never server-side fallback.

Management uses existing NexCut user OAuth under `/api/nexcut/mcp`:

| Method and path | Purpose |
| --- | --- |
| POST `/devices` | Stable installation client UUID, 1–80 character name, edits false by default; returns device ID and device secret once. Reconnect requires the existing device secret. |
| GET `/devices` | Owner's device status only. |
| PATCH `/devices/{device_id}` | Toggle enabled/allow_edits. Disable revokes device, grants and queued work. Reactivation requires new registration/client UUID. |
| POST `/devices/{device_id}/grants` | Named 90-day opaque token bound to user/device/read-or-edit; plaintext returned once with MCP URL and expiry. |
| GET `/devices/{device_id}/grants` | Grant metadata only, never tokens. |
| DELETE `/devices/{device_id}/grants/{grant_id}` | Revoke this client's grant/queued work; running status may be unknown until acknowledged. |

The device poll/result/assets/output APIs require BOTH OAuth and
`X-Nexcut-Device-Secret` and fixed owner/device paths. Success is
`{ok:true,data:...}`; failures are explicit non-2xx responses. Secrets are
hashed server-side and encrypted by safeStorage in the private local connector
JSON; Main must not fall back to plaintext when encryption is unavailable.
MCP `/mcp` (API alias `/api/nexcut/mcp/mcp`) accepts connector tokens only, not
desktop OAuth. URL defaults to `https://nexcut-mcp.atomx.top/mcp`.

## Execution and safety

Only four internal call operations cross into the desktop: device status,
list presets, submit edit, get job. The service polls only while explicitly
enabled and signed in. Disable/logout/confirmed shutdown stop and abort its
loop; cancelling a quit prompt must not dispose it. Assets download only from
the fixed gateway device/asset path with redirects denied. Completed MP4s
upload to the fixed device/job output path, length/hash verified; no local
paths, provider errors, credentials or draft paths are returned to clients.

Uploads: 512 MiB maximum, 15-minute one-use capability, supported video file
names only and no supplied local path/URL; private staged quota 4 GiB per user.
Submit requires matching asset/grant/device, device and grant edit permission,
and `confirm_cost:true`. Permission is not a spending cap. Durable
`(grant_id, request_id)` idempotency and normalized parameter hash prevent
replay; ambiguous acceptance is uncertain, not automatically resubmitted.
Calls claim one 90-second lease, max 20 queued/device, with no auto-redelivery.
Revocation is checked for poll/results/assets/output and signed output reads.

## Renderer management contract

`packages/shared/src/nexcut-mcp.ts` defines state, grant metadata and the
one-time created-grant response. Additive invoke channels:

- `pi-desktop/nexcut/mcp/status` → `NexcutMcpState`
- `pi-desktop/nexcut/mcp/configure` ({enabled, allowEdits, name}) → state
- `pi-desktop/nexcut/mcp/grants` → `NexcutMcpGrant[]`
- `pi-desktop/nexcut/mcp/createGrant` ({name, allowEdits}) → created grant
- `pi-desktop/nexcut/mcp/revokeGrant` (grantId) → void

All five require the actual Main window's top frame, not plugins, nested
frames or the generic internal invoker. The shared invoke whitelist feeds
preload automatically. The renderer uses `lib/api.ts`, never backend fetch.
System settings owns a separate Editing MCP card: device toggle/name, edits
toggle with visible cost warning, connection/error state and refresh, named
read/edit token creation, one-time masked token with explicit clipboard copy
and dismiss, and grant list/revoke. Edit creation is unavailable unless device
edits are enabled. Async work is serialized and stale/unmounted results are
ignored. Leaving settings destroys the token view; no token goes into Zustand,
localStorage, persisted app settings, cloud sync, telemetry or logs.

When disable reports revocation_pending the UI must not claim confirmed remote
revocation: show retry while logged in. Logout revokes before removing OAuth,
stops the loop even on failure, and retains the login for an explicit retry
when revocation is not confirmed. No physical cancellation promise is made.

## Candidate verification

[Scenarios](../06-delivery/e2e/live-and-remote.md#e2e-editing-mcp-settings-and-trusted-management)
cover the settings user path, one-time secret lifetime, main-frame IPC boundary,
secure-storage rejection and logout/confirmed-quit cleanup. Gateway/device
isolation, synthetic media upload→submit→result→download, durable duplicate and
uncertain handling require the separate backend/core suites. No live secrets,
production state, paid provider or real edit is part of this candidate gate.
