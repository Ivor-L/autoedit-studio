# NexCut content factory and asset library

Status: implemented on `feat/content-factory` (2026-11-21). NexCut-only surface;
upstream PI-Desktop has no equivalent.

## Navigation

The sidebar shows two always-expanded groups under New task, so every page is
one click away (no nested landing page):

| Group | Page id | Label (zh) | Notes |
| --- | --- | --- | --- |
| Content factory | `inspiration` | 灵感 | Idea list and the trending radar |
| | `scripts` | 文案 | Local script drafts and the editor |
| | `presenter` | 口播 | Digital-human presenter jobs |
| | `edit` | 智能剪辑 | Existing smart-edit page, unchanged |
| | `works` | 成片 | One row per content project, idea to finished video |
| My assets | `avatars` | 数字人形象 | Image or video avatars with a voice |
| | `styles` | 写作风格 | Local writing styles (Writing DNA) |
| | `presets` | 预设 | Existing page, unchanged |
| | `materials` | 我的素材 | Existing page, unchanged |

All NexCut pages hide the work panel (`isAutoeditPage`). The six new pages load
through one lazy `ContentFactoryPage` route so `AppShell.tsx` changes stay small.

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
`content-factory-user-path` (real Electron renderer with stubbed IPC and fetch),
and the updated `nexcut-navigation*` tests.
