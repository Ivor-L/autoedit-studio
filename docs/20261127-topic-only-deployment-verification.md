# Recommendation-only automation deployment verification — 2026-11-27

## Outcome

The approved pure-topic feature is implemented and deployed. Automatic topics uses owned
existing evidence, never collects, and coexists with independently configured collection.

- API image: `nexskill-api:nexcut-topics-only-20261127-r1`.
- Image ID: `sha256:85a4a78a96e71b9a370cdaf73e4e7184f0acd3464672f6452e65ad144e840987`.
- Successful switch began `2026-11-27T04:21:28.198119Z` (12:21 CST).
- API healthy, restart count 0. Five runtime files match reviewed candidate hashes.
- Schema remains `20261125calendarcaps`; no migration/model/dependency change.
- Only `NEXCUT_TOPIC_RECOMMENDATION_WORKER_ENABLED=true` was added to live API environment.
  Legacy combined automation gate remains off; calendar worker remains off. All other
  environment key/value content (218 previous keys), command/entrypoint, working directory,
  healthcheck, mounts/restart and existing three networks were preserved.
- Public health/ready/OpenAPI 200, owned automation unauthenticated 401. All 542 existing
  routes retained; 544 now include the two pure recommendation routes. Worker lifespan
  startup recorded; startup ERROR/CRITICAL/Traceback count 0.
- 36 other production containers retain original IDs/images and remain running. The separate
  `yao_bar_candidate` was concurrently redeployed outside this task and is explicitly recorded
  as externally managed, not counted unchanged or operated by this task.
- 13 historical finance_vectcut processing records remain awaiting_action=true with no
  active leases, and the independent packaging worker was not restarted or resumed.

## Implementation and tests

- Pure preview returns configured model price and normalized collect=false/recommend=true
  input plus old/proposed caps; exact owned/revisioned/unexpired tagged consent is required.
- New flag permits only recommendation_only_v1 authorization. Old enabled plans require
  fresh confirmation; config-specific eligibility is distinct from executor availability.
- Legacy collection guards now exclude only collecting automation. Radar changes do not
  stale pure consent; direction/model/price/style changes still require review. No source
  means no model dispatch or net charge. Inactive owners stop new work without blocking
  other owners; accepted stages settle without unknown supplier replay.
- Exact server candidate: **316 passed, 0 failed, 0 skipped** in 14 module containers,
  including native PostgreSQL 15 admission/legacy due and workflow-ledger concurrency,
  refund/consumption tests. Internal-only network and dedicated test volume; no production
  credentials/user data in test containers, external supplier boundaries mocked.
- Desktop reviewed regression: **35 passed, 0 failed/skipped**. Installed Biome (150 files),
  style tokens, desktop typecheck/build and diff whitespace check passed. Root pnpm wrapper
  not claimed because dependencies are shared via links; no reinstall or lockfile change.
  Existing large-chunk build warning remains.
- CDP dark/light, 1280/390px, quote/cancel/exact confirm, independent legacy schedule active,
  old-worker off, new account price-derived caps, old/new limit disclosure, invalid combined
  quote, old missing capability, stale/expired/over-balance cases, errors/retry/account-switch/
  unmount/history/notices passed with no overflow or captured renderer errors.
- One bounded review pass identified inactive-owner isolation and old-authorization status;
  both concrete defects were fixed and retested. No repeated broad review.

## Actual client and account state

Free authenticated local-engine reads after deployment:

```text
automation.workerAvailable = false
automation.recommendationOnlyAvailable = true
automation.config = null
automation.legacyScheduleActive = false
radar.serviceAvailable = true
radar.scheduleBillingEnabled = false (unchanged)
calendar.workerAvailable = false (unchanged)
calendar.productionAvailable = true (unchanged)
```

The real running NexCut renderer displays the recommendation-only description, no worker-off
message, and its settings dialog opens. Current account has no saved content direction:
its enable switch correctly remains gated by "save content preferences first". The task
cannot invent the user's identity/audience/direction. The user must save Content preferences,
then choose time and explicitly review fees/limits to enable their own schedule.

No live quote was requested, no account schedule was created/enabled, and no immediate
collection/model/production/paid test was submitted. Final production automation config and
run counts both remain 0. Real supplier recommendation quality/latency remains untested.
No Git commit/push/tag/merge, installer publication or other service deployment was performed.

## Operations evidence and recovered issues

Private server-only staging: `/root/nexcut-topic-only-20261127-r1/` (0700 directory;
private runtime definitions and backup stay server-only).

- `validated.json`, per-module `test-*.log`, `candidate.json`, `deployed.json`,
  `private/api.before.inspect.json`, `private/containers.pre-switch.json`, startup logs,
  release/rollback runtime files and `external-service-change.json` retain exact evidence.
- Verified backup `private/production.before.dump`: 545343071 bytes, SHA256
  `e93c1eb633cf530bacedf3914daf52f35167ef37338497c5eca1be22453c3cc8`;
  full `pg_restore -f /dev/null` read passed. Never download/publish customer backup/runtime.
- Workbench file relay failed NoSuchKey; bounded terminal chunks with SHA256 transferred
  runtime/test assets. Prior test package lacked fixtures and Alembic assets; supplied exact
  test-only sources. Legacy route assertion uses public OpenAPI instead of FastAPI internals.
- Two strict post-switch container checks detected the independently redeployed
  yao_bar_candidate ID and triggered guarded API-only rollbacks; old API healthy/restart0
  verified each time. External change was isolated from this task's unchanged-service count,
  retaining strict checks on API runtime and remaining production services. Final switch passed.
- Isolated test container, volume and internal network were removed after success by exact
  names and validated task labels. Production volumes, other services and retained evidence
  were not removed. Workbench original terminal remains available to its owner.

## Rollback

Disable new recommendation-only admissions/executor with a compatible API runtime first;
retain accepted-task observation/settlement. Do not delete runs/ledger/notifications, restore
an older DB over newer events or blindly replay uncertain external operations.

At this deployment's config/run count 0, an approved API-only code/config rollback is:

```sh
docker compose -p nexskill \
  -f /root/nexcut-topic-only-20261127-r1/private/rollback.runtime.json \
  up -d --no-deps --no-build --pull never api
```

Wait for healthy; compare environment/mounts/networks. If sub_network IP changes, run
nginx config test/reload only, not recreate the gateway. Never undo unrelated concurrent
deployments. Once new runs are accepted, preserve a recovery-compatible executor instead
of blindly reverting to a version that cannot settle them.
