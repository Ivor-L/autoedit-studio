# PI-Desktop Docs

- [Capped calendar production plan](20261125-calendar-capped-production-plan.md): staged budget reservation, trusted image-presenter dispatch and release acceptance.
- [Capped production verification](20261125-calendar-production-verification.md): supported image production, single billing owner, failure/recovery coverage and release limits.

- [Content calendar integration plan](20261125-content-calendar-integration-plan.md): session integration, persistent scheduling, reviewed AI proposals and explicitly capped image production.
- [Calendar integration verification](20261125-calendar-integration-verification.md): desktop/backend checks, recovery, UI evidence and explicit release blockers.

`docs/` is a VitePress project. The published site starts at [`index.md`](index.md);
the repository's English technical source of truth is organized under `spec/`
and `adr/`.

## Local commands

```bash
pnpm docs:dev
pnpm docs:build
pnpm docs:preview
pnpm docs:check
```

## Layout

| Path | Contents |
|---|---|
| `spec/` | English specifications; E2E scenarios live in `spec/06-delivery/e2e/` |
| `adr/` | Architecture decision records |
| `guide/` | User guides |
| `plugin-development.md` | Plugin authoring guide |
| `plugin-plan/` | Plugin slot, render, runtime, and host API catalog (static HTML) |
| `project/`, `implementation/` | Historical records and evidence still cited by specs, scripts, or tests |
| `zh-CN/` | Chinese entry points only: home, guides, plugin guide, ADR map, spec index |
| `public/` | Site assets; `public/readme/` also serves the repository READMEs |
| `scripts/` | `check-locales.mjs` and `check-docs.mjs`, run by `pnpm docs:check` |

Specification and ADR pages are English only (ADR
[chinese-docs-entry-points-only](adr/chinese-docs-entry-points-only.md)).
`check-locales` requires the Chinese specification index and plugin guide, and
validates any other Chinese specification page that exists. Retired records
remain available in git history.

## Entry points

- [English documentation site](index.md)
- [中文入口](zh-CN/index.md)
- [Quick guide](guide/index.md)
- [Specification index](spec/README.md)
- [Content factory recovery plan](20261125-content-factory-recovery-plan.md)
- [Content direction and topic discovery design](20261125-content-direction-topic-discovery-design.md)
- [ADR index](adr/README.md)
- [Plugin development](plugin-development.md)

- [Content discovery phase-one implementation plan](20261125-content-discovery-implementation-plan.md)

- [Content discovery phase-two plan](20261125-content-discovery-phase2-plan.md)

- [Content discovery phase-three plan](20261125-content-discovery-phase3-plan.md)

- [NexCut editing plugin and selected-video preview repair](20261125-editing-repair-plan.md)
