# Creator task observation and native outcomes (M2 6.2)

## Scope and decisions

As of internal .5, edit-kind outcomes update authoritative task/card snapshots
but do not persist unread notices or invoke native notifications. Historical edit
notices remain stored and are excluded from attention projections, including edits
linked to Work. Smart edit navigates directly without a dot/result-list modal.
Presenter/calendar/automation notification behavior below remains unchanged; the
original acceptance counts are historical. See [quiet edit correction](20261130-edit-notice-correction.md).

The app shell owns one verified-account observer across navigation. It observes only
known presenter/edit IDs, up to 24 calendar rows in a rolling 42-day window, and the
first 20 automation runs/notices. It never invokes an Agent, resumes production,
retries a mutation, creates a job, grants spending consent or changes model selection.

Alternatives: page-owned polls lose outcomes after navigation and duplicate reads;
Agent polling is expressly excluded; the selected small app-owned service exposes
read-only authoritative snapshots without introducing another billing/persistence owner.
Existing preload allowlisting derives from the shared protocol, so additive typed
channels need no custom preload bypass. Historical Work documents remain version 1.
Rollback removes the observer mount; existing jobs and paid authorization are unaffected.

## Bounds and lifecycle

- At most two in-flight reads, 48 admitted jobs, 64 explicitly remembered jobs,
  128 status snapshots and 512 persisted notice/dedupe entries. No full edit/presenter
  job enumeration, pagination traversal or model calls.
- Known edit/presenter reads run at 5-second cadence after settlement. Calendar and
  automation reads run at 20 seconds; list and exact-ID reads for the same domain
  cannot overlap. A transport ignoring abort keeps its slot rather than multiplying work.
- Reads receive cancellation and a 12-second observer abort (cloud reads additionally
  retain their existing 10-second bound). Polling errors are diagnosable, not terminal
  job failures. A malformed or mismatched result is not published as another job.
- First historical terminal reads are silent. A real observed active-to-terminal
  transition generates one account/kind/job/outcome ID. New calendar/automation rows
  created after startup can notify even if they finish between bounded reads.
- A notice enters restart dedupe only after the ordered factory write is acknowledged.
  Failed writes remove the in-memory insertion; no native notification is emitted.
  Native delivery is not automatically replayed after failure.
- Account events synchronously pause/abort observation, clear visible registry/routes
  and release native scope before revalidating the real account ID. Same-account
  balance refresh retains observation transitions. Unmount/reload/crash cleans up.
- No mutations are issued to server automation notices. An already-read server notice
  can suppress a run replay. Opening a generic hub does not mark every notice read.

## Notification preference and security

Source inspection found **no native-notification boolean in AppSettings or the desktop
Settings pages**. Existing native notifications use Electron support, OS notification
permission and foreground suppression. This implementation reuses that behavior:
macOS Notification Settings / Focus remains authoritative; foreground task outcomes
are not toasted and all native notifications are silent. The automation `notify` input
is documented as server in-app notices, not an OS permission; it is not repurposed as a
new global native preference. No permission request/probe notification is fabricated.

Creator IPC has independent scope/show/dismiss channels plus an activated event.
Payloads use Work/edit/calendar/automation or real originating-conversation targets,
never fabricated session/turn IDs. Unsaved presenter results return to their actual chat. Main checks the existing main-window sender plus exact trusted top frame,
validates bounded text and opaque safe IDs, rejects URL/file/extra-field targets,
retains native objects strongly, deduplicates and releases on click/close/failure,
dismissal, account scope replacement and WebContents teardown/navigation.

## Public renderer integration contracts

- `jobStatus.ts`: `rememberCreatorJob(accountId, job)` / `useObserveCreatorJob(accountId,
  job)` pin a known task. `job` is `{kind,id,title,target,initialStatus?}`. Supply
  `initialStatus` only from a real submission/status response, never invented running
  state. Registration survives navigation until the bounded owner is disposed.
- `useCreatorJobStatus(accountId, kind, id)` is a `useSyncExternalStore` hook returning
  `{accountId,kind,id,status,data,observedAt}` or null. `data` is typed by kind:
  PresenterJob / JobSummary / CalendarItem / AutomationRun. `getCreatorJobStatus` is
  the equivalent service read. Exact authoritative GET data is the source of truth.
- `jobNotices.ts`: exported `CreatorNotice`, `normalizeCreatorNotices`,
  `creatorNoticeId`, `creatorNotices`, `persistCreatorNotice`, `readCreatorNotice`.
  FactoryState must preserve `creatorNotices?: CreatorNotice[]` during load and merge.
  No store file is owned by this task.
- `jobRoutes.ts`: `useCreatorRouteRequest(accountId)` returns an account-scoped
  `{accountId,noticeId,target,sequence}`. EditPage must handle `target.kind === "edit"`
  with its real `setOpenJob(target.jobId)`, then acknowledge the displayed detail with
  `acknowledgeCreatorNavigation(accountId, noticeId)` and `consumeCreatorRoute(sequence)`.
  Consuming before detail opens would incorrectly clear unread state.
- Work routing uses existing `openProject`; calendar uses existing `setFactoryFocus`.
  Automation has no public discovery subtab route, so the app-owned host opens the
  existing AutomationHistory at the exact run. Nav dots open an explicit notice list.

### Parent-owned wiring required

The parent owns factory persistence normalization/merge, artifact cards, Work progress
and EditPage. Those paths and their tests were not modified here. Parent must:

1. Preserve and validate the optional factory notice extension with the exported type
   and normalizer (already supplied during concurrent integration).
2. Register edit tasks from existing edit list/submission responses and known presenter
   artifacts with `rememberCreatorJob`/`useObserveCreatorJob`; there is intentionally
   no background request for every edit job. A linked Work edit can also be observed
   automatically when its persisted account ownership matches the current account.
3. Consume the read-only hook in cards/pages, rather than introducing Agent polling.
4. Wire the EditPage exact-job route consumer and acknowledge only after that detail
   opens. Without this hook a native edit click reaches EditPage, not its actual detail.

## Verification and acceptance scenario

Offline tests enter the real observer/GET adapter, factory persistence, status hook,
nav unread projection, native registration/click and existing Work route. A real sequence
observes a running Work, navigates away, receives terminal GET data, renders completed
card status and unread state, activates native notification, opens the exact Work,
acknowledges and reloads the persisted read state. Only fetch and Electron/IPC edges are
mocked; no live account, service or paid provider is contacted.

Additional deterministic coverage: silent terminal baseline, restart dedupe, failure
outcomes, concurrency/caps/cadences, ID mismatch, foreign account, pause/unmount stale
responses, failed persistence recovery, typed IPC target validation, foreground and
unsupported policy, strong-reference disposal and delayed dismissed-event rejection.

Executed validation: **60/60 passing tests** across the two new suites plus existing
notification dismissal, creator M1/guidance, sidebar navigation, factory store and
automation client suites. This includes 11 new observer/native tests. Direct shared
build and shared/desktop `tsc` passed; style tokens, configured AppShell Biome lint,
architecture check, docs check (560 pages) and scoped `git diff --check` passed.
Electron Vite main/preload/renderer build passed with existing large-chunk warnings.
The pnpm script wrapper is unavailable because its shared task-state path is a symlink
(`ERR_PNPM_UNSAFE_TASK_RUN_STATE_PATH`); direct existing binaries work.
No dependency installation, production calls, commit or push was performed. Physical
macOS notification delivery/OS preference toggling and full rendered desktop/mobile
CDP acceptance remain integration validation, not claimed by offline tests.
