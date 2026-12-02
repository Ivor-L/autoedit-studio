# ADR: Host-owned Work discussion action boundary

## Status
Accepted and implemented in the P1.8 corrective candidate (2026-12-02).
Targeted candidate checks pass; final installed qualification remains a delivery gate.

## Context
A normal Agent session can discover cached MCP tools, inherit them into delegates,
use shell/HTTP to invoke the local engine, or obtain permission-mode grants. Prompt
instructions and hidden tool declarations do not prevent paid production. Work
sessions must remain text discussions; a separate App consent form owns paid actions.

## Alternatives
1. Prompt-only or three paid-tool names: rejected because cached tools, aliases,
   delegates, Bash and publishing/material workflows can bypass those checks.
2. A new relational policy column/table: viable but unnecessary for this bounded
   restriction, adding schema migration and downgrade surface without extra safety.
3. Typed immutable Host policy in the existing namespaced KV repository: selected.
   It preserves Host authority and existing schema. Runtime/Main enforcement derives
   from this policy, not user/model text, workspace instructions or current UI route.

## Decision
Add an optional `nexcut-work-discussion` purpose to trusted session creation. Store
it atomically with the new session, persist across restart/fork, and do not expose
an Agent-accessible mutator that can clear it. Reconcile validated legacy factory
bindings before those sessions can admit a turn, including ordinary Chat entry.
Malformed policy cannot silently become unrestricted.

Host tools.execute refuses disallowed execution before approvals, automatic mode,
session grants and delegated overrides. Runtime preflight and catalog-handler guards
cover direct, cached, fixed and inherited tool objects; runtime reuse participates in
policy identity. Keep business rules outside existing runtime/RPC hotspots. Permit
normal selected-model discussion, reviewed builtin inspection, Skill loading and the
bundled free script check. Deny shell/general HTTP/browser/production/unknown MCP and
cross-session escape capabilities. Unreviewed trusted extensions cannot run lifecycle
side effects in restricted sessions. Ordinary sessions keep their existing behavior.

The Agent can emit a bounded action-only presenter/edit proposal. The App loads current
owned Work inputs and configured estimates, renders a credit-bearing Review button,
and opens its existing consent form. Only an explicit submit in that form starts the
job. Neither a proposal, chat agreement, Review nor normal permission approval unlocks
the discussion session. Cloud writing is not an alternative paid path in this session.

## Consequences
No SQLite migration or process/data ownership move. Shared optional fields preserve
ordinary legacy sessions, but an older binary cannot enforce the new restriction:
application rollback weakens this protection and must not be advertised as safe
policy enforcement. Preserve policy and user data on rollback; do not delete receipts.
A narrow reviewed capability set intentionally replaces generic development tools
inside Works only. Dynamic tool annotations and names are not sufficient provenance.

## Validation
Old-source failing Host/runtime/public Work tests must establish the defect. Verify
persisted restart, legacy binding reconciliation, malformed policy, normal sessions,
permission auto/grants, delegates, batches, cached tools, aliases and shell escape,
zero paid dispatch before App confirmation,402/timeout/malformed quote/submit and
owner/unmount changes. Do not use production or real paid suppliers for these tests.
