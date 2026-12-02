# Native NexCut Windows x64 packaging preparation

## Active internal completion (supersedes preparation handoff below)

The manual lane now builds a pinned portable runtime natively rather than
waiting for an external prebuilt kit. It receives reviewed code over
AES-256-GCM-authenticated private transfer, and returns only an encrypted
result to a private expiring single-object PUT capability. There is no public
Actions artifact or Release/feed upload option. Original account credentials
remain server-side. The protected environment only permits the reviewed
release branch; one-time capabilities are deleted after retrieval.

See [execution plan](20261202-windows-internal-build-plan.md). Preparation
contracts below remain relevant to native inputs, but the historical
public-artifact approval/upload instructions are not used by this internal lane.
The package verifier now checks real sandbox bridge/Host/version/disabled-update
and engine-health IPC; the separate upstream empty-provider 800-session stress
probe is not an installer precondition and is not claimed as passing.


## Scope and decisions

This lane is **preparation, not a qualified Windows release**. It does not change
versions, product naming, updater policy, macOS packaging, engine source, or UI.
The release owner must first integrate the hidden Factory/Profiles UI and topic
changes, and set NexCut executable/artifact names in `apps/desktop/package.json`.

Two source-provisioning options were considered:

1. A read-only fine-grained token to the private engine repository, followed by
   native dependency assembly. No such secret is configured; the desktop token
   cannot read another private repository. Never copy the operator's gh token.
2. An explicitly approved, SHA256-pinned, short-lived HTTPS download of a reviewed
   **Windows input kit**, prepared in a private environment. This lane uses this
   option. It does not fetch private Git source or publish source/runtime trees.

The kit approach preserves the existing v2 contract and native-only stager,
avoids downloads/install hooks on customer machines, and separates build-input
access from public redistribution. It requires a privately prepared native kit;
there is deliberately no fallback to the installed darwin/arm64 runtime.

## Current blockers (2026-12-02)

- `gh secret list --repo Ivor-L/autoedit-studio --json name` and the equivalent
  engine query returned `[]`. No approved private kit download is available.
- No native Windows runtime/toolchain is installed on the ARM Mac. Hosted native
  Windows runners are now available; the old account-billing blocker is removed.
- Installed Mac `licenses/DISTRIBUTION.txt` is internal-only; Hypit authorization,
  dependency/codec/resource/model rights, and Windows signing are unresolved.
  Repository visibility is not permission to redistribute the private engine.
- No native Windows installer, engine startup/render/draft acceptance, or
  Developer ID/Authenticode qualification has been completed by this task.

## Input kit contract

Prepare a ZIP in a private, approved environment. No enclosing directory:

```text
windows-kit.json
engine/                         # reviewed build_release.py output, not Git checkout
runtime/runtime.json            # v2, win32/x64, qwen-cloud
runtime/python/python.exe       # portable CPython 3.11, stdlib + native wheels/DLLs
runtime/bin/{ffmpeg,ffprobe}.exe
runtime/node/node.exe            # Node 24+, matching Hypit lockfile
runtime/node/node_modules/      # materialized complete Hypit 0.3.2 distribution
runtime/chromium/.../chrome.exe # full matching Chromium payload
licenses/                       # seven original principal notices + all obligations
```

Paths in `runtime.json` may vary within `runtime/`; retain canonical tool names.
Use the [v2 input contract](20261128-cloud-runtime-contract.md). The runtime's
`@lab/scenes` must exactly match `engine/packages/lab-scenes`. Include real
`rapidocr_onnxruntime` with its packaged OCR models, CPU `onnxruntime`, NumPy,
Pillow, OpenCV, pyJianYingDraft 0.3.1, pymediainfo/libmediainfo, imageio,
fontTools, and every native/transitive dependency. Include reviewed
`engine/models/modnet/model.onnx` and its original license; Windows cannot use
the Mac Vision helpers. Use an explicit tested wheel/version/hash lock in the
private kit producer. No unpinned pip/npm install is performed by this lane.
A copied venv, system Python, setup-python's interpreter, or Mac runtime is not
an acceptable portable input. Python 3.11 embeddable distributions need a
correct relocatable `._pth`/site-packages setup that works under `-I -B`.

`windows-kit.json` has exactly:

```json
{
  "version": 1,
  "platform": "win32",
  "arch": "x64",
  "engineCommit": "27974483c6f22f8c2504855821094fbf69dfefc5",
  "pythonVersion": "3.11.9",
  "nodeVersion": "24.20.0",
  "hypitVersion": "0.3.2"
}
```

Version values above describe the contract/example, not an available Windows
kit. Record the actual pinned versions and committed engine revision. Review
licenses independently: metadata is provenance, not a legal authorization.
The download digest authenticates the entire ZIP against an out-of-band approved
value. The preparer rejects redirects, credentials in the URL, unexpected kit
roots, traversal, aliases, Windows reserved names/streams, links and archive
bombs before extraction. Failure removes only its own new staging directory.

## Workflow setup and exact commands

1. Merge/cherry-pick the packaging scripts and workflow into the intended release
   candidate. Do not dispatch an old branch missing the requested UI changes.
2. Create a protected environment `nexcut-windows-build`, with required reviewers
   and trusted release branch restrictions. Configure these **environment secrets**:
   - `NEXCUT_WINDOWS_KIT_URL`: short-lived approved direct HTTPS URL, no redirect;
     never put it in workflow inputs, a PR, public logs, or the repository.
   - `NEXCUT_WINDOWS_KIT_SHA256`: independently verified lowercase SHA256.
3. Keep `upload_reviewed_installers=false` for the first native qualification.
   The job installs public desktop dependencies from lockfile, downloads the
   private kit into runner temp, stages it natively, checks Python OCR/MODNet/
   DLLs/media and all PE payload architectures, builds the Rust MSVC host and
   Electron/native addons, builds NSIS/ZIP/portable without publication, then
   tests silent NSIS install and portable boot with isolated profiles.
4. The lane does **not** prove a full editing journey. Before customer delivery,
   run isolated engine health/start/stop, synthetic caption + Hypit/Chromium
   render, Jianying draft export and old-profile upgrade acceptance on a clean
   Windows machine with no developer PATH. Use a network-denied test account;
   never configure real provider credentials. Review logs privately. Test
   SmartScreen/signature/installer uninstall behavior separately.
5. Only after source/privacy, licenses, native acceptance and installer review,
   set environment variable `NEXCUT_WINDOWS_PUBLIC_KIT_SHA256` to the approved
   kit digest and dispatch with `upload_reviewed_installers=true`. This uploads
   **only** NexCut EXE/ZIP installers and their blockmaps/updater metadata for
   one day. On a public repository these artifacts are PUBLIC DISTRIBUTION, not
   a private review channel. No Release/feed is created automatically.

After the workflow exists on the default branch, authorized dispatch example:

```sh
gh workflow run nexcut-windows-package.yml --repo Ivor-L/autoedit-studio \
  --ref <reviewed-release-branch> -f upload_reviewed_installers=false
```

Local native Windows assembly (new outputs, absolute paths; no network):

```sh
python scripts/prepare-nexcut-windows-kit.py --archive C:/reviewed/windows-kit.zip \
  --sha256 <approved-sha256> --output C:/scratch/private-inputs
node scripts/assemble-nexcut-windows-engine.mjs \
  --kit C:/scratch/private-inputs \
  --output C:/scratch/nexcut-engine
```

The existing beforePack inventory/digest/native-architecture gate is unchanged.
Offline Python smoke denies socket connections in that probe process; this is
not an OS-wide network fence. Workflow packaging/boot is not an offline network
proof. No credentials/provider settings are inherited by runtime probes.

## Validation and rollback

- Local contract/security tests exercise valid kit extraction, checksum mismatch,
  path traversal, links, Windows collisions, archive limits, manifest validation,
  missing platform models and preservation of existing output. Native execution
  intentionally fails on a foreign host rather than skipping required checks.
- Native evidence remains pending until the workflow can consume an approved kit.
  Public runner artifacts are opt-in and digest-gated. No raw source, build cache,
  runtime input ZIP or diagnostic log is uploaded by this workflow.
- Roll back by removing this manual-only workflow/scripts; keep the existing
  release lane and beforePack checks unchanged. Never delete a user's runtime,
  installed app or mutable engine profile.

## Local preparation evidence

On the darwin/arm64 preparation host: 11 Python extraction/CLI tests and eight
Node contract tests passed, as did JS syntax checks, Python AST checks, workflow
YAML parsing, the existing Biome lint CLI, style-token checks, documentation
links/locales and `git diff --check`. No PowerShell/actionlint or native Windows
runtime was available; YAML parsing is not proof of Windows execution.
`pnpm lint` could not run through pnpm 12's automatic install because shared
`node_modules` is a symlink (the underlying lint CLIs passed). Direct desktop
typecheck was attempted and failed against the primary checkout's stale shared
workspace package output (missing NexCut shared exports/IPC fields); no UI/types
were changed or primary outputs rebuilt by this packaging task. Full application
build/typecheck remains the integrated release candidate owner's gate.

## Windows completion update

Actual Windows x64 setup and ZIP are now natively qualified and privately
retrieved. The earlier missing-kit/preparation-only statement is historical;
see [Windows delivery evidence](20261202-windows-internal-delivery.md) for
exact files/hashes, successful native run, cleanup and remaining coverage limits.
