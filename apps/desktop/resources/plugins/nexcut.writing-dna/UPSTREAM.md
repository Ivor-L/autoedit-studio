# Vendored writing-dna-skill

`skills/writing-dna/` holds files from the upstream `writing-dna-skill`
repository, copied byte for byte. Nothing in that directory is modified. The
NexCut-specific behavior (local storage location, sample import, the
`profile.json` sync index) lives only in `skills/nexcut-writing-style.md`, so an
upstream update replaces `skills/writing-dna/` without touching NexCut code.

## Source and license

| Field | Value |
| --- | --- |
| Upstream repository | https://github.com/larashero3-dotcom/writing-dna-skill |
| Vendored commit | `1335568bfd1141fc8447caaa812e6119e2d2fbbf` (2026-11-11, "docs: link Lieflat Works commercial licensing") |
| Public license at that commit | PolyForm Noncommercial 1.0.0 (`skills/writing-dna/LICENSE`, kept as received) |
| Distribution basis in NexCut | Commercial license purchased by the NexCut publisher from Lieflat Works (https://lieflat.work/skills/writing-dna/). The license agreement and receipt are kept by the publisher, not in this repository. |
| Required notice | `Copyright (c) 2026 larashero3-dotcom` (`skills/writing-dna/NOTICE`); keep it with every distributed copy |
| Manifest `license` | `LicenseRef-Lieflat-Writing-DNA-Commercial` |

Before a release that distributes this plugin, confirm that the purchased
license tier covers redistribution inside NexCut to end users. If it does not,
remove this plugin from `resources/plugins/` rather than shipping it under the
noncommercial terms.

## Vendored files

Copied: `SKILL.md`, `LICENSE`, `NOTICE`, `docs/usage-boundaries.md`,
`references/workflow.en.md`, `skills/lieflat-less-ai-tone/SKILL.md`, and the
whole `templates/` tree. These are everything `SKILL.md` and
`lieflat-less-ai-tone/SKILL.md` reference at run time, plus the license, notice,
and usage boundaries.

Not copied (repository-only material, not used at run time): `README.md`,
`README.en.md`, `CONTRIBUTING.md`, `.gitignore`, `agents/openai.yaml`,
`docs/release-checklist.md`, `examples/`.

SHA-256 of each vendored file, relative to `skills/writing-dna/`:

| File | SHA-256 |
| --- | --- |
| `LICENSE` | `c0ea4a896d2c8c394b29f9427589996db826cd501c512279ff0ed3ef48fabbe5` |
| `NOTICE` | `267e09af32411e2328ce8c9c23e36821543a85f88be02810fd1f5d218f64641a` |
| `SKILL.md` | `cbab1c8d85e9428901fb12fba76907cf3c9fa7b9e1ba1074a4d17ce83b076acd` |
| `docs/usage-boundaries.md` | `e0676f60246f5ea82d3b5d73c8296ef4ca626597d112f382032cd2482bb03dc4` |
| `references/workflow.en.md` | `8c13efd81ec070a945faf7d6cc6013ed8bec6af50335d067d6ace7ff47164a14` |
| `skills/lieflat-less-ai-tone/SKILL.md` | `16661f5c97fc856d21d7bd0b33471e7f0ca20fbc13c4d5136ef5288680bea7d1` |
| `templates/author-corpus/README.md` | `2e2321dae2b272fd4ec52ddc7270387032bbab852c7c4bbad281cfd350eeaeb0` |
| `templates/author-corpus/en/README.md` | `5285aebbb953c3db4ccee0ac6185aff5aab772dd1f86c1d4c77a93237aa4cfda` |
| `templates/author-corpus/en/Writing-DNA.md` | `17ec8c6074bf2d53979d8736210357f99797440c80c037e1f1b916e0985e27ff` |
| `templates/author-corpus/en/_meta/example.schema.json` | `8c8c2a0ddcde2fee2ecde4b570148f18bb64f583b381e1d638238330e3c41149` |
| `templates/author-corpus/en/cognitive-framework.md` | `b58638d60dae5cf78ec3a0bd38bba350611cdb1378383fedfd1e848020490141` |
| `templates/author-corpus/en/language-dna.md` | `142d7d8af70af1654ecd1196af836aecef8f09e18c48d1424d675d0668ae9108` |
| `templates/author-corpus/en/raw/.gitkeep` | `01ba4719c80b6fe911b091a7c05124b64eeece964e09c058ef8f9805daca546b` |
| `templates/author-corpus/en/structure-patterns.md` | `a212d4f6f8147092c04d4404d36493a7bb01cc2157689322d24149880c7a8cb2` |
| `templates/author-corpus/en/visual-style-guide.md` | `e2e9d1f3294e17d732452f608f0f051c402c4e6479e629484a25cbb3d38d2b4e` |
| `templates/author-corpus/zh/README.md` | `b954fc1acf4b2263865baa619e75c6f9a1093f1cd3a903f7a8350c06a076cdb5` |
| `templates/author-corpus/zh/Writing-DNA.md` | `b1043c1ca187e5422184d987d15d4d1362dd4216c1f1ea4bf1212bd55bac4cd9` |
| `templates/author-corpus/zh/_meta/example.schema.json` | `61f2989f6a436f12bc7b509ff5d028059ed3e6bf0db527bce4ceb360963ff087` |
| `templates/author-corpus/zh/raw/.gitkeep` | `01ba4719c80b6fe911b091a7c05124b64eeece964e09c058ef8f9805daca546b` |
| `templates/author-corpus/zh/写作视角与认知框架.md` | `88520683916a2efb14f4187514d0886d99042d4ad2cb4c9e03f77fdf10529edf` |
| `templates/author-corpus/zh/文章结构模板.md` | `84eee8b355261ef0cffb54d73d5ef00e14da68b6292c0b7ce10477816f033d16` |
| `templates/author-corpus/zh/视觉风格指南.md` | `7de68631cdb2fe3718e5d0122cdf5e3ffc6953c5e03b9d951fa506e3356eb446` |
| `templates/author-corpus/zh/语言DNA.md` | `20fcd0bb7350ff8cd5260d0fa8b965bf320e577fa62871a3166db24109a85186` |

`apps/desktop/test/bundled-writing-dna.test.mjs` recomputes these checksums,
so an accidental edit to a vendored file fails the test.

## Known upstream behavior

The upstream `SKILL.md` contains a "commercial license" notice that tells the
model to point users at the Lieflat Works pricing page when they say they want
commercial use without a license. It is kept verbatim. Whether NexCut users
are covered by the publisher's license depends on the purchased tier; if they
are, ask Lieflat Works for an approved way to suppress that prompt instead of
editing the vendored file.

## Updating

1. Download the new upstream commit into an empty scratch directory.
2. Replace `skills/writing-dna/` with the same file set listed above.
3. Update the commit, date, license, and checksum rows here and in the test.
4. Re-read `SKILL.md` for changed file names or workflow steps that
   `skills/nexcut-writing-style.md` relies on.
5. Bump `version` in `manifest.json` so `sync_builtin` replaces older installs.
