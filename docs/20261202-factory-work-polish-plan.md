# Creator Work UI correction — 2026-12-02

## Goal and authority
This user follow-up supersedes older six-step navigation and manual-idea double-use
requirements. Each saved manual card is already the user's topic. Clicking it opens its
single deduplicated Work; do not interpose source detail and another Use this idea button.
Reference sources still require a genuine chosen breakdown topic, never a foreign title.
No new auto-generation or paid admission on card open.

## Scope, alternatives and milestones
1. Reuse existing openInspiration/projectForInspiration handoff instead of inventing a
   second topic/project path. Remove redundant manual-detail Use action. Preserve source
   evidence inspection, ownership checks, current body/history, concurrent deduplication.
2. Keep stored six-stage contracts for compatibility, but render/navigate only topic,
   script, presenter and edit. Hidden cover/publish state resolves to edit; do not remove
   old images/publications, alter receipts or falsely set completion. Board progression
   must not require hidden stages. Editing becomes the final visible workspace.
3. Restore existing visual avatar thumbnails, at most6actual cards plus More; selected
   items outside the initial set remain visible. Compact avatar/own-recording switch.
   Replace raw native file UI with video upload drop/pick area, progress, filename/replace,
   useful errors and pending/account guards. Existing upload/transcription/consent remains.
4. Remove nested gray hover fill/shadow; retain clean border and keyboard focus indication.

Alternative: only hide buttons/styles without correcting navigation — rejected because
it leaves manual ideas stranded and old activeStage/next links reaching hidden stages.
No schema, IPC, Main, Host, engine, backend, model/billing configuration or dependency change.
Existing thumbnail patterns and shared UI primitives keep compatibility with React/i18n.

## Validation and POC
Inspect production components and existing PresenterForm thumbnail/More patterns before
implementation. Write old-code behavioral regression, then targeted real-component tests:
manual card opens one Work with no writing/payment; hidden stages survive persistence but
are unreachable; avatar preview/More/beyond6selection/pending guards; recorded-video pick/
drop/progress/error/retry and stale ownership. Affected renderer typecheck and build only.
Targeted CDP desktop/narrow visual checks with console/no overflow; inspect real screenshots.
No full test/lint/build/docs matrix, paid call, repeated lifecycle test or backend deployment.

## Risks and rollback
Persisted legacy activeStage must map safely without destructive normalization. Owner
changes or double clicks cannot create another user's Work or start writing. Drag/drop
must not admit non-video files or bypass pending task guards. Compact selection must remain
keyboard accessible. Roll back renderer code only; retain all existing stored data.

## Acceptance
Manual card -> one existing/new Work, no second Use action and no auto-write. Four visible
steps ending at editing; cover/publication data unchanged. Visual avatar picker <=6 initial
avatars with More and a visible selected item. Usable recording intake with no native-file
chrome, compact switch and clean hover, desktop/narrow layouts without console errors.

## Tech Debt
The persisted WorkStage union still includes cover/publish for backward compatibility.
They are intentionally hidden, not removed by a data migration in this UI correction.

## Targeted verification executed
- Old source: factory-work-polish2behaviorfail (hidden-stage route and redundant manualUse).
  Fixed model/flow group12pass; original board-model9pass after updating obsolete hidden
  cover/publication expectations, plus exact card CDP user path1pass at1280/390.
- Real manual card doubleclick -> one Work, no duplicate source card, no writing marker,
  no prompt/paid admission; original source/candidate/calendar/read-only/account guards
  and keyboard Enter/Space remain covered. Inner/outer hover transparent, no shadow.
- Current Work regression:6model/component cases pass, full public Work path1pass after
  the new Record myself label replaced an obsolete My recording selector. Four visible
  steps, sentence topic, one explicit writing turn, discussion/model/adoption, final Edit,
  retained coverSetup/publication, recording intake and calendar run retained.
- Focused source detail: header/readonly passed; manual detail passed independently after
  correcting the test to inspect detail directly rather than expect the removed manual
  source intermediate. Historical full scenario/visual matrix was not rerun.
- Presenter exact public component:28testnodes pass (4old-code red assertions,23current
  scenarios plus parent suite). Visual card/More/beyond6, preview playback, keyboard picker,
  real synthetic-video metadata/chunked upload, retry/replace/invalid files, pending jobs,
  stale account/project/unmount, quote/insufficient credits, same-owner retry identity,
  explicit auto-edit choices and both-language copy. External supplier boundaries mocked.
- Recording transcription model1pass and real transcription-card user path1pass. Scopes
  overlap; no aggregate claim of a new full backend/desktop suite.
- Desktop typecheck passed; renderer-only Vite build passed22.93seconds (existing chunk-size
  warning). Style-token check and git diff --check pass. Main/Host/engine unchanged.
- Final built styles and real component preview inspected via CDP at actual1000px and390px
  iframe viewports:6cards/compact130.55px switch/nohorizontaloverflow; More9choices and
  selected state; recording drop/pick and hints/nohorizontaloverflow. Screenshots viewed,
  Consoleempty. Synthetic preview data is not a real paid generation result.
- Visual evidence: browser-screenshot-1796199023957.jpg (More),
  browser-screenshot-1796199406245.jpg (final avatar desktop/narrow),
  browser-screenshot-1796199488176.jpg (final recording desktop/narrow).
  Ad-hoc standalone screenshot runner exited before rendering and was not accepted;
  successful BrowserPreview/CDP and targeted Electron tests provide the stated evidence.
- No full lint/type/build/docs or screenshot matrix, paid model, backend deployment or
  lifecycle loop. Only affected renderer types/build/style and targeted tests were run.
