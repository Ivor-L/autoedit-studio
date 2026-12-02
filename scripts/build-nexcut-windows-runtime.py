"""Build-only, native Windows x64 runtime kit. Never publish this private kit.

Python 3.11 + network are needed on the build host, not the installed runtime.
All downloads are digest-locked; npm uses the reviewed engine package-lock.
The separate native assembler performs the full offline functional qualification.
"""
import argparse
from contextlib import contextmanager
import hashlib
import json
import os
from pathlib import Path
import platform
import re
import shutil
import stat
import struct
import subprocess
import sys
import tempfile
import time
import urllib.parse
import urllib.request
import zipfile

ENGINE_COMMIT = "6f1cd78688cfc5857cb664e7c44f54f74bb20f45"
LICENSES = ("ASR.txt", "PYTHON.txt", "FFMPEG.txt", "NODE.txt", "HYPIT.txt", "CHROMIUM.txt", "RESOURCES.txt")
RELEASE_PATHS = ("tools", "assets", "library", "styles", "packages", "requirements", "models", "licenses", "LICENSE", "package.json", "package-lock.json", "hypit.runtime.json")
ARTIFACTS = {"python", "node", "chromium", "ffmpeg", "pip", "model", "modelLicense", "chromiumLicense"}
HOSTS = {"www.python.org", "nodejs.org", "storage.googleapis.com", "github.com", "files.pythonhosted.org", "huggingface.co", "raw.githubusercontent.com"}
VERSIONS = dict(zip(
    "brotli colorama coloredlogs comtypes flatbuffers fonttools humanfriendly imageio mpmath numpy onnxruntime opencv-python packaging pillow protobuf pyclipper pyjianyingdraft pymediainfo pyreadline3 pyyaml rapidocr-onnxruntime shapely six sympy tqdm uiautomation".split(),
    "1.2.0 0.4.6 15.0.1 1.4.13 25.12.19 4.59.0 10.0 2.37.0 1.3.0 1.26.4 1.22.1 4.11.0.86 26.4 11.3.0 7.36.2 1.4.0 0.3.1 7.0.1 3.5.4 6.0.4 1.4.4 2.2.0 1.17.0 1.14.0 4.70.1 2.0.29".split()))
VERSIONS["msvc-runtime"] = "14.44.35112"  # app-local ONNX C++ runtime; no system install prerequisite.
MAX_FILES, MAX_BYTES, MAX_FILE = 100000, 6 * 1024**3, 1024**3
SHA = re.compile(r"[0-9a-f]{64}")


class BuildError(Exception):
    """Only constant, non-secret diagnostics may reach the console."""


def require_native():
    if sys.platform != "win32" or platform.machine().lower() not in ("amd64", "x86_64") or struct.calcsize("P") != 8:
        raise BuildError("Producer requires native Windows x64; cross-builds are forbidden")
    if sys.version_info[:2] != (3, 11):
        raise BuildError("Build host must run Python 3.11")


def safe_parts(name):
    if not isinstance(name, str) or not name or "\\" in name or re.search(r'[\x00-\x1f<>:"|?*]', name):
        raise BuildError("Unsafe portable path")
    parts = name.split("/")
    if any(p in ("", ".", "..") or p.endswith((" ", ".")) or re.fullmatch(r"(?i:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\..*)?", p) for p in parts):
        raise BuildError("Unsafe portable path")
    return parts


def linked(path):
    info = path.lstat()
    return stat.S_ISLNK(info.st_mode) or bool(getattr(info, "st_file_attributes", 0) & 0x400)


def source(value, directory=True):
    path = Path(value)
    if not path.is_absolute() or not path.exists() or linked(path) or (not path.is_dir() if directory else not path.is_file()):
        raise BuildError("Inputs must be explicit absolute materialized paths")
    return path.resolve()


def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024**2), b""):
            h.update(chunk)
    return h.hexdigest()


def checked_file(path, row):
    if not path.is_file() or linked(path) or path.stat().st_size != row["bytes"] or digest(path) != row["sha256"]:
        raise BuildError("Locked artifact size/digest mismatch; refusing upstream drift")


def validate_lock(data):
    expected = {"version", "platform", "arch", "engineCommit", "pythonVersion", "nodeVersion", "hypitVersion", "engineFiles", "artifacts", "wheels"}
    if not isinstance(data, dict) or set(data) != expected or kit_metadata(data) != dict(version=1, platform="win32", arch="x64", engineCommit=ENGINE_COMMIT, pythonVersion="3.11.9", nodeVersion="24.20.0", hypitVersion="0.3.2"):
        raise BuildError("Invalid pinned runtime lock metadata")
    if set(data["artifacts"]) != ARTIFACTS or data["engineFiles"] != {
        "package.json": "c4671c56d70eec96b8d697b344d6fa86e006285e95a6a4a33f4b19d17790b09f",
        "package-lock.json": "b7bd5d53f432441b69fee762a674a03c196f0c8bd44c468763c87a06d8b058e8",
    }:
        raise BuildError("Invalid pinned artifact/engine inventory")
    names, files = {}, set()
    for row in [*data["artifacts"].values(), *data["wheels"]]:
        if not isinstance(row, dict) or not {"filename", "url", "sha256", "bytes"} <= set(row):
            raise BuildError("Incomplete locked download")
        safe_parts(row["filename"])
        url = urllib.parse.urlsplit(row["url"])
        if "/" in row["filename"] or row["filename"].lower() in files or not SHA.fullmatch(row["sha256"]) or type(row["bytes"]) is not int or not 0 < row["bytes"] <= MAX_FILE or url.scheme != "https" or url.hostname not in HOSTS or url.username or url.password or url.query or url.fragment or url.port not in (None, 443):
            raise BuildError("Unsafe or duplicate locked download")
        files.add(row["filename"].lower())
    for row in data["wheels"]:
        name = re.sub(r"[-_.]+", "-", row["name"]).lower()
        if name in names or row["filename"].rsplit("-", 1)[-1] not in ("win_amd64.whl", "any.whl") or urllib.parse.urlsplit(row["url"]).hostname != "files.pythonhosted.org":
            raise BuildError("Duplicate or non-Windows wheel")
        names[name] = row["version"]
    if names != VERSIONS:
        raise BuildError("Runtime dependency closure/version inventory differs")
    return data


def kit_metadata(lock):
    return {key: lock.get(key) for key in ("version", "platform", "arch", "engineCommit", "pythonVersion", "nodeVersion", "hypitVersion")}


def runtime_manifest():
    return dict(version=2, platform="win32", arch="x64", backend="qwen-cloud", python="python/python.exe", ffmpeg="ffmpeg/ffmpeg.exe", ffprobe="ffmpeg/ffprobe.exe", node="node/node.exe", hypit="node/node_modules/@hypit/hypit/bin/hypit.mjs", chromium="chromium/chrome.exe")


def download(row, directory):
    target = directory / row["filename"]
    for attempt in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(row["url"], headers={"User-Agent": "NexCut-private-runtime-builder/1"}), timeout=120) as response, target.open("xb") as f:
                if urllib.parse.urlsplit(response.geturl()).scheme != "https":
                    raise BuildError("Non-HTTPS artifact redirect")
                size = 0
                while True:
                    chunk = response.read(1024**2)
                    if not chunk:
                        break
                    size += len(chunk)
                    if size > row["bytes"]:
                        raise BuildError("Artifact exceeds locked size")
                    f.write(chunk)
            checked_file(target, row)
            return target
        except BuildError:
            raise
        except Exception:
            target.unlink(missing_ok=True)
            if attempt == 2:
                raise BuildError("Locked download failed: " + row["filename"]) from None
            time.sleep(attempt + 1)


def build_input(row, directory, cache=None):
    if cache and (cache / row["filename"]).exists():
        local = source(str(cache / row["filename"]), False)
        checked_file(local, row)
        target = directory / row["filename"]
        shutil.copyfile(local, target)
        return target
    return download(row, directory)


class Budget:
    def __init__(self):
        self.files = self.bytes = 0

    def add(self, size):
        self.files += 1
        self.bytes += size
        if size > MAX_FILE or self.files > MAX_FILES or self.bytes > MAX_BYTES:
            raise BuildError("Runtime tree exceeds bounded file/byte budget")


def extract_zip(archive, target, prefix=None):
    # Validate the entire archive before creating any files. No extractall(),
    # junctions, symlinks, ADS, drive paths, duplicate case-folded Windows names.
    rows, seen, budget = [], set(), Budget()
    with zipfile.ZipFile(archive) as z:
        for info in z.infolist():
            name = info.filename[:-1] if info.is_dir() else info.filename
            parts = safe_parts(name)
            mode = info.external_attr >> 16
            if (stat.S_IFMT(mode) not in (0, stat.S_IFREG, stat.S_IFDIR)) or info.flag_bits & 1 or info.external_attr & 0x400:
                raise BuildError("Archive links/special/encrypted entries are forbidden")
            if prefix:
                if parts[0] != prefix:
                    raise BuildError("Unexpected archive root")
                parts = parts[1:]
                if not parts:
                    continue
            key = "/".join(parts).casefold()
            if key in seen:
                raise BuildError("Duplicate archive destination")
            seen.add(key)
            budget.add(info.file_size)
            rows.append((info, parts))
        file_keys = {"/".join(p).casefold() for entry, p in rows if not entry.is_dir()}
        for info, parts in rows:
            if any("/".join(parts[:i]).casefold() in file_keys for i in range(1, len(parts))):
                raise BuildError("Archive file/directory collision")
        target.mkdir()
        for info, parts in rows:
            path = target.joinpath(*parts)
            if info.is_dir():
                path.mkdir(parents=True, exist_ok=True)
            else:
                path.parent.mkdir(parents=True, exist_ok=True)
                with z.open(info) as src, path.open("xb") as dst:
                    shutil.copyfileobj(src, dst, length=1024**2)


def copy_tree(src, dst, budget=None):
    budget = budget or Budget()
    if linked(src):
        raise BuildError("Release inputs must not contain links or junctions")
    safe_parts(src.name)
    if src.is_dir():
        budget.add(0)
        dst.mkdir(parents=True, exist_ok=True)
        for child in sorted(src.iterdir()):
            if child.name in ("__pycache__", ".DS_Store") or child.suffix.lower() in (".pyc", ".pyo"):
                continue
            if re.search(r"(?i)^(?:\.git|\.venv.*|node_modules|\.cache|\.env(?:\..*)?|account\.json|settings\.json|auth\.json|credentials(?:\.json)?|\.npmrc|\.pypirc|\.netrc)$|\.(?:key|p12|pfx)$", child.name):
                raise BuildError("Developer/user data in reviewed release input")
            copy_tree(child, dst / child.name, budget)
    elif src.is_file():
        budget.add(src.stat().st_size)
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(src, dst)
    else:
        raise BuildError("Special file in release input")


def prepare_engine(engine, target, lock):
    for name, expected in lock["engineFiles"].items():
        if digest(source(str(engine / name), False)) != expected:
            raise BuildError("Engine package manifest/lock is not the reviewed commit")
    npm_lock = json.loads((engine / "package-lock.json").read_text("utf-8"))
    packages = npm_lock["packages"]
    if packages["node_modules/@hypit/hypit"]["version"] != "0.3.2" or packages["node_modules/@lab/scenes"] != {"resolved": "packages/lab-scenes", "link": True}:
        raise BuildError("Reviewed Hypit/local-scenes lock mismatch")
    for key, row in packages.items():
        if key in ("", "packages/lab-scenes", "node_modules/@lab/scenes"):
            continue
        if not row.get("resolved", "").startswith("https://registry.npmjs.org/") or not re.fullmatch(r"sha512-[A-Za-z0-9+/]+=*", row.get("integrity", "")):
            raise BuildError("npm dependencies must have registry integrity locks")
    budget = Budget()
    target.mkdir()
    for name in RELEASE_PATHS:
        src = engine / name
        if not src.exists():
            continue
        if linked(src):
            raise BuildError("Release input root must not be a link")
        if name in ("assets", "models", "packages", "tools", "library", "styles"):
            for child in sorted(src.iterdir()):
                if name == "tools" and child.name == "bin":
                    continue  # Apple-native helpers must never ship in Windows.
                if name == "assets" and child.name not in ("fonts", "bgm", "sfx"):
                    continue
                if name == "models" and child.name != "yunet":
                    continue  # MODNet comes from the digest-locked model below.
                if name == "packages" and child.name != "lab-scenes":
                    continue
                if name == "library" and child.name not in {"ai_styles.json", "bgm.json", "sfx.json", "jianying_sfx.json", "TYPE_AND_SFX.md", "caption-preview.jpg", "placeholder-doc.png", "placeholder-photo.jpg", "placeholder-reel.mp4", "placeholder-reel.thumb.jpg", "effects.json", "iso-icons"}:
                    continue
                if name == "styles":
                    if child.suffix != ".json" or not child.is_file() or linked(child):
                        raise BuildError("Unexpected reviewed style resource")
                    style = json.loads(child.read_text("utf-8"))
                    if style.get("official") is not True or style.get("cloud"):
                        continue
                copy_tree(child, target / name / child.name, budget)
        else:
            copy_tree(src, target / name, budget)
    for name in ("tools/engine.py", "tools/ocr.py", "tools/person_matte_onnx.py", "packages/lab-scenes/package.json", "hypit.runtime.json"):
        source(str(target / name), False)


@contextmanager
def output_tree(value, inputs):
    output = Path(value)
    if not output.is_absolute() or os.path.lexists(output) or not output.parent.is_dir() or linked(output.parent):
        raise BuildError("Output must be a new absolute directory with an existing materialized parent")
    output = output.parent.resolve() / output.name
    safe_parts(output.name)
    if any(output == item.resolve() or item.resolve() in output.parents for item in inputs):
        raise BuildError("Output cannot be inside an input")
    temporary = Path(tempfile.mkdtemp(prefix="." + output.name + ".building-", dir=output.parent))
    try:
        yield temporary
        if os.path.lexists(output):
            raise BuildError("Output appeared during build; preserving it")
        os.rename(temporary, output)  # Native Windows rename refuses existing destinations.
    finally:
        if temporary.exists():
            shutil.rmtree(temporary)  # Only this invocation's exclusively-created tree.


def run(command, cwd, env, label, timeout=600):
    try:
        subprocess.run([str(s) for s in command], cwd=cwd, env=env, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=timeout, check=True)
    except (OSError, subprocess.SubprocessError) as exc:
        # Caller redirects this build-only output to encrypted private diagnostics.
        detail = getattr(exc, "stderr", b"") or b""
        if isinstance(detail, bytes):
            detail = detail.decode("utf-8", errors="backslashreplace")
        print(label + ": " + type(exc).__name__ + " return=" + str(getattr(exc, "returncode", None)), file=sys.stderr)
        print(detail[-8000:], file=sys.stderr)
        raise BuildError(label + " failed (see encrypted private diagnostics)") from None


def install_python(python, wheels, pip, work, env, lock):
    # The embeddable ._pth is isolated even under -I. No global pip/environment changes.
    (python / "python311._pth").write_text("python311.zip\n.\nLib/site-packages\nimport site\n", encoding="utf-8")
    requirements = work / "requirements.txt"
    requirements.write_text("".join(row["name"] + "==" + row["version"] + " --hash=sha256:" + row["sha256"] + "\n" for row in lock["wheels"]), encoding="utf-8")
    bootstrap = "import sys,runpy; sys.path.insert(0,sys.argv.pop(1)); runpy.run_module('pip',run_name='__main__')"
    run([sys.executable, "-I", "-B", "-c", bootstrap, pip, "install", "--isolated", "--disable-pip-version-check", "--no-cache-dir", "--no-index", "--no-deps", "--no-compile", "--require-hashes", "--find-links", wheels, "--target", python / "Lib/site-packages", "-r", requirements], work, env, "Locked wheel install")
    # uiautomation's universal wheel includes both CPUs. Preserve original notices,
    # but remove the unused x86 DLL so every shipped native payload is win32/x64.
    x86 = python / "Lib/site-packages/uiautomation/bin/UIAutomationClient_VC140_X86.dll"
    if native_cpu(x86) != 0x14c:
        raise BuildError("Unexpected uiautomation x86 payload")
    x86.unlink()
    site = python / "Lib/site-packages"
    # comtypes creates this on cold import; prepare it before immutable inventory.
    generated = site / "comtypes/gen"
    generated.mkdir(parents=True, exist_ok=True)
    (generated / "__init__.py").touch(exist_ok=True)
    # The locked MSVC wheel carries Microsoft's redistributable DLLs in its
    # data/Scripts payload. App-local loading also supplies ONNX's MSVCP140_1.
    for dll in sorted((site / "Scripts").glob("*.dll")):
        if native_cpu(dll) != 0x8664:
            raise BuildError("Foreign MSVC runtime DLL")
        shutil.copyfile(dll, python / dll.name)
    if not all((python / name).is_file() for name in ("msvcp140.dll", "msvcp140_1.dll", "vcruntime140.dll", "vcruntime140_1.dll")):
        raise BuildError("Locked app-local MSVC runtime is incomplete")
    for name in ("bin", "Scripts"):
        scripts = python / "Lib/site-packages" / name
        if scripts.exists():
            shutil.rmtree(scripts)  # pip-generated launchers embed the build-host interpreter.


def install_node(node, engine, work, env):
    for name in ("package.json", "package-lock.json"):
        shutil.copyfile(engine / name, node / name)
    copy_tree(engine / "packages/lab-scenes", node / "packages/lab-scenes")
    npm = work / "npm"
    shutil.move(node / "node_modules/npm", npm)  # npm ci clears node_modules; never delete its running CLI.
    run([node / "node.exe", npm / "bin/npm-cli.js", "ci", "--ignore-scripts", "--include=dev", "--include=optional", "--bin-links=false", "--no-audit", "--no-fund", "--registry=https://registry.npmjs.org/", "--cache", work / "npm-cache"], node, env, "Integrity-locked npm ci", 1200)
    scenes = node / "node_modules/@lab/scenes"
    if scenes.is_symlink():
        scenes.unlink()
    elif linked(scenes):
        scenes.rmdir()  # npm's Windows junction: remove the junction, not its source.
    else:
        shutil.rmtree(scenes)
    copy_tree(engine / "packages/lab-scenes", scenes)
    shutil.rmtree(node / "packages")
    # No package manager/install tooling is needed or callable in the installed app.
    for name in ("npm", "corepack"):
        path = node / "node_modules" / name
        if path.exists():
            shutil.rmtree(path)
    for name in ("npm", "npm.cmd", "npm.ps1", "npx", "npx.cmd", "npx.ps1", "corepack", "corepack.cmd", "corepack.ps1", "install_tools.bat", "nodevars.bat"):
        (node / name).unlink(missing_ok=True)
    # Upstream TypeScript build configs embed publisher checkout paths but are
    # not runtime inputs. Do not ship them or relax the relocatability validator.
    for config in (node / "node_modules").rglob("*tsconfig*.json"):
        if config.is_file() and not linked(config):
            config.unlink()
    run([node / "node.exe", "-e", "if(require('./node_modules/@hypit/hypit/package.json').version!=='0.3.2')process.exit(1); require('esbuild').transformSync('const a=1'); require('koffi')"], node, env, "Native Node dependency load")


def native_cpu(path):
    with path.open("rb") as f:
        header = f.read(4096)
    if len(header) < 64 or header[:2] != b"MZ":
        raise BuildError("Non-PE native Windows payload")
    offset = struct.unpack_from("<I", header, 60)[0]
    if offset + 6 > len(header) or header[offset:offset + 4] != b"PE\0\0":
        raise BuildError("Invalid native Windows payload")
    return struct.unpack_from("<H", header, offset + 4)[0]


def remove_build_bytecode(root):
    # Only the exclusively-created kit; never follow links or remove source inputs.
    for parent, dirs, files in os.walk(root, topdown=False):
        for name in files:
            path = Path(parent) / name
            if path.suffix.lower() in (".pyc", ".pyo"):
                if linked(path):
                    raise BuildError("Linked bytecode in build output")
                path.unlink()
        for name in dirs:
            if name == "__pycache__":
                path = Path(parent) / name
                if linked(path):
                    raise BuildError("Linked cache in build output")
                shutil.rmtree(path)


def inventory(root):
    rows, budget = [], Budget()
    for parent, dirs, files in os.walk(root):
        for name in dirs + files:
            p = Path(parent) / name
            safe_parts(p.relative_to(root).as_posix())
            if linked(p) or not (p.is_dir() or p.is_file()):
                raise BuildError("Link/special file in completed runtime")
            if name == "__pycache__" or p.suffix.lower() in (".pyc", ".pyo"):
                raise BuildError("Bytecode/cache in completed runtime")
            budget.add(p.stat().st_size if p.is_file() else 0)
        for name in files:
            p = Path(parent) / name
            if p.suffix.lower() in (".exe", ".dll", ".pyd", ".node") and native_cpu(p) != 0x8664:
                raise BuildError("Foreign native payload in Windows runtime")
            rows.append(dict(path=p.relative_to(root).as_posix(), bytes=p.stat().st_size, sha256=digest(p)))
    return sorted(rows, key=lambda row: row["path"])


def write_json(path, data):
    path.write_text(json.dumps(data, indent=2, sort_keys=True) + "\n", encoding="utf-8")


def build(engine, licenses, output, model=None, cache=None):
    require_native()  # Must run before any download, mkdir or subprocess.
    lock = validate_lock(json.loads(Path(__file__).with_name("nexcut-windows-runtime-lock.json").read_text("utf-8")))
    engine, licenses = source(engine), source(licenses)
    cache = source(cache) if cache else None
    for name in LICENSES:
        if source(str(licenses / name), False).stat().st_size == 0:
            raise BuildError("Principal license notices must not be empty")
    model = source(model, False) if model else None
    if model:
        checked_file(model, lock["artifacts"]["model"])
    with output_tree(output, [engine, licenses, *([model] if model else [])]) as kit, tempfile.TemporaryDirectory(prefix="nexcut-runtime-build-") as scratch:
        prepare_engine(engine, kit / "engine", lock)  # Fail reviewed-input errors before network work.
        work = Path(scratch)
        downloads = work / "downloads"
        downloads.mkdir()
        paths = {key: build_input(row, downloads, cache) for key, row in lock["artifacts"].items() if key != "model" or not model}
        model = model or paths["model"]
        wheels = work / "wheels"
        wheels.mkdir()
        for row in lock["wheels"]:
            wheel = build_input(row, wheels, cache)
            # Preflight all wheel paths/expansion before giving them to pip.
            check = work / "wheel-check"
            extract_zip(wheel, check)
            shutil.rmtree(check)
        runtime = kit / "runtime"
        runtime.mkdir()
        python, node = runtime / "python", runtime / "node"
        extract_zip(paths["python"], python)
        extract_zip(paths["node"], node, "node-v24.20.0-win-x64")
        extract_zip(paths["chromium"], runtime / "chromium", "chrome-win64")
        ffmpeg = work / "ffmpeg"
        extract_zip(paths["ffmpeg"], ffmpeg)
        roots = list(ffmpeg.iterdir())
        if len(roots) != 1 or not roots[0].is_dir():
            raise BuildError("Unexpected FFmpeg archive root")
        for name in ("ffmpeg.exe", "ffprobe.exe"):
            copy_tree(roots[0] / "bin" / name, runtime / "ffmpeg" / name)
        copy_tree(model, kit / "engine/models/modnet/model.onnx")
        (kit / "licenses").mkdir()
        for name in LICENSES:
            copy_tree(licenses / name, kit / "licenses" / name)
        notices = kit / "licenses/upstream"
        notices.mkdir()
        for src, name in ((python / "LICENSE.txt", "PYTHON-LICENSE.txt"), (node / "LICENSE", "NODE-LICENSE.txt"), (paths["modelLicense"], "MODNET-LICENSE.txt"), (paths["chromiumLicense"], "CHROMIUM-LICENSE.txt")):
            copy_tree(src, notices / name)
        ff_notices = [p for p in roots[0].rglob("*") if p.is_file() and re.search(r"(?i)^(?:license|copying|copyright)", p.name)]
        if not ff_notices:
            raise BuildError("FFmpeg archive is missing original license notices")
        for p in ff_notices:
            copy_tree(p, notices / "ffmpeg" / p.relative_to(roots[0]))
        write_json(notices / "runtime-lock.json", lock)
        (notices / "PROVENANCE.txt").write_text("Private win32/x64 build; upstream URLs, SHA256 and versions: runtime-lock.json.\nOriginal wheel notices remain in runtime/python/Lib/site-packages/*.dist-info.\nChrome for Testing retains embedded chrome://credits; CHROMIUM-LICENSE.txt is the upstream principal notice.\nMODNet: Xenova/modnet immutable revision fa2fa546052fba4c08921230a26cc69a333fca12; Apache-2.0 original MODNet notice included.\nFFmpeg: GPL 8.1 static upstream archive; redistribution must comply with original GPL notices/source obligations.\n", encoding="utf-8")
        home = work / "home"
        home.mkdir()
        systemroot = os.environ.get("SYSTEMROOT", r"C:\Windows")
        env = dict(SYSTEMROOT=systemroot, WINDIR=systemroot, HOME=str(home), USERPROFILE=str(home), APPDATA=str(home), LOCALAPPDATA=str(home), TEMP=str(home), TMP=str(home), PATH=str(node) + os.pathsep + str(Path(systemroot) / "System32"), PYTHONDONTWRITEBYTECODE="1", HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1", npm_config_userconfig=str(work / "empty.npmrc"), npm_config_globalconfig=str(work / "global.npmrc"))
        install_python(python, wheels, paths["pip"], work, env, lock)
        install_node(node, kit / "engine", work, env)
        probe = "import sys,socket; socket.socket.connect=lambda *a,**k: (_ for _ in ()).throw(RuntimeError('offline')); import PIL.Image,cv2,pyJianYingDraft,pymediainfo,imageio,fontTools.subset,brotli,onnxruntime; from rapidocr_onnxruntime import RapidOCR; RapidOCR(); assert pymediainfo.MediaInfo.can_parse(); onnxruntime.InferenceSession(sys.argv[1],providers=['CPUExecutionProvider'])"
        run([python / "python.exe", "-I", "-B", "-c", probe, kit / "engine/models/modnet/model.onnx"], home, env, "Portable Python native imports/OCR/MediaInfo/MODNet", 180)
        for key, args in (("ffmpeg", ["-version"]), ("ffprobe", ["-version"]), ("node", ["--version"])):
            run([runtime / runtime_manifest()[key], *args], home, env, "Native " + key, 30)
        run([runtime / runtime_manifest()["node"], Path(__file__).with_name("probe-nexcut-browser.mjs"), runtime / runtime_manifest()["chromium"], home / "chrome-probe"], home, env, "Native chromium CDP", 90)
        write_json(runtime / "runtime.json", runtime_manifest())
        write_json(kit / "windows-kit.json", kit_metadata(lock))
        remove_build_bytecode(kit)
        write_json(kit / "checksums.json", inventory(kit))
    return kit_metadata(lock)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("engine", "licenses", "output"):
        parser.add_argument("--" + name, required=True)
    parser.add_argument("--cache", help="Optional verified build input cache; every byte still checked against lock")
    parser.add_argument("--model", help="Optional local MODNet file; must match the locked upstream digest")
    args = parser.parse_args()
    try:
        print(json.dumps(build(**vars(args)), sort_keys=True))
    except BuildError as exc:
        parser.exit(1, "Runtime producer: " + str(exc) + "\n")
    except Exception:
        parser.exit(1, "Runtime producer failed; inspect inputs/connectivity privately (sensitive diagnostics suppressed)\n")


if __name__ == "__main__":
    main()
