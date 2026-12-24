// ĐÃ BỎ 24/12/2026: kiểm giao diện cũ, không chạy hết trên bản hiện tại. Xem scripts/da-bo/README.md.
// 15/12/2026: kiểm thử web cho "chọn vị trí trước khi chụp" và luồng chụp bác sĩ (Playwright Chromium, camera giả y4m), qua giao diện ứng dụng đang chạy.
// Dữ liệu: scripts/du-lieu-ho-so-vet.cjs + VT03 gót chân trái của BN003. Không thay kiểm thử trên điện thoại thật (camera thật, phím Back Android).
// node scripts/da-bo/kiem-thu-chon-vi-tri.cjs <baseURL> <thư mục kết quả> <thư mục media: wound.y4m>
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const { chromium } = pw;
const fs = require('fs');
const path = require('path');
const seedHsv = require('../du-lieu-ho-so-vet.cjs');
const { quaHieuChuan, quaBoAnh } = require('../lib-hieu-chuan.cjs');
const BASE = process.argv[2] || 'http://localhost:8090';
const OUT = process.argv[3] || './kq-chon-vi-tri';
const MEDIA = process.argv[4] || '.';
fs.mkdirSync(OUT, { recursive: true });
const KEY = 'plasmapro.demo.v2';
const TODAY = '2026-12-10';
const EXTRA = `
  const base = d.images.find((i) => i.patientId === 'p-3');
  d.wounds.push({ id: 'w-5', patientId: 'p-3', code: 'VT03', location: 'Chi dưới · Gót chân · Trái', locationCode: { region: 'lower_limb', site: 'heel', side: 'left' }, startDate: '2026-12-01', status: 'active' });
  d.images.push({ ...base, id: 'IMG9110', woundId: 'w-5', captureDate: '2026-12-05', uploadDate: '2026-12-05', visitId: undefined, demoAsset: 4, areaCm2: 3.2 });
  return d;`;
const results = [];
const check = (id, name, ok, detail = '') => { results.push({ id, name, ok: !!ok, detail }); console.log(`${ok ? 'ĐẠT ' : 'LỖI '} ${id} ${name}${detail ? ` (${detail})` : ''}`); };

(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${path.join(MEDIA, 'wound.y4m')}`] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'vi-VN', permissions: ['camera'] });
  const p = await ctx.newPage();
  await p.clock.setFixedTime(new Date('2026-12-10T09:30:00.000Z'));
  p.on('dialog', (d) => d.accept());
  const vis = (l) => l.locator('visible=true');
  const go = async (u, t = 1600) => { await p.goto(BASE + u); await p.waitForTimeout(t); };
  const data = () => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
  const patch = (src) => p.evaluate(([k, s]) => { const d = JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(new Function('d', s)(d))); }, [KEY, src]);
  const login = async () => {
    await go('/', 800); await p.evaluate(() => localStorage.clear()); await go('/', 1000);
    await p.getByPlaceholder('Nhập tên đăng nhập').fill('bacsi'); await p.getByPlaceholder('Nhập mật khẩu').fill('Demo@123');
    await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1300);
    const cb = p.getByRole('checkbox'); if (await cb.count()) { await cb.first().click(); await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1200); }
    const skip = p.getByText('Bỏ qua'); if (await skip.count()) { await skip.first().click(); await p.waitForTimeout(500); }
    await patch(seedHsv(TODAY)); await patch(EXTRA);
  };
  const tid = (id) => vis(p.locator(`[data-testid="${id}"]`)).last();
  const has = async (id) => (await vis(p.locator(`[data-testid="${id}"]`)).count()) > 0;
  const text = async (id) => ((await has(id)) ? (await tid(id).innerText()).trim() : '');
  const btn = (name) => vis(p.getByRole('button', { name, exact: true })).last();
  const hasBtn = async (name) => (await vis(p.getByRole('button', { name, exact: true })).count()) > 0;
  const enabled = async (name) => (await hasBtn(name)) && (await btn(name).getAttribute('aria-disabled')) !== 'true';
  const click = async (l, t = 500) => { const ok = await l.click({ timeout: 2500 }).then(() => true, () => false); await p.waitForTimeout(t); return ok; };
  const clickBtn = async (name, t = 700) => ((await hasBtn(name)) ? click(btn(name), t) : false);
  const tap = async (id, fx, fy) => { const box = await tid(id).boundingBox(); if (!box) return; await p.mouse.click(box.x + box.width * fx, box.y + box.height * fy); await p.waitForTimeout(400); };
  const checked = async (id) => (await has(id)) && (await tid(id).getAttribute('aria-checked')) === 'true';
  const title = () => text('ten-buoc');
  const pickBn = () => click(vis(p.getByRole('radio', { name: 'BN003' })).first(), 800);
  const wide = () => p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  const toStep2 = async (area, site, side) => {
    await click(tid(`vung-${area}`), 900);
    if (site) await click(tid(`vi-tri-${site}`), 300);
    if (side) await click(tid(`ben-${side}`), 300);
  };
  // 16/12/2026: sau vị trí là Bước 3/3 "Nguyên nhân vết thương" (chọn "Chưa xác định": tự ghi "Chưa đủ thông tin"), rồi đi tiếp.
  const xacNhanViTri = async (t = 1500) => {
    await clickBtn('Xác nhận vị trí', 900);
    if (await hasBtn('Tạo vết thương mới')) return;
    await causeStep(t);
  };
  const causeStep = async (t = 1500) => {
    if (!(await has('chon-nguyen-nhan'))) return false;
    await click(vis(p.getByRole('radio', { name: 'Chưa xác định', exact: true })).last(), 300);
    if (!(await clickBtn('Tiếp tục chụp ảnh', t))) await clickBtn('Tạo vết thương', t);
    return true;
  };
  /** Camera tới Xem lại, nhanh (gán một vùng mô). */
  const walk = async () => {
    for (let k = 0; k < 30; k++) {
      const t = await title();
      if (/Xem lại/.test(t)) return true;
      if (await has('the-chon-lan-kham')) { if (await has('lan-kham-LK02')) await click(tid('lan-kham-LK02'), 500); else await click(tid('lan-kham-moi'), 500); continue; }
      if (/Chụp ảnh/.test(t)) { await clickBtn('Mở camera', 1500); for (let i = 0; i < 30 && !(await hasBtn('Chụp ảnh')); i++) await p.waitForTimeout(400); await clickBtn('Chụp ảnh', 3500); await quaBoAnh(p); continue; }
      if (/Kiểm tra ảnh/.test(t)) { await click(tid('khung-within'), 300); await clickBtn('Dùng ảnh này', 800); continue; }
      if (/Hiệu chuẩn/.test(t)) { await quaHieuChuan(p); continue; }
      if (/Chọn điểm/.test(t)) { await tap('anh-chon-vet', 0.47, 0.52); await clickBtn('Xác nhận điểm', 700); continue; }
      if (/hướng/i.test(t)) { await tap('anh-huong-dau', 0.5, 0.08); await clickBtn('Xác nhận hướng đầu', 700); continue; }
      if (/viền/i.test(t)) {
        if (!(await clickBtn('Xác nhận đường viền', 800))) { await clickBtn('Khoanh thủ công', 700); await clickBtn('Lưu đường viền', 600); await clickBtn('Tiếp', 800); }
        continue;
      }
      if (/vùng mô/i.test(t)) { await click(tid('loai-mo-granulation'), 300); await click(vis(p.getByRole('button', { name: /^Thêm vùng mô hạt$/i })).last(), 500); await clickBtn('Xong vùng này', 500); if (!(await clickBtn('Tiếp tục', 800))) await clickBtn('Tiếp', 800); continue; }
      if (/dài/.test(t)) { await clickBtn('Bỏ qua đường dài', 700); continue; }
      if (/rộng/.test(t)) { await clickBtn('Bỏ qua đường rộng', 700); continue; }
      if (/Kiểm chứng/.test(t)) { await clickBtn('Tiếp', 800); continue; }
      return false;
    }
    return false;
  };

  await login();
  const n0 = await data();

  // 07 Trang chủ → Chụp ảnh mới → chọn bệnh nhân.
  await go('/', 1400);
  await click(tid('chup-anh-moi'), 1400);
  check('07', 'Trang chủ → Chụp ảnh mới mở màn chọn bệnh nhân, không còn màn chọn luồng', p.url().includes('/capture') && !(await has('luong-a')) && (await hasBtn('BN003') || (await vis(p.getByRole('radio', { name: 'BN003' })).count()) > 0));
  await pickBn();
  check('07b', 'Chọn bệnh nhân rồi hiện vết đang theo dõi và "Thêm vết thương mới"', (await has('vet-VT01')) && (await has('vet-VT03')) && (await has('them-vet-moi')));

  // 01 vết mới: chọn vị trí trước khi chụp; chưa tạo vết thương.
  await click(tid('them-vet-moi'), 1200);
  check('01a', 'Thêm vết thương mới mở Bước 1/3 "Chọn vùng cơ thể", không có nút Tiếp tục, không có sơ đồ cơ thể',
    (await has('chon-vung-co-the')) && /Bước\s1\/3/.test(await text('tien-trinh-vi-tri')) && !(await hasBtn('Tiếp tục')) && !(await has('chon-vi-tri-so-do')));
  check('01b', 'Bước 1 lưới đủ 9 vùng theo mẫu', (await vis(p.locator('[data-testid^="vung-"]')).count()) >= 9 && (await has('vung-khac')));
  await toStep2('ban_chan');
  check('01c', 'Chọn vùng tự sang Bước 2/3, ghi tên vùng "Bàn chân", danh sách vị trí theo vùng', /Bước\s2\/3/.test(await text('tien-trinh-vi-tri')) && (await text('vung-da-chon')) === 'Bàn chân' && (await has('vi-tri-heel')) && (await has('vi-tri-toe_web')) && !(await has('vi-tri-thigh')));
  check('01d', 'Chưa chọn vị trí, bên: Xác nhận bị khóa; không chọn sẵn bên', !(await enabled('Xác nhận vị trí')));
  await click(tid('vi-tri-heel'), 300);
  check('01e', 'Chọn vị trí chi: hiện Trái/Phải, không chọn sẵn bên, chưa xác nhận được', (await has('ben-left')) && (await has('ben-right')) && !(await has('ben-midline')) && !(await checked('ben-left')) && !(await checked('ben-right')) && !(await enabled('Xác nhận vị trí')));
  await click(tid('ben-right'), 300);
  check('01f', 'Tên tổng hợp "Gót chân phải", Xác nhận mở', (await text('ten-vi-tri')) === 'Gót chân phải' && (await enabled('Xác nhận vị trí')));
  // 02 quay lại thay đổi vùng.
  await click(vis(p.getByRole('button', { name: 'Quay lại' })).first(), 700);
  check('02a', 'Quay lại từ Bước 2 về Bước 1, vùng đã chọn còn đánh dấu', (await has('chon-vung-co-the')) && (await checked('vung-ban_chan')));
  await toStep2('ban_tay');
  check('02b', 'Đổi sang Bàn tay: danh sách đổi theo vùng, vị trí cũ bị bỏ', (await has('vi-tri-hand_dorsum')) && !(await has('vi-tri-heel')) && !(await enabled('Xác nhận vị trí')));
  await click(vis(p.getByRole('button', { name: 'Quay lại' })).first(), 700);
  await toStep2('ban_chan', 'heel', 'right');
  await xacNhanViTri(1500);
  const d1 = await data();
  check('01g', 'Xác nhận vị trí, khai báo nguyên nhân rồi mở thẳng camera (luồng A), chưa tạo vết thương', p.url().includes('/guided-capture') && /Chụp ảnh/.test(await title()) && d1.wounds.length === n0.wounds.length);
  check('01h', 'Đầu buồng chụp ghi "Gót chân phải" và "BN003 · VT04"', /Gót chân phải/.test(await text('ngu-canh-chup')) && /BN003 · VT04/.test(await text('ngu-canh-chup')));
  // 12 hủy khi chưa chụp.
  await click(vis(p.getByLabel('Hủy lần chụp')).first(), 1000);
  const d12 = await data();
  // 16/12/2026: sau vị trí có Bước 3/3 Nguyên nhân, hủy có thể về Bước 3 hoặc Bước 2.
  const ve12 = (await has('chon-vi-tri-cu-the')) || (await has('chon-nguyen-nhan'));
  check('12', 'Hủy sau khi xác nhận vị trí, chưa chụp: về màn khai báo vết (vị trí hoặc nguyên nhân), không tạo bản ghi', ve12 && d12.wounds.length === n0.wounds.length && d12.images.length === n0.images.length);

  // 03 không phân bên.
  if (await has('chon-nguyen-nhan')) await click(vis(p.getByRole('button', { name: 'Quay lại' })).first(), 700);
  await click(vis(p.getByRole('button', { name: 'Quay lại' })).first(), 700);
  await toStep2('mong_cung_cut', 'sacrococcygeal');
  check('03', 'Vùng cùng cụt: không hỏi bên, xác nhận được, tên "Vùng cùng cụt"', !(await has('chon-ben')) && (await has('khong-phan-ben')) && (await text('ten-vi-tri')) === 'Vùng cùng cụt' && (await enabled('Xác nhận vị trí')));
  // 04 Khác.
  await click(vis(p.getByRole('button', { name: 'Quay lại' })).first(), 700);
  await toStep2('khac', 'other_site');
  check('04a', 'Khác: có ô nhập tên vị trí; chưa nhập thì không xác nhận', (await has('o-vi-tri-khac')) && !(await enabled('Xác nhận vị trí')));
  await tid('o-vi-tri-khac').fill('mỏm khuỷu sau mổ'); await click(tid('ben-not_applicable'), 300);
  check('04b', 'Nhập tên và chọn "Không phân bên": tên "Mỏm khuỷu sau mổ", xác nhận được', (await text('ten-vi-tri')) === 'Mỏm khuỷu sau mổ' && (await enabled('Xác nhận vị trí')));
  check('VS', 'Màn chọn vị trí không tràn ngang ở 390', !(await wide()));

  // 06 trùng vị trí trong luồng chụp: tiếp tục vết hiện có.
  await click(vis(p.getByRole('button', { name: 'Quay lại' })).first(), 700);
  await toStep2('ban_chan', 'heel', 'left');
  await xacNhanViTri(1000);
  check('06a', 'Trùng vị trí: bảng "Đã có vết thương tại vị trí này" có ảnh, mã VT03, ngày ghi nhận', (await has('bang-trung-vi-tri')) && (await has('trung-VT03')) && /05\/12\/2026/.test(await text('trung-VT03')));
  check('06b', 'Bảng có Tiếp tục theo dõi, Tạo vết thương mới, Quay lại', (await hasBtn('Tiếp tục theo dõi vết thương hiện có')) && (await hasBtn('Tạo vết thương mới')) && (await hasBtn('Quay lại')));
  await clickBtn('Tiếp tục theo dõi vết thương hiện có', 1500);
  check('06c', 'Tiếp tục vết hiện có: sang luồng B của VT03, không chọn lại vị trí', p.url().includes('woundId=w-5') && /Gót chân trái/.test(await text('ngu-canh-chup')) && /VT03/.test(await text('ngu-canh-chup')));

  // 05 hai vết cùng vị trí (Thêm vết thương từ hồ sơ bệnh nhân).
  await go('/patients/p-3', 1500);
  await clickBtn('Thêm vết thương', 1200);
  check('4.3', 'Hồ sơ bệnh nhân → Thêm vết thương mở thẳng màn chọn vùng cơ thể', await has('chon-vung-co-the'));
  await toStep2('ban_chan', 'heel', 'left');
  await xacNhanViTri(1000);
  await clickBtn('Tạo vết thương mới', 900); await causeStep(1500);
  const d5 = await data();
  const heelL = d5.wounds.filter((w) => w.patientId === 'p-3' && w.locationCode && w.locationCode.site === 'heel' && w.locationCode.side === 'left');
  check('05', 'Tạo vết mới cùng vị trí: hai vết riêng mã (VT03, VT04), không gộp', heelL.length === 2 && new Set(heelL.map((w) => w.code)).size === 2 && p.url().includes('/wounds/'));

  // 08 từ hồ sơ bệnh nhân → Chụp ảnh.
  await go('/patients/p-3', 1500);
  await clickBtn('Chụp ảnh', 1200);
  check('08', 'Hồ sơ bệnh nhân → Chụp ảnh: kế thừa BN003, chọn vết hoặc thêm vết mới', p.url().includes('/capture') && /BN003/.test(await text('bn-da-chon')) && (await has('them-vet-moi')));

  // 17, 21 luồng A trọn vẹn: Lưu và đánh giá (bấm hai lần liên tiếp).
  await go('/capture?bn=p-3', 1400);
  await click(tid('them-vet-moi'), 1100);
  await toStep2('ban_chan', 'foot_dorsum', 'right');
  await xacNhanViTri(1500);
  const okA = await walk();
  check('A', 'Luồng A: camera → Kiểm tra ảnh → đánh dấu → Gán vùng mô → Kiểm chứng → Xem lại, không có bước Bệnh nhân, Vết thương', okA && !/Bệnh nhân|Vết thương/.test(await title()));
  check('6a', 'Xem lại có vị trí, mã bệnh nhân · mã vết, lần khám, hai nút Lưu và đánh giá / Chỉ lưu ảnh',
    /Mu bàn chân phải/.test(await text('xem-lai')) && /BN003 · VT05/.test(await text('xem-lai')) && /LK02/.test(await text('xem-lai')) && (await hasBtn('Lưu và đánh giá')) && (await hasBtn('Chỉ lưu ảnh')));
  const before17 = await data();
  await btn('Lưu và đánh giá').dblclick().catch(() => undefined);
  await p.waitForTimeout(2500);
  const d17 = await data();
  const newW = d17.wounds.find((w) => !before17.wounds.some((x) => x.id === w.id));
  check('17', 'Lưu và đánh giá: lưu ảnh, nhãn trước rồi mở phiếu đánh giá đúng ảnh', p.url().includes('/evaluate/') && p.url().includes('imageId=') && !!newW && d17.images.some((i) => i.woundId === newW.id && i.tissue && i.tissue.regions.length === 1));
  // 16/12/2026: một bộ 3-5 ảnh, đếm ảnh không phải ảnh hỗ trợ (một ảnh đại diện).
  const chinh = (d) => d.images.filter((i) => i.setRole !== 'supporting').length;
  check('21', 'Bấm lưu hai lần liên tiếp: một vết, một ảnh đại diện', d17.wounds.length === before17.wounds.length + 1 && chinh(d17) === chinh(before17) + 1);
  check('8a', 'Vết mới lưu mã vị trí và nhóm hiển thị, nguyên nhân đúng như khai báo (Chưa xác định), vào lần khám đang mở (không tạo lần khám mới)',
    !!newW && newW.locationCode.site === 'foot_dorsum' && newW.locationCode.area === 'ban_chan' && JSON.stringify(newW.cause || {}).includes('unknown') && (d17.visits || []).length === (before17.visits || []).length);

  // 09, 10, 11, 18 luồng B từ hồ sơ vết, lần khám LK02: chụp lại, chỉ lưu ảnh, chụp vết khác.
  await go('/guided-capture?woundId=w-3&visitId=V-C&tu=ho-so', 1800);
  check('09', 'Hồ sơ vết → Chụp ảnh: mở thẳng camera, không chọn lại bệnh nhân, vết, vị trí', /Chụp ảnh/.test(await title()) && /Bàn tay trái/.test(await text('ngu-canh-chup')) && /BN003 · VT01/.test(await text('ngu-canh-chup')) && !(await has('chon-vung-co-the')));
  const okB = await walk();
  check('11', 'Chụp lại trong lần khám đang mở: Xem lại báo thay ảnh cũ (ảnh cũ giữ, chuyển Không sử dụng)', okB && (await has('thay-anh-cu')));
  const before18 = await data();
  await clickBtn('Chỉ lưu ảnh', 2500);
  const d18 = await data();
  check('18a', 'Chỉ lưu ảnh: màn "Đã lưu ảnh" với Chụp vết thương khác, Về hồ sơ vết thương; lần khám không bị đóng',
    (await has('da-luu-anh')) && (await hasBtn('Chụp vết thương khác')) && (await hasBtn('Về hồ sơ vết thương')) && (d18.visits || []).length === (before18.visits || []).length);
  check('11b', 'Ảnh cũ của VT01 trong LK02 vẫn còn (không xóa)', d18.images.some((i) => i.id === 'IMG9103'));
  await clickBtn('Chụp vết thương khác', 1500);
  check('10', 'Chụp vết khác: giữ BN003 và lần khám LK02, chọn vết khác hoặc thêm vết mới', p.url().includes('/capture') && /LK02/.test(await text('bn-da-chon')) && (await has('them-vet-moi')));
  await click(tid('vet-VT02'), 400);
  await clickBtn('Chụp vết thương này', 1500);
  check('10b', 'Vết khác trong cùng lần khám: camera mở với lần khám LK02 cố định', p.url().includes('visitId=V-C') && /Chụp ảnh/.test(await title()) && !(await has('the-chon-lan-kham')));

  // 13 hủy giữa gán nhãn (luồng A).
  await go('/capture?bn=p-3', 1400);
  await click(tid('them-vet-moi'), 1100);
  await toStep2('chi_duoi', 'knee', 'left');
  await xacNhanViTri(1500);
  const before13 = await data();
  for (let k = 0; k < 12 && !/vùng mô/i.test(await title()); k++) {
    const t = await title();
    if (await has('the-chon-lan-kham')) { await click(tid('lan-kham-LK02'), 500); continue; }
    if (/Chụp ảnh/.test(t)) { await clickBtn('Mở camera', 1500); for (let i = 0; i < 30 && !(await hasBtn('Chụp ảnh')); i++) await p.waitForTimeout(400); await clickBtn('Chụp ảnh', 3500); await quaBoAnh(p); continue; }
    if (/Kiểm tra ảnh/.test(t)) { await click(tid('khung-within'), 300); await clickBtn('Dùng ảnh này', 800); continue; }
    if (/Hiệu chuẩn/.test(t)) { await quaHieuChuan(p); continue; }
    if (/Chọn điểm/.test(t)) { await tap('anh-chon-vet', 0.47, 0.52); await clickBtn('Xác nhận điểm', 700); continue; }
    if (/hướng/i.test(t)) { await clickBtn('Bỏ qua hướng đầu', 700); continue; }
    if (/viền/i.test(t)) { if (!(await clickBtn('Xác nhận đường viền', 800))) { await clickBtn('Tiếp tục, chưa có đường viền', 800); } continue; }
  }
  const atTissue = /vùng mô/i.test(await title());
  await click(vis(p.getByRole('button', { name: 'Quay lại' })).first(), 1500);
  const d13 = await data();
  check('13', 'Hủy giữa Gán vùng mô: không tạo vết, ảnh, lần khám', atTissue && d13.wounds.length === before13.wounds.length && d13.images.length === before13.images.length && (d13.visits || []).length === (before13.visits || []).length);

  // 15 ảnh bệnh nhân gửi.
  await go('/guided-capture?woundId=w-3&anh=IMG9105', 2200);
  check('15', 'Gán nhãn ảnh bệnh nhân gửi: mở ảnh gốc ở Kiểm tra ảnh, kế thừa BN003 · VT01, không mở camera', /Kiểm tra ảnh/.test(await title()) && /BN003 · VT01/.test(await text('ngu-canh-chup')) && !(await hasBtn('Mở camera')));

  // 19 dữ liệu cũ: sửa vị trí vết cũ (mã từ sơ đồ cơ thể, không có nhóm).
  await go('/wound-edit/w-3', 1600);
  check('19', 'Vết cũ (chọn từ sơ đồ cơ thể) mở lại đúng Bàn tay · Cả bàn tay · Trái, chưa đổi thì Lưu khóa',
    (await checked('vung-ban_tay')) && (await checked('vi-tri-hand')) && (await checked('ben-left')) && !(await enabled('Lưu')) && !(await has('chon-vi-tri-so-do')));

  // Cỡ màn 360 và 430: không tràn ngang ở hai màn chọn vị trí.
  for (const [w, h] of [[360, 800], [430, 932]]) {
    await p.setViewportSize({ width: w, height: h });
    await go('/wound-new/p-3', 1400);
    const w1 = await wide();
    await toStep2('mong_cung_cut', 'buttock', 'right');
    const w2 = await wide();
    check(`VS-${w}`, `Màn chọn vị trí ${w}×${h}: không tràn ngang, nút Xác nhận nhìn thấy`, !w1 && !w2 && (await hasBtn('Xác nhận vị trí')));
  }

  const pass = results.filter((r) => r.ok).length;
  fs.writeFileSync(path.join(OUT, 'ket-qua.json'), JSON.stringify(results, null, 2));
  console.log(`\nKết quả: ${pass}/${results.length}`);
  await b.close();
  process.exit(pass === results.length ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
