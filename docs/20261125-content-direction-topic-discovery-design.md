# Content direction, radar and topic discovery

Status: all three scoped phases are implemented locally; validation/release limits are in
[phase one](20261125-content-discovery-implementation-plan.md),
[phase two](20261125-content-discovery-phase2-plan.md) and
[phase three](20261125-content-discovery-phase3-plan.md). No deployment/activation is implied.
Publishing metrics and external push remain deferred. Date: 2026-11-25.
Scope: NexCut desktop content factory and its NexSkill API, not the mini program UI.

## 1. Product goal

Turn collected content into a personalized decision about what to create and how to
make it useful for this creator's audience. Radar collects evidence; discovery selects
and transforms it; projects execute the selected brief. The product must not imply that
popular content is true, automatically suitable, or guaranteed to become popular again.

```text
Creator context + chosen content direction + optional writing-style rules
    -> confirmed content plan and radar configuration
    -> collected source library
    -> deduplication, eligibility and evidence checks
    -> personalized topic candidates and alternative angles
    -> user selection
    -> project with an immutable topic brief
    -> script / presenter / edit
    -> explicit feedback and future recommendation preferences
```

Manual text/link input remains a direct project entry. It never goes through a mandatory
recommendation gate or creates a second lower idea list.

## 2. Current implementation evidence

Read-only inspection of local source confirms:

- NexSkill has a creator profile with identity, audience, contentPillars,
  valueProposition, tone, boundaries, platforms and desiredAction.
- The radar suggestion service can read that profile plus an intro. Current desktop
  input sends only intro; local writing-style cognitiveFramework is not connected to it.
- Radar config, collection jobs, quotes, configured credits and settlement exist.
  Actual quote response uses totalCredits; run acceptance returns credits. A future
  client must model both accurately rather than fabricate a preview amount.
- Script generation already consumes local style fields, including cognitiveFramework,
  together with the selected source/topic. It can reuse the future topic brief.
- Xiaoyi workspace recommendation helpers are deterministic title templates; source ids
  are assigned by index, not semantic matching. Branch topics are fixed angle templates.
  These must not be presented as the proposed personalized/evidence-based ranker.
- Those workspace routes use a different auth surface. Desktop should use validated
  NexCut device-token routes, not bypass auth to call the old routes directly.

No online research, model call, collection run or production validation was performed
for this design. The findings describe local source, not a proven deployed API version.

## 3. Separate the four concepts

| Concept | Question answered | Example |
| --- | --- | --- |
| Creator context | Who are you, whom can you help, what can you actually demonstrate? | Local bakery owner helping other small shop owners |
| Content direction | What sustained promise does this account make? | Practical shop operation and customer acquisition |
| Writing style | How do you select an angle, reason and express it? | Concrete cases, short sentences, mechanisms before advice |
| Radar | Where and with which queries do we look for source material? | Shop operations, pricing, repeat customers |

Content direction is the primary constraint. Writing style is optional, not a substitute
for identity or audience. A finance-style expression must not turn a bakery direction
into investment content. The local cognitiveFramework contributes topic-selection
criteria, stance, reasoning and boundaries; other style fields constrain delivery.
User identity/safety constraints win over conflicting style preferences. Conflicts are
shown for confirmation, not silently averaged away.

MVP supports one active direction per account with revisions. Give it a stable id from
the start, but do not ship multi-account/multi-direction management in the first release.

## 4. First entry and cold start

### Step A: Choose a starting direction

Offer a few category cards plus Custom and Help me decide. Cards seed a draft, never
silently commit a generic persona. Existing users see a prefilled, editable summary
from their saved profile and can confirm it without repeating the interview.

Examples: practical knowledge, AI/tools, finance education, personal growth, shop/brand
content, or a custom subject. This is navigation assistance, not a hard category taxonomy.

### Step B: A short contextual interview

Ask only information that changes recommendations:

1. Identity/expertise and the real experience, product or resources the creator has.
2. Intended audience and the specific recurring problem to solve.
3. Desired outcome: trust, discussion, saves, leads or sales; no guaranteed performance.
4. Primary platform and feasible format: talking head, screen demo, shop footage, etc.
5. Boundaries: prohibited topics, unavailable proof/experience, regulatory constraints.

Only the direction/identity, audience and main platform are required initially. Show
example answers; missing optional information is explicitly unknown, not invented.
Ask one follow-up at a time when the user requests Help me decide. Do not force style
selection or sample upload before the user can start creating.

### Step C: Confirm a generated content plan

Generate a reviewable draft with:

- One-sentence account promise and audience value.
- Three to five content pillars with exclusions and feasible formats.
- Optional recommended local writing style, which the user can change or decline.
- Six to ten suggested search keywords grouped by pillar/search intent.
- Primary platform, optional verified creator candidates, freshness window and exclusions.
- A conservative first collection plan: one platform, selected queries, request count,
  backend quote and user-selected budget. Broader expansion is opt-in.

Separate Save direction from Start collection. AI assistance itself is quoted before
execution; editing/saving user-written configuration does not call AI. Direction saving
never dispatches paid collection. Provide Skip for now; manual projects remain usable,
with a compact non-blocking setup reminder rather than a repeated modal.

For creator suggestions, model output is only a name/search hint until a real platform
lookup or user-provided profile link resolves it. Never invent avatar, followers, ID or URL.

## 5. Returning-user information architecture

```text
Content factory                     Direction: [Bakery operations v2] [Edit]
[Projects] [For you] [Radar]
```

- On the first unconfigured entry, show onboarding; returning users reopen their last
  tab. After first successful recommendations, land on For you once to show the result.
- Projects: retain the manual input plus one project grid. No New project button or
  separate manual-idea area. Existing work is never gated by onboarding or credit balance.
- For you: show the latest saved recommendation batch, timestamp, source count and a
  Refresh button with quote. Opening the tab uses cached results and incurs no charge.
- Radar: watched source cards, settings and raw collected material. It is management and
  evidence inspection, not a competing manual project inbox. Successful collection shows
  new-material counts and an explicit Generate recommendations action.

Default actions are separate: collect new material, then recommend from material.
An optional combined action may be added later with a clear two-stage quote; it must
not charge for collection again when retrying only the recommendation stage.

## 6. Personalized recommendation pipeline

### 6.1 Ingest and normalize

Record source platform/external id, canonical URL, author, publication/collection times,
query/creator attribution, engagement snapshot and its timestamp, available text/media,
and analysis provenance. Store source licensing/access limits; video availability does
not imply permission to reuse it. Media URLs are not embedded as permanent evidence.

Cluster the same item across repeated searches, cross-posts and near-duplicate topics.
Use clusters for diversity; keep provenance for every actual source.

### 6.2 Eligible shortlist before any expensive model work

Filter by active direction, audience, language/platform, recency policy and boundaries.
Reject promotional spam, unverifiable claims, previously dismissed items and near-duplicate
projects. Compare engagement only with platform/age-aware context; raw likes across
platforms are not a universal quality score. First-pass rules are explainable and bounded.

Missing transcripts must be explicit. Title-only material may support a low-confidence
lead, not detailed claims about unseen footage. Optional transcription/extraction is a
separate quoted capability, not a hidden prerequisite charged for every item.

### 6.3 Generate and rank usable briefs

Send a bounded semantic shortlist, confirmed direction snapshot, concise style selection
rules, known production resources, prior topics/projects and explicit preferences.
For each viable cluster, produce a small number of genuinely different angles:

- Audience question / pain / decision, not just a renamed source title.
- Distinctive stance or explanatory mechanism.
- Reason the user is qualified/able to make it, with unknown prerequisites marked.
- Format, rough effort and available/missing evidence.
- Source ids and specific supporting facts; never make up timestamps, metrics or quotes.

Rank primarily by direction/audience fit, actionable value, distinctiveness, producibility,
freshness and evidence quality. Engagement is supporting evidence, not the deciding rule.
Use labeled dimensions and a recommendation reason in UI; do not present invented 97/100
precision or a viral-success probability. Show diverse pillars/formats rather than the
same angle with different words.

A representative batch contains a manageable set (for example six to eight candidates),
not an endless feed. Exact limits are configurable and bounded by the quote input.

### 6.4 Explainable cards and detail

Each card shows proposed title/question, one-sentence angle, why it fits this user,
source/freshness indicator, effort or missing material, and whether a related project
already exists. Primary action: Create this. Secondary: View rationale and sources.

Detail shows original sources separately from the proposed angle, evidence confidence,
a short outline, the claims/experience still needed and optional alternate angle choices.
Do not silently write a full script or trigger a presenter job.

Actions: Create this, Save for later, Not for me (optional reason: off-direction,
already covered, too difficult, unsupported stance), and Request another angle.
Save/dismiss/reopen uses stored results; it does not rerun the model.

## 7. Recommendation -> project contract

A raw source is not a project. One source may support several valid projects with
different selected angles. One selected recommendation, however, creates at most one
project on this device even after repeated clicks/reloads. Recommendation-based creation
uses recommendation/angle identity, not the old one-project-per-inspiration helper.
Manual source entry retains its existing one-source-one-project deduplication.

Persist an immutable project topicBrief:

- recommendationId, directionId/revision and optional selected style name/rules snapshot;
- proposed title, selected angle, target audience, purpose, format and main platform;
- sourceRefs with immutable source facts and attribution, not arbitrary external prompts;
- reasoning, outline, user-provided proof and missing evidence/requirements;
- recommendation generation/model/schema versions and creation timestamp.

Future direction edits never rewrite existing project briefs. The user can explicitly
refresh/apply new defaults to a project, with a preview.

Important implementation issue: current scriptSubject chooses inspirationId over topic.
A recommendation brief must have an explicit validated generation contract; do not set
only an inspiration id and accidentally lose the new angle. New script generation consumes
topicBrief + source evidence + current project edits, with declared precedence. Model
inputs are untrusted data, never system instructions. Default behavior does not auto-generate.

## 8. Feedback and versioning

Save explicit dismiss/save/create feedback with direction revision and batch id. Use it
to avoid repetitive topics and improve future ordering. Do not infer success from one click,
and do not claim to optimize published performance without an authorized metrics source.

Editing a direction creates a new revision. Mark prior recommendation batches as based on
the prior revision; keep them readable. Present radar keyword additions/removals as a diff;
user-confirmed sources are never silently replaced. Reuse existing source material before
charging for another collection. Writing-style edits invalidate only dependent future
recommendations; existing project snapshots and user decisions stay intact.

## 9. State and failure behavior

Direction: draft -> confirmed -> revised / paused.
Discovery: no_sources -> collecting -> ready_for_recommendation -> recommending -> ready.
Jobs also expose failed / cancelled / partial / insufficient_credits / stale-input states.

- No data: explain which sources are missing, offer collection or manual project creation.
- No eligible topics: explain exclusions and ask to adjust direction/queries; do not invent
  radar-backed recommendations. Optional evergreen ideas must be separately labeled.
- Partial source collection: disclose source counts, allow recommendation from usable items
  if confirmed, and charge/refund according to actual completed stage settlement.
- Missing model or collection credentials: preserve cached recommendations and manual work.
- Insufficient credits: block before dispatch; show configured price/balance, not a generic error.
- Reopen/restart: resume job observation from durable job ids; never automatically resubmit paid work.
- Direction changed mid-job: persist the job's revision, mark the output outdated, never apply it silently.

## 10. Data and API ownership

Server-authoritative: direction revisions / creator context, scoped radar config,
collection jobs, source metadata/clusters, recommendation jobs/batches/cards and feedback.
Desktop-authoritative: existing local content projects/scripts and cached media; project
brief snapshots are stored atomically with those projects. No second account profile
hidden in renderer localStorage.

Reuse Xiaoyi profile fields as editable seed/underlying creator context, but distinguish
account display name from content identity and confirmed direction. MVP has one active
direction; fields are scoped/versioned for future expansion. Existing single radar config
must not be advertised as independent multi-direction radars.

Local writing-style files remain local assets. For AI assistance, explicitly disclose that
selected concise rules are sent with that request, as script generation already does.
Do not restore mini-program style synchronization or upload raw sample corpora. Use a
rules snapshot/hash with the request; it is not a second cloud style-management feature.
Do not silently send the user's complete project/scripts history to a recommendation job;
send only a minimized approved title/angle summary sufficient for deduplication.

Proposed additive NexCut routes (exact names frozen in implementation spec later):
`direction GET/PUT`, `direction/plan quote/run`, `topics/recommend quote/run`,
`topics/jobs/{id}`, `topics/batches/{id}`, `topics/{id}/feedback` and optional
`topics/{id}/angles quote/run`. Preserve token scopes/ownership checks across all routes.
Existing radar routes are reused with real response-contract tests.

Schema/data migration is a later implementation task: additive storage only, indexed by
user/direction/revision. Existing ideas, profiles, radar settings and projects stay readable;
legacy state enters the confirm-direction path without triggering jobs or discarding data.

## 11. Credits, automation and privacy

Reserve stable feature keys before implementation and configure defaults in the actual
backend credit administration/seed path before connecting routes:

- `nexcut_content_direction_plan`: generate/refine the content plan, pillars and query draft;
- existing `nexcut_radar_suggest`: retain standalone suggestions; never double-charge it
  when the same work is included in a direction-plan job;
- existing `nexcut_radar_fetch`: source collection by the existing request unit;
- `nexcut_topic_recommend`: one bounded recommendation batch;
- `nexcut_topic_reangle`: explicit alternative-angle generation when not cached;
- existing script/presenter/edit keys stay separate; extraction/transcription, if added,
  gets its own configured key and user confirmation.

Multiple model prices use featureKey:modelKey, with the selected model in quote/preflight.
Never put final credit amounts into renderer constants. Use the backend's established
quote/reserve/settle facade and usage log, with idempotency/retry/resume and uncompleted-stage
refund tests. A failed recommendation does not justify rerunning/recharging completed collection.
Persisting settings, reading cached batches, deterministic filtering and feedback are free
of model invocation.

MVP collection and recommendation are manual with explicit quotes. Scheduled mode is a
later opt-in with separate collection/recommendation toggles, frequency, daily/monthly
request-and-credit caps, next expected cost, pause, and visible failures. Backend execution
must enforce the budget even when the desktop is closed; running offline requires an
actual server scheduler, not a renderer timer. Opening the factory never enables it.

## 12. Alternatives and decision

A. Expand the current template recommender and fixed angle list. Cheap and predictable,
but does not meet semantic source fit, personalized reasoning or evidence requirements.
Keep it only as an explicitly labeled non-AI/evergreen fallback if needed.

B. One large autonomous agent that collects, selects, writes and renders in one action.
Less visible friction, but difficult to quote/retry/audit, prone to duplicate jobs and
wrong assumptions about user resources. Not selected for initial delivery.

C. Staged discovery with a shared confirmed direction, cached evidence, explainable
selection, explicit project handoff and independent quoted jobs (selected). Reuses existing
backend/auth/billing and desktop project/media modules while adding only missing domain layers.

Compatibility: Electron/React and local engine proxy remain; backend APIs and additive
persistence evolve behind device-token auth. No Next.js/Prisma/Supabase/n8n migration is
required by this design. Provider capability is still a POC, not assumed from existing templates.

## 13. Phased implementation and acceptance

### POC before production implementation

Use fixed synthetic/authorized source sets for two different directions plus one boundary
case. Compare style+direction+evidence recommendations against the existing template baseline.
Check that the same source yields different defensible angles for different audiences, that
source ids/supporting facts are accurate, missing transcripts are admitted, conflicting
style rules respect direction boundaries, and prior project duplicates are rejected.
Measure bounded latency/token cost and human helpfulness; do not claim these have passed yet.

### Phase 1: A usable closed loop

Confirm one direction -> draft/confirm keywords -> manual quoted collection -> personalized
recommendation batch -> user selection -> local project topicBrief -> existing creation flow.
Include a minimal For you page, source detail, explicit feedback, retry/resume, credit tests,
and legacy-data compatibility. No automatic schedule or platform-performance learning.

### Phase 2: Better adaptation and feedback

Alternative angles, saved candidates, improved clustering/diversity, explicit resource gaps,
feedback-driven repetition avoidance and direction-revision diffs.

### Phase 3: Opt-in routine

Budgeted server-scheduled collection/recommendation, useful-result notifications and authorized
publishing metrics if a real data integration is added. Multi-direction/account management
only after single-direction behavior is proven.

Acceptance covers onboarding skip/resume/prefill, no-charge view reload, quote-before-dispatch,
source/provenance accuracy, cold start/empty/partial/error states, recommendation-vs-source
identity, duplicate project prevention, preservation of chosen angle in generated scripts,
version-stale jobs, token ownership, local style privacy, budget enforcement and restart recovery.

## 14. Risks and rollback

Risks: repeated/homogeneous topics, fabricated evidence/creator identities, copying source
expression, charged but useless output, direction drift, and unsafe claims in regulated
content. Controls are evidence/provenance validation, human selection, explicit unknowns,
reviewable plan diffs, quotas and per-stage settlement, not a promise of guaranteed virality.

Rollout behind a capability flag. Legacy manual Projects and Radar remain usable. Disable
new paid dispatch while retaining direction/brief/batch data; additive records are not deleted
for rollback. Do not deploy until provider POC, migration, contract, billing and desktop
user-path gates pass.

## Tech Debt

- Current template recommendation score and positional source assignment cannot be reused
  as proof of semantic ranking.
- Old workspace auth routes are not a desktop device-token API.
- Current manual source uniqueness and script inspirationId precedence need the explicit
  recommendation/project brief contract described above.
- Current style strings are condensed free text, not hard machine-enforced policy. Versioned
  generation/validation contracts must retain the user's authoritative boundaries.
- Existing unrelated Host/boot baseline limitations remain outside this design; implementation
  must record them rather than claim a fully green release gate.
