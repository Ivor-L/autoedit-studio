# Local-first source transcription migration

## Goal / authorized scope
Run source-video speech extraction on the signed-in NexCut user's computer. The API
continues supplier collection/billing and owns inspirations; the managed Python editing
engine owns temporary downloads, cached ASR, sequential work and exact result receipts.
The renderer silently observes completion and refreshes source content; no setup/status panel or model button is shown.
No automatic server ASR fallback, private-data migration, paid live requests or deployment.

## Alternatives / POC
1. Server CPU ASR: existing small/int8 service serializes inference and centralizes all
   users' download/compute. Rejected for desktop sources per explicit user decision.
2. Renderer inference: rejected for responsiveness, CSP/native dependency and lifecycle.
3. Managed local engine (selected): existing MLX/faster-whisper code, ASR environment,
   model cache, process supervision and authenticated cloud proxy can be reused.
   Inspection confirms large-v3-turbo MLX and faster-whisper caches on this development
   machine. This is prerequisite evidence, not proof of installed end-user runtimes.

## Contracts / compatibility
See ADR nexcut-local-source-transcription. New bounded /api/transcriptions status,
read-only status uses existing Main IPC; internal control/prepare/session endpoints are renderer-denied. Session heartbeat is Main-only and
cannot be reached through renderer relay. API /content/transcriptions handles capabilities,
owned claim/lease/heartbeat/result/retry; source status/model provenance is additive.
Claims bind stable platform/external identity/media path, excluding expiring URL query.
An additive default-server collection transcription_mode column persists schedule mode;
NexCut forces local, unrelated shared xiaoyi/knowledge-audio legacy defaults stay intact.
No Prisma, Supabase, n8n, agent protocol or credential exposure changes.

## Milestones
1. Contract/ADR, failing regression and local model/runtime inspection.
2. API local queue/lease and mode migration; local engine worker/ASR and installer-owned model/runtime.
3. Main session lifetime plus renderer state and capability-negotiated collection.
4. Offline queue+API+UI tests, actual cached-model synthetic audio, build and CDP.

## Risks and rollback
Production installation bundles the platform ASR runtime and fixed model. Missing install resources fail closed; runtime never downloads models or uses cloud ASR.
User accounts/devices must not share pending payloads or authentication; lost responses
replay exact receipts, stale/deleted media reject results. Public media download validates
host/DNS/redirects, byte/duration/time limits and cleans temporary data. One local task,
low priority and shared editing-ASR capacity prevent unbounded CPU contention.
Lease expiry prevents permanent ownership but cannot prove exactly-once inference under
network partitions; worker stops on loss. Native Windows qualification remains separate.
Revert task hunks only. Keep successful transcripts and pending local ownership; do not
silently reassign local work to server. No live migration/seed or release performed.

## Acceptance
- NexCut link/radar jobs make zero server-ASR calls, including failure paths/schedules.
- User computer claims only its account's supported sources and runs cached local ASR.
- Pause/account switch/app quit/session expiry stops new work and safely cancels owned child.
- Model/runtime ship as validated installation resources. Readiness and inference are offline; no runtime download or preparation UI.
- Restart/network loss recovers exact completion receipt without re-transcribing.
- Source caption and transcript remain distinct; local ASR has no model API charge.
- No transcription setup strip/buttons at desktop/390px; source completion refresh remains silent and truthful.
- Offline backend/local engine/IPC tests, types/lint/build and actual synthetic ASR evidence.

## Tech Debt
Expiring media requires explicit recollection when no valid address remains. Stable asset
identity may not detect content replaced behind an unchanged provider asset path; no
strong media digest is available before download. Cross-platform packaged-runtime delivery
and native Windows performance are not established by macOS tests.


## Final implementation and verification (2026-11-27)

Latest user clarification supersedes preparation UI: fixed platform model and runtime
ship in the installer; no first-run download, preparation/status strip or buttons.
Read-only invisible completion observation refreshes open source/list content. Main owns
session heartbeat; renderer cannot activate session/control/prepare. Source speech
states remain truthful without popups. The compatibility engine prepare action is an
offline readiness probe only; all runner actions deny runtime network model fetches.

- API: local-mode radar/link/scheduled source capture bypasses server ASR. Owner-only
  source leases and exact result replay use existing raw JSON; additive collection-mode
  migration is `20261127localasr`, following `20261125calendarcaps`. Synthetic migration
  upgrade/downgrade and JSON write/read checked; no production database was migrated.
- API offline regression: 555 passed, 2 skipped (authorized isolated PostgreSQL absent).
- Engine: corrected focused suite 52 passed; full suite 141 tests, 139 passed and two
  intentional live-service skips. Existing macOS MLX model transcribed self-generated
  speech/video offline through complete local worker, with two correct segments and
  temporary-media cleanup. Actual API ResultIn validates worker receipt/error enums.
- Desktop unit/IPC/supervisor/bundle tests: 60 passed. Bundled-resource tests use clearly
  synthetic model/runtime fixtures, not a qualified real installer. Missing/wrong-platform,
  corrupt or symlinked resources block packaging. New stage script syntax checked only;
  no complete native-runtime staging/smoke run was possible with available artifacts.
- Final renderer regression: 17 passed including whole content-factory path and silent
  observer completion/error/account behavior. Electron/CDP 1280px/390px in both themes
  checks zero setup/status UI, no console errors or horizontal overflow.
- `biome lint`, desktop `npm run lint`, `npm run typecheck`, `npm run build`, and all
  three roots' `git diff --check`: passed. Build has existing large-chunk warnings.
- `beforePack` was invoked against the real desktop resource directory and correctly
  refused it: no staged `resources/nexcut-engine` bundle exists. No installer is claimed.

## Installation delivery blocker / next native build step

Code supports installer-owned Python/ASR, ffmpeg/ffprobe and fixed platform model paths,
separate mutable user data, integrity/architecture/license inventory, and offline imports.
`stage-nexcut-engine.mjs` assembles already prepared release/runtime/model/license inputs;
`beforePack` is mandatory. It does not download, install, or turn a developer virtualenv
into a portable runtime. Platform-native relocatable Python/ASR+ffmpeg artifacts and
original model/runtime licenses still need preparation and native qualification. Weight
files on the development machine exist but are NOT an assembled or tested installer.
No automatic remote runtime/model acquisition is used to conceal that missing artifact.

No commit, push, production migration, real supplier/account call or release occurred.
The currently running legacy engine was not killed/restarted or replaced. Live deployment,
installed-app integration and native Windows qualification remain unperformed.
