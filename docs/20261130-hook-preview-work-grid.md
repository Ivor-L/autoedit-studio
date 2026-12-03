# Hook preview paths and work-grid correction

## Goal and boundaries

Repair five shared opening preview posters/hover videos and remove only the
Content factory add-work grid card. Retain all existing projects, bottom idea
composer, empty-state feedback, choices and paid confirmation. The initial UI scope has no backend, model, pricing or stored-data change. The later
explicitly requested terminal-failed edit-ASR retry is tracked separately below.

## Minimal investigation and implementation choice

Installed .5 HookTile synthesizes obsolete library/effects/hook-<mode> paths.
The authoritative effects API already supplies installed hashed preview media;
all five JPEG/MP4 pairs served bounded GETs successfully, while legacy paths
were absent. Prefer one read-only existing /api/effects call per mounted shared
options over copying legacy files into user data or inventing cloud hashes.
No dependency/API change is required; older engines can return their own legacy
paths through that same existing API. Missing preview data shows a glyph, never
fabricated media. Preserve selection during late loads and hover.

Removing the grid card and its unused callback/styles is preferable to hiding it
with CSS, which leaves an accessible duplicate entry and stale empty-state logic.
The existing composer and project persistence stay authoritative.

## Steps and acceptance

1. Red regression: no add-work tile, retained composer/projects; API-backed hook
   URLs and hover decode, immutable selection, missing-media fallback.
2. Minimal shared renderer repair and relevant fixture/spec updates.
3. Focused regression, actual Electron/CDP EN/zh desktop/narrow interaction and
   screenshots; no Console errors or horizontal overflow.
4. Lint/typecheck/build, internal .6 package and resource/signature checks. Keep
   the qualified .4 rendering runtime unchanged except the separately tested editing-ASR
   attempt selector; no paid generation. Install only after
   user-approved idle/normal quit, preserving prior App and default-profile data.

## Risks and rollback

Preview failure must not disable/reselect an opening or start production. Removed
card must not remove data or the bottom input. Rollback source/App only, never DB
or task/media state. Ad-hoc macOS arm64 package remains internal/unnotarized.


## Additional confirmed requests and evidence

- Radar `creators` returned objects while the client declared string[] and joined them,
  causing literal object strings. Normalize that boundary, render real fields and
  preserve legacy names. Optional AI suggestions require explicit keyword selection;
  add Select all and explain disabled Save. Actual creator lookup remains homepage-
  verified and configured-priced, never auto-followed from an AI suggestion.
- Config-only add/delete formerly gated on ASR capability; remove that irrelevant
  preflight while retaining collection/paid/source-consent checks. Keyword deletion
  is visible and stable-sized across two-click confirmation; retain creator metadata
  and previously collected material. The user's real config was only read, not edited.
- Remove the screenshot-selected standing Work/Smart-edit fee/disclosure paragraphs,
  task Save-to-Work action and spent rows. Keep generation button quotes, actual
  configured billing, errors, task status and server charge/refund history.
- Latest immediate failures job-20261130-102352-c93b and job-20261130-102817-eef8 use
  original content afdb53335d224c7857d3c4e88090ced02a90b1e3ca7169c7ea474102ee2cd395.
  Both read the original failed/refunded Qwen identity, not a new provider failure;
  local task credits were zero. No paid task was replayed during diagnosis.
- User subsequently requested all reported defects repaired. Engine retry work is
  isolated at engine/20261130-asr-retry: fresh explicit productions may select a new
  attempt only after exact server-confirmed terminal failure; source purpose and
  unknown/sending/uncertain GET-only recovery must remain unchanged. Old receipts,
  original media and failures are retained. No backend/schema/price deployment.

## UI verification executed

- Red regressions reproduced the add-work tile, missing effects-API request, structured
  suggestion mismatch and config being blocked by ASR outage.
- Final focused renderer regression: 108 passed, zero failed/skipped. Real Electron
  user paths cover Work creation, explicit mock suggestions/save/delete/remount,
  all five actual hover-video decodes, no media/selection regression, conversation
  confirmation, source consent, locale/model ownership and singleton behavior.
- Real browser CDP at 1280 and 390: no add tile, retained projects/composer, visible
  delete, no overflow. Structured suggestions show real account names/reasons,
  Select all enables Save, requested generation notes absent, Console errors empty.
- Direct workspace TypeScript build, agent bundle, Biome/style lint, desktop types,
  .6 renderer/main build and locked/offline .6 Host release build passed. Remaining
  engine/package/default-profile acceptance is recorded after completion, not assumed.
