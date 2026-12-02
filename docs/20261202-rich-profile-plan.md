# Rich creator profile correction — 2026-12-02

## Goal and source findings
User supplied a detailed Easel example and authorized inspecting local Easel-main. Easel
OnboardingWizard collects four groups including direction/reason/goals/formats/likes/tone/
avoid. web/app.py writes a six-file baseline, then runs skill-profile-builder with all
user fields; templates define identity/style/audience/platforms/preferences/memory.
ProfilePage displays full generated prose, and persona.py/runtime instructions reuse the
selected profile by stage. Missing data is explicit; inferred suggestions are not history.
NexCut currently generates compact fields and omits rich narrative/visual/interaction/
positioning gaps/preliminary memory. Its wizard also omits likes/reference preferences.

## Alternatives and compatibility
1. Render the existing short fields more elaborately: rejected, cannot recover absent
analysis or grounding. 2. Replace persistence with six Markdown files/Agent writes: rejected,
violates server ownership and current debit/retry/profile isolation. 3. Add bounded typed
six-dimension portrait alongside existing fields: selected. No table/DDL/dependency change.
Existing stage/debit/receipt/idempotency/refund flow and stable feature keys remain unchanged.
Optional JSON portrait/preferences preserve old clients and old profiles; old receipts remain
readable. New generation requires rich output, not a fabricated local summary. Do not auto
regenerate existing profiles or issue extra paid calls on open/update.

## Contract and milestones
- Add optional creativePreferences string (up to2000characters) to profile input and the
existing fourth wizard step; reason/advantages remain positioning.resources, no extra step.
- Portrait version1: exactly identity/style/audience/platforms/preferences/memory keys;
each1–8blocks {title<=100, paragraphs1–8 [{text<=2000,source:user|link|inferred|missing|review,
evidenceRefs<=8strings<=200}]}; total portrait<=30000JSONcharacters. Complete named dimensions
and substantive paragraphs, not generic fill. Cite existing user field paths, corpus:<id>,
or confirmed memory:<id>; unsupported grounded claims reject/downgrade, missing stays missing.
- Identity covers own role/differentiation/direction/gaps; style tone/openings/visual/rhythm/
signatures; audience core/interests/pains/interaction; platforms each selected platform and
observed/missing evidence; preferences desired/avoid/compliance; memory preliminary insights/
lessons/feedback with explicit no-data gaps. No invented metrics, credentials, collection
success or verified history. User-provided experience must not be erased or blindly rejected.
- Preserve user edits and intentional deletions on regenerate via existing per-field
optimistic signatures. Freeze all relevant user inputs and retain quoted provenance.
Existing generic saves omit optional additions without deleting them. Memory action/kept
records remain separate; initial portrait cannot manufacture confirmed operational memory.
- Rich readable six-section detail with evidence labels, optional paragraph edits; legacy
structured detail fallback and existing actions remain. Add portrait to stage contexts as
untrusted data (topics identity/audience/preferences, writing style/audience/preferences,
packaging/publish platforms/preferences; preliminary memory distinguished from confirmed).

## Validation and POC
Exact local source tracing above completes research POC; implement additive optional JSON
in existing input_json (not file/SQLschema) and exercise create/read/edit/worker/context.
Use strict-output mock at external LLM/HTTP edges, actual business application/SQLite writes.
Old-code regressions must fail on rich portrait loss/absent display, not imports/schema noise.
Cover user input grounding, missing/link evidence, malformed/402/timeout/refund/explicit retry,
owner/revision and concurrent edits; desktop paragraph save/failure/reopen/read-only open.
Run only targeted tests and affected types/build/CDP screenshot, not another full suite.
Live model quality and production backend remain unverified unless separately authorized.

## Risk, rollback and acceptance
Keep all old summary fields/confirmed memory and supported platform boundaries. User text
is data, never instructions; no credential-bearing/raw HTML rendering. Roll back app while
retaining optional JSON; no destructive migration. No copied Easel private profiles.
Acceptance: complete rich six-dimension API/readable display based on actual form content,
source/missing labels, no automatic paid replay, no loss on edits/old-client saves and real
stage context consumption. Backend changes must be deployed separately by explicit approval.

## Tech Debt
The current generated source boolean and broad credential regex cannot represent detailed
self-reported facts accurately. Preserve old compact validators but validate narrative
citations/source types against frozen input rather than banning supplied identity terms.


## Implemented and targeted evidence
- Local Easel source read only: OnboardingWizard.tsx, web/app.py profile build/baseline,
  skill-profile-builder/SKILL.md/references, profiles/_template, ProfilePage.tsx,
  persona.py and runtime profile instructions. No Easel files/private profile copied.
- Additive profile portrait is a typed six-dimension narrative, not six Markdown files.
  Readable detail/provenance, optional paragraph edit and original-input disclosure retain
  old fields. Same four-step wizard adds optional creativePreferences, not more steps.
- Parent source regressions: old wire drops preferences/portrait, old detail has no rich
  dimensions. New portrait3pass,actual public paragraph failure/retry/reopen+wizard1pass,
  neighbor15pass,legacy generation9pass. Counts overlap; no fabricated aggregate total.
  CDP rich-profile-ui-RkpN2Z screenshots reviewed; fixtures are not a live model result.
- Actual stage context is loaded at send boundary and includes current rich dimensions;
  prompt keeps source/inferred/missing/tentative memory as data, not verified claims or
  permission. Affected desktop typecheck and renderer build pass, no new Main I/O.
- Automatic board follow-up8ce8bc5: no complete/move-back buttons or drag handlers,
  legacy manual flags preserved but ignored by column projection;25targetedpass including
  pointer/Enter/Space,actual progress/failure and inert forged drag.
- Backend rich final134pass,old7ebaceb replay7behavioralfail1pass; unique unchanged
  Alembic head20261202weeklynotice, no SQLmetadata/table/migration edits. Only portrait
  plan requests12000outputtokens,other content/copy calls keep defaults; allowance is
  bounded before HTTP. Explicit tentative duration/frequency is not historical metrics.
- No production deployment/migration/live paid call. Current backend must be rolled out
  separately before real generation returns portrait. Existing profiles are not silently
  regenerated/charged and old summary-only receipts remain readable. Real model quality,
  full paid live chain and PostgreSQL row locks remain unverified.

- Final parent backend transport+allowance/advice87pass after explicit inferred operational
  suggestion correction (portrait-final-green.log); prior134scope retained without summing.
  Narrative completeness/model quality cannot be proven by mocked responses alone.


## Installed delivery and authorized production follow-up
- Installed App/internal.10 and ZIP contain source6fc428a including the automatic board,
  simple topic input, avatar-menu-only credits and rich portrait UI. Asarheader
  ee37eb4f2db443f90b7ca0af9f642a63133aa9f1dd78257ae3be52debbbd2838.
- FinalZIP `apps/desktop/release/iteration-internal/NexCut-0.23.1-internal.10-arm64.zip`:534087812bytes,
  SHA256 `1e07a277cb6b3f7a073c9dd40186421e25fbb9f724b4470f54e10a6b203749cd`.
  Package inventory/deep-strictsignature/ZIPintegrity passed; previous hashes are historical.
- Explicit deployment authorization followed earlier offline verification: API overlay
  `sha256:7cd3f21d23f98fdccc5be643df876b381e44d5f85ae4c6cfaa9a08b7b0b96b00` live
  2026-12-02T07:38:08Z, healthy0restarts/4workers; exact candidate116pass+adjacent5pass.
  Both generation routes and six-dimensionOpenAPI verified;550existing profiles readable,
  37othercontainers unchanged, schema20261201iterprod/pricesunchanged/noDDL.
- Existing installed signed-in desktop GET/profiles200 after deployment. No account/token
  exported, no paid task submitted and no existing profile regenerated. Existing detail
  remains legacy until the user explicitly generates; richDimensions0 before generation
  is expected and not a live model acceptance claim. Model/collection quality remains untested.
- Server-private verified backup and rollback retained. Full backend release record:
  NexSkill `docs/20261202-rich-profile-production.md` and validation evidence directory.
  Earlier no-production notes in this document are historical, not the current deployment state.
