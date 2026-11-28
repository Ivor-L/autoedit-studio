# Content factory progressive setup simplification

## Goal and scope
Make manual creation and existing content the first visible surface. Keep setup,
collection and recurring paid authorization separate. Authorized local delivery is
in the running `nexcut-runtime-integration-20261126` worktree; preserve its existing
runtime/engine work. No commit, push, main merge, dependency install or paid job.

## Alternatives and compatibility
1. Split the existing long form into a wizard: small diff, but still requires every
   decision before users see content. Rejected.
2. Content-first workspace, explicit compact direction dialog, collapsed automation
   management and optional AI keyword help. Selected: preserves the React/Electron
   client, existing cloud DTOs, immutable direction revisions and paid confirmation.

No Next.js, Prisma, Supabase, n8n, schema, IPC or backend changes. No new paid
capability or price. Existing quotes, configured credit owners and opt-in schedules
remain authoritative. The existing direction contract requires name, identity,
audience and platform; expose missing context on explicit save rather than inventing
facts or weakening the server contract. Manual creation remains setup-free.

POC: existing renderer has independent direction save, plan quote/run, radar save/run
and automation preview/consent boundaries. Existing isolated Electron fixtures can
exercise real components with only network/native edges replaced and CDP at
1280/390px. Portal modal also renders inline during SSR.

## Milestones
1. Record existing state, plan and acceptance scenarios.
2. Move preferences below working content, never auto-open setup, simplify labels;
   direction modal has one first input, progressive context, optional advanced fields.
3. Collapse automation management without hiding authorization caps inside its editor;
   AI keyword suggestions are optional; weekdays have human-readable names.
4. Update and run representative interaction/client regressions, lint/type checks,
   renderer build and desktop/narrow CDP with screenshots and console-error checks.

## Risks and rollback
- Keep direction editor lifecycle mounted for accepted/recoverable jobs. Closing must
  preserve edits; quote/review actions remain independent and revision-safe.
- Account switches clear scoped data/consent; avoid duplicate requests and mutations.
- Hidden controls must not be focusable; modal actions remain scroll-reachable.
- Existing advanced preferences/keywords/styles remain editable and are never cleared.
- Rollback only task hunks against the saved pre-task snapshots, not existing changes.

## Acceptance
- On first open, manual input/content and navigation precede settings. No forced form.
- Setup/closing/reading performs no paid submission or implicit collection opt-in.
- Direction form uses plain labels; initial validation is quiet, missing required
  context opens and focuses on submit; draft and revision conflict remain recoverable.
- Automation summary is compact; explicit settings reveal usage, history and budget
  authorization; actual recurring consent and server-owned execution remain explicit.
- English/Chinese, desktop/narrow layouts, no horizontal overflow or console errors.

## Tech debt
The backend still requires a complete recommendation profile. Truly saving a theme
with optional identity/audience needs a separate cross-repository API change; this
UI task does not fabricate defaults or silently change persisted semantics.


## Verification outcome

- 58 focused client/store/flow/radar/schedule/account tests passed.
- 20 final direction/automation/diff/page/full-factory tests passed, including
  actual isolated Electron interactions, CDP 1280/390px screenshots, no horizontal
  overflow, no captured renderer console errors, focus restoration, incomplete
  context gating, draft/revision recovery and explicit paid consent.
- 4 adjacent calendar and phase-two discovery tests passed. The initial full-factory
  fixture still used old labels; after updating its user-facing selectors the final
  full-factory path passed (included in the 20 above). Total distinct tests: 82.
- `node node_modules/@biomejs/biome/bin/biome lint`: passed, 150 files.
- `node scripts/check-style-tokens.mjs`: passed.
- `npm --prefix apps/desktop run typecheck`: passed after final code changes.
- `npm --prefix apps/desktop run build`: passed after final code changes; existing
  >500kB chunk warning retained, no dependency or lockfile change.
- `git diff --check`: passed. Existing cloud/flows/projectProgress modifications
  match the pre-task snapshots byte-for-byte. Other runtime work is untouched.

The root `npm run lint` entry cannot run through this installed pnpm version because
its shared node_modules is a symlink. The two actual lint commands were executed
successfully directly; no dependency reinstall or lockfile edit was performed.

Artifacts are session scratch outputs under `content-discovery-ui-I3FLqS`,
`content-discovery-phase3-ui-FQXYnw`, `content-factory-ui-C716dx`,
`content-calendar-ui-zvkCwk`, and `content-discovery-phase2-ui-IhutAz`.
The actual dev server at localhost:5173 serves the updated content-first source.
Manual Browser preview inspected Chinese home and direction dialog using isolated
synthetic data. Browser Emulation override is unavailable; the automated Electron
CDP checks provide the 390px evidence. No real collection/provider/credit mutation,
production deployment, commit or push. Backend-required recommendation context is
still required on save; theme-only server persistence is not part of this UI change.


## Follow-up: compact navigation and header settings

User feedback: the pill navigation stretches across the page, and settings should
live at the top right. Use `justify-self: start`, intrinsic width and bounded wrapping
only for this workspace's shared SegmentedControl. Move content preferences and the
account-scoped automatic-collection trigger to the header; remove the duplicate
Find material action and footer rows. Automatic management uses the existing Modal,
with editor/pause close fences, focus return, lazy detail/history and unchanged quotes.
Alternative: a right-aligned inline expansion still disturbs the content layout;
a portal dialog is preferred. No data/API/pricing/dependency change. Rollback only
these toolbar/style/test hunks. CDP must assert the desktop track is materially narrower
than the workspace, both controls are in the header and mobile has no overflow;
representative direction/automation interactions and build/static gates are rerun.


## Follow-up: compact watched keywords

Replace only keyword source cards with wrapping text chips: keyword and attributed
item count, no decorative search icon, repeated platform row or large minimum height.
Creator/account cards are unchanged. Keyword filters remain explicit read-only actions;
source removal keeps the existing two-click confirmation and preserves collected data.
No source config migration or collection/pricing behavior change. Test actual keyword
filter/clear/delete flows, no repeated icon, <=48px height, desktop/narrow wrapping and
existing full-factory lifecycle. Roll back only these renderer/style/test hunks.


## Toolbar and keyword follow-up verification

- 15 automation/page/full-factory tests passed, including real chip filtering,
  clear/delete, no icon/platform row, 36px chip height, explicit management modal
  navigation/close/focus and preserved paid confirmation/account fences.
- 13 direction/radar/schedule tests passed. CDP at 1280/390px asserts compact
  header navigation, top-right settings, chip height <=48px, no overflow and captures
  screenshots. Renderer errors are checked in automated fixtures.
- Direct Biome lint (150 files), style-token check, desktop typecheck and desktop
  build passed on final code. Existing chunk-size warning remains. No dependencies,
  schema, prices or host contracts changed. `git diff --check` passed.
- Isolated browser inspection: Chinese radar keyword chip is 36px high; tab track
  is about 297px in a 962px workspace, and both settings are in the header. No keyword
  decorative icon remains. No user/production mutation or paid call was performed.
- Session artifacts: `content-factory-ui-ipxH5S` (including radar-keywords-1280.png
  and radar-keywords-390.png), `content-discovery-ui-FRwLC1`, and
  `content-discovery-phase3-ui-wNklWb` in session scratch. No commit/push/deployment.


## Follow-up: remove explanatory clutter

Recommendation landing pages show one actionable empty state, not simultaneous
privacy, missing-profile, empty-library and free-feedback paragraphs. Missing content
preferences open the existing editor through a callback; missing material uses the
existing radar entry. Privacy/data-scope details move to a collapsed section in the
AI quote confirmation; actual prices/confirmation remain explicit. Saved/ignored
libraries also omit the repeated free-read disclaimer.

Automatic collection opens a compact purpose/status overview. Explain its unavailable
worker state plainly and offer the existing manual-material route; pre-configuration
is clearly distinct from enabling. Keep operational usage/UTC/raw timestamps behind
Costs and usage. Existing schedule stages/time remain summarized; editing, caps,
worker/legacy fences, consent, records and messages remain reachable and unchanged.
No server worker activation or schema/pricing/DTO change. Alternative: merely shorten
all existing paragraphs leaves the same competing blocks; move secondary facts to
contextual disclosure instead. Rollback only these presentation/callback/test hunks.

Acceptance: no standing AI data/free-feedback assurances in recommendation pages;
one empty state with one action; unavailable automatic collection has clear purpose
and manual fallback, collapsed counters; existing quote/confirm/account/recovery
paths pass; desktop/390px screenshots have no overflow or renderer errors.


## Explanatory-clutter follow-up verification

- 9 discovery/phase-two/phase-three tests passed, including real empty-state editor
  entry, single state/action, absent standing disclaimers, quote data-scope disclosure,
  material fallback without mutation, usage disclosure, budget/worker/legacy fences,
  quote/confirm/replay and account isolation.
- 23 client/page/full-factory tests passed. Total for this follow-up: 32.
- Isolated Electron CDP generated desktop/390px screenshots for Chinese/English
  empty recommendations and automatic-collection unavailable/default/preview/history;
  no horizontal overflow or captured console errors. Actual provider/native edges
  were simulated, no user or production data mutated.
- Direct Biome lint (150 files), style-token check, desktop typecheck and build
  passed on final code. Existing chunk-size warning remains. No dependency, backend,
  worker enablement, price, schema or data ownership changes. Whitespace check passed.
- Chinese Browser inspection confirmed one recommendation empty state and no standing
  payload/free-feedback explanations. Automatic-collection dialog is 620px wide,
  usage initially collapsed and no UTC text in its overview. Screenshots/logs are in
  session scratch: `content-discovery-ui-rYnTFI`, `content-discovery-phase2-ui-MyrRlk`,
  `content-discovery-phase3-ui-NQoeJX`, and `content-factory-ui-33iEhU`.
- Existing cloud/flow/progress files still match the saved pre-task snapshots. Current
  dev service serves the change; no commit, push, release or real paid job.
- Worker availability still comes from the backend. UI clarification does not make
  an unavailable service available; actual enabling requires an explicit operations task.


## Follow-up: immediate content, bounded reads and simple scheduling

Observed roots: inspiration pagination publishes only after all pages finish; homepage
always renders eight skeletons while remote loading even when local projects already
exist; renderer status reads have no short deadline (Main transport can wait 120s).

Choose progressive paged reads plus account-scoped warm cache and existing-project-first
rendering, not a larger full-page skeleton or a new persistent user-data cache. Read-only
calls get bounded abort-aware deadlines; hook lifecycle fences delayed/account responses,
coalesces reads and never overwrites edits made during a refresh. Existing local projects
must render without awaiting cloud list; source pages publish as they arrive. Failed reads
keep content with explicit retry; no mutation is automatically retried.

Remove numeric caps, timezone, stage selection and topic-count controls from automatic
collection editing; keep enable, frequency/day/time and notification. Existing saved
stage/timezone/authorization values and legacy defaults remain unchanged, never silently
expanded. Only actual server price and recurring execution consent remain in confirmation.
Removing backend authorization enforcement is not implied by removing its UI inputs.
No hardcoded final price or new paid feature. The unavailable worker remains unavailable.

Remove the saved-recommendations heading and combine filters/generation in one row.
Validate held first/later page, partial failure/retry, local-project-first/no skeletons,
status timeout/retry/stale response/account/unmount, new simple scheduling controls,
exact DTO/quote/consent safety, source pagination limits and desktop/390px CDP.
Rollback task hunks only, preserving pre-existing runtime and cloud/flow modifications.


## Immediate-content and simple-schedule verification

- 49 final client/cloud/store/flow/discovery/automation tests passed, plus 15 final
  cache/page/full-factory tests: 64 distinct relevant tests, zero failures/skips.
- New cases: held initial source read with visible local project/no skeletons; first
  page appears before held second page; later-page failure retains both local/source
  content and explicit retry; read timeout aborts even non-cooperating transports;
  pre-abort sends nothing; repeated cursor cannot loop. Status timeout ends loading,
  retry succeeds and old response cannot overwrite its state.
- Real hook probe: immediate cached data, single-flight reads, local-edit protection,
  one trailing refresh after concurrent edits/explicit refresh, progressive publication,
  unmount cancellation and no stale cache write. One bounded read-only review found
  trailing-refresh and failed-local-load skeleton issues; fixed and retested, no extra
  broad review. Failed local loads no longer leave skeletons indefinitely.
- Real Electron/CDP paths passed at desktop/390px with screenshots/console checks.
  Simple editor has only notification/frequency/time (weekday when weekly), no numeric
  or timezone/stage controls; exact existing authorization DTO values remain preserved.
  Chinese browser inspection confirmed zero number inputs and no overflow. Recommendation
  first frame has no redundant saved heading; generation/filter actions still work.
- Final Biome lint (150 files), style tokens, desktop typecheck and desktop build passed.
  Existing chunk-size warning remains. No dependency/lockfile or schema changes.
- Artifacts in session scratch: `content-factory-ui-heKC9Q`,
  `content-discovery-phase3-ui-5ezG7U`, `content-discovery-ui-FNO9EI`,
  `content-discovery-phase2-ui-FQ12XG`, and performance-* logs.
- Root cause and transport scope: Main permits up to 120s per request; rendering waited
  for all up-to-500 sources and displayed eight skeletons above existing projects. The
  renderer now bounds GET reads at 10s/page and overall hook refresh at 15s, observes
  progressive pages, cancels stale work, and paints local projects independently.
- Read-only live local status endpoint returned HTTP 200 in ~0.13–0.36s during diagnosis;
  that does not measure or guarantee production end-to-end latency. Current dev source
  is updated. No real user/provider mutation, paid task, worker activation, commit or push.
  Backend recurring authorization remains compatible; removing its controls does not
  remove backend enforcement or activate the currently unavailable service.
