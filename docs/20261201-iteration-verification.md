# NexCut December iteration verification

Status: M0–M3 source implementation complete; focused offline gates passed. Later authorized backend deployment and macOS local internal.8 installation are complete (see delivery addendum). Generic Host smoke, live paid quality and public/platform release qualification remain open; **not a public release approval**.
Date: 2026-12-01. Scope: approved iteration M0–M3 plus retained v2 flow.

## Candidate identity and ownership

All three repositories use `feat/nexcut-iteration-complete-20261201`.

| Repository | Task worktree | HEAD baseline | Incorporated main |
|---|---|---|---|
| Desktop | `~/Desktop/nexcut-worktrees/desktop/20261201-iteration-complete` | `cbb22d412f63aa38152eb8887467529a2e3b25a2` | `5d951ca` |
| Backend | `~/Desktop/nexcut-worktrees/backend/20261201-iteration-complete` | `203cb6c` | `2dd461e` |
| Engine | `~/Desktop/nexcut-worktrees/engine/20261201-iteration-complete` | `a807ae4` | `029381b` |

Results apply to these task working trees, not a committed/remote merge candidate.
At the original source-acceptance snapshot, deployment/installation was not authorized.
Later the user explicitly authorized backend deployment (including new default prices×10)
and local NexCut installation/UI correction. Those operations are recorded in the delivery
addendum; the earlier snapshot is not the current deployment status. Desktop/engine source
remains uncommitted under commit-only-on-request policy. No push/PR/merge/tag/dependency
installation or paid provider evaluation was performed. No unrelated worktree was edited.
Existing host dependencies were reused read-only; pnpm commands
use `--config.verify-deps-before-run=false` to avoid reinstalling linked dependencies.

Authoritative source design: the separate `20261201-iteration-design` worktree,
`docs/20261201-nexcut-iteration-design.md` (750 lines, `93b46a6`). The earlier v2
three-card/split-sidebar/remote-interactive-writing choices are superseded by iteration
§4–6; its compatible intentional-entry, recording, progress and simplification goals
remain. See [implementation decisions](20261201-iteration-implementation-plan.md).

## Traceability matrix

“Offline verified” means real internal components/services and synthetic public IPC/
HTTP/provider edges, isolated DB/media/App profiles. It does not assert paid output quality.

| Design requirement | Implementation and repeatable proof | Status |
|---|---|---|
| §3.1–3.3 profiles, five maximum, default upgrade, shared assets | `profiles/profileStore/profileScope`, `ProfileSwitcher`, backend `nexcut_profiles`; iteration/API migration ownership suites | Offline verified |
| §3.4 three-step free baseline and optional enhanced existing/new profile | `ProfileStyleSetup`, `ProfileEnhancement`, `enhancementStyle`; durable staged backend worker; `enhancement-style`, `iteration-user-path` | Offline verified; live supplier gate |
| §3.4 real own corpus→new local asset→explicit distillation/binding, failed/unknown recovery | stable corpus/admission identities, latest profile revision, pinned local model; no baseline/user-binding overwrite | Offline verified; actual model quality not evaluated |
| §3.5 stage contexts, writing DNA priority, no visual/material prose payload | `projectContext`, backend `nexcut_profile_context`, explicit calendar bridge; `iteration-integration`, feedback UI | Offline verified |
| §3.6 observed/testing/kept/stopped memory, explicit promotion | `applyProfileMemory`, ProfileEditor; selection observations, confirmed evidence; revision refresh after actions | Offline verified |
| §3.7 migration and legacy Xiaoyi/default compatibility, extra-profile radar/automation budgets | additive Alembic `20261201iteration`, scoped adapters/workers, account-wide holds, legacy upgrade/downgrade/re-upgrade and metadata checks | SQLite verified; PostgreSQL/human review gate |
| §3.8 independent configured enhancement stage charges | existing radar fetch/ASR/suggest/direction plan keys; frozen quote, 402 short circuit, durable receipts/retry | Offline verified; live pricing configuration gate |
| §4.1–4.3 board/origins/filters/archive/manual done | `TopicBoard`, `topicBoardModel`, `flows`, stable completedAt; actual origins dedupe; card metadata | Offline verified |
| §4.3 series/expiry/sensitive | bounded optional recommendation DTOs, actual source expiry only, deterministic sensitive categories and explicit published-series context | Backend regression verified |
| §4.4/§7.2 duplicates, recent exclusions, series | keyword overlap fallback warning, `recentWorkTopics` last-30-day owned made works, frozen cloud exclusions and real published-series attribution | Offline verified; no vector model configured |
| §4.5 independent smart-edit results in board | safe current-account ownership metadata, default-only untagged mapping and exact existing task navigation; no automatic Work/media generation | Offline verified |
| §4.6 structured topics vs requirements, Do this once | `iterationTopic`, `topicBoardIdeas`, `flows`, `WorkTopicStep`, `requestWorkWriting`; ordinary open inert, default requirements empty, no third-party title-as-topic | Offline verified |
| §5.1–5.5 pasted-link direct durable pipeline, failure states, cancel/retry, actual credits | backend `nexcut_inspiration_pipeline`, app `BreakdownInspector`, durable stage identity/holds; server worker survives App closure | Offline verified; live supplier/worker opt-in gate |
| §5.6–5.7 factual hook/timeline/template/topics/comments, real video seeking | source/transcript validator, strict DTOs, no no-content title guesses, shared inspector; visual scene/ffmpeg test and quoted vision adapter | Offline verified; live extraction quality gate |
| §5.8 reference modes across script/check/packaging/edit/cover | actual latest reference context, similarity check, `WorkSegmentMappings` snapshot, supported preset matching; reply→adopt→persist→render CDP path | Offline verified; semantic/model quality gate |
| §5.9 configured breakdown/topics/visual prices and replay | separate stable feature keys, 402 before paid work, completed/unknown receipt behavior | Offline verified |
| §6.2 local Agent orchestration and normal model choice | `nexcut.creator/skills/nexcut-write-script.md`, `projectAgent`, real Composer/session binding; inherited model stays user-owned | Offline verified |
| §6.2 questions do not block full first draft, visible placeholder and targeted updates | nonblocking progress/question contract; complete synthetic response, no forced menu/approval bypass | Offline workflow verified; model adherence live gate |
| §6.3 deterministic plugin/App/Python checks, one repair | shared rules, explicit avoid before allow, length ±10%, reference overlap/whole sentence, titles, 3×6 cover bounds; one follow-up then visible residual issues | Offline verified |
| §6.4 one default draft, alternate versions, adoption semantics, packaging | actual write-request identity, strict assistant-only return parsing, automatic button result vs explicit ordinary-chat option, max 12 versions | Offline verified |
| §6.5 calendar server-owned one draft and explicit style snapshot | `CalendarStyleSync`, bounded Main sample reads, user confirmation, backend frozen four-field/sample/rule bridge, Python check and one repair | Offline verified; production worker opt-in gate |
| §6.6 model quality and blind preference improvement | Required 10 topics×4 styles plus reference set, 2–3 models, baseline/new blinded comparisons, title promise/style/blacklist/time/credits | **NOT RUN — paid/model/human gate** |
| §6.7 six-stage Work, dock/collapse/drag/unread, relay summary | Work modules, shared Composer, no overlay, step derivation, editing quote card, cover frames/export, publication workspace; stepper CDP | Offline verified |
| Retained v2 local recording and no-script flow | local file/upload→owned Work empty script→quoted independent ASR→GET receipt; immutable input/provenance, concurrent edit retained as candidate | Offline verified; live ASR gate |
| §7.1.1 corpus/DNA/adjustments/history/rollback | Main validated atomic local files, no renderer fs/SQLite, plain-file/symlink/hardlink checks; style learning suite | Offline verified |
| §7.1.2 exact 30% AI edit admission, weighted own script/ASR/homepage corpus | explicit adopted draft provenance; lightly edited AI never becomes own text even when editor mode changes or unselected ASR completes | Offline verified including final review regressions |
| §7.1.2 five fresh samples/seven days idle incremental extraction | durable single-flight admission, latest stored job fence, separate candidate preview and explicit adoption | Offline verified; actual inference quality gate |
| §7.1.3–7.1.5 style discussion, explicit cards, >5% edit observations/three same-platform works | real bound session, complete assistant blocks only, no file writes from model, observed only unless user confirms; chosen/rejected version evidence | Offline verified |
| §7.1.5 title/opening→packaging memory; no one-pick permanent promotion | `packagingPicks`, stable SHA operation identity, observed stage, guard after await, preserve later paragraphs | Offline verified |
| §7.1.6 edit-ratio trend and redistill suggestion | exact bounded ratio, last ten samples, rising trend and candidate/history UI | Offline verified |
| §7.3 owned successful templates | owned scale review + final script→structured source `asTemplate`→existing priced durable breakdown→ready reference; never fabricate structure/metrics | Offline verified |
| §8 skill reuse and license boundaries | existing bundled licensed dbskill/writing-dna upstream resources unchanged, orchestration references actual bundled skills; no AGPL/unverified port imported | Plugin validation/regression verified |
| §9.1 explicit publication, multi-platform, sponsorship and attribution | `AnalyticsWorkspace`, cloud publication CRUD and local compatibility ledger; UTC conversion, original Work preserved | Offline verified |
| §9.2–9.3 manual/public/OCR, zero vs missing, snapshots and due reminders | real provenance mapping, OCR preview/confirmation, configured quotes, stable operations, GET-only reminders | Offline verified; live supplier gate |
| §9.4 same cohort median/P75, <3 no conclusion, ≥4 promotion | deterministic backend compatible cohorts, sponsorship separation, uncertainty/external factors; no fabricated causality | Offline verified |
| §9.5 six actionable outcomes and one experiment | new editable series Work, explicit platform rewrite, packaging candidate, confirmed pillar/stop, source template; original unchanged, no publishing | Offline verified |
| §9.6 previous-week owned weekly notice and totals | persisted completion, union of real task intervals, revisioned free summary sync, synced-only coverage, GET reminder IDs, bounded local week, explicit paid interpretation | Offline verified |
| §9.7 separate fetch/OCR/review configuration | missing/disabled pricing blocks operation; 402 and idempotent receipts; no hardcoded business debit | Offline verified |
| Retained v2 progress/simplification | no inspiration progress step, next-stage derivation, current avatar/change, shared EditOptions, explicit autoEdit/skip, no extra Add tile, readable errors, persistent sidebar balance, week default | Offline verified or final scoped tests below |
| Notifications | shared durable unread/native center, safe typed inspiration/review/profile targets, owned deleted-profile fencing; existing edit outcomes silent | Offline verified |

## Checks and evidence

Session scratch root: `/Users/Admin/.pi-desktop/scratch/44a2a04c-48c0-4a9e-8a32-c8013ff9b0fd`.
Counts below overlap and must not be summed as distinct cases.

### Desktop

- `pnpm --config.verify-deps-before-run=false lint`: passed before final retained-flow adjustments; final rerun recorded below.
- Direct `node node_modules/typescript/bin/tsc -p apps/desktop/tsconfig.json --noEmit`: passed after integration; final rerun below.
- `pnpm --config.verify-deps-before-run=false build:js`: one full successful run (`iteration-final-build.log`). A later run correctly failed on this matrix's then-missing links (`final-gate-build.log`); no dead-link check was disabled. Final rerun required after matrix creation.
- Final converged core/safety group: **127 passed** (`final-desktop-core-safe.log`), after adopted-provenance review fixes.
- Earlier final core group: **38 passed** (`iteration-final-core-tests.log`), writing/adoption/context/feedback/learning/mapping.
- Adjacent regression group: **86 passed** (`iteration-final-adjacent.log`), cloud/pages/radar/calendar/creator/transport/plugin.
- Reporting group: **35 passed** in delegate final; later notice/report/feedback group **23 passed** (`final-notice-report-tests.log`).
- Profile/enhancement/retained assets: **31 passed**, 13 retained UI scenarios, no lost radar/IME/style CRUD/EditOptions coverage; `final-bounded-validation.log`.
- Independent ASR supervisor/card/service: **47 passed**, exact owner capability route tests and ten UI scenarios; latest card proof adds explicit measured-rate confirmation.
- One bounded final review found three defects (same-title AI baseline, unselected ASR provenance, stop-memory revision). Fixed with regressions: **13 passed** (`review-fix-tests.log`); rate/stop **9 passed** (`last-rate-stop-tests.log`). No second review pass.
- CDP en/zh, desktop/mobile, console/real-network zero:
  - feedback `iteration-feedback-ui-aeZAuj`: 20 cases, snapshot/copy/template/weekly plus persistent balance/week-month switching.
  - ASR `recording-card-ui-VGAcGq`: explicit durable admission, receipt recovery, preserved edits, measured-rate confirmation.
  - Work `work-workspace-ui-e3vC73`: exact mapping return/adoption/persistence/render, dock/steps.
  - profiles `iteration-ui-9oioPU`, retained assets `content-factory-ui-RamN70`.
  - analytics `analytics-ui-ReJfMa`: manual/OCR/public/review/style confirmation, 1280/390, both locales.

### Backend

See backend `docs/20261201-iteration-backend-verification.md` for exact contracts/commands.
- Split scheduler/calendar **275 passed, 1 skipped**; content/discovery/etc **476 passed, 1 skipped**; ASR/billing **189 passed, 3 skipped**; gateway **38 passed**.
- Subsequent concentrated final **380 passed, 1 skipped**, profile/migration **123 passed** (overlap).
- Parent final iteration/completion/template/3×6-rule fingerprint regression: **30 passed** (`backend-final-parent-recheck.log`). A stale hash failure was fixed rather than weakening the assertion.
- Final discovery metadata/context/notice regression: **212 passed, 1 skipped** (`discovery-metadata-tests.log`).
- Isolated SQLite legacy upgrade/downgrade/re-upgrade, metadata consistency and Alembic current=head `20261201iteration`: passed; `check`: No new upgrade operations detected.
- Real local two-color MP4 scene-cut measurement: passed. Paid vision provider mocked.
- Current shared rules SHA256: `580ccaa7a4d0bba694b1f397435a8a40b9f09018b3bbf604d5d18fb93ce4083f`.

### Engine

- Independent ASR/lifecycle group **174 passed, 1 skipped, 152 subtests**, adjacent **99 passed, 20 subtests**.
- Parent final recordings/profile transport **38 passed, 20 subtests** (`engine-final-parent.log`).
- Input regular-file bounds, immutable snapshot/hash, stable owner/operation identity, GET-only ambiguous recovery, 300s/256MiB admission and private Main capability validated offline.

## Final convergence record

Final core/safety regression: 127 passed. Independent Smart edit projection: 4 desktop tests passed (including actual TopicBoard→EditPage CDP); engine ownership/quotes/ASR: 4+10+41 passed. Evidence: `smart-edit-board-ui-kzRwZp`, console/network/native-notice zero. Untagged old and new independent tasks map only to default profile; unknown/foreign ownership never appears. Retained balance/week calendar group: 15 passed, including 20 feedback/retained UI cases across en/zh × 1280/390. Final Work/ASR/feedback/analytics UI group: four suite tests passed (`final-ui-converged.log`). Backend final integration: 62 passed (`backend-final-complete.log`).

Final static gates **passed** in order: `pnpm --config.verify-deps-before-run=false lint`, direct whole-desktop `tsc --noEmit`, and `pnpm --config.verify-deps-before-run=false build:js` (`converged-{lint,typecheck,build}.log`). VitePress dead links are resolved; no validation was disabled. Existing chunk-size/highlighter warnings remain nonfatal. Engine final expanded suite: **178 passed, 1 skipped, 157 subtests** (`converged-engine-tests.log`). The skip is optional external API-schema qualification.

The restored UI group initially found an obsolete cloud-generation-button fixture. Its valid save/quote/routing assertions remain; only the superseded writing portion now asserts explicit local action/no cloud call. Separate actual Work/late-result/one-repair tests still run. Recheck: **3 passed** (`creator-m2-updated.log`); full restored UI group rerun recorded below.

No installer was produced. No commit/push/PR/merge/deploy occurred; task changes remain intentionally uncommitted under repository policy. Final fingerprints omit this verification document itself to avoid self-reference; scratch `iteration-candidate-manifest.json` records hashes and path counts. All other changed/untracked tracked-project files belong to this task. Generic Host smoke remains the known failed gate, not a green result. Earlier timeouts are not passes. All actual provider calls remain
mocked; no user App was attached and no dependencies installed.

### Final candidate record

- Full restored UI regression after updating the superseded cloud-writing fixture: **9 passed**, zero failures (`final-restored-ui-green.log`). Includes source/board/profile/asset/IME/EditOptions, shell, M2, dock, local recording and actual smart-edit detail. Evidence folders: `content-factory-ui-5MZsIX`, `iteration-ui-8HgArm`, `creator-m2-ui-Xh1XR1`, `creator-shell-ui-YWMWhx`, `project-agent-ui-admSpc`, `smart-edit-board-ui-UzZruJ`, `work-m0-intake-ui-y49MHq`.
- Final production source lint/types/full JS and docs build: passed. Later changes were test-fixture alignment and this evidence record; the real test fixture bundled and executed successfully.
- `git diff --check`: passed in all three task worktrees. No unresolved merges or tracked temporary logs/screenshots/SQLite files.
- Working-tree SHA256 manifests (verification document excluded to avoid self-reference):
  - Desktop: 162 changed/new paths, `8db0d6217ce90268c59e10ae9359888caf1562c91066d3d308030465627e32ee`.
  - Backend: 55 paths, `590f9b38718a6c264d6d4f96b39cb3d2909d45417ac159f96c98152986002400`.
  - Engine: 12 paths, `ce7fc152aa03973e2ed854b2b7010fceabc07abb6fb407edfe764b6c00d49ce8`.
- Delivery: uncommitted source changes remain in the three isolated worktrees; zero pushes, PRs, merges, tags, deployments or production migrations. Installer: none. Scratch: approximately **2.2 GiB**, evidence/logs only, no installer intermediates.

### Additional generic protocol smoke qualification

Executed unchanged `scripts/e2e-smoke.mjs` with isolated scratch data and no model key,
first against existing 2026-11-26 debug Host and then existing 2026-11-30 release Host.
Both produce **20/22 passed, 2 skipped**, with the same two failures:
`E2E-019-path-sandbox` returns `FILE_NOT_FOUND` instead of expected permission denial,
and revision round-trip ends with `revision not found`. Neither host source nor smoke
script was changed by this task (`git diff --quiet HEAD -- scripts/e2e-smoke.mjs crates/host-core`).
This is an existing Host/protocol qualification failure, not a passing gate; no assertions
were weakened and unrelated Host code was not changed. Logs:
`iteration-protocol-smoke.log`, `iteration-protocol-smoke-release.log`. The NexCut-specific
trusted-frame/private-owner/persistence/inference-flow tests pass independently, but this
generic integration gate remains unresolved and must not be claimed green.

## Release gates and explicit remaining limits

1. **Design §6.6 multi-model comparison and human blind preference/title-promise evaluation:**
   not run; needs approved models, bounded spending and human raters. Offline checks cannot
   prove that prose is better than baseline. Do not ship on a source-only quality claim.
2. **PostgreSQL/production deployment:** subsequently completed with explicit user approval.
   Actual production schema was cloned into isolated PostgreSQL15 for upgrade/downgrade/
   reupgrade and lock-timeout atomic rollback/retry qualification. Production backup verified;
   schema-preserving overlay migration/seed deployed and health/API/pricing verified. See
   the backend production report listed in the delivery addendum, not the original snapshot.
3. **Live TikHub/Qwen/vision/OCR/model and bounded CDN/media qualification:** not run.
   Real adapters exist and configured prices are required; mock results are not live proof.
4. **Release/OS/platform qualification:** authorized macOS arm64 internal.8 App/ZIP is now
   locally installed and accepted with ad-hoc deep/strict signatures and actual installed CDP.
   Public notarization/distribution, Windows/Linux, fresh OS-notification-permission acceptance
   and remote push/PR/merge remain unqualified/not performed. Only the explicitly authorized
   inspiration worker was enabled after production review; other automation gates unchanged.
5. Unknown accepted model/ASR submissions retain durable holds/admission and require manual
   inspection/reconciliation instead of automatic replay. Unsupported media/preset capabilities
   remain visible; no fabricated fallback or external platform login/publishing is introduced.

## Rollback and compatibility

For deployed rollback, stop new admissions and use the reviewed schema-retaining API rollback; do not downgrade production schema or restore the ledger/database. Revert local App separately without replacing user data.
Preserve profile revisions, corpus/raw files, DNA history, Works and paid receipts. Default
legacy mapping is additive; additional profiles never rewrite Xiaoyi shared defaults.
Backend downgrade refuses destructive populated nondefault scope removal. A local calendar
snapshot is explicit and later local changes are not silently uploaded.


## Authorized deployment and installed UI addendum

This section supersedes only the original no-deployment/no-installation snapshot, not the
remaining paid-quality, generic Host smoke or public-release qualifications.

- Backend production at `https://skill-api.atomx.top`: image
  `local/nexcut-api:iteration-20261201-r2`, SHA256
  `9ac2527c54e6b986bb6fe33dfaa7a4bc3aa67df9a428b6c96593656306e1c551`,
  merged production schema `20261201iterprod`, verified2026-12-01 17:14:53CST. Live drift
  preserved, other37containers unchanged, no paid test task created. Six new default prices
  are30/10/30/10/20/30 as authorized. Source commit `aece11e` local only; final production
  record remains uncommitted. Authoritative backend report is in the sibling worktree:
  `/Users/Admin/Desktop/nexcut-worktrees/backend/20261201-iteration-complete/docs/20261201-iteration-production.md` (not a link
  inside this desktop repository). Deployment does not require repeating it for the UI fix.
- macOS internal.7 was installed, then user feedback corrected Profiles/Works/Script UI and
  internal.8 replaced it. [UI correction plan and installed evidence](20261201-ui-correction-plan.md)
  records final33test regression, lint/types/build, actual installed geometry/screenshots,
  preserved data, normal non-debug launch and signed archive checksum. No backend changes
  or paid model calls occurred during UI correction.


### Subsequent installed internal.9 UI simplification
The same task continued with user feedback after internal.8. Latest behavior, final checks,
installed artifacts/checksum and preserved data are in the final internal.9 acceptance section
of [the UI correction record](20261201-ui-correction-plan.md). This supersedes the internal.8
presentation record, not prior paid-quality/generic-Host/public-platform limitations. A real
intermittent Main synchronous-file-open/quit stall was observed and recovered with explicit
forced-exit authorization; it is still unfixed. No additional backend change or paid task.

## Corrective iteration P1.1 addendum
The ordered corrective work now supersedes prior optional-quotation profile onboarding.
P0.1–P0.3 are committed/pushed with three draft PRs. P1.1 provides automatic server
profile generation/direct configured credits, retained402profiles, durable retry/observation,
strict sourced output and user-edit protection. Final focused desktop34and adjacent79
checks pass; backend1008pass/5PostgreSQL-dependent skips. Desktop lint/types/build/docs and
24responsive CDP screenshots pass. Exact item evidence is in
[the corrective ledger](20261201-iteration-fix-execution.md); the original counts above remain
historical, not cumulative or final all-item acceptance. No new deployment or installer.
