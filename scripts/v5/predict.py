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


# Trùng với V5Scales.java.
SCALES = (0.25, 0.4, 0.6, 1.0)
WOUND_SIDE = 50
MIN_AREA_FRACTION = 0.0002


def prepare(image, scale=1.0):
    image = ImageOps.exif_transpose(image).convert("RGB")
    k = SIDE * scale / max(image.size)
    w, h = [max(1, int(d * k + 0.5)) for d in image.size]
    x, y = (SIDE - w) // 2, (SIDE - h) // 2
    canvas = Image.new("RGB", (SIDE, SIDE))
    canvas.paste(image.resize((w, h), Image.Resampling.BILINEAR), (x, y))
    rgb = np.asarray(canvas, dtype=np.float32).transpose(2, 0, 1)[None] / 255
    return np.ascontiguousarray(rgb), (x, y, w, h)


def infer(session, image, scale):
    rgb, (x, y, w, h) = prepare(image, scale)
    prob, = session.run(["probability"], {"rgb": rgb})
    if prob.shape != (1, 1, SIDE, SIDE) or not np.all((prob >= 0) & (prob <= 1)):
        raise ValueError("Invalid V5 output")
    return prob[0, 0, y:y+h, x:x+w]


def largest_extent(mask):
    """Cạnh dài của vùng liên thông lớn nhất so với cạnh dài của ảnh. 0 khi không có vùng đủ lớn."""
    left = mask.copy()
    h, w = mask.shape
    most, extent = 0, 0
    for sy, sx in zip(*np.nonzero(mask)):
        if not left[sy, sx]:
            continue
        left[sy, sx] = False
        cells = [(sy, sx)]
        for y, x in cells:
            for v, u in ((y, x - 1), (y, x + 1), (y - 1, x), (y + 1, x)):
                if 0 <= v < h and 0 <= u < w and left[v, u]:
                    left[v, u] = False
                    cells.append((v, u))
        if len(cells) > most:
            most = len(cells)
            ys, xs = zip(*cells)
            extent = max(max(xs) - min(xs), max(ys) - min(ys)) + 1
    return extent / max(w, h) if most >= MIN_AREA_FRACTION * mask.size else 0


def predict(session, image):
    """Lượt đầu tìm vết trên ảnh thu nhỏ, lượt sau đưa vết về cỡ mạng nhận tốt."""
    _, (_, _, w, h) = prepare(image)

    def enlarge(prob):
        return np.asarray(Image.fromarray(prob).resize((w, h), Image.Resampling.BILINEAR)) >= 0.5

    coarse = infer(session, image, SCALES[0])
    extent = largest_extent(coarse >= 0.5)
    scale = min(SCALES, key=lambda s: abs(np.log(s * extent * SIDE / WOUND_SIDE))) if extent else 1.0
    mask = enlarge(coarse)
    if scale != SCALES[0]:
        fine = enlarge(infer(session, image, scale))
        if fine.any() or not extent:
            mask = fine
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
