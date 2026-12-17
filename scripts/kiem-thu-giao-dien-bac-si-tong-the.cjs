// 15/12/2026: kiểm thử cải thiện giao diện vai trò bác sĩ (trang chủ "Đang thực hiện", thẻ vết có số đo, so sánh ảnh,
// Gán vùng mô mở lại ở trạng thái xem và chỉnh, Hoàn tác / Làm lại, tiến độ phác đồ, thiếu dữ liệu, quyền, ba cỡ màn).
// Chạy trên bản web đang chạy (Chromium), dữ liệu du-lieu-danh-gia-6-buoc.cjs + một phiếu nháp + một lượt khám mở hôm nay.
// node scripts/kiem-thu-giao-dien-bac-si-tong-the.cjs <baseURL> <thư mục kết quả> <thư mục media có wound.y4m>
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const { chromium } = pw;
const fs = require('fs');
const path = require('path');
const { quaHieuChuan } = require('./lib-hieu-chuan.cjs');
const seed = require('./du-lieu-danh-gia-6-buoc.cjs');
const BASE = process.argv[2] || 'http://localhost:8091';
const OUT = process.argv[3] || './kiem-thu-giao-dien-bac-si-tong-the';
const MEDIA = process.argv[4] || '/tmp/media';
const KEY = 'plasmapro.demo.v2';
const NOW = new Date('2026-12-10T09:30:00.000Z');
const EXTRA = `
  d.evaluationDrafts = [{ id: 'D-1', evaluationId: 'E-NHAP-1', woundId: 'w-4', patientId: 'p-3', doctorId: 'u-bs1',
    createdAt: '2026-12-10T08:00:00.000Z', updatedAt: '2026-12-10T08:20:00.000Z', imageId: 'IMG9303', visitId: 'V-3',
    draft: {}, prefill: null, catalogVersion: 'tieu-chi-v1', criteria: { version: 1, step: 1, entries: {} } }];
  d.visits = (d.visits || []).concat([{ id: 'V-OPEN', patientId: 'p-3', code: 'LK04', startedAt: '2026-12-10T08:50:00.000Z', startedBy: 'u-bs1' }]);
  return d;`;
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const check = async (id, ok, note = '') => { results.push({ id, ok: !!ok, note }); console.log(`${ok ? 'ĐẠT' : 'LỖI'}  ${id}${note ? ' · ' + String(note).slice(0, 200) : ''}`); };

async function session(W = 390, H = 844) {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${path.join(MEDIA, 'wound.y4m')}`] });
  const ctx = await b.newContext({ viewport: { width: W, height: H }, locale: 'vi-VN', permissions: ['camera'] });
  const p = await ctx.newPage();
  await p.clock.setFixedTime(NOW);
  p.on('dialog', (d) => d.accept());
  const vis = (l) => l.locator('visible=true');
  const tid = (id) => vis(p.locator(`[data-testid="${id}"]`)).last();
  const has = async (id) => (await vis(p.locator(`[data-testid="${id}"]`)).count()) > 0;
  const text = async (id) => ((await has(id)) ? (await tid(id).innerText()).replace(/\s+/g, ' ').trim() : '');
  const body = () => p.evaluate(() => document.body.innerText);
  const go = async (u, t = 1900) => { await p.goto(BASE + u); await p.waitForTimeout(t); };
  const clickId = async (id, t = 600) => { if (!(await has(id))) return false; await tid(id).click(); await p.waitForTimeout(t); return true; };
  const btn = (re) => vis(p.getByRole('button', { name: re }));
  const click = async (re, t = 600) => { const l = btn(re); if (!(await l.count())) return false; await l.last().click(); await p.waitForTimeout(t); return true; };
  const patch = (src) => p.evaluate(([k, s]) => { const d = JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(new Function('d', s)(d))); }, [KEY, src]);
  const store = () => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
  const overflow = () => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  await go('/', 800); await p.evaluate(() => localStorage.clear()); await go('/', 1000);
  await p.getByPlaceholder('Nhập tên đăng nhập').fill('bacsi'); await p.getByPlaceholder('Nhập mật khẩu').fill('Demo@123');
  await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1300);
  const cb = p.getByRole('checkbox'); if (await cb.count()) { await cb.first().click(); await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1200); }
  const skip = p.getByText('Bỏ qua'); if (await skip.count()) { await skip.first().click(); await p.waitForTimeout(500); }
  await patch(seed().replace(/return d;\s*$/, EXTRA));
  return { b, p, vis, tid, has, text, body, go, clickId, btn, click, patch, store, overflow };
}

(async () => {
  let s = await session();
  // ===== T1. Trang chủ: Đang thực hiện, huy hiệu =====
  await s.go('/doctor');
  await check('T1-01 trang chủ có "Đang thực hiện" với lần khám đang mở và phiếu nháp', (await s.has('dang-thuc-hien')) && /Lần khám đang mở/.test(await s.text('dang-thuc-hien')) && /Bước 2\/6/.test(await s.text('dang-thuc-hien')), await s.text('dang-thuc-hien'));
  await check('T1-02 Phiếu nháp hiện trực tiếp, không lặp huy hiệu đỏ', !(await s.has('huy-hieu-evaluations')) && /Đánh giá nháp/.test(await s.text('dang-thuc-hien')));
  const draftItem = s.vis(s.p.locator('[data-testid^="dang-lam-"]')).filter({ hasText: 'Đánh giá nháp' }).first();
  await draftItem.click(); await s.p.waitForTimeout(2200);
  await check('T1-03 chạm phiếu nháp: mở đúng nháp D-1 của VT02, đúng bước 2/6', /\/evaluate\/w-4/.test(s.p.url()) && /nhap=D-1/.test(s.p.url()) && /2\/6/.test(await s.body()), s.p.url());
  await s.clickId('menu-phieu', 500);
  await check('T1-04 menu phiếu không lặp "Lưu nháp" (chân màn đã có)', (await s.has('bang-menu')) && !/Lưu nháp/.test(await s.text('bang-menu')), await s.text('bang-menu'));
  await s.go('/doctor');
  const visitItem = s.vis(s.p.locator('[data-testid^="dang-lam-"]')).filter({ hasText: 'Lần khám đang mở' }).first();
  await visitItem.click(); await s.p.waitForTimeout(1800);
  await check('T1-05 chạm lần khám đang mở: mở chi tiết lượt LK04 của BN003', /\/visits\/V-OPEN/.test(s.p.url()) && /LK04/.test(await s.body()), s.p.url());
  await s.patch("d.evaluationDrafts = []; d.visits = d.visits.filter((v) => v.id !== 'V-OPEN'); d.labelDrafts = []; return d;");
  await s.go('/doctor');
  await check('T1-06 không còn việc dở: ẩn mục "Đang thực hiện"', !(await s.has('dang-thuc-hien')) && !/Đang thực hiện/.test(await s.body()));
  await s.b.close();

  // ===== T2. Danh sách bệnh nhân, thẻ vết, thiếu dữ liệu =====
  s = await session();
  await s.go('/doctor/patients');
  await check('T2-01 danh sách: mỗi bệnh nhân một thẻ, có mã, khám gần nhất, số vết; nút sắp xếp nằm trong thanh lọc', (await s.has('ds-the-bn')) && (await s.has('ma-bn')) && (await s.has('kham-gan-nhat')) && (await s.has('nut-sap-xep')) && /vết thương đang theo dõi/.test(await s.body()));
  await s.go('/patients/p-3');
  await check('T2-02 thẻ VT02: diện tích 3,6 cm², giảm 12% so với lần trước, ngày đo theo nguồn số đo (LK03)', /3,6 cm²/.test(await s.text('the-vet-VT02')) && /12%/.test(await s.text('the-vet-VT02')) && /Đo ngày 08\/12\/2026 · LK03/.test(await s.text('the-vet-VT02')), await s.text('the-vet-VT02'));
  await check('T2-03 ảnh bìa ghi nguồn và ngày riêng ("Bệnh nhân gửi · 09/12"), không trộn với ngày đo', /Bệnh nhân gửi · 09\/12/.test(await s.text('the-vet-VT02')), '');
  const vt01 = await s.text('the-vet-VT01') || (await s.body());
  await check('T2-04 vết chưa có số đo: hiện "—", không ghi 0, ghi "chưa có số đo"', /Cẳng chân phải[\s\S]*Diện tích —[\s\S]*So với lần đo trước —[\s\S]*chưa có số đo/.test((await s.body()).replace(/\s+/g, ' ')) && !/0 cm²|0%/.test(vt01), '');
  await check('T2-05 không kết luận lành/xấu từ diện tích (không có chữ "cải thiện", "xấu đi" trên thẻ vết)', !/cải thiện|xấu đi|đang lành/i.test(await s.text('the-vet-VT02')));
  await s.go('/patients/p-3?the=lan-kham');
  await check('T2-06 Lịch sử khám: thẻ theo lần khám có giờ, mã lượt, ảnh thu nhỏ, kết quả', /15:00/.test(await s.text('lan-kham-LK03')) && /LK03 · \d+ ảnh/.test(await s.text('lan-kham-LK03')) && /cm²/.test(await s.text('lan-kham-LK03')), await s.text('lan-kham-LK03'));
  await s.go('/patients/p-3?the=quan-ly');
  await check('T2-07 Quản lý: thẻ Thông tin bệnh nhân, Thiết bị, Quyền truy cập, Lưu trữ', (await s.has('the-thong-tin-bn')) && (await s.has('hang-thiet-bi')) && (await s.has('hang-tai-khoan')) && (await s.has('hang-luu-tru')) && /Quyền truy cập/.test(await s.body()));

  // ===== T3. Hồ sơ vết: Ảnh, so sánh, Đánh giá, Phác đồ =====
  await s.go('/wounds/w-4');
  await check('T3-01 đầu màn: vị trí vết, dòng phụ "BN003 · VT02"', (await s.text('vi-tri-vet')) === 'Gót chân trái' && (await s.text('dong-benh-nhan')) === 'BN003 · VT02');
  const imgBox = await s.tid('anh-lon-IMG9309').boundingBox().catch(() => null);
  // Ảnh giữ tỉ lệ gốc: ảnh ngang 4:3 rộng hết vùng nội dung (bị giới hạn bởi bề ngang); ảnh dọc tối đa khoảng 48% chiều cao màn.
  await check('T3-02 ảnh chính lớn nhất có thể theo tỉ lệ gốc: rộng hết vùng nội dung hoặc cao ≥ 40% màn, không quá 50%', !!imgBox && (imgBox.width >= 390 - 32 - 2 || imgBox.height >= 844 * 0.4) && imgBox.height <= 844 * 0.5, imgBox ? `${Math.round(imgBox.width)}x${Math.round(imgBox.height)}` : 'không thấy');
  await check('T3-03 có dải ảnh thu nhỏ, ảnh đang xem có aria-checked', (await s.has('dai-anh')) && (await s.p.locator('[data-testid^="thumb-"][aria-checked="true"]').count()) >= 1);
  await check('T3-04 mã ảnh không hiện ở thẻ Ảnh (chuyển vào Chi tiết ảnh)', !/IMG\d{4}/.test((await s.text('nguon-anh-dang-xem')) + (await s.text('nhan-anh-dang-xem')) + (await s.text('dong-nguon-anh'))));
  await s.clickId('so-sanh-anh', 1800);
  await check('T3-05 So sánh ảnh: hai cột Trước / Sau, có nguồn ảnh', /\/compare\/w-4/.test(s.p.url()) && /^Trước/.test(await s.text('anh-truoc')) && /^Sau/.test(await s.text('anh-sau')) && /(Bác sĩ chụp|Bệnh nhân gửi)/.test(await s.text('anh-sau')), `${await s.text('anh-truoc')} | ${await s.text('anh-sau')}`);
  await check('T3-06 So sánh: diện tích chỉ lấy số đo đã xác nhận, ảnh chưa đo ghi "Chưa đo"', /cm²[\s\S]*Đã xác nhận|Chưa đo/.test((await s.text('anh-truoc')) + (await s.text('anh-sau'))) && !/IMG\d{4}/.test((await s.text('anh-truoc')) + (await s.text('anh-sau'))));
  await s.go('/compare/w-4?truoc=IMG9301&sau=IMG9303');
  await check('T3-07 hai ảnh có số đo: kết quả so sánh không tự kết luận lành', !/lành|cải thiện/i.test(await s.body().then((t) => t.split('Trước')[0])), '');
  await s.go('/wounds/w-4?the=danh-gia');
  await check('T3-08 Đánh giá: biểu đồ diện tích, ba chỉ số (hiện tại, lần trước, lần đầu), nút "Đánh giá mới"', (await s.has('dien-bien-dien-tich')) && (await s.has('chi-so-hien-tai')) && (await s.has('chi-so-lan-truoc')) && (await s.has('chi-so-lan-dau')) && (await s.btn(/^Đánh giá mới$/).count()) > 0);
  await s.go('/wounds/w-4?the=phac-do');
  await check('T3-09 Phác đồ: phác đồ đang áp dụng có thanh tiến độ và lịch tuần', (await s.has('tien-do-phac-do')) && (await s.has('lich-tuan')));
  await s.click(/^Thêm phác đồ mới$/, 1800);
  await check('T3-10 "Thêm phác đồ mới" mở lập phác đồ đúng BN003 và VT02', /\/plan\/p-3\?woundId=w-4/.test(s.p.url()), s.p.url());

  // ===== T4. Gán vùng mô: mở lại, chọn vùng, Hoàn tác / Làm lại, lưu =====
  await s.go('/guided-capture?woundId=w-4&anh=IMG9303&tu=ho-so', 2200);
  for (let i = 0; i < 6 && (await s.text('ten-buoc')) !== 'Gán vùng mô'; i++) {
    const st = await s.text('ten-buoc');
    if (st === 'Kiểm tra ảnh') await s.click(/^Dùng ảnh này$/, 800);
    else if (st === 'Hiệu chuẩn') await quaHieuChuan(s.p);
    else if (st === 'Chọn điểm trên vết') await s.click(/^Xác nhận điểm$/, 800);
    else if (st === 'Xác định hướng đầu') { if (!(await s.click(/^Xác nhận hướng đầu$/, 800)) || (await s.text('ten-buoc')) === st) await s.click(/^Bỏ qua hướng đầu$/, 800); }
    else if (st === 'Đường viền') { if (!(await s.click(/^Tiếp$/, 800))) await s.click(/^Xác nhận đường viền$/, 800); }
    else break;
  }
  const regs0 = (await s.store()).images.find((i) => i.id === 'IMG9303').tissue?.regions ?? [];
  await check('T4-01 mở lại ảnh có vùng: hiện đủ vùng, "Chạm vào vùng để chỉnh sửa", không tự sang tạo vùng mới', (await s.text('ten-buoc')) === 'Gán vùng mô' && regs0.length > 0 && (await s.text('cau-nhac-vung-mo')).endsWith('Chạm vào vùng để chỉnh sửa') && !(await s.has('loai-mo-granulation')), `${regs0.length} vùng | ${await s.text('cau-nhac-vung-mo')}`);
  await check('T4-02 có Thêm vùng, Hoàn tác, Làm lại, Tiếp tục ở chân màn; chú giải màu theo loại mô', (await s.has('them-vung-khac')) && (await s.has('hoan-tac-vung')) && (await s.has('lam-lai-vung')) && (await s.btn(/^(Tiếp tục|Xong, về Xem lại)$/).count()) > 0 && (await Promise.all(regs0.map((r) => s.has(`chu-giai-${r.tissue}`)))).every(Boolean));
  await s.clickId(`vung-${regs0[0].id}`, 400);
  await check('T4-03 chạm vùng 1: chọn vùng để chỉnh đường bao', /Kéo các điểm sát bờ mô/.test(await s.text('cau-nhac-vung-mo')) && (await s.has('ten-vung-dang-chon')));
  const h = s.vis(s.p.locator(`[aria-label^="Vùng 1 · "][aria-label*=", điểm 1"]`)).first();
  const hb = await h.boundingBox();
  await s.p.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2); await s.p.mouse.down(); await s.p.mouse.move(hb.x + hb.width / 2 + 20, hb.y + hb.height / 2 + 8, { steps: 6 }); await s.p.mouse.up(); await s.p.waitForTimeout(400);
  const redoOff = (await s.tid('lam-lai-vung').getAttribute('aria-disabled')) === 'true';
  const hb1 = await h.boundingBox();
  await s.clickId('hoan-tac-vung', 400);
  const hb2 = await h.boundingBox();
  const redoOn = (await s.tid('lam-lai-vung').getAttribute('aria-disabled')) !== 'true';
  await s.clickId('lam-lai-vung', 400);
  const hb3 = await h.boundingBox();
  await check('T4-04 kéo điểm, Hoàn tác trả điểm về chỗ cũ, Làm lại áp lại thao tác', redoOff && redoOn && Math.abs(hb2.x - hb.x) < 2 && Math.abs(hb3.x - hb1.x) < 2, JSON.stringify({ redoOff, redoOn, x0: hb.x, x1: hb1.x, x2: hb2.x, x3: hb3.x }));
  await s.clickId('hoan-tac-vung', 400);
  await s.click(/^Xong vùng này$/, 400);
  await s.clickId('them-vung-khac', 400);
  await check('T4-05 Thêm vùng: sang chọn loại mô và khoanh vùng', /Chọn loại mô và khoanh vùng/.test(await s.text('cau-nhac-vung-mo')) && (await s.has('loai-mo-granulation')));
  await s.clickId('loai-mo-necrotic', 300); await s.click(/^Thêm vùng mô hoại tử$/, 500);
  await s.click(/^Xóa vùng$/, 500);
  await check('T4-06 xóa vùng vừa thêm: về xem và chỉnh, còn nguyên số vùng cũ', /Chạm vào vùng để chỉnh sửa/.test(await s.text('cau-nhac-vung-mo')) && (await s.vis(s.p.locator('[data-testid^="vung-R"]')).count()) >= regs0.length, await s.text('cau-nhac-vung-mo'));
  await s.click(/^Hủy chỉnh nhãn$/, 1500);
  const regs1 = (await s.store()).images.find((i) => i.id === 'IMG9303').tissue?.regions ?? [];
  await check('T4-07 Hủy chỉnh nhãn: vùng đã lưu giữ nguyên (tọa độ ảnh gốc)', JSON.stringify(regs1) === JSON.stringify(regs0));
  await s.b.close();

  // ===== T5. Quyền: bác sĩ khác phụ trách BN003 =====
  s = await session();
  await s.patch("d.patients = d.patients.map((p) => p.id === 'p-3' ? { ...p, doctorId: 'u-bs2' } : p); return d;");
  await s.go('/doctor');
  await check('T5-01 bệnh nhân không do mình phụ trách: không đưa việc dở của BN003 lên trang chủ', !/BN003/.test(await s.text('dang-thuc-hien')));
  await s.go('/wounds/w-4');
  await check('T5-02 hồ sơ vết chỉ xem: không có Gán nhãn, Chụp ảnh', !(await s.btn(/^(Gán nhãn|Chỉnh sửa nhãn)$/).count()) && !(await s.has('nut-chup-anh')));
  await s.b.close();

  // ===== T6. Ba cỡ màn: không tràn ngang =====
  for (const [W, H] of [[360, 800], [390, 844], [430, 932]]) {
    s = await session(W, H);
    const bad = [];
    for (const u of ['/doctor', '/doctor/patients', '/patients/p-3', '/patients/p-3?the=lan-kham', '/patients/p-3?the=quan-ly', '/wounds/w-4', '/wounds/w-4?the=danh-gia', '/wounds/w-4?the=phac-do', '/compare/w-4', '/guided-capture?woundId=w-4&anh=IMG9303&tu=ho-so']) {
      await s.go(u, 1600);
      const o = await s.overflow();
      if (o > 1) bad.push(`${u} +${o}px`);
    }
    await check(`T6-${W} ${W}x${H}: 10 màn không tràn ngang`, bad.length === 0, bad.join(', '));
    await s.b.close();
  }

  const ok = results.filter((r) => r.ok).length;
  console.log(`\nTỔNG: ${ok}/${results.length} đạt`);
  fs.writeFileSync(path.join(OUT, 'ket-qua.json'), JSON.stringify(results, null, 2));
  process.exit(ok === results.length ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
