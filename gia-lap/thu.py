import json, os, re, subprocess, sys, time, traceback
import uiautomator2 as u2
from PIL import Image, ImageOps
import numpy as np
PKG = 'vn.edu.hust.plasmapro'; CANH, OUT = sys.argv[1], sys.argv[2]; os.makedirs(OUT, exist_ok=True)
DB = f'/data/data/{PKG}/databases/RKStorage'; kq = []
def adb(*a, text=True): return subprocess.run(['adb', *a], capture_output=True, text=text, timeout=120).stdout
def sql(q): return adb('shell', f"sqlite3 {DB} \"{q}\"").strip()
def dat(ten, ok, ct=''): kq.append((ten, bool(ok), str(ct))); print('ĐẠT' if ok else 'TRƯỢT', ten, ct, flush=True)
def dulieu():
    adb('shell', f"sqlite3 {DB} \"select value from catalystLocalStorage where key='plasmapro.demo.v2'\" > /data/local/tmp/kho.json")
    adb('pull', '/data/local/tmp/kho.json', '/tmp/kho.json')
    try: return json.load(open('/tmp/kho.json'))
    except Exception: return {}
def cam(ten): adb('push', f'{CANH}/{ten}.jpg', '/data/local/tmp/anh-gia.jpg'); adb('shell', 'chmod 644 /data/local/tmp/anh-gia.jpg'); time.sleep(4)
n = 0
def chup_man(ten):
    global n; n += 1
    try: d.screenshot().convert('RGB').resize((540, 1200)).save(f'{OUT}/{n:02d}-{ten}.jpg', quality=80); open(f'{OUT}/{n:02d}-{ten}.xml', 'w').write(d.dump_hierarchy())
    except Exception as e: print('chụp màn lỗi', e)
def cho(f, t=30):
    het = time.time() + t
    while time.time() < het:
        try:
            if d(resourceId='android:id/aerr_wait').exists: print('hệ điều hành báo treo:', d(resourceId='android:id/alertTitle').get_text()); d(resourceId='android:id/aerr_wait').click()
            v = f()
            if v: return v
        except Exception as e: print('…', type(e).__name__)
        time.sleep(1)
    return None
def co(chu): return chu in d.dump_hierarchy()
def tid(t): return d(resourceIdMatches=f'(.*:id/)?{t}')
def nut(t): return d(descriptionMatches=f'{t}.*') if d(descriptionMatches=f'{t}.*').exists else d(textMatches=f'{t}.*')
def bam(x, t=20):
    assert cho(lambda: x().exists, t), 'không thấy nút'
    x().click()
def nhap():
    x = [s for s in dulieu().get('captureDrafts') or [] if s.get('shots')]
    return max(x, key=lambda s: s['updatedAt'])['shots'] if x else []

d = u2.connect(); d.settings['wait_timeout'] = 5; d.jsonrpc.setConfigurator({'waitForIdleTimeout': 0, 'waitForSelectorTimeout': 0})
try:
    cam('1')
    adb('shell', 'monkey', '-p', PKG, '-c', 'android.intent.category.LAUNCHER', '1')
    assert cho(lambda: tid('demo-doctor').exists or co('demo-doctor'), 90), 'không mở được màn đầu'
    chup_man('mo-dau'); tid('demo-doctor').click()
    assert cho(lambda: dulieu().get('accounts'), 60), 'chưa có dữ liệu'
    time.sleep(3); chup_man('bac-si'); adb('shell', 'am', 'force-stop', PKG)
    for a in dulieu()['accounts']: sql(f"insert or replace into catalystLocalStorage values('plasmapro.capture.training.v5.{a['id']}','done')")
    sql("insert or replace into catalystLocalStorage values('plasmapro.capture.guidance.v1','off')")
    adb('shell', 'am', 'start', '-W', '-a', 'android.intent.action.VIEW', '-d', "'plasmapro://guided-capture?woundId=w-1'", PKG)
    time.sleep(12); chup_man('mo-chup')
    if tid('demo-doctor').exists:
        tid('demo-doctor').click(); time.sleep(5)
        adb('shell', 'am', 'start', '-W', '-a', 'android.intent.action.VIEW', '-d', "'plasmapro://guided-capture?woundId=w-1'", PKG); time.sleep(6)
    bam(lambda: nut('Chụp toàn vết'), 40)
    dat('Mở được buồng chụp', cho(lambda: tid('nut-chup-bo').exists, 60)); time.sleep(6); chup_man('buong-chup')
    def chup(canh, so, thay=False):
        cu = [s['key'] for s in nhap()]
        cam(canh)
        if nut('Tạm dừng tự chụp').exists: nut('Tạm dừng tự chụp').click()
        # Máy giả lập chậm nên cổng điều kiện lúc mở lúc khóa: chỉ bấm khi nút mở, rồi chờ ảnh vào bộ.
        moi = lambda: (lambda s: s if len(s) >= so and [x['key'] for x in s] != cu else None)(nhap())
        chup_man(f'truoc-{canh}'); ok = None; het = time.time() + 150; lan = 0
        while not ok and time.time() < het:
            if d(resourceIdMatches='(.*:id/)?nut-chup-bo', enabled=True).click_exists(timeout=8): lan += 1
            ok = cho(moi, 12)
        print('   số lần bấm', lan, '' if ok else re.findall(r'(?:text|content-desc)="([^"]{4,})"', d.dump_hierarchy()))
        time.sleep(3); chup_man(f'sau-{canh}'); return ok
    def kiem(canh, i):
        s = nhap()[i]; c = s['capture']; uri = s['uri'].replace('file://', '')
        adb('pull', uri, '/tmp/a.jpg'); a = Image.open('/tmp/a.jpg'); the = a.getexif().get(0x0112, 1)
        goc = np.asarray(Image.open(f'{CANH}/{canh}-dung.png').convert('L').resize((150, 150)), float)
        xoay = [np.corrcoef(goc.ravel(), np.asarray(a.convert('L').resize((150, 150)).rotate(r), float).ravel())[0, 1] for r in (0, 90, 180, 270)]
        a.convert('RGB').resize((500, 500)).save(f'{OUT}/anh-luu-{canh}.jpg', quality=85)
        dat(f'Ảnh {canh}: vuông 1500 và khớp kích thước ghi', a.size == (1500, 1500) == (c['width'], c['height']), (a.size, c['width'], c['height']))
        dat(f'Ảnh {canh}: đúng chiều, không cắt lệch', xoay[0] > .99 and the == 1, f'tương quan 0/90/180/270 = {[round(float(x), 3) for x in xoay]}, thẻ hướng {the}')
        e = (c.get('shutter') or {}).get('exposure')
        dung = dict(timeS=1/60, iso=200, fNumber=1.8, biasEv=-.5)
        dat(f'Ảnh {canh}: thông số phơi sáng', e and e['whiteBalance'] == 'auto' and all(e[k] is not None and abs(e[k] - v) < 1e-3 for k, v in dung.items()), e)
        dat(f'Ảnh {canh}: EXIF riêng tư không vào hồ sơ và tệp ảnh', 'BIMAT' not in json.dumps(s) and b'BIMAT' not in open('/tmp/a.jpg', 'rb').read() and not a.getexif().get_ifd(0x8825))
        f = c.get('framing') or {}
        print('   chế độ', c['mode'], c['gate']['profile'], 'tem', f.get('stamps'), 'màu', (f.get('color') or {}).get('status'), (f.get('color') or {}).get('reason'), 'vết', (c.get('wound') or {}).get('detector'))
        return f
    CB = 'màu tem không dùng được'
    dat('Ảnh 1 được nhận', chup('1', 1)); f = kiem('1', 0); dat('Tem rõ: không cảnh báo màu', not co(CB) and f['color']['status'] == 'estimated')
    dat('Ảnh 2 lóa được nhận', chup('2loa', 2)); f = kiem('2loa', 1); dat('Tem lóa: có cảnh báo màu', co(CB) and f['color']['reason'] == 'quality')
    bam(lambda: tid('chup-lai-canh-bao')); time.sleep(8); chup_man('chup-lai')
    dat('Chụp lại thay ảnh 2', chup('2', 2)); kiem('2', 1); dat('Chụp lại xong thì hết cảnh báo màu', not co(CB))
    for i, c in enumerate(['3', '4', '5'], 3):
        dat(f'Ảnh {i} được nhận', chup(c, i)); kiem(c, i - 1); dat(f'Ảnh {i}: không cảnh báo màu', not co(CB))
        if tid('tiep-tuc-canh-bao').exists: tid('tiep-tuc-canh-bao').click(); time.sleep(2)
    time.sleep(8); chup_man('sau-bo')
    dat('Đủ bộ 5 ảnh', len(nhap()) == 5)
except Exception:
    traceback.print_exc(); traceback.print_exc(file=open(f'{OUT}/loi.txt', 'w')); chup_man('loi'); dat('Chạy hết kịch bản', False, 'xem loi.txt')
json.dump(kq, open(f'{OUT}/ket-qua.json', 'w'), ensure_ascii=False, indent=1)
print(f"Kết quả: {sum(k[1] for k in kq)}/{len(kq)} đạt"); sys.exit(any(not k[1] for k in kq))
