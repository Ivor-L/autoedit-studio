"""Offline native dependency probe; invoked only by the Windows assembler."""
import json
from pathlib import Path
import socket
import subprocess
import sys


def deny_network(*args, **kwargs):
    raise RuntimeError("Network forbidden in Windows runtime probe")


original_connect = socket.socket.connect
original_getaddrinfo = socket.getaddrinfo
original_create_connection = socket.create_connection
socket.socket.connect = deny_network
socket.socket.connect_ex = deny_network
socket.create_connection = deny_network
socket.getaddrinfo = deny_network
sys.dont_write_bytecode = True
root, home = (Path(p).resolve() for p in sys.argv[1:3])
assert sys.platform == "win32" and sys.version.split()[0] == sys.argv[3]
assert Path(sys.executable).resolve().is_relative_to(root / "runtime")
assert Path(sys.prefix).resolve().is_relative_to(root / "runtime")
config = json.loads((root / "runtime/runtime.json").read_text("utf-8"))

import cv2
import fontTools.subset
import imageio.v3
import numpy as np
import onnxruntime as ort
import PIL.Image
import pyJianYingDraft
from pymediainfo import MediaInfo
from rapidocr_onnxruntime import RapidOCR

# Instantiates the bundled OCR models and exercises native ONNX CPU inference.
image = np.full((128, 512, 3), 255, dtype=np.uint8)
cv2.putText(image, "NEXCUT 2026", (15, 80), cv2.FONT_HERSHEY_SIMPLEX, 1.4, (0, 0, 0), 2)
recognized, _ = RapidOCR()(image)
assert recognized and any("NEXCUT" in row[1].upper().replace(" ", "") for row in recognized)
model = root / "models/modnet/model.onnx"
session = ort.InferenceSession(str(model), providers=["CPUExecutionProvider"])
input_info = session.get_inputs()[0]
shape = [d if isinstance(d, int) and d > 0 else (1 if i == 0 else 3 if i == 1 else 512)
         for i, d in enumerate(input_info.shape)]
matte = session.run(None, {input_info.name: np.zeros(shape, dtype=np.float32)})[0]
assert matte.size > 0 and np.isfinite(matte).all()

# Exercise FFmpeg encode/decode and real MediaInfo DLL load, not just find_spec.
clip = home / "synthetic.mp4"
subprocess.run([str(root / "runtime" / config["ffmpeg"]), "-v", "error", "-f", "lavfi", "-i",
                "color=c=blue:s=64x64:r=5:d=0.4", "-an", "-c:v", "libx264", "-pix_fmt", "yuv420p", str(clip)],
               check=True, capture_output=True, timeout=30)
info = MediaInfo.parse(str(clip))
assert any(track.track_type == "Video" and track.width == 64 for track in info.tracks)
still = home / "synthetic.png"
PIL.Image.fromarray(image).save(still)
assert imageio.v3.imread(still).shape == image.shape
decoded = subprocess.run([str(root / "runtime" / config["ffmpeg"]), "-v", "error", "-i", str(clip),
                          "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
                         check=True, capture_output=True, timeout=30)
assert len(decoded.stdout) == 64 * 64 * 3
print("PASS native Windows Python/OCR/MODNet/media imports and inference")

# Exercise actual engine import/startup before spending time compiling installers.
import os
import secrets
import time
import urllib.request
owner = secrets.token_hex(32)
with socket.socket() as listener:
    listener.bind(("127.0.0.1", 0))
    port = listener.getsockname()[1]
engine_log = home / "engine-startup-private.log"
bootstrap = "import runpy,socket,sys; original=socket.socket.connect; socket.socket.connect=lambda s,a: original(s,a) if isinstance(a,tuple) and a[0] in ('127.0.0.1','::1','localhost') else (_ for _ in ()).throw(RuntimeError('offline')); entry=sys.argv[1];sys.argv=sys.argv[1:];runpy.run_path(entry,run_name='__main__')"
with engine_log.open("w", encoding="utf-8") as log:
    child = subprocess.Popen([sys.executable, "-I", "-B", "-c", bootstrap, str(root / "tools/engine.py"), "--port", str(port), "--data-root", str(home), "--owner-token-stdin"], cwd=home, env=dict(os.environ), stdin=subprocess.PIPE, stdout=log, stderr=log, text=True)
    child.stdin.write(owner + "\n")
    child.stdin.close()
    socket.socket.connect = original_connect
    socket.getaddrinfo = original_getaddrinfo
    socket.create_connection = original_create_connection
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    end = time.monotonic() + 30
    try:
        while True:
            if child.poll() is not None:
                log.flush()
                raise RuntimeError("Native engine startup exited: " + engine_log.read_text("utf-8", errors="replace")[-12000:])
            try:
                with opener.open(f"http://127.0.0.1:{port}/api/health", timeout=1) as response:
                    health = json.load(response)
                if health.get("ready"):
                    break
            except OSError:
                pass
            if time.monotonic() > end:
                raise RuntimeError("Native engine health timeout: " + engine_log.read_text("utf-8", errors="replace")[-12000:])
            time.sleep(.1)
        assert health["root"] == str(home) and health["service"] == "nexcut-editing-engine" and health["pid"] == child.pid
        request = urllib.request.Request(f"http://127.0.0.1:{port}/api/runtime/shutdown", data=b"{}", headers={"Content-Type": "application/json", "X-NexCut-Engine-Owner": owner}, method="POST")
        with opener.open(request, timeout=3) as response:
            assert response.status == 200
        assert child.wait(timeout=10) == 0
    finally:
        if child.poll() is None:
            child.terminate()
            child.wait(timeout=10)
print("PASS native Windows engine offline startup/health/authorized shutdown")
