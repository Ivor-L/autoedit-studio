"""Host-independent producer tests; no network, npm, native execution or globals."""
import copy
import hashlib
import importlib.util
import io
import json
from pathlib import Path
import stat
import struct
import sys
import tempfile
import unittest
from unittest import mock
import urllib.error
import zipfile

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("windows_runtime_producer", HERE / "build-nexcut-windows-runtime.py")
builder = importlib.util.module_from_spec(spec)
spec.loader.exec_module(builder)


class ProducerTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="nexcut-producer-test-")
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.lock = json.loads((HERE / "nexcut-windows-runtime-lock.json").read_text("utf-8"))

    def archive(self, rows):
        path = self.root / "input.zip"
        with zipfile.ZipFile(path, "w") as z:
            for name, content in rows:
                z.writestr(name, content)
        return path

    def test_owned_build_cache_cleanup_preserves_source_and_noncache(self):
        output = self.root / "output"
        (output / "pkg/__pycache__").mkdir(parents=True)
        (output / "pkg/__pycache__/a.pyc").write_bytes(b"cache")
        (output / "pkg/b.pyo").write_bytes(b"cache")
        (output / "pkg/a.py").write_text("source")
        outside = self.root / "outside.pyc"
        outside.write_bytes(b"preserve")
        builder.remove_build_bytecode(output)
        self.assertFalse((output / "pkg/__pycache__").exists())
        self.assertFalse((output / "pkg/b.pyo").exists())
        self.assertEqual((output / "pkg/a.py").read_text(), "source")
        self.assertEqual(outside.read_bytes(), b"preserve")

    def test_verified_cache_does_not_download_and_rejects_drift(self):
        cache = self.root / "cache"
        cache.mkdir()
        out = self.root / "downloads"
        out.mkdir()
        payload = cache / "known"
        payload.write_bytes(b"fixed")
        row = dict(filename="known", bytes=5, sha256=hashlib.sha256(b"fixed").hexdigest())
        with mock.patch.object(builder, "download", side_effect=AssertionError("network")):
            self.assertEqual(builder.build_input(row, out, cache).read_bytes(), b"fixed")
            payload.write_bytes(b"drift")
            with self.assertRaises(builder.BuildError):
                builder.build_input(row, out, cache)

    def test_exact_lock_and_dependency_inventory(self):
        self.assertIs(builder.validate_lock(self.lock), self.lock)
        wheels = {r["name"].lower().replace("_", "-"): r for r in self.lock["wheels"]}
        self.assertEqual(len(wheels), 27)
        self.assertEqual(wheels["numpy"]["version"], "1.26.4")
        self.assertEqual(wheels["opencv-python"]["version"], "4.11.0.86")
        self.assertNotIn("opencv-python-headless", wheels)
        for name in ("uiautomation", "comtypes", "colorama", "pyreadline3", "brotli", "msvc-runtime"):
            self.assertIn(name, wheels)
        self.assertEqual(self.lock["artifacts"]["model"]["sha256"], "07c308cf0fc7e6e8b2065a12ed7fc07e1de8febb7dc7839d7b7f15dd66584df9")

    def test_lock_rejects_changes_and_missing_closure(self):
        edits = [
            lambda d: d.update(arch="arm64"),
            lambda d: d.update(pythonVersion="3.12.0"),
            lambda d: d.update(hypitVersion="0.3.3"),
            lambda d: d.update(extra=True),
            lambda d: d["wheels"].pop(),
            lambda d: d["wheels"].append(copy.deepcopy(d["wheels"][0])),
            lambda d: d["wheels"][0].update(version="9.9.9"),
            lambda d: d["wheels"][0].update(filename="wrong-linux_aarch64.whl"),
            lambda d: d["artifacts"]["python"].update(sha256="guessed"),
            lambda d: d["artifacts"]["python"].update(url="https://example.com/runtime.zip"),
            lambda d: d["artifacts"]["python"].update(url="https://www.python.org/runtime.zip?token=secret"),
            lambda d: d["artifacts"]["python"].update(filename="../python.zip"),
            lambda d: d["artifacts"]["python"].update(bytes=builder.MAX_FILE + 1),
            lambda d: d["engineFiles"].update({"package.json": "0" * 64}),
        ]
        for edit in edits:
            data = copy.deepcopy(self.lock)
            edit(data)
            with self.subTest(edit=edit), self.assertRaises(builder.BuildError):
                builder.validate_lock(data)

    def test_native_guard_precedes_inputs_downloads_and_writes(self):
        with mock.patch.object(builder.sys, "platform", "darwin"), mock.patch.object(builder, "download") as download:
            with self.assertRaisesRegex(builder.BuildError, "native Windows"):
                builder.build("missing", "missing", str(self.root / "output"))
            download.assert_not_called()
            self.assertEqual(list(self.root.iterdir()), [])
        with mock.patch.object(builder.sys, "platform", "win32"), mock.patch.object(builder.platform, "machine", return_value="ARM64"):
            with self.assertRaises(builder.BuildError):
                builder.require_native()
        with mock.patch.object(builder.sys, "platform", "win32"), mock.patch.object(builder.platform, "machine", return_value="AMD64"), mock.patch.object(builder.sys, "version_info", (3, 11, 9)):
            builder.require_native()

    def test_paths_reject_windows_and_traversal_names(self):
        for name in ("/abs", "C:/windows", "a\\b", "../escape", "a/../b", "a//b", "./a", "x:ads", "file. ", "file.", "NUL", "a/CON.txt", "COM1", "a\x00b", "a?b"):
            with self.subTest(name=name), self.assertRaises(builder.BuildError):
                builder.safe_parts(name)
        self.assertEqual(builder.safe_parts("valid/package-name/LICENSE.txt"), ["valid", "package-name", "LICENSE.txt"])

    def test_extract_materializes_prefix_and_nested_files(self):
        archive = self.archive([("root/", ""), ("root/bin/tool.exe", "payload"), ("root/LICENSE", "notice")])
        target = self.root / "extract"
        builder.extract_zip(archive, target, "root")
        self.assertEqual((target / "bin/tool.exe").read_text(), "payload")
        self.assertEqual((target / "LICENSE").read_text(), "notice")
        self.assertFalse((target / "root").exists())

    def test_extract_rejects_entire_archive_before_writing(self):
        cases = [
            [("fine", "ok"), ("../escape", "bad")],
            [("A.txt", "one"), ("a.TXT", "two")],
            [("a", "file"), ("a/child", "bad")],
            [("C:/escape", "bad")],
            [("file:ads", "bad")],
            [("NUL.txt", "bad")],
        ]
        for rows in cases:
            archive = self.archive(rows)
            target = self.root / "extract"
            with self.subTest(rows=rows), self.assertRaises(builder.BuildError):
                builder.extract_zip(archive, target)
            self.assertFalse(target.exists())
            self.assertFalse((self.root.parent / "escape").exists())
        archive = self.archive([("other/a", "bad")])
        with self.assertRaises(builder.BuildError):
            builder.extract_zip(archive, self.root / "extract", "root")

    def test_extract_rejects_links_and_expansion_budget(self):
        info = zipfile.ZipInfo("link")
        info.create_system = 3
        info.external_attr = (stat.S_IFLNK | 0o777) << 16
        archive = self.archive([(info, "target")])
        with self.assertRaises(builder.BuildError):
            builder.extract_zip(archive, self.root / "extract")
        archive = self.archive([("a", "123456")])
        with mock.patch.object(builder, "MAX_FILE", 5), self.assertRaises(builder.BuildError):
            builder.extract_zip(archive, self.root / "extract")
        self.assertFalse((self.root / "extract").exists())

    def test_digest_and_download_drift_and_secret_redaction(self):
        data = b"locked bytes"
        row = dict(filename="payload", url="https://www.python.org/payload", bytes=len(data), sha256=hashlib.sha256(data).hexdigest())
        response = io.BytesIO(data)
        response.geturl = lambda: row["url"]
        with mock.patch.object(builder.urllib.request, "urlopen", return_value=response):
            path = builder.download(row, self.root)
        self.assertEqual(path.read_bytes(), data)
        path.write_bytes(b"different")
        with self.assertRaises(builder.BuildError):
            builder.checked_file(path, row)
        path.unlink()
        response = io.BytesIO(data + b"drift")
        response.geturl = lambda: row["url"]
        with mock.patch.object(builder.urllib.request, "urlopen", return_value=response), self.assertRaisesRegex(builder.BuildError, "locked size"):
            builder.download(row, self.root)
        path.unlink()
        with mock.patch.object(builder.time, "sleep"), mock.patch.object(builder.urllib.request, "urlopen", side_effect=urllib.error.URLError("https://signed.example/?secret=PRIVATE")):
            with self.assertRaises(builder.BuildError) as result:
                builder.download(row, self.root)
        self.assertNotIn("PRIVATE", str(result.exception))
        self.assertNotIn("signed.example", str(result.exception))

    def test_output_preserves_existing_and_cleans_only_owned_partial(self):
        output = self.root / "output"
        output.mkdir()
        (output / "sentinel").write_text("keep")
        with self.assertRaises(builder.BuildError):
            with builder.output_tree(str(output), []):
                self.fail("existing output entered")
        self.assertEqual((output / "sentinel").read_text(), "keep")
        new = self.root / "new"
        with self.assertRaisesRegex(RuntimeError, "simulated"):
            with builder.output_tree(str(new), []) as owned:
                (owned / "partial").write_text("remove")
                raise RuntimeError("simulated")
        self.assertFalse(new.exists())
        self.assertEqual(sorted(p.name for p in self.root.iterdir()), ["output"])

    def test_output_commit_and_input_overlap_and_race(self):
        engine = self.root / "engine"
        engine.mkdir()
        with self.assertRaises(builder.BuildError):
            with builder.output_tree(str(engine / "output"), [engine]):
                pass
        output = self.root / "ready"
        with builder.output_tree(str(output), [engine]) as owned:
            (owned / "windows-kit.json").write_text("kit")
        self.assertEqual((output / "windows-kit.json").read_text(), "kit")
        race = self.root / "race"
        with self.assertRaisesRegex(builder.BuildError, "appeared"):
            with builder.output_tree(str(race), [engine]) as owned:
                (owned / "partial").write_text("own")
                race.mkdir()
                (race / "sentinel").write_text("other")
        self.assertEqual((race / "sentinel").read_text(), "other")
        self.assertEqual(sorted(p.name for p in self.root.iterdir()), ["engine", "race", "ready"])

    def test_copy_refuses_links_secrets_and_skips_bytecode(self):
        src = self.root / "source"
        src.mkdir()
        (src / "ok.py").write_text("pass")
        (src / "__pycache__").mkdir()
        (src / "__pycache__/x.pyc").write_bytes(b"bytecode")
        (src / "stray.pyc").write_bytes(b"bytecode")
        builder.copy_tree(src, self.root / "copy")
        self.assertEqual([p.name for p in (self.root / "copy").iterdir()], ["ok.py"])
        (src / ".env").write_text("SECRET")
        with self.assertRaises(builder.BuildError):
            builder.copy_tree(src, self.root / "bad")
        if sys.platform != "win32":
            link = self.root / "link"
            link.symlink_to(src, target_is_directory=True)
            with self.assertRaises(builder.BuildError):
                builder.copy_tree(link, self.root / "linked")

    def test_expected_kit_helpers_and_deterministic_inventory(self):
        metadata = builder.kit_metadata(self.lock)
        self.assertEqual(len(metadata), 7)
        self.assertEqual(metadata["engineCommit"], builder.ENGINE_COMMIT)
        runtime = builder.runtime_manifest()
        self.assertEqual(set(runtime), {"version", "platform", "arch", "backend", "python", "ffmpeg", "ffprobe", "node", "hypit", "chromium"})
        self.assertEqual(runtime["backend"], "qwen-cloud")
        self.assertEqual(runtime["hypit"], "node/node_modules/@hypit/hypit/bin/hypit.mjs")
        kit = self.root / "kit"
        kit.mkdir()
        builder.write_json(kit / "windows-kit.json", metadata)
        builder.write_json(kit / "runtime.json", runtime)
        rows = builder.inventory(kit)
        self.assertEqual([r["path"] for r in rows], ["runtime.json", "windows-kit.json"])
        self.assertEqual(rows, builder.inventory(kit))
        for row in rows:
            self.assertEqual(row["sha256"], hashlib.sha256((kit / row["path"]).read_bytes()).hexdigest())

    def test_inventory_rejects_foreign_pe_and_bytecode(self):
        pe = bytearray(256)
        pe[:2] = b"MZ"
        struct.pack_into("<I", pe, 60, 128)
        pe[128:132] = b"PE\0\0"
        struct.pack_into("<H", pe, 132, 0x8664)
        path = self.root / "native.dll"
        path.write_bytes(pe)
        builder.inventory(self.root)
        struct.pack_into("<H", pe, 132, 0x14c)
        path.write_bytes(pe)
        with self.assertRaisesRegex(builder.BuildError, "Foreign"):
            builder.inventory(self.root)
        path.unlink()
        (self.root / "file.pyc").write_bytes(b"cache")
        with self.assertRaisesRegex(builder.BuildError, "cache"):
            builder.inventory(self.root)

    def test_prepare_engine_rejects_unreviewed_package_lock(self):
        engine = self.root / "engine"
        engine.mkdir()
        (engine / "package.json").write_text("{}")
        with self.assertRaisesRegex(builder.BuildError, "reviewed commit"):
            builder.prepare_engine(engine, self.root / "staged", self.lock)
        self.assertFalse((self.root / "staged").exists())

    def test_pip_install_is_hash_locked_no_deps_no_compile_and_strips_x86(self):
        python = self.root / "python"
        site = python / "Lib/site-packages"
        (site / "uiautomation/bin").mkdir(parents=True)
        (site / "uiautomation/bin/UIAutomationClient_VC140_X86.dll").write_bytes(b"fixture")
        (site / "bin").mkdir()
        (site / "bin/host-launcher.exe").write_bytes(b"fixture")
        (site / "Scripts").mkdir()
        for name in ("msvcp140.dll", "msvcp140_1.dll", "vcruntime140.dll", "vcruntime140_1.dll"):
            (site / "Scripts" / name).write_bytes(b"locked MSVC fixture")
        with mock.patch.object(builder, "run") as run, mock.patch.object(builder, "native_cpu", side_effect=lambda p: 0x14c if "X86" in p.name else 0x8664):
            builder.install_python(python, self.root, self.root / "pip.whl", self.root, {}, self.lock)
        args = run.call_args.args[0]
        for flag in ("--require-hashes", "--no-index", "--no-deps", "--no-compile", "--no-cache-dir"):
            self.assertIn(flag, args)
        self.assertFalse((site / "bin").exists())
        self.assertEqual((python / "msvcp140_1.dll").read_bytes(), b"locked MSVC fixture")
        self.assertFalse((site / "uiautomation/bin/UIAutomationClient_VC140_X86.dll").exists())
        self.assertEqual((python / "python311._pth").read_text(), "python311.zip\n.\nLib/site-packages\nimport site\n")
        self.assertEqual(len((self.root / "requirements.txt").read_text().splitlines()), 27)

    def test_npm_ci_uses_external_cli_and_materializes_identical_scenes(self):
        node, engine, work = (self.root / name for name in ("node", "engine", "work"))
        node.mkdir()
        work.mkdir()
        (node / "node_modules/npm/bin").mkdir(parents=True)
        (node / "node_modules/npm/bin/npm-cli.js").write_text("build-only CLI")
        (node / "npm.cmd").write_text("build-only shim")
        package = engine / "packages/lab-scenes"
        package.mkdir(parents=True)
        (package / "package.json").write_text('{"name":"@lab/scenes"}')
        (package / "scene.tsx").write_text("export const Scene=1;")
        for name in ("package.json", "package-lock.json"):
            (engine / name).write_text("{}")

        def fake_run(command, cwd, env, label, timeout=600):
            if "ci" not in command:
                return
            self.assertTrue((work / "npm/bin/npm-cli.js").is_file())
            self.assertFalse((node / "node_modules/npm").exists())
            self.assertIn("--ignore-scripts", command)
            self.assertIn("--include=dev", command)
            self.assertIn("--include=optional", command)
            scenes = node / "node_modules/@lab/scenes"
            scenes.parent.mkdir(parents=True)
            if sys.platform != "win32":
                scenes.symlink_to(node / "packages/lab-scenes", target_is_directory=True)
            else:
                scenes.mkdir()

        with mock.patch.object(builder, "run", side_effect=fake_run) as run:
            builder.install_node(node, engine, work, {})
        scenes = node / "node_modules/@lab/scenes"
        self.assertFalse(builder.linked(scenes))
        self.assertEqual(builder.inventory(package), builder.inventory(scenes))
        self.assertFalse((node / "packages").exists())
        self.assertFalse((node / "npm.cmd").exists())
        self.assertEqual(run.call_count, 2)

    def test_engine_filters_mac_helpers_personal_styles_and_unreviewed_resources(self):
        engine = self.root / "input"
        engine.mkdir()
        (engine / "package.json").write_text("{}")
        npm = {"packages": {"node_modules/@hypit/hypit": {"version": "0.3.2", "resolved": "https://registry.npmjs.org/@hypit/hypit/-/hypit-0.3.2.tgz", "integrity": "sha512-AAAA=="}, "node_modules/@lab/scenes": {"resolved": "packages/lab-scenes", "link": True}}}
        (engine / "package-lock.json").write_text(json.dumps(npm))
        for name in ("tools/engine.py", "tools/ocr.py", "tools/person_matte_onnx.py", "tools/bin/ocr", "packages/lab-scenes/package.json", "hypit.runtime.json", "assets/fonts/font.otf", "assets/private/user.mp4", "library/sfx.json", "library/materials/user.mp4", "models/whisper/model.bin"):
            p = engine / name
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text("reviewed fixture")
        (engine / "styles").mkdir()
        (engine / "styles/default.json").write_text('{"official":true}')
        (engine / "styles/personal.json").write_text('{"official":false}')
        target = self.root / "staged"
        with mock.patch.object(builder, "digest", side_effect=lambda p: self.lock["engineFiles"][p.name]):
            builder.prepare_engine(engine, target, self.lock)
        self.assertTrue((target / "assets/fonts/font.otf").exists())
        self.assertTrue((target / "library/sfx.json").exists())
        self.assertTrue((target / "styles/default.json").exists())
        for name in ("tools/bin", "assets/private", "library/materials", "models/whisper", "styles/personal.json"):
            self.assertFalse((target / name).exists(), name)


if __name__ == "__main__":
    unittest.main()
