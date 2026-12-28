"""Sinh video camera giả cho kịch bản kiểm thử giao diện (không phải ảnh lâm sàng của dự án).

python3 scripts/cong-cu/tao-camera-gia.py <thư mục ra>
Cần Pillow và ffmpeg. Nền là ảnh vết thương công khai trong assets/public-wounds, dán tem 9 ô màu 15 mm.
- wound.y4m: một tem, chụp toàn vết.
- two.y4m: hai tem, chụp từng phần.
- blur.y4m: một tem, ảnh mờ để kiểm tra bị từ chối.
"""
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

SOURCE = Path(__file__).resolve().parents[2] / 'assets/public-wounds/wound_main-1639.jpg'
# Màu lấy từ STAMP_SRGB trong src/lib/capture/stampDetect.test.ts.
STAMP = ['#EFEFEF', '#858585', '#383838', '#BE4144', '#E4B138', '#428660', '#802F42', '#DB997D', '#406DA5']
WIDTH, HEIGHT, STAMP_PX = 1080, 1440, 210


def stamp():
    k = 20
    image = Image.new('RGB', (15 * k, 15 * k), 'white')
    draw = ImageDraw.Draw(image)
    draw.rectangle([k, k, 14 * k - 1, 14 * k - 1], fill='#101010')
    for index, color in enumerate(STAMP):
        x, y = k + index % 3 * 4.5 * k, k + index // 3 * 4.5 * k
        draw.rectangle([x, y, x + 4 * k - 1, y + 4 * k - 1], fill=color)
    return image.resize((STAMP_PX, STAMP_PX), Image.LANCZOS)


def main(out):
    out.mkdir(parents=True, exist_ok=True)
    source = Image.open(SOURCE).convert('RGB')
    scale = max(WIDTH / source.width, HEIGHT / source.height)
    size = (int(source.width * scale) + 1, int(source.height * scale) + 1)
    scene = source.resize(size).crop((0, 0, WIDTH, HEIGHT))
    for name, places, blur in [('wound', [(760, 960)], 0), ('two', [(80, 960), (790, 200)], 0), ('blur', [(760, 960)], 12)]:
        image = scene.copy()
        for place in places:
            image.paste(stamp(), place)
        if blur:
            image = image.filter(ImageFilter.GaussianBlur(blur))
        still = out / f'{name}.png'
        image.save(still)
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-loop', '1', '-i', still, '-t', '0.4', '-r', '15',
                        '-pix_fmt', 'yuv420p', out / f'{name}.y4m'], check=True)
        still.unlink()


if __name__ == '__main__':
    main(Path(sys.argv[1]))
