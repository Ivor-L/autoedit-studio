# Cloud ASR standalone artifact contract (v2)

This is a build-input contract, not evidence that an installer has been built or
qualified. Legacy local-model bundle v1 remains supported unchanged. Cloud v2
requires no Whisper weights, MLX, faster-whisper, model cache, pip/npm install,
Xcode or browser download on the user's machine. Transcription itself is a paid
network service; offline qualification covers the local runtime only.

## Exact manifests

The native artifact supplied to `--runtime` contains **runtime.json** with exactly:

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

All six file paths are relative to the runtime artifact root. Chromium is
mandatory for this full editing package (not optional); a cloud-ASR-only program
could omit it, but this installer promises rendering. Paths must be nonempty,
regular materialized files, with no absolute paths, traversal, Windows drive
prefixes, aliases, symlinks or external developer paths. The five native files
must match platform/architecture and be executable. Hypit must be a JS CLI,
invoked as `[bundled-node, bundled-hypit-js, ...args]`; its shebang is not used.
Node must support the packaged Hypit/tsx/node:sqlite distribution. The @lab/scenes
manifest requirement is derived from the validated Hypit node_modules directory,
so nested Node payload layouts remain relocatable.

`resources/nexcut-engine/bundle.json` is generated with exactly the same ten keys,
but all six paths gain `runtime/`, plus:

- `licenses`: the exact seven relative paths `licenses/ASR.txt`, `PYTHON.txt`,
  `FFMPEG.txt`, `NODE.txt`, `HYPIT.txt`, `CHROMIUM.txt`, `RESOURCES.txt` (each with
  the `licenses/` prefix).
- `files`: sorted records `{ "path": "relative/file", "bytes": 123,
  "sha256": "64 lowercase hex characters" }`. Inventory covers **every** file
  except `bundle.json` itself, including runtime/runtime.json and all notices.
  Extra file/record keys, duplicates, unknown files, digest/size mismatches and
  links fail qualification. Native Mach-O/ELF/PE headers are checked before smoke.

v1 still uses `version:1`, platform-selected `mlx-whisper`/`faster-whisper`,
python/ffmpeg/ffprobe, files inventory and its original model/license rules.

## Required input layout

```text
reviewed-engine-release/             # build_release.py output, never a user root
  tools/                            # CURRENT task-worktree runtime modules
    bin/{ocr,person_matte,jy_open_draft} # precompiled native Swift helpers on macOS
  packages/lab-scenes/               # CURRENT task-worktree component sources
  package.json, package-lock.json, hypit.runtime.json, requirements/
  styles/default.json, ...           # official only, private/director rules stripped
  assets/fonts/                     # every style font + SourceHanSerifSC-Bold.otf
  assets/{bgm,sfx}/                  # reviewed licensed built-ins only
  library/                          # build_release.py LIBRARY_KEEP + empty effects
  models/{yunet,modnet}/             # optional pre-staged vision models, not ASR
  LICENSE and/or licenses/           # original resource/model/license tree
portable-native-runtime/
  runtime.json
  python/                           # relocatable CPython stdlib + shared libs + deps
  bin/{ffmpeg,ffprobe}               # no Homebrew/system executable wrappers
  chromium/                         # complete native Chromium payload and notices
  node/bin/node                     # native Node executable
  node/node_modules/                # complete Hypit distribution + dependencies
    @hypit/hypit/bin/hypit.mjs
    @lab/scenes/                     # materialized CURRENT packages/lab-scenes
    katex/, tsx/, ...                # normal package resolution, no .bin shims
reviewed-notices/
  ASR.txt, PYTHON.txt, FFMPEG.txt, NODE.txt, HYPIT.txt, CHROMIUM.txt, RESOURCES.txt
  ...                               # original full dependency/resource license tree
```

`ASR.txt` must truthfully identify the **Qwen cloud service**, applicable service
terms/privacy/network/credit requirements, and that no Qwen/Whisper model weights
are distributed. Do not invent an open-source model license or substitute a
placeholder for original third-party licenses. The stager validates presence,
not legal sufficiency; the assembler must review exact component versions,
redistribution obligations, codec licensing and font/media rights.

Offline Python probe imports PIL.Image, cv2, pyJianYingDraft, pymediainfo,
imageio and fontTools.subset; include their actual transitive/native dependencies
(including numpy where those tools need it). There is no ASR-specific numpy/MLX
requirement. Package libmediainfo and all other non-system libraries relocatably.
macOS staging rejects non-system absolute dylib/RPATH references using otool;
only /usr/lib and /System/Library are allowed as external native dependencies.

The assembler may materialize trusted **internal** input links before staging,
but must reject escapes; the stager itself rejects all symlinks, including npm
.bin links and Chromium framework links. Do not dereference arbitrary developer
links, copy whole venvs/caches or include profiles, auth, personal presets/media.
The engine stager copies only the release top-level whitelist, not productions,
references, uploads, .git or node_modules from the engine checkout.

## Installed roots and environment

Main resolves only signed installation resources, or the existing explicit
Main-owned local engine configuration. Nothing is accepted from a renderer health
reply as executable authority. Bundled code/resources stay immutable. The mutable
root is `<desktop-data>/nexcut-engine`, outside installation; root overlap and
resource-directory symlinks are rejected. Existing explicit local configuration
and a running legacy engine are not migrated or restarted by this change.

Main's environment is allowlisted and sets:

- `AUTOEDIT_ROOT`: canonical mutable root; `AUTOEDIT_PY` and
  `AUTOEDIT_ASR_PYTHON`: installed Python (also used for Jianying, not `.venv-*`).
- `AUTOEDIT_BUNDLED_RUNTIME=1`, `AUTOEDIT_BUNDLED_BACKEND=qwen-cloud`,
  `AUTOEDIT_ASR_BACKEND=cloud` (legacy v1 selects `local`).
- `AUTOEDIT_RUNTIME_MANIFEST`: absolute `<code-root>/runtime/runtime.json`.
- `AUTOEDIT_FFMPEG`, `AUTOEDIT_FFPROBE`, `AUTOEDIT_NODE`, `AUTOEDIT_HYPIT`,
  `AUTOEDIT_CHROMIUM`: absolute validated installation files.
- `PATH`: bundled Python/media/Node directories, then OS base utilities
  `/usr/bin:/bin:/usr/sbin:/sbin` (Windows uses SystemRoot). No developer PATH.
- offline HF hints and bytecode suppression; Main starts packaged Python with
  `-I -B`. No provider keys, Python/Node injection variables or proxy overrides.

Cloud child environment allowlists must preserve the backend/manifest identity.
Engine runtime_paths independently validates the fixed loaded-code-root manifest,
not arbitrary executable env values. No model variable is supplied for cloud v2.

On first import planlib initializes only **absent reviewed built-ins** into the
mutable root using complete-file, no-overwrite publication. This compatibility
choice preserves canonical `assets/fonts/...`, `packages/...`, `library/...` and
styles references across existing tools, HTTP files and SVML; existing user files
are never overwritten and user media is never copied. No tools/executable-runtime/node_modules
are seeded into user data. Built-ins absent after an upgrade are added; existing
user-customized copies remain unchanged.

Hypit public provider config was inspected in installed 0.3.2 sources:
`provider-html-local/dist/activation.js` accepts `chromePath`, `nodePath`,
`ffmpegPath`, `ffprobePath`; media-local accepts the media paths. Engine writes a
private generated `<mutable>/.nexcut-runtime/hypit.runtime.json` using those exact
absolute package paths, and passes `--runtime` explicitly for builds/programs.
It contains no credentials or Whisper endpoint. Explicit chromePath disables the
managed-browser download path. Capture commands receive `--browser` explicitly.
Compiled Swift helpers are mandatory in bundled mode; source mtime never triggers
compilation or writes inside the installed app. Development fallback is retained.

## Parent assembly and acceptance commands

Use new absolute outputs; neither build_release nor stager deletes existing data.
Run on the matching native platform/architecture. No dependency installation is
performed by these commands:

```sh
# From the ENGINE task worktree; source remains current even with resource override.
/path/to/python3.12 tools/build_release.py /new/reviewed-engine-release \
  --backend qwen-cloud --no-minify --resource-root /reviewed/builtins
# Add precompiled tools/bin helpers to that release, if absent in current code.
# Materialize release @lab/scenes beside the declared Hypit node_modules package.
# From the DESKTOP task worktree:
node scripts/stage-nexcut-engine.mjs --engine /new/reviewed-engine-release \
  --runtime /portable-native-runtime --licenses /reviewed-notices \
  --output /new/staging/nexcut-engine
node --input-type=module -e 'import {verifyBundle} from "./scripts/check-nexcut-engine-bundle.mjs"; await verifyBundle(process.argv[1], "darwin", "arm64")' \
  /new/staging/nexcut-engine
# Parent places the qualified tree in apps/desktop/resources/nexcut-engine,
# then runs its isolated installer build. Never run against the live profile.
```

`--model` is only for v1. No cloud model argument or MODEL.txt is required.
Staging hashes before/after offline Python imports, media/Node/Chromium version
checks, and package-Node Hypit CLI load. Parent must still relocate the actual app
to a spaced path, clean HOME/PATH, test engine startup, synthetic render and
Jianying export. Account/provider calls require separate authorized validation.
Nested code-signing changes native bytes: keep/recompute the strict final
inventory after nested signing and before sealing the outer app; never interpret
pre-sign hashes as final artifact evidence.

Rollback: retain old package/code and existing explicit engine config; never
remove mutable roots, overwrite user files or replay paid tasks. This contract
does not change updater feeds, provider/model selections, UI or running services.

## Actual native qualification

See [native runtime acceptance](20261128-native-runtime-acceptance.md) for the
10,487-file read-only spaced-path package, real caption/overlay render, Jianying
export, kernel offline fence, original resource substitutions and remaining
personal/internal redistribution boundary. This does not replace final outer
Electron/installer qualification.
