# Same-input seven-preset real acceptance

## Scope and execution

One owner-supplied70.433s portrait source, all seven installed presets, actual
DeepSeek V4.1 Flash, full rough cut, AI materials, automatic opening/music and
both video/Jianying outputs. User explicitly removed the original200-credit cap.
No original file changes; no paid retries after terminal acceptance. Not an
exhaustive execution of every effect in each preset.

Initial seven jobs shared one Qwen operation. Native zero-duration suffix output
was rejected/refunded. The bounded backend fix (PR NexSkill16) passed218 offline
checks and the complete real private receipt; exact-end suffix merge preserves
true timestamps/text. First failed jobs and refund remain intact. An explicit
metadata-only remux retry preserves identical compressed audio/video stream
SHA256 and creates a new input identity without altering the failed operation.
Second-round seven jobs completed through the normal installed engine pipeline.

## Results

All7 videos and7 Jianying drafts completed. Videos are1080x1920/30fps and68.366667s.
All fully decode with audio/video, output-quality/caption timing gates pass, and
all7 draft references exist. No full human audiovisual playback or Jianying GUI
editing/playback is claimed. Visual checks use actual output contact sheets at
six-second intervals and targeted numeric frames, not only plans or synthetic
component tests. Timing coverage is not proof of visible caption readability.

Second-round batch4217.413s (70m17s), including queueing; excludes initial failure
investigation/fix/deployment. Single render/export slot, up to3 local jobs and2
cloud directors. End-to-end figures below are not isolated cold-run benchmarks.
Render/export time is derived from job timings minus the prior job's release of
the single slot; handoff overhead has millisecond-scale uncertainty. Planning
includes cloud queue and material preparation. Per-job credits exclude sharedASR2.

| Preset | End-to-end | Render + draft, excluding slot wait | Credits | Sampled visual result |
|---|---:|---:|---:|---|
| ai | 09:58 | 04:41 | 166 | Defect: symbolic icon IDs shown as text |
| aiexplain | 21:25 | 11:47 | 283 | Defect: multiplicative callout gains percent suffix |
| default | 32:00 | 10:36 | 237 | Sampled pass; final rate3.5% verified |
| kepu | 40:43 | 08:42 | 38 | Sampled pass; final rate3.5% verified |
| mg | 51:40 | 10:57 | 145 | Defects: NaN quantity and face-covering Tip |
| serif | 60:42 | 09:02 | 228 | Defects: clipped one-line captions and numeric overlap |
| store | 69:57 | 09:15 | 172 | Sampled pass; finance input does not qualify storefront matching |

Final actual settled consumption1271 credits: per-preset1269 plus sharedQwen2;
no pending reservation or missing known call. Initial failedASR refunded/net0.
Costs are exact task-owned local call IDs + cloud plan run IDs + image receipts
+ ASR settlement, not global account balance. Current app task cards omit cloud
director/ASR; that display defect is reported, not counted as an extra charge.

## Concrete findings retained, not silently fixed in test outputs

- IconFlow receives house/money_bag and renders those identifiers instead of icons.
- Chart rate series0.5..3.5 with callout x7 and unit percent displays x7percent;
  multiplicative factor must not carry the measurement unit.
- IsoCount receives lexical value meaning tens of thousands and renders NaN;
  Tip card covers the face in a sampled frame. Existing technical checks miss it.
- Serif's max-one-line long captions clip horizontally and overlap centered
  number emphasis. Temporal coverage passes despite visible layout failure.
- Numeric intermediate frames1.0/1.4/3.4 and storefront ??? are not terminal-data
  defects: targeted frames verify final3.5%. Storefront final40.1/40.5s verified.
- Store preset used AI materials on financial narration, not real shop footage;
  no claim about mine-material storefront selection or commercial suitability.

## Evidence and remaining boundary

Ignored deliverables under apps/desktop/release/preset-test-20261128 include
index.html, seven namedMP4s/contact sheets, owner-facing report, billing.json,
timing-comparison.json, media-verification.json, draft-verification.json and
visual-findings.json. Source video/account/receipt URLs and customer content are
not committed. Raw failure/provider receipt stays server-private.

Installed app remains healthy/signed; engine has7 done and7 retained failed jobs,
no active test work. Original app/data backups retained. No public release/tag,
automatic main merge or extra paid visual-repair run. Desktop PR14 remote checks
are not green: trusted-extension Linux browser screenshot timed out; long JS
suite was canceled after timed-out browser scenarios. Local192 focused +22 user
paths passed; Rust/Windows/docs/base remote gates passed. Do not treat draft as
merge-ready. The open visual/cost-display findings are follow-up work, not hidden
successes.
