# NexCut editing plugin and selected-video preview repair

## Goal / scope / baseline

Restore the bundled editing plugin and make an already-selected Smart edit video visually
unambiguous. The user's screenshot showed a selected file (filename and replacement hint),
not an upload failure. Add a local still frame and selected badge without changing dispatch,
account, credits, source media or existing project data. No cloud workflow fix is claimed.
Task worktree: `fix/nexcut-editing-plugin-oauth`, base `9e5afed`. Original checkout unchanged.

## Alternatives and compatibility

- Plugin: preserve strict host OAuth validation and export an explicit account-managed
  error hook; reject relaxing validation or duplicating login. Main's existing
  `VendorOAuth.resolveAuth` continues resolving `NexcutAccount` per request. The plugin
  never reads account tokens or returns a fake credential. Manifest/permissions unchanged.
- Preview: use a local Blob-backed, muted/paused video frame rather than upload for a
  server thumbnail or add extraction/ffmpeg/IPC. No new paid API, feature key, model request,
  schema or dependency. A real-browser POC proves local frame decoding and cleanup.
- Scope clarification: an empty-MIME MP4 drop was independently reproduced, but the user
  clarified the reported case was a selected file lacking a thumbnail. MIME acceptance and
  upload behavior are deliberately unchanged in this repair.

## Milestones and acceptance

1. Reproduce missing-hook failure through the real PluginRuntime/child, then prove skill/
   MCP discovery and call, cleanup, offline/reload behavior and account credential ownership.
2. Render a real local first frame, selected status and filename; keep replacement working,
   retain selected file on decode failure and release each object URL on replacement/unmount.
3. Run lint/typecheck/style guard, build and targeted Electron tests, plus desktop/narrow
   CDP evidence. Use only synthetic media and fake paid boundaries for preview acceptance.

## Risks and rollback

Some selected media may not be browser-decodable; explicit preview-unavailable status retains
its filename and selection, and the engine remains responsible for decoding. Preview never
autoplays or uploads. Disable the dev plugin override to revert activation; keep this worktree
available until the fix is integrated. Do not remove task files while the dev registry uses it.
No changes to host security checks, account tokens, production configs, workflows or billing.

## Validation outcome (2026-11-25)

- Plugin failure reproduced before the fix: two tests rejected load with
  `OAuth providers require an onProviderOAuth hook`; account auth path passed.
- Final relevant regression: **89 passed, 0 failed/skipped** across bundled-autoedit,
  smart-edit-preview, plugin-provider-oauth, vendor-oauth-login, plugin-mcp,
  oauth-login-session, oauth-login-prompt and nexcut-account-profile tests.
- Real Electron preview test decodes synthetic 160x240 WebM, verifies paused/muted/no
  controls, replacement source separation, invalid-media fallback, selected-file retention,
  object-URL release and zero paid writes. English and Chinese selected status covered.
- Biome lint, desktop TypeScript noEmit, style-token guard and git diff check passed.
  Direct installed electron-vite production build passed (existing large-chunk warnings).
- Ego/CDP acceptance of isolated production EditPage at 1280px and 390px: real frame,
  selected badge/filename, preserved rough-cut control interaction, no horizontal overflow
  and no page exception/console error. Synthetic media only; no upload/task dispatch.
- Running NexCut plugin restored through existing `plugin/loadDevConfirm`, pointing only
  `autoedit.studio` to this worktree. The previously enabled plugin's identical permissions
  were reused. Logs confirm MCP connected with **25 tools**, skill registered and load
  success. Composer command listing confirms `autoedit.studio/autoedit`. No app restart,
  primary checkout edit, chat replay or paid task was performed.
- Preview UI is validated in this task worktree, **not activated in the currently running
  original-checkout renderer**. Switching that application needs an explicit safe
  integration/restart path preserving its unrelated uncommitted changes.
- Separate reported Content factory failure: supplied traceback proves the cloud workflow
  reached AudioSeparation node 242 with a zero-length waveform. Which upstream audio input
  became empty is unproven; cloud workflow/input diagnostics are required. No resubmit,
  production workflow modification or refund assertion was made.

Evidence: session scratch `editing-plugin-red.log`, `editing-repair-final-tests.log`,
`editing-repair-lint.log`, `editing-repair-typecheck.log`, `editing-repair-build.log`,
`editing-plugin-activation.json`, `edit-preview-desktop.png`, `edit-preview-narrow.png`.
No commit, push, release or production migration performed.
