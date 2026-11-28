# Separate presenter and edited video outputs

## Goal / scope
Split the project right output column into two independent plates: generated presenter
video above, edited final cut below. Keep the presenter playable while editing or after
edit failure. Preserve existing automatic handoff, quotes, retries, downloads and draft
actions; no generation/model/backend/data/schema change or actual paid work. The existing
authorized dirty request worktree is retained; unrelated transcription/creator work stays.

## Minimal research / alternatives
- Existing code already has presenterVideo/presenterCover and finalVideo/thumb; FinalCut
  hides the former. Reuse those exact sources, never substitute one for the other.
- Side-by-side or an additional column would crowd authoring. Two stacked plates inside
  the current output column keep the established responsive order.
- User reference: https://motif.sweetretry.com/docs/media/generation-overlay
  Source SHA 9da298092d2fd452b48bdaf2b746a0fbcbc6de22, MIT Copyright (c) 2026 Motif.
  Read docs, registry source, example and license. Jina timed out and web-reader MCP was
  absent; the real browser and public repository were successfully read.
- Original requires motion/react (not declared here). Adapt its deterministic two-layer
  blue/violet radial flow, decode-aware blur reveal, aria-busy/inert/failure and reduced
  motion with React/CSS instead of adding an animation dependency or running a registry
  installer. Preserve MIT notice with adapted source; theme text/radius/motion use tokens.

## Milestones
1. Add failing real-page assertion that presenter video is visible independently of edit.
   Add focused output-state and media-reveal fixtures, recording baseline.
2. Extract focused output panels, use exact source/state per stage, Motif-inspired seeded
   flow and decode-aware reveal. Keep failures/retry outside inert media and unknown
   progress indeterminate. Unsupported/missing media remains explicit and selectable.
3. Validate pending -> ready -> decoded, corrupt/replaced media, unknown/known progress,
   idle/failure and handoff; both local video players/controls; no task on view/play.
   CDP light/dark desktop/390px/reduced-motion, screenshots/Console, lint/token/type/build
   and relevant factory/model/handoff/queue regressions.

## Risks / rollback / acceptance
- No false 100%/timer completion; job status and actual loadeddata control the surface.
- Media replacement cannot reveal a stale source, retained presenter stays accessible,
  failures stop flow, hidden/inert media never traps focus or blocks retry actions.
- Timers/listeners release on replacement/unmount, decoding cannot spin indefinitely.
- Clip frames must fit both plates on desktop or scroll cleanly; mobile natural height.
- Restore only these task hunks from session scratch to roll back. No commit/push,
  dependency install, production deployment, real media upload or paid task.

## Verification outcome

- Baseline failed waiting for presenter output despite a completed presenter job. Final
  27 page/flow/full-factory/output tests passed, zero failures/skips; final focused media
  rerun 2/2 passed after screenshot timing was made reveal-aware.
- Real local synthetic videos decode at 160x240, remain paused until explicit play and
  both play/pause successfully. Presenter stays mounted/ready during edit and after edit
  failure; exact source download, original retry/import and automatic once-only handoff
  remain. Unknown/NaN progress stays indeterminate; known 34%/62% is preserved.
- Media metadata alone cannot reveal, old detached events cannot reveal a replacement,
  corrupt media fails without perpetual flow, valid replacement recovers. Controlled
  deadline test fails unresolved decode honestly and verifies unmount clears its timer.
- Both themes 1280/390px, generating/editing/done, actual ProjectPage layout, independent
  non-overlapping plates, desktop fit, reduced motion animation:none/transition:0s and
  renderer Console empty. Screenshots wait for finite reveal transitions, not infinite
  decorative flow. No real upload, provider, paid task, account change or source edits.
- Biome lint (150 configured files), style-token guard, desktop typecheck/build and
  git diff whitespace check passed; existing >500kB chunk warning remains. No dependency
  install/lockfile, schema/backend/price changes, commit/push or deployment.
- Motif MIT notice is preserved in adapted source and adjacent license. An asset URL
  reference retains the complete license as an inlined text data URL in the renderer build
  (decoded build assertion passed; minification strips comments). No registry installer or motion dependency.
- Final artifacts in session scratch: project-video-ui-L43ryV (13 screenshots, result.json,
  electron.log), content-factory-ui-2tfxdM; logs project-video-panels-red.log,
  project-video-final-tests.log, project-video-final-screenshots.log and
  project-video-final-build.log. Synthetic WebM/browser decoding only; production codec
  or remote-CDN availability was not claimed tested. No remaining implementation blocker.

## Follow-up: shared smart-edit generation surface

Smart-edit queued/running job covers and the job-detail player reuse the same Motif
surface as project outputs. Compare copying local flow CSS (drift) with promoting the
already-tested overlay to shared UI (selected). Move component/style/MIT asset together,
export through components/ui.tsx, and preserve project decode semantics/tests. No new
dependency, API, billing, schema, source upload or generation action.

Only queued/running states animate. Planned/draft/review/failed/done are not generation;
unknown progress stays indeterminate. Keep status/duration/actions outside inert media.
Details poll only active jobs, stop on terminal/review states and reveal actual decoded
video without autoplay. Preserve playback/download/Jianying/delete/failed-reason actions.

Test real EditPage -> status refresh -> finished/failed/review controls -> job detail
active -> decoded result, no mutation/model calls on reads. Both themes desktop/390px,
reduced motion, Console/screenshots, local preview cleanup and existing project overlay
regressions, lint/tokens/typecheck/build and whitespace gates. Roll back only follow-up
hunks from session scratch; preserve unrelated concurrent runtime/transcription changes.

### Smart-edit shared surface verification

- Baseline reproduced smart-edit running covers without shared flow. Final 20 affected
  tests passed, zero failures/skips: smart-edit state journey, original selected-preview
  cleanup/black-opening path, project dual-video decode/reveal, pages and full factory.
- Actual EditPage queued/running/unknown covers animate; finite progress stays exact and
  unknown has no percentage. Planned/draft/review/failed/done do not animate. Poll updates
  restore completed play actions; detail active -> decoded local 160x240 video, failed
  error and original storyboard review remain. Terminal detail stops its added polling
  while the existing list refresh remains. No upload/task/model writes or autoplay.
- Overlay/style/MIT asset promoted unchanged to components/, exported by ui.tsx and used
  by both products; no content-factory import from smart-edit. Local preview and extraction
  surfaces are unchanged. Shared component can omit label for existing card progress UI.
- Dark/light desktop 1280/390px cards/details CDP: screenshots, no overflow or renderer
  Console errors. Reduced-motion flow animation is none; existing project reveal tests
  and MIT-inlined-build assertion pass. No extra dependency/lockfile/API/billing changes.
- Installed Biome (150 configured files), style tokens, desktop typecheck/build and git
  diff whitespace checks passed. One combined command timed out before producing checks;
  each was rerun successfully. Existing >500kB chunk warning only. No commit/push/deploy.
- Final session scratch evidence: smart-edit-generation-ui-XM1aU5,
  smart-edit-preview-WqPnWt, project-video-ui-klFcfb and content-factory-ui-i3c6MX; logs
  smart-edit-overlay-red.log, smart-edit-overlay-final-tests.log and
  smart-edit-overlay-final-build.log. No remaining implementation blocker.
