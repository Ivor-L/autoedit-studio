# Calendar integration candidate verification

## Candidate and preservation

This is an **uncommitted local integration candidate**, not a released feature or merged main. Desktop worktree: `/Users/Admin/Desktop/PI-Desktop-worktrees/nexcut-content-calendar-20261125`, branch `feat/content-calendar-integration`, HEAD `9e5afed`, including remote-main base `6943625`. Backend worktree: `/Users/Admin/Desktop/xiaoyi-recovered-20261106/SubscriptionSystem-worktrees/nexcut-calendar-integration`, branch `feat/nexcut-calendar-integration`, HEAD `52bb7d8`. Backend's known divergence from remote main remains unresolved; do not discard product history to manufacture a clean merge.

Session A's six files and session B's desktop/backend changes were snapshotted and integrated. Fourteen later source-file deltas were three-way merged. A subsequent complete tracked/untracked file and SHA256 comparison found no missing new files or further source deltas. Both source frontend worktrees and the source backend worktree were read-only. No commit, main merge, push, tag, deployment or real paid/provider request was performed.

## Observable implemented behavior

- Server-owned account-isolated manual calendar CRUD, direct topics, idea/topic click-add or drag into a date, month/week views and narrow date list. Failed reschedule preserves the previous date; cancellation retains sources, local projects and accepted jobs. Date means intended publication, not actual publishing.
- Agent quote -> explicit paid confirmation -> observable/recoverable job -> immutable draft review -> atomic separate calendar confirmation. Only current owned material can fill empty allowed dates; confirmed arrangements are never overwritten. Draft confirmation does not authorize video generation.
- Account-scoped mutation recovery persists exact request identity before sending. Creation/production replay the original key; revision-fenced updates first observe whether the original update succeeded. Reopening/account return never auto-dispatches a mutation. Inputs stay locked while the outcome is unresolved; storage failure blocks dispatch. Planning job and draft-confirm identities also persist.
- Optional compatible local project/calendar identities; associated projects route production back to the calendar rather than bypassing its admission domain. Server-side owned existing presenter root jobs can be linked and observed; only final owned video/merge output marks ready for review. Opening an already-associated local project relinks its known task.
- English/Chinese strings, shared UI controls and existing style tokens; no new dependency/environment install.

## Current capped production capability

The previous adapter blocker is resolved for the supported server-controlled **image-avatar** path. Calendar-owned workflow reservations replace, rather than supplement, presenter billing. Exact preview freezes configured prices/workflows, source/direction, owned voice/image, instance type and retry policy; actual generated audio is measured before lipsync and cannot exceed the accepted hard duration. Successful video cost settles within the reserved maximum, with unused credits refunded once. Accepted output remains billable after calendar cancellation; unknown provider outcomes retain their holds until reconciliation.

Renderer authorization requires `consentAvailable=true`, `productionAvailable=true`, `estimateOnly!=true`, and `durationIsHardMaximum=true`. Automatic generation remains default off and separately authorized. Worker off does not disable explicit manual production. Older estimates, missing configuration and unsupported video/opaque workflows cannot authorize a new task.

Backend HTTP linking of independently accepted presenter tasks is tested. A general UI picker for arbitrary existing presenter tasks/projects is not included; current desktop association reuses the known local project's job. No real provider media-quality or packaged-app validation is claimed. The historical 119/279 test counts below document the pre-adapter integration; current implementation/checks are in [capped production verification](20261125-calendar-production-verification.md).

## Checks actually executed

### Desktop

From the desktop worktree root:

```bash
node --test apps/desktop/test/content-factory-*.test.mjs \
  apps/desktop/test/content-discovery-*.test.mjs \
  apps/desktop/test/content-calendar-*.test.mjs \
  apps/desktop/test/nexcut-local.test.mjs \
  apps/desktop/test/nexcut-media*.test.mjs \
  apps/desktop/test/nexcut-hubs-account.test.mjs
node node_modules/@biomejs/biome/bin/biome lint
node scripts/check-style-tokens.mjs
node apps/desktop/node_modules/typescript/bin/tsc -p apps/desktop/tsconfig.json --noEmit
git diff --check
cd apps/desktop
node node_modules/electron-vite/bin/electron-vite.js build
```

**119/119 relevant tests passed**, including ten calendar test groups and a 13-scenario controlled Electron user path plus three planner lifecycle probes. Biome lint, style-token check, TypeScript, diff check and desktop production build passed. Build warns about an existing >500 kB renderer chunk; no build failure. Direct Node entrypoints deliberately reuse the existing dependency installation without rewriting shared pnpm shims.

Calendar user path covers source drag/save, failed/successful reschedule, confirmed cancellation/source retention, lost create acceptance across remount/account switch, quoted AI plan lost-response replay and separate draft application, free preset save, explicit production confirmation, lost production acceptance across remount with the same key, storage failure before dispatch, account clearing, and estimate-only confirmation refusal. Recovery units cover malformed records, account isolation, unresolved identity fencing, accepted PUT observation and conflicting revisions.

Controlled Electron/CDP generated desktop 1280px and narrow 390px screenshots in English/Chinese and worker-off mode. Tests asserted no horizontal overflow and no captured renderer console errors; screenshots were also visually reviewed. Fixtures replace only external IPC/network outcomes and block real HTTP(S); they do not test installed app, signed packaging, actual engine forwarding or real backend/provider quality.

### Backend

**279/279 passed**: 71 calendar cases plus 208 discovery/automation/content/billing/edit-plan/catalog/gateway regressions. Shared Python venv, dotenv disabled, isolated SQLite, mocked model/provider edges, no live lifespan/paid service. See backend `docs/20261125-calendar-backend-verification.md` for the full isolated command and capability analysis.

Additive migration `20261125calendar` chains after `20261125automation`. Isolated Alembic Operations upgrade/downgrade, metadata comparison and five-table write/read regression passed. Python syntax and backend `git diff --check` passed. Full historical PostgreSQL migration and PostgreSQL concurrency were not run.

### Evidence location

Session scratch: `/Users/Admin/.pi-desktop/scratch/a42bb61c-fa01-4fe5-acfb-4a5ebf75ce93` (temporary; not committed project data).

- `calendar-integrated-final.log`: 119 desktop tests.
- `calendar-recovery-tests.log`: seven targeted calendar groups before adding the three project regressions.
- `calendar-static-build-final.log`: lint/style/type/diff/build.
- `calendar-all-final.log`: 279 backend tests.
- `content-calendar-ui-WWjtTu/`: controlled desktop/narrow/localized calendar and estimate-only dialog CDP screenshots.
- `calendar-screenshot-review.html`: local screenshot review sheet.
- Source snapshot manifests and late-merge manifests preserve imported hashes.

## Single review pass and fixes

A bounded read-only review found three concrete lifecycle defects. All were fixed and covered by regression tests, without another broad review pass:

1. An authentication/scope/availability rejection of a replay does not resolve a previous unknown outcome. The editor keeps the frozen outbox identity and input lock; the planner keeps `attempted=true` and prevents discarding the original admission. Successful same-key recovery is required before clearing it.
2. Unmounted planner admission/apply completions cannot write persisted job/confirmation state. Pre-dispatch identities remain available to the new instance; delayed old responses cannot resurrect cleared jobs or overwrite newer recovery state.
3. Calendar project opening owns an AbortSignal tied to the editor/account lifetime. Loading, local project/script creation and link response continuations check cancellation before subsequent mutations/navigation. Existing non-calendar project creation remains backward-compatible via an optional signal.

The controlled Electron fixture covers 13 user-path scenarios plus three focused planner lifecycle probes (replay 401, late admission and late apply). Three project-service regressions verify late cancelled links cannot mutate/navigate, successful owned linking still works, and cancelled creation inserts no local project/script. Full desktop regression after fixes is 119/119; backend code is unchanged from its 279-test run.

## Release boundaries and rollback

Do not treat local candidate tests as PR integration/main/deployment acceptance. No `main` merge has been performed on this incomplete candidate. Rebase/non-destructive integration against then-current main, a known tested commit and required release gates remain necessary before landing. Resolve backend history divergence separately without dropping existing features.

Unsupported or unconfigured production remains fail-closed; the capped image adapter is now implemented and verified offline (see current verification). Before shipping, validate production PostgreSQL migrations/concurrency, engine forwarding/packaged CSP and actual bounded provider behavior. Disable worker/admission on rollback; preserve calendar rows, sources, immutable jobs, billing and accepted-task observation. Additive schema and optional local JSON fields do not require destructive data rewrites.
