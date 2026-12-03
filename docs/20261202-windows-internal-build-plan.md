# Windows internal installer completion

## Goal and scope

Produce actual NexCut win32/x64 NSIS, portable EXE and ZIP installers from the
same internal.11 desktop/engine candidate. Internal testing only; no public
installer, private engine source, updater feed or release tag publication.
Preserve all existing user profiles, production jobs and unrelated worktrees.

## Minimal research and decision

1. Cross-package the Mac runtime: rejected. Mach-O, Apple Vision and dylibs do
   not provide Windows PE/OCR/MODNet/media dependencies or native acceptance.
2. Require an externally prepared kit: valid contract, but no kit exists and
   stopping here does not satisfy the requested Windows delivery.
3. Build a pinned portable kit on the native Windows runner: selected. Reuse
   existing strict v2 staging and qualification; add a producer using verified
   public dependency archives and hashed native wheels. Keep private code and
   internal installers in authenticated-encrypted temporary transfer objects.

Public standard GitHub Actions now run. The backend and engine stay private.
Existing OSS credentials remain server-side; the runner receives only expiring
single-object presigned GET/PUT URLs and one-time encryption keys in a restricted
release environment. No raw sources or installers enter public Actions artifacts.
Private build diagnostics are encrypted with the output, not printed publicly.

## Milestones

1. Prove private temporary transfer with existing server SDK and verify an
   unsigned GET cannot read the object. Pin a reviewed engine source archive.
2. Implement/test portable Windows dependency producer, safe authenticated
   transfer and packaged Host/IPC/engine acceptance without an empty-provider
   assumption. Do not weaken digest/native architecture/license gates.
3. Run native workflow, assemble Python/OCR/MODNet/MediaInfo/FFmpeg/Node/Hypit/
   Chromium, compile MSVC Host and build all three installer types. Exercise
   unpacked, silent NSIS install, extracted ZIP and portable boot with isolated
   profiles; synthetic engine/media acceptance must be explicit.
4. Retrieve/decrypt final installers, verify checksums, save locally with the
   Mac delivery, delete temporary remote objects/secrets and own intermediates.
   Commit/push validated source and update the existing PR immediately.

## Risks, rollback and acceptance

Dependency download drift must fail locked hashes. Native imports, OCR and ONNX
inference, actual MediaInfo DLL and synthetic encode/decode must pass before
packaging. A running user engine is never a test target. No provider credentials,
paid requests, recording capture, schema change or ledger repair is authorized.
Installer signing is internal/unsigned unless a genuine Authenticode identity is
available; do not claim SmartScreen trust or commercial redistribution approval.

Rollback is removal of this manual build lane/temporary objects, not user data
or production images. No broad deployment or default branch merge is needed.
Acceptance requires real files, native test evidence, private retrieval and local
checksums; a successful workflow that cannot privately deliver files is incomplete.

## Tech Debt

The old Windows boot verifier copied an upstream empty-provider/temporary-name
probe incompatible with NexCut defaults. Replace that package-level harness with
real sandbox bridge/Host version/update/lifecycle checks, retaining strict native
payload validation. The independent 800-session stress test remains separate.

## Windows completion update

Actual Windows x64 setup and ZIP are now natively qualified and privately
retrieved. The earlier missing-kit/preparation-only statement is historical;
see [Windows delivery evidence](20261202-windows-internal-delivery.md) for
exact files/hashes, successful native run, cleanup and remaining coverage limits.
