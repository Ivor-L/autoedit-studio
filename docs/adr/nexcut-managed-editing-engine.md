# ADR: Main-owned NexCut editing engine

## Status

Accepted for implementation; user selected Main ownership on 2026-11-26.

## Context

The editing plugin only connects to a separately launched Python engine. Initial
offline discovery loses tools, and built renderer CSP blocks direct loopback API
calls. Blind engine spawn is unsafe because recovery currently precedes port
binding and can change accepted jobs before detecting a duplicate process.

## Decision

Main owns a singleflight supervisor with a trusted local installation/runtime
configuration. Reuse a compatible existing instance; otherwise launch only that
configured engine. The engine locks its canonical data root and binds before
recovery. Only the process owner may request idle-only shutdown using an
in-memory token passed through stdin. External/busy/uncertain engines survive.
Do not migrate user state or infer an executable from network-provided metadata.

Main-window/top-frame IPC forwards only allowlisted engine API paths and
bounded uploads to fixed loopback. A read-only, per-run media capability serves
only media/font resources through a dedicated protocol; CSP remains strict.
No arbitrary URL, command, filesystem path, credential or shutdown authority
is exposed to renderer/plugin code. Failed mutations are never auto-replayed.
Initially missing MCP discovery may refresh on readiness/next session launch;
unload and permission boundaries remain authoritative.

## Alternatives

An installed per-user companion service would support an independent resident
lifecycle but adds installation/update ownership; the user chose Main hosting.
Broad loopback CSP exemptions, raw process tools and automatic dependency
installation do not solve ownership and were rejected.

## Consequences

A configured compatible installation needs no separate service-start command.
The engine remains the owner of editing jobs/media/billing; Rust retains its
existing application persistence responsibility. Explicit runtime prerequisites
and platform packaging must be validated separately. Missing configuration is
observable, not permission to download code. Rollback preserves accepted work,
user data and existing engine processes; no stale ledger restore or blind retry.
