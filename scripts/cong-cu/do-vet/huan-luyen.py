"""Huấn luyện bộ dò vết của khung xem trực tiếp và ghi src/lib/capture/woundWeights.ts.

Dữ liệu không nằm trong kho mã. Tải về rồi truyền thư mục gốc:
  git clone --depth 1 https://github.com/uwm-bigdata/wound-segmentation /tmp/uwm
  pip install numpy scipy pillow scikit-learn
  python scripts/cong-cu/do-vet/huan-luyen.py /tmp/uwm /tmp/do-vet
Tập huấn luyện: Foot Ulcer Segmentation Challenge (train) và Medetec (train). Tập validation không tham gia huấn luyện,
được ghi ra /tmp/do-vet/{val,valz,da} cho scripts/cong-cu/do-vet/danh-gia.mjs.
"""
import glob
import os
import sys
import warnings
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import uniform_filter
from sklearn.neural_network import MLPClassifier

warnings.filterwarnings("ignore")
SIDE = 80  # phải trùng SIDE trong woundDetect.ts
TARGET = Path(__file__).resolve().parents[3] / "src/lib/capture/woundWeights.ts"


def shrink(image, mask, side):
    h, w = mask.shape
    scale = side / max(h, w)
    size = (max(8, round(w * scale)), max(8, round(h * scale)))
    return (np.asarray(Image.fromarray(image).resize(size, Image.BOX)),
            np.asarray(Image.fromarray(mask.astype("u1") * 255).resize(size, Image.BOX)) > 127)


def load(name):
    """Bỏ viền đen do bộ dữ liệu đệm thêm, thu cạnh dài còn 120 điểm như khung bám vết."""
    image = Image.open(name).convert("RGB")
    mask = np.asarray(Image.open(name.replace("images", "labels")).convert("L"))
    mask = mask > (0 if "Medetec" in name else 127)
    lit = np.asarray(image).max(2) > 12
    ys, xs = np.where(lit.mean(1) > 0.02)[0], np.where(lit.mean(0) > 0.02)[0]
    if len(ys) < 40 or len(xs) < 40:
        return None
    crop = np.s_[ys[0]:ys[-1] + 1, xs[0]:xs[-1] + 1]
    return shrink(np.asarray(image)[crop], mask[crop], 120)


def read(folder):
    names = sorted(glob.glob(str(folder / "images/*")))
    with ProcessPoolExecutor() as pool:
        return [x for x in pool.map(load, names, chunksize=20) if x]


def zoom(image, mask, rng):
    """Cắt ô vuông quanh vết để vết chiếm khoảng 3 đến 30% khung."""
    ys, xs = np.where(mask)
    if not len(ys):
        return None
    h, w = mask.shape
    side = min(h, w, max(24, int(np.sqrt(mask.sum() / np.exp(rng.uniform(np.log(0.03), np.log(0.3)))))))
    y = min(max(0, int(ys.mean() + rng.uniform(-0.2, 0.2) * side) - side // 2), h - side)
    x = min(max(0, int(xs.mean() + rng.uniform(-0.2, 0.2) * side) - side // 2), w - side)
    return image[y:y + side, x:x + side], mask[y:y + side, x:x + side]


def blur(channel, r):
    once = uniform_filter(channel, 2 * r + 1, mode="nearest")
    return uniform_filter(once, 2 * r + 1, mode="nearest")


def features(image):
    """17 đặc trưng, cùng thứ tự với probabilities() trong woundDetect.ts."""
    log = np.log(image.astype("f4") / 255 + 0.04)
    light = log.mean(2)
    out = []
    for c in (light, log[..., 0] - log[..., 1], log[..., 1] - log[..., 2]):
        near, mid, far = blur(c, 2), blur(c, 5), blur(c, 12)
        out += [c, c - near, near - mid, mid - far, c - c.mean()]
    out.append(np.sqrt(np.maximum(0, blur(light * light, 1) - blur(light, 1) ** 2)))
    h, w = light.shape
    yy, xx = np.mgrid[:h, :w]
    out.append(np.hypot((xx + 0.5) / w - 0.5, (yy + 0.5) / h - 0.5))
    return np.stack(out, -1).reshape(-1, 17).astype("f4")


def sample(photos, rng, previous):
    X, Y = [], []
    for image, mask in photos:
        # Đổi độ sáng và cân bằng trắng để trọng số không phụ thuộc máy chụp.
        image = np.clip(image * rng.uniform(0.55, 1.25) * rng.uniform(0.92, 1.08, 3), 0, 255).astype("u1")
        f, y = features(image), mask.ravel()
        inside, outside = np.where(y)[0], np.where(~y)[0]
        picks = [rng.choice(inside, 50)] if len(inside) else []
        if len(outside):
            if previous:
                model, mean, std = previous
                wrong = outside[model.predict_proba((f[outside] - mean) / std)[:, 1] > 0.6]
                if len(wrong):
                    picks.append(rng.choice(wrong, 40))
            picks.append(rng.choice(outside, 70))
        for i in picks:
            X.append(f[i])
            Y.append(y[i])
    return np.concatenate(X), np.concatenate(Y)


def dump(folder, photos):
    folder.mkdir(parents=True, exist_ok=True)
    for old in folder.glob("*.bin"):
        old.unlink()
    for i, (image, mask) in enumerate(photos):
        h, w = mask.shape
        (folder / f"{i}_{w}_{h}.bin").write_bytes(np.ascontiguousarray(image).tobytes() + mask.astype("u1").tobytes())


def main(source, work):
    challenge = source / "data/Foot Ulcer Segmentation Challenge"
    train = read(challenge / "train")
    validation = read(challenge / "validation")
    medetec = read(source / "data/Medetec_foot_ulcer_224/train")

    rng = np.random.RandomState(7)
    close = [c for c in (zoom(*p, rng) for p in validation) if c]
    dump(work / "val", validation)
    dump(work / "valz", [tuple(np.asarray(Image.fromarray(a).resize((120, 120))) for a in (i, m.astype("u1") * 255)) for i, m in close])
    corner = [(i[:min(m.shape) // 2, :min(m.shape) // 2], m[:min(m.shape) // 2, :min(m.shape) // 2]) for i, m in validation]
    dump(work / "da", [c for c in corner if not c[1].any()])

    rng = np.random.RandomState(5)
    zoomed = [c for c in (zoom(*p, rng) for p in train) if c]
    photos = [shrink(i, m, SIDE) for i, m in train + zoomed + medetec * 2]
    rng, previous = np.random.RandomState(0), None
    for _ in range(2):  # lượt hai học thêm các điểm lượt đầu báo nhầm
        X, Y = sample(photos, rng, previous)
        mean, std = X.mean(0), X.std(0)
        model = MLPClassifier((16,), max_iter=16, batch_size=512, learning_rate_init=0.003, alpha=1e-3, random_state=1)
        previous = (model.fit((X - mean) / std, Y), mean, std)

    (hidden, output), (bias, last) = model.coefs_, model.intercepts_
    row = lambda values: "[" + ",".join(f"{v:.4g}" for v in values) + "]"
    TARGET.write_text(
        "// Trọng số bộ phân loại điểm ảnh của woundDetect.ts: 17 đặc trưng màu, 16 nút ReLU, một đầu ra Sigmoid.\n"
        "// Tạo bằng scripts/cong-cu/do-vet/huan-luyen.py. Không sửa tay.\n"
        "export const HIDDEN: number[][] = [\n"
        + "".join(f"  {row(r)},\n" for r in (hidden / std[:, None]).T)
        + "];\n"
        + f"export const HIDDEN_BIAS = {row(bias - (mean / std) @ hidden)};\n"
        + f"export const OUTPUT = {row(output[:, 0])};\n"
        + f"export const OUTPUT_BIAS = {last[0]:.4g};\n", encoding="utf8")
    print(f"Đã ghi {TARGET} từ {len(photos)} ảnh, {len(Y)} điểm.")


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]))
