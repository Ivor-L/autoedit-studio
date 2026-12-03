# Vendored dbskill

`skills/dbskill/` holds seven skills and the license from the upstream `dbskill`
repository by dontbesilent, copied byte for byte. Nothing in that directory is
modified. NexCut-specific routing (which skill to use for a spoken script, in
what order, and the boundaries in NexCut) lives only in
`skills/nexcut-script-review.md`, so an upstream update replaces
`skills/dbskill/` without touching NexCut code.

## Source and license

| Field | Value |
| --- | --- |
| Upstream repository | https://github.com/dontbesilent2025/dbskill |
| Vendored commit | `be415227f2e6d67b62439e01a87e628da48a3796` (2026-11-27, v3.9.1) |
| Public license at that commit | dbskill 版权与使用条款, effective 2026-11-02 (`skills/dbskill/LICENSE`, kept as received). Without written permission it forbids redistribution and packaging into products (§4.1–4.3). |
| Distribution basis in NexCut | The NexCut publisher holds a dbskill membership and confirmed on 2026-11-30 that it authorizes this use. The membership terms and receipt are kept by the publisher, not in this repository. |
| Attribution | Keep `skills/dbskill/LICENSE` and every author/copyright line inside the skill files (§4.5 forbids removing them). |
| Manifest `license` | `LicenseRef-dbskill-Member` |

Before a release that distributes this plugin, confirm that the membership
covers shipping these skills inside NexCut to end users. If it does not, remove
this plugin from `resources/plugins/` rather than shipping it.

## Selection

Included because they serve spoken short-video scripts: `dbs-title-cover-intro`,
`dbs-script-flow`, `dbs-ai-check`, `dbs-speak-human`, `dbs-content`,
`dbs-resonate`, `dbs-content-value`. Each is self-contained (no files outside its
own folder).

Deliberately excluded: `dbs-content-risk-check`. Upstream §6.2 lists contributor
content in it that remains under CC BY-NC 4.0 until those contributors agree to
the new terms, which a membership from the author does not cover.

## Updating

1. Download the new upstream commit into an empty scratch directory.
2. Replace `skills/dbskill/` with the same skill folders and `LICENSE`.
3. Update the commit above and regenerate the checksum table below
   (`shasum -a 256` of every file under `skills/dbskill/`).
4. Run `node --test test/bundled-dbskill.test.mjs`.

## Vendored files

| File | SHA-256 |
| --- | --- |
| `LICENSE` | `bcb7cc04af10a17b839763b9de28a8d0ae6288d3d1d6b75cfeeed86a03099430` |
| `dbs-ai-check/SKILL.md` | `fe940ff7ef2aca47f8e59beb9b8915cc2265628e02c0bfe54909ef6322173f56` |
| `dbs-ai-check/agents/openai.yaml` | `9fa139e2b79cc45c638321fef88930ec2544c48bbb42163e7fa69642ca37095d` |
| `dbs-content-value/SKILL.md` | `e9767156c0df9a9a6ad873901917aab17de0b4289ca55d6e3e5461efc9d11e0f` |
| `dbs-content-value/agents/openai.yaml` | `0f0e70a26813882376879921fde5d067c3080c072c647f5e4a60a050e910be51` |
| `dbs-content-value/references/diagnostic-model.md` | `5643382d92d1d7d0d23ebaf7098cba3bc6939afdbb251d16362016d2140d0d9f` |
| `dbs-content/SKILL.md` | `e21b325390e6d1f662992b8b2d7465fef50b383023eb8accf4c47eea3e66cdef` |
| `dbs-content/agents/openai.yaml` | `a99b0f0ff72049ef34a101ff71d896cc507b9c2c4a27b62314355eb0181b9fe0` |
| `dbs-resonate/SKILL.md` | `46d8c9f72d2c6a37fe3d4f19fd48e3e3674f5b3082194ca3d4a37370400ddf09` |
| `dbs-resonate/agents/openai.yaml` | `b54b7e75d752510ebfe0eb6b3f1c1c48cbf5a810b982d6bd308b837c95708c8c` |
| `dbs-script-flow/SKILL.md` | `3cb50c6ec62844637fbd3344232b0ddf675c5d474ef0bff375812b2fa1c8677f` |
| `dbs-script-flow/agents/openai.yaml` | `c0a56236876a8ae9038a498d663c9a18d3de6ca97901e9fe308abdc30a82412d` |
| `dbs-speak-human/SKILL.md` | `2f106c6c9a9fdb462142cf91a1422f9efa07f9ce58f613a472424053e06c7be2` |
| `dbs-speak-human/agents/openai.yaml` | `b71ca494f135c983195013289fdf9013c81376a5089bf72ed7e2849a730208d3` |
| `dbs-speak-human/references/checklist.md` | `fc4d43bde1a0f8100a167d921b7ce97e022690a3f54b6f99f60c18885625b6ca` |
| `dbs-title-cover-intro/SKILL.md` | `ed44b1701578e3e0d3a8a2a3802ed40467a87d5396622555a631b213caccf414` |
| `dbs-title-cover-intro/agents/openai.yaml` | `f085b252e6728d8a1398bdb41b78a5cd275b7781d5e82784ccd6bb56e1327e12` |
| `dbs-title-cover-intro/references/angle-development.md` | `9d681f07c42b7594dd97dcf871259e4bc3307adc8ccbd4da69845673f757b8b4` |
| `dbs-title-cover-intro/references/angle-discovery-fast.md` | `7d3cb586dbdc8a66de24308a63ab0238e1801d7b1df4e0700454f1ba9d664295` |
| `dbs-title-cover-intro/references/angle-theory-sources.md` | `05b0a74fc1358aa3ae38f014d2907c268ae93cb0066ee8e0e8c20984f32a878b` |
| `dbs-title-cover-intro/references/candidate-selection.md` | `672e837623800edf1ff667ecd8d3e3254926a7adbc2352dae0c16b967bf86c97` |
| `dbs-title-cover-intro/references/cover-title.md` | `fad93e24fe83fd33a967c1198b15873db7511405210ad1b98f30437db672fdc4` |
| `dbs-title-cover-intro/references/material-selection.md` | `50f32a61efb238f16001b606c0479aaf664273753ceeb8d9c60377e9ff478ff0` |
| `dbs-title-cover-intro/references/module-handoff.md` | `4deef900b6306389158508a3e626954eb246631b0ef7efba2fdb47f36a3f48c7` |
| `dbs-title-cover-intro/references/opening-continuity.md` | `7462b6c1f62274af5e6ede1eb2a4ef281e3a970319b67f64118d32252e4544b8` |
| `dbs-title-cover-intro/references/production-state.md` | `8e0d86fd38acfcecd7c3b720264eed04bb233d0c4bc02d384d7166bab3ed7892` |
| `dbs-title-cover-intro/references/promise-check.md` | `5caae885078ca84461cbe988f82f3fa636bdc1d0310eb6c22e3892250e13fb71` |
| `dbs-title-cover-intro/references/title-surfaces.md` | `aef4c131bc3d02eabdce871e5a0f325c2fd208480237bf3b13cef7ea20ece5ea` |
| `dbs-title-cover-intro/references/topic-ladder.md` | `b5a1951e3d11c9608f647c6481793f71100abe0d4e190fd1d1ad1f8db9428980` |
| `dbs-title-cover-intro/references/writing-rules.md` | `e470703b6f590bde6afc14d4bad699d1c6fbd3d17fe181b3768976581f52d35c` |
