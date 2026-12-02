"""Offline native dependency probe; invoked only by the Windows assembler."""
import json
from pathlib import Path
import socket
import subprocess
import sys


def deny_network(*args, **kwargs):
    raise RuntimeError("Network forbidden in Windows runtime probe")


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
