# NexCut content factory and asset library

Status: implemented on `feat/content-factory` (2026-11-21). NexCut-only surface;
upstream PI-Desktop has no equivalent.

## Navigation

The sidebar shows three NexCut entries under New task:

| Entry | Opens | Notes |
| --- | --- | --- |
| 内容工厂 (Content factory) | the last-used tab, else 灵感 | Hub with capsule tabs 灵感 / 项目 (`inspiration`, `projects`) |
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

Ideas are added inline at the top of 灵感 (no dialog): text of any length is saved at once, and a pasted link
becomes a pending card that parses in the background while more ideas can be added.
Each idea card shows its project's status (未开始, 文案已完成, 口播生成中, 已成片, …) and,
once there is one, the presenter video or the finished cut as its cover, playing on hover.

A content project is one piece of content from idea to finished cut. One idea has at most
one project (`projectForInspiration`): clicking an idea card opens its project, creating it
on first use, and Back returns to the idea list. Under 项目, 新项目 starts a project from one
sentence (the script is expanded from it in the project) or from a pasted script. 用它写文案
on a writing style and 做口播 on an avatar also start a project with that style or avatar.

The project page (`ProjectPage.tsx`) is one column of four steps; a step opens once the one
before it is done:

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
| Script drafts and content projects | Electron Main | `<dataDir>/nexcut-content-factory.json` (atomic write, 8 MB cap) |
| Local writing styles and their samples | The user, via the writing-dna skill | `~/Documents/NexCut/写作风格/<name>/` |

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

## Local IPC

`pi-desktop/nexcut/*` channels (Main top frame only):
`styles/list`, `styles/read`, `styles/reveal`, `styles/create`, `styles/addText`,
`factory/load`, `factory/save`. Style operations take a validated folder name,
never a path; symlinked and hidden folders are ignored; `profile.json` reads are
capped at 256 KB; pasted samples need at least 80 characters and never overwrite
an existing file.

## Writing styles

Distillation runs locally through the bundled `nexcut.writing-dna` plugin
(licensed upstream writing-dna-skill plus the NexCut adapter skill). The Styles
page creates the folder, saves pasted text, opens the folder for documents, and
hands distillation to a new chat with `startAgentTask`. A distilled style's
`profile.json` uses the mini program's six fields, so it can be synced to the
cloud (`POST /styles` or `PUT /styles/{id}/profile`).

## UI rules

No explanatory copy under titles; card actions appear on hover; videos play only
on hover; "new" actions are a top-right button with a modal; deletes confirm;
primary actions stay visible.

## Tests

`apps/desktop/test/`: `nexcut-local.test.mjs` (Main service and IPC),
`content-factory-cloud`, `-store`, `-schedule`, `-flows`, `-pages` (SSR, zh/en),
`content-factory-user-path` (real Electron renderer with stubbed IPC and fetch: an idea
opens its project, the script, presenter and edit steps run on that page, Back shows the
idea's progress),
and the updated `nexcut-navigation*` tests.
