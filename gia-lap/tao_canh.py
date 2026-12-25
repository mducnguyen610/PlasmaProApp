"""Ảnh camera giả cho máy Android giả lập. Ảnh vết công khai (assets/public-wounds, CC BY 4.0) và tem vẽ theo mã màu thiết kế."""
import os, sys, math, random
from PIL.TiffImagePlugin import IFDRational
from PIL import Image, ImageDraw, ImageFilter
out = sys.argv[1]; os.makedirs(out, exist_ok=True)
goc = os.path.join(os.path.dirname(__file__), '..')
N = 1500
MAU = ['#EFEFEF','#858585','#383838','#BE4144','#E4B138','#428660','#802F42','#DB997D','#406DA5']
vet = Image.open(os.path.join(goc, 'assets/public-wounds/wound_main-1639.jpg')).convert('RGB').crop((48, 78, 288, 318)).resize((N, N), Image.LANCZOS)
rnd = random.Random(9)
van = Image.frombytes('L', (N // 2, N // 2), bytes(rnd.randrange(46) for _ in range(N * N // 4))).resize((N, N))

def canh(nghieng=0, dx=0, dy=0, loa=False):
    im = vet.copy(); im.paste((0, 0, 0), (0, 0), van)
    d = ImageDraw.Draw(im); co = 170; mm = co / 15; x, y = 1140, 200
    d.rectangle([x, y, x + co, y + co], fill='#F6F6F6'); d.rectangle([x + mm, y + mm, x + 14 * mm, y + 14 * mm], fill='#101010')
    for i, m in enumerate(MAU):
        a, b = x + (1 + 4.5 * (i % 3)) * mm, y + (1 + 4.5 * (i // 3)) * mm
        d.rectangle([a, b, a + 4 * mm, b + 4 * mm], fill=m)
    if loa:  # đốm lóa phủ một phần ô đỏ, bốn góc vẫn rõ
        g = Image.new('L', (N, N), 0); a, b = x + 3 * mm, y + 7.5 * mm
        ImageDraw.Draw(g).ellipse([a - 2.2 * mm, b - 2.4 * mm, a + 0.1 * mm, b + 0.6 * mm], fill=255)
        im.paste((255, 255, 255), (0, 0), g.filter(ImageFilter.GaussianBlur(2)))
    k = math.cos(math.radians(nghieng))
    nen = Image.new('RGB', (N, N), (201, 153, 124)); s = im.resize((round(N * k), N), Image.LANCZOS)
    nen.paste(s, ((N - s.width) // 2 + dx, dy)); return nen

def luu(ten, vuong, huong, dai=2000):
    """huong: thẻ hướng EXIF. Điểm ảnh lưu theo chiều cảm biến, như máy thật."""
    w, h = (N, dai) if huong in (1, 6, 8) else (dai, N)
    dung = Image.new('RGB', (w, h), (201, 153, 124)); dung.paste(vuong, ((w - N) // 2, (h - N) // 2))
    vuong.save(f'{out}/{ten}-dung.png')
    tho = {1: dung, 3: dung.transpose(Image.ROTATE_180), 6: dung.transpose(Image.ROTATE_90), 8: dung.transpose(Image.ROTATE_270)}[huong]
    # Phải là kiểu phân số như máy ảnh thật; kiểu số thực bị thư viện EXIF của Android bỏ qua.
    R = lambda a, b=1: IFDRational(a, b)
    ex = Image.Exif(); ex[0x0112] = huong; ex[0x010F] = 'MayThu'; ex[0x0110] = 'BIMAT-MODEL'; ex[0x0132] = '2026:12:25 10:00:00'
    i = ex.get_ifd(0x8769); i[0x829A] = R(1, 60); i[0x829D] = R(18, 10); i[0x8827] = 200; i[0x9204] = R(-1, 2); i[0xA403] = 0; i[0x9003] = '2026:12:25 10:00:00'
    g = ex.get_ifd(0x8825); g[1] = 'N'; g[2] = (R(21), R(0), R(17)); g[3] = 'E'; g[4] = (R(105), R(50), R(45))
    tho.save(f'{out}/{ten}.jpg', quality=95, exif=ex)

luu('1', canh(), 6)
luu('2loa', canh(25, 40, 60, True), 6)
luu('2', canh(25, 40, 60), 8)
luu('3', canh(32, -60, 70), 3)
luu('4', canh(38, 30, -60), 1)
luu('5', canh(28, -40, 110), 6, dai=N)  # ảnh vuông có thẻ hướng
