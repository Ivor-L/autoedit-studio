# Recommendation readability and intentional handoff

## Goal and scope
Improve recommendation cards, human-readable local timestamps, three explicit actions,
owned source-note inspection and the existing recommendation-to-project handoff.
Do not add a materials section, migrate user data, invoke paid services or publish.
Continue the user-authorized runtime-integration worktree; preserve existing edits.

## Minimal investigation and alternatives
- A: concatenate the recommendation into editable script text. Rejected: conflates
  planning, unverified evidence and finished copy, and loses source ownership.
- B (chosen): retain the immutable server-owned brief and identity, show only its
  title/angle initially, collapse planning details and keep the script draft empty.
- Source navigation reuses the existing inspiration detail, read-only and keyed by
  owned source ID. A missing note keeps frozen provenance and its safe original URL.
- No Next.js/Prisma/Supabase changes: this is React/Electron with the existing
  NexCut API. The Python backend owns collection/transcription and configured billing.
- POC: projectForRecommendation already creates an empty draft and deduplicates by
  recommendation ID; the excessive content is the fully expanded TopicBriefSummary.
  Source snapshots already contain the actual inspiration IDs.

## Milestones
1. Regression assertions for time, action count, source indexing and empty drafts.
2. Card hierarchy, compact project brief, source-note inspection, collection diagnosis.
3. Targeted tests, lint/typecheck, CDP desktop/narrow screenshots and console checks.

## Risks and rollback
Preserve old saved/dismissed/selected library reads and exact brief validation.
Separate collection gaps from creator production needs; never fabricate transcripts.
Do not re-collect or transcribe historical notes without explicit billing consent.
Rollback only the task changes using captured pre-edit content; never reset the worktree.

## Acceptance
- Local time is YYYY-MM-DD HH:mm, not raw ISO, with invalid values handled safely.
- Card title and angle lead; planning content uses consistent readable spacing.
- Only Create this, Another angle and Not for me remain in the action footer.
- Original source titles open the corresponding collected note without project creation.
- Create this creates/reopens one project, leaves its script empty, and does not
  invoke AI, collection or presenter generation. Full brief remains inspectable.
- Cards omit outline, production checklist and collection-status sections; rationale has
  a subtle themed background. Full evidence remains in the project disclosure. Record exact
  collection/transcription findings and any real provider/deployment limitations.


## Verification performed

- Baseline recommendation-readability tests failed before implementation (raw ISO,
  five actions and expanded project brief); the resulting five regression tests pass.
- Initial combined frontend checks passed (27). Final rerun after source envelope
  alignment: 26 pass, 1 project-page SSR failure caused by concurrent materials-component
  resolution (undefined ProjectMaterials). The five source/readability checks, 16 cloud
  checks and remaining five identity/context checks all pass. Do not treat the earlier
  project-page pass as proof that the concurrently modified current project page passes.
- Final discovery/phase-two user-path suites pass (6 tests, 11+8 journey scenarios),
  including exact-ID source transcript/caption inspection and nested Escape handling.
  Electron/CDP captures desktop 1280px and narrow 390px, no horizontal overflow or
  renderer console errors. Visual review also inspected Chinese/light rationale cards.
- Current parallel work introduced ProjectMaterials.tsx/projectMaterials.ts basename
  resolution collisions. Final E2E used scratch-only exact-file resolver overrides;
  production files were not changed to hide this unrelated build problem.
- Biome lint and the desktop style-token lint pass. `git diff --check` passes.
  Root `npm run lint` cannot execute through the installed pnpm launcher because its
  auto-install path rejects the existing shared node_modules symlink; equivalent
  executable lint checks above ran directly without dependency installation.
- Desktop typecheck passed before concurrent ScriptEditor changes. Current full
  typecheck fails at ScriptEditor.tsx:100 and :162: ScriptDraft has no `titles` field.
  No complete build/commit/release is claimed; preserve the parallel edits for their
  owner rather than silently changing another feature.
- No new materials area, paid/provider request, live account mutation, deployment,
  git commit or push was performed by this task. Temporary preview servers stopped.


## Toolbar follow-up

Removed the batch source-count/generated-time/revision row. Refresh now uses the shared
refresh icon, the full bilingual label (生成新推荐 / Generate new recommendations),
no ellipsis and no text clipping; aria-busy and paid quote confirmation remain intact.
Regression: bilingual first-frame icon/full-label assertion, cached-batch metadata omission,
real quote/cancel/replay user paths and desktop 1280px/narrow 390px CDP text-fit checks.
Both discovery user-path suites passed (6 tests); Biome/style-token lint and whitespace
checks passed. Existing projectAgent agentSessions and ScriptEditor titles type errors
remain outside this follow-up; no commit or release was made.


## Manual-only workspace follow-up

Remove Automatic topics from the content workspace, including its mount, polling reads
and notice-driven recommendation remount callback. Keep explicit manual recommendations,
quote consent, content-preference editing and independent radar collection unchanged.
Add the shared settings icon beside Content preferences. No backend schedules, stored
history or authorization are silently paused/deleted; hiding an entry cannot stop an
already-enabled server schedule. Standalone backend/component support remains intact.
Acceptance: no automation entry or requests on workspace entry/navigation, preferences
icon/label/focus/edit preservation, manual recommendation quote/run/replay, 1280px/390px
CDP layout and console checks. No new materials UI and no paid/live service calls.
