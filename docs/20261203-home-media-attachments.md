# Projectless home media attachment repair

## Reproduction and root cause

The home Composer creates a durable local session without a project when the user
selects a native video/audio file. The media importer then rejects every such
selection with `video/audio references require a local project`, even though the
picker token, session and file are valid. Two pre-fix regressions reproduced that
exact error for a large native media batch and a mixed selection.

## Scope, alternatives and compatibility

Do not create an arbitrary project/home-directory grant or copy large media into
scratch. Keep native picker media as metadata-only references, with two explicit
ownership forms: existing version-1 project records retain same-project history
reuse; new version-2 projectless records are bound to the exact durable session.
This is an additive selection-record format, not a database migration or public
IPC schema change. All byte payload size limits and legacy image/text behavior
remain unchanged. The explicit clipboard `reference: true` flow still requires a
local project. Remote media admission and dispatch remain blocked.

## Implementation and invariants

- Main still consumes a sender-bound, expiring, one-shot native token; no renderer
  path array can grant a file. A real Host session must exist before import.
- Projectless media records contain version 2, scope `session`, canonical path
  and session id. They can be resolved only for that same projectless local
  session. Attaching the session to a project or restoring into another session
  requires reselecting; old project-scoped records are unaffected.
- Prompt and steering pass trusted remote/session context to reference resolution.
  Cross-session, cross-project, remote, forged, deleted and redirected targets
  fail closed. Send refreshes the current size without reading media bytes.
- The actual home materialization, session-owned draft handoff, native dialog
  cancellation and stale-navigation behavior are retained. No project is created,
  model request is made or tool permission is automatically granted by attaching.

## Validation and rollback

Unit/contract tests cover exact pre-fix red evidence, large sparse files, mixed
media/image/text ordering, live-size refresh, missing/redirected paths, one-shot
sender tokens, remote prompt and steering context, wrong sessions/projects,
cancel/double-click, and original project reference compatibility.
The isolated Electron user path uses production React hooks, actual new-session
materialization, preload, import IPC callback, filesystem records and prompt
preparation. Only native-dialog results and external Host calls are synthetic;
HTTP(S) and renderer media byte reads are blocked. It runs from both local project
and projectless home, records screenshots at 1280/390px and requires no console
errors. No user account, media, paid model or running installed app is used.

Rollback source without deleting stored reference records. Version-1 records keep
working; version-2 records on an older app fail closed and must be reselected.
Current internal.12 installers are immutable and do not contain this source fix;
a newly qualified installer is required before users receive it.

## Internal hotfix delivery

Target Mac version: `0.23.1-internal.13`, with the exact previously qualified
internal.12 engine source `c55ca9a` and 10,528-file native bundle retained. Only
the desktop attachment boundary/version changes. The older internal.12 archive
is immutable and not advertised as containing this fix. Internal-only/ad-hoc
signing, disabled updates and isolated native acceptance remain required.

## Verified hotfix outcome

- Exact old-code failure reproduced in two new cases before implementation.
  Final attachment selection/paste/reference/draft/prompt/Electron group:
  **49 passed**. Actual home/project user paths materialize sessions, preserve
  chips and send through production preload/Main/filesystem/prompt wiring with
  no renderer media byte reads, project creation, network or console errors.
  Captured screenshots at 1280/390px. Locale notes: five tests passed.
- Direct Biome/style lint, all ten workspace builds, desktop TypeScript, agent
  bundle, internal Vite build, fresh locked arm64 Host, docs/release/policy and
  architecture checks passed. One bounded read-only review found no concrete
  blocking correctness/security defect; it did not independently run tests.
- Desktop executable source: `aaa9442beccbb469e9fd2dc8107ef1dc56ba1453`.
  Actual app.asar inspection confirms the new session-scope/path checks exist and
  the old project-required error is absent. Engine `c55ca9a` stays unchanged.
- Ad-hoc signature `--deep --strict`, all **10,528** engine resources, arm64 native
  addon ABI 148, portable runtime imports/tools and offline engine health/idle/
  authorized shutdown passed. Packaged app and Host both report internal.13,
  protocol 11; updates disabled, login/console clean at 1280/390px.
- DMG checksum, read-only mounted app signature/ASAR/native hashes, ZIP CRC and
  **10,839-file/symlink** byte parity passed. Final local files:

| File | Bytes | SHA256 |
| --- | ---: | --- |
| `NexCut-0.23.1-internal.13-arm64.dmg` | 522631868 | `41d0e73c894bbe3bea2a0785daee30a244fa84e0ac8ddcda22a36fccc8705cbb` |
| `NexCut-0.23.1-internal.13-arm64.zip` | 526958282 | `19da08e3fd9d15d8e6bc6c55e5cd8141028b2ed87b7239ec350d2c3edd55ed2b` |

Files and `SHA256SUMS.txt`/`INTERNAL-TEST.txt` are retained in this task worktree's
ignored `apps/desktop/release/internal.13/`. No public binary/tag/feed, automatic
update, installed app replacement or user-data reset. Superseded owned Mac
internal.12 files were removed only after verified hotfix delivery; Windows
artifacts are untouched. Mounted image and own QA processes were closed, and
owned build/runtime/test intermediates cleaned. PR 23 remains open; do not infer
full repository CI success from the focused native/attachment qualification.
