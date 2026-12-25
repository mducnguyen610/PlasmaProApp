import sys, glob, os, platform; sys.path.insert(0, 'scripts/v5')
import numpy as np, predict as P, onnxruntime as ort
from PIL import Image
print(platform.machine(), ort.__version__)
for th in (2,):
    o = ort.SessionOptions(); o.intra_op_num_threads = th
    s = ort.InferenceSession(P.model_bytes(), o, providers=['CPUExecutionProvider'])
    for f in sorted(glob.glob('assets/public-wounds/*.jpg')):
        im = Image.open(f)
        for k in P.SCALES:
            for xoay in (0, 90, 180, 270):
                for j in (0, 1, 2, 3):
                    v = im.convert('RGB').rotate(xoay).resize((im.width - 7 * j, im.height - 7 * j))
                    p, = s.run(['probability'], {'rgb': P.prepare(v, k)[0]})
                    a, b, n = float(np.nanmin(p)), float(np.nanmax(p)), int(np.isnan(p).sum())
                    if a < 0 or b > 1 or n: print(os.path.basename(f), k, xoay, j, repr(a), repr(b), 'nan', n, 'ngoài', int(((p < 0) | (p > 1)).sum()))
print('xong')
