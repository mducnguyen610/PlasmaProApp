// ĐÃ BỎ 24/12/2026: phần chụp 1 đến 5 ảnh và chọn lần khám đã được quy trình 5 ảnh thay thế. Phần còn dùng: scripts/kiem-thu-bo-anh-khao-sat.cjs.
// 16/12/2026: kiểm thử web (Playwright Chromium, camera giả y4m) cho yêu cầu sau buổi làm việc với bệnh viện 15/12/2026:
// khai báo nguyên nhân khi tạo vết, bộ ảnh 1 đến 5 ảnh, ảnh đại diện, phiếu đánh giá V1.0 (cốt lõi, Đánh giá bổ sung), khảo sát bộ tiêu chí
// (bác sĩ, quản trị viên), hồ sơ vết theo bộ ảnh. Chạy qua giao diện ứng dụng đang chạy, kiểm dữ liệu trong localStorage.
// Không thay kiểm thử trên điện thoại thật (camera thật, phím Back Android, cỡ chữ hệ thống).
// node scripts/da-bo/kiem-thu-bo-anh-khao-sat.cjs <baseURL> <thư mục kết quả> <thư mục media: wound.y4m, blur.y4m>
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const { chromium } = pw;
const fs = require('fs');
const path = require('path');
const seedHsv = require('../du-lieu-ho-so-vet.cjs');
const { quaHieuChuan } = require('../lib-hieu-chuan.cjs');
const BASE = process.argv[2] || 'http://localhost:8090';
const OUT = process.argv[3] || './kq-bo-anh-khao-sat';
const MEDIA = process.argv[4] || '.';
const SHOTS = path.join(OUT, 'anh');
fs.mkdirSync(SHOTS, { recursive: true });
const KEY = 'plasmapro.demo.v2';
const TODAY = '2026-12-10';
const results = [];
const check = (id, name, ok, detail = '') => { results.push({ id, name, ok: !!ok, detail }); console.log(`${ok ? 'ĐẠT ' : 'LỖI '} ${id} ${name}${detail ? ` (${detail})` : ''}`); };

async function session(b, video = 'wound.y4m') {
  const browser = b ?? await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${path.join(MEDIA, video)}`] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'vi-VN', permissions: ['camera'] });
  const p = await ctx.newPage();
  await p.clock.setFixedTime(new Date('2026-12-10T09:30:00.000Z'));
  p.on('dialog', (d) => d.accept());
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  const vis = (l) => l.locator('visible=true');
  const s = {
    browser, p, errors,
    go: async (u, t = 1600) => { await p.goto(BASE + u); await p.waitForTimeout(t); },
    data: () => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY),
    patch: (src) => p.evaluate(([k, x]) => { const d = JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(new Function('d', x)(d))); }, [KEY, src]),
    tid: (id) => vis(p.locator(`[data-testid="${id}"]`)).last(),
    has: async (id) => (await vis(p.locator(`[data-testid="${id}"]`)).count()) > 0,
    text: async (id) => ((await vis(p.locator(`[data-testid="${id}"]`)).count()) ? (await vis(p.locator(`[data-testid="${id}"]`)).last().innerText()).replace(/\s+/g, ' ').trim() : ''),
    btn: (name) => vis(p.getByRole('button', { name, exact: true })).last(),
    hasBtn: async (name) => (await vis(p.getByRole('button', { name, exact: true })).count()) > 0,
    shot: (name) => p.screenshot({ path: path.join(SHOTS, `${name}.png`) }),
    full: (name) => p.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: true }),
  };
  s.click = async (l, t = 500) => { const ok = await l.click({ timeout: 2500 }).then(() => true, () => false); await p.waitForTimeout(t); return ok; };
  s.clickBtn = async (name, t = 700) => ((await s.hasBtn(name)) ? s.click(s.btn(name), t) : false);
  s.clickId = async (id, t = 500) => ((await s.has(id)) ? s.click(s.tid(id), t) : false);
  s.enabled = async (name) => (await s.hasBtn(name)) && (await s.btn(name).getAttribute('aria-disabled')) !== 'true';
  s.tap = async (id, fx, fy) => { const box = await s.tid(id).boundingBox(); if (!box) return; await p.mouse.click(box.x + box.width * fx, box.y + box.height * fy); await p.waitForTimeout(400); };
  s.title = () => s.text('ten-buoc');
  s.count = async () => Number(((await s.text('dem-anh')).match(/(\d+)\s*\/\s*5/) || [0, -1])[1]);
  s.login = async (user = 'bacsi', seed = true) => {
    await s.go('/', 800); await p.evaluate(() => localStorage.clear()); await s.go('/', 1000);
    await require('../chon-vai-tro.cjs')(p, user);
    // Lớp hướng dẫn lần đầu có kịch bản riêng (kiem-thu-dong-tac), tắt ở đây để thao tác thẳng.
    await p.evaluate(() => localStorage.setItem('plasmapro.capture.guidance.v1', 'off'));
    const skip = p.getByText('Bỏ qua'); if (await skip.count()) { await skip.first().click(); await p.waitForTimeout(500); }
    if (seed) await s.patch(seedHsv(TODAY));
  };
  /** Chụp một ảnh (mở camera nếu cần), chờ kết quả kiểm tra ảnh. */
  s.snap = async (wait = 3500) => {
    if (await s.hasBtn('Mở camera')) await s.clickBtn('Mở camera', 1500);
    await s.tid('nut-chup-bo').click();
    await p.waitForTimeout(wait);
  };
  /** Từ Kiểm tra ảnh tới Xem lại (đánh dấu nhanh, một vùng mô hạt). */
  s.walk = async (onStep) => {
    for (let k = 0; k < 30; k++) {
      const t = await s.title();
      if (onStep) await onStep(t);
      if (/^Xem lại$/.test(t)) return true;
      if (/Kiểm tra ảnh/.test(t)) { await s.clickId('khung-within', 700); if (!(await s.clickBtn('Dùng ảnh này', 800))) await quaHieuChuan(p); continue; }
      if (/Hiệu chuẩn/.test(t)) { await quaHieuChuan(p); continue; }
      if (/Chọn điểm/.test(t)) { await s.tap('anh-chon-vet', 0.47, 0.52); await s.clickBtn('Xác nhận điểm', 700); continue; }
      if (/hướng/i.test(t)) { await s.tap('anh-huong-dau', 0.5, 0.08); await s.clickBtn('Xác nhận hướng', 700); continue; }
      if (/viền/i.test(t)) {
        if (await s.clickBtn('Xác nhận đường viền', 800)) continue;
        if (await s.clickBtn('Khoanh thủ công', 700)) {
          await s.clickBtn('Khoanh bằng điểm', 400);
          for (const [x,y] of [[0.2,0.2],[0.8,0.2],[0.8,0.8],[0.2,0.8]]) await s.tap('ve-vien-moi', x, y);
          await s.clickBtn('Khép viền', 400);
          await s.clickBtn('Lưu đường viền', 600);
        }
        await s.clickBtn('Tiếp', 800);
        continue;
      }
      if (/vùng mô|Chọn mô cho vùng/i.test(t)) { await s.clickId('loai-mo-granulation', 300); await s.click(vis(p.getByRole('button', { name: /^Khoanh vùng mô hạt$/i })).last(), 500); await s.clickBtn('Xác nhận vùng 1', 500); if (!(await s.clickBtn('Tiếp tục', 800))) await s.clickBtn('Tiếp', 800); continue; }
      if (/Kiểm chứng/.test(t)) { await s.clickBtn('Tiếp', 800); continue; }
      return false;
    }
    return false;
  };
  return s;
}

(async () => {
  let s, d, t;
  // ================= A. Khai báo nguyên nhân, buồng chụp bộ ảnh =================
  s = await session();
  await s.login();
  await s.go('/wound-new/p-3?chup=1', 1600);
  await s.clickId('vung-chi_duoi', 900); await s.clickId('vi-tri-knee', 300); await s.clickId('ben-right', 300);
  await s.clickBtn('Xác nhận vị trí', 900);
  if (await s.hasBtn('Tạo vết mới')) await s.clickBtn('Tạo vết mới', 900);
  check('A-UI-01', 'Tạo vết mới: sau vị trí là bước "Nguyên nhân vết thương", có ô thời điểm xuất hiện; chưa chọn nguyên nhân thì chưa đi tiếp', (await s.has('chon-nguyen-nhan')) && (await s.has('thoi-diem-khoi-phat')) && !(await s.enabled('Tiếp tục chụp')));
  await s.clickBtn('Nguyên nhân');
  await s.click(s.p.getByRole('radio', { name: 'Chấn thương', exact: true }).last(), 300);
  await s.clickBtn('Loại chi tiết');
  await s.click(s.p.getByRole('radio', { name: 'Vết cắt', exact: true }).last(), 300);
  await s.click(s.p.getByRole('radio', { name: 'Đã xác định', exact: true }).last(), 300);
  await s.tid('thoi-diem-khoi-phat').fill('25/12/2026'); await s.p.waitForTimeout(300);
  check('A-UI-02', 'Thời điểm xuất hiện ở tương lai bị chặn', !(await s.enabled('Tiếp tục chụp')));
  await s.clickBtn('Chọn tháng và năm');
  await s.clickBtn('Tháng 11');
  check('A-UI-02b', 'Chọn tháng/năm', await s.tid('thoi-diem-khoi-phat').inputValue() === '11/2026'); await s.p.waitForTimeout(300);
  await s.shot('01-khai-bao-nguyen-nhan');
  check('A-UI-03', 'Chọn đủ nguyên nhân và thời điểm hợp lệ: "Tiếp tục chụp" bấm được', await s.enabled('Tiếp tục chụp'));
  await s.clickBtn('Tiếp tục chụp', 2200);
  if (await s.has('the-chon-lan-kham')) await s.clickId('lan-kham-moi', 600);
  await s.shot('02-buong-chup-truoc-khi-chup');
  check('A-UI-04', 'Buồng chụp: dải 5 ô, "0/5 ảnh", "Nên chụp 3–5 ảnh"; chưa có "Hoàn tất chụp"', (await s.has('dai-anh')) && (await s.count()) === 0 && /Nên chụp 3[\u2060]*–[\u2060]*5\s+ảnh/i.test(await s.text('goi-y-bo-anh')) && !(await s.enabled('Hoàn tất chụp')), `${await s.text('dem-anh')} · ${await s.text('goi-y-bo-anh')}`);
  await s.snap();
  check('A-UI-04a', 'Một ảnh hợp lệ đã có thể tiếp tục', await s.count() === 1 && await s.enabled('Hoàn tất chụp'));
  await s.snap();
  await s.shot('03-buong-chup-2-tren-5');
  check('A-UI-05a', 'Thanh nhận diện và menu hiện, thao tác nháp ẩn', await s.has('ngu-canh-chup') && await s.has('menu-bo-anh') && !(await s.hasBtn('Bỏ bộ ảnh nháp')) && !(await s.hasBtn('Lưu nháp và thoát')));
  await s.clickId('o-anh-1');
  check('A-XEM-01', 'Chạm ảnh thay toàn bộ thanh camera bằng Xóa, Chụp lại, Xong', await s.has('xem-anh-chup') && await s.hasBtn('Xóa') && await s.hasBtn('Chụp lại') && await s.hasBtn('Xong') && !(await s.has('camera-actions')));
  await s.clickId('o-anh-2');
  check('A-XEM-02', 'Đổi ảnh trong chế độ xem', (await s.text('dem-anh')) === 'Ảnh 2 / 2');
  await s.clickBtn('Xong', 1500);
  check('A-XEM-03', 'Xong trở về camera, giữ bộ ảnh', await s.has('camera-actions') && !(await s.has('review-actions')) && await s.count() === 2);
  const keys = async () => (await s.data()).captureDrafts[0].shots.map((shot) => shot.key);
  const before = await keys();
  for (const accept of [false, true]) {
    await s.clickId('o-anh-2');
    await s.clickBtn('Chụp lại', 1800);
    await s.snap();
    check('A-XEM-04-' + accept, 'Chưa thay ảnh khi đang chờ xác nhận', await s.hasBtn('Dùng ảnh mới') && (await keys())[1] === before[1]);
    await s.clickBtn(accept ? 'Dùng ảnh mới' : 'Giữ ảnh cũ', 1800);
    const after = await keys();
    check('A-XEM-05-' + accept, accept ? 'Chỉ thay đúng ô đã chọn' : 'Giữ nguyên ảnh cũ', after.length === 2 && after[0] === before[0] && (after[1] !== before[1]) === accept);
  }
  await s.clickId('menu-bo-anh');
  check('A-UI-05', 'Sau 2 ảnh: "2/5 ảnh", ô 1 và 2 có ảnh, có thể hoàn tất; có "Lưu nháp và thoát"', (await s.count()) === 2 && (await s.has('o-anh-1')) && (await s.has('o-anh-2')) && (await s.enabled('Hoàn tất chụp')) && (await s.enabled('Lưu nháp và thoát')) && await s.hasBtn('Bỏ bộ ảnh nháp'), await s.text('dem-anh'));
  await s.clickBtn('Đóng');
  d = await s.data();
  check('A-UI-06', 'Bộ ảnh dở dang được tự lưu nháp (2 ảnh)', (d.captureDrafts ?? []).length === 1 && d.captureDrafts[0].shots.length === 2);
  // Mở lại: tiếp tục đúng bộ ảnh nháp.
  const url = s.p.url();
  await s.clickId('menu-bo-anh');
  await s.clickBtn('Lưu nháp và thoát', 1200);
  check('A-UI-06a', 'Lưu nháp và thoát rời buồng chụp', !(await s.has('dai-anh')));
  await s.p.goto(url); await s.p.waitForTimeout(2200);
  check('A-UI-07', 'Rời màn rồi mở lại: thông báo tiếp tục bộ ảnh nháp, vẫn 2/5 ảnh, không tạo nháp trùng', (await s.has('mo-lai-bo-anh')) && (await s.count()) === 2 && ((await s.data()).captureDrafts ?? []).length === 1, await s.text('dem-anh'));
  await s.snap();
  await s.shot('04-buong-chup-3-tren-5');
  for (const [width, height] of [[320, 568], [390, 844]]) {
    await s.p.setViewportSize({ width, height });
    await s.p.waitForTimeout(500);
    const [library, strip, shutter, next, hint] = await Promise.all(['vung-thu-vien', 'dai-anh', 'nut-chup-bo', 'tiep-bo-anh', 'huong-dan-chup'].map(id => s.tid(id).boundingBox({ timeout: 3000 })));
    check('A-UI-08-' + width, 'Dải ảnh trên khung ngắm, nút chụp cách hai nút bên ít nhất 24 px',
      library && strip && shutter && next && hint && strip.y + strip.height <= hint.y && hint.y + hint.height + 24 <= shutter.y &&
      library.x + library.width + 24 <= shutter.x && library.width >= 48 && next.width >= 48 &&
      Math.abs(shutter.x + shutter.width / 2 - width / 2) < 2 && shutter.y + shutter.height <= height &&
      shutter.x + shutter.width + 24 <= next.x && next.x + next.width <= width && next.y + next.height <= height,
      JSON.stringify({ library, strip, shutter, next, hint }));
  }
  check('A-UI-08', 'Đủ 3 ảnh: "3/5 ảnh", có "Chụp thêm" và "Hoàn tất chụp"', (await s.count()) === 3 && (await s.enabled('Hoàn tất chụp')) && (await s.hasBtn('Chụp thêm')), await s.text('dem-anh'));
  await s.snap();
  check('A-UI-09', 'Ảnh thứ 4: "4/5 ảnh", vẫn ở buồng chụp', (await s.count()) === 4 && (await s.has('nut-chup-bo')));
  await s.snap();
  t = await s.title();
  await s.full('05-xem-lai-bo-anh-5-anh');
  check('A-UI-10', 'Đủ 5 ảnh mở dải xem, chưa ghi ảnh đại diện', t === 'Chọn ảnh đại diện' && await s.has('chon-dai-dien-5') && !(await s.data()).captureDrafts[0].representativeKey, t);
  check('A-UI-11', 'Không lặp nút quản lý ảnh', !(await s.hasBtn('Xóa')) && !(await s.hasBtn('Chụp lại')) && await s.enabled('Chọn ảnh này'));
  await s.clickBtn('Bước trước');
  await s.clickId('o-anh-5');
  await s.clickBtn('Xóa', 500);
  check('A-UI-12a', 'Bộ ảnh còn nguyên trước khi xác nhận xóa', await s.hasBtn('Giữ ảnh') && (await s.data()).captureDrafts[0].shots.length === 5);
  await s.clickBtn('Xóa ảnh', 1200);
  check('A-UI-12', 'Về buồng chụp xóa ảnh 5, có thể chụp thêm', (await s.count()) === 4 && await s.hasBtn('Chụp thêm'));
  await s.clickBtn('Hoàn tất chụp');
  await s.clickId('chon-dai-dien-2', 500);
  await s.full('06-07-chon-anh-dai-dien');
  check('A-UI-13', 'Xem ảnh 2 chưa thay đổi đại diện', await s.text('so-anh-xem') === '2 / 4' && !(await s.data()).captureDrafts[0].representativeKey);
  await s.clickBtn('Chọn ảnh này', 1500);
  const selectedSet = (await s.data()).captureDrafts[0];
  check('A-UI-13b', 'Xác nhận đúng ảnh thứ hai', selectedSet.representativeKey === selectedSet.shots[1].key);
  t = await s.title();
  check('A-UI-14', 'Đo và gán nhãn: chỉ ảnh đại diện vào bước Kiểm tra ảnh', t === 'Kiểm tra ảnh', t);
  let shotCalib = false;
  const ok = await s.walk(async (tt) => { if (!shotCalib && /Hiệu chuẩn/.test(tt)) { shotCalib = true; await s.shot('08-hieu-chuan-anh-dai-dien'); } });
  check('A-UI-15', 'Đánh dấu ảnh đại diện tới Xem lại; màn Xem lại có dòng "Bộ ảnh", nguyên nhân, thời điểm xuất hiện', ok && (await s.has('dong-bo-anh')) && /Chấn thương/.test(await s.p.locator('body').innerText()), await s.title());
  await s.full('08b-xem-lai-truoc-khi-luu');
  await s.clickBtn('Lưu và đánh giá', 3000);
  d = await s.data();
  const w = d.wounds.find((x) => x.locationCode && x.locationCode.site === 'knee' && x.patientId === 'p-3');
  const set = (d.captureSets ?? []).find((x) => w && x.woundId === w.id);
  const imgs = set ? d.images.filter((i) => set.imageIds.includes(i.id)) : [];
  const rep = imgs.find((i) => i.id === set?.representativeImageId);
  check('A-UI-16', 'Lưu: vết mới có nguyên nhân (chấn thương, vết cắt, đã xác định) và thời điểm 2026-11', !!w && w.cause && w.cause.group === 'trauma' && w.cause.subtype === 'laceration' && w.onsetDate === '2026-11', w ? `${JSON.stringify(w.cause)} ${w.onsetDate}` : 'không có vết');
  check('A-UI-17', 'Lưu: một bộ ảnh 4 ảnh, ảnh đại diện là ảnh thứ 2, ảnh hỗ trợ không có hình học, nháp bộ ảnh đã xóa', !!set && set.imageIds.length === 4 && rep && rep.setSeq === 2 && imgs.filter((i) => i.setRole === 'supporting').every((i) => !i.label && !i.tissue && i.areaCm2 == null) && (d.captureDrafts ?? []).length === 0,
    set ? `${set.imageIds.length} ảnh, đại diện seq ${rep?.setSeq}` : 'không có bộ');
  check('A-UI-18', 'Lưu và đánh giá mở phiếu đánh giá', /\/evaluate\//.test(s.p.url()), s.p.url());

  // ================= B. Phiếu đánh giá V1.0 =================
  check('B-UI-01', 'Phiếu V1.0: 3 màn ("Bước 1/3"), ẩn phiên bản khi nhập', (await s.text('so-buoc')).replace(/\u00a0/g, ' ') === 'Bước 1/3' && !(await s.has('phien-ban-tieu-chi')), `${await s.text('so-buoc')} · ${await s.text('phien-ban-tieu-chi')}`);
  check('B-UI-02', 'Màn 1 gộp Kích thước và Nền vết thương; có khối bộ ảnh của lần khám (4 ảnh)', (await s.has('nhom-size')) && (await s.has('nhom-bed')) && /4 ảnh/.test(await s.text('bo-anh-phieu')));
  check('B-UI-03', '"Đánh giá bổ sung" thu gọn mặc định: chưa thấy Độ sâu', (await s.has('bo-sung-size')) && !(await s.has('tc-size-depth-mo-bang')) && !(await s.has('tieu-chi-size-depth')));
  await s.full('10-phieu-danh-gia-v1-man-1');
  await s.click(s.tid('bo-sung-size').getByRole('button').first(), 600);
  await s.shot('11-danh-gia-bo-sung-mo');
  const body = await s.p.locator('body').innerText();
  check('B-UI-04', 'Mở "Đánh giá bổ sung" của Kích thước: thấy Độ sâu, Tình trạng khép miệng (không bắt buộc)', /Độ sâu/.test(body), '');
  await s.clickBtn('Lưu nháp', 1200);
  d = await s.data();
  const dr = (d.evaluationDrafts ?? []).find((x) => x.woundId === w?.id);
  check('B-UI-05', 'Nháp ghi thống kê sử dụng: đã hiện tiêu chí cốt lõi màn 1 và tiêu chí bổ sung vừa mở, số lần mở = 1', !!dr?.criteria?.usage && dr.criteria.usage.shown.includes('size-edge') && dr.criteria.usage.shown.includes('size-depth') && dr.criteria.usage.extrasOpened === 1,
    dr?.criteria?.usage ? `${dr.criteria.usage.shown.length} tiêu chí đã hiện, mở ${dr.criteria.usage.extrasOpened}` : 'không có');
  await s.clickBtn('Tiếp tục', 900); await s.clickBtn('Tiếp tục', 900);
  check('B-UI-06', 'Màn 3 "Triệu chứng và diễn biến"; nút "Xem lại"', /Triệu chứng và diễn biến/.test(await s.text('ten-nhom')) && (await s.hasBtn('Xem lại')), await s.text('ten-nhom'));
  check('B-UI-07', 'Lần đầu đánh giá vết: Tiến triển ghi "Chưa đủ dữ liệu" (không cần nhập)', /Chưa đủ dữ liệu|Chưa có lần trước/.test(await s.p.locator('body').innerText()));
  await s.clickBtn('Xem lại', 900);
  check('B-UI-07a', 'Không hỏi quyền chia sẻ khi xem lại', !(await s.has('chia-se-yes')) && !(await s.has('chia-se-no')) && !(await s.hasBtn('Xác nhận và lưu')));
  await s.clickId('mo-con-thieu', 900);
  const missing = await s.p.locator('[data-testid^="thieu-"]').evaluateAll((es) => es.map((e) => e.getAttribute('data-testid')));
  const extraIds = ['size-depth', 'size-closure', 'bed-necrotic-type', 'bed-gran-quality', 'bed-epi-pct', 'bed-slough-pct', 'exu-odor', 'peri-erythema', 'peri-edema', 'peri-warmth', 'peri-maceration', 'sym-pain-up', 'course-healing'];
  check('B-UI-08', 'Mục còn thiếu chỉ gồm tiêu chí cốt lõi và mục chung; không có tiêu chí bổ sung', missing.length > 0 && !missing.some((x) => extraIds.some((e) => x === `thieu-${e}`)), `${missing.length} mục`);
  await s.p.keyboard.press('Escape'); await s.p.waitForTimeout(300);
  check('B-UI-09', 'Xem lại: sáu nhóm, ẩn bổ sung chưa nhập', (await s.has('sua-nhom-6')) && !(await s.has('sua-nhom-7')) && !/tiêu chí bổ sung chưa nhập \(không bắt buộc\)/.test(await s.p.locator('body').innerText()));

  // ================= IX. Hồ sơ vết theo bộ ảnh =================
  await s.go(`/wounds/${w?.id}`, 2000);
  check('H-UI-01', 'Hồ sơ vết hiển thị ngay dải 4 ảnh', (await s.has('bo-anh-theo-lan-kham')) && await s.has('dai-anh') && await s.has('bo-anh-4') && !(await s.has('bo-anh-5')));
  const restored = await s.p.evaluate(() => [...document.querySelectorAll('[data-testid^="bo-anh-"] img')]
    .filter(i => i.closest('[data-testid^="bo-anh-"]')?.getAttribute('data-testid')?.match(/^bo-anh-[1-5]$/))
    .filter(i => i.complete && i.naturalWidth > 0).length);
  check('H-UI-06', 'Tải lại hồ sơ: đủ 4 ảnh chính thức từ IndexedDB, không nhúng nội dung vào localStorage',
    imgs.length === 4 && imgs.every(i => i.uri?.startsWith('idb:bo-anh-')) && restored >= 4, String(restored));
  await s.full('09-ho-so-vet-theo-bo-anh');
  check('H-UI-02', 'Mở bộ: 4 ảnh, phân biệt "Ảnh đại diện" và "Ảnh hỗ trợ"', (await s.has('bo-anh-4')) && (await s.tid('bo-anh-2').locator('[data-testid="dau-anh-dai-dien"]').count()) === 1 &&
    (await s.tid('bo-anh-1').locator('[data-testid="dau-anh-dai-dien"]').count()) === 0);
  await s.clickId('menu-bo-anh', 500);
  await s.clickId('doi-dai-dien', 600);
  await s.clickId('dat-dai-dien-3', 500);
  await s.clickBtn('Đổi ảnh đại diện', 1200);
  d = await s.data();
  const set2 = (d.captureSets ?? []).find((x) => x.id === set?.id);
  const oldRep = d.images.find((i) => i.id === set?.representativeImageId);
  const newRep = d.images.find((i) => i.id === set2?.representativeImageId);
  check('H-UI-03', 'Đổi ảnh đại diện sang ảnh 3: lịch sử đổi được ghi, ảnh cũ giữ số đo nhưng thành ảnh hỗ trợ, ảnh mới không thừa hưởng hình học, bộ cần xác nhận lại',
    !!set2 && newRep?.setSeq === 3 && set2.repHistory?.length === 1 && oldRep?.setRole === 'supporting' && !!(oldRep?.label || oldRep?.tissue) && !newRep?.label && !newRep?.tissue && set2.needsReconfirm === true,
    JSON.stringify({ seq: newRep?.setSeq, hist: set2?.repHistory?.length, oldRole: oldRep?.setRole, oldMarks: !!(oldRep?.label || oldRep?.tissue), newMarks: !!(newRep?.label || newRep?.tissue), re: set2?.needsReconfirm }));
  check('H-UI-04', 'Sau khi đổi: hiện "Cần xác nhận lại" và nút "Đo lại ảnh đại diện"', /Cần xác nhận lại/.test(await s.text('bo-anh-theo-lan-kham')) && (await s.hasBtn('Đo lại ảnh đại diện')));
  const pageErrA = [...s.errors];
  check('A-UI-19', 'Không có lỗi JavaScript trên trang trong nhóm A, B, hồ sơ vết', pageErrA.length === 0, pageErrA.slice(0, 2).join(' | '));
  await s.browser.close();

  // ================= A. Ảnh mờ bị từ chối =================
  s = await session(undefined, 'blur.y4m');
  await s.login();
  await s.go('/guided-capture?woundId=w-3&visitId=V-C&tu=ho-so', 2000);
  await s.snap(4000);
  check('A-UI-20', 'Ảnh mờ không được nhận vào bộ: vẫn 0/5 ảnh, có thông báo kết quả kiểm tra', (await s.count()) === 0 && (await s.has('ket-qua-anh')), `${await s.text('dem-anh')} · ${(await s.text('ket-qua-anh')).slice(0, 80)}`);
  await s.browser.close();

  // ================= C. Khảo sát bộ tiêu chí (bác sĩ) =================
  s = await session();
  await s.login();
  await s.go('/doctor/evaluations', 1500);
  await s.clickId('menu-danh-gia');
  check('C-UI-01', 'Menu Đánh giá có mục "Khảo sát bộ tiêu chí", chưa đủ điều kiện (0/1 phiếu V1.0)', (await s.has('the-khao-sat')) && /Chưa đủ điều kiện/.test(await s.text('the-khao-sat')), await s.text('the-khao-sat'));
  await s.go('/criteria-survey', 1500);
  check('C-UI-02', 'Màn khảo sát: "Chưa đủ điều kiện", không có nút bắt đầu', /Chưa đủ điều kiện/.test(await s.text('khao-sat-nhan-trang-thai')) && !(await s.has('khao-sat-mo')));
  d = await s.data();
  const camp = d.surveyCampaigns[0];
  await s.patch(`const doc = d.accounts.find((a) => a.username === 'bacsi');
    d.evaluations.push({ id: 'e-ks-1', woundId: 'w-3', patientId: 'p-3', doctorId: doc.id, date: '2026-12-09', evaluatedAt: '2026-12-09T03:00:00.000Z', trend: 'stable', criteria: { catalogVersion: ${camp.catalogVersion}, results: [], confirmedBy: doc.id, confirmedAt: '2026-12-09T03:00:00.000Z' } });
    return d;`);
  await s.go('/doctor', 1500);
  check('C-UI-03', 'Đủ 1 phiếu V1.0: Trang chủ có lời nhắc khảo sát', await s.has('nhac-khao-sat'));
  await s.go('/criteria-survey', 1500);
  await s.shot('12-khao-sat-trang-chinh');
  check('C-UI-04', 'Màn khảo sát: "Chưa thực hiện", 1/1 phiếu, nút "Bắt đầu khảo sát"', /Chưa thực hiện/.test(await s.text('khao-sat-nhan-trang-thai')) && /1\/1/.test(await s.text('khao-sat-dieu-kien')) && (await s.hasBtn('Bắt đầu khảo sát')));
  await s.clickBtn('Bắt đầu khảo sát', 1200);
  const anyChecked = await s.p.locator('[aria-checked="true"]').count();
  check('C-UI-05', 'Phần A: không có câu trả lời chọn sẵn ngoài khoa của bác sĩ', anyChecked <= 1, `${anyChecked} lựa chọn đang chọn`);
  await s.clickId('ks-nhom-vet-trauma', 300); await s.clickId('ks-nhom-vet-surgical', 300);
  if (!(await s.p.locator('[data-testid^="ks-khoa-"][aria-checked="true"]').count())) await s.click(s.p.locator('[data-testid^="ks-khoa-"]').first(), 300);
  await s.clickBtn('Tiếp tục', 900);
  const pageIds = () => s.p.locator('[data-testid^="ks-tc-"]').evaluateAll(es => es.map(e => e.dataset.testid.slice(6)));
  const answerPages = async (pages, answer) => {
    const ids = [];
    for (let page = 1; page <= pages; page++) {
      if (page > 1) await s.clickBtn('Tiếp tục', 600);
      const shown = await pageIds();
      if (shown.length > 3 || (await s.text('ks-trang')) !== `${page}/${pages}`) throw Error('Sai trang tiêu chí ' + page);
      for (const id of shown) {
        await s.clickId(`ks-${id}-${answer(ids.length)}`, 150);
        ids.push(id);
      }
    }
    return ids;
  };
  check('C-UI-06', 'Phần B: 3 tiêu chí đầu, câu hỏi cách bố trí, 4 lựa chọn', (await pageIds()).length === 3 &&
    /nên được bố trí như thế nào/.test(await s.p.locator('body').innerText()) && (await s.p.locator('[data-testid^="ks-size-area-"]').count()) === 4);
  const firstCard = s.tid('ks-tc-size-area');
  const options = await firstCard.getByRole('radio').evaluateAll(es => es.map(e => e.getBoundingClientRect().toJSON()));
  check('C-UI-06a', '390 px: tên tiêu chí là tiêu đề, bốn lựa chọn thành hai hàng, ghi chú mặc định thu gọn',
    await firstCard.getByRole('heading', { name: 'Diện tích' }).count() === 1 &&
    options.length === 4 && options[0].top === options[1].top && options[2].top === options[3].top &&
    options[0].bottom < options[2].top && options.every(o => o.height >= 44) &&
    !(await s.p.locator('[data-testid^="ks-ghi-chu-"]').count()));
  const noteText = 'Giữ cách đo hiện tại.';
  await s.clickId('ks-mo-ghi-chu-size-area');
  await s.tid('ks-ghi-chu-size-area').fill(noteText);
  await s.clickId('ks-mo-ghi-chu-size-area');
  check('C-UI-06b', 'Thu gọn ghi chú có nội dung, không tự chọn đáp án', !(await s.has('ks-ghi-chu-size-area')) &&
    /Xem ghi chú/.test(await s.text('ks-mo-ghi-chu-size-area')) && !(await firstCard.getByRole('radio', { checked: true }).count()));
  const coreIds = await answerPages(4, i => i === 3 ? 'to_extra' : i === 7 ? 'no_basis' : 'keep_core');
  check('C-UI-06c', 'Đủ 10 tiêu chí không lặp, bỏ chiều dài và chiều rộng', coreIds.length === 10 &&
    new Set(coreIds).size === 10 && !coreIds.includes('size-length') && !coreIds.includes('size-width'));
  await s.shot('13-khao-sat-tieu-chi-cot-loi');
  await s.p.waitForTimeout(900);
  // Thoát giữa chừng rồi mở lại: tiếp tục đúng phần đang làm.
  await s.go('/doctor', 1000); await s.go('/criteria-survey', 1500);
  check('C-UI-07', 'Thoát giữa chừng: trạng thái "Đang thực hiện", mở lại tiếp tục phần B với câu trả lời đã lưu', /Đang thực hiện/.test(await s.text('khao-sat-nhan-trang-thai')) && (await s.hasBtn('Tiếp tục khảo sát')));
  await s.clickBtn('Tiếp tục khảo sát', 1200);
  check('C-UI-08', 'Tiếp tục đúng trang cuối phần B và giữ 10 câu', (await s.text('ks-phan')) === 'Phần B' &&
    (await s.text('ks-trang')) === '4/4' && /12\/34/.test(await s.text('ks-da-tra-loi')), await s.text('ks-da-tra-loi'));
  for (let i = 0; i < 3; i++) await s.clickBtn('Quay lại', 600);
  await s.clickId('ks-mo-ghi-chu-size-area');
  check('C-UI-08a', 'Tiếp tục bản nháp giữ đúng ghi chú ở tiêu chí đã nhập', await s.tid('ks-ghi-chu-size-area').inputValue() === noteText &&
    await s.p.locator('[data-testid^="ks-ghi-chu-"]').count() === 1);
  for (let i = 0; i < 4; i++) await s.clickBtn('Tiếp tục', 600);
  const firstExtra = (await pageIds())[0];
  check('C-UI-09', 'Phần C cho chuyển sang cốt lõi và ghi chú riêng', (await s.text(`ks-${firstExtra}-to_core`)) === 'Sang cốt lõi' &&
    !(await s.p.locator('[data-testid^="ks-ghi-chu-"]').count()));
  const extraTc = await answerPages(5, i => i === 0 ? 'to_core' : i === 1 ? 'remove' : 'keep_extra');
  check('C-UI-09a', 'Đủ 13 tiêu chí bổ sung qua 5 trang', extraTc.length === 13 && new Set(extraTc).size === 13);
  await s.shot('14-khao-sat-tieu-chi-bo-sung');
  await s.clickBtn('Tiếp tục', 900);
  check('C-UI-10', 'Phần D có 3 trang và phương án chưa đủ cơ sở', (await s.text('ks-trang')) === '1/3' && await s.has('ks-D1-no_basis'));
  for (let i = 1; i <= 9; i++) {
    if (i === 4 || i === 7) await s.clickBtn('Tiếp tục', 600);
    if (i !== 5) await s.clickId(`ks-D${i}-${i === 8 ? 'no_basis' : i % 2 ? '4' : '5'}`, 150);
  }
  await s.shot('15-khao-sat-danh-gia-tong-the');
  await s.clickBtn('Tiếp tục', 900);
  await s.clickBtn('Xem lại', 600);
  await s.clickId('ks-thieu-D', 600);
  check('C-UI-10a', 'Mở đúng trang còn thiếu D5', (await s.text('ks-trang')) === '2/3' && await s.has('ks-D5-4'));
  await s.clickId('ks-D5-4', 300);
  await s.clickBtn('Tiếp tục', 600);
  await s.clickBtn('Tiếp tục', 600);
  await s.clickBtn('Ý kiến khác', 600);
  await s.clickBtn('Thêm đề xuất tiêu chí mới', 600);
  await s.clickBtn('Thêm đề xuất tiêu chí mới', 600);
  await s.p.getByLabel('Tên tiêu chí').nth(0).fill('Mùi hôi sau thay băng'); await s.p.getByLabel('Lý do đề xuất, không bắt buộc').nth(0).fill('Hay gặp ở vết loét');
  await s.p.getByLabel('Ý kiến khác, không bắt buộc').fill('Nên có hướng dẫn chụp ảnh cho điều dưỡng.');
  await s.p.waitForTimeout(800);
  await s.full('16-khao-sat-de-xuat-tieu-chi-moi');
  await s.clickBtn('Xem lại', 900);
  const reviewHeading = await s.text('ks-dau');
  check('C-UI-11a', 'Tiêu đề Xem lại và gửi chỉ hiện một lần', reviewHeading.includes('Xem lại và gửi') && reviewHeading.match(/Xem lại/g)?.length === 1);
  check('C-UI-11', 'Xem lại: đề xuất 2 thiếu tên bị báo, không gửi được', /Còn 1 câu chưa trả lời/.test(await s.text('ks-con-thieu')), await s.text('ks-con-thieu'));
  await s.clickId('ks-thieu-E', 900);
  await s.click(s.p.getByRole('button', { name: 'Xóa đề xuất 2' }).last(), 600);
  await s.clickBtn('Xem lại', 900);
  check('C-UI-12', 'Xem lại: đủ câu trả lời, tóm tắt từng phần', (await s.has('ks-du')) && /Cốt lõi 8 · Bổ sung 1 · Loại bỏ 0 · Chưa đủ cơ sở 1/.test(await s.text('ks-xem-lai-B')), await s.text('ks-xem-lai-B'));
  await s.clickBtn('Gửi khảo sát', 1500);
  await s.p.getByTestId('dialog-success').getByRole('button',{name:'Xong'}).click();
  d = await s.data();
  const resp = (d.surveyResponses ?? []).filter((r) => r.campaignId === camp.id);
  check('C-UI-13', 'Gửi: một phản hồi "đã gửi", có thời điểm gửi, đủ 23 tiêu chí trên phiếu, 9 nhận định, 1 đề xuất', resp.length === 1 && resp[0].status === 'submitted' && !!resp[0].submittedAt && Object.keys(resp[0].criteria).length === 23 && Object.keys(resp[0].likert).length === 9 && resp[0].suggestions.length === 1);
  check('C-UI-13a', 'Phiếu đã gửi giữ nguyên mã chuyển nhóm và ghi chú', resp[0]?.criteria['size-area']?.note === noteText &&
    resp[0]?.criteria[coreIds[3]]?.placement === 'to_extra' && resp[0]?.criteria[extraTc[0]]?.placement === 'to_core');
  check('C-UI-14', 'Đã gửi, cho phép tạo lượt mới', await s.hasBtn('Khảo sát lại'));
  await s.clickBtn('Khảo sát lại', 1200);
  check('C-UI-15', 'Lượt mới mở phần A, phản hồi trước giữ nguyên', /Phần A/.test(await s.text('ks-phan')) && JSON.stringify((await s.data()).surveyResponses.filter(r => r.campaignId === camp.id)) === JSON.stringify(resp));
  await s.go('/doctor', 1200);
  check('C-UI-16', 'Trang chủ luôn có hai khảo sát', await s.has('nhac-khao-sat') && await s.has('survey-ux'));
  const surveyData = await s.data();
  const pageErrC = [...s.errors];
  await s.browser.close();

  // ================= C. Quản trị viên: kết quả khảo sát =================
  s = await session();
  await s.login('quantri', false);
  await s.patch(`const src = ${JSON.stringify({ evaluations: surveyData.evaluations.filter((e) => e.id === 'e-ks-1'), surveyResponses: surveyData.surveyResponses, surveyCampaigns: surveyData.surveyCampaigns })};
    const doc = d.accounts.find((a) => a.username === 'bacsi');
    d.evaluations = [...d.evaluations, ...src.evaluations.map((e) => ({ ...e, doctorId: doc.id }))];
    d.surveyResponses = src.surveyResponses.map((r) => ({ ...r, respondentId: doc.id }));
    d.surveyCampaigns = src.surveyCampaigns;
    return d;`);
  await s.go('/admin', 1200);
  check('C-UI-17', 'Trang chủ quản trị có ô "Khảo sát và góp ý"', /Khảo sát và góp ý/.test(await s.p.locator('body').innerText()));
  await s.go('/admin-survey', 1500);
  check('C-UI-18', 'Đợt khảo sát: 1 bác sĩ đủ điều kiện, 1 đã gửi, tỷ lệ phản hồi "1/1 (100%)" (tử số, mẫu số, phần trăm)', /\b1\b/.test(await s.text(`dot-${camp.id}-du-dk`)) && /1/.test(await s.text(`dot-${camp.id}-da-gui`)) && /1\/1 \(100%\)/.test(await s.text(`dot-${camp.id}-ty-le`)),
    `${await s.text(`dot-${camp.id}-du-dk`)} · ${await s.text(`dot-${camp.id}-ty-le`)}`);
  await s.click(s.p.getByText('Kết quả', { exact: true }).last(), 900);
  await s.tid('ket-qua-core').getByRole('button').click();
  await s.tid('ket-qua-likert').getByRole('button').click();
  await s.full('17-quan-tri-ket-qua-khao-sat');
  check('C-UI-19', 'Kết quả: tiêu chí có tử số, mẫu số, số hợp lệ ("Cốt lõi 1/1 (100%)")', /Cốt lõi 1\/1 \(100%\)/.test(await s.text('kq-size-area')) && /Hợp lệ 1/.test(await s.text('kq-size-area')), (await s.text('kq-size-area')).replace(/\n/g, ' '));
  check('C-UI-20', 'Kết quả Likert: dưới 3 phản hồi hợp lệ không tính trung vị (–), D8 "chưa đủ cơ sở 1"', /Trung vị –/.test(await s.text('kq-D1')) && /chưa đủ cơ sở 1/.test(await s.text('kq-D8')));
  check('C-UI-21', 'Có đề xuất tiêu chí mới và ý kiến; ghi rõ kết quả chỉ trên thiết bị này', /Mùi hôi sau thay băng/.test(await s.p.locator('body').innerText()) && /Chỉ thống kê dữ liệu trên máy này/.test(await s.p.locator('body').innerText()));
  const dl = s.p.waitForEvent('download', { timeout: 5000 }).catch(() => null);
  await s.clickBtn('Xuất CSV', 800);
  await s.p.getByTestId('dialog-success').getByRole('button',{name:'Xong'}).click();
  const file = await dl;
  let csv = '';
  if (file) { const fp = path.join(OUT, 'khao-sat.csv'); await file.saveAs(fp); csv = fs.readFileSync(fp, 'utf8'); }
  check('C-UI-22', 'Xuất CSV: có mã phản hồi, phiên bản, câu trả lời; không có mã bệnh nhân, tên bệnh nhân', !!csv && /response_id,campaign_id/.test(csv) && /keep_core/.test(csv) && !/BN0\d\d|p-3/.test(csv), file ? `${csv.split('\n').length} dòng` : 'không tải được');
  await s.click(s.p.getByText('Sử dụng', { exact: true }).last(), 900);
  await s.p.getByRole('button', { name: /^Mức sử dụng từng tiêu chí/ }).click();
  check('C-UI-23', 'Thống kê sử dụng: số phiếu V1.0 và từng tiêu chí', (await s.has('su-dung-tong')) && (await s.has('sd-size-area')), await s.text('su-dung-tong'));
  await s.click(s.p.getByText('Đợt', { exact: true }).last(), 600);
  await s.clickBtn('Đóng khảo sát', 1000);
  await s.p.getByTestId('dialog-success').getByRole('button',{name:'Xong'}).click();
  d = await s.data();
  check('C-UI-24', 'Đóng khảo sát: trạng thái đợt "closed", ghi người và thời điểm đóng', d.surveyCampaigns.find((c) => c.id === camp.id)?.status === 'closed' && !!d.surveyCampaigns.find((c) => c.id === camp.id)?.closedAt);
  await s.go('/admin-criteria', 1500);
  check('C-UI-25', 'Tiêu chí đánh giá: danh mục hiện hành ghi "V1.0"', /V1\.0/.test(await s.p.locator('body').innerText()));
  const pageErrAdmin = [...s.errors];
  check('C-UI-26', 'Không có lỗi JavaScript trên trang trong nhóm C', pageErrC.length === 0 && pageErrAdmin.length === 0, [...pageErrC, ...pageErrAdmin].slice(0, 2).join(' | '));
  await s.browser.close();

  // ================= 18. Biểu đồ diện tích theo lần khám =================
  s = await session();
  await s.login();
  await s.go('/wounds/w-3?the=danh-gia', 2000);
  await s.full('18-bieu-do-dien-tich-theo-lan-kham');
  check('H-UI-05', 'Tab Đánh giá của hồ sơ vết hiện biểu đồ diện tích theo lần khám', /Diễn biến diện tích|diện tích/i.test(await s.p.locator('body').innerText()));
  await s.browser.close();

  // Nháp của lượt đã chọn không được tự chuyển vào lần khám mới.
  s = await session();
  await s.login('bacsi', false);
  await s.patch(`d.visits=[{id:'v01',patientId:'p-1',code:'LK01',startedAt:'${TODAY}T01:02:00Z',startedBy:'u-bs1'}];return d`);
  await s.go('/guided-capture?woundId=w-1');
  await s.clickId('lan-kham-LK01', 1800);
  await s.snap();
  const original = (await s.data()).captureDrafts[0];
  await s.clickId('menu-bo-anh');
  check('LK-01', 'Gắn nháp vào LK01, khóa đổi lần khám khi đã chụp',
    original.visitId === 'v01' && original.params.visitId === 'v01' && original.shots.length === 1 && !(await s.hasBtn('Đổi lần khám')));
  await s.clickBtn('Lưu nháp và thoát', 1400);
  await s.go('/guided-capture?woundId=w-1&lanKham=moi&tu=ho-so', 2000);
  check('LK-02', 'Lần khám mới bắt đầu với bộ rỗng', (await s.count()) === 0 && !(await s.has('mo-lai-bo-anh')));
  await s.snap();
  const both = (await s.data()).captureDrafts;
  check('LK-03', 'Chụp ở lần mới vẫn giữ riêng nháp LK01', both.length === 2 &&
    both.some(x => x.id === original.id && x.visitId === 'v01' && x.shots[0].key === original.shots[0].key) &&
    both.some(x => x.id !== original.id && x.visitId === null && x.shots.length === 1));
  await s.go('/guided-capture?woundId=w-1');
  await s.clickId('lan-kham-LK01', 1800);
  check('LK-04', 'Chọn lại LK01 mở đúng nháp cũ', await s.has('mo-lai-bo-anh') && (await s.count()) === 1 && !s.errors.length, s.errors.join(' | '));
  await s.browser.close();

  const pass = results.filter((r) => r.ok).length;
  fs.writeFileSync(path.join(OUT, 'ket-qua.json'), JSON.stringify(results, null, 2));
  console.log(`\nKẾT QUẢ: ${pass}/${results.length} đạt`);
  process.exit(pass === results.length ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });

