# Historical smart-edit task action repair

## Goal and confirmed cause

Restore an actionable task list for historical planned/draft entries without deleting user
work, repeating paid production or interrupting the active engine render. Desktop worktree:
nexcut-runtime-integration-20261126; all unrelated dirty changes are preserved.

Read-only live engine inspection found two planned entries (calib-mg and aiexplain-example),
with 15 and 7 saved scenes respectively, but no persisted job.json. The engine synthesizes
planned from plan.json; it is not a queued worker task. JobCard rendered actions only for
done/failed/review, leaving these cards without inspection or deletion. Engine confirm_render
accepts only a persisted review job; treating a historical plan as review would fail.

## Alternatives, compatibility and scope

1. Expose render on planned using the existing endpoint: rejected by the verified engine
   status contract; would also omit legacy billing/source/resume admission metadata.
2. Restore inspect/delete, label legacy states accurately, read-only saved storyboard and
   explain the continuation boundary: selected minimal reversible desktop repair.
3. Add validated legacy admission to the engine: separate follow-up, with billing/path/input
   validation and activation after active work has safely finished. Not implemented here.

Use the existing engine IPC/HTTP endpoints and shared Buttons. No new dependency, lockfile,
schema, API, pricing, Next/Prisma/Supabase/n8n integration or engine source/runtime change.

## Milestones and acceptance

1. Reproduce missing legacy actions in the actual smart-edit component fixture (failed first).
2. Restore legacy inspect/delete, visible non-hover actions, bounded per-card mutation lock,
   second-click confirmation, failure retention and unmount fence; keep active jobs protected.
3. Validate saved-storyboard reads, ordinary review rendering and existing preview/media flows;
   run CDP bilingual dark/light 1280/390px screenshots, keyboard, Console and static/build checks.

## Risks and rollback

- Deletion removes the engine-owned job files per the existing endpoint; it is destructive
  and always explicit/confirmed. No live task deletion was used for acceptance.
- Never infer that an old plan is safely resumable or automatically recreate paid work.
- Preserve current render and original user data; do not restart the engine to activate code.
- Roll back only these repair hunks using smart-edit-stuck-before snapshots in session scratch.
  No reset, dependency reinstall, source migration or cross-worktree write.

## Verification outcome

- Baseline failed at planned historical tasks exposing view/delete. Final regression: 10 tests
  passed (smart-edit generation/recovery, selected-video preview, engine transport). Additional
  final UI rerun passed after native keyboard confirmation assertions were added.
- Recovery covers both locales, exact saved scene text, read-only legacy detail/no writes,
  two-click deletion, 409 retaining card/error after pointer leave, held duplicate deletion
  singleflight, other jobs preserved, draft deletion, active-job denial, unmount late response,
  and explicit same-id normal review render. All mutations were at simulated external edges.
- CDP dark/light desktop 1280 and narrow 390px, zh/en list/detail screenshots; Enter arms delete
  with focus-visible, no deletion on first activation, no layout overflow or Console errors.
  Existing true media decode, no autoplay, reduced motion and source-preview safety remain.
- Installed Biome lint (150 configured files), style-token guard and desktop typecheck passed.
  Final desktop build passed in 17.36s with only the pre-existing >500kB chunk warning.
  Root pnpm lint wrapper is not claimed because the host dependency tree is linked.
- Read-only live renderer confirms the current Smart edit route has Legacy plan and View
  storyboard/Delete actions. No live deletion/render click or real account/model request.
- Evidence in session scratch: smart-edit-stuck-red.log, smart-edit-stuck-final-tests.log,
  smart-edit-stuck-final-ui.log, smart-edit-stuck-final-static.log, smart-edit-stuck-final-build.log,
  smart-edit-generation-ui-ePtDhI, smart-edit-preview-zAFhcX and smart-edit-stuck-gallery.html.
- No commit/push/tag, backend deployment, package release or engine restart. This is local
  uncommitted worktree verification, not a PR/release integration candidate.

## Remaining continuation boundary

Historical plan-only entries are inspectable/deletable but cannot directly resume with the
current engine. A safe engine admission upgrade has not been implemented or activated; do
not claim otherwise. The currently active user render was not interrupted.
