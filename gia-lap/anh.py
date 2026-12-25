import sys, os
from PIL import Image
o = sys.argv[1]; os.makedirs(o, exist_ok=True)
p = 'assets/public-wounds/'
for f in sorted(os.listdir(p)):
    if f.endswith('.jpg'): Image.open(p + f).convert('RGB').save(f'{o}/{f[11:-4]}.png')
a = Image.open(p + 'wound_main-1639.jpg').convert('RGB'); T = Image.Transpose
for h, t in {2: T.FLIP_LEFT_RIGHT, 3: T.ROTATE_180, 6: T.ROTATE_90, 8: T.ROTATE_270}.items():
    e = Image.Exif(); e[0x112] = h; a.transpose(t).save(f'{o}/huong{h}.jpg', quality=98, exif=e)
k = 4032 / max(a.size); a.resize((round(a.width * k), round(a.height * k)), Image.LANCZOS).save(f'{o}/lon có dấu.jpg', quality=92)
