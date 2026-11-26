# NexCut content factory and asset library

Status: original surface implemented on `feat/content-factory` (2026-11-21). Recovery and
all three discovery phases are implemented locally on `feat/content-factory-recovery`
(2026-11-25); no deployment or worker activation is implied. Validation/release limits:
[phase-three plan](../../20261125-content-discovery-phase3-plan.md). NexCut-only surface;
upstream PI-Desktop has no equivalent.

## Navigation

The sidebar shows three NexCut entries under New task:

| Entry | Opens | Notes |
| --- | --- | --- |
| 内容工厂 (Content factory) | the combined library (`inspiration`) | One page: inline idea input and a single project grid; `projects` remains the single-project detail route |
| 智能剪辑 (Smart edit) | `edit` | Existing page, unchanged |
| 我的资产 (My assets) | the last-used tab, else 数字人形象 | Hub with capsule tabs 数字人形象 / 写作风格 / 预设 / 我的素材 (`avatars`, `styles`, `presets`, `materials`) |

A hub entry stays highlighted on any of its tabs; the last tab per hub is kept in
`localStorage` (`nexcut.hub.last.<hub>`). Inside a hub the capsule tabs take the place of
the page title in the page header row, next to the page's own actions (`HubContext`).

All NexCut pages hide the work panel (`isAutoeditPage`). The six hub pages load through
one lazy `ContentFactoryPage` route so `AppShell.tsx` changes stay small.

Plugins are not in the sidebar: Settings → 插件市场 (`plugins`) lists enabled plugins
that have a panel (for example the WeChat BOT) with an Open button and links to the full
plugin marketplace page (`NEXCUT_PLUGINS_IN_SETTINGS`).

The sidebar footer's account row shows the avatar and name. Its card holds the credit
balance, top-up, sign-out, and profile editing (name 1-24 characters; avatar PNG/JPEG/WebP
up to 5 MB, uploaded first). Main calls `PATCH /api/nexcut/content/profile` and
`POST /api/nexcut/content/uploads` with the device-login token; the renderer never holds it.

## Smart edit: selected local video

Selecting a video shows its local still frame, explicit selected badge and filename in the
upload panel instead of the empty-state glyph. Preview is muted and paused; no automatic
playback, upload, model call or job dispatch. Click/drop replacement remains available.
Loading or decode failure is visible without clearing the selected file or disabling an
otherwise valid explicit Start action. Each object URL is released on replacement/unmount.

The bundled editing plugin keeps the stable OAuth provider declaration, exports the required
OAuth hook, and explicitly rejects generic plugin login/refresh as account-managed. Main's
NexCut account remains the sole credential source; host validation/permissions are unchanged.

## Projects: one page runs the whole flow

The **Projects** tab has one inline input and one grid, with no New project button,
create-project dialog, source filters or separate lower idea list. A manual text submission
creates its source and one local project immediately. A pasted link shows a pending card
inside that grid, then associates the parsed source with its project. Clicking a manual
card opens the project directly; it never asks the user to choose the idea a second time.
Repeated submissions/clicks cannot create duplicate projects for the same source.

Existing local projects remain visible. Historical unlinked manual/text/link sources are
project entries in the same grid and are associated when opened. Linked source/project
pairs display only one card. Explicitly deleting a manual project also removes its manual
source, so the source cannot resurrect the card; failures leave the local project intact.
Deleting a project made from a radar source does not delete that reusable radar source.

Radar sources stay within the **Trend radar** tab. Cards open read-only source details with
the full title, original text/transcript, media and breakdown. Only **Use this idea** creates
or opens a radar source's project. Returning to Projects shows the selected project in the
same grid, while unselected radar sources never appear there.

Project cards use an idea-sized cover, preview existing media, and otherwise show the
active stage icon (script/presenter/edit, or completion). 用它写文案 from a local writing-style
detail and 做口播 from an avatar still start a project with that style or avatar.

The project page (`ProjectPage.tsx`) keeps the original idea context and runs the flow
in three columns: script, avatar/edit options, final result. Avatar selection is available
before a script exists; generation remains blocked until valid input is ready:

| Step | Content |
| --- | --- |
| 灵感 / 主题 | The idea's summary and source link, or the editable one-line topic |
| 文案 | `ScriptEditor`: the script body, AI generation from the idea or topic with a local writing style, duration, requirement and 1-3 versions |
| 口播 | `PresenterForm` (avatar, language, voice) for the project's script; then the video, progress, or error, with 重做口播 |
| 剪辑 | `EditActions`: send the presenter video to smart edit (editing defaults, no storyboard stop), progress, play, download, 打开剪映 |

`useProjectProgress` polls the presenter and edit jobs only while they run and caches the
last states and media on the project, so the project cards and the idea cards show progress
(four dots) and the finished cut without asking every job again. Patching a project keeps its
place in the list. Scripts saved before projects owned every script (the former 文案 page)
are adopted as projects on load (`adoptLooseScripts`, id `project-of-<scriptId>`).

Only projects made here are listed: smart-edit runs started from 智能剪辑 and presenter
videos made in the mini program are not.

## Data ownership

| Data | Owner | Where |
| --- | --- | --- |
| Ideas, radar config, avatars, presenter jobs, cloud writing styles | NexSkill backend | `/api/nexcut/content/*` |
| Cached idea covers and opened videos | Electron Main | `~/Documents/NexCut/灵感素材/<ideaId>/`, exposed through the bounded `nexcut-media` scheme |
| Script drafts and content projects | Electron Main | `<dataDir>/nexcut-content-factory.json` (atomic write, 8 MB cap) |
| Local writing styles and their samples | The user, via the writing-dna skill | `~/Documents/NexCut/写作风格/<name>/` |

Idea media is cached as files, not merely signed URLs. Local discovery works even when
source URLs are absent. Cover/video load failure falls back once to the corresponding
remote URL; extra pictures in an image note remain remote-only. Cache paths and files
reject symlinks outside the allowed root, downloaded sources follow the existing public
HTTPS/redirect policy, and deletion invalidates queued/in-flight writes before removing
files. Downloads have bounded streaming size/deadline and atomic file publication.
Malformed local media URLs return 404. These rules do not weaken trusted-frame IPC checks.

Edits made before the factory document finishes loading are merged into the
loaded copy (newer in-memory items win by id). A damaged document blocks saving
and is never overwritten.

## Cloud access

The renderer never holds the account token. It calls the local editing engine
at `127.0.0.1:47321/api/cloud/content/*`, which forwards to the backend's
`/api/nexcut/content/*` with the NexCut device-login token. Failures map to one
of: engine not running, not logged in, insufficient credits, invalid input,
missing, server error (`features/content-factory/cloud.ts`).

Paid steps (radar keyword suggestions, radar collection, script generation,
presenter jobs) are priced and charged by the backend; the client only sends an
idempotency key per user action.

Engine dependencies not yet in the engine at the time of writing:
`/api/cloud/*` pass-through and `POST /api/uploads/from-url` (send a finished
presenter video to smart edit). The pages show a clear message when either
returns 404.

Known limitation: production builds rewrite the renderer CSP `connect-src` to
`'self'`, so renderer requests to the engine (this module and the existing
smart-edit pages alike) need a packaged-build check before release.

## Content direction and personalized discovery (phase one)

The factory has Projects / For you / Radar tabs, with one confirmed direction summary.
First-time users can review a creator-profile prefill, pick a draft category, enter identity,
audience, primary platform, resources/boundaries and optional local style, or skip setup.
Manual projects/radar stay usable even when the new server capability is missing.

Saving direction uses optimistic revision checking and never calls AI or starts collection.
Optional AI plan generation has a configured-model quote and explicit confirmation; output
is an editable draft, not an auto-saved direction. The user must explicitly request merging
new keywords/platform into radar; existing creators, keywords and schedule are preserved.
The direction has a stable id and immutable revisions, separate from account display data.

For you reads a persisted batch for free, showing generation time/source count, chosen angle,
reason, source evidence and missing requirements. Refresh is an independently quoted job.
The server freezes direction/style/source/model context; only an accepted quote plus an
idempotency key can reserve credits and dispatch a one-shot provider job. Page reopening
observes existing handles rather than automatically creating another job. Cache and feedback
are account-scoped; saved/dismissed/selected feedback does not invoke the model.

The server limits evidence to the current user's radar collections, deduplicates sources,
rejects fabricated/foreign references and records title-only evidence as unknown content.
A generation that yields no usable topic returns an explicit empty batch with refund,
not invented recommendations. Older-direction batches stay readable but are marked stale.

Create this persists the exact topicBrief in the local project. Its recommendation id, not
source id, deduplicates repeated creation. Different angles from one source may become
different projects. The brief keeps direction revision, audience, angle, rationale, outline,
missing evidence and server-owned sources. Later direction changes never rewrite it.
Script generation sends an explicit topicBrief+topic path (no inspirationId) so the chosen
angle takes precedence; the backend verifies the brief against the owned stored candidate.
The existing manual source-one-project path remains unchanged.

New paid features `nexcut_content_direction_plan` and `nexcut_topic_recommend` must be
configured in the existing credit administration/seed path; missing/disabled pricing blocks
provider dispatch. Existing radar/script/presenter/edit pricing remains independent. First
phase does not enable scheduling, multi-direction accounts or published-performance learning.
Real provider recommendation usefulness is not established by the offline contract tests.

## Discovery phase two: decisions, alternatives and review

The For you view offers Latest / Saved / Dismissed / Selected. Latest reads only the last
regular recommendation batch; the other views use an owned cross-batch candidate query
with bounded cursor paging. A saved candidate stays reachable after a newer batch or a
renderer restart. Browsing, paging, source detail and feedback never call a model.

Not for me opens an optional reason dialog. Codes distinguish off-direction, already
covered, too difficult, missing resources, unsupported stance and other. Existing text
reasons stay readable; restore is explicit. Preference feedback is not proof of source
truth, production success or a permanent content boundary. Resource/stance/difficulty
feedback must not exhaust a source for every future angle.

Get another angle quotes `nexcut_topic_reangle` independently, using only an owned parent
brief and its frozen evidence plus the current compatible direction. A stale parent asks
for direction/recommendation review instead of silently changing its context. Confirmation
uses the existing admission/lease/refund machinery and a candidate-scoped observation
handle. Alternatives have new recommendation identities; they never overwrite the original
brief or project. Reopening stored results does not run the model or collect evidence again.

Saving an existing direction first displays a before/after review of changed fields,
keyword/platform additions, retained radar terms and the effects on old recommendations.
Cancel writes nothing; confirm keeps existing creators, schedule and project snapshots.
Revision conflicts retain draft input and require the latest state to be reviewed.

## Discovery phase three: budgeted opt-in automation

Automation is a server-owned coordinator, not a desktop timer. Default config and worker
gate are disabled; factory reads never authorize work. Users explicitly choose collection/
recommendation stages, daily/weekly time and IANA timezone, per-run request/credit limits,
and UTC-day/month request/credit budgets. Active reservations count in every current UTC
window. Attempted requests use their dispatch windows; reconciled net credits use their
settlement window when the hold is released. This prevents midnight completion from
escaping the new day/month cap. Existing useful partial collection can charge the planned
request batch; this phase does not promise proportional per-request refunds.

Before enable or enabled-settings changes, a free preview freezes direction/radar/model/
pricing and exact requested config. Confirmation consumes that owned preview with config
revision checking. Saving does not run now. Changed consent inputs/prices require review;
legacy radar schedules cannot collect the same account in parallel. Manual work remains
available when the automation capability/worker is unavailable.

At each new stage, the server checks enabled/revision/consent, price, balance and remaining
caps under account admission lock. One scheduled slot has one durable run; multiple workers
cannot duplicate provider work. Overdue scheduling never bursts missed slots. Pause stops
new stages; accepted external work is observed/settled, not blindly retried. Interrupted
unknown outcomes are fenced and reported rather than silently resubmitted.

Runs and in-app notices are durable owned records. The desktop shows status, actual charged/
reserved credits, stage handles/results and safe reasons. Notices for useful results or
budget/error/review states can be acknowledged; opening a notice reads current saved topics,
never automatically creates a project or script. This does not imply OS/WeChat push or
published-performance learning. Production worker enablement needs explicit release approval.

## Persistent content calendar

The discovery workspace includes a server-owned calendar tab. Date/time is intended
publication, not a publish action; production start is separately derived from lead time.
Signed-in accounts can add a direct topic or drag/click-add an owned idea/recommendation,
review before saving, reschedule with revision fencing, and confirm cancellation without
deleting sources/projects/jobs. Month/week views and a narrow date list use shared controls.

Agent planning requires a confirmed content direction and owned existing material. Quote,
paid admission, job observation, immutable draft review and atomic calendar confirmation
are separate actions. Only empty permitted dates are filled; no confirmed arrangement is
overwritten. Proposed rows are locked with automatic generation off. Applying a draft does
not authorize video generation or publishing.

Exact create/production identities and update revisions persist in an account-scoped local
mutation outbox before dispatch. Reopening only restores the pending request; it never
submits work automatically. Unknown outcomes lock inputs; retry reuses the original identity.
Revision-fenced PUT recovery first reads whether the original update succeeded. Corrupt or
unavailable storage fails closed before new admission. Planning jobs and draft confirmations
also persist their replay identity. Account switching clears visible prior-account state.

**Capped production:** supported photo avatars with bound voices use server-controlled direct
TTS, measured audio, lipsync and controlled merge. Quote freezes source/direction/model,
voice/image, configured prices/workflows, instance type and retries. `durationSeconds` is a
hard accepted-audio maximum; over-cap/invalid audio never reaches a new lipsync stage.
Calendar reserves script + maximum presenter credits once; internal jobs are prepaid and
cannot double-debit. Successful per-second settlement refunds unused credit once. Unknown
submissions preserve their holds and cannot be blindly replayed. Cancellation stops new
stages, but an already accepted completed artifact is still billed at its authorized cost.

Manual generation needs exact explicit consent (`consentAvailable`, `productionAvailable`,
non-estimate and `durationIsHardMaximum`). Automatic consent is separate and saving it
never charges. Worker defaults off; eligible due admission rechecks everything, skips missed
30-minute windows and never bursts catch-up jobs. Accepted manual recovery continues with
automation off. Separate rotating recovery queues prevent permanent unknown tasks from
starving new admissions. Settled runs release active editing locks, preserving identities.

Unsupported video avatars/opaque workflows, missing config or old estimate-only servers
remain fail-closed. Existing owned root presenter jobs can still be linked/observed; only
final HTTPS video/merge output is ready for review, never published. Local project association
is backward-compatible and uses the same admission domain. A general arbitrary-task picker
is not included. Real supplier/packaged/PostgreSQL release validation is not inferred from mocks.

Calendar acceptance uses `content-calendar-{model,recovery,projects,user-path}.test.mjs` with a
16-scenario controlled Electron path plus three planner lifecycle probes, desktop/narrow/localized CDP screenshots and no paid
calls. See [integration verification](../../20261125-calendar-integration-verification.md).

## Radar management

The radar tab opens a management page, not a flat form. Watched creators and keywords
are separate card sections; each card shows its name, platform, avatar or fallback icon,
and collected count. Counts and drill-down use exact backend `sourceType`, `sourceLabel`
and creator platform attribution, never title/author substring guesses. Counts cover the
loaded library (up to 500 recent ideas); the UI labels this scope.

Clicking a source card filters collected ideas within the radar tab; clearing the filter
restores collected radar ideas only. Reading a radar idea still does not create a project. Removing a source confirms twice
and changes configuration only; previously collected ideas remain intact.

Top-right **Add** opens a keyword/creator dialog. Keywords split on lines or commas,
deduplicate, and respect the backend 20-keyword limit. Creators retain stable id/platform/
name/accountRef/enabled; new creators need a profile link/account id and respect the
30-creator limit. AI suggestions remain optional and backend-priced, with the existing
20-character intro minimum. **Collection settings** opens platform/schedule editing;
schedules serialize to the existing canonical contract. Failed saves leave inputs intact.

**Update now** requests a backend quote; only explicit confirmation dispatches collection.
Mutation locks prevent duplicate submits. Progress and failure remain visible; successful
completion refreshes the library and shows radar results. Unmount clears owned polling timers.
No frontend final price or new paid feature is introduced.

## Local IPC

`pi-desktop/nexcut/*` channels (Main top frame only):
`styles/list`, `styles/read`, `styles/reveal`, `styles/create`, `styles/addText`,
`factory/load`, `factory/save`, `ideaMedia/save`, `ideaMedia/remove`. Media IPC accepts an idea id
and bounded source URLs, not a filesystem path. Style operations take a validated folder name,
never a path; symlinked and hidden folders are ignored; `profile.json` reads are
capped at 256 KB; pasted samples need at least 80 characters and never overwrite
an existing file.

## Writing styles

Distillation runs locally through the bundled `nexcut.writing-dna` plugin
(licensed upstream writing-dna-skill plus the NexCut adapter skill). The Styles
page creates the folder, saves pasted text, opens the folder for documents, and
hands distillation to a new chat with `startAgentTask`. Each style card is a single native
button that opens its detail by mouse or keyboard, without a hover action overlay.
The detail header's top-right toolbar owns Use this style, distill/re-distill and open-folder
actions (the latter two for user styles). There is no explicit mini-program upload/sync
feature or corresponding frontend request path. Script generation still reads the local
six-field profile and sends it through its existing generation contract.

## UI rules

No explanatory copy under titles; videos play only on hover; deletes confirm; primary
actions stay visible. Manual projects start only through the inline input. Style cards
have no hover action buttons: local operations appear only in the detail header.
Other new-asset actions remain top-right buttons with a modal.

### Shared smart-edit choices

Smart edit and the project's presenter form use the same `EditOptions` component.
Rough-cut and material-source options are text-only shared `SegmentedControl`s:
equal-width items, a consistent capsule inset and height, a flat selected fill,
and a visible keyboard-focus outline. Neither page displays the material-source
explanation beneath this group. Selection values, defaults, the user's material
folder selector, and the other edit-option groups remain unchanged.

## Tests

`apps/desktop/test/`: `nexcut-local.test.mjs` (Main service and IPC),
`content-factory-cloud`, `-store`, `-schedule`, `-flows`, `-pages` (SSR, zh/en),
`content-factory-user-path` (real Electron renderer with stubbed IPC and fetch: an idea
becomes a project on add, opens it directly, and runs script/presenter/edit on that page;
Back shows one project card; radar read-before-use and detail-only local style actions),
and the updated `nexcut-navigation*` tests. Radar configuration/attribution rules are
covered by `content-factory-radar.test.mjs`; the Electron user path covers management
cards, drill-down/read-before-use, save failure and retry, metadata preservation, creator
validation, settings, confirmed deletion, quote cancellation, collection failure/retry,
duplicate confirmation and completion refresh. Desktop and 640px narrow screenshots
are produced without real cloud calls or paid jobs.

Discovery phases add `content-discovery-{client,projects,direction-diff,user-path,phase2-user-path,automation-client,phase3-user-path}.test.mjs`. The phase-three path covers free/default-off
reads, explicit preview/cancel/consent, disabled saves, pause, history, notice entry/read,
account-switch stale responses and input bounds. Its isolated route uses the production
scroll container and asserts bottom actions remain reachable at 1280px and 390px. The
factory path verifies a notice refreshes persisted recommendations without project/script
creation or paid dispatch. Final local results and CDP evidence are recorded in the plan.
