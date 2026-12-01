# Homepage-only creator follows and transcript extraction options

## Goal and scope
Use a compact content-width keyword/creator switch. Add a creator by pasting a homepage
link only; infer platform, genuine name, avatar/followers and canonical supplier account
identifier. Remove name/platform/manual-ID input. Keep keyword and collection settings.
Clicking Save explicitly authorizes configured-credit lookup; no extra cost-confirmation
modal. Do not replace transcription models, add providers or perform paid/live lookups.

## Minimal research / alternatives
- A: remove name input and derive identity/name from URL or nickname search. Rejected:
  display handles, numeric Douyin UID, secUID and platform IDs are not interchangeable.
- B (chosen): authenticated backend profile lookup with host/path and redirect checks,
  platform-specific identity validation and owned replay-safe billed job. Only genuine
  successful metadata can be saved. Existing raw JSON config needs optional fields,
  not a new database schema. Creator-only configuration must not require a keyword.
- C: scrape native homepage HTML. No reusable supported profile reader exists locally;
  it would require a separate platform POC and is not a fake free fallback.

The API is FastAPI/SQLAlchemy; renderer is React/Electron. No Next.js, Prisma,
Supabase, n8n or host protocol changes. Credentials remain on the server.

## Contract / billing
POST /radar/creators/resolve takes {url, idempotencyKey}; direct Save, no preview/confirm.
Returns {jobId,status,credits,result:{creator},error}. Stable featureKey
nexcut_radar_creator_resolve must be registered/seeded before route use; code never
sets the final deduction. Missing pricing fails closed; 402 starts no supplier work;
failed/invalid resolution refunds. One profile call, no hidden paid retries.
Canonical accountRef is XHS user_id / Douyin secUID / known Channels username@finder;
profileUrl is distinct. Unresolvable Channels links are explicitly unsupported.
The frontend retains a per-owner request key and successful lookup for config-save retry.
Existing records and identifiers are not silently rewritten.

## Transcript research (no model migration in this task)
Reference: dbskill dbs-video-extract uses TikHub for metadata and Qingdou for transcript,
with independent partial-success outcomes. It does not provide a general TikHub speech
transcription endpoint for Douyin/XHS. Current local service is faster-whisper 1.2.1,
small, CPU/int8, forced zh, VAD and deterministic decoding; segment timestamps exist.

Options:
1. Existing platform subtitles when explicitly available: fastest and no ASR compute,
   but platform coverage is limited; preserve subtitle provenance and completeness.
2. Local audio ASR: existing faster-whisper remains the compatibility baseline.
   SenseVoiceSmall/Fun-ASR are candidates for Chinese/dialect testing, not proven
   superior on this application's source clips. Large-v3/turbo are hardware-dependent
   Whisper alternatives. Do not promise accuracy from vendor benchmarks alone.
3. Paid integrated extractor such as Qingdou: easier platform access, separate cost,
   privacy, retry/idempotency and availability; optional fallback only after explicit
   product/provider authorization and configured pricing, never silently cross-send.
4. OCR/vision: supplementary burned-in text/scene evidence, never fabricated speech.

Recommended routing: known native captions -> real audio ASR -> explicit failure;
separately keep caption/body, raw transcript, source, model/version and timestamps.
Before changing defaults, evaluate the same representative clips for CER, named entities,
omissions/hallucinations, latency, resource usage and per-minute operating cost.
No comparative audio benchmark was run and no new model/provider was installed.

Sources read (2026-11-27):
- https://github.com/dontbesilent2025/dbskill/blob/main/skills/dbs-video-extract/SKILL.md
- https://github.com/dontbesilent2025/dbskill/blob/main/skills/dbs-video-extract/references/tikhub-api.md
- https://github.com/SYSTRAN/faster-whisper
- https://github.com/FunAudioLLM/SenseVoice
- https://github.com/FunAudioLLM/Fun-ASR

## Milestones
1. Record options/contract; offline URL/metadata/billing and UI regression tests.
2. Backend resolver/configured billing; frontend link-only save and compact switch.
3. Focused tests, lint/typecheck, 1280px/390px CDP screenshots and console/interaction.

## Risks / rollback
Platform short links can be opaque, unavailable or redirect to a note instead of profile.
Reject untrusted/private targets, wrong account matches and missing metadata. Do not ask
users to discover internal IDs. Keep old config and text on lookup/save failure. Provider
contract is code-backed but not live-qualified. Revert only task hunks; old fields remain
compatible. No production seed, deployment, re-collection or account mutation performed.

## Acceptance
- Compact segmented control in desktop/narrow dialog; one creator homepage field only.
- Save calls direct configured billing and genuine profile lookup, no fee confirmation.
- Empty/bare ID/unsupported input cannot dispatch; no nickname-as-ID fallback for new rows.
- Same request retry and config-save failure do not repeat supplier lookup/charge.
- Zero followers preserved, unknown omitted, avatar/profile metadata round-trips.
- Manual collection uses canonical identifier; creator-only follows can be saved.
- Failure/loading/account-switch/double-click and old configuration paths are tested.


## Frontend verification

- Baseline tests failed before implementation (no resolver and lost profile metadata).
- `node --test apps/desktop/test/radar-creator-homepage.test.mjs apps/desktop/test/content-factory-cloud.test.mjs apps/desktop/test/content-factory-radar.test.mjs`: 27 passed after implementation.
- `node --test apps/desktop/test/content-factory-user-path.test.mjs`: passed the full
  source/project/collection user path. It covers link-only input, no calls on paste,
  direct Save with no confirmation, canonical metadata, duplicate-click suppression,
  config-save retry without another lookup, failed/refunded result and late-account
  response rejection. All network/provider responses are synthetic.
- Electron CDP checks/screenshots at 1280px/390px: compact switch does not stretch,
  creator tab has exactly one input/no platform selector, no overflow or console errors.
  Artifacts: content-factory-ui-YL1oau under the session scratch directory. Screenshot
  gallery visually inspected; no connection to a live account.
- Biome lint, style-token lint, desktop tsc --noEmit and git diff --check: passed on
  final check. A transient concurrent ProjectMaterials type error was later resolved
  by its owner; no unrelated module was edited to remove it.
- Desktop `electron-vite build`: passed (existing chunk-size warnings only).
- Existing KaTeX imports required adding font data-url loaders to the isolated UI test;
  no dependency install or production font/runtime change was made.
- No frontend commit, push, release, real lookup, production seed, provider/model switch
  or paid call. Backend/new feature must be deployed and configured before live use.

## Backend verification

- Homepage resolver focused suite: 82 passed, using isolated SQLite and fake supplier HTTP.
- Resolver/content/collection/billing/workflow/admin/transcript regressions: 169 passed,
  3 skipped (explicit isolated PostgreSQL unavailable); discovery/recollection/script-title
  regression: 225 passed. No live provider or production database was contacted.
- The new feature key is registered in backend FEATURES and the normal seed mechanism.
  Missing/disabled configured pricing fails closed; production seed/configuration was not
  executed. Configured-price reservation, refunds, owner/key replay, concurrency and
  actual canonical collection request parameters are covered offline.
- Backend API response matches frontend CreatorLookupJob; terminal failed results carry
  a safe error and full refund, processing replay returns 202. Resolve itself does not
  mutate radar config. Details: backend docs/20261127-radar-creator-resolve.md.

## Remaining provider qualification

Only code-backed Douyin/XHS profile paths and safe short-link redirects are supported.
No genuine Channels homepage URL contract exists in inspected code/docs; new Channels
homepages are explicitly rejected before charging rather than accepting typed IDs.
Real supplier payloads/homepage variants were not exercised. Comparative ASR benchmark,
new provider authorization and production pricing/seed execution remain unperformed.
