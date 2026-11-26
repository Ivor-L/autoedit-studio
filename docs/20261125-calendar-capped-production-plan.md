# Capped calendar presenter production plan

## Goal and scope

Remove the verified budget-adapter blocker for calendar manual generation and explicitly authorized due backfill, without double billing or changing legacy presenter behavior. Work only in the existing dedicated calendar integration worktrees. Preserve imported changes and source sessions. No live provider, paid calls, production migration, push, deploy or main merge.

The current candidate has persistent calendar/drafts/recovery and 119 desktop + 279 backend tests passing, but fresh production is intentionally blocked. This plan replaces that limitation with a bounded, directly controlled image-presenter path; video-avatar/opaque webhook workflows remain explicitly unsupported until independently capped.

## Alternatives and compatibility

1. Extend every legacy presenter debit and waveform adjustment with a shared daily/monthly account hold. This reaches many historical webhook/BYOK/public/manual paths, risks duplicate pricing ownership and cannot bound an opaque external graph. Rejected for this release.
2. A calendar-owned staged ledger reserves script + maximum image-presenter credits and supplies a trusted internal prepaid context to the existing direct TTS/lipsync/batch machinery (selected). Legacy callers continue their current billing; server-created calendar roots/children/merge carry a durable run binding, never client-controlled billing exemption. Existing configured `nexcut_script_generate` and `digital_human_image[:per_second]` pricing are reused; no trigger fee.

Actual stack: FastAPI/SQLAlchemy/Alembic, Electron/React, existing workflow credit ledger and direct RunningHub orchestration. No Next/Prisma/Supabase/n8n changes are required. Existing merge service is observed/guarded; an opaque presenter submission is not silently used as fallback.

## Safety contract

- Free preview freezes exact input, canonical material, direction, owned avatar/voice, configured prices, direct workflow/provider configuration and duration cap. `durationSeconds` is a hard maximum generated-audio duration for this capability, not merely an approximate target. UI must label it accordingly. A configured per-second price reserves ceil(maximum seconds * rate); a flat configured presenter price includes its existing TTS/segments/merge without a second user debit.
- Explicit manual confirmation atomically claims one run and reserves both stages under the account lock, before any model/provider dispatch. Automatic enablement is separate default-off consent; saving it does not charge. Due admission rechecks frozen consent/revision/ownership/prices/config/budget and uses the same run identity as manual admission.
- Additive run metadata stores frozen payload, stage charge identities, lease/attempt state and root linkage. Server-owned prepaid context cannot be forged through public `input` fields, public retry or a caller-provided billing override. Binding is verified against persisted run/account/root/child relationships at each new submission.
- Script generation uses existing prompt/validation and configured price with a one-shot durable claim. Model/result loss remains fenced, never blindly retried. Only one script and one accepted presenter root per run. Existing reads only observe; no new provider submission on GET.
- Force the calendar image path through TTS-first direct orchestration even for short scripts. Probe actual audio before lipsync; absent/nonfinite/zero/over-cap duration blocks downstream generation. Actual duration determines final per-second settlement within the reserved maximum. Frozen pricing/config must still match before any new paid stage. No downstream debit can exceed the held envelope, and generic legacy refund code must not refund a calendar prepaid job a second time.
- Root/children/segment retries/merge all inherit validated run identity. Recheck cancellation, revision, direction/source/avatar/config and duration before new stages; accepted in-flight work may finish. Known failures settle/refund unused stages once; successful stages remain billed; unused successful reservation is refunded once. Ambiguous submit/expired in-flight claim holds unresolved funds and prevents resubmission/refund until actual reconciliation. Merge transport ambiguity is not automatically replayed.
- Account UTC day/month caps include all active/uncertain holds across boundaries plus settled stage costs; use the strictest active consent. Item maximum and balance failures stop before dispatch (402 for balance). No catch-up burst: only a bounded current due window, missed entries are visibly blocked and require review.
- Worker defaults off. Capability distinguishes configured manual production availability from unattended worker availability. Only supported image/voice/config can be authorized. Unsupported video avatars or missing configuration have actionable messages, not fabricated success.
- Completion requires owned final video/merge URL and is ready for review, not auto-publication or local editing while powered off.

## Read-only investigation conclusions

The existing direct image presenter has one root customer debit, zero-credit internal lipsync children and zero-credit merge. Public-generation-only waveform repricing is not a calendar adapter. Initial ordinary submission can refund an ambiguous transport failure, unlike the durable internal `runninghub_submission` claim; the managed calendar root must use the latter. Merge rebuilds allowlisted input and must explicitly preserve/validate calendar run ownership. Segment retry and optional packaging are separate submission boundaries; packaging is disabled for this adapter. No opaque webhook graph is treated as enforceably bounded.

The supplier TTS node contract has no hard output-duration argument. The guarantee is a user-credit reservation ceiling plus rejection of over-cap measured audio **before lipsync**, not a promise that an already accepted TTS supplier operation has an enforceable dollar/output-duration cap. Stage spend must be timestamped at settlement so crossing UTC budget windows does not reuse capacity incorrectly. Uncertain root/child/merge outcomes retain exposure even if another job is terminal.

Desktop changes now cover a hard-duration label, photo-avatar support, single-owner reservation copy, no immediate charge on automatic consent, manual confirmation with worker disabled, and ability to turn existing automatic consent off while unavailable. Initial desktop related regression remains 119/119, plus lint/style/type/build; final integrated evidence will be updated after backend completion.

## Milestones

1. Read-only billing/child/refund exploration and executable seam POC: confirm current direct children/merge do not independently debit, TTS duration transition and durable provider claims are usable. Record conclusions before implementation.
2. Backend additive migration/run metadata, capped-stage settlement, trusted prepaid root binding, per-stage submission guards and automatic admission/recovery. Add isolated service/HTTP/provider-edge tests; preserve all previous account/draft/recovery behavior.
3. Renderer hard-duration/max-price copy, supported-avatar/capability/error handling and accepted-run observation. Extend production lifecycle fixture for configured capability and worker-off/manual support without live calls.
4. Run relevant backend calendar + discovery + legacy presenter/batch/public/billing regressions, isolated additive migration/read-write, desktop related regression/type/lint/style/build and controlled CDP desktop/narrow/zh/en checks. Update old verification documents to distinguish historical blocker evidence from current results.

## Acceptance

Real internal admission -> configured quote -> script -> TTS -> actual duration -> lipsync children -> merge -> owned final URL is covered with only external model/provider/media I/O mocked. Cover fixed/per-second prices; lower actual cost and unused refund; over-duration/invalid audio; missing/disabled/changed pricing/workflow/voice; no balance/limits; two-item concurrent account holds; manual+worker race; cancellation between stages; account ownership and forged context; response loss/restart/unknown outcome; segment/merge retry guards; no duplicate debit/refund. Test migration upgrade/downgrade and persisted recovery. Keep legacy presenter/public/BYOK behavior unchanged by absent trusted context.

## Risks and rollback

Highest risks: budget accounting across commits, legacy automatic retries, transport ambiguity, and stale consent. Fail closed at the new stage boundary, not after provider dispatch. Disable the calendar worker/admission gate to roll back, retaining calendar rows/jobs/ledger and observation of accepted jobs. Additive migration preserves existing data. No destructive reset of other worktrees. Live PostgreSQL and real media quality are separate release checks, not inferred from SQLite/mocks.

## Tech Debt

Backend remote-main divergence remains a separate integration issue. Video-avatar and external opaque presenter graphs require their own controllable adapter. Packaged engine/CSP forwarding, production PostgreSQL concurrency and actual bounded supplier acceptance require release-time authorization/verification. Local editing cannot run while the machine is powered off.


## Final offline acceptance

Supported image-avatar implementation is complete in the local candidate. Backend: 653 passed, 62 PostgreSQL-only cases skipped; all 124 calendar cases passed. Desktop: 120 passed, lint/style/type/build and controlled desktop/narrow/localized CDP passed. The single scoped safety review findings were reproduced, fixed and retested; no open code blocker remains for the supported path. See [current production verification](20261125-calendar-production-verification.md). No production migration, live-provider/packaged validation, main merge, commit, push or deployment was performed.
