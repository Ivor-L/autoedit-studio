# Windows internal.11 delivery

## Outcome

Actual Windows x64 setup and ZIP are built, natively qualified and retrieved
privately. This supersedes the earlier missing-kit/preparation-only status.
Desktop executable candidate: `502197b4f389db5db9fd9be1166b75fde669a16c`.
Private engine: `6f1cd78688cfc5857cb664e7c44f54f74bb20f45`.
Native run: https://github.com/Ivor-L/autoedit-studio/actions/runs/46933452498
completed **successfully** on windows-2025. No public installer/Actions artifact,
Release, updater feed or version tag was created. This is internal testing only.

## Local artifacts

Retained under the release worktree's ignored
`apps/desktop/release/internal.11/windows-x64/` directory:

| File | Bytes | SHA256 |
| --- | ---: | --- |
| `NexCut-Setup-0.23.1-internal.11-x64.exe` | 563117280 | `166726d090b625369a0034ff13e8f6afa8d015e4b7704c6481da5fed79867844` |
| `NexCut-0.23.1-internal.11-win-x64.zip` | 1897753387 | `2f9c292e424176d4181c26498832cf3cf30ceb5b4a08544283017aec8eee9085` |

Siblings `SHA256SUMS.txt` (LF/UTF-8) and `INTERNAL-TEST.txt` contain verification
and distribution instructions. The setup has no Authenticode certificate table;
no signing, SmartScreen trust or commercial redistribution claim is made.
The ZIP is deliberately fast-compressed for internal qualification.

## Verified behavior

- Producer: 19 host-independent tests; transfer/packaging: 20 checks passed.
  Archive extraction: 11 checks passed; detail user-path regression: 39 passed.
- Direct Biome/style lint, desktop TypeScript, internal Vite build and release
  version gate passed locally. Full private engine regression passed 415 tests
  and 332 subtests, with nine explicit environment/optional skips.
- All 35 public native/model/license/wheel inputs were checked against fixed
  size/SHA locks. Engine code input was reviewed and authenticated-encrypted.
  Final native staging verified 10,894 resources and all native x64 payloads.
- Portable Python 3.11.9 with OCR models, actual MODNet inference, MediaInfo DLL,
  FFmpeg encode/decode, Node 24.20.0, Hypit and sandboxed Chromium CDP rendering
  passed. Required app-local Microsoft runtime DLL signatures were verified.
- Engine starts offline with a separate data root, exposes matching health
  identity/root/PID, and performs capability-owned graceful shutdown.
- Fresh MSVC Host and Electron app built. Unpacked, ZIP-extracted and silently
  installed apps each passed actual sandbox bridge, app/Host internal.11 version,
  protocol 11, idempotent unknown-project removal and local engine-health IPC.
  Automatic updates are disabled; renderer console is clean.
- Retrieved result passed AES-GCM authentication; both local installer SHA256
  values match native evidence. ZIP CRC and every engine resource digest were
  independently checked locally; app/Host/Python/Node/FFmpeg/Chromium are x64 PE.

## Root causes corrected

Native qualification exposed real issues rather than unavailable dependencies:
Unix-only material locks, privileged render symlinks, Windows URL separators and
UTF-8 pipe decoding; interpreter architecture discovery relied on an environment
variable deliberately stripped by the supervisor. Private engine fixes preserve
root/admission/billing/recording contracts and use build-platform identity.

Build tooling needed Windows file URLs, literal hostile ZIP test names, actual
CDP browser execution, cold-import/cache preparation, app-local MSVC closure,
removal of upstream build-only tsconfig paths, explicit workspace build order,
canonical NSIS target and bounded parent wait. Stream ZIP64 replaced large-file
PowerShell archive buffering. No sandbox, digest or native gate was disabled.

## Privacy and cleanup

Temporary input/result objects used private ACL, expiring single-object signed
URLs and AES-256-GCM. OSS account credentials stayed server-side. Private logs
were encrypted, not published. Successful run has zero Actions artifacts.
After local checksum verification, remote objects, server/container input files
and the one-time environment secret were deleted. The branch restriction remains;
no permanent account credential was installed. Owned local build/download and
transfer intermediates were cleaned; final setup/ZIP and bounded evidence remain.

## Boundaries

- No paid provider requests, production task replay, migration or deployment.
  Existing user applications, engine instances and profiles were not replaced.
- Authenticated paid flows, old-profile upgrades, full synthetic editing/render/
  Jianying draft export and ordinary-user SmartScreen behavior were not tested.
  There is no separate portable EXE in this delivery; the ZIP is the non-installer
  option. Earlier preparation references to portable remain future coverage.
- This Windows-only compatibility candidate has newer engine fixes than the
  previously qualified Mac archive. Both retain internal.11 product behavior.
- PR 22 remains open; native packaging success is not a claim that the repository's
  entire Linux/UI test matrix passed or permission to bypass merge gates.
