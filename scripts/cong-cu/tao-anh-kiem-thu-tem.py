"""15/12/2026: sinh ảnh kiểm thử có kích thước biết trước cho kiem-thu-hieu-chuan-tem.cjs (không phải ảnh lâm sàng).
python3 scripts/cong-cu/tao-anh-kiem-thu-tem.py <thư mục ra>
- ngang.png 1600x900, doc.png 900x1600, vuong.png 1000x1000: viền đỏ 8 px và bốn ô góc để kiểm ảnh bìa không bị cắt hay méo.
- tem-ngang.png 1600x900: tem 20x20 mm vẽ thành hình vuông 200 px (10 px/mm) xoay 20 độ, sát mép phải; vết hình elip;
  đoạn thẳng 400 px (40 mm) để kiểm ước tính. Tọa độ góc tem in ra JSON để kịch bản chạm đúng chỗ.
"""
import json, math, sys, os
from PIL import Image, ImageDraw
out = sys.argv[1]; os.makedirs(out, exist_ok=True)
def frame(w, h, name):
    im = Image.new('RGB', (w, h), (205, 170, 150)); d = ImageDraw.Draw(im)
    d.rectangle([0, 0, w - 1, h - 1], outline=(220, 0, 0), width=8)
    for x, y in [(0, 0), (w - 60, 0), (0, h - 60), (w - 60, h - 60)]: d.rectangle([x, y, x + 59, y + 59], fill=(0, 90, 200))
    d.ellipse([w * .35, h * .35, w * .65, h * .65], fill=(150, 40, 40))
    im.save(os.path.join(out, name))
frame(1600, 900, 'ngang.png'); frame(900, 1600, 'doc.png'); frame(1000, 1000, 'vuong.png')
W, H = 1600, 900
im = Image.new('RGB', (W, H), (205, 170, 150)); d = ImageDraw.Draw(im)
d.ellipse([500, 300, 900, 600], fill=(150, 40, 40))
cx, cy, half, a = 1440, 450, 100, math.radians(20)
corners = [(cx + (sx * math.cos(a) - sy * math.sin(a)) * half, cy + (sx * math.sin(a) + sy * math.cos(a)) * half) for sx, sy in [(-1, -1), (1, -1), (1, 1), (-1, 1)]]
d.polygon(corners, fill=(250, 250, 250), outline=(20, 20, 20))
d.line([(500, 450), (900, 450)], fill=(0, 0, 0), width=4)
im.save(os.path.join(out, 'tem-ngang.png'))
json.dump({'W': W, 'H': H, 'corners': [[x / W, y / H] for x, y in corners], 'line': [[500 / W, 450 / H], [900 / W, 450 / H]], 'lineMm': 40}, open(os.path.join(out, 'tem-ngang.json'), 'w'))
print('ok', [tuple(round(v, 1) for v in c) for c in corners])
