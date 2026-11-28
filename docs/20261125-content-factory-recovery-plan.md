# Content factory recovery plan

## Goal and scope

Resume the interrupted NexCut task without changing the running primary checkout.
Keep the recovered combined projects/ideas page, compact project stage cards,
read-before-use idea details, local media caching and understated built-in style labels.
Complete the missing radar management UI: watched creators and keywords as cards,
collected counts, drill-down to matching ideas, and top-right add/settings dialogs.
No production deployment, paid-provider calls, schema migration or git publishing.

## Baseline and alternatives

The primary checkout contains 36 interrupted task files on top of `9e5afed`.
They are snapshotted into a dedicated worktree based on current `origin/main`
(`6943625`) plus the two existing prerequisite commits. The source checkout stays intact.

1. Keep the flat radar form with added card summaries: lowest code churn, but duplicates
   controls and does not meet the requested management-first interaction.
2. Use a card management page with bounded add/settings dialogs (selected): reuse the
   existing cloud API, modal, primitives, cost preview and collection polling. Extract
   pure config/matching logic for deterministic tests; preserve explicit paid confirmation.

The selected option is compatible with Electron/React, existing renderer-to-engine
HTTP and local IPC contracts. Next.js/Prisma/Supabase/n8n are not changed. Radar prices
and charges remain backend-configured; no new paid feature or hardcoded charge is added.
Backend POC confirms creator saves require id/platform/name/accountRef, a 20-character
intro minimum, Chinese platform wire values and canonical schedule strings.

## Milestones

1. Preserve interrupted files; read scoped policies/specs; run baseline tests.
2. Complete radar cards, count/filter model, add/settings dialogs, retry/error states,
   run confirmation/progress and zh/en labels; verify recovered detail/cache behavior.
3. Run targeted model/SSR/service tests, renderer typecheck/lint/build and isolated
   Electron user-path tests. Check desktop/narrow layouts, console and key interactions.

## Risks and rollback

- Async save/run results must not update an unmounted view; serialize mutations and
  retain the last saved config when a save fails.
- Saved creator metadata and unknown compatible fields must not be discarded.
- Source counts describe the loaded idea library (up to the existing 500-item cap),
  not an invented lifetime total. Match source labels/types/platforms, not title text.
- Never use the user's real running app/profile, tokens or production provider as a test fixture.
- Keep external URL/path/media security boundaries and delete confirmation unchanged.
- Roll back by leaving this worktree unused; no primary files or user data are overwritten.

## Acceptance

- Add box, projects then ideas share one page; no redundant factory hub tab.
- Opening an idea only reads details; choosing it opens/creates the project once.
- Project cards are compact and show the active stage icon without media.
- Radar opens as management cards; add/settings open on request; save/retry/delete and
  creator metadata persist correctly; card drill-down shows only matching existing ideas.
- Collection needs a backend quote and explicit confirmation; no duplicate submit;
  completion refreshes ideas; failures remain visible and retryable.
- Cached covers/videos remain available locally, with guarded fallback and cleanup.
- Relevant tests and isolated user paths pass; any environment limits are recorded.

## Entry-flow refinement (user feedback)

The preceding implementation split manual ideas from projects unnecessarily. Refine the
same request worktree without touching the primary checkout:

- Manual text submission creates the cloud source and its one local project at once;
  pasted links show pending cards, then associate the parsed source with one project.
- The landing page contains only the add box and one project grid. Remove New project,
  its dialog and the separate lower idea section. Existing unlinked manual sources remain
  reachable in the same grid and open their project directly without a Use step.
- Radar collections remain read-before-use inside the radar tab; using a result adds its
  project to the same landing grid. Existing local projects are never dropped.
- Writing style cards are a single keyboard-accessible detail entry, with no hover action
  overlay. Remove explicit mini-program synchronization. Use/distill/open-folder actions
  live in the detail header's top-right area. Cloud generation still receives the local
  profile through its existing contract; no backend or mini-program change is required.

Alternatives: keep two synchronized lists (rejected: duplicate concepts/actions), or use one
project projection with radar-only source browsing (selected). Existing IDs and persistence
remain compatible; source data is not migrated or deleted on load. Manual project deletion
must not recreate a card from its remaining source. No new paid capabilities or prices.

Acceptance adds text/link -> exactly one project, no separate create-project action or
lower idea list, radar detail/use still works, direct style-card activation by mouse/keyboard,
no mini-program sync controls/network writes, detail actions still work. Cover these with
SSR/service and isolated Electron user paths, plus desktop/narrow layout checks.
Rollback is the per-file snapshot in session scratch; never overwrite concurrent edits.

## Validation record

Task candidate: `feat/content-factory-recovery`, uncommitted changes on `9e5afed`.
Base main: `6943625`; base is an ancestor of the task candidate. No commit/push/merge.

- Final combined Node tests: 91 passed, 0 failed, 0 skipped. Includes content-factory
  cloud/flows/pages/schedule/store/cache/modal/radar/Electron user path; media service,
  trusted-frame IPC and renderer regression; navigation, account, writing styles and bootstrap.
- A concurrent use-idea regression was reproduced first (two project ids) and fixed;
  one idea now shares its in-flight project creation.
- Desktop TypeScript: `node .../typescript/bin/tsc -p apps/desktop/tsconfig.json --noEmit` passed.
- Biome lint, style token check and `git diff --check` passed.
- Final `electron-vite build` passed (existing chunk-size warnings only).
- Isolated Electron fixtures cover desktop and 640px radar layouts. CDP additionally
  confirmed cards/forms-on-request, add-dialog interaction, no horizontal overflow,
  and no captured JavaScript console exceptions on the controlled fixture.
- No real account, paid collection/model call, production service or release packaging test.

Environment/baseline limitations, not reported as passing:

- pnpm 12 refused the linked dependency environment and attempted automatic hoisting.
  No new dependencies were installed; authoritative local compiler/builder/test executables
  were used instead. Rewritten shared bin shims were restored to the primary checkout;
  original tsc/Electron version commands work and task paths no longer occur in those shims.
- Full Host smoke reported `E2E-019-path-sandbox: FILE_NOT_FOUND` and `revision not found`;
  the identical failures were reproduced in the original checkout using the same existing
  Host binary. Live-model scenarios were intentionally skipped without API credentials.
- Startup-watchdog has a stale PI-Desktop-branded locale assertion; the same assertion
  fails in the original checkout. The other 35 checks in that boundary batch passed.
- Full boot probe was attempted with isolated profile/Documents/network. Its session-list
  probe requires an unconfigured provider list, but NexCut startup automatically configures
  its provider. It therefore did not pass. Startup also logs the previously reported
  `autoedit.studio` plugin missing `onProviderOAuth` hook. Neither unrelated contract was
  changed here; a normal installed-app/packaging qualification remains outstanding.

Media hardening now has regression coverage for symlink containment, public HTTPS and
redirect policy, atomic streaming limits/deadline, delete/in-flight cancellation, malformed
scheme URLs, disk-only rediscovery, local-load fallback, and cross-id/unmount races.
Additional image-note pictures remain remote-only; only the cover and opened video cache.

## Entry-flow refinement validation

- Combined regression suite: 94 passed, 0 failed, 0 skipped. Includes manual text/link
  association, duplicate input guard, one-grid projection, source-aware deletion and
  failure retry, radar-only source browsing, and local-only writing-style details.
- Full isolated Electron user path and media renderer regression passed. Keyboard/pointer
  activation reaches the style detail; the header retains use/distill/folder operations;
  no explicit style POST/PUT sync is dispatched.
- CDP at 1440px and 640px confirmed one project grid, no New project action/lower idea
  list, one detail button per style card, right-aligned detail tools, no horizontal
  overflow and no captured JavaScript exceptions. Screenshots are in session scratch.
- Desktop TypeScript, Biome lint, style token check, diff check and final electron-vite
  production build passed. Build retains existing chunk-size warnings.
- Original 36 interrupted primary-checkout files remain unchanged. No real account,
  paid provider/collection call, commit, push, merge, install or production deployment.
- Full Host smoke/normal installed startup were not rerun for this renderer refinement;
  the earlier independently reproduced baseline limitations remain as recorded above.

## Tech Debt

Root AGENTS.md is authoritative over older delivery documents that still mandate
unsolicited commits or local-main integration. No such steps are performed here.
The existing idea API caps one loaded library at 500 entries; counts must identify that
scope rather than claim an authoritative backend lifetime count.
