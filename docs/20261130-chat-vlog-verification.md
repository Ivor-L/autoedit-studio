# Generic chat Vlog implementation verification

## Outcome

Implemented an additive chat-led, multi-source Vlog workflow. Users select native local video/audio batches, the current conversation model inspects real contact sheets, selects an existing official/custom preset and multiple real effects, saves a revisioned multi-track edit, quotes the requested service stage, and confirms one durable operation. Source audio is retained by default; narration, music, mixed audio, PiP, captions and titles are optional. No forced MP3, avatar, stock material, cloud director or publish call.

This is source implementation and isolated acceptance, **not an installed application upgrade**. The installed `0.23.1-qwen.6` app and its running engine were not replaced/restarted. No new installer, production deployment or paid provider call was performed.

## Bases and isolation

- Desktop worktree: `/Users/Admin/Desktop/nexcut-worktrees/desktop/20261130-chat-vlog`, branch `feat/nexcut-chat-vlog-20261130`, baseline `039c00a79baf9f56afd2255218f53507d2255f2e`.
- Engine worktree: `/Users/Admin/Desktop/nexcut-worktrees/engine/20261130-chat-vlog`, same branch, baseline `a807ae48c69c2052cbe16f9347194bd820a3bf0b`.
- Both dedicated branches began at refreshed `origin/main`, then fast-forwarded to these already-committed internal integration bases. Other sessions' uncommitted integration changes were not used.
- Existing user media, app databases, model/thinking choices, editing jobs, notifications and preset definitions were preserved.

## Observable interfaces

- Native picker: up to 50 selections. Recognized video/audio uses sender-token-bound, session/project-owned metadata references rather than renderer media buffers. The engine snapshots imported originals with streamed hash and mutation guards.
- Engine import: 50 explicit files, 2 GiB/file, 10 GiB/batch. No directory scans, links, remote URLs or automatic model tagging. Six-frame contact sheets are actual MCP image blocks, not text pretending to be pictures.
- MCP tools: `create_vlog_project`, `get_vlog_project`, `list_vlog_projects`, `inspect_vlog_assets`, `get_vlog_transcript`, `get_vlog_effect_help`, `reconcile_vlog`, `save_vlog_edit`, `quote_vlog`, `confirm_vlog`.
- Edits reference engine asset IDs and complete preset snapshots. Real preset effect component/variant identities are validated and rendered using the existing `@lab/scenes` library; unsupported requirements fail explicitly.
- Quotes pin owner, edit/revision, source hashes, preset snapshot, scope, current configured price and expiry. Same-quote confirmations return the same operation. Unknown charges/ASR remain visible and are not automatically resubmitted.
- Render/draft use existing `nexcut.render` and `nexcut.draft` configuration. Optional transcription uses existing configured `nexcut_asr`/Qwen operations. Conversation-model usage is separate; this is not an all-in account budget cap.
- Interrupted transcription can be restored by explicit `reconcile_vlog` using only original GET receipts. Terminal observations are cached and pagination advances beyond twelve receipts. Real source word times are preserved.
- Drafts contain native shot, source sound, independent audio, PiP and text tracks. Complex motion is an independent muted rendered packaging track. Draft folders are self-contained at their export location, not automatically registered/opened in Jianying or saved as a Work.

## Checks actually completed

### Engine

- `python3.11 -I -B -m unittest discover -s tests -v`: **348 discovered, 339 passed, 9 conditional skips**. Used installed Python read-only, a scratch TMPDIR and existing FFmpeg/JY/Pillow/numpy; no dependency installation.
- Vlog subset: **51/51 passed**. Includes real multi-aspect synthetic media, source-sound/narration/gain frequency checks, PiP pixel/timing checks, ASS injection literal rendering, draft-only/video-only outputs, local licensed BGM, no-overwrite/source-hash checks, safe streamed import/contact sheets, public MCP routing, schema bounds, revision/owner/config/expiry fences, duplicate confirmations, unknown charges and ASR, interrupted-completed restoration and thirteen-receipt progress.
- Public MCP integration: actual create/import/inspect/save/quote/confirm/get/replay sequence, real source composition + existing serif `words-top`/`number` rendering and native draft export. Billing endpoints alone were synthetic. Actual image blocks preserved; full output decode passed; same quote did not duplicate generation. No live account/provider was reached.
- Separate actual four-second source-plus-preset composition: two different-aspect videos, source audio and external narration, muted PiP, editable captions, real serif motion. Full decode, duration/resolution and all draft references passed. Actual selected frames inspected; Number repositioning uses the existing explicit-position contract and avoids the preset caption band.
- Single bounded read-only review found three concrete issues: effect parameter code injection, interrupted completed ASR lock, and batch receipt starvation. All were fixed and regression-tested; no repeated broad review.
- Python parse and `git diff --check` passed. Engine has no npm lint/typecheck/build scripts.

### Desktop

- Implementer targeted tests: **108 passed**, including isolated Electron picker admission through React hooks/preload/import IPC/filesystem/prompt path, large sparse-media references without byte buffering, sender/token/path/session races, old attachment copies, strict presenter parser, bundled plugin/MCP contracts.
- Final parent targeted selection: **85/85 passed**, including media picker user-path, paste/directory/reference, bundled Vlog and MCP tests.
- Agent runtime image/reference-history filter: **6 passed**, 416 unrelated tests excluded by filter.
- Desktop + i18n TypeScript checks, dependency package TypeScript builds, Electron/Vite desktop build, Biome lint, style tokens, policy synchronization and docs checks passed. Docs verified 579 pages before the final acceptance record.
- `pnpm build:js` wrapper failed because pnpm 12 attempted installation against linked `node_modules` and rejected its hoist directory. No install/download was done. Task-local workspace packages were built directly with existing host dependencies, and desktop build passed; wrapper failure is not called a pass.
- Two broad historical composer scripts were attempted but not passed: generic paste E2E timed out after draft/paste assertions because its later fixture lacks `todos/get`/`modes/run/get`; file-reference-only E2E rejects `/scratch/` in native fixture paths, while this task intentionally keeps temporary inputs in session scratch. They were not weakened. Dedicated production-wiring picker E2E passed.

## Known limits / remaining delivery

- Current motion components are designed for 9:16. Horizontal/square source edits work without those motion layers; no claim of universal responsive motion adaptation.
- Presenter-matting/generated-image effects are not silently approximated. Asset-based components use user-imported video/stills only; missing slots or unsuitable effects must be revised before rendering.
- Full preset styling and selected real effects are supported, but not every old presenter-specific director rule, automatic SFX or transition policy is automatically applied to a generic Vlog. The conversation explicitly authors supported effects. No all-effects/all-presets visual qualification is claimed.
- The selected chat model must support images for visual reasoning, or users must provide shot notes. No automatic model switch.
- Caption words/times require real transcript or user evidence. ASR is separately quoted, uploads selected audio and requires explicit consent. No invented word timing or local fallback.
- Native picker accepts metadata references larger than the engine's 2 GiB/file limit; engine reports its own bound before copy. Large-file transfer guidance remains truthful.
- Real paid provider/ASR acceptance, installed package assembly/upgrade, complete human audiovisual playback and Jianying GUI playback are not performed by these source tests.
- Remote push/PR, installation and merge were not authorized in this feature request. Desktop repository policy requires explicit user request before commit. Engine local commit follows the machine's small-step rule; no remote publication is implied.
