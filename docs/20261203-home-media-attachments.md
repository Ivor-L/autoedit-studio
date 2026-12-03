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
