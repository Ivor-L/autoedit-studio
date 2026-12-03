"""Build-time only: verify/extract an explicitly approved private Windows kit.

Never logs download URLs or HTTP errors. No redirects, credentials, install hooks,
Git access, or publication. See docs/20261202-windows-packaging.md.
"""
from __future__ import annotations

import argparse
import hashlib
import os
from pathlib import Path
import re
import shutil
import stat
import tempfile
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
import zipfile

MAX_ARCHIVE = 4 * 1024**3
MAX_EXPANDED = 12 * 1024**3
MAX_FILES = 100000
ROOTS = {"engine", "runtime", "licenses"}
RESERVED = re.compile(r"^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)", re.I)
PRIVATE = re.compile(r"^(?:\.git|\.github|\.env(?:\..*)?|\.npmrc|\.pypirc|\.netrc|account\.json|settings\.json|auth\.json|credentials(?:\.json)?)$", re.I)


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise ValueError("Private kit URL must not redirect")


def validate_url(url: str) -> str:
    parsed = urllib.parse.urlsplit(url)
    if (parsed.scheme != "https" or not parsed.hostname or parsed.username
            or parsed.password or parsed.fragment or any(ord(c) < 33 for c in url)):
        raise ValueError("Private kit requires a direct HTTPS URL without credentials")
    return url


def download(url: str, destination: Path) -> None:
    opener = urllib.request.build_opener(NoRedirect)
    # Never expose signed URL paths/query strings via exception output.
    try:
        with opener.open(validate_url(url), timeout=120) as response, destination.open("xb") as out:
            if response.status != 200:
                raise ValueError("Private kit download failed")
            size = 0
            while chunk := response.read(1024 * 1024):
                size += len(chunk)
                if size > MAX_ARCHIVE:
                    raise ValueError("Private kit exceeds archive limit")
                out.write(chunk)
    except (OSError, ValueError, urllib.error.URLError):
        raise ValueError("Private kit download failed; check approved URL privately") from None


def checked_entries(archive: zipfile.ZipFile) -> list[tuple[zipfile.ZipInfo, tuple[str, ...]]]:
    entries = archive.infolist()
    if not entries or len(entries) > MAX_FILES:
        raise ValueError("Invalid kit entry count")
    seen: dict[str, bool] = {}
    checked = []
    total = 0
    for item in entries:
        name = item.filename[:-1] if item.is_dir() else item.filename
        parts = tuple(name.split("/"))
        if (item.orig_filename != item.filename or not name or "\\" in name or any(not p or p in {".", ".."}
                or p.endswith((".", " ")) or "~" in p or RESERVED.match(p) or PRIVATE.match(p)
                or re.search(r'[\x00-\x1f<>:"|?*]', p)
                or unicodedata.normalize("NFC", p) != p for p in parts)):
            raise ValueError("Unsafe Windows kit path")
        if parts[0] not in ROOTS and parts != ("windows-kit.json",):
            raise ValueError("Unexpected Windows kit root")
        if (parts[0] in ROOTS and len(parts) == 1 and not item.is_dir()
                or parts == ("windows-kit.json",) and item.is_dir()):
            raise ValueError("Invalid Windows kit root type")
        mode = item.external_attr >> 16
        kind = stat.S_IFMT(mode)
        if kind not in {0, stat.S_IFDIR if item.is_dir() else stat.S_IFREG} or item.external_attr & 0x400:
            raise ValueError("Links/special files are forbidden in Windows kits")
        key = name.casefold()
        if key in seen or item.flag_bits & 1:
            raise ValueError("Duplicate/ambiguous/encrypted Windows kit entry")
        seen[key] = item.is_dir()
        total += item.file_size
        if (total > MAX_EXPANDED or item.file_size > MAX_ARCHIVE
                or item.compress_type not in {zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED}
                or item.file_size > max(1, item.compress_size) * 1000):
            raise ValueError("Windows kit exceeds extraction limits")
        checked.append((item, parts))
    for key in seen:
        ancestors = key.split("/")[:-1]
        for i in range(1, len(ancestors) + 1):
            if seen.get("/".join(ancestors[:i])) is False:
                raise ValueError("Windows kit file/directory collision")
    if "windows-kit.json" not in seen or any(not any(k.startswith(root + "/") for k in seen) for root in ROOTS):
        raise ValueError("Incomplete Windows kit")
    return checked


def prepare(archive: Path, expected: str, output: Path) -> None:
    if not re.fullmatch(r"[a-f0-9]{64}", expected):
        raise ValueError("An independently approved lowercase SHA256 is required")
    if not output.is_absolute() or output.exists() or output.is_symlink():
        raise ValueError("Output must be a new absolute directory")
    if archive.is_symlink() or not archive.is_file() or archive.stat().st_size > MAX_ARCHIVE:
        raise ValueError("Invalid Windows kit archive")
    with archive.open("rb") as source:
        if hashlib.file_digest(source, "sha256").hexdigest() != expected:
            raise ValueError("Windows kit SHA256 mismatch")
        source.seek(0)
        with zipfile.ZipFile(source) as bundle:
            entries = checked_entries(bundle)  # Validate all paths before writing anything.
            output.parent.mkdir(parents=True, exist_ok=True)
            staging = Path(tempfile.mkdtemp(prefix="nexcut-kit-", dir=output.parent))
            try:
                for item, parts in entries:
                    target = staging.joinpath(*parts)
                    if item.is_dir():
                        target.mkdir(parents=True, exist_ok=True)
                    else:
                        target.parent.mkdir(parents=True, exist_ok=True)
                        with bundle.open(item) as src, target.open("xb") as dst:
                            shutil.copyfileobj(src, dst, 1024 * 1024)
                if output.exists():
                    raise ValueError("Output appeared during extraction")
                staging.rename(output)
            finally:
                if staging.exists():
                    shutil.rmtree(staging)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--archive", type=Path)
    source.add_argument("--download", action="store_true", help="Use NEXCUT_WINDOWS_KIT_URL secret")
    parser.add_argument("--sha256", default=os.environ.get("NEXCUT_WINDOWS_KIT_SHA256", ""))
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    try:
        if args.download:
            with tempfile.TemporaryDirectory(prefix="nexcut-private-download-") as temp:
                archive = Path(temp) / "kit.zip"
                download(os.environ.get("NEXCUT_WINDOWS_KIT_URL", ""), archive)
                prepare(archive, args.sha256, args.output)
        else:
            prepare(args.archive, args.sha256, args.output)
    except Exception:
        # Exceptions may contain secret URLs or private archive paths. No traceback.
        parser.exit(1, "Windows kit preparation failed; verify the approved digest, URL and safe input contract privately.\n")
    print("Approved Windows kit extracted (not yet natively qualified)")


if __name__ == "__main__":
    main()
