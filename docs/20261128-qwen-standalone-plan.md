# Qwen ASR and standalone macOS arm64 installer plan

## Goal and authorization

Replace default NexCut speech transcription with verified Bailian Qwen ASR, remove
Whisper model/MLX installation requirements, and deliver a self-contained macOS arm64
ad-hoc-signed DMG/ZIP. User explicitly authorized bounded paid probes, using supplied
credentials, implementation/deployment and continued work through installer delivery.
Credentials remain server-only and are never shipped, echoed or committed. Ordinary
chat/Work model selection remains user-owned and unchanged. No public updater feed or
main merge/tag is implied. Protected source/profile/tasks stay intact.

## Research and selected contract

Daymark's current Swift port uses qwen3-asr-flash synchronous chunks and honestly marks
missing word timing approximate; it excludes filetrans. Direct bounded live probes of
official public audio succeeded on both models. qwen3-asr-flash had text but no word
timestamps; qwen3-asr-flash-filetrans returned true eight-word timestamp output. Select
filetrans with enable_words=true and enable_itn=false for precise editing. Official
endpoint is DashScope Beijing /api/v1/services/audio/asr/transcription, async header;
observe fixed task IDs via GET /api/v1/tasks/id. Never fabricate timing.

Alternatives: copy Daymark synchronous path (rejected for missing timestamps); keep
local Whisper mandatory (rejected for large model/MLX/platform packaging); server-owned
filetrans with durable admission/query and configured billing (selected). API input is
bounded mono 16kHz 16-bit WAV, authoritative measured duration; engine chunks long audio
at fixed 300-second boundaries with global timestamp offsets. Privacy: user audio is
uploaded to backend/provider, temporary storage and task/result URLs stay private; no
silent use of another provider or model. Update user-facing disclosure accordingly.

## Milestones and interface freeze

1. Backend: configured featureKey nexcut_asr, model price nexcut_asr:qwen3-asr-flash-filetrans,
   quantity ceil(authoritative seconds/60). Insert-only seed default; configured pricing is
   authoritative. GET /api/nexcut/content/asr/capabilities; POST /asr/quote JSON
   {durationSeconds}; POST /asr/jobs multipart {file,operationId,purpose:edit|source,
   sourceId?,revision?,leaseId?,clientId?}; GET /asr/jobs/{jobId};
   GET /asr/operations/{operationId}. Response envelope ok/data, jobId/status
   (processing|completed|failed|uncertain), model, credits, durationSeconds,
   result {transcript,segments:[{start,end,text,words:[{start,end,word}]}]}, error.
   Default max WAV 20MiB/600 seconds; mono PCM 16k/16bit; no arbitrary remote URL input.
   Stable owner/operation admission persisted and credits reserved before paid submit.
   Supplier task ID saved before query; unknown submit never retried/refunded blindly.
   GET only observes/settles, never submits. Wrong owner/stale source fails closed.
2. Engine: cloud_asr adapter with account/origin fences, stable durable chunk identities,
   upload once then GET exact operation recovery; unknown cannot replay. Edit normalizes
   true word times; source queue keeps lease/account lifecycle and verified cloud receipt
   provenance rather than labeling cloud speech local. Shared read-only price estimate
   includes cloud ASR. Cloud path uses standard engine Python, not .venv-asr.
3. Package: native portable Python with required engine/Jianying dependencies, Node/Hypit,
   Chromium helper, ffmpeg/ffprobe and compiled Swift helpers, exact licenses/inventory.
   Fixed code/resource root separate from mutable profile data. No developer absolute
   dependencies, model download, runtime pip/npm/Xcode, credential/user-media inclusion.
   Cloud-ASR bundle schema retains legacy local-model compatibility but no mandatory
   Whisper weights. Built-in assets/config/packages read from immutable install resources.
4. Offline/security/race/billing regression, real short generated/public audio timestamp
   acceptance. Production API-only guarded incremental deploy/private backup/rollback.
   Installed app relocated to a spaced path, clean HOME/PATH, no dev Python/Node/cache;
   start engine, render a synthetic plan/video and export Jianying draft, verify checksums.
5. Commit/push task branches after gates; native ad-hoc-signed DMG/ZIP (no Developer ID
   or notarization), documented user Open/Privacy & Security action, artifact hashes.

## Risk, rollback and acceptance

Cloud adds network/privacy/cost dependency; disclose and fail explicitly on unavailable
service, never create approximate timelines. Stage/key comes from backend config; holds
are durable and account-scoped, definitive failure refunds once, unknown retains identity.
No schema migration planned: reuse existing SkillJob/workflow ledger and source JSON;
if actual design requires a migration, qualify it on isolated PostgreSQL first.
API rollback must preserve accepted Qwen task observation; do not restore DB/drop holds.
Code rollback keeps installed profile/media, no destructive asset overwrite. Installer
acceptance requires actual relocated offline-runtime startup + synthetic output, not only
beforePack. External Qwen invocation needs network; offline means local tools do not fetch.

## Tech Debt

Existing full editing toolpaths still assume mutable-root venv/node_modules; native helper
compilation and immutable asset access must be fixed, not hidden by symlinking developer
folders. No signing certificate is required for ad-hoc arm64 packaging, but licenses and
relocation/security checks remain mandatory. Current machine free disk ~21GiB, avoid
copying model caches/whole development environments and preserve other active tasks.

## Runtime assembly POC

A native CPython 3.11.16 distribution plus the existing Jianying/numpy/Pillow/
MediaInfo/jieba, OpenCV abi3, FontTools and certifi artifacts was materialized in
scratch, with Node 24.20.0, Hypit 0.3.2, standalone FFmpeg 9.0 and Chromium 152.
No account/config/model cache was copied. Clean PATH/HOME imports and all tool
version probes passed, including moving to a directory with spaces; Python sys.path
had no outside-runtime entries. Swift OCR/matte/Jianying helpers compiled arm64.
Hypit license restricts commercial redistribution without producer permission;
this delivery is a private/internal ad-hoc qualification artifact, no public feed.

## Integrated authorization and acceptance update

Source transcription is optional paid cloud work, never an automatic migration of
the old free queue. GET `/asr/sources/{id}/quote` freezes the review presentation;
explicit POST `/authorize` records exact source revision/model/configured five-minute
maximum only, with no debit or provider call. Cloud worker claims pass
`execution:cloud`. Admission rechecks current configuration and consumes consent
once, binding the job with its ledger hold before I/O. Unknown jobs cannot be
replaced. Definitive failed+refunded work requires fresh explicit consent/new lease;
new operation identity includes that lease/client, while restart observes the saved
original operation. Multi-sentence source receipts preserve exact authoritative text
and precision; legacy local formatting is not applied to cloud receipts.

The bounded live synthetic-audio acceptance completed on Qwen filetrans: 13.351625
seconds, 52 real words, two sentences, one isolated ledger debit and replay without
additional charge; terminal private audio deletion verified. Initial acceptance
correctly refunded after the official result URL used HTTP. The fix upgrades only
the exact Beijing result OSS host to HTTPS before any request; redirects, credential
forwarding and plaintext downloads remain forbidden. The original failed/refunded
record is retained. Real output passed existing caption windows with 100% coverage.

Production API-only rollout uses image `nexskill-api:nexcut-qwen-20261128-r2`,
`sha256:1d4df6178f3109835ba4119ad25458aa1a48a312284f8f2b1298c94353b25128`.
All 553 old routes remain, 560 total; healthy/restarts zero, other 37 containers,
worker flags and 13 historical processing jobs retained. No migration/schema change:
head remains `20261127localasr`. Two missing ASR configurations inserted at default
1 credit/started minute; 101 existing prices unchanged. Private backup catalog and
full read verified. ASR private OSS prefix expires after two days, existing five
lifecycle rules retained. No provider secret is present in client/source/artifacts.

Native runtime qualification already passed relocated spaced paths, clean HOME/PATH,
read-only install resources, outbound-network denial, synthetic video+audio render,
Jianying draft, precompiled OCR/person matte and isolated engine startup/shutdown.
Unverified Mixkit recordings/DingTalk font/optional vision models/raster assets are
excluded; original procedural BGM/SFX and unchanged Adobe SIL OFL fonts preserve
basic editing. Exact stock recordings/typography/optional raster appearances are
not promised. Internal/private Hypit license restrictions remain unchanged.

Final app signing, DMG mounting and ZIP extraction/startup gates now passed;
they were verified separately from module/runtime checks. Internal distribution
only; no Developer ID notarization, public updater upload, tag or main merge.
