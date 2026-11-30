# Project authoring, materials and scoped Agent conversation

## Goal / scope
Keep creation on one project: compact setup, project materials, five title
options and readable script paragraphs, explicit revision selection, lightweight feedback
and optional real Agent conversation. Remove the redundant script chat shortcut and
healthy engine notice; preserve failures/retry. Existing authorized desktop worktree
and separately authorized backend worktree only; no commit, publishing or deployment.

## Alternatives / compatibility
- A fourth permanent chat/material column crowds the three-stage project. Use a compact
  separate compact materials card and an optional session drawer; reuse existing host Agent and
  transcript/permissions, not a fake chat engine. Context is project/account/workspace bound.
- Server upload/extraction for every attachment adds privacy and parser dependencies.
  Initially extract bounded UTF-8 text/Markdown/CSV locally and keep links as references
  unless actually fetched. Existing immutable source provenance is retained automatically.
- Five separate title calls duplicate price and latency. Opt-in titles_v1 returns five
  structured titles per script in the same existing configured-price/idempotent job.
  Legacy format and cached request hashes remain compatible. No schema migration.
- Do not bundle copyrighted dbskill content. Repository SHA
  be415227f2e6d67b62439e01a87e628da48a3796 was read for integration planning. License
  permits local own-business use but forbids product redistribution without written consent.
  Agent may use user-installed skills; original product prompts do not vendor those files.

## Milestones
1. Preserve current changes, add failing setup/readiness contracts; confirm parser/session
   boundaries and research applicable skill handoffs/licensing.
2. Implement natural-height plates, contained textarea focus, separate results/titles,
   persistent project materials, explicit feedback and safe real-session context.
3. Exercise add/preview/remove/single-field paste/file failure/cancellation, generation and selected
   revision preservation, five-title selection, session reuse/isolation, actual transcript
   and permission rendering, healthy silence and retry. Verify both themes desktop/390px
   via CDP screenshots/Console, lint/tokens/typecheck/build and relevant regressions.

## Risks / rollback
- No invented parsed text or five-title placeholders. Unsupported/invalid files visibly
  fail; unknown links stay reference-only. Sources never become instructions.
- No old async file/model/session response may cross project/account/workspace boundaries.
- No implicit selected-draft replacement, generation/collection/publication or new price.
- Keep user-edited/selected copy and prior job identities; roll back only task hunks using
  session scratch snapshots. New output endpoint needs separately authorized deployment
  before production availability; do not claim local code is already online.

## Acceptance
Focused user paths plus static/build gates green, no real paid/network/account operations
in tests. Existing sources, selected script and old persisted documents remain usable.

## Tech Debt
Generic shared Composer is active-session scoped. Confirm safe host-owned conversation
reuse rather than introducing a parallel prompt/lifecycle/approval implementation.

## Materials simplification follow-up
Keep inspiration separate from added project materials. A visible file-drop panel shows
icon/name tiles immediately after add, with drag highlight and click preview/removal.
Paste/link each use one content field; derive labels automatically and omit role/title
forms and permanent format prose. Agent interprets content under unverified-source rules.
Existing file/parser bounds stay enforced only through errors; no fake PDF/OCR support.

Latest materials interaction: no collapse/expand control. Paste/link input mode has no
file-drop panel below it; added items use plain icon/name tiles, while only the empty
file state has the drop target. Inspiration stays independent. No permanent format prose.

## Verification outcome

- Final desktop affected validation: 116 distinct tests passed, zero failures/skips across
  project materials/Agent drawer/full factory, cloud/title helpers, page/store compatibility,
  session selection/materialization/retained panes, Composer draft/send races and managed
  engine strict-CSP path. Final incremental materials/parser checks passed 12/12.
- Materials real user path: independent from inspiration; no collapse/expand, title or use
  form, or permanent format prose. One-field text/link modes omit the dashed drop panel.
  Empty file mode supports drag highlight/drop and picker; added items are icon/name tiles
  with preview/edit/remove. Invalid UTF-8, unsupported/oversized/batch failures and late
  project/account/unmount reads preserve selected scripts. No network/model on add.
- Full factory proves attached text actually reaches the same writing request; structured
  five-title/body result, separate plates, normal title weight, no implicit selection,
  regeneration/failure preservation, selected title/body and persistent candidate options.
  Requirement/manual focus uses inset ring; light/dark 1280/1024/390px CDP evidence.
- Actual Agent drawer uses shared SessionPane/Composer and existing event/runtime; open
  inert, mapped session reused, real ask/permission/plan actions, draft preservation,
  failed feedback retention, explicit canonical revision import and account/workspace
  suspension. Every Composer follow-up adds latest project/material context through an
  opt-in send adapter; global default Composer behavior remains unchanged.
- Backend 155 offline tests passed (isolated SQLite/model mocks) for titles/materials,
  legacy/null request hashes, limits, free capabilities, configured billing/idempotency
  and refund. No schema/migration, real model call or deployment. The new backend
  capability remains local code until separately authorized API deployment.
- Installed Biome lint (150 configured files), style-token check, desktop typecheck/build,
  git diff whitespace check passed. Existing >500kB chunk warning remains. No dependency
  installation or lockfile change. Root pnpm linked-dependency wrapper is not claimed.
- Artifacts in session scratch: content-factory-ui-NLIiq4, project-agent-ui-PVJfc3,
  project-materials-ui-e1SHQU; logs project-authoring-final-ui.log,
  project-authoring-final-regression.log, project-authoring-last-check.log and
  project-authoring-final-build.log. Backend evidence: nexcut-script-materials/green.log.
- Bounded limits: local UTF-8 .txt/.md/.csv only, no PDF/image OCR; links are unparsed
  pointers. Third-party skills are not installed/vendored or claimed used. Skill invocation
  requires the user's installed skill; redistribution still needs written authorization.
  No real account updates/payment/logout, paid dispatch, publish, commit/push or release.

## Follow-up: compact idea chat bar

Replace the full-width two-row idea box with a centered chat-width single-row bar.
Reuse the shared Textarea/Button, chat surface/shadow and base body font; keep a scoped
outer focus boundary. Compare a fixed single-line Input (would lose multiline) with an
auto-growing Textarea (selected). Bound growth, recompute on viewport changes, keep
Enter/Shift+Enter/IME and pending duplicate-admission behavior. Keep source parsing,
persistence and paid boundaries unchanged. Regression: empty height/width/font/insets,
inline circular add action, multiline growth and desktop/390px both-theme screenshots.
Rollback only these snapshot hunks; no dependency, schema, backend or publishing change.

## Follow-up: floating library composer and first add card

Move the idea bar into a content-pane-owned absolute bottom dock, outside its scrolling
library. Prefer this over viewport-fixed coordinates which overlap sidebar/work panels.
Observe dock height to reserve only its actual space in the library; last cards remain
reachable as multiline input grows. Show one shared-Button Add project tile first in the
project grid, same row dimensions as project cards; click focuses the existing input
without clearing its draft or creating anything. Remove the inherited 132px project
body floor and auto-spaced dots, leaving media/title/stage/progress intact. Scope card
styles to project cards only. Preserve all unrelated source/creator/runtime work.

Acceptance: first tile/keyboard focus, equal dimensions, compact body/bottom gap,
content-pane dock geometry before/after scroll, last-card visibility, multiline reservation,
both themes desktop/390px, full factory journey, lint/typecheck/build/diff. No API, schema,
new paid feature, deployment or data mutation on Add tile click. Rollback only follow-up hunks.

## Follow-up: immediate idea handoff and full-row material actions

Successful manual text submission opens its unique owned project immediately; parsed
links open theirs after successful parsing while the initiating library remains active.
Failed requests preserve the input, and late completions cannot hijack a different page.
No generated script, presenter or paid task starts from this navigation. Material add
entries use one full-width three-column row with leading file/paste/link glyphs.
Pointer/Enter/link completion, duplicate admission, Back and responsive equal widths
are verified through real component fixtures. No API/schema/dependency changes.

### Floating library and direct-handoff verification

- Red baselines reproduced missing first Add project tile/bottom dock and text submission
  remaining on the library. Final 20 related page/factory/material tests passed, zero skips
  or failures. Full journey covers pointer/double-click and Enter direct handoff, parsed
  link project opening, unique project/source identity, Back, then script/presenter/edit.
- CDP dark/light at 1280/1024/390px verifies 50px chat-style input, 768px width cap,
  multiline growth/cap/clear and Shift+Enter/IME protection. Content-owned bottom dock
  stays fixed through scrolling; measured padding keeps the last card clear, including
  multiline input. ResizeObserver mutations use cancellable animation-frame scheduling
  to avoid undelivered-notification loops; final renderer captures no errors.
- First Add project tile matches project card width/height even in stacked narrow rows,
  focuses existing input without creating data. Project bodies remove the 132px floor;
  measured simple body is about 77px with tight title/status/progress and no blank footer.
- Materials entry row has exactly three equal full-width items with file/paste/link
  glyphs in both themes desktop/390px. Existing local import/paste/error/lifecycle paths
  remain passing; no automatic model, network, paid work or user mutation.
- Installed Biome (150 configured files), style-token check, desktop typecheck/build and
  git diff whitespace check passed. Existing large-chunk warning only. No dependency,
  lockfile, backend, schema, commit/push, release or production changes in these follow-ups.
- Final artifacts: content-factory-ui-aZrbrN, project-materials-ui-y02J9I. Logs in session
  scratch: factory-floating-red.log, idea-open-red.log, idea-open-green.log (14 page tests
  passed), idea-open-final-ui.log (6 final UI/material tests), idea-open-final-build.log.

## Follow-up: one Idea / Creative brief field

Use the user-specified label `灵感/创作要求` for one persisted brief in script settings.
Renaming Notes alone would leave duplicate topic entry; merge the fields instead. Remove
the standalone topic plate and retain original source/topicBrief in reference details.
Prefill from saved creationBrief, full manual inspiration text, original topic or selected
recommendation title/angle. A deferred source refresh never replaces user-edited input.

Keep optional creationBrief on the existing ScriptDraft; no document version, host API,
backend/schema or pricing change. Reuse existing source-or-topic + requirement contract
and the 1,000-character requirement limit; reject overflow visibly rather than truncate.
Original linked source and frozen recommendation angle/evidence remain authoritative.
Manual text mode stays plain body editing. No implicit draft selection or paid request.

The combined field and manual body do not gain a black ring on click; keep border/outline/
shadow unchanged and use the existing raised background for focus. Scope this to script
inputs, not global UI. Test exact label/single input, source prefill, late-read protection,
request provenance, persistence/remount/failure, both locales/themes desktop/390px,
CDP focus/layout/Console, lint/tokens/typecheck/build and affected tests.
Rollback only this follow-up's snapshot hunks; preserve concurrent transcription work.

### Merged brief / quiet focus verification

- Red baseline reproduced the standalone topic plate; final 45 affected page/store/flow/
  full-factory/Agent/output tests passed, no failures/skips. Final full factory rerun
  explicitly checks project reopening retains edited creationBrief and exact source id.
- User-facing Chinese label is exactly `灵感/创作要求`, one textarea before style/duration,
  no separate topic plate. Manual source full text and recommendation title/angle prefill;
  saved edit/intentional empty input takes precedence. Original source/topicBrief remains
  in optional reference details and in generation request; no immutable evidence change.
- Existing requirement bounds prevent >1,000-character submission without truncating
  input, duplicate admission still sends one job; regeneration/failure/mode toggle/save
  and reload preserve chosen body and brief separately. Agent uses latest brief context.
- Both-theme 1280/1024/390px CDP verifies brief/manual focus border/outline/shadow absent,
  background lift and no overflow. Browser probe: label exact, no topic plate, border 0px,
  outline none, shadow none, white raised light surface. Console empty; no real paid calls.
- Installed Biome (150 configured files), style-token check, desktop typecheck/build and
  git diff whitespace passed. Existing large-chunk warning only; no dependencies/schema/
  backend/pricing/document-version, commit/push or deployment changes.
- Session scratch artifacts: content-factory-ui-ypSYeJ (final reopen),
  content-factory-ui-QgT3jq (combined field/theme focus), project-video-ui-MFJnJq; logs
  merged-brief-red.log, merged-brief-final-tests.log, merged-brief-reopen-final.log and
  merged-brief-build.log. No remaining implementation blocker.
