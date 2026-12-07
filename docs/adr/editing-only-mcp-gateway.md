# ADR: Opt-in, editing-only MCP gateway candidate

- Status: Candidate; not a production deployment or release approval
- Date: 2026-12-07
- Related: [ADR 0004](0004-no-gateway-in-mvp.md), [ADR 0203](0203-local-mcp-control-plane.md), [ADR 0205](0205-remote-agent-control-boundary.md), [contract](../spec/03-runtime/nexcut-editing-mcp.md)

## Context

An MCP client needs to edit on its user's own computer without receiving the
running desktop's Agent, filesystem, provider credentials, or UI authority.
The frozen baseline excludes general remote Gateway/WebUI control; ADR 0205's
D385 additionally forbids a project-operated relay for remote Agent control.
The existing loopback MCP server grants much broader desktop authority and
cannot safely be republished on the Internet.

## Decision

Introduce a separate, explicitly enabled **editing-only** connector candidate.
This is a narrow NexCut editing-domain exception to the gateway exclusion,
not a change to D385's Agent boundary or a general remote-control milestone.
Electron Main composes a dedicated outbound service and constrained editing
executor, not the desktop-control invoker, pi sidecar, browser/CDP, or RACP.
The renderer receives management views through trusted-main-top-frame IPC;
the five management channels are absent from the full desktop MCP catalog.

NexCut OAuth establishes ownership, a separate device secret authorizes that
installation, and individually revocable read/edit connector tokens authorize
clients. Main encrypts the device credential with Electron safeStorage and
fails closed when encryption is unavailable. The only plaintext token in the
renderer is a newly created token held in the mounted settings view. Copying
requires an explicit user action. Disabling revokes grants/queued work but
does not claim to kill an engine job already running.

## Alternatives

- Publish port 37123 or proxy generic IPC: rejected; it exposes full desktop
  authority, independent of the six-tool editing contract.
- Tunnel an Agent Host/RACP session: rejected for this request; it exposes a
  different product and permission domain and does not solve editing-only grants.
- Execute editing in the gateway: rejected; offline users must not silently
  fall back to another machine, paid account, or execution environment.

## Consequences and compatibility

Default behavior stays disabled with edits off. No SQLite schema, host RPC
version, Agent capability catalog, existing MCP server configuration, or
provider credential ownership changes. Separate private JSON connector state
is installation-local, outside renderer settings/cloud sync. A gateway outage
must remain visible, with no automatic paid replay. Logout disables/revokes
before removing OAuth and always stops polling; a pending revocation blocks
that logout attempt so credentials remain available for an explicit retry.

Synthetic UI/IPC/connector tests do not authorize deployment, production
migrations, live paid edits, installer switching, remote publishing, or release.


## Private OSS candidate amendment

Explicit OSS mode replaces server-disk media proxying with private, exact-object
single-PUT and short GET/HEAD capabilities. API retains auth/quota/metadata;
rendering remains on the paired user's computer. Local mode remains compatible,
not an implicit fallback. A dedicated bucket is necessary because the existing
public-read business bucket is unsuitable for private editing media.

A custom SDK V4 signer binds length/cache headers as well as MD5 and OSS
privacy/policy metadata. Desktop verifies actual input SHA before submit. Short
GET links trade direct-transfer efficiency for a documented up-to-60-second
post-revocation validity window. Renewable claims cover long media transfers
without auto-redelivering paid work. This does not add multipart resume, external
OAuth discovery, general Agent control, or authorize production deployment.
