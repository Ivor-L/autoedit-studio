# Content source navigation, metadata and loading states

## Goal / scope
Fix the missing detail return affordance, expose source interaction/publication data
on list cards, expose followed creator follower counts when available, and provide
first-load skeletons across the content factory and related asset/detail surfaces.
Preserve unrelated local edits, data, source attribution, quote/consent and paid flows.
Authorized scope is the existing running worktree; no commit, push, deployment or
production/paid collection. Parent owns source/detail/radar metrics; skeleton task
owns disjoint page loading components and shared skeleton primitive.

## Alternatives and compatibility
1. Keep metrics only inside detail and add more text help: insufficient for scanning.
2. Shared compact metric/date renderer, local text/search/order controls, sticky detail
   toolbar and first-load-only structural skeletons: selected. Reuses React/shared
   controls, preserves cloud DTO compatibility with additive optional creator metadata.

POC: inspiration endpoint has likes/collects/comments/shares/publishedAt, but inspected
current records can have null publication time. Radar creator config currently has no
follower count. Missing metrics stay unknown, never zero; collectedAt is never used as
publishedAt. Optional followerCount is display-ready, no fabricated profile data or
automatic provider call. Actual follower population requires a future backend/collector
change; no other repository is modified in this renderer task. Next/Prisma/Supabase/
n8n are not involved; no new billing feature, migration or third-party integration.

## Milestones
1. Inspect live response field shape only, retain current files and document boundaries.
2. Add shared count/date presentation and pure filtering/sorting; retain zeros/missing
   semantics. Sticky text Back button, scroll-to-top entry, preserved radar navigation.
3. Add first-load skeleton variants for pages/details: hide on cache/data/error, keep
   toolbar/actions accessible, never add delays or reintroduce eight blocking cards.
4. Unit + real renderer tests, source/creator config preservation, scroll/back/search/
   sorting interactions, loading->success/error/cache states, desktop/390px CDP and
   screenshots/console checks, typecheck/lint/build.

## Risks / rollback
- Additive creator count must not erase previous config or be inferred from titles.
- Partial pages/cache data must not be hidden by skeletons; failure clears loading.
- Sticky return toolbar remains visible across long text/video and narrow layouts.
- Sorting is client-side over the bounded fetched library, not a global backend query.
- Rollback only this task's hunks/files; never reset existing worktree changes.

## Acceptance
Return is visible and clickable after scrolling; back retains source filters and entry.
Cards show all four metrics and original publication date or explicit unknown. Text
search/title-author and date/like/save order preserve source selection/deletion behavior.
Creator cards show provided followers (including real zero) or unavailable data.
All affected first-load views have purposeful skeletons; warm/error views do not mask
content. Tests/static/build and desktop/narrow CDP pass; real data gaps are reported.


## Verification outcome

- 52 distinct targeted tests passed: 12 page first-frame regressions, 5 radar attribution/
  optional metadata tests, 4 source metadata/search/order tests, complete factory Electron
  journey, media-cache renderer journey, dedicated ten-surface loading-state journey,
  and 28 adjacent cloud/cache/discovery/calendar regressions. No failures/skips.
- Full factory fixture checks text Back after scrolling, initial scroll reset, retained
  order, metadata counts/date, creator follower count and missing state, author search,
  like ordering, original source attribution and existing paid confirmation behavior.
- Loading fixture holds ten real read surfaces (source list, radar, avatars, styles,
  recommendations, calendar, automatic collection, history, notices, style detail),
  resolves success/error, and verifies skeleton disappearance. Warm cache survives read
  failure without being masked. CDP captures five skeleton variants at 1280/390px and
  checks reduced-motion animation is disabled, no overflow or captured console errors.
- Source detail and metadata list have dedicated 1280/390px CDP screenshots; the back
  button remains visible after scrolling 650px. Browser preview also confirmed return
  y=10px, card interactions/publication date, known/unknown followers and no overflow.
- Final direct Biome lint (150 files), style-token check, desktop typecheck and desktop
  build passed. Existing chunk-size warning retained; no dependencies/lockfile changed.
  `git diff --check` passed; prior flow/project-progress changes remain byte-identical.
- Artifacts in session scratch: `content-factory-ui-T6xDKN`,
  `content-factory-loading-ui-cZGp7U`, `nexcut-media-renderer-HJ0o0x`,
  `content-discovery-ui-AkbZNB`, `content-discovery-phase2-ui-hILWsD`,
  `content-discovery-phase3-ui-E04U5N`, `content-calendar-ui-ysJovw`, metadata-* logs.
- Live response validation read only the current API response field shapes: source
  interaction fields exist; inspected sources had null publishedAt; current creator
  config has no followerCount. Rendering for supplied values is complete and tested,
  but actual missing publication/follower data is not backfilled. This is a genuine
  backend/collector data limitation, not a manufactured renderer value. No additional
  provider collection, production mutation, price change, commit, push or deployment.

## Remaining data boundary
The API/collector must supply original publishedAt and creator followerCount to show
missing live values. This task does not operate another repository, create a scraper,
charge a provider, or substitute collection time/fake counts. Current UI shows an
explicit unavailable state and remains backward-compatible with old records.
