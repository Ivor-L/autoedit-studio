# Generic chat-led multi-source Vlog

## Goal and scope

Users provide a batch of local videos, optionally audio, and create a source-led Vlog through NexCut conversation. Do not require a narration MP3, company-visit footage, talking-head preset, generated avatar, online stock, or new timeline UI. Preserve user-selected conversation model/thinking and all existing media/jobs.

## Research and decision

1. Reuse `submit_edit` with a flattened pre-edit: quickest but loses shot/PiP editability, repeats ASR and director calls, assumes speech-driven timing and a full-screen presenter. Reject as the generic authoring model.
2. Let the existing conversation model inspect bounded contact sheets and author a validated multi-track edit; local deterministic engine renders/exports it. Choose this option. It preserves source audio, optional narration, individual source references and dialogue revisions without a second cloud director. A text-only selected model cannot infer pictures: return images/metadata and ask for a vision-capable model or user shot notes, never silently switch models.

POC: installed FFmpeg supports crop/scale/overlay/subtitles; installed pyJianYingDraft builds native timed editable tracks. No new dependencies, database schema, cloud endpoint or backend deployment is required. MCP already supports image content and dynamic tools; verify actual desktop conversion before completion.

## Architecture

- Add narrow engine modules for Vlog validation/state, media import/inspection, local render/export and MCP schemas. Keep HTTP/MCP entrypoints thin.
- Private engine data under `vlogs/<project-id>/`, never signed installation. Snapshot explicitly selected files, validate local regular files and bounds; no folder scans, URLs, symlink traversal, original writes or automatic paid material tagging.
- Background operations use one bounded project queue plus managed-runtime busy ownership. New engine startup marks interrupted local work observable, never auto-resubmits paid work. Existing `productions` recovery remains untouched.
- MCP tools: create project from file paths; get/list projects and operation status; view selected contact sheets; optional quoted source transcription; save/revise validated edit; obtain current service quote and explicitly confirm render. Returned IDs, revisions and quote identities prevent duplicate or stale execution.
- Import/probe/contact sheets and media render are local. Conversation model usage uses the current existing provider billing. Optional transcription uses existing configured `nexcut_asr`/model and durable Qwen operations; rendering/draft use existing configured `nexcut.render` and `nexcut.draft`. No hard-coded final credit prices. Do not auto-generate publish text or invoke a cloud director for Vlogs.

## Edit contract (version 1)

An edit contains `title`, `aspect` (`9:16`, `16:9`, `1:1`), `presetId` (an existing official or user preset, including its complete effect list), `output` (`video`, `draft`, `both`), optional `bgm` (`none`, `warm`, `calm`, `upbeat`, `business`, `inspiring`, `tense`) and lists below. Times are finite seconds; booleans are never numbers. Reject unknown fields, unsafe text and out-of-range references. Total <= 600 seconds.

- `shots`: ordered `{assetId, start, end, fit?, focusX?, focusY?, volume?}`. `fit`: cover or contain. Default volume 1 preserves original audio; explicit 0 mutes it. Asset must contain video, ranges must fit source. No arbitrary paths in edit.
- `audio`: optional independent `{assetId, start, end, at, volume?}` tracks from assets with audio. No voice synthesis. Preserve duration/speed.
- `pips`: optional `{assetId, start, end, at, x, y, width, height}`. Normalized output rectangle, muted video; no rectangle outside canvas or time outside edit.
- `captions`: optional `{start, end, text}`; sourced from actual owned transcripts or user-provided text. No invented automatic word timing. Max 120 chars/cue, chronological non-overlapping caption band.
- `effects`: selected existing preset `effectId`, absolute start/end, bounded data/beats and imported asset references. The actual existing @lab/scenes component/variant renders the layer; never fake a preset with font-only templates. Preset snapshot is pinned to the edit revision and quote. Inapplicable presenter/matting/asset requirements fail with an actionable error, not a silent replacement.
- `titles`: optional `{start, end, text, position?}`; position top or bottom. Restrained text, no assumed person matting.

Defaults: source audio retained, no background music, no PiP, no invented captions. Crop/contain chosen per shot based on visible content. Caption/PiP collision rejected or explicitly repositioned before render. Main video/audio/PiPs/captions remain independent editable Jianying tracks. Complex preset effects are rendered layer clips as in the existing exporter; base shot tracks are retained.

## Milestones

1. Contract and offline baseline: safe bounds, immutable source copies, bounded image inspection, deterministic plan validation/digests.
2. Durable project/quote/operation service and MCP tools: revision fences, explicit confirmations, idempotency, no automatic cloud retries.
3. Deterministic FFmpeg/Jianying executor: native shot/audio/PiP/text tracks; local synthetic multi-clip acceptance with source sound, narration and mixed aspect ratios.
4. Bundled skill/manifest/docs integration and actual MCP-to-conversation contract checks. Preserve legacy edit tools.

## Risks and rollback

- Silent/silent-looking footage: never invent dialogue; use local frames and optional user-confirmed ASR. ASR failures/uncertain receipts remain visible and do not select fallback or a new identity.
- Quote is a service estimate, not an atomic global account cap. Pin quote to owner, revision, output and current config; recheck before admission, stop/refund unexpected over-quote service debit before work. Report exact receipts and unresolved settlement, never global balance differences. Conversation tokens are separate and must be disclosed.
- Malicious file/metadata/model plan: local protocols only, fixed codec arguments, no shell interpolation, bounded probes/previews/subprocesses, exact schema validation, safe IDs and app-owned paths, atomic JSON writes. No credentials in logs or results.
- Long encoding and shutdown: queue/background ownership stays busy; restart never silently succeeds or replays tasks. Preserve logs and outputs on failure.
- Image-model capability: selected text-only models cannot visually inspect assets; no hidden model override.
- Rollback by removing new tool declarations/skill flow; old editing jobs/presets unaffected. New project directory uses versioned additive data, no migration.

## Acceptance

- User-reachable MCP sequence imports multiple synthetic videos, views real contact sheets, saves an edit, sees quote, confirms once, observes completion and gets valid video/draft.
- Source-sound-only, music montage, external narration, mixed audio, portrait/landscape/contain/crop, PiP, captions, revisions covered.
- Negative tests: invalid media/path/link/size, nonfinite/bool times, stale/expired quotes, revision/owner switch, double submit, restart/uncertain ASR, caption/PiP collision, cancellation/failure and empty plans.
- Full output decode/probe, expected duration/audio presence; draft references self-contained with native shot/PiP/audio/text tracks. No user media or paid production providers used as default tests.
- Relevant engine tests plus desktop bundled-skill/MCP image/tool contract tests, syntax/type/lint/docs checks. Actual installed package upgrade is a separate deliverable, not implied by source validation.

## Tech Debt

- Existing generic MCP tools do not uniformly enforce their JSON schemas at runtime; new Vlog tools validate their own boundaries without expanding into a global MCP rewrite.
- Existing `submit_edit` remains a talking-head workflow and is not changed into a hidden Vlog fallback.
