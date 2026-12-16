// 15/12/2026: chụp ảnh TRƯỚC (master) và SAU (nhánh chọn vị trí trước khi chụp) cho luồng chọn vị trí vết thương và buồng chụp bác sĩ.
// Cùng dữ liệu (scripts/du-lieu-ho-so-vet.cjs + VT03 gót chân trái), cùng camera giả (wound.y4m), cùng thao tác, cùng khung hình.
// Kịch bản tự nhận màn đang mở theo tiêu đề bước, nên chạy được trên cả bản cũ lẫn bản mới. Ảnh chỉ để duyệt giao diện,
// không thay kiểm thử trên máy thật.
// node scripts/chup-chon-vi-tri-luong-chup.cjs <baseURL> <thư mục ảnh> <thư mục media có wound.y4m> [rộng] [cao]
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const { chromium } = pw;
const fs = require('fs');
const path = require('path');
const seedHsv = require('./du-lieu-ho-so-vet.cjs');
const { quaHieuChuan } = require('./lib-hieu-chuan.cjs');
const BASE = process.argv[2] || 'http://localhost:8090';
const OUT = process.argv[3] || './anh-vi-tri';
const MEDIA = process.argv[4] || '/tmp/media';
const W = Number(process.argv[5] || 390), H = Number(process.argv[6] || 844);
fs.mkdirSync(OUT, { recursive: true });
const KEY = 'plasmapro.demo.v2';
const TODAY = '2026-12-10';
const NOW = new Date('2026-12-10T09:30:00.000Z');
// VT03 của BN003 ở gót chân trái (có ảnh), để thử cảnh báo trùng vị trí.
const EXTRA = `
  const base = d.images.find((i) => i.patientId === 'p-3');
  d.wounds.push({ id: 'w-5', patientId: 'p-3', code: 'VT03', location: 'Chi dưới · Gót chân · Trái', locationCode: { region: 'lower_limb', site: 'heel', side: 'left' }, startDate: '2026-12-01', status: 'active' });
  d.images.push({ ...base, id: 'IMG9110', woundId: 'w-5', captureDate: '2026-12-05', uploadDate: '2026-12-05', visitId: undefined, demoAsset: 4, areaCm2: 3.2 });
  return d;`;

(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${path.join(MEDIA, 'wound.y4m')}`] });
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, locale: 'vi-VN', permissions: ['camera'] });
  const p = await ctx.newPage();
  await p.clock.setFixedTime(NOW);
  p.on('dialog', (d) => d.accept());
  const vis = (l) => l.locator('visible=true');
  const go = async (u, t = 1800) => { await p.goto(BASE + u); await p.waitForTimeout(t); };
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
  const btn = (name) => vis(p.getByRole('button', { name, exact: true })).last();
  const hasBtn = async (name) => (await vis(p.getByRole('button', { name, exact: true })).count()) > 0;
  const click = async (l, t = 500) => { const ok = await l.click({ timeout: 2500 }).then(() => true, () => false); await p.waitForTimeout(t); return ok; };
  const clickBtn = async (name, t = 700) => ((await hasBtn(name)) ? click(btn(name), t) : false);
  const clickText = async (text, t = 400) => click(vis(p.getByText(text, { exact: true })).first(), t);
  const tap = async (id, fx, fy) => { const box = await tid(id).boundingBox(); if (!box) return; await p.mouse.click(box.x + box.width * fx, box.y + box.height * fy); await p.waitForTimeout(400); };
  const top = async () => { await p.evaluate(() => { window.scrollTo(0, 0); document.querySelectorAll('*').forEach((e) => { if (e.scrollTop) e.scrollTop = 0; }); }); await p.waitForTimeout(250); };
  const bottom = async () => { await p.evaluate(() => { document.querySelectorAll('*').forEach((e) => { if (e.scrollHeight > e.clientHeight + 4 && getComputedStyle(e).overflowY !== 'visible') e.scrollTop = e.scrollHeight; }); }); await p.waitForTimeout(300); };
  const shot = async (name, opts = {}) => {
    if (!opts.keep) await top();
    if (opts.scrollTo && (await has(opts.scrollTo))) { await tid(opts.scrollTo).scrollIntoViewIfNeeded(); await p.waitForTimeout(300); }
    if (opts.end) await bottom();
    await p.screenshot({ path: path.join(OUT, `${name}.png`) });
    fs.writeFileSync(path.join(OUT, `${name}.txt`), await p.evaluate(() => document.body.innerText));
    console.log('ảnh', name);
  };
  const title = async () => ((await has('ten-buoc')) ? (await tid('ten-buoc').innerText()).trim() : '');
  const addRegion = () => click(vis(p.getByRole('button', { name: /^Khoanh vùng (mô hạt|giả mạc)$/i })).last(), 500);

  /** Đi hết buồng chụp tới Xem lại, chụp ảnh từng màn (tiền tố pre). */
  const walk = async (pre) => {
    const seen = new Set();
    for (let k = 0; k < 30; k++) {
      const t = await title();
      if (/Xem lại/i.test(t)) { await shot(`${pre}-xem-lai`); await shot(`${pre}-xem-lai-cuoi`, { end: true }); return; }
      if (await has('the-chon-lan-kham')) {
        await shot(`${pre}-00-chon-lan-kham`);
        if (await has('lan-kham-LK02')) await click(tid('lan-kham-LK02'), 600); else await click(tid('lan-kham-moi'), 600);
        continue;
      }
      if (/Chụp ảnh/i.test(t) || (await hasBtn('Mở camera'))) {
        if (!seen.has('cam')) { await shot(`${pre}-01-camera-chua-mo`); seen.add('cam'); }
        await clickBtn('Mở camera', 1500);
        for (let i = 0; i < 30 && !(await hasBtn('Chụp ảnh')); i++) await p.waitForTimeout(500);
        await p.waitForTimeout(600);
        await shot(`${pre}-02-camera-dang-ngam`);
        await clickBtn('Chụp ảnh', 3500);
        continue;
      }
      if (/Kiểm tra ảnh/i.test(t)) {
        await click(tid('khung-within'), 400);
        await shot(`${pre}-03-kiem-tra-anh`);
        if (!(await clickBtn('Dùng ảnh này', 900))) await clickBtn('Tiếp tục', 900);
        continue;
      }
      if (/Hiệu chuẩn/.test(t)) {
        await shot(`${pre}-03b-hieu-chuan`);
        await quaHieuChuan(p, 900);
        continue;
      }
      if (/Chọn (điểm|vết)/i.test(t)) {
        await shot(`${pre}-04a-chon-vet`);
        await tap('anh-chon-vet', 0.47, 0.52);
        await shot(`${pre}-04b-chon-vet-da-cham`);
        if (!(await clickBtn('Xác nhận điểm', 800))) await clickBtn('Xác nhận', 800);
        continue;
      }
      if (/hướng/i.test(t)) {
        await tap('anh-huong-dau', 0.5, 0.08);
        await shot(`${pre}-05-huong-dau`);
        if (!(await clickBtn('Xác nhận hướng đầu', 800))) await clickBtn('Xác nhận', 800);
        continue;
      }
      if (/viền|bao/i.test(t)) {
        await shot(`${pre}-06a-duong-bao`);
        if (!(await clickBtn('Xác nhận đường viền', 900)) && !(await clickBtn('Xác nhận đường bao', 900))) {
          if (!(await clickBtn('Khoanh thủ công', 800))) await clickBtn('Vẽ đường bao', 800);
          await shot(`${pre}-06b-khoanh`);
          if (!(await clickBtn('Lưu đường viền', 700))) await clickBtn('Lưu đường bao', 700);
          if (!(await clickBtn('Tiếp', 900))) await clickBtn('Tiếp tục', 900);
        }
        continue;
      }
      if (/vùng mô|Chọn mô cho vùng/i.test(t)) {
        await shot(`${pre}-07a-vung-mo`);
        await click(tid('loai-mo-granulation'), 300);
        await addRegion();
        await clickBtn('Xác nhận vùng 1', 500);
        await shot(`${pre}-07b-vung-mo-da-ghi-nhan`);
        if (!(await clickBtn('Tiếp tục', 900))) await clickBtn('Tiếp', 900);
        continue;
      }
      if (/dài/i.test(t)) {
        await tap('anh-duong-dai', 0.33, 0.52); await tap('anh-duong-dai', 0.62, 0.52);
        await shot(`${pre}-08a-chieu-dai`);
        await clickBtn('Xác nhận đường dài', 800);
        continue;
      }
      if (/rộng/i.test(t)) {
        await tap('anh-duong-rong', 0.47, 0.38); await tap('anh-duong-rong', 0.47, 0.66);
        await shot(`${pre}-08b-chieu-rong`);
        await clickBtn('Xác nhận đường rộng', 800);
        continue;
      }
      if (/Kiểm chứng/i.test(t)) {
        await shot(`${pre}-09-kiem-chung`);
        if (!(await clickBtn('Tiếp', 900))) await clickBtn('Tiếp tục', 900);
        continue;
      }
      if (/Bệnh nhân/i.test(t)) {
        await click(vis(p.getByRole('radio', { name: 'BN003' })).first(), 400);
        await shot(`${pre}-10-benh-nhan`);
        await clickBtn('Tiếp', 900);
        continue;
      }
      if (/Vết thương/i.test(t)) {
        await shot(`${pre}-11a-vi-tri-so-do`);
        await clickText('Chi dưới'); await clickText('Gót chân'); await clickText('Phải');
        await clickText('Chấn thương'); await clickText('Va đập'); await clickText('Đã xác định');
        await shot(`${pre}-11b-vi-tri-danh-sach`, { scrollTo: 'chon-vi-tri' });
        await clickBtn('Tiếp', 900);
        continue;
      }
      console.log('không nhận ra màn:', t); await shot(`${pre}-khong-ro-${k}`); return;
    }
  };

  // ---- 1. Đường vào và chọn vị trí ----
  await login();
  await go('/', 1500);
  await shot('01-trang-chu');
  await click(tid('chup-anh-moi'), 1500);
  await shot('02-chup-anh-moi');
  if (await has('luong-b')) await click(tid('luong-b'), 1200); // bản cũ: màn chọn hai luồng
  await shot('03-chon-benh-nhan');
  await click(vis(p.getByRole('radio', { name: 'BN003' })).first(), 800);
  await shot('04-chon-vet-hien-co');
  await shot('04b-chon-vet-hien-co-cuoi', { end: true });
  // Màn chọn vị trí: bản cũ là "Thêm vết thương" có sơ đồ cơ thể; bản mới mở từ "Thêm vết thương mới".
  if (await has('them-vet-moi')) await click(tid('them-vet-moi'), 1200); else await go('/wound-new/p-3', 1600);
  await shot('05-chon-vung-co-the');
  if (await has('vung-ban_chan')) {
    await click(tid('vung-ban_chan'), 900);
    await shot('06a-chon-vi-tri-cu-the');
    await click(tid('vi-tri-heel'), 400);
    await click(tid('ben-left'), 400);
    await shot('06b-vi-tri-da-chon');
    await clickBtn('Xác nhận', 1000);
    await shot('07-canh-bao-trung-vi-tri');
  } else {
    await shot('06a-chon-vi-tri-cu-the', { scrollTo: 'chon-vi-tri' });
    await clickText('Chi dưới'); await clickText('Gót chân'); await clickText('Trái');
    await shot('06b-vi-tri-da-chon', { scrollTo: 'vi-tri-da-chon' });
    await shot('07-canh-bao-trung-vi-tri', { scrollTo: 'trung-vi-tri' });
  }
  // Các vùng khác của màn 2 (chỉ bản mới).
  if (await hasBtn('Tiếp tục theo dõi vết thương hiện có')) {
    await clickBtn('Tiếp tục theo dõi vết thương hiện có', 1500);
    await shot('07b-tiep-tuc-vet-hien-co');
    await go('/wound-new/p-3', 1500);
    await click(tid('vung-mong_cung_cut'), 900); await click(tid('vi-tri-sacrococcygeal'), 400);
    await shot('06c-khong-phan-ben');
    await clickBtn('Bước trước', 600); await p.goBack().catch(() => undefined); await p.waitForTimeout(600);
    await go('/wound-new/p-3', 1500);
    await click(tid('vung-khac'), 900);
    await click(tid('vi-tri-other_site'), 400);
    if (await has('o-vi-tri-khac')) await tid('o-vi-tri-khac').fill('Mỏm khuỷu sau mổ');
    await click(tid('ben-not_applicable'), 400);
    await shot('06d-vi-tri-khac');
  }

  // ---- 2. Luồng A: vết thương mới, gót chân phải ----
  await login();
  await go('/', 1200);
  await click(tid('chup-anh-moi'), 1500);
  if (await has('luong-a')) await click(tid('luong-a'), 1500);
  else {
    await click(vis(p.getByRole('radio', { name: 'BN003' })).first(), 800);
    await click(tid('them-vet-moi'), 1200);
    await click(tid('vung-ban_chan'), 900); await click(tid('vi-tri-heel'), 400); await click(tid('ben-right'), 400);
    await clickBtn('Xác nhận', 1500);
  }
  await walk('A');
  if (!(await clickBtn('Lưu và đánh giá', 2500))) await clickBtn('Lưu ảnh, đánh giá tiếp', 2500);
  await shot('A-12-phieu-danh-gia');

  // ---- 3. Luồng B: từ hồ sơ vết VT01 (lượt LK02), Chỉ lưu ảnh, chụp vết khác ----
  await login();
  await go('/guided-capture?woundId=w-3&visitId=V-C&tu=ho-so', 2000);
  await walk('B');
  await clickBtn('Chỉ lưu ảnh', 2500);
  await shot('B-12-sau-chi-luu-anh');
  if (await clickBtn('Chụp vết thương khác', 1500)) await shot('B-13-chup-vet-khac');

  // ---- 4. Gán nhãn ảnh bệnh nhân gửi ----
  await go('/guided-capture?woundId=w-3&anh=IMG9105', 2400);
  await shot('C-01-anh-benh-nhan-kiem-tra');
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
