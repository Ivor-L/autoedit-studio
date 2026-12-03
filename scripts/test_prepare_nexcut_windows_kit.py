"""Private kit extraction regression tests; no network or real engine inputs."""
import hashlib
import importlib.util
import io
import os
from pathlib import Path
import subprocess
import sys
import stat
import tempfile
import unittest
from unittest.mock import patch
import zipfile

spec = importlib.util.spec_from_file_location("kit", Path(__file__).with_name("prepare-nexcut-windows-kit.py"))
kit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(kit)


class KitTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(dir=os.environ.get("PI_SCRATCH_DIR"))
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.archive = self.root / "input.zip"
        self.output = self.root / "Output With Spaces"

    def make_archive(self, extra=()):
        with zipfile.ZipFile(self.archive, "w") as archive:
            for path, data in [("windows-kit.json", "{}"), ("engine/tools/engine.py", "# reviewed"),
                               ("runtime/runtime.json", "{}"), ("licenses/PYTHON.txt", "notice"), *extra]:
                if isinstance(path, str):
                    entry = zipfile.ZipInfo(path)
                    # Windows ZipInfo normalizes backslashes; retain hostile test bytes.
                    entry.filename = path
                    entry.orig_filename = path
                    path = entry
                archive.writestr(path, data)
        return hashlib.sha256(self.archive.read_bytes()).hexdigest()

    def test_successful_pinned_extraction_and_existing_output_preserved(self):
        digest = self.make_archive()
        kit.prepare(self.archive, digest, self.output)
        self.assertEqual((self.output / "engine/tools/engine.py").read_text(), "# reviewed")
        with self.assertRaisesRegex(ValueError, "new absolute"):
            kit.prepare(self.archive, digest, self.output)
        self.assertEqual((self.output / "licenses/PYTHON.txt").read_text(), "notice")

    def test_digest_failure_writes_nothing(self):
        self.make_archive()
        with self.assertRaisesRegex(ValueError, "SHA256 mismatch"):
            kit.prepare(self.archive, "0" * 64, self.output)
        self.assertFalse(self.output.exists())

    def test_unsafe_paths_fail_before_any_output(self):
        for path in ["../escape", "/escape", "engine/../escape", "engine/C:drive", "engine/file:stream",
                     "engine/CON.txt", "engine/NUL", "engine/a.", "engine/a ", "engine/a\\b",
                     "engine/.env", "engine/.git/config", "engine/auth.json", "engine/./file",
                     "unreviewed/data", "engine//double", "windows-kit.json/subfile", "engine/TOOLS~1/file"]:
            with self.subTest(path=path):
                digest = self.make_archive([(path, "not executable")])
                with self.assertRaises(ValueError):
                    kit.prepare(self.archive, digest, self.output)
                self.assertFalse(self.output.exists())
        self.assertFalse((self.root / "escape").exists())

    def test_case_collisions_rejected(self):
        digest = self.make_archive([("engine/tools/ENGINE.py", "duplicate")])
        with self.assertRaisesRegex(ValueError, "ambiguous"):
            kit.prepare(self.archive, digest, self.output)

    def test_symlink_and_special_file_rejected(self):
        for mode in [stat.S_IFLNK | 0o777, stat.S_IFIFO | 0o644]:
            entry = zipfile.ZipInfo("engine/link")
            entry.create_system = 3
            entry.external_attr = mode << 16
            digest = self.make_archive([(entry, "../../external")])
            with self.assertRaisesRegex(ValueError, "Links/special"):
                kit.prepare(self.archive, digest, self.output)

    def test_archive_limits(self):
        digest = self.make_archive()
        with patch.object(kit, "MAX_EXPANDED", 2), self.assertRaisesRegex(ValueError, "limits"):
            kit.prepare(self.archive, digest, self.output)
        with patch.object(kit, "MAX_FILES", 1), self.assertRaisesRegex(ValueError, "count"):
            kit.prepare(self.archive, digest, self.output)

    def test_mid_extraction_failure_cleans_only_owned_staging(self):
        digest = self.make_archive()
        unrelated = self.root / "unrelated.txt"
        unrelated.write_text("preserve")
        with patch.object(kit.shutil, "copyfileobj", side_effect=OSError("disk full")):
            with self.assertRaises(OSError):
                kit.prepare(self.archive, digest, self.output)
        self.assertEqual(unrelated.read_text(), "preserve")
        self.assertFalse(self.output.exists())
        self.assertFalse(list(self.root.glob("nexcut-kit-*")))

    def test_only_direct_https_without_credentials(self):
        self.assertEqual(kit.validate_url("https://private.example/kit?signature=secret"), "https://private.example/kit?signature=secret")
        for url in ["http://host/file", "file:///tmp/a", "https://user:pass@host/file", "https://host/a#fragment", "https://host/\na"]:
            with self.subTest(url=url), self.assertRaises(ValueError):
                kit.validate_url(url)
        with self.assertRaisesRegex(ValueError, "redirect"):
            kit.NoRedirect().redirect_request(None, None, 302, "", {}, "https://other.example")

    def test_download_errors_never_expose_signed_url(self):
        url = "https://private.example/a?signature=secret-value"
        with patch.object(kit.urllib.request, "build_opener") as opener:
            opener.return_value.open.side_effect = kit.urllib.error.URLError(url)
            with self.assertRaises(ValueError) as error:
                kit.download(url, self.root / "download.zip")
            self.assertNotIn("secret-value", str(error.exception))
            self.assertNotIn("private.example", str(error.exception))

    def test_complete_roots_required(self):
        with zipfile.ZipFile(self.archive, "w") as archive:
            archive.writestr("windows-kit.json", "{}")
        with zipfile.ZipFile(io.BytesIO(self.archive.read_bytes())) as archive:
            with self.assertRaisesRegex(ValueError, "Incomplete"):
                kit.checked_entries(archive)

    def test_cli_extracts_pinned_archive_and_redacts_invalid_download(self):
        digest = self.make_archive()
        script = str(Path(__file__).with_name("prepare-nexcut-windows-kit.py"))
        result = subprocess.run([sys.executable, "-I", "-B", script, "--archive", str(self.archive),
                                 "--sha256", digest, "--output", str(self.output)], capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertTrue((self.output / "runtime/runtime.json").is_file())
        env = {**os.environ, "NEXCUT_WINDOWS_KIT_URL": "http://invalid.example?signature=private-value"}
        failed = subprocess.run([sys.executable, "-I", "-B", script, "--download", "--sha256", digest,
                                 "--output", str(self.root / "never-created")], env=env, capture_output=True, text=True)
        self.assertEqual(failed.returncode, 1)
        self.assertNotIn("private-value", failed.stderr + failed.stdout)
        self.assertFalse((self.root / "never-created").exists())



if __name__ == "__main__":
    unittest.main()
