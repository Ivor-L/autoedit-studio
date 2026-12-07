# ADR: Pasted local files are live references

- Status: Accepted
- Date: 2026-11-13
- Related: composer-pasted-directory-references, issue #2314

## Context

Copying disk-backed clipboard files into session scratch eagerly allocates and transfers
their full contents, and the transfer bound prevents attaching a large file even when the
task needs only a bounded read.

## Decision

Native clipboard files use the existing sender-bound, one-shot selection token to register
live references in the owning local project: Main creates a UUID record under
`<data_dir>/composer-file-references/` holding only the canonical path, project path, and
originating session id, with no file bytes and no tool access. Drafts, queued input, and
messages carry the additive `localReference` id and byte size shown as name and size, and on
dispatch Main revalidates the record and project, rejects a changed or unavailable target,
and refreshes the size before the agent receives path and size as context to read through
normal tool permissions, requesting referenced images through its Read path. Input history
restores references without reads or snapshots, screenshots and generated payloads keep the
existing scratch materialization, and records without `localReference` are unchanged.

## Consequences

- Transfer byte limits still protect actual transfers, while native references keep the
  20-item selection limit and the attachment-root validator.
- A restored reference observes current file contents and can become unavailable after
  deletion, movement, or project relocation; there is no snapshot and no implicit upload.

## Alternatives

- Keep eager scratch materialization: the transfer bound still refuses large files.

## Amendment: projectless native media selection

The home native picker may admit video/audio into a durable local session with no
project. Such references use a version-2 record with explicit `scope: session` and
are resolvable only by the originating projectless local session. They cannot be
reused by a different session/project or a remote context. Version-1 project-owned
references and same-project history reuse remain unchanged. Prompt and steering
both carry trusted session/remote context; metadata never grants tool access.

Creating a project implicitly would broaden filesystem context, and copying large
media would regress metadata-only admission. Session ownership preserves the
existing picker token boundary without either side effect. Older clients reject
version-2 records rather than interpreting them as project capabilities.
