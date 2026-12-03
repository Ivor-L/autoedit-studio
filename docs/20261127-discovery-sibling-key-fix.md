# Discovery workspace sibling identity fix

## Goal and protected input

Fix the reported React duplicate-key warning without altering user data, model
selection, paid admission, transcription scheduling or account-reset behavior.
Candidate: `fix/nexcut-discovery-sibling-keys`, base main
`5d951ca5ff07f3d3148a62b8b515368336d18748`.
262 modified/untracked M1/M2 source inputs were SHA256-snapshotted and imported
into a separate worktree. The running/source worktree remains unchanged.

## Root cause and minimal correction

`DiscoveryWorkspace` renders `LocalTranscriptionObserver` and `DirectionEditor`
as direct siblings. Both used the bare authenticated account ID as their React
key. Once direction state loaded, the two siblings collided even while the editor
returned no visible dialog. The reported short key matched the account identity,
not a model API secret or duplicate chat message.

A development-mode real-renderer fixture reproduces the duplicate-key warnings
with a synthetic account. It also catches an incorrect observer count after an
account switch. Existing production-mode fixtures could not observe React's
key diagnostics. Neither message deduplication nor random/index keys is suitable:
there is no duplicate entity to remove, and account-owned components must still
remount when the authenticated identity changes.

Use `transcription:<account>` and `direction:<account-or-unscoped>` keys. No prop,
effect, request, persisted field or model configuration changes. Account changes
still reset the editor and replace the local observer; same-account close/reopen
retains the unsaved direction draft. Rollback is the two key expressions only;
never restore a database, clear a profile or replay a paid request.

## Verification

`node --test apps/desktop/test/discovery-sibling-keys.test.mjs` runs React in
**development** mode with real DiscoveryWorkspace/DirectionEditor/transcription
observer wiring and mocked external IPC only. Network is blocked. Baseline fails
with the same duplicate-key message and multiplied account listeners; the fixed
candidate passes. It covers preference open/edit/close/reopen, account A-to-B,
view switches, logout/login, unchanged manual work and zero mutation dispatch.
EN/zh 1280/390 CDP screenshots verify one editor/workspace, no horizontal overflow
and no console errors. Exact gate and local rollout results are appended after
execution. No commit, push, provider call, production deployment or data migration.

## Final acceptance and local rollout

- Baseline: development-mode regression fails with the exact duplicate-account-key
  warning and incorrect observer count after account switching.
- Fixed: **34 passed, 0 failed, 0 skipped** across discovery sibling identities,
  discovery client/automation/direction/project rules, creator shell/model choice,
  and local-transcription client/session ownership. Screenshot evidence:
  `discovery-key-ui-Fwla7T` and `creator-shell-ui-FcDW6L` in session scratch.
- Configured Biome lint (150 files), style-token check, desktop TypeScript,
  Electron Vite main/preload/renderer build, architecture, agent-policy sync,
  docs (562 pages) and diff whitespace checks pass. Existing >500 kB renderer
  chunk warnings remain. An initial 180-second build timeout was not counted
  as passing; the complete background rerun passed with no gate skipped.
- The protected running source still matches all 262 snapshotted input files.
  Only the candidate was changed; runtime code differs by two key expressions.
- The idle, empty-input app completed its normal confirmed Quit and released
  ports before the fixed candidate started with the original dev profile.
  New dev cwd is the fixed candidate's `apps/desktop`; observed node/NexCut
  PIDs were 47996/48007. No forced termination or second active instance.
- Live CDP opened the actual content factory, waited for direction state, opened
  and closed preferences, verified distinct `transcription`/`direction` component
  keys, and restored the original page. **0 duplicate keys, 0 console errors,
  0 exceptions**. Model selection unchanged; Host healthy; engine ready/external.
- SQLite inode 20418637, private engine-config inode 27436741/mode 0600 and
  external engine PID 46369 are retained. No database/profile replacement,
  provider request, new paid task, commit, push or production deployment.
- Exact logs: `duplicate-key-red.log`, `duplicate-key-regression.log`,
  `duplicate-key-gates.log`, `duplicate-key-build.log`, `duplicate-key-docs.log`,
  and `duplicate-key-live-verification.json` in session scratch. No blocker remains
  for this fix. Physical Windows/Linux installer checks are unrelated and not run.
