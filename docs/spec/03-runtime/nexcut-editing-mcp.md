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
loop; cancelling a quit prompt must not dispose it. Media authorization uses fixed gateway device/asset/job paths, with redirects
denied in the native connector. Local mode transfers bytes at those paths;
explicit OSS mode returns a fresh, validated public OSS transfer description.
Account/device headers never go to OSS. No local paths, provider errors,
credentials or draft paths are returned to clients.

Uploads: 512 MiB maximum, 15-minute one-use capability, supported video file
names only and no supplied local path/URL; private staged quota 4 GiB per user.
Submit requires matching asset/grant/device, device and grant edit permission,
and `confirm_cost:true`. Permission is not a spending cap. Durable
`(grant_id, request_id)` idempotency and normalized parameter hash prevent
replay; ambiguous acceptance is uncertain, not automatically resubmitted.
Calls claim a renewable 90-second lease, max 20 queued/device, with no
auto-redelivery. Native renewal every 25 seconds is serialized, bounded by
call creation + 30 minutes. Execution is capped at 20 minutes and direct media
transfers at 15 minutes. Renewal/auth loss aborts current execution without a
stale success receipt; ambiguous paid submissions are never replayed.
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


## Explicit private OSS media mode

`NEXCUT_MCP_MEDIA_BACKEND=local|oss` defaults to local for compatibility. OSS
requires explicit bucket/region/public endpoint settings, with optional
internal server metadata endpoint. Configuration/policy failure is closed,
never a fallback to a public custom domain or another media backend. Persisted
backend/bucket/key/checksum bindings prevent a configuration switch from
misreading old records. The six tool names and default-off/edit opt-ins stay
unchanged.

- Dedicated private bucket, public-access blocking, AES256 default encryption,
  and `mcp-temp/v1/` one-day expiration/incomplete-multipart cleanup must be
  verified before signing (success cache at most 60 seconds). Keys are generated
  from server-bound owner/device/grant identity. No caller key or URL selection.
- `prepare_upload` accepts `sha256` and base64 `content_md5`; both are required
  in OSS mode. It returns one-object PUT URL and exact signed headers. Length,
  MD5, type, SHA/policy metadata, private ACL, AES256, no-overwrite and no-store
  are signed. Input PUT grants are at most 15 minutes; output PUT grants are
  additionally bounded by the live claimed call. No multipart/resume support.
- `get_asset`/submit finalize by server SDK HEAD/ACL: size, single-PUT ETag/MD5,
  declared SHA/policy metadata, private ACL, encryption and cache/type match.
  Metadata is not independent SHA proof. Native Desktop streams and hashes the
  actual input bytes before invoking the engine. Missing objects stay pending;
  mismatches fail rather than starting paid work.
- The claimed device's fixed asset endpoint returns short GET URL/headers,
  size/SHA and canonical allowed host. Native validation rejects credentials,
  internal/arbitrary hosts, normalized/ambiguous paths, stale/duplicate signing
  parameters and unapproved headers. It never follows OSS redirects.
- Completed MP4 output uses fixed `/jobs/{job_id}/output/prepare` then direct
  OSS PUT then `/output/complete`. Both metadata requests contain exact size,
  SHA/MD5 and matching claimed get_job call ID/lease token. HEAD verification
  precedes ready status. Same output can be confirmed without another PUT;
  different bytes cannot overwrite it. Local raw output PUT remains compatible;
  OSS mode rejects raw API upload.
- Gateway output capabilities validate live owner/device/grant and redirect
  with HTTP 307 to GET/HEAD-specific OSS URLs lasting at most 60 seconds.
  Revocation immediately stops **new** signing/redirects, not already-issued
  OSS links or bytes already downloaded. No wildcard CORS is configured.
- API expiry denies access immediately. Bounded janitor deletes only exact
  persisted, revalidated keys, retains failed deletion/accounting, and handles
  expired/inactive owners. Bucket lifecycle is asynchronous cleanup backup, not
  an exact 24-hour physical-deletion promise. Quota covers pending/ready/failed
  reservations across all owner grants until successful cleanup.

Server SDK credentials stay server-side. Least-privilege RAM configuration,
production cleanup scheduling/monitoring, PostgreSQL concurrency/load, native
packaging, intended MCP-client binary upload and approved real-video QA remain
rollout gates, not consequences of this local implementation.


Submit context carries `output_storage` independently of asset `storage`.
Desktop persists the job output backend rather than deriving it from the input,
including when configuration changes between upload and submit. Pre-OSS local
jobs retain local compatibility. Bounded successful cleanup progress is retained
even when the current quota reservation is rejected; retries can advance across
an expired backlog larger than one batch without increasing batch limits.
