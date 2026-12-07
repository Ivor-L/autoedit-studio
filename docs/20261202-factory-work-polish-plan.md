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

## Result-only profile follow-up
Latest user feedback: profile inspection shows only the actual result, or a quiet animated
Generating state. Remove internal stage list/status-query/style-adoption controls and raw
input disclosure. Existing app-owned GET observer updates terminal results automatically;
never generate/charge on open. Keep actionable failure/credits/unknown recovery, confirmed
memory separation, explicit input editing, owner/revision fences and rich paragraph edits.
Respect reduced-motion. Old compact generated profiles keep a readable result fallback,
not operational setup. No backend/DDL/provider changes; targeted tests/types/renderer and
focused loading/result CDP only. Roll back renderer; preserve all stored fields/receipts.

## Topic candidate selection follow-up
The screenshot confirms Generate topic incorrectly reused Change angle, displaying internal
JSON instructions and auto-adopting one recommendation. Add a distinct topic command with
2–3validated candidate options, rendered inside the left authoring surface. Explicitly
select one to update the owned topic, preserve history/body and enter Script without writing.
Keep normal Agent/model/permission/billing path; no cloud production call. Source request
identity is local actual user-message/session ownership, not model-provided requestID alone.
Persist bounded candidate options and frozen topic signature, reject malformed/duplicates,
stale source topic/owner/session, ordinary chat/tool/streaming results and double selection.
Hide raw nexcut-topic(s) data in chat via the existing presentation filter only; canonical
messages remain intact. Remove relay summary and Input/Output headings from the Work layout.
No new dependencies, schema/IPC/backend or paid execution path. Validate targeted old-red,
model/real ProjectPage user path, body/history/reopen and no hidden headers/JSON, then types,
renderer and focused CDP. Roll back renderer, retaining bounded additive metadata.

## Follow-up acceptance evidence
- Topic candidates: actual Generate topic was wired to angle, with protocol text in chat.
  Distincttopic command,2–3typed candidates and explicit select->Script now implemented.
  Canonical user-message/session plus frozen topic signature guard result acceptance.
  Raw topic/progressJSON hidden in final-answer rendering, not just MessageRow. No input/
  output headings or relay-summary repetition. Body/history preserved, no implicit write.
- Topic group21testnodes pass; new candidate3cases cover parsing, selection, duplicate/
  stale/owner/write fences and bounded persistence. Full public Work path passes double
  click ->3left candidates ->explicit selection ->Script, no auto-write/rawJSON.
- Profile result-only6SSR tests pass;17targeted scenarios+wrapper18pass include moving
  loading spinner1280/390, reducedmotion, automatic six-dimension completion and no extra
  POSTs. Rich paragraph edit/failure/retry/reopen+wizard1pass. Original generation9pass
  after removing obsolete discovery-control assertions; hidden wire fields remain lossless.
- Actual user write failure inspected read-only: complete284-character script rejected
  twice because steps includedflow/tone/packaging/check. No provider rerun. Synthetic
  equivalent old-red confirmed. Phase/parser/recovery12pass; full public write paths
  6scenarios+wrapper7pass include freshphaseoutput and oldrejectedphasebody recovery,
  no additional modelprompt, owner/session guards and known malformed failure retained.
- Recovery accepts only an empty failedformat/buttonowned same-session/request answer
  completed before the failuretimestamp; current owner/body rechecked after async boundary.
- Final affected types/style-token/diff checks pass; renderer build30.11seconds passed
  before final presentation-only topic-invalid-block filter (follow-up build recorded below).
- Reviewed screenshots: profile-generation-ui-6QnOaG/animation1280/390 running/completed,
  browser-screenshot-1796202099305.jpg; work-workspace-ui-baT8BM topic1280/390,
  browser-screenshot-1796202399481.jpg. No real model output claimed by synthetic screenshots.
- Earlier signed renderer updatee4efeb9 was installed/verified and ZIPf94b00e4 produced;
  it is historical once the final follow-up ZIP replaces it. No backend deployment during
  client work. TikHub issue separately diagnosed: firstvideoendpoint400aborted planned
  imagefallback, rootcost0/noASR/analysis; backend fix requires its own authorized rollout.

## Final follow-up package
- Source48fe8d0 (plus prior e4efeb9 UI correction), internal.10. Final renderer build
  34.55seconds; affected desktop types/style-token/diff checks passed. Full matrix not rerun.
- Signed package verify:240desktopfiles,13nativeunpacked,10519engineinventory,
  120enginesourcefiles, unchanged Host/engine native linkage and deep/strict signature.
  Asarheader `9320982883d07ecbf9d474c3f530b60db0a476006e85887394a04512b932b54e`.
- LatestZIP `apps/desktop/release/iteration-internal/NexCut-0.23.1-internal.10-arm64.zip`,
  534081320bytes, SHA256
  `707734484da127b38e505ae23f3601d5c67cfa27f8097fc8ddba07533e33bf24`.
  Compression integrity passed; this supersedes f94b00e4/1e07a277 same-version archives.
- Installation initially deferred because existing NexCut had an enabled Stop control.
  A later read showed no active Stop control; NexCut then quit normally and the verified
  follow-up App replaced it, followed by one normal launch. No forced termination/loop.
  `/Applications/NexCut.app` now contains source48fe8d0, verified against current renderer
  inventory/native linkage/deep-strict signature. User data was not reset or replaced.
- No real paid model call, provider collection request, automatic retry or backend
  deployment was performed. Read-only user-failure diagnostics recorded shape/length only.

## Final installed evidence and remaining boundaries
- Existing failed Work recovered its actual284-character complete answer from the same
  persisted session. Left editor284characters and persisted body284characters,1version,
  scriptstatusdone, writeRequestcleared; no new model request. Initial immediate disk
  inspection preceded the normal deferred save; subsequent persisted read confirmed it.
- Installed profile detail has0internalstages/0querybuttons/0rawinputdisclosures and no
  overflow/runtimeexceptions. Actual profile task currentlyfailed with no portrait; this
  is visibly reported, not disguised as loading. Live rich-generation quality/success is
  NOT accepted by this UI check; no automatic retry/regeneration/debit was performed.
- Screenshots followup-installed-script.png/profile.png reviewed through gallery. A
  retained source-failure notice appeared over the Work screenshot; body was also read
  directly in the editor and persisted store. No source task was retried or recreated.
- Backend XHS fix remains local/notdeployed:31new+77adjacentpassed,1existingPGskip.
  Production still7cd3f21d rich-only; controlled firstvideo400->plannedimagefallback and
  sanitized durable diagnostics require separate deployment authorization. No claim the
  supplied link now succeeds; provider400responsebody was not retained.
- Completed scratchpackage and temporary oldApp intermediates cleaned only after final
  ZIP/signature/installedpersistence verification. LatestZIP and all evidence retained;
  original Desktop/nexcut-backups and user data untouched.
