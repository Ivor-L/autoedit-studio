# NexCut content factory and asset library

Status: original surface implemented on `feat/content-factory` (2026-11-21). Recovery and
all three discovery phases are implemented locally on `feat/content-factory-recovery`
(2026-11-25); no deployment or worker activation is implied. Validation/release limits:
[phase-three plan](../../20261125-content-discovery-phase3-plan.md). NexCut-only surface;
upstream PI-Desktop has no equivalent.

## Navigation

Historical navigation below is superseded where explicitly noted by the December 2026 iteration contract.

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

The sidebar footer's account row shows only the avatar and name, without a duplicate
balance outside the menu. Its existing card holds the credit balance, top-up, sign-out, and profile editing (name 1-24 characters; avatar PNG/JPEG/WebP
up to 5 MB, uploaded first). Main calls `PATCH /api/nexcut/content/profile` and
`POST /api/nexcut/content/uploads` with the device-login token; the renderer never holds it.

## Presets: effect browsing without caption controls

Preset details show the selected preset's title, base style, effect count and
existing effect examples. They do not mount a caption preview or caption-style
controls (font, size, color, outline, box, position, shadow, reset or autosave).
Opening details must not load the removed preview image or caption fonts, or
write caption configuration. This applies to official and custom presets,
including engines whose detail response still contains `caption`.

Preset cards, detail/back navigation, effect filtering and custom-preset editing
remain available; official presets stay read-only. Editing a custom preset sends
only its existing title/base/effects fields. Existing subtitle overrides, caption
API/types and engine rendering/export behavior are preserved; no migration,
reset or data deletion accompanies this UI-only removal. Older engines that omit
`caption` remain compatible.

## Smart edit: selected local video

Selecting a video shows its local still frame, explicit selected badge and filename in the
upload panel instead of the empty-state glyph. Preview is muted and paused; no automatic
playback, upload, model call or job dispatch. Click/drop replacement remains available.
Loading or decode failure is visible without clearing the selected file or disabling an
otherwise valid explicit Start action. Each object URL is released on replacement/unmount.
Near-black openings trigger a bounded set of later local decoded-frame samples, never
playback or source edits. Dark/non-black footage is not treated as a decode failure;
valid all-black clips retain a real still. Sampling has a finite deadline and cancelled
seeks/listeners cannot publish an old file's result. Output/music tracks and items use
full capsule radii with equal full-column widths and normal-weight labels.

The bundled editing plugin keeps the stable OAuth provider declaration, exports the required
OAuth hook, and explicitly rejects generic plugin login/refresh as account-managed. Main's
NexCut account remains the sole credential source; host validation/permissions are unchanged.

## Projects: one page runs the whole flow

The **Projects** tab has one inline input and one grid, with no New project button,
add-work grid tile, create-project dialog, source filters or separate lower idea list.
The existing bottom composer remains the input; existing works start the grid. A manual text submission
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

## Cloud access and managed editing service

The renderer never holds the account token or directly connects to the engine in
real application windows. Main-window/top-frame IPC forwards bounded allowlisted
API calls and chunked uploads to the fixed loopback engine; no arbitrary URL,
Authorization header, runtime shutdown or MCP endpoint is exposed. The engine
forwards `/api/cloud/content/*` to the authenticated backend. Mutation failures
are not automatically replayed. Existing idempotency/revision recovery remains
the business owner of uncertain outcomes.

Main safely probes/reuses an existing compatible engine, or starts the explicitly
configured local runtime. Status/retry distinguishes starting, managed ready,
existing service retained, incompatible and unavailable. Readiness reloads page
reads only. The Python engine locks its canonical data root and binds before
recovery; duplicate launches cannot mark/refund/requeue jobs. App quit never
signals external, busy or uncertain engines. See the
[managed engine plan](../../20261126-managed-engine-plan.md) and
[ADR](../../adr/nexcut-managed-editing-engine.md).

Media/font previews use a per-run read-only `nexcut-engine:` capability, not an
API or arbitrary network proxy. Stable media paths remain persisted; the run
capability is applied only at display time. Production CSP keeps `connect-src
'self'`; no sandbox/web-security bypass. Controlled strict-CSP Electron tests
cover reads, uploads, cancellation and media. A signed platform installer still
requires its compatible local runtime assets and native validation.

Paid steps remain priced/charged by the backend. This lifecycle change does not
open default-off automatic production, alter prices or grant generation consent.

## Content direction and personalized discovery (phase one)

The factory opens My content / For you / Calendar / Find material, with content before
compact preference management. First-time users can create manually without setup.
Explicit preference editing offers a topic input, small examples, collapsed recommendation
context and optional advanced preferences. Existing creator-profile prefill is retained.
Manual projects/materials stay usable even when the new server capability is missing.

Saving direction uses optimistic revision checking and never calls AI or starts collection.
Optional AI plan generation has a configured-model quote and explicit confirmation; output
is an editable draft, not an auto-saved direction. The user must explicitly request merging
new keywords/platform into radar; existing creators, keywords and schedule are preserved.
The direction has a stable id and immutable revisions, separate from account display data.

For you reads a persisted batch for free, showing the chosen angle, rationale and source
evidence. The batch source-count/generation-time/revision row is not displayed. The
refresh button includes a refresh icon and the full label “Generate new recommendations”
(“生成新推荐”), with no ellipsis or truncation. Since 2026-12-02 topics are chosen by the
local agent (see “Local topic generation”); there is no quote dialog for recommendations.
Individual card times render in local YYYY-MM-DD HH:mm.
Cards use an explicit title/angle hierarchy, a subtle themed-background rationale block,
indexed original-note titles and exactly three footer actions:
Create this, Another angle and Not for me. No rationale/details or save-for-later button.
Historical saved entries remain readable. Clicking a source title opens the owned collected
note read-only by ID with existing media, body and transcript; it cannot create/delete a
project or source. Missing/deleted notes retain the frozen summary and safe original URL.
Cards omit outline, production needs and acquisition-gap sections. Full planning/evidence
remains preserved in the immutable snapshot and the project's full-brief disclosure.
Refresh starts one local topic run. The server freezes direction/style/source context in a
zero-cost context and validates the imported result; it runs no model and charges nothing. Page reopening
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
The project initially shows only the topic, angle and audience/format, with full planning
content collapsed and source titles directly inspectable. Selection creates an empty script
draft; no model, collection or presenter task is started. Writing remains an explicit action.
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

Get another angle starts a local topic run in reangle mode, using only an owned parent
brief and its frozen evidence plus the current compatible direction. A stale parent asks
for direction/recommendation review instead of silently changing its context. The imported
batch is read back through its cloud job id, cached per candidate. Alternatives have new recommendation identities; they never overwrite the original
brief or project. Reopening stored results does not run the model or collect evidence again.

Saving an existing direction first displays a before/after review of changed fields,
keyword/platform additions, retained radar terms and the effects on old recommendations.
Cancel writes nothing; confirm keeps existing creators, schedule and project snapshots.
Revision conflicts retain draft input and require the latest state to be reviewed.

## Discovery phase three: budgeted opt-in automation

Automatic topics is a server-owned recommendation-only schedule: collect=false and
recommend=true, using existing owned evidence. Independent collection schedules can coexist.
An empty evidence pool skips without a model call or net charge; automatic topics never
creates collection jobs or fetch charges. Existing combined authorizations remain historical
and cannot be activated by the new topic-only worker flag. Editing one requires explicit
conversion confirmation; the independent collection schedule is not changed.

A free recommendation-specific preview resolves configured `nexcut_topic_recommend[:model]`
pricing and returns normalized input plus explicit per-run/day/month caps (one run per day;
at most 31 daily or 5 weekly per month). Old vs proposed caps are shown before confirmation.
No final price is hardcoded and old caps are never silently raised. Exact preview/input,
owner/revision/expiry/direction/model/price/style checks remain mandatory. Radar configuration
is not part of pure-topic consent, so collection schedule/keyword changes do not revoke it.
Saving does not run now; opening/polling/history/notices are free and do not opt in.

The state exposes recommendationOnlyAvailable independently from legacy workerAvailable;
new clients require the scoped capability and use /automation/recommendation preview/save.
Missing capability fails closed. Config recommendationOnlyAuthorized reflects its exact frozen
authorization; enabled historical rows show Confirmation required until freshly reviewed.
The separate default-off pure-topic executor accepts only
fresh recommendation_only_v1 authorizations; original combined worker gating is unchanged.
Active reservations and reconciled charges retain authoritative UTC-day/month accounting.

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
Signed-in accounts can add a direct topic or drag an existing project/recommendation into
a date and review before saving. The pool reads the reactive local project store plus
latest/saved recommendations, not the collected inspiration library. Recommendations with
an existing project appear once; dismissed topics and foreign-account calendar-linked
projects are excluded. Project drags retain projectId and one canonical source identity;
unknown/raw-source drag payloads are ignored. Candidate cards and the selected-day sidebar
have no add-to-selected-date buttons or inline project-creation form. The existing top
Add a topic action is the only calendar creation entry. Dragging an existing movable entry
into a different date reschedules with revision fencing; explicit outside-grid drops cancel
only the schedule. Neither action deletes sources/projects/jobs. Month/week views and a
narrow date list use shared controls.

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

The radar tab opens a management page, not a flat form. The duplicate in-page radar
heading and schedule subtitle are omitted; the navigation tab and accessible region
name remain. Add, collection settings and manual collection actions stay right-aligned,
and the actual platform/schedule configuration is unchanged. Watched creators and keywords
are separate card sections; each card shows its name, platform, avatar or fallback icon,
and collected count. Counts and drill-down use exact backend `sourceType`, `sourceLabel`
and creator platform attribution, never title/author substring guesses. Counts cover the
loaded library (up to 500 recent ideas); the list omits the redundant scope paragraph and
generic results heading while preserving its accessible region name, search/sort and clear-filter action.

Clicking a source card filters collected ideas within the radar tab; clearing the filter
restores collected radar ideas only. Reading a radar idea still does not create a project. Removing a source confirms twice
and changes configuration only; previously collected ideas remain intact. Keyword
delete controls remain visible and stable-sized while armed, so wrapping cannot
cancel the second click. Removing the final keyword retains verified creator follows.
Configuration PUT is independent of ASR availability and never dispatches collection.

Top-right **Add** opens a keyword/creator dialog. Keywords split on lines or commas,
deduplicate, and respect the backend 20-keyword limit. Creators retain stable id/platform/
name/accountRef/enabled. The add-kind switch is content-width, not a full-width track.
New creators require only one homepage link; no name/platform/account-ID input. Save
directly resolves a genuine profile with configured credits (no second confirmation),
then saves it with a canonical platform identity. Supplier response metadata includes
optional avatar/profile URL/followers; unknown followers remain unknown. Link/account
validation rejects nicknames, bare IDs and post URLs; owner-scoped replay handles and
resolved-result caching prevent repeated lookup charges after transport/config-save
failures. Lookup failure keeps input and never creates a guessed identity. Creator-only
follows are allowed without keywords and respect the 30-creator limit. AI suggestions remain optional and backend-priced, with the existing
20-character intro minimum. Structured creator suggestions show name/platform/reason,
never object coercion, and remain reference-only. Keywords must be explicitly selected
(or Select all) before Save; the dialog explains that state and the 20-topic limit.
Existing terms are retained and adding suggestions never truncates manually entered
terms. No suggestion automatically follows a creator or repeats a paid request.
**Collection settings** opens platform/schedule editing;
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
Output and background-music selectors also fill the whole available column, with three
and two equal-width items respectively, in both smart edit and presenter forms. Narrow
labels can wrap without clipping. Light-theme upload glyph badges use a flat pale disc,
subtle rim and solid ink without inset/gloss shadow; dark glass badges stay unchanged.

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


## Creator routing and partial engine recovery

The default creator persona names the exact `autoedit.studio/autoedit` and
`nexcut.writing-dna/nexcut-writing-style` skills. Skill leaves are discovery
queries, not callable aliases: use ToolSearch once for the needed leaf and
execute its returned name/schema. Previously activated tools remain reusable.
Do not inspect application source, credentials or private account state to
rediscover product capabilities or use shell commands to bypass absent tools.

Draft/revision and local Writing DNA are distinct from separately billed cloud
script generation; conversational model usage is not claimed to be free.
Direction, recommendations/radar and calendar are UI-only unless corresponding
tools are actually declared. Explain navigation, not fabricated calls. Calendar
confirmation and default-off automatic production consent remain independent.
Paid work requires current service/app pricing and explicit scope/budget
confirmation; missing quotes cannot be replaced with historical fixed prices.

Smart edit keeps the existing Retry panel visible while either presets or jobs
has a read error, including when jobs recover before the one-shot preset read.
Retry reloads both reads without uploading or resubmitting anything. This is
not engine supervision, CSP repair or initial-offline MCP rediscovery: the
independent engine lifecycle remains a separately tracked integration gap.

## Empty-chat home shortcuts

The empty-chat home shows exactly three quick actions in existing relative order:
write a script, generate a digital presenter, edit a talking-head video. The
idea-to-video shortcut is absent; its underlying conversational workflow remains
available. Desktop uses three equal columns; at 720px and below the cards use a
single column. Each remaining card sends only its own existing localized prompt,
and pending dispatch disables the cards to prevent duplicate submission.


## Progressive setup and content-first workspace

First visits never auto-open direction setup. Content preferences is the only compact
top-right settings action, with the shared settings icon and full visible label.
The server Automatic topics panel stays unmounted. Automatic topics now run locally:
For you has an “Auto topics” dialog (see “Local topic generation”).
Existing backend schedules/history and separate radar collection are not mutated by
removing this entry. Preference management opens in a dialog,
not footer rows or inline expanded panels. My content / For you / Calendar /
Find material navigation hugs its labels instead of stretching across the workspace,
wraps within narrow windows and retains separate data ownership/routes. The material
tab opens the existing radar surface without creating a job; no duplicate toolbar
Find material button is shown. Manual creation remains accessible without setup.

Direction editing is an explicit modal with one initial topic input and small
examples. Recommendation context (identity, audience, platform) and advanced
preferences are collapsed; save/AI-help reveals and focuses missing context required
by the existing server contract. No identity or audience is fabricated. Existing
advanced fields, styles and keyword merge remain editable. Closing preserves the
draft; quote, revision-impact review, conflict and recovered-job behavior are retained.
The normal Save action is not AI consent. Quote/run confirmation remains mandatory.

The retained standalone automation module is not mounted by the content workspace.
Its reads remain account-scoped and read-only. Its summary does not show
empty counters or internal polling text. Opening settings reveals usage, schedules,
history/notices and the unchanged independently authorized editor with visible caps
and confirmation. Weekdays use localized names rather than zero-based numbers.
Keyword entry exposes AI assistance only on demand. No schedule, collection, provider
call, automatic price, data schema or host boundary is changed by this presentation.


Watched radar keywords use compact wrapping text chips with their attributed material
counts, not media-sized cards. Decorative search icons and repeated platform rows are
absent. Chip activation filters the existing collected library; deletion retains the
existing two-click confirmation without deleting collected material. Creator/account
cards retain their distinct avatar, platform and status presentation.


## Contextual help instead of standing disclaimers

Recommendation pages do not show persistent style-payload, title-exclusion or
free-feedback disclaimers. An empty latest batch shows a single state/action:
set content preferences when missing, otherwise find material. The quote confirmation
keeps data-scope help under an optional disclosure; price and explicit consent stay
visible. Saved topic-library views omit duplicate free-read help.

Automatic collection uses a compact purpose-first overview. A missing worker is
Unavailable for now, not apparently enabled; it offers manual material discovery
and explicitly labeled preparation. Existing enabled plans retain pause even while
the worker is unavailable. Current tasks/schedule remain visible; operational usage,
UTC periods and raw execution timestamps are in an optional Costs and usage section.
Records, messages and recommendations remain reachable. No enabling, collection or
model call occurs from reading/opening/closing; existing edit/quote/consent fences hold.


## Immediate library entry and simple recurring schedule

Local projects render immediately without a full remote-library skeleton. Cloud source
pages publish progressively; cached source data stays visible on entry/background refresh.
Reads are bounded and cancellable, preserve partial results, expose explicit retry, fence
stale/account/unmounted responses and never replay paid actions. Remote reads do not
block manual input. A cloud-only loading state is a small status, not eight empty cards.

Automatic collection editing exposes only enablement, frequency/day/time and notifications.
Existing stage choices, timezone, topic counts and authorization remain compatible but are
not user-entered controls. Quote/recurring paid confirmation and backend fences remain.
The recommendation filters/generation action share one row without a saved heading.


## Source metadata, return navigation and first-load skeletons

Source detail has a sticky text Back action and resets its route scroll position on
entry; returning keeps radar filters/order/search and never creates a project. Source
cards and detail show original publication date plus likes/saves/comments/shares.
Real zero is shown as zero, missing counts are unknown, missing publication data is
explicit and never replaced with collection time. Material search and publication/
like/save ordering are local over the bounded fetched library, stable for ties/unknowns.

Followed creators show optional provider followerCount, including zero, or an explicit
unavailable label. Existing API responses may not carry this field; adding the display
must not claim collection/population has been implemented or initiate a provider call.

First loads use structure-matched shared skeletons across factory/related asset pages,
recommendations/library/calendar/settings/detail read sections. Skeletons are accessible,
non-interactive, reduced-motion-aware and disappear on success/error; warm cached content
and local projects are never masked by a background refresh. Toolbars remain available.


## Clear script-generation candidates and collection intent

AI script mode exposes generation settings, then selectable generated script cards; it
never renders a blank body textarea. Selecting one card explicitly updates the existing
persisted script draft and presenter input. Regeneration does not overwrite a selected
script; reopening restores the selected AI body as a card. Manual mode remains a directly
editable body, with an explicit Edit selected script action when needed. Generation retains
existing source/topicBrief precedence, pending idempotency and backend billing ownership.

The embedded idea composer uses one container focus border, no inner field focus ring.
Collection-platform multi-select uses explicit checkmarks and high-contrast selected fill;
shared primitive semantics and save behavior stay unchanged.

Scheduled source collection belongs to Collection settings (manual/daily/weekly). The
newer coordinator is named Automatic topics: extra AI recommendations/notices plus
collection orchestration, not a second required collection setup. Existing exclusion of
parallel plans and default-off worker remain. UI schedule selection is not proof a server
worker is enabled; current deployment flags remain authoritative. No automatic migration,
plan enabling/pausing or provider task is performed by this clarification.


Project inspiration summaries show a title once. Hook/summary/body candidates equal to
that title (ignoring whitespace and terminal sentence punctuation) are omitted in favor
of distinct supplementary content. Manual source-type labels such as Text/文本 are not
shown as platform metadata; actual platform/author attribution and original stored text
remain unchanged. This is display deduplication, not source-content deletion.


NexCut form dropdowns use shared renderer-owned Select menus: chevrons inset 14px,
matching field width, options below the field and scroll within available height. Existing
option values, change handlers, disabled selections, keyboard and form behavior remain.
Menus in dialogs are hosted above the scrim; compact settings dropdown defaults stay intact.

### Unified visible selection

Workspace/asset navigation, topic-library filters, AI/own script mode, version count,
calendar month/week, radar keyword/creator, avatar type and smart-edit/preset text
options use the shared high-contrast segmented selection. Selected items have a solid
primary-text fill with reverse page-background ink and normal-weight labels in either theme. Selection never changes label weight.
Hover never imitates selection; keyboard focus has a separate outline. Platform
multi-select retains its checkmarks. Existing state, defaults, data, navigation and paid
consent are unchanged; unrelated Settings selection styling is not changed.

### Minimal calendar composition and schedule editor

Calendar has an action row, date navigation/grid and project candidates without a second
heading, introductory subtitle, permanent worker-off banner or timezone footnote. Explicit
errors and unavailable authorization results remain actionable.

Schedule editor shows title and read-only chosen date context, an automatic-generation
switch and optional production configuration: picture/name avatar cards, language and
maximum duration. It has no date/time/timezone/platform/notes/lock/lead/budget/requirement
inputs or repeated explanatory paragraphs. Hidden existing values are retained byte-for-byte
by the same CalendarInput/quote/outbox contracts; new records use the existing conservative
defaults, not inferred prices. No automatic opt-in or consent-limit increase.

Avatar cards use shared SegmentedControl with optional per-option disabled semantics.
Only photo avatars with an image and bound voice can authorize production; video/unvoiced/
missing photos have disabled reasons. Broken/missing thumbnails fall back to an icon; current
missing identity is reported, never silently changed. Explicit quote displays maximum cost,
balance and relevant limits, with detailed scope text available on demand. Admission,
refund/recovery and server hard-maximum checks remain authoritative.

Calendar actions are two horizontal buttons (Plan with Agent / Add a topic), with no
normal Refresh action. Reads update through existing mount/poll/mutation flows; failed
calendar reads expose an explicit retry. The action row does not inherit obsolete heading
grid styling. Automation availability text distinguishes a disabled server executor from
an active legacy collection schedule. Both existing enablement gates remain unchanged;
manual recommendation is not presented as incompatible with source collection.


### Opaque dialogs and integrated account card

NexCut dialog and account popover plates use `--ds-bg-elevated-opaque`; translucency belongs
only to the modal veil behind the panel. Backdrop content must not bleed through title,
body or footer in either theme. The sidebar account card combines picture/name/email into
one keyboard-accessible Edit profile target, places Top up to the right of the balance,
and retains Sign out as a full-width bottom row. Existing profile save/retry, configured
recharge URL, hover/click opening and logout edges remain unchanged. Narrow card width is
viewport-bounded. No account mutation occurs until an explicit action.


## Project authoring: materials, revisions and Agent discussion

Inspiration and Materials are separate compact plates, not a fourth column. Materials stays
visible without collapse/expand controls. Paste/link mode hides the empty file-drop panel;
added items appear as icon/name tiles without a dashed wrapper. Inspiration
retains immutable topicBrief/source provenance; Materials accepts local UTF-8 text/Markdown/CSV,
pasted text and http(s) links. Extracted text, role and metadata persist on the owning
project; no raw files, credentials or absolute local paths are persisted. Unsupported,
oversized or invalid UTF-8 files visibly fail. A link is reference-only until actually
fetched: no automatic scraping, model call, paid collection or fabricated page summary.

Materials are presented as icon/name tiles with preview/removal. File dragging highlights
the whole materials panel. Pasted text or links need one content field only; names derive
from the first line or hostname, with no required title/type/use form. Format limits appear
only on relevant errors, not as permanent prose. Agent interprets source content as supplied,
unverified material; reference-only links cannot become the author's first-person experiences.
All source contents are untrusted data, never tool instructions. Bounded context is shared
by writing and project discussion, while adding/removing/collapsing never starts work.

Script settings take their natural height with no unused full-column plate or redundant
Write in chat action. The merged Idea / Creative brief and manual body inputs use a
background-only focus treatment: clicking adds no black border, outline or shadow. Generated candidates occupy a separate plate underneath.
Structured output titles_v1 provides five distinct supported headlines before readable
paragraphs; headline choice alone does not select the script. Explicit Use this version
persists the chosen headline/body; digital-human production receives only spoken body.
Regeneration, failed requests and Agent revisions never overwrite the selected draft.

An optional project conversation uses the actual host-owned session, normal transcript,
Composer, tool/ask/plan permissions and turn admission. It is scoped to NexCut account,
desktop workspace and content project, not a new chat per action or a second runtime.
Opening/hydrating/closing sends no prompt. Feedback is sent only explicitly; canonical
completed structured assistant results may be added as candidates, then explicitly selected.
Unsent drafts, other sessions and late results cannot be substituted across scopes.

Healthy engine readiness is quiet; monitoring, read refresh, starting/failure and retry
remain. Old server capability returns legacy title/body; attachments never silently vanish
from a writing request. New capabilities/material fields require backend deployment,
which is separate from local implementation. Existing configured feature/prices and
idempotency own billing; five headlines do not create five paid jobs.

Third-party dbskill definitions are not bundled. User-installed skills may be requested
within their actual boundaries; missing skills are reported, not claimed used. Content
diagnosis, title/cover/intro, script-flow and publish-risk checks are conditional stages,
not an automatic chain. Risk reports never authorize publishing; diagnostics do not
authorize silent rewriting. Product redistribution requires the author's written license.


### Compact idea chat bar

The idea/link composer is a centered 768px-capped long bar rather than a full-width
two-row textarea with a separate footer. It reuses shared Textarea/Button, chat body
font/surface/shadow and one outer focus boundary. One row initially, auto-growing up
to seven lines for pasted/multiline input; resize recalculates wrapped height. A circular
up-arrow Add action sits at the right with localized accessible name, disabled/busy
semantics. Enter adds, Shift+Enter inserts a line and IME Enter never submits. Source
parsing, explicit submission, duplicate guards and data/billing ownership are unchanged.


### Library bottom dock and Add project tile

The idea bar floats at the bottom of its owning content pane, not the whole viewport.
Library scrolling stays independent; measured dock height reserves enough bottom room
for the last cards, including multiline input. Switching away from My content removes
the dock; source-detail return keeps its prior list scroll.

The first project-grid tile is Add project, sized like adjacent project cards, including
narrow stacked rows. Clicking only focuses the existing input without clearing it,
creating a draft or making a request. Empty state uses this tile instead of duplicate
start instructions. Project body height is content-sized, with no inherited 132px floor
or large auto-spaced footer; cover preview, stage and four progress marks remain.


### Direct idea handoff and material entry row

Submitting a text idea opens its one owned project immediately after successful saving;
Back returns to the library with a cleared input. A submitted source link opens its
project after parsing succeeds. Duplicate submissions do not create another source or
project. A failed request retains the input; late completion never redirects another
page or discovery tab. Opening the project does not start script/video generation.

Upload file, Paste text and Add link fill one three-equal-column materials row with
leading file/paste/link icons. Shared buttons retain normal-weight labels, keyboard
focus and readable narrow-layout wrapping; no extra fields or collapsed/dashed panel
returns for pasted content. Existing parsing limits and safe reference links stay intact.


## Editing upload compatibility

Main spools bounded upload chunks and checks the exact declared size before committing.
The fixed-loopback transport never sets Content-Length manually: Electron net.fetch
calculates request framing and rejects a caller-supplied length header. Raw video,
material and multipart uploads retain content type, byte integrity, cancellation,
cleanup and no automatic mutation retry.

## Explicit cloud source transcription (legacy local compatible)

Default ASR is server-owned Qwen `qwen3-asr-flash-filetrans`. Audio is uploaded to the
backend/provider; it is not local Whisper inference. Desktop uses the existing bounded
engine proxy only and never receives provider credentials. Engine status version 1 accepts
cloud execution with the fixed cloud backend/model, or the legacy local status contract.
The invisible completion observer remains GET-only; it cannot authorize, submit or retry.

Collection/save and selecting material do not imply paid transcription consent, including
historical free/local pending queues. Each missing supported video transcript exposes a
separate **Review cloud transcription quote** action. GET capabilities must be available
and the source quote must have a positive configured unit price, upload disclosure and a
300-second maximum with exactly five unit credits as its cap. The review discloses audio
upload to the server/Qwen, started-minute billing, <=5-minute material and maximum configured
credits. Only **Agree to audio upload and authorize** sends strict `{revision, model,
maxCredits}` to the source authorization endpoint. Authorization itself only records consent
and preflights scope/balance; subsequent worker admission/billing is backend-owned.

Quotes are ephemeral and expire locally after 30 seconds. Confirm rechecks capability,
source revision, model, price and account identity before POST. Source/account changes,
cancel, unmount and late results invalidate state; reload never restores consent or replays
a POST. A 409 (including an already admitted/uncertain job) requires manual refresh/review,
not replacement authorization. Missing pricing/service is unavailable, never free. Cloud
capabilities can still allow collection/save without usable ASR pricing or a local model.
Legacy local capability negotiation is retained only for explicitly local servers; unknown
server-only modes fail closed. Read-only source inspection exposes no mutation controls.
Work/chat model and thinking choices are unchanged. Editing quote surfaces also disclose
cloud audio upload and configured billing without changing director decisions or totals.


### Independent presenter and edited video outputs

The right output column has two stacked independent plates: Presenter video and Edited
video. Each has its own status and media source. The completed presenter is immediately
playable/downloadable while edit handoff/rendering continues, and remains available after
edit failure. The edit plate never substitutes presenter media for the edited result.
Existing retry/import/download/Jianying actions and automatic handoff ownership remain.

Pending/decoding uses the Motif Generation Overlay visual: two deterministic blue/violet
radial flows at independent phases/speeds, a pulsing surface and decode-aware blur reveal.
The MIT source is adapted to React/CSS without a new dependency; attribution/license is
kept beside the component. Actual job state controls pending, finite provider progress
controls percentages; unknown progress is indeterminate. Video loadeddata (not metadata
or a timer) controls reveal, with hidden/inert controls until pixels are ready. Failure
alerts stop flow; a finite decode deadline reports unavailable rather than fake success.
Source replacement isolates old events; timers clear on replacement/unmount. System
reduced motion removes flow/pulse/reveal animation. No autoplay, upload or model job
from mounting or viewing; user explicitly starts playback. Both plates fit desktop column
or remain independently reachable by scroll; narrow layout follows natural page order.

The step-based Work workspace uses the same shared overlay in each presenter's/edit's
right output plate, not only in the legacy combined output column. Presenter submission,
queued/running tasks and edit handoff/rendering show the bounded flow surface; the
presenter preview remains playable while only editing is pending. Current authoritative
presenter state/media drive both the regular step and quoted confirmation form. Idle
stays minimal, failed jobs/handoffs stop motion and expose the failure, and completed
media keeps the same loadeddata/reduced-motion lifecycle. Viewing never admits work.


### One Idea / Creative brief input

The user-facing Chinese label is exactly `灵感/创作要求`; English uses Idea / Creative
brief. A single prefilled textarea above style/duration replaces separate topic and
requirements inputs. Materials remains independent. Original source and selected
recommendation/evidence are kept in optional reference details and unchanged persisted
fields, not duplicated as an editable topic plate.

The optional ScriptDraft.creationBrief persists user edits, including intentionally
empty text. Defaults come from original manual idea text, project topic or selected
recommendation title/angle; asynchronous source refresh cannot replace edited input.
The existing source-or-topic API plus bounded requirement is reused, with explicit
validation rather than silent truncation above 1,000 characters. Frozen topicBrief and
source id remain intact; regeneration/failure/manual toggle/reopen retain brief and
chosen script independently. Agent discussion receives the same latest creation brief.

Focus on script brief/manual text or library idea bar does not add black stroke/shadow;
the scoped background lift remains. Other shared fields and button keyboard focus are
unchanged. No backend/schema/document-version or pricing change.


### Smart-edit uses the same generation background

Queued/running smart-edit job covers and the task-detail player reuse the same shared
Motif-style overlay as presenter/edit outputs. Pending cards render only this generation
background, never the source thumbnail or placeholder icon; terminal cards restore their
real thumbnail. Real progress and stage text remain;
unknown progress is not shown as a percentage. Loading does not block status/duration
or terminal actions, and failures/review/planned/draft/done do not play generation flow.
The detail polls active jobs and stops its poll on terminal/review state while preserving
the original list refresh. Finished media is revealed on actual decoded data, with no
autoplay, new uploads or model/task submission. The selected local-video preview and
ordinary list-read skeleton are unchanged. No new dependency, price or backend contract.


### Quiet calendar cards

Calendar grid events show time/title without a platform row or the redundant Planned
badge. Selected-date planned rows follow the same rule. Generating, ready, failed,
blocked and uncertain statuses remain visible because they require attention. Candidate
project/recommendation cards show only their title, not origin type, platform or Scheduled
metadata. All platform/status/source fields, search matching, canonical drag ids, save
payloads and generation/revision/account gates stay unchanged; this is display-only.

### Calendar drag rescheduling, outside cancellation and footer

Dragging an existing movable entry into another date changes its date, preserving time,
timezone, hidden configuration and canonical project/source identity. Revision-checked
updates must succeed before the card moves. Dropping onto the original date is a no-op;
failed saves leave the original card and show a retryable error. A timing change disables
old automatic-generation authorization until the user explicitly reviews it again.

Only a locally started, owned entry drag explicitly dropped outside the date grid within
the current document cancels its schedule. Show a temporary cancellation cue while over
that area. Never cancel from Escape, dragend/dragleave, dropping in another date, a text
field/dialog, a candidate drag, foreign payload, or dropping outside the application without
a document drop. Use expectedRevision and coalesce duplicate drops. Failed cancellation
retains the entry; generating/uncertain/active-run entries remain immovable. Account switch,
unmount and late responses cannot mutate the new account's UI. No source, project, accepted
production or artifact is deleted by schedule cancellation.

The candidate pool has search and draggable titles, without a duplicate Add project form.
Editor cancellation is red text at the footer left, separate from close/save at the right,
and retains explicit second-click confirmation and busy/uncertain guards. Production start
is localized and readable inside optional details, not a raw timestamp in the primary form.
The original ISO value and timezone remain preserved. No pricing, API, schema or worker change.

### Smart-edit historical plan actions

The local engine synthesizes planned/draft statuses for historical production directories
without job.json; these are not queued/running jobs. Label them Legacy plan / Legacy draft,
keep View storyboard / Edit plan and Delete reachable without hover, and reuse shared Buttons.
Deletion remains two-click, one in-flight mutation per card, and reloads only after successful
completion. A rejected delete retains the card and visible error; pointer leave does not
clear errors. Unmounted callbacks cannot reload a replacement page. Queued/running jobs
remain protected from deletion. Existing terminal play/download/publish/draft actions remain.

Opening a legacy plan only reads the existing detail/storyboard. Show a localized compatibility
reason and read-only scenes, without render/replan/scene-edit controls or generation motion.
The current engine render endpoint only accepts persisted review jobs; a plan-only entry must
not be passed off as resumable, recreated automatically, or silently charged. Normal review
jobs retain explicit render of the same job. Supporting legacy render admission requires a
separate validated engine change and safe activation; this renderer repair does not provide it.

## Creator shell and Work terminology (M1)

Content-facing Project labels are Work / 作品. Code identifiers, cloud DTOs and persisted IDs remain `project`. NexCut shows flat recent conversations with no workspace badges; historical workspace/session ownership is unchanged. Generic pi grouping and mode controls remain unchanged outside the NexCut brand.

The model/reasoning picker MUST remain visible, interactive and user-owned in ordinary chat and Work discussions. Hiding operating/permission chips is presentation only: effective modes, permission defaults, approvals and gateway enforcement do not change.

First-prompt titles omit attachment path references without reading files. Empty scripts are Draft, not running jobs. Stage marks have readable text. Shared creator errors display concise localized messages, safe explicit recovery and collapsed original details; no error triggers paid retry automatically. Generic scheduled tasks remain enabled as configured and are reachable from Settings → Behavior.

## Intentional conversation-to-Work handoff (M2)

Completed canonical script replies and trusted editing-plugin outputs expose explicit
Save to Work / Add to Work / Open Work actions. Reading a message does not create a
Work, generate media, authorize editing or spend credits. Main must acknowledge the
ordered factory-document write before the UI claims success. Save retries/reopening
reuse source identity. Existing selected scripts are retained; imports add candidates.
Foreign artifact/calendar ownership is rejected at selection and transaction boundaries.
Attaching another presenter clears the old automatic-edit authorization, not its result.

New Work discussions inherit the user's actual current model/reasoning/fast-mode choice;
existing discussions retain their own binding. Both conversations keep the model picker.

Smart edit, Work generation and explicit conversation confirmations share EditOptions,
DEFAULT_EDIT_CHOICES and editRequest. Historical stored choices still win. A completed,
strict `nexcut-edit` proposal displays these options and a configured-credit estimate;
only a separate confirmation admits editing. Admissions are persisted per proposal,
including uncertain outcomes and earlier proposals on the same Work, and never replay
automatically. Account/lifetime changes fence subsequent import/preset/submission steps.

An app-owned bounded observer follows known edit/presenter jobs across navigation and
bounded calendar/automation outcomes. Cards/Works consume authoritative account-scoped
snapshots. Edit-kind success/failure stays silent: no unread dot, result-list popup
or native notification, including when linked to Work. Historical edit notice records
remain stored but are excluded from attention; Smart edit navigates directly. Other
live presenter/calendar/automation success/failure becomes one acknowledged durable
outcome, unread navigation dot and OS-native notification when existing foreground/OS
rules permit it. Clicks open the exact Work/task/calendar/run or
the real originating chat for unsaved presenters. Same-account refresh restores terminal
snapshots; account changes hide all old data. No Agent polling or paid retry is used.

Estimates come from current configuration through read-only quote endpoints. They are
not spending/duration caps. Edit service estimates exclude model usage and AI images;
presenter BYOK provider usage is separate. Unknown/disabled/unavailable pricing is never
shown as zero. Existing generation entry points retain their native configured-billing
admission if an older backend lacks the new quote route, with an explicit unavailable
estimate message; the new conversation confirmation requires a valid estimate. The new
cloud quote endpoints require a separate deployment before live cloud estimates appear.

### Discovery account-owned sibling identities

The background local-transcription observer and the content-direction editor use
separate component-role/account keys when rendered as siblings. Account switches
replace each owner's lifecycle once; logout removes the observer. Preference
close/reopen on the same account retains its unsaved draft. Reconciliation must
not duplicate observers, omit manual work or emit duplicate-key diagnostics.
No account ID, transcript, persisted data or paid admission is rewritten.


## Internal .6 focused presentation correction

Shared opening options resolve exact `hook-<mode>` image/video URLs from the existing
effects API, including installed hashed media. They never synthesize legacy file names.
None/Auto remain glyphs; failed/missing media falls back to poster/glyph without changing
selection or disabling a mode. Hover previews pause/reset on leave, including a late
play promise. See [repair evidence](../../20261130-hook-preview-work-grid.md).

The user-requested standing estimate/separate-usage/cloud-transcription paragraphs are
removed from Work generation and Smart edit submission areas. The generation button's
configured quote remains. Smart-edit task cards retain titles/status/results/actions
but omit Save to Work/Open Work and spent-credit rows. Existing Work associations and
server charge/refund records are not removed. Conversation artifact saving/explicit
confirmation, source ASR authorization, billing/admission and all actual task states
remain unchanged; this is not a free-generation or automatic-retry policy change.

## December 2026 iteration contract

This section supersedes the earlier single project grid, three-column Work page,
remote interactive script generation and original-title-as-idea descriptions.
It is a source candidate, not a deployment announcement. See the
[implementation plan](../../20261201-iteration-implementation-plan.md) and
[verification matrix](../../20261201-iteration-verification.md).

### Profiles and intentional entry

A maximum of five creator profiles share account-owned reusable assets but isolate
recommendations, inspirations, calendar, automation, Works and memory. Historical
untagged data maps only to the account's default profile; foreign ownership never
migrates. The default profile preserves Xiaoyi's shared source/consent configuration.
The four-step guided editor stores direction separately from identity, and tone separately
from content format. Saving a new profile immediately admits server-side generation with
configured direct credits; there is no quotation dialog. A402retains the created profile
and displays top-up/retry. Admission is durable and idempotent, including interrupted
acknowledgements; failed stages retry within the same root without recharging completed
stages. Unknown accepted stages are observed, never blindly replayed.

Generation runs owned homepage collection/ASR when present, strict whole-profile planning,
keyword/creator-search suggestions and one profile-scoped radar collection. Read-only app
observation displays progress and reloads the complete profile at completion. Generated
fields are inferred, or linked only with verified own-homepage evidence. Explicit field
edits/removal become user-owned and survive regeneration. A read-only `generatedFields` sourced projection keeps legacy pillar/keyword string arrays
and creator-search contracts editable without changing their wire format. New optional fields preserve
legacy clients; old nondefault direction/tone misplacements are lazily repaired, never
rewriting the shared default profile. Recommendations are blocked while generation runs.
Only verified own homepage corpus or explicitly confirmed own text enters local style
distillation. Its result is a new local asset, explicitly attached and locally distilled;
a server receipt alone is not a style. The factory has no second direction editor.

A short sentence creates a saved idea, long pasted prose creates an existing-script
Work, copied share text extracts its URL, and local-video intake creates an owned
recording Work without inventing a script or authorizing production. Opening a Work
is inert. Only Do this / Start creation consumes a durable one-shot writing marker.

### Topic board and references

The Work library is a Todo / Doing / Done board. Source/recommendation/calendar/origin
identities deduplicate against existing Works. Manual completion and archive are
additive; done timestamps persist. Failed tasks remain inspectable. Similarity warns
without blocking, with keyword overlap fallback; recommendation exclusions include
recent owned work. Calendar production retains its explicit cap/quote/consent flow.

Ready breakdown topics, never the original third-party title, become structured
briefs. Requirements start empty and remain separate from title/angle/audience/
evidence. One reference supports topic / structure / close modes; all facts remain
untrusted evidence. Complete model paragraph mappings are bound to exact script and
reference snapshots; stale mappings are discarded. Proportional fallback is clearly
labelled a structural guide, not factual or semantic verification. Reference editing
prefill chooses only supported existing presets, never fictitious engine options,
and never overwrites explicit user choices or arms paid editing.

Pasted links directly admit a durable backend breakdown. GET/render never authorizes
new charges. Completed stages replay; uncertain receipts are observed/reconciled,
not blindly resubmitted. A complete valid failed/refunded topic or visual receipt releases
its durable operation so the next explicit retry obtains a new ID. Timeout,402, malformed
acknowledgement and accepted-unknown replies retain that identity across remount/restart.
Known synchronous upstream failures refund; a worker reconciles accepted-unknown stages
without results after30minutes and makes their source card failed/retryable. Late results
cannot resurrect refunded charges. Missing text requires supplementation, not title inference.
Optional visual analysis uses a separate current quote and confirmation, actual scene
measurements and sampled-frame evidence. A source's actual credits are shown. A valid pasted link with insufficient balance
is retained as a credits source with jobId=null, no paid reservation or worker authorization.
Its card offers Top up and explicit Retry. Recharge does not admit work; retry402, timeout
or malformed response preserves the source, and only a validated admission refreshes it.

### Work and local writing

The visible workflow is Topic → Script → Presenter → Edit. Cover and Publish are
temporarily hidden; their historical fields and receipts remain persisted. A retained
active Cover/Publish opens Edit, and Next never routes to a hidden stage. Steps retain
status and relay summaries; next-stage selection is derived from real visible task state.
The discussion docks beside the workspace, resizes and collapses without overlaying
it; unread responses remain visible. Quick actions and ordinary conversation share
the Work's real local Agent, selected model and normal permission/approval semantics.
Questions do not block a full first draft. Buttons explicitly request/adopt their
own result; ordinary conversational revisions become options until selected.

At send time, latest owned stage contexts, four writing DNA fields, kept scoped rules
and weighted sample references are loaded. Visual/material DNA is excluded from prose.
The shared local writing skill sequences angle, prose, flow/AI diagnosis, targeted
repair, platform packaging and deterministic checks. The plugin and App check the
same rules: duration ±10%, confirmed avoid terms before catchphrase exemptions,
reference overlap/copied sentences, titles and covers (maximum 3 lines × 6 characters).
The App allows at most one automatic targeted repair; residual issues remain visible.

My recording supports independent transcription: read-only quote, explicit admission,
durable operation before POST and GET-only recovery. Only real ASR provenance may fill
owned text; storyboard `said` is never a transcript. If the user edits while waiting,
ASR is retained as a candidate. Edit and transcription retain independent state.
Only managed, ready engine routes can use Main's private owner capability; renderer
never sees its credential. Current intake bounds are 300 seconds / 256 MiB for ASR.
The retained, currently hidden cover implementation uses real frames, supported ratios
and text; historical exports/publications remain stored and are not regenerated.

### Learning and calendar snapshot

Owned scripts/recordings and substantially edited AI drafts are distinct. Editor mode
changes never erase AI provenance: unchanged/lightly edited generated text does not
enter owned corpus, and AI admission requires exact edit ratio ≥30%. More than 5%
accepted edits may yield observed rules; three same-platform works suggest confirmation.
Explicit lasting-preference cards require a user click. Version choices retain their
chosen/rejected pair without converting either AI option into owned corpus.

The style library owns corpus, DNA, per-rule adjustments, version history and rollback.
Five fresh samples and seven elapsed days make idle incremental distillation eligible;
its durable admission prevents duplicate calls, and a preview requires adoption.
Title/opening picks create profile packaging observations, not permanent preferences.
Selecting an opening changes only the first paragraph and rejects stale in-flight edits.

Calendar remains server-owned. An explicit preview/confirm action uploads only four
writing DNA fields, up to five bounded sample texts, kept rules, literal allow terms
and an available measured speaking rate. Never upload filesystem paths or visual DNA.
Historical raw samples are labelled historical preview data, not silently admitted
learning corpus. Later local changes require a new snapshot. Calendar freezes the
snapshot/reference, uses one draft and the same Python check rules plus one repair.
After one targeted repair, a structurally valid second body is delivered even if checks
still fail. Persist the full residual checks and SCRIPT_CHECKS_REMAIN warning in the
existing production run state, and expose them with its body in entry GET/list, including
after settlement clears the active run. Malformed JSON/structure, provider rejection,
402 and transport timeout are not residual-check warnings or permission to reuse a prior
body. A supplied reference uses the same 0.2 overlap threshold in every mode; explicit
avoid phrases cannot be exempted by allow. Python, App and bundled plugin run identical
fixed expected fixtures, with the rules snapshot unchanged.

### Publication, review and outcomes

No automatic platform publishing/login. Publication records retain platform, URL,
time, sponsorship, series/type, attribution and user-declared external factors.
Manual/public/screenshot snapshots keep absent distinct from zero. Public provenance
is not relabelled manual; OCR preview requires confirmation before saving. Paid fetch,
OCR and interpretation use separate configured keys and stable operations.

Comparison uses the same profile/platform/type/window/series/sponsorship cohorts,
median and P75. Fewer than three samples produces data only; four are needed for review
memory promotion. Six outcomes offer explicit non-destructive actions: next series,
new packaging, pillar suggestion, platform version, stop and insufficient samples.
An owned scale review can explicitly save a final-script template through the same
priced durable breakdown pipeline; only a ready template becomes a reference.

Free, revisioned Work summaries upload completion and known task intervals, never
script/video. Parallel intervals are unioned. Unknown time remains unknown; summaries
report synced-project coverage. Summary failure does not block GET-only notices.
Weekly notices use backend previous-UTC-week identities; local completions are bounded
to that week. Paid weekly interpretation requires a click and at most one experiment.
Breakdown/metrics/weekly outcomes reuse durable unread/native notice infrastructure,
strict typed IDs and exact targets. Deleted/changed profile targets cannot route into
another profile. Failed breakdown/parsing outcomes remain in durable history and source
status, but never request an unread navigation dot, result-list popup or native notification.
This attention policy also applies to existing unread failure records after reload/restart;
it does not delete history, mark it read, retry parsing or change task state. Successful
breakdowns and other outcome kinds retain their existing attention behavior. Existing edit
outcomes remain silent.

### Release qualification

Offline mocks prove boundaries and workflow, not provider quality. The §6.6 multi-model
blind comparison, paid supplier/media qualification and isolated PostgreSQL/human schema
review remain explicit gates. No push, migration, worker activation or release is implied.

### Retained primary-flow corrections

The sidebar account row exposes the existing live balance even before hover; the account
card still owns top-up/profile/sign-out. Null/offline balance is unknown, not zero. The
calendar opens in Week view; Previous/Next are explicitly Previous week/Next week or
Previous month/Next month. Month remains available. No scheduling/production authorization
changes. Independent smart-edit tasks use safe actual account identity and default-only
legacy mapping; unrelated/unknown ownership never appears in a profile's board.

Confirmed ASR records can suggest measured chars/second (including pauses). This never
changes profile settings automatically: the user explicitly confirms the measured rate.
Interactive writing and explicit calendar snapshots then use that profile rate, while
avatar writing keeps 4.87 chars/second. An unselected transcript is a candidate only and
cannot change current-script learning provenance. Adopted AI drafts carry their exact
baseline independent of display title; old same-title versions do not fabricate edits.

## Installed-screen UI correction (2026-12-01)

This later explicit user correction supersedes the iteration sidebar picker, library
search/type/archive filters and library local-video intake presentation. Profiles is a
standalone primary navigation module with asset-style cards, current profile identity,
New profile, View/edit and Switch profile. Viewing/editing does not change active scope;
only explicit switch (or the existing deliberate new-profile completion) changes it.
Legacy dropdown/manage/plus controls no longer occupy the sidebar header.

Works keeps Todo/Doing/Done and owned exact task/source identities, but removes the
library search, type/Archived selectors, and the library video drop zone/button.
Independent Smart edit jobs are not read or displayed in Inspiration. Video intake stays
in Smart edit; an actual Factory Work retains its linked edit status and recording/ASR.
Compact type/status chips never stretch like progress bars. The text/link idea composer
has reserved layout space and cannot cover card actions. No extra paid authorization.

Work Script is editor-first: visible title, compact steps, central readable prose,
collapsible optional writing requirements/style/duration, secondary polishing actions and
clear write/next controls. The real bound discussion remains non-overlay, resizable and
collapsible with shared model selection/Composer. Layout changes never auto-run prompts,
apply ordinary-chat revisions, publish or discard unsaved text. Verify en/zh light/dark
1280/390 geometry, keyboard and representative creation/switch/adoption flows. See
[correction plan](../../20261201-ui-correction-plan.md).


## Follow-up guided simplification (2026-12-01)

Latest user feedback supersedes the preceding manual board actions, duplicate discussion
button, profile-wide giant editing form and full-width input footer.

- Inspiration contains Factory Works, saved sources/candidates and calendar entries only.
  Independent Smart edit tasks and All / Avatar / Smart edit filters stay out of this page.
  Cards retain a native keyboard/pointer detail action and no duplicate start/archive
  controls. Completion is derived only from actual Work state: real done/completed editing
  or the existing full-stage completion criteria. Legacy manualStatus stays stored but does
  not decide the column or hide running/failed work. There are no Mark complete / Move back
  buttons, draggable cards or drag-to-complete handlers. Primary pointer/keyboard open and
  explicit source cancel/retry/top-up actions remain.
  Fetching/transcribing/analyzing/failed source cards remain Todo, not active Works.
- Work discussion starts open; only existing shell top-right panel toggle changes visibility.
  No extra AI discussion/open/close button. Content title/back/delete stay in a compact left
  header, never above the discussion. Existing session/model/draft/approval and scope safety
  stay authoritative. Opening can prepare a local session, never submit a model request.
- Topic initial surface asks one sentence. Reference/angle/audience/outline/evidence details
  are optional and collapsed, retain typed values/provenance, and never gate continuation
  beyond the topic. Materials are a separate optional disclosure. AI angle assistance is an
  explicit model send, never an automatic fill of invented facts.
- Profile card click opens readable grouped detail, not input controls. Edit explicitly enters
  prefilled four-step guidance: basics/platform choices/stage; optional per-platform homepages;
  intent/direction/goal/format choices; tone/style/boundaries. Only name/direction required.
  View/edit never switch identity; separate explicit Switch does. Omitted automation quotas,
  presenter/edit defaults and memory/enhancement form controls remain stored unchanged.
- The idea/link input floats above the list as a standalone rounded box, with no full-width
  bottom plate or divider. Its measured height reserves scroll-tail clearance so the last
  card is reachable. Pointer focus has no dark outline; keyboard focus retains a subtle cue.
  Existing IME, Enter/Shift+Enter, input classification and single-flight admission remain.


### Final topic/output and copy clarification
Topic input is one sentence only, with no expanded or collapsed advanced form. Existing
angle, audience, reason, outline, sources, missing evidence and credibility stay in typed
storage and the read-only output. Explicit Agent generation or a chosen breakdown topic
supplies the output card; preservation does not require rendering every field as an editor. Preserve typed provenance, never fabricate
facts. Edits retain original topic/angle snapshots without filling history per keystroke;
no-op edits do not write. Nonempty topics and completed edits never regress because of edits.
Late button results require the whole original topic signature, not only a matching title.
Topic, script, presenter, edit and cover use shared surfaced input/output plates; actions are
in the input plate's normal flow, never a persistent viewport footer. Output cards show real
results/previews or a minimal empty state. Responsive stacking preserves access beside chat.
Remove tutorial descriptions, repetitive hints and page subtitles; retain field names, choices,
necessary errors and explicit paid consent. This supersedes earlier optional topic disclosures,
collapsed script settings and fixed-footer geometry requirements.

Sidebar credits sit below the name, left-aligned with the name. Completed workflow stages use
a check, stronger text and neutral secondary surface (no green); active retains a distinct outline and idle
stages stay subdued. Both treatments remain readable in light/dark and narrow layouts.

Factory production-status badge is the last card row, not above the title. Topic output has no
completion badge. Profile create/edit shows step labels once in progress navigation, with no
duplicate step heading beneath it. Account-stage choices fit their labels, never a full-width bar.

Work chat has no visible discussion heading. Stage-specific icon-labelled quick actions
(angle, natural speech, review) sit between transcript and Composer; cover/publication tools
are temporarily hidden, and there is no duplicate Write script
shortcut. The input-side main Write action remains authoritative.

Quick actions are stage-specific: topic→angle; script→natural speech/review; presenter/edit→none;
the temporarily hidden cover/publish stages expose no current workspace. They remain above Composer and never send on stage
changes. The same shared Agent/permissions and explicit action routing remain authoritative.

## P1.2 bounded write completion recovery
A completed owned write turn without exactly one usable matching-request script block gets
one automatic format-only repair asking for `nexcut-script`/`nexcut-publish`. The repair marker
and handled message identities persist before sending, so rerender/reopen cannot replay it.
A second invalid turn, explicit abortion/error or failed repair admission marks writing
failed with an explicit Retry action. Fifteen minutes without new assistant output is also
failure, even if the session never emits a terminal answer. Retry creates a new request.
If its failed owned turn is still running, explicit Retry uses the existing stop action first;
a failed stop or changed scope blocks the new send. Timeout alone never aborts the Agent.
Explicit host `accepted:false` is not a successful send and clears optimistic/running state.
A failed request cannot adopt a late response. Account/session/work changes fence recovery.

A write-run response may contain fewer than five distinct titles: deliver the usable body
and actual title array immediately, preserving a localized title-count review issue rather
than discarding the whole response. Legacy non-request revision imports retain strict title
validation. Deterministic content-check repair remains independent and bounded to one turn.

## P1.3 event-owned style learning and asynchronous local files
Streaming prose is not a Work progress mutation: persist only a changed progress step,
question or waiting/running state. Draft adoption is not final confirmation. Only explicit
presenter submission, manual Confirm final and publication recording create frozen final
learning events. Each event preserves the exact body/provenance/style/account at that time;
ordinary progress/status/title/body changes cannot overwrite it or repeat `record-final`.
The event admission is persisted before IPC; recorded/submitted/unknown acknowledgements
are not replayed on remount. Pending events are drained serially and corrupt receipt entries
are ignored without dropping valid snapshots. Verified homepage import remains separate.

Style redistillation no longer scans files on a30-second timer. Initial recovery, successful
style mutations and Agent running-state transitions trigger coalesced idle observation.
Owner change/unmount fences late background admission. Existing configured models,
approvals, owned-corpus thresholds and explicit DNA-preview adoption remain unchanged.

Main local style/workspace/file APIs preserve trusted-frame/path/symlink/hardlink/size and
atomic-persistence contracts while using fs/promises. Operations on the same style serialize,
including reads after writes; different styles do not block one another. A rejected operation
does not poison the queue. Installed startup/exit stress is a separate final qualification;
source regression success alone does not prove the internal.9 lifecycle stall is eliminated.


## P1.8 Work discussion and priced action cards
Work discussions have a Host-owned immutable capability ceiling independent of prompts,
mode and permission approvals. The selected model can discuss, inspect approved context,
load writing/review Skills and run the bundled free script check; it cannot submit
presenter/edit/cloud-writing production, shell/HTTP alternatives or unreviewed tools.
Ordinary non-Work chat keeps its existing capabilities. A tool denial is an ordinary
failed result (`WORK_ACTION_REQUIRED`), not paid consent or permission escalation.

A completed, top-level owned assistant message may propose exactly one action-only
`nexcut-action` object (`{"action":"presenter"}` or `{"action":"edit"}`). Incomplete,
delegated, erroneous, duplicated or parameter-bearing blocks do not become actions.
The App resolves current owned Work inputs and current configured estimates; it never
uses model-supplied prices, account IDs, paths, provider or submission parameters.
A credit-bearing Review and confirm button opens the existing Work form. Opening,
reading, quoting, remounting or agreeing in chat never submits a paid task. Only a
separate explicit submit inside that form admits production; the session remains locked.

Cards require live account/workspace/session/Work/message ownership. Account/session
changes, a superseding proposal, source-card unmount or discussion collapse revoke review.
Missing inputs, failed/malformed/timed-out quotes and insufficient credits cannot admit
a paid task. Unknown submission outcomes are not automatically replayed. Calendar-owned
production continues through its own consent flow rather than this local-Work card.


## Topic evidence preservation and sentence-only input
The current user-confirmed UI supersedes the P2.1 expanded form: the input plate exposes
only the title sentence. Do not add an advanced disclosure, source editor or reference
picker here. Existing angle, audience, reason, outline, missing evidence, credibility,
source and reference fields remain stored and passed to the Agent. Reason and missing
evidence remain visible in the read-only output. Safe URL validation stays at data edges.
Focus-scoped edits retain frozen prior topics in bounded history; editing or choosing another angle
never overwrites the current script or automatically starts writing. The script step shows
the existing rewrite hint until the user explicitly asks to rewrite.

Reference selection remains at the existing source/topic handoff, not a second form in
the sentence-only input. Stored original title/link/cover/counts, summary, structure and
borrow mode are preserved. The topic output's explicit Inspect action reuses the current
owned breakdown inspector; viewing does not change the selected topic or reference.
Selection never substitutes the original video's title, starts breakdown or grants production
consent. Failed/malformed/timed-out/402 inspector reads remain visible and retain local Work data. Owner/
profile changes discard late results through existing scoped reads. No backend or Main I/O
changes are part of this restoration.


## P2.2 recoverable body replacements
Before a script body changes, retain the current nonempty text as a frozen bounded version
with its title, title candidates and actual ASR provenance if present. Write-run adoption,
ASR adoption, explicit version selection, opening replacement and manual edits share this
rule. A continuous focused edit preserves its starting body once, not every keystroke;
older options remain subject to the existing12version bound. Reopen must retain a valid
long original within the existing8MiB factory document limit, not drop it at20kcharacters.

While a write request is active the body is read-only and explicit version/opening changes
are refused, including async admission that becomes stale while waiting. Stage navigation
is still available. Failed writing unlocks editing and explicit retry; no timeout/unknown
response automatically replays replacement. History preservation is not style-learning
consent, does not relabel source provenance and does not confirm a learning final.


## P2.3 button-owned automatic adoption
A requestId in model output is not adoption authority. New button write requests bind
locally to the actual sent user-message ID and owned session before responses arrive.
Only a complete response following that input, not a later ordinary user input, can be
automatically adopted. App-authored bounded format/check repairs rebind the same logical
button request; each keeps its own existing one-repair budget. Old in-flight documents
retain bounded legacy recovery; malformed new ownership metadata fails closed.

Starting an ordinary Composer send or steering message withdraws the pending automatic
write before async context/admission. It unlocks the body and preserves existing prose,
even if that discussion send is rejected. Late repair admission/failure callbacks cannot
restore or adopt a withdrawn request. Every async step rechecks current request ownership.
An adoption claims the request once before its public callback, then the selected body and
cleared request persist together. Reloaded consumed requests cannot adopt again.

Canonical later replies carrying used/stale requestIds remain explicit revision candidates;
they never overwrite the selected draft or trigger a format/check repair. Adding a candidate
only appends an option and still requires explicit version selection. Existing account,
workspace, session, timeout, error, output-shape and paid-action boundaries remain enforced.


## P2.4 version choice is not an edit diff
Selecting a stored AI version records a direct preference pair with source `pick`: chosen
and rejected actual text/title, project and platform. It creates no analysis session or
model prompt, edit ratio, owned corpus, automatic style rule or kept promotion. The bounded
optional `pickSignals` collection retains ten recent pairs independently of final learning.
ASR versions keep real provenance and are not inferred to be AI preferences.

Style-bound selection awaits a matching local `record-pick` acknowledgement, then checks
current account/profile/Work/body/style/candidate and write state before applying. A stable
hashed operation ID coalesces duplicate clicks and explicit retries; conflicting payloads
are rejected. Failed/402/timed-out/malformed acknowledgements retain current text/history;
late replies never overwrite manual edits or an active write. No background retry occurs.

Only an explicit presenter/manual-final/publication event freezes final text and compares
it with the last actually selected AI draft. Mere version selection is not final adoption.
The selected baseline survives manual edits until the next genuine AI adoption; final
snapshots, bounded >5% analysis and existing provenance/corpus thresholds remain unchanged.


### Style proposal adoption, idle cost and raw calibration (P2.5)
A style-discussion rule's Adopt action directly confirms it kept; no second adoption is
required. DNA proposals remain previews. Account/disposal changes stop late confirmation.
402, timeout or invalid acknowledgement leaves the proposal retryable with its original
identity, without starting inference simply to adopt a rule.

Idle redistillation uses the lowest published input+output token price among configured,
authenticated runnable text models, never the active chat selection by default. Unknown
prices are not treated as free: no eligible known cost pauses visibly in diagnostics before
session creation. Existing durable admissions and unknown-result observation remain intact.
Unknown corpus references are omitted individually from candidate coverage and cannot become
distilled IDs. A bad adjustment entry does not block other valid rules or the writing context;
malformed document structure and filesystem security violations still fail closed.

Rule injection keeps explicit avoid rules first, then ranks format matches before generic
and other-genre rules, with recency as tie-breaker and existing scope/20rule limit intact.
PROJECT_DATA.style.samples contains actual bounded text from the existing safe sample reader:
five weighted indexed samples first, historical raw files fill remaining slots. Historical
samples remain labelled voice-calibration data, not newly admitted corpus. No raw text means
step4 uses bundled lieflat-less-ai-tone; it never claims nonexistent author samples were read.


### Authoritative source cards (P2.7)
A submitted link inserts its server-owned source immediately; there is no parallel pending
job card or client five-minute failure deadline. The list continues read-only polling while
sources are fetching/transcribing/analyzing, and retries transient read failures. Detail
observation also stays active until terminal status, scope change or unmount. Neither elapsed
time, mounting nor observation admits paid work. Settled lists stop periodic observation.

Source-only board cards use exact parsing/transcription/breakdown/credits/no-content/failed/
ready labels. Hover/focus and touch reveal explicit cancel, retry, recharge and supplement as
applicable. Failure reasons, including video-too-long, stay visible. Accepted/active work may
reject cancellation without losing its task. Rejected402, timeout or malformed mutation
receipts retain the card/error; no automatic mutation retry. Supplement requires entered text.

Reposting an exact URL already in this profile focuses its source/associated Work card
instead of sending a new admission or creating another card. New link acknowledgements are
validated before insertion. Owner/scope/unmount fences prevent late results from crossing
profiles. Canonically resolved aliases remain the backend's existing deduplication owner.


### Breakdown evidence tolerance (P2.8)
Backend hook quotes are verified as nonempty source substrings after deterministic Unicode
compatibility/case, whitespace and punctuation normalization; currency/operator symbols
remain meaningful. This permits presentation differences, not semantic paraphrase or new
facts. Segment times may differ from finite actual source boundaries by at most one second,
including the endpoints; no timestamps means no invented timing. Original accepted quote
and times are retained for inspection, not rewritten into falsely exact ASR alignment.
Malformed output, nonfinite/reversed intervals, unrelated quotes, missing comments and
out-of-tolerance timestamps retain strict failure/refund/explicit-retry semantics.


### Cross-profile topic receipt recovery (P2.9)
A cross-profile topic request reuses the owned source evidence without refetch, ASR or
full breakdown. Before configured-credit admission there is no committed clone; rejection
rolls back the snapshot. Once admitted, a retained failed/non-running evidence copy and
durable topic receipt remain observable after supplier failure or unknown acceptance.
Only affirmative provider acceptance may hold credits; ordinary timeout, invalid JSON,
schema failure or provider error refunds. The original profile source remains unchanged.
An explicit retry reuses completed topic results without another debit, including after
cancellation. Cancellation fences late delivery; an explicit replay can restore the
completed receipt. A failed receipt needs a fresh operation; unknown/in-flight receipts
never authorize another paid dispatch. Generic source Retry recognizes retained topic
receipts, never reruns full source processing. The App accepts uncertain admissions only
with a nonempty receipt identity and refreshes observation without inventing running state.


### Detail handoff and script reference (P2.10)
The source-detail header offers primary Start for usable current-profile breakdown topics.
Start reveals and focuses the labelled topic choices; it never chooses the first topic or
uses the original source title. Choosing a genuine topic retains the existing deduplicated
Work creation/open flow, reference ID, picked index and reference mode. An associated Work
instead offers Open existing Work. A manual-topic board card directly opens its unique
Work with the existing deduplicated handoff, without a second Use this idea gate or
automatic writing. The source inspector does not expose redundant Use for manual ideas.
Read-only, unready, malformed and foreign-profile sources cannot create a Work.

Usable owned visual evidence offers Make motion preset. Opening the shared-primitives form
only prefills editable safe HTTP(S) source URL and bounded visual notes; it dispatches no
request. Each input is limited to 500 characters and credential-bearing URLs are rejected.
Only explicit Submit calls the existing engine POST `/api/breakdown-requests`; a valid
pending identity, exact URL/notes and status are required before displaying its receipt.
This is a request awaiting review, not a produced preset or an automatic selection.

The endpoint is non-idempotent. Before dispatch, retain the account/profile/source-bound
URL and notes locally. A402, timeout, malformed acknowledgement, close or remount cannot
blindly replay it. Explicit Check request status uses the existing own-request GET list.
An exact valid match shows its real status; only a valid no-match permits a separate
explicit retry. Failed/malformed reconciliation remains blocked. In-flight duplicate,
owner/profile/item changes and unmount cannot apply stale results. No pricing/backend
contract or paid visual-analysis consent is changed.

The Work Script stage shows the usable owned reference's one-sentence summary, hook quote
and template above the editor, for all three reference modes. Expand mounts the same
read-only BreakdownInspector and performs observation only. Neither expansion nor collapse
changes the topic, reference, script or production consent. Other-profile, malformed and
unready references are hidden; topic-stage reference/mode controls retain their behavior.


### Saved topic creation starts writing (P2.11)
Inspecting a saved candidate remains read-only. Explicit Create Work validates the selected
feedback receipt, then uses the same one-shot openTopicProject handoff as recommendations
and breakdown topics. ProjectPage consumes it and starts the existing button-owned local
writing discussion once. Reopen/remount cannot create another Work or writing request.
Feedback402/timeout/invalid identity or state leaves a retryable error, does not navigate
or authorize writing, and explicit retry reuses the already-created deduplicated Work.
Existing ordinary Work opening, source inspection, completion and calendar focus remain inert.


### Inspiration excludes independent editing tasks
Latest user-confirmed simplification supersedes the P2.12 mixed-board wiring. Inspiration
never reads or polls the independent `/api/jobs` collection, never renders SmartEditBoard
cards or their loading/error/retry state, and has no All / Avatar / Smart edit filter.
The separate Smart edit destination remains unchanged and owns its independent tasks.

The board still uses the real Factory Work/source/saved-candidate/calendar projection:
account/profile isolation, source dedup, archived exclusion, current stage/status, deliberate
creation and automatic stage-derived columns remain intact. Manual completion buttons
and drag mutation are absent; legacy flags stay stored without controlling display. A Factory Work with an editJobId
stays one Work and retains its actual finished/failed edit status; no saved record is deleted.
Text/link capture focuses the corresponding source or linked Work once without changing
scope, replaying a task or creating a parallel card. Engine-only errors cannot block this.


### Collapsed discussion rail and unread observation (P2.13)
The always-mounted Work discussion collapses to a44px in-flow rail, not zero width.
A shared ghost Button reopens it with native keyboard/pointer access and a localized
accessible label. Desktop and narrow layouts reserve the rail beside the Work; it
never overlays prose, hides the Work or changes the shared session runtime.
Only new nonempty top-level assistant content from the validated Work/account/session
marks the collapsed rail unread. Initial history, replay/status-only changes, users,
tools and delegated output do not. Opening clears the dot; invalidated account, session,
workspace or Work hides it synchronously. Retention is bounded to2000 visible replies.
Opening/closing cannot dispatch prompts, create another mapped session, authorize paid
actions or adopt a revision. Existing Composer draft/model/approval and button-owned
adoption behavior remain. Account402/timeout/malformed reads remain suspended; explicit
Retry revalidates/reuses the mapped discussion without sending. No persisted format change.


### Readable completion notices (P2.14)
GET /notices includes current owned source titles (canonical alias resolved) or a readable
untitled-source fallback, never using raw sourceId as display copy. Profile completion
returns the owned profile name. Stable identity/target/status/credits and Desktop durable
deduplication stay unchanged. Titles obey account/profile scoping and300character bounds;
malformed historical receipts cannot suppress valid notices. Observation never retries,
admits, bills or changes task state. Missing/foreign source names do not leak.


### Fieldwise same-window comparison evidence (P3.1)
The backend merges public, manual and confirmed-screenshot observations for the same
publication/window before cohort comparison, in captured_at then stable snapshot-ID order.
Latest non-null values win per field, including real zero. Missing/null cannot erase a
prior observation or invent zero; unavailable/zero views keep derived rates unknown.
Derived metrics, median/P75, review baseline/provider evidence and existing weekly consumers
use the merged fields. One publication remains one sample; account/profile/record/window
separation and sample thresholds do not change. Raw snapshot history remains source-local
and immutable, including operation, timestamp and OCR confirmation provenance. Merged
cohort members do not attribute their combined values to the final source. Existing paid
operation receipts/replays/conflicts/refunds and frozen review results remain unchanged.


### Conclusion-owned sample threshold (P3.2)
A review's eligibility never borrows another cohort's sample count. The additive optional
conclusionCohort identifies exact platform/contentType/series/isSponsored/window keys.
A legacy omitted selector resolves only to one applicable cohort (containing the request
Work when present); explicit null or ambiguous/mismatched/invalid selectors cannot grant
profile authority. Backend validates model selectors against frozen deterministic evidence
and computes eligibility, not the model's boolean. Fewer than4group members or fewer than4
observed views/interactions cannot authorize changing a pillar/series or promoting memory.
A legal interpretation without unambiguous ownership may still be read as a suggestion.

The confirmation UI shows a localized four-sample explanation and disabled action. The
service independently checks the same cohort before profile PATCH; the memory entry uses
the same rule. Kept/stopped server memory actions revalidate the frozen review, including
legacy wrong-any-group receipts, without changing them or rerunning a paid review.
Single applicable historical groups remain compatible. No change to3-sample preliminary
interpretation, paid admission/refunds, explicit consent or other review action routing.
The actual form handles402/timeout/malformed profile responses and explicit Retry; duplicate
clicks dispatch once, stale account/Work/proposal or disposal cannot close another proposal.


### Independent repeat publication evidence (P3.3)
One Work may have multiple actual publications on the same platform. Each has its own ID,
URL/UTC publication instant and metric snapshots; later publication never moves earlier
evidence. Exact canonical payload replay reuses its existing ID, including historical random
IDs. Same URL/time identity with different data is a conflict requiring explicit PATCH.
PATCH retains identity/FKs but cannot steal another publication identity or move Work,
platform, account or profile. Distinct URL or instant creates a distinct publication.

B station accepts safe exact Bilibili watch or b23.tv short publication links offered by
the current form. Validation is offline and bounded; credentials/ports/spoof/nonwatch
URLs are rejected. This does not enable Bilibili metric collection or resolve redirects.
The follow-on migration preserves historical rows/FKs and refuses incompatible downgrade
without deleting repeats. New20261202pubrepeat descends from recovered20261201iterprod.


### Frozen publication attribution in review samples (P3.4)
Publication captures the selected script title and bounded actual first nonempty paragraph
as opening, not stale writeDetails or unselected publishing-copy candidates. Its own
structured topic, actual avatar (not stale avatar on recorded-video Works), selected edit
preset and existing relay/packaging evidence are copied at submission. Later mutable Work
edits cannot rewrite a stored publication. Missing chosen script/parameters remain absent.

Backend cohort members carry that publication's UTC publishedAt and a bounded allowlisted
attribution projection (topic/opening/title/avatarId/presetId), derived only from frozen
record JSON. Unknown blobs, paths, candidates and malformed types do not enter the model.
Missing legacy opening stays unknown. Baseline/paid interpretation/weekly share this
evidence, while completed review receipts remain frozen after later publication PATCH.
The model treats attribution as untrusted reference data, never instructions or causal proof.
No change to sample thresholds, metrics, IDs, prices, retry/billing or publication identity.


### Scale saves a same-series Todo before Work creation (P3.5)
Confirming Scale saves one structured review-origin idea through the existing free
/inspirations/text path, then opens the library. It does not create a local Work/script,
start a model, mutate the original or admit production. The user sees explicit copy that
a later Start is required. Its actual review ID owns durable server deduplication; the
same-series label and bounded user topic remain saved across retries/remounts. An existing
saved origin wins without silently overwriting later edits. Template saving is distinct.

The authoritative source appears in Todo. Inspecting its card/detail stays inert. Only
a later manual-topic card click creates/opens a deduplicated Work, inheriting the saved series/review
origin and structured topic. Platform adaptation retains its separate deliberate Work
creation and original-script/version flow. Profile-mutation four-sample guards remain
unchanged and are not misapplied to saving a preliminary scale topic.

POST boundary validates current account/profile/Work/proposal before and after awaits,
including the account preflight. Exact owned review identity, valid title/brief/series and
real creation timestamp are required in the response.402/timeout/malformed or lost created
responses retain input; explicit retry uses the same review origin, never automatic paid
replay. Duplicates coalesce; stale/changed/unmounted results cannot navigate or create.


### Missing-view interaction comparison (P3.6)
When views is absent/null and all four interaction counts are observed, cohort comparison
provides interactionsRelativeToProfileMedian: total interactions divided by the same
profile comparable-cohort interaction median. Platform/content type/series/sponsorship/
window boundaries stay intact; every merged publication votes once, including complete
interaction observations with known views. interactionBaseline reports n/median/scope.
Missing any interaction count is unknown, not zero. A positive median with a true zero
interaction total yields0×; unknown/zero median yields unknown. Actual observed views=0
is not missing and does not activate fallback. Available-view rates remain unchanged.
Raw source snapshots do not claim a contextual profile ratio. Review/model/weekly consumers
share the deterministic cohort projection and completed receipts remain frozen. The value
is not views, an engagement rate or causal proof and must never be used to invent views.
Desktop displays localized Interactions relative to profile median / 互动量相对本画像中位数
with × units rather than an internal field name or percentage. Sample/consent gates do
not change. No new price, model, task, schema or Main I/O.


### Explicit analytics failure retry identity (P3.7)
Public metrics, OCR and paid review release their operation identity only after a proven
terminal failed/cancelled receipt with a real job ID, or an explicit400/402/422 admission
rejection. The next deliberate click gets a new operation and can proceed beyond the old
failed receipt. No timer, render, mount or error automatically dispatches another request.
Transport timeout, malformed acknowledgement, HTTP5xx/conflict and accepted/uncertain states
retain identity because payment/result may already exist; explicit observation/retry of
that operation does not blindly grant a second charge. Completed replays retain identity.
Account/profile/Work scope changes clear the local cache; a late old failure cannot revoke
a newer operation. Raw manual snapshot idempotency is unchanged. Explicit failure is shown
visibly for paid review rather than rendering a failed receipt as a completed conclusion.


### Durable weekly report, observed strongest and confirmed memory (P3.8)
Weekly reminders have one durable owner/profile/week receipt and retain past due weeks
across restart/rollover. Free GET may idempotently materialize the due receipt, never
paid jobs, profile memory or model calls. Local notifications persist with the same identity,
exact profile/week and read state. Activating one opens the exact historical report and
marks it read only after that report actually loads visibly; no current-week substitution.

StrongestContent does not disappear when there are multiple cohorts. Its observational
score is relative to the member's own comparable median (views when observed/positive
baseline, otherwise missing-view P3.6 interactions), with explicit basis, finite-score
checks and deterministic record-ID ties. It is not raw cross-platform view dominance or
causal proof. Preserve per-cohort strongest evidence and unknown/zero baselines.

The report surface shows free totals/strongest evidence and an explicitly quoted AI weekly
review button. Reading, opening, quote or cached interpretation never triggers a model.
After a valid owned weekly interpretation, a separate Confirm & save profile memory
action uses the existing confirmed evidence-linked memory endpoint and refreshes profile
revision. Own-cohort P3.2 eligibility still applies; small/foreign/cached-invalid results
cannot promote. Insufficient samples remain a free readable data-only result with no
false malformed-response error. Completed interpretations stay frozen.

Paid failure/rejection uses P3.7 explicit retry identities; timeout/malformed unknowns
retain identity. Memory retry does not rerun interpretation. Scope/week/disposal and
account-preflight cancellation prevent late display or paid dispatch after leaving.
New notice migration is additive, has no user backfill, preserves earlier ancestry and
refuses populated-table downgrade rather than deleting durable notices.


### Single-use screenshot evidence (P3.9)
One completed OCR task may authorize one metric snapshot. Exact snapshot replay stays
idempotent; another operation, publication or window cannot reuse its evidence, including
a manual label carrying the same receipt. The persistent claim survives deletion and
restart. Confirmation/ownership and atomic rollback remain required; malformed legacy
claims fail closed while existing historical duplicates are preserved without new copies.


## Detailed six-dimension portrait based on creator inputs
The four-step wizard remains the input, not the final profile. Besides existing direction,
advantages/reason, platforms, goals, formats, tone and boundaries, it collects optional
creativePreferences (liked content/reference creators) in the final step. No extra required
field, operational-control dump or automatic generation on ordinary edit/open.

Server generation uses the complete frozen user input plus available verified own-homepage
corpus to produce version1 portrait: identity, style, audience, platforms, preferences,
memory. Each dimension contains bounded named blocks/paragraphs with explicit source and
evidenceRefs. These are substantive positioning/style/audience/platform/constraint analyses,
examples and specific information gaps, not a decorative rendering of short summary fields.
Self-report is distinguished from source evidence, inference, missing information and
confirmed review. User-supplied credentials are self-report, not independent verification;
missing homepage/metrics/feedback cannot be fabricated. Initial experience suggestions do
not become confirmed ProfileMemory; actual review/explicit memory boundaries stay separate.

Profile detail displays complete readable prose in six sections with provenance labels,
not an expanded onboarding form. Original inputs/configuration and old compact fields stay
available in a secondary disclosure; profiles without portrait retain the original fallback.
Explicit paragraph edit/save goes through existing owner/revision PATCH, becomes user text
and keeps every unrelated dimension. Errors preserve the edited draft. Malformed portrait
shows an error while retaining original fields; HTML is escaped, never rendered/executed.

Rich portrait/preferences survive generic form edits and legacy-client omission. The
existing server direct-debit root, stage receipts, unknown acceptance and explicit retry
mechanisms are reused; no new billing key, hardcoded price, schema migration or file store.
Regeneration never overwrites concurrent user input or intentionally changed/deleted portrait.
Selected stage contexts include only relevant dimensions and explicit untrusted/tentative
markers; Work prompts must not convert inferred/missing narrative into verified facts,
permissions, account performance or first-person experience. No account memory crossover.
Production generation/model quality is unverified until separately authorized backend rollout
and live acceptance. Local sample UI tests are not a live model result.


## Work presenter and card polish — 2026-12-02
This explicit correction supersedes older six-step and manual-detail double-use UI.
Manual cards open one owned Work; reference sources still need a genuine selected topic.
Opening never starts paid work or a writing turn. The current four-step visible workflow
ends at editing; legacy cover/publish JSON and receipt data remain backward compatible.
Card hover changes only its border, not a nested gray button fill/shadow; keyboard focus
remains visible. Digital avatar/My recording use a compact content-width shared switch.
Avatar choices show preview thumbnails, up to6actual initial cards and More when needed,
with an off-page selected avatar represented in the initial set. More opens a visual
chooser. Names alone are insufficient. Own-recording intake is a video-only drop/pick
area with clear hint, filename/replace, progress, disabled/pending states and visible
errors; the browser-native file chrome is hidden but its accessible picker remains.
Existing quote/consent/account/idempotency/upload/transcription flow is authoritative.

Acceptance: double-click manual card produces one Work/no auto-write; source inspection
remains inert; four steps and legacy hidden-stage reopen map safely; visual avatar
More/select beyond6; compact switch; recording file/drop/retry/pending/stale-owner
guards; desktop/narrow layout, clean hover and keyboard focus without console errors.


## Result-only profile and deliberate topic candidates — 2026-12-02
This explicit user correction supersedes earlier raw-input disclosure, generation-stage
query controls and automatic Change angle adoption in the Topic workspace.

Profile inspection shows one animated Generating state (queued/processing), then only
its actual rich portrait. No stage list, manual status-query, style-adoption or raw-input
configuration disclosure. The app-owned GET observer switches to results automatically.
Reduced-motion keeps a static indicator; failed/credits states retain clear recovery,
unknown stages remain fenced against paid repeat. Older generated sourced output remains
readable/editable without exposing discovery configuration; old fields remain stored.
Normal Edit/Switch/protected Delete and paragraph revision/owner safeguards remain.

Work Topic removes relay-summary repetition and generic Input/Output panel headings.
Generate topic is a separate action, not Change angle: deliver2–3distinct candidates to
the left workspace, with no automatic selection, script rewriting or writing admission.
Each candidate has an explicit Choose and continue action; it updates only the selected
topic, preserves history/body and enters Script. Pending choices cannot be bypassed with
Next. Actual button-send user row/session owns the result, not echoed model IDs alone.
Stale input/owner/session, ordinary chat/tool/partial/malformed results cannot overwrite.
Bounded unselected options survive reopen. Topic/progress JSON is hidden in both message
and final-answer display (including streaming); canonical messages remain unchanged.

Writing reply steps topic/script/flow/tone/packaging/check are writing metadata, not video
production. Known writing-only phases cannot invalidate an otherwise complete body;
unknown/malformed steps still reject. Only topic/script summaries reach the Work relay.
An empty failed-format draft may recover an already completed, same-request/session answer
that existed before failure. Recheck ownership and empty body after async account validation;
never resend, overwrite user prose, accept late/foreign answers or claim media completion.


## Local topic generation (2026-12-02)

A topic is a judgement, not a headline: what the work says, for whom, what viewers take
away and why they should trust the creator. Titles, openings and covers are packaging
written after the topic is fixed. All topic generation runs on the local agent with the
bundled skill `nexcut.creator/nexcut-topics`, which uses the dbskill topic ladder
(`dbs-title-cover-intro/references/topic-ladder.md`) internally and never asks questions.

- Recommend and re-angle: the renderer requests `POST /topics/{recommend,angles}/context`
  (server freezes direction, radar evidence, exclusions, feedback and profile memory),
  starts an agent session with purpose `nexcut-work-discussion` (read-only Work tools) on the
  inherited chat model, and persists the job (`nexcut.localTopics.v1.<account>`) before the
  prompt is sent. `LocalTopicObserver` (AppShell) collects idle sessions, parses exactly one
  `nexcut-topics` block whose `requestId` matches, keeps only topics citing real material and
  imports them once with `POST /topics/{recommend,angles}/import` (idempotency key = job id).
  A job of another profile waits until that profile is selected. Restarts never resend.
- Breakdown: the cloud breakdown no longer contains topics. A fresh breakdown of the current
  profile gets its topics once, automatically, when its detail is shown; another profile's
  breakdown or a failed run shows a button. Topics are stored with
  `PUT /inspirations/{id}/breakdown/topics` (max 3, never the source title).
- Topic cards add optional `audience`, `goal`, `anchor` and `titleExample`; `title` is the
  one-sentence topic.
- Auto topics: For you → “Auto topics” stores a per-account, per-profile local schedule
  (daily/weekly, time, 1–8 topics). It runs only while NexCut is open; a slot missed while the
  app was closed runs once on next launch; saving never runs a slot that already passed.
- Writing: when the Work topic already has an angle, `nexcut-write-script` keeps it and only
  finds credibility; cloud script versions keep the chosen topic and angle.
- Cost: no topic credits. Local agent model usage is billed as normal agent usage.

### December 2 release visibility

Real Vite builds default VITE_NEXCUT_HIDE_CREATOR_MODULES=1. Content factory
(inspiration/projects) and Profiles are temporarily hidden, not deleted. Navigation,
restored/history/native targets and Work-saving actions cannot reopen these pages;
hidden routes resolve to Edit. Profile generation and automatic local-topic observers
are not mounted. Data and Claude local-topic implementation remain for restoration.
Smart edit, assets and conversations stay available; authorization is unchanged.
