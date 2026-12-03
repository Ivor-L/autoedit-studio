# NexCut UX M1 verification

## Candidate and boundaries

Branch `feat/nexcut-ux-m1-m2`, base main `5d951ca5ff07f3d3148a62b8b515368336d18748`. Current source inputs were preserved in a 206-file SHA256 snapshot before candidate preparation. This milestone is local and uncommitted; no production deployment or paid generation was performed.

## Accepted behavior

- User-visible, selectable model/reasoning picker remains in ordinary chat and Work discussions. Real Composer interaction changes Model A to Model B, sends exactly one fixture message, and keeps `permissionMode=ask`; the Work discussion fixture also checks close/reopen retention and actual approval UI.
- NexCut hides operating/permission chips and workspace headers/badges without changing effective permissions, session ownership or generic pi behavior.
- Work / 作品 labels, Find inspiration / 找灵感 and Presenter / 口播 stage terminology are consistent on the affected surfaces. Paths are removed from readable conversation titles without file access; existing long titles are not truncated.
- Empty scripts display Draft rather than a running job. Only in-memory real generation activity displays Generating. Readable stage states replace unexplained marks.
- Shared errors show a concise localized explanation, safe recovery when available, and collapsed copyable diagnostic details. No automatic paid retry.
- Generic scheduled tasks remain unchanged and are reachable from Settings → Behavior rather than the NexCut main navigation.

## Commands actually run

`node --test --test-concurrency=1` over 16 relevant desktop test files: **89 passed, 0 failed**. Includes creator shell CDP, actual Work discussion Composer and independent presenter/final video playback.

- `node node_modules/@biomejs/biome/bin/biome lint`: passed (150 configured files).
- `node scripts/check-style-tokens.mjs`: passed.
- `node apps/desktop/node_modules/typescript/bin/tsc -p apps/desktop/tsconfig.json --noEmit`: passed.
- `cd apps/desktop && node node_modules/electron-vite/bin/electron-vite.js build`: passed; existing >500 kB chunk warnings remain.
- `node scripts/check-architecture.mjs --base origin/main`: passed. New untracked modules were also kept small; the checker does not count untracked TS modules.
- `node docs/scripts/check-docs.mjs`: passed (558 pages before this verification page was added).
- `git diff --check`: passed.

Full acceptance output is in session scratch `ux-m1-acceptance.log`. Earlier intentional red tests and superseded failures are retained, not reported as passes.

## CDP evidence

Independent Electron test profile; no user chats, account secrets or database were read.

- `creator-shell-ui-5XqR0M`: EN/zh at 1280/390, model selection/send, unchanged Ask permission, collapsed details, zero workspace noise, no overflow or console error.
- `project-agent-ui-Rp3vrP`: actual shared Composer/transcript, model selection, reopen retention, approval boundaries, account/session suspension and 1280/390 screenshots.
- `project-video-ui-BCOAg7`: independent actual video decoding/playback, responsive and failure behavior.
- Ego browser task-space 47, local fixture at loopback port 5187: EN/zh 1280/390 screenshot and DOM evidence under `ux-m1-browser/`. The selected model remains Model B, sent count 1, permission Ask, page failures empty and scroll width equal to viewport.

## Residual scope

M2 not yet accepted. New Work discussion creation still needs the active selected model to outrank unrelated recent/default bindings; that is the first M2 regression. No installed/signed cross-platform package or real provider quality/latency claim is made. Historical workspaces are not migrated or deleted.
