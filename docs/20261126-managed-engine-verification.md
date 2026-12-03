# Main-owned editing engine — implementation and verification

## Outcome and source boundaries

The user selected Main-owned supervision on 2026-11-26. The implementation is in
Desktop worktree `nexcut-runtime-integration-20261126` and engine worktree
`nexcut-managed-engine-20261126`. Production backend deployment was already
completed separately; this stage did not redeploy or change production services.

The local development NexCut has restarted successfully with its original
profile/data and now uses the managed editing bridge. It reused the existing
legacy engine, rather than terminating/restarting it. A private non-secret
`<dataDir>/nexcut-engine.json` explicitly references the new engine code, existing
canonical data root and existing virtualenv entry. When the fixed endpoint is
absent, a compatible configured engine can be started by Main without a separate
user terminal command. No dependency installation, model download or implicit
user-data migration is performed.

This is a local implementation/update, not a new remote commit/merge or signed
installer release. Existing source worktrees and unrelated dirty files remain
preserved. Both implementation worktrees must remain while the application and
its explicit code-root configuration reference them.

## Implemented contract

- Main configuration validates absolute trusted paths and executable containment.
  Python virtualenv invocation paths are preserved after validating their targets;
  resolving to a base interpreter must not silently discard pyvenv.cfg.
- The supervisor probes fixed loopback, checks canonical root/protocol/PID and
  bounded health responses, reuses compatible existing instances, and launches
  only once when absent. Invalid/occupied endpoints never authorize another
  process. Child output is detached from application pipes so retained busy work
  cannot fail with SIGPIPE after Desktop exits.
- Engine protocol 1 locks the canonical data root using an OS lock and binds its
  loopback port **before** any job recovery/refund/requeue, workers or cloud sync.
  Duplicate/occupied-port launches cannot mutate job state. The persistent lock
  inode is never unlinked/truncated and unsafe lock files are rejected.
- Shutdown is an authenticated, idle-only POST for the exact self-launched process.
  The owner capability travels only through private stdin, not argv/environment,
  logs, renderer or disk. Busy/unknown/external engines survive. A subsequent
  application can attach but cannot acquire their shutdown capability. Explicit
  Retry may re-probe a retained child without authorizing a duplicate launch.
- Module-derived `CODE_ROOT` owns executable tools; `AUTOEDIT_ROOT` remains the
  original data/runtime location. Python child commands use current absolute tool
  paths while cwd, projects, assets, styles, materials, models, venvs and
  node_modules stay in the data root. No old data-root Python tool is executed.
- Main-window/top-frame IPC forwards bounded allowlisted API operations to fixed
  loopback, with no arbitrary URL, Authorization forwarding, redirects or automatic
  mutation retry. Cancellation remains owner-scoped. Sequential chunk uploads are
  spooled to Main-owned temporary files, validated and cleaned on completion,
  cancellation, expiry or window navigation/destruction.
- The run-scoped read-only `nexcut-engine:` media protocol serves media/font
  extensions in permitted engine content directories, preserves Range, provides
  explicit font CORS and security headers, and never serves APIs/scripts/HTML or
  arbitrary paths. Stable media URLs remain persisted; the per-run capability is
  applied at display time only. Production `connect-src 'self'` remains unchanged.
- The renderer uses the trusted bridge in real application windows. Status and
  Retry distinguish startup, managed readiness, retained external connection,
  incompatibility and missing configuration; readiness reloads reads, never jobs.
- Initially missing MCP discovery can refresh on readiness/next local session
  launch without plugin reload. It is singleflight, avoids network requests for
  already successful catalogs, preserves permission/egress/risk checks and cannot
  publish late tools after unload/generation replacement. Running-turn schema and
  accepted tool calls are not replayed.

## Verification actually executed

### Desktop

Final combined acceptance in `managed-complete-acceptance.log`:

- **150/150 integration tests passed**, including supervisor/config, IPC/uploads/
  media boundaries, plugin/MCP lifecycle/permissions/OAuth, shutdown paths, creator
  guidance, home rendering and the three shortcuts.
- **94/94 content-factory/calendar/discovery regressions passed**. Earlier
  102-case run additionally included eight transport cases and is overlapping,
  not an additive total.
- A real isolated Python child-process test verified idle owner shutdown,
  preservation while busy, external reattachment and no duplicate spawn. It
  redirects only injected test transport to an ephemeral loopback port and uses
  synthetic temporary roots—never the user's engine or job recovery.
- A sandboxed Electron fixture uses the real preload, Main IPC, upload spool and
  media protocol under strict production CSP. It covers service Retry/readiness,
  API reads, >1 MiB chunked video upload, material upload, multipart cloud upload,
  real PNG preview, **real FontFace.load()**, AbortSignal, 1280px/390px screenshots,
  overflow and renderer console errors. Only the external engine HTTP edge is
  mocked; no real model/upload/job is sent to the user's engine.
- Biome lint, style tokens, Desktop TypeScript, shared-contract build, production
  Electron Vite build, architecture guard, 540-page docs check and whitespace
  checks passed. Existing >500 kB chunk warnings remain.

Evidence: `managed-complete-acceptance.log`, `managed-review-fixes.log`,
`managed-core-process-final.log`, `managed-real-process.log`,
`managed-strict-csp-e2e.log`, `managed-engine-ui-TTLsl3/` and
`nexcut-managed-live-verification.json` in session scratch. Test artifacts are not
project data or production evidence.

### Engine

- **33/33 lifecycle/root and code/data separation tests passed**.
- Final full isolated discovery: **88 discovered, 86 passed, 2 real NexSkill
  integration tests skipped**. The skips are deliberate: this task did not
  authorize creating paid test work.
- Duplicate root/different port, occupied port before recovery, normal/crash lock
  release, symlink/hardlink refusal, not-ready health, bounded private token,
  unauthorized/idle/busy shutdown, atomic admission, background reservations,
  queue active-task gaps, canonical inheritance and current-code child execution
  are covered with temporary roots and external boundaries mocked.
- All changed Python files AST/compile checked; Node helper syntax and both
  repository whitespace checks passed. Existing dependencies were reused.

Evidence: `engine-split-targeted.log`, `engine-split-suite.log`,
`managed-engine-final-suite.log` and the isolated `validate_engine_suite.py` harness.
Native Windows/Linux execution and an actual render/native-helper/media-quality
pipeline were not performed. Platform branches are mocked where applicable.

## One bounded safety review

The single read-only review identified two concrete defects; both were fixed
and regression-tested without another review pass:

1. A retained owned child after timeout/transient loss could remain permanently
   blocked even on explicit Retry. Retry now re-probes/reuses it while the
   existing ownership guard still prevents any duplicate spawn.
2. The media scheme needed CORS privilege for actual cross-origin caption fonts.
   Registration now includes it and the strict-CSP fixture loads a real WOFF2
   through FontFace, not merely a mocked response.

## Real local read-only verification

After the normal application restart:

- Main renderer complete/mounted; real preload engine/media bridge enabled.
- NexCut/Host `0.23.0`, protocol 11, Host health true and zero active tool calls.
- Engine status **ready, source external**; the original listener remains PID
  **46369**. No second engine was started or killed.
- Real Main-window IPC reads: presets **200** (7 items), production calendar
  **200**, direction **200**. Calendar reports manual production capability true,
  automatic worker false. Only metadata/counts were logged, not account content.
- Original SQLite inode **20418637** remains unchanged; original browser profile
  retained. Existing engine tools in the dirty primary worktree are unchanged.
- Editing plugin MCP startup discovered **25 tools**. Home shortcuts remain
  exactly `script`, `presenter`, `edit`.

No real paid prompt, presenter, image, video, edit or test deduction was triggered.
Normal application startup may resume work the user previously authorized; this
is not a new test dispatch.

## Remaining limits and rollback

The existing live engine is legacy and does not implement the new owner-shutdown
contract, so this local rollout intentionally connects only. Managed startup/quit
was verified with isolated real processes and the compatible new engine code,
not by interrupting the user's running service. If the existing endpoint later
stops, the configured code/runtime can be started by Main. Never start a new
engine against a data root still being used by a legacy instance on another port.

Fresh computers/portable installers still need a validated platform Python/runtime,
models, native helpers and compatible component/dependency assets; missing
prerequisites remain actionable and are not silently installed. Native helper
compilation may require writable code-root tools/bin and swiftc. This work is not
a signed cross-platform installer, a powered-off editing guarantee or measured
real-model latency/media-quality acceptance.

Rollback Desktop by a normal quit and restart of the earlier validated worktree
with the original profile. Preserve any external/busy engine, configured root,
OS lock and accepted job/ledger history. Do not restore old user data or blindly
retry unknown provider work. Remove/change the explicit local path configuration
only when its replacement installation is valid; do not delete either referenced
worktree while the application or configured engine still uses it.


## 2026-11-27 upload framing repair

The real application replaces global fetch with Electron net.fetch for proxy support.
Spool transport set Content-Length manually, which Chromium rejects with
net::ERR_INVALID_ARGUMENT before the request reaches the editing engine. Node/fake-fetch
unit coverage did not reveal the Electron-specific restriction. An isolated real Electron
HTTP reproduction confirmed that both stream and buffer uploads fail with the header,
and succeed without it. The repair removes only that manually supplied header; spool
size/order checks, content type, cancellation and no-retry behavior remain unchanged.

New engine-upload-network regression uses real net.fetch against an ephemeral synthetic
HTTP server for raw video, material, multipart and synthetic job submission. No real job,
user video, account call, charge or engine restart is part of this test. Runtime adoption
requires restarting the existing Desktop Main process; renderer HMR cannot replace Main.
Final verification: engine-upload-network, nexcut-engine-transport and managed-engine-user-path
passed (10 tests), including strict-CSP desktop/390px CDP with clean Console. Biome lint,
desktop npm lint/typecheck/build and git diff --check passed. Existing large bundle warnings
remain. No real upload/submission, account call, payment, Desktop restart, engine restart,
commit or release was performed. The active user instance still needs a normal restart to
load the corrected Main bundle; no live user-task success is claimed.
