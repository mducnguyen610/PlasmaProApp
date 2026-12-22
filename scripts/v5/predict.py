"""Reference pipeline for the Android V5 adapter. Use public test images only."""
import argparse
import hashlib
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps

HASH = "2d5674ae42736916974ef6c57fc8d3e5ca8e748a8081a3d2f7cd3979f856cc15"
ASSETS = Path(__file__).resolve().parents[2] / "modules/plasma-seg/android/src/main/assets/plasmaseg"
SIDE = 512


def model_bytes():
    model = b"".join((ASSETS / f"v5.part{i}").read_bytes() for i in range(10))
    if hashlib.sha256(model).hexdigest() != HASH:
        raise ValueError("Invalid V5 model")
    return model


def prepare(image):
    image = ImageOps.exif_transpose(image).convert("RGB")
    scale = SIDE / max(image.size)
    w, h = [max(1, int(d * scale + 0.5)) for d in image.size]
    x, y = (SIDE - w) // 2, (SIDE - h) // 2
    canvas = Image.new("RGB", (SIDE, SIDE))
    canvas.paste(image.resize((w, h), Image.Resampling.BILINEAR), (x, y))
    rgb = np.asarray(canvas, dtype=np.float32).transpose(2, 0, 1)[None] / 255
    return np.ascontiguousarray(rgb), (x, y, w, h)


def predict(session, image):
    rgb, (x, y, w, h) = prepare(image)
    prob, = session.run(["probability"], {"rgb": rgb})
    if prob.shape != (1, 1, SIDE, SIDE) or not np.all((prob >= 0) & (prob <= 1)):
        raise ValueError("Invalid V5 output")
    mask = prob[0, 0, y:y+h, x:x+w] >= 0.5
    return Image.fromarray(mask.astype("uint8") * 255)


if __name__ == "__main__":
    import onnxruntime as ort
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("image", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    session = ort.InferenceSession(model_bytes(), providers=["CPUExecutionProvider"])
    with Image.open(args.image) as image:
        result = predict(session, image)
    with args.output.open("xb") as dest:
        result.save(dest, "PNG")
