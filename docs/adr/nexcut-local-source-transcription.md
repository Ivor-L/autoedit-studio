# ADR: User-computer transcription for NexCut source videos

## Status
Accepted for implementation; user explicitly requested local execution on 2026-11-27.

## Context / alternatives
Server ASR centralizes download/CPU and serializes user requests. Renderer inference
would block UI or widen native/network authority. The supervised local editing engine
already owns compatible ASR runtimes, cached models and authenticated cloud forwarding.

## Decision
Use that engine for account-scoped sequential source transcription. The API persists
local-mode collection and bounded source leases/results. Only the account owner may claim
or submit. Temporary media stays on that user's computer and is deleted after processing;
only bounded transcript/segments/provenance are returned. No server fallback or ASR model
API billing. Existing supplier pricing and unrelated cloud audio consumers remain intact.

Main maintains a bounded fixed-endpoint session heartbeat. On Desktop exit, inactive
session or user pause, no new local work begins; owned children stop safely. Renderer
silently observes completion without setup/status controls, and cannot activate the
Main lifecycle session, claim foreign media, run commands or supply filesystem paths.
Existing generic IPC remains bounded and root/capability checks stay authoritative.

Model discovery/inference are offline. Production bundles the model/runtime; no runtime model download or preparation UI;
no dependencies are silently installed. Local-ASR resources are bounded and yield/share
capacity with editing transcription. Durable exact receipts avoid redoing speech work
because a result acknowledgement is lost. Lease/asset/account checks reject stale results.

## Consequences / rollback
Desktop may pause work when closed/asleep. Users need compatible Python/ASR and model
prerequisites; platform packaging/performance are separate checks. API schema gains an
additive default-server execution mode to preserve legacy clients and independent schedule
semantics. Never repurpose storageMode=local, which means transient cloud-storage behavior.
Rollback must retain accepted local tasks/transcripts; never silently send them to cloud.
