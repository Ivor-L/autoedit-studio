# Calendar project candidates and drag-only scheduling

> Historical implementation/verification record. The later
> [calendar editor follow-up](20261127-calendar-simple-editor-plan.md) supersedes inline
> sidebar creation and scheduled metadata: the top Add a topic action is now the only
> calendar creation entry; candidates are title-only. Project-library creation is unchanged.

## Goal and scope

The calendar candidate list must contain intentional local projects and recommended topics,
not the raw collected inspiration library. Remove the selected-day sidebar add button and
per-candidate add buttons; preserve dragging into a date followed by explicit save. Preserve
top-level direct schedule creation, existing calendar entries, admission/recovery and billing.
This explicitly authorized runtime worktree has unrelated changes; keep all of them. No
commit/push, server mutation outside isolated tests, worker activation or paid calls.

## Alternatives and minimal investigation

1. Filter listInspirations to manual records: excludes radar but still omits local-only
   projects and can duplicate recommendation projects. Rejected.
2. Subscribe to the existing factory project store and combine with owned latest/saved
   recommendations. Selected. Deduplicate recommendations with an existing project; a
   deliberately chosen radar source is eligible only through its actual project.

POC from source: ContentProject has stable id/inspirationId/recommendationId/topicBrief;
CalendarInput already accepts projectId with one optional canonical source identity.
useFactory provides reactive persisted project reads. No schema, dependencies, Next/Prisma/
Supabase/n8n or backend API change is needed in this Electron/React implementation.
Drags carry only kind/id and are resolved against current candidates, never arbitrary data.

## Milestones

1. Snapshot affected files; test project/recommendation deduplication, unknown/raw source
   rejection and existing project linkage using the existing calendar contract.
2. Replace the full-library read with the factory store, project drag identity and one
   candidate projection used by both list and drop; remove duplicate add buttons. Inline
   user additions must create a project, not an orphan inspiration. Update localized copy.
3. Verify project and recommendation drags, exact source/project fields, scheduled badges,
   search, empty state, account-switch fencing, disabled/recovery behavior and no automatic
   paid work. Run calendar and factory regressions, lint/type/build and CDP desktop/narrow.

## Risks, rollback and acceptance

- Local project id is an association, not proof of paid generation or artifact ownership.
- Existing source/topic identity stays canonical; retain automatic-generation-off defaults.
- Exclude foreign-account calendar-linked projects and merge duplicate candidate identities.
- Preserve user sources/projects when cancelling a calendar arrangement.
- No raw library GET is needed by the calendar pool; many collected records cannot flood it.
- Save failure retains input; opening and dragging cannot silently submit a schedule.
- Roll back only task hunks from the scratch snapshot. Do not reset or restore whole files.
- Tests must reject raw/unknown drag ids, prove the removed controls are absent, and retain
  existing production/revision/idempotency coverage. No real provider acceptance is claimed.

## Verification outcome

- Baseline tests failed on the previous raw-source drag/old pool contract before the fix.
- 29 final calendar/model/project/recovery/page/full-factory tests passed, zero failures
  or skips. Includes 200 excluded collected sources, no raw-library GET, unknown/raw drag
  rejection, stable project payload, recommendation drop, search/empty, scheduled badge,
  cancellation retention, no duplicate project on open, inline double-submit and account
  switch; existing admission/revision/idempotency/capped-production tests remain green.
- Direct installed Biome lint (150 files), style-token check, desktop typecheck, desktop
  build and git diff whitespace check passed. The existing large-chunk build warning remains.
  Normal root pnpm lint wrapper remains unavailable with shared linked dependencies; no
  dependency reinstall or lockfile change was used.
- CDP desktop 1280px and narrow 390px, English/Chinese screenshots, candidate-list bounds,
  no removed add buttons and zero captured renderer errors passed. Factory additionally
  covers both themes at 1280/1024/390px. Browser inspection confirms project/topic identities
  and draggable cards, no per-card/selected-date add buttons, no console messages.
- Artifacts in session scratch: `content-calendar-ui-mMoUZO`, `content-factory-ui-x0yAIQ`,
  `calendar-pool-final-tests.log`, `calendar-pool-build.log`, `calendar-pool-before.log`.
- No schema/dependency/backend/pricing change, no real collection/model/production run,
  no worker enablement, no user schedule modification, commit, push, deployment or merge.
