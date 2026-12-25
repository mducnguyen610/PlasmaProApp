# Tỉ lệ ảnh bị V5Engine.java hiện tại (0 ≤ p ≤ 1, chỉ xét phần ảnh) loại trên ARM, theo đúng các lượt chạy.
import sys, glob, platform; sys.path.insert(0, 'scripts/v5')
import numpy as np, predict as P, onnxruntime as ort
from PIL import Image
o = ort.SessionOptions(); o.intra_op_num_threads = 2
s = ort.InferenceSession(P.model_bytes(), o, providers=['CPUExecutionProvider'])
ngoai = []; loi = 0; tong = 0
goc = P.infer
def infer(ses, im, k):
    rgb, (x, y, w, h) = P.prepare(im, k); p, = ses.run(['probability'], {'rgb': rgb}); c = p[0, 0, y:y+h, x:x+w]
    ngoai.append((float(np.nanmin(c)), float(np.nanmax(c)), int(np.isnan(c).sum()))); return np.clip(c, 0, 1)
P.infer = infer
for f in sorted(glob.glob('assets/public-wounds/*.jpg')):
    im = Image.open(f).convert('RGB'); a = 0
    for xoay in (0, 90, 180, 270):
        for j in range(5):
            ngoai.clear(); P.predict(s, im.rotate(xoay).resize((im.width - 7 * j, im.height - 7 * j)))
            sai = any(p < 0 or q > 1 or n for p, q, n in ngoai); a += sai; tong += 1; loi += sai
    print(f[-8:], a, '/ 20', flush=True)
print(platform.machine(), 'bị loại', loi, '/', tong)
