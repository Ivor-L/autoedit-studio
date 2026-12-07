# NexCut UX M2 verification

## Candidate and scope

Desktop candidate: `feat/nexcut-ux-m1-m2`, base `5d951ca5ff07f3d3148a62b8b515368336d18748`.
Engine candidate: `feat/nexcut-ux-m2`, base `029381b450c482337f88abc3a8fc652a57ac2da9`.
Backend candidate: `feat/nexcut-ux-m2`, base `2dd461e1e29ddbf1078e9d1b47ecd022136c92ff`.
These are uncommitted candidates, not remote releases. The 206 desktop, 67 engine and
30 backend input snapshots remain protected; the original source worktrees are unchanged.
M1 was accepted before M2 began. M3 and new-input classification remain excluded.

The user's confirmed override is preserved: model/reasoning selection stays visible,
interactive and user-owned in ordinary chat and Work discussion. Current explicit
selection wins for a new Work discussion; existing discussions retain their bindings.
No permission, gateway, provider or default-model policy was weakened.

## Implemented behavior

- Explicit completed-script/trusted-media saves reuse the existing factory document,
  wait for Main acknowledgement, deduplicate restart/retry, preserve chosen scripts,
  reject foreign account/calendar ownership, and do not imply editing consent.
- Smart edit, Work and conversation confirmation share options/defaults/serialization.
  Multiple proposal admissions and unknown results survive reload without automatic replay.
- Bounded app-owned GET observation drives account-scoped authoritative cards, durable
  unread outcomes and typed native activation to exact results or the original chat.
  Same-account refresh preserves terminal snapshots. Native OS/foreground policy remains.
- Read-only configured-credit estimates cover script/presenter/local edit. The local
  engine and cloud backend tests prove configuration parity and no side effects. They
  are estimates, not total/duration caps; model/AI-image/BYOK exclusions remain explicit.
- An older service without new quote routes displays unavailable pricing, never a
  fabricated zero, and existing generation admissions retain unchanged configured billing.
  New conversation confirmation remains blocked until its local quote is available.

## Acceptance evidence

Final combined desktop acceptance: **212 passed, 0 failed, 0 skipped**, using
`node --test --test-concurrency=1` over the relevant Composer/model, factory, creator,
Work discussion/video, smart-edit, notification, transport, sidebar and topbar suites.
The complete command and stdout are in session evidence `ux-m2-final-regression.log`.

Direct configured Biome lint (150 files), style-token gate, candidate-local shared build,
desktop TypeScript, architecture, agent-policy sync, Electron Vite main/preload/renderer
build and `git diff --check` passed. Existing renderer chunks above 500 kB remain warnings.
The provisioned direct binaries avoid the linked pnpm task-state wrapper limitation.

CDP screenshots and zero-overflow/zero-error evidence: isolated `creator-m2-ui-*`
acceptance directories and `ux-m2-browser/evidence.json`, EN/zh at 1280 and 390 pixels.
The full factory user path additionally captures 1280/1024/390 and dark/light layouts.
These are isolated fixture results, not claims of real paid output quality.

Isolated M2 renderer user path exercises: failed-save/retry with acknowledgement,
canonical script and presenter saves, real video decode, changed shared output and
quote, exactly one explicit edit submission, stale input/account quote responses,
quote outage, background terminal notice, local-task save, exact notification task
route, and same-account refresh during script generation followed by explicit recovery.
Network/IPC are mocked only at external edges; no real paid task is used.

One scoped review found five concrete defects. Regression tests now cover old automatic
edit consent on presenter import, A/B proposal admission history, foreign calendar
ownership, same-account terminal restoration, and a previously inert ScriptEditor after
account events. No second broad review was requested or run.

Service candidate evidence (delegated execution, not independent duplicate counts):
9 new engine quote tests + 36 account billing + 4 cloud proxy tests; 240 offline backend
tests, including 32 quote tests. See each service candidate's
`docs/20261127-m2-read-only-quotes.md` for exact interpreter/environment and contracts.

The final artifact-acknowledgement refinement additionally passed **22/22** relevant
store/save/observer/renderer tests; these overlap the 212-test gate and are not added to
its count. Lint/style/desktop types and Electron build were rerun successfully afterward.
An unrelated pending Work edit no longer removes a previously acknowledged Save state.

## Local update outcome

The running dev instance was verified healthy and idle (zero running conversations,
zero active tool-budget work, model picker present). The original source's 206 inputs
still match the snapshot, with no additional untracked paths.
The normal `app/quit` route was invoked, but did not close the application within the
25-second bound; lifecycle confirmation/native fallback exposed no actionable window.
No force termination, second instance or profile/code-root replacement was attempted.
The initial switch therefore paused without force termination. The user subsequently
confirmed normal Quit. Ports 5173/9333 and both old processes were verified absent before
starting the candidate with the original profile and provisioned Electron/Host runtimes.

The local dev application now runs from this candidate's `apps/desktop` directory
(node PID `44075`, NexCut PID `44084` at verification). All 259 candidate-source files
matched their acceptance hashes before launch. Main/Host version `0.23.0`, protocol 11,
mounted renderer and external engine `ready` were verified. The model picker opened
and closed without changing provider/model/reasoning selection; hidden developer controls
remained absent and the 1470-pixel viewport had no horizontal overflow. No real prompt
or paid request was sent by the verification.

Four startup React duplicate-key console warnings remain recorded; session/provider/visible
session-row identity checks found no duplicates, and the exact source was not established
without inspecting private user content. A subsequent bounded model-menu/health check
reported zero new console errors and zero exceptions. This is not claimed as a clean
startup console. No application source was changed during this launch-only update.

Original SQLite inode `20418637` and external engine PID `46369` remain unchanged;
`nexcut-engine.json` retained its inode, mode 0600 and exact SHA256. The engine was not
restarted and no profile/database was replaced. Session evidence is
`ux-m2-local-updated-health.json` plus `ux-after-local-update-files.json`.

## Deployment and verification limits

No commit, push, production deployment, package release, real model/provider call or
paid-generation quality/latency test occurred. The new cloud quote routes are not yet
in production. The existing external editing engine is retained during desktop update;
its missing local quote route means new conversation confirmation may be unavailable
until a separately authorized safe engine update. Existing generators remain usable.
Physical macOS banner display/Focus permission and Windows/Linux installers were not
claimed from mocked native IPC/CDP results. The OS remains authoritative.

## Rollback

Normal Quit/start can restore the previous desktop code. Do not restore a database,
clear a profile, replay unknown requests, refund holds or delete source worktrees.

## Duplicate-key follow-up

The historical four startup warnings above were subsequently traced to
DiscoveryWorkspace's sibling transcription observer and direction editor using
the same account key. The isolated fix now runs locally with zero warnings on
actual content-factory/preferences navigation. See
[Discovery sibling identity fix](20261127-discovery-sibling-key-fix.md) for the
red/green development-mode reproduction, 34-test regression and preserved data.
