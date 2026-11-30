# Native cloud-runtime qualification — personal/internal only

## Actual result

Native staging and relocated offline runtime acceptance passed, not just fixtures.
This is **not** an outer Electron/DMG build, Apple notarization, public redistribution
approval or cloud-provider acceptance. No live desktop/profile, existing engine,
paid ASR/director, backend or production endpoint was touched.

Scratch root `S`:
`/Users/Admin/.pi-desktop/scratch/a42bb61c-fa01-4fe5-acfb-4a5ebf75ce93`.

- Reviewed code release: `S/qwen-engine-release-v1` (37 MiB).
- Qualified package: `S/qwen-runtime-qualified-v1` (returned there after relocation).
- Relocated acceptance location:
  `S/Qwen Relocated Native App With Spaces/resources/nexcut-engine`.
- Separate writable test root: `S/qwen offline mutable root`.
- Separate clean HOME: `S/qwen offline clean home`.
- Release source: current engine task worktree, with reviewed resources from
  `S/qwen-reviewed-safe-resources`; no user media or ASR model.

The 10,487-file strict inventory passed SHA-256, size, exact coverage, no symlinks,
platform/architecture and native linkage checks. Runtime resources were made
read-only before actual execution. Rechecking after render, export, OCR, matte and
engine startup found no changed files or installed bytecode/cache writes.

## Exact native layout used

```json
{
  "version": 2,
  "platform": "darwin",
  "arch": "arm64",
  "backend": "qwen-cloud",
  "python": "python/bin/python3.11",
  "ffmpeg": "bin/ffmpeg",
  "ffprobe": "bin/ffprobe",
  "node": "node/bin/node",
  "hypit": "node/node_modules/@hypit/hypit/bin/hypit.mjs",
  "chromium": "chromium/chrome-headless-shell"
}
```

The component package lives at `runtime/node/node_modules/@lab/scenes`, derived
from the validated Hypit node_modules path, not a hardcoded runtime/node_modules.
Python 3.11.16, Node 24.20.0, Hypit 0.3.2, ffmpeg 9 and Chromium 152 were supplied
by the parent; this task installed/downloaded no runtime dependencies.

## Real outputs and evidence

All descendants ran under `sandbox-exec` with outbound network denied except
loopback/Unix sockets required by Hypit's worker and Chromium. An explicit
TEST-NET connection failed with errno 1, proving the kernel fence was active.
PATH contained only package tool directories and OS base tools; HOME had no
account/settings/cache. No Xcode or runtime install command ran.

- `S/qwen-stage-native.log`: successful strict staging, 10,487 files.
- `S/qwen-native-acceptance.json`: four-second 1080x1920 video, video/audio decode,
  exact four-second stream coverage, three caption cues and unchanged inventory.
- `S/qwen-native-render.log`: real packaged Node/Hypit/Chromium build and export.
- Video: `S/qwen offline mutable root/productions/offline-native/out/offline-native-20261128-031556.mp4`.
  SHA-256: `7310d88b4d1af43b31bac5f92293d60270e078c74fdbaf571585ffda1d9cc665`.
- `S/qwen-native-output-frame-ocr.json`: shipped native Vision OCR read the actual
  rendered numeric overlay **42**, label and Chinese caption **数字四十二**.
  Frame: `S/qwen offline mutable root/output-countup-complete.png`.
- Draft: `S/qwen offline mutable root/drafts/Offline Native Acceptance-4/draft_content.json`.
  SHA-256: `f42b5c46bc32c3e78d1287769fdcb4f1a6c807e6b7ef9d4453f5cc29fb96b5a6`.
  Draft has video, native caption/overlay text, one procedural SFX and BGM track;
  all audio assets exist locally and are ordinary audio, not fake cloud effects.
- `S/qwen-native-extra-acceptance.json`: relocated Python/native dependency imports,
  libmediainfo read, OCR, Vision matte, pixels, draft tracks and engine lifecycle.
- Isolated actual engine bound port **51023**, reported ready/protocol 1, then
  exited 0 through its private owner-authorized shutdown. Live port 47321 was not
  accessed. Only the exact acceptance Hypit profile's worker was stopped.

Reproduction scripts and environment records are in scratch:
`run-qwen-native-acceptance.py`, `qwen-native-extra-acceptance.py`,
`qwen-acceptance-environment.json`, `qwen-offline-acceptance.sb`.
They create only synthetic input/transcript data and do not call ASR/director.

## Concrete defects fixed

1. Nested package layout: derive @lab/scenes requirement from validated Hypit path.
2. Private usage prose in current activation metadata caused the existing release
   leak gate to fail. Release assembly strips only summary strings, retaining
   renderer/port behavior; resynced the materialized runtime package from release.
3. Jianying sound catalog referenced unshipped developer-cache MP3s. Cloud package
   uses licensed local same-kind equivalents when absent, with real path/loudness
   and **no cloud effect ID**. Explicit `sfx:false` is now honored by draft export.
4. Empty draft root lacked root_meta_info.json. Registry initializes only when
   absent, preserves existing fields, and does not reset malformed existing data.
5. Jianying child render dispatch also uses `-I -B` to keep installed resources
   immutable. Parent separately owns engine_jobs packaged dispatch.

## Deterministic artifact preparation, validators unchanged

- Nine chromium-bidi generated tsconfig JSON files contained upstream
  `/home/runner/work/...` paths. Converted only those build paths to package-relative
  equivalents. JS/runtime/license content was not changed.
  Evidence: `S/qwen-runtime-build-metadata-sanitization.json`.
- 121 Mach-O libraries/native extensions had absolute self-identifiers
  (LC_ID_DYLIB) from upstream/assembly locations. Changed only identity to
  `@rpath/<actual filename>` and ad-hoc re-signed each; load dependencies unchanged.
  Evidence: `S/qwen-native-identity-relocation.json`.
- Removed two unused upstream build RPATHs in Pillow/OpenCV libjpeg, after checking
  no required load uses those paths. Original dependency licenses retained.
  Evidence: `S/qwen-native-build-rpaths.json`.
- Native architecture/linkage/developer-path/credential/inventory validators were
  not bypassed or weakened. Any later signing requires final inventory refresh.

## Resource/legal boundary and omissions

Internet research is prohibited by this subagent's instructions, so requested
online license verification could not be completed. Available Mixkit fetches
contained cookie-banner text only. No redistribution permission was fabricated.

The internal qualified artifact therefore excludes all Mixkit recordings,
DingTalk font, optional YuNet/MODNet, Fluent raster artwork and unverified preview
media. Six original procedural mood tracks and eight SFX kinds replace recordings;
generator, measurements and dedication are included. Seven official styles use
actual unchanged Adobe Source Han sans/serif fonts. Their embedded Adobe copyright,
explicit SIL OFL 1.1 notices, hashes and full existing OFL terms are retained.
See `S/qwen-resource-review.json`, `S/qwen-redistribution-notices/RESOURCES.txt`
and included `licenses/resources` provenance records.

Consequences: exact DingTalk typography, stock recordings and optional raster-icon
appearances are not preserved. YuNet face localization falls back to existing
OpenCV/default logic; macOS Vision OCR/matte remain available. Parent must review
whether these documented substitutions are acceptable for the internal installer.
Original Hypit modified-Apache license and DISTRIBUTION.txt remain: **no public or
commercial redistribution authorization is claimed**. Public release still needs
rights review; final installer signing/packaging belongs to the parent.

Final bundle.json SHA-256: `f6fc5023de25aee294fe51d684414ca6b2d5415a86fce5371fbd8fd090bc728d`.
Final generated SFX use 800 ms waveforms with finite measured LUFS/peaks; the
strict cloud gate now rejects invalid audio JSON, missing media or non-finite
measurement metadata. Final staged path record: `S/qwen-native-final-paths.json`.
