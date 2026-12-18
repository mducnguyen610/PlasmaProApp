// 15/12/2026 (PR 98, cập nhật theo yêu cầu 12:01 và 12:03 của chủ dự án): kiểm thử web cho
//  - màn Hiệu chuẩn: nhận diện tem tự động, xác nhận và lưu nháp.
//  - tab Đánh giá: lần khám mới nhất chưa đo; ảnh bìa thẻ vết ngang, dọc, vuông (contain, nhãn không đè ảnh);
//  - lịch phác đồ: chú giải đủ trạng thái, chạm ngày xem chi tiết; so sánh ảnh xoay 90/180/270;
//  - ba vai trò ở 360 × 800, 390 × 844, 430 × 932 sau khi đổi FONT_SCALE về 1,0.
// Đây là kiểm thử thuật toán và giao diện trên ảnh dựng sẵn có kích thước biết trước, KHÔNG phải kiểm chứng độ chính xác trên ảnh thật.
// Chuẩn bị: python3 scripts/tao-anh-kiem-thu-tem.py <thư mục bản web>/kt-anh
// node scripts/kiem-thu-hieu-chuan-tem.cjs <baseURL> <thư mục kết quả> <thư mục media có wound.y4m>
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const { chromium } = pw;
const fs = require('fs');
const { quaBoAnh } = require('./lib-hieu-chuan.cjs');
const path = require('path');
const seed = require('./du-lieu-danh-gia-6-buoc.cjs');
const BASE = process.argv[2] || 'http://localhost:8091';
const OUT = process.argv[3] || './kiem-thu-hieu-chuan-tem';
const MEDIA = process.argv[4] || '/tmp/media';
const ONLY = process.argv[5] || '';
const KEY = 'plasmapro.demo.v2';
const NOW = new Date('2026-12-10T09:30:00.000Z');
const SHOTS = path.join(OUT, 'anh');
fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const check = async (id, ok, note = '') => { results.push({ id, ok: !!ok, note }); console.log(`${ok ? 'ĐẠT' : 'LỖI'}  ${id}${note ? ' · ' + String(note).slice(0, 220) : ''}`); };
const want = (k) => !ONLY || ONLY.split(',').includes(k);

async function session(user = 'bacsi', W = 390, H = 844, extra = '') {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${path.join(MEDIA, 'wound.y4m')}`] });
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, locale: 'vi-VN', permissions: ['camera'] });
  const p = await ctx.newPage();
  await p.clock.setFixedTime(NOW);
  p.on('dialog', (d) => d.accept());
  const vis = (l) => l.locator('visible=true');
  const tid = (id) => vis(p.locator(`[data-testid="${id}"]`)).last();
  const has = async (id) => (await vis(p.locator(`[data-testid="${id}"]`)).count()) > 0;
  const text = async (id) => ((await has(id)) ? (await tid(id).innerText()).replace(/\s+/g, ' ').trim() : '');
  const go = async (u, t = 1900) => { await p.goto(BASE + u); await p.waitForTimeout(t); };
  const clickId = async (id, t = 600) => { if (!(await has(id))) return false; await tid(id).click(); await p.waitForTimeout(t); return true; };
  const btn = (re) => vis(p.getByRole('button', { name: re }));
  const click = async (re, t = 600) => { const l = btn(re); if (!(await l.count())) return false; await l.last().click(); await p.waitForTimeout(t); return true; };
  const patch = (src) => p.evaluate(([k, s]) => { const d = JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(new Function('d', s)(d))); }, [KEY, src]);
  const store = () => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
  const overflow = () => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  const step = () => text('ten-buoc');
  const box = (id) => tid(id).boundingBox();
  const tapAt = async (id, fx, fy, t = 250) => { const r = await box(id); await p.mouse.click(r.x + r.width * fx, r.y + r.height * fy); await p.waitForTimeout(t); };
  const shot = async (name, id) => { if (id && (await has(id))) await tid(id).screenshot({ path: path.join(SHOTS, name + '.png') }); else await p.screenshot({ path: path.join(SHOTS, name + '.png') }); };
  await go('/', 800); await p.evaluate(() => localStorage.clear()); await go('/', 1000);
  await p.getByPlaceholder('Nhập tên đăng nhập').fill(user); await p.getByPlaceholder('Nhập mật khẩu').fill('Demo@123');
  await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1300);
  const cb = p.getByRole('checkbox'); if (await cb.count()) { await cb.first().click(); await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1200); }
  const skip = p.getByText('Bỏ qua'); if (await skip.count()) { await skip.first().click(); await p.waitForTimeout(500); }
  if (user === 'bacsi') await patch(seed().replace(/return d;\s*$/, `${extra}\n  return d;`));
  return { b, p, vis, tid, has, text, go, clickId, btn, click, patch, store, overflow, step, box, tapAt, shot };
}

const GEO = JSON.parse(fs.readFileSync(path.join(process.argv[6] || '/tmp/web-sau/kt-anh', 'tem-ngang.json'), 'utf8'));
const TEM_IMG = `
  d.images = d.images.map((i) => i.id === 'IMG9303' ? { ...i, uri: '${BASE}/kt-anh/tem-ngang.png', demoAsset: undefined, capture: { width: 1600, height: 900 } } : i);`;

/** Đi tới bước có tên name trong luồng gán nhãn hoặc chụp; các bước đánh dấu khác đi qua bằng thao tác ngắn nhất. */
async function walkTo(s, name, max = 12) {
  for (let i = 0; i < max; i++) {
    const st = await s.step();
    if (st === name) return true;
    if (st === 'Kiểm tra ảnh') { if (await s.has('khung-within')) await s.clickId('khung-within', 300); await s.click(/^Dùng ảnh này$/, 900); }
    else if (st === 'Hiệu chuẩn') { if (!(await s.click(/^Tiếp$/, 800))) { await s.click(/^Không có tem \/ Không sử dụng được$/, 300); await s.click(/^Không có tem$/, 800); } }
    else if (st === 'Chọn điểm trên vết') { if (!(await s.has('dau-chon-vet'))) await s.tapAt('anh-chon-vet', 0.45, 0.5); await s.click(/^Xác nhận điểm$/, 800); }
    else if (st === 'Xác định hướng đầu') await s.click(/^Bỏ qua hướng đầu$/, 800);
    else if (st === 'Đường viền') { if (await s.click(/^Khoanh lại$/, 800)) { await s.click(/^Lưu đường viền$/, 700); await s.click(/^Tiếp$/, 800); } else if (!(await s.click(/^Tiếp$/, 800))) if (!(await s.click(/^Xác nhận đường viền$/, 800))) { await s.click(/^Khoanh thủ công$/, 800); await s.click(/^Lưu đường viền$/, 700); await s.click(/^Tiếp$/, 800); } }
    else if (st === 'Gán vùng mô') { if (!(await s.click(/^Tiếp tục$/, 800))) await s.clickId('tiep-vung-mo', 800); }
    else if (st === 'Chiều dài') { if (!(await s.click(/^Tiếp$/, 800))) await s.click(/^Bỏ qua đường dài$/, 800); }
    else if (st === 'Chiều rộng') { if (!(await s.click(/^Tiếp$/, 800))) await s.click(/^Bỏ qua đường rộng$/, 800); }
    else if (st === 'Kiểm chứng') await s.click(/^Tiếp$/, 800);
    else { console.log('walkTo dừng ở', st); return false; }
  }
  console.log('walkTo hết lượt ở', await s.step());
  return (await s.step()) === name;
}

(async () => {
  // ===== HC. Màn Hiệu chuẩn trên ảnh dựng sẵn 1600 × 900, tem 20 × 20 mm (200 px) xoay 20°, sát mép phải =====
  if (want('hc')) {
    const s = await session('bacsi', 390, 844, TEM_IMG);
    await s.go('/guided-capture?woundId=w-4&anh=IMG9303&tu=ho-so', 2400);
    await s.click(/^Dùng ảnh này$/, 900);
    await s.p.getByTestId('vung-tem').last().waitFor();
    await check('HC-01 tự nhận diện tem, không yêu cầu chấm góc', (await s.step()) === 'Hiệu chuẩn' && !(await s.has('dem-goc-tem')));
    await s.click(/^Xác nhận tem$/, 1200);
    await check('HC-02 xác nhận một lần để chuyển bước', (await s.step()) === 'Chọn điểm trên vết');
    const draft = (await s.store()).labelDrafts.find(d => d.imageId === 'IMG9303');
    const state = JSON.parse(draft?.state ?? '{}');
    await check('HC-03 lưu vị trí tem xoay trong nháp', state.stampDecision === 'stamp' && !!state.stampDetector &&
      GEO.corners.every(([x,y]) => state.stampCorners.some(([u,v]) => Math.hypot(x-u,y-v) < 0.01)));
    await s.click(/^Bước trước$/, 800);
    await check('HC-04 giữ tem khi quay lại', await s.has('vung-tem') &&
      (await s.text('cau-nhac-hieu-chuan')).includes('Vị trí tem đã xác nhận'));
    await s.click(/^Chỉnh thủ công$/);
    await check('HC-05 mở lại bốn góc đã xác nhận', await s.has('goc-tem-4'));
    await s.clickId('dat-lai-tem');
    await s.click(/^Hủy$/);
    await check('HC-06 hủy giữ khung đã xác nhận', await s.has('vung-tem') && !(await s.has('goc-tem-1')));
    await s.click(/^Chỉnh thủ công$/);
    await s.clickId('dat-lai-tem');
    const points = [[0.25,0.22],[0.65,0.22],[0.65,0.78],[0.25,0.78]];
    for (const i of [0,2,1,3]) await s.tapAt('khung-hieu-chuan', ...points[i]);
    await check('HC-07 chặn khung tự cắt', await s.btn(/^Xác nhận tem$/).last().isDisabled());
    await s.clickId('dat-lai-tem');
    for (const pt of points) await s.tapAt('khung-hieu-chuan', ...pt);
    const handle = await s.box('goc-tem-1');
    const x = handle.x + handle.width / 2, y = handle.y + handle.height / 2;
    await s.p.mouse.move(x,y); await s.p.mouse.down();
    await s.p.mouse.move(x+16,y,{ steps: 5 }); await s.p.mouse.up();
    await s.p.waitForTimeout(300);
    await check('HC-08 kéo góc', Math.abs((await s.box('goc-tem-1')).x - handle.x - 16) < 3);
    await s.click(/^Xác nhận tem$/, 1200);
    const edited = (await s.store()).labelDrafts.find(d => d.imageId === 'IMG9303');
    const manual = JSON.parse(edited?.state ?? '{}');
    await check('HC-09 lưu khung thủ công', manual.stampDecision === 'stamp' && !manual.stampDetector &&
      manual.stampCorners.length === 4 && manual.stampCorners[0][0] > 0.26 && manual.stampCorners[0][0] < 0.35);
    await s.b.close();
  }

  // ===== NS. Chụp mới: không có tem / tem không dùng được, nhập tay khi không hiệu chuẩn =====
  if (want('ns')) {
    const s = await session();
    await s.go('/guided-capture?woundId=w-3&lanKham=moi', 2500);
    await s.click(/^Mở camera$/, 1500);
    let on = false;
    for (let i = 0; i < 30 && !on; i++) { await s.p.waitForTimeout(500); on = (await s.btn(/^Chụp ảnh$/).count()) > 0; }
    if (on) { await s.click(/^Chụp ảnh$/, 3500); await quaBoAnh(s.p); }
    await walkTo(s, 'Hiệu chuẩn');
    await check('NS-01 chụp mới: Hiệu chuẩn có "Không có tem / Không sử dụng được" và "Chụp lại"', (await s.step()) === 'Hiệu chuẩn' && (await s.has('khong-co-tem')) && (await s.has('chup-lai-tem')));
    await s.click(/^Không có tem \/ Không sử dụng được$/, 400);
    await s.shot('hc-12-chon-ly-do');
    await s.click(/^Tem không sử dụng được$/, 900);
    await check('NS-02 chọn "Tem không sử dụng được": tiếp tục được, sang Chọn vết', (await s.step()) === 'Chọn điểm trên vết');
    await walkTo(s, 'Chiều dài');
    const nc = await s.text('chua-hieu-chuan');
    await check('NS-03 bước Chiều dài không có tem: không quy đổi, ghi rõ chỉ nhập tay; vẫn đặt được đường', /Tem không sử dụng được: chỉ nhập số đo thủ công/.test(nc) && !(await s.has('uoc-tinh-tem')), nc);
    await s.tapAt('anh-duong-dai', 0.35, 0.5); await s.tapAt('anh-duong-dai', 0.6, 0.5);
    await s.p.getByLabel(/Dài đo thực tế/).last().fill('3,5');
    await s.p.waitForTimeout(300);
    await s.p.getByText('Thước đo trên vết thương', { exact: true }).last().click();
    await s.shot('hc-13-khong-hieu-chuan-nhap-tay');
    await s.click(/^Xác nhận đường dài$/, 800);
    await walkTo(s, 'Xem lại', 8);
    await check('NS-04 Xem lại: "Không hiệu chuẩn · Tem không sử dụng được"', /Không hiệu chuẩn · Tem không sử dụng được/.test(await s.text('dong-hieu-chuan')), await s.text('dong-hieu-chuan'));
    await s.click(/^Chỉ lưu ảnh$/, 2500);
    const d = await s.store();
    const im = d.images.filter((i) => i.woundId === 'w-3').sort((a, b) => (b.capturedAt || '').localeCompare(a.capturedAt || ''))[0];
    await check('NS-05 lưu: trạng thái 1 (chưa hiệu chuẩn, lý do "unusable"), không có ước tính, số đo tay 3,5 cm giữ riêng, đường đo vẫn lưu',
      im?.stamp?.status === 'none' && im.stamp.noStampReason === 'unusable' && !im.stampEstimate && im.dims?.lengthCm === 3.5 && !!im.lines?.length, JSON.stringify({ id: im?.id, s: im?.stamp?.status, r: im?.stamp?.noStampReason, e: im?.stampEstimate, d: im?.dims }));
    await s.b.close();
  }

  // ===== DG. Tab Đánh giá: lần khám mới nhất chưa có số đo =====
  if (want('dg')) {
    const s = await session('bacsi', 390, 844, `
  d.images = d.images.concat([{ ...d.images.find((i) => i.id === 'IMG9301'), id: 'IMG9399', visitId: 'V-OPEN', captureDate: '2026-12-10', uploadDate: '2026-12-10', areaCm2: null, status: 'unlabeled', measureMethod: undefined }]);
  d.visits = (d.visits || []).concat([{ id: 'V-OPEN', patientId: 'p-3', code: 'LK04', startedAt: '2026-12-10T08:50:00.000Z', startedBy: 'u-bs1' }]);`);
    await s.go('/wounds/w-4?the=danh-gia');
    const cur = await s.text('chi-so-hien-tai'), note = await s.text('kham-moi-chua-do');
    await check('DG-01 nhãn "Lần đo gần nhất", "So với lần đo trước", "So với lần đo đầu"', /Lần đo gần nhất/.test(cur) && /So với lần đo trước/.test(await s.text('chi-so-lan-truoc')) && /So với lần đo đầu/.test(await s.text('chi-so-lan-dau')));
    await check('DG-02 lần khám mới nhất (LK04) chưa đo: ghi rõ, số liệu là lần đo ngày khác, có ngày đo', /LK04/.test(note) && /chưa có số đo/.test(note) && /Số liệu trên là lần đo ngày \d\d\/\d\d\/2026/.test(note) && /\d\d\/\d\d\/2026/.test(cur), `${cur} | ${note}`);
    await check('DG-03 so với lần đo trước chỉ từ hai số đo đã xác nhận (bỏ qua lần khám chưa đo), thiếu thì "Chưa đủ dữ liệu", không ghi 0', /Chưa đủ dữ liệu|[-+]?\d/.test(await s.text('chi-so-lan-truoc')) && !/\b0 ?%/.test(await s.text('chi-so-lan-truoc')), await s.text('chi-so-lan-truoc'));
    await s.shot('dg-01-lan-kham-chua-do', 'tom-tat-dien-tich');
    await s.b.close();
  }

  // ===== AB. Ảnh bìa thẻ vết: ngang, dọc, vuông =====
  if (want('ab')) {
    const s = await session();
    for (const [name, ratio] of [['ngang', 16 / 9], ['doc', 9 / 16], ['vuong', 1]]) {
      await s.patch(`d.images = d.images.map((i) => i.patientId === 'p-3' ? { ...i, uri: '${BASE}/kt-anh/${name}.png', demoAsset: undefined } : i); return d;`);
      await s.go('/patients/p-3', 2200);
      const frame = s.p.locator('[data-testid="khung-anh-dai-dien"]:visible').first();
      const r = await frame.evaluate((el) => {
        const img = el.querySelector('img'); const fb = el.getBoundingClientRect();
        const cs = img ? getComputedStyle(img) : null;
        const lab = el.parentElement?.querySelector('[data-testid="nguon-anh-dai-dien"]')?.getBoundingClientRect();
        return { fit: cs?.objectFit, nat: img ? img.naturalWidth / img.naturalHeight : 0, fw: fb.width, fh: fb.height, fb: fb.bottom, lt: lab ? lab.top : null };
      });
      await check(`AB-${name} ảnh bìa ${name}: khung 16:10, contain, ảnh gốc tỷ lệ ${ratio.toFixed(2)} không méo, nhãn nguồn nằm dưới khung (không đè ảnh)`,
        Math.abs(r.fw / r.fh - 1.6) < 0.03 && r.fit === 'contain' && Math.abs(r.nat - ratio) < 0.02 && r.lt !== null && r.lt >= r.fb - 0.5, JSON.stringify(r));
      await frame.locator('xpath=..').screenshot({ path: path.join(SHOTS, `ab-anh-bia-${name}.png`) });
    }
    await s.b.close();
  }

  // ===== LP. Lịch phác đồ: chú giải đủ trạng thái, chạm ngày xem chi tiết =====
  if (want('lp')) {
    const s = await session();
    await s.go('/wounds/w-4?the=phac-do', 2200);
    const hasLegend = await s.has('chu-giai-lich-tuan');
    await s.click(/^Xem đủ chú giải$/, 400);
    const n = await s.p.locator('[data-testid^="chu-giai-"]:visible').count();
    const days = s.p.locator('[data-testid^="ngay-lich-"]:visible');
    const nd = await days.count();
    if (nd) { await days.nth(Math.min(2, nd - 1)).click(); await s.p.waitForTimeout(400); }
    await check('LP-01 lịch tuần: chú giải, "Xem đủ chú giải" hiện đủ 10 trạng thái, chạm ngày hiện chi tiết', hasLegend && n >= 11 && nd === 7 && (await s.has('chi-tiet-ngay')), `chú giải ${n - 1} · ngày ${nd} · ${await s.text('chi-tiet-ngay')}`);
    await s.shot('lp-01-lich-tuan', 'lich-tuan');
    await s.b.close();
  }

  // ===== XO. So sánh ảnh: xoay 90°, 180°, 270° =====
  if (want('xo')) {
    const s = await session();
    for (const R of [90, 180, 270]) {
      await s.patch(`d.images = d.images.map((i) => i.id === 'IMG9301' ? { ...i, head: { deg: ${R}, source: 'doctor', at: 't', by: 'u-bs1' } } : i.id === 'IMG9303' ? { ...i, head: { deg: 0, source: 'doctor', at: 't', by: 'u-bs1' } } : i); return d;`);
      await s.go('/compare/w-4?truoc=IMG9301&sau=IMG9303', 2200);
      const r = await s.tid('khung-anh-sau').evaluate((el) => {
        const ib = el.getBoundingClientRect(), ob = el.parentElement.getBoundingClientRect();
        const img = el.querySelector('img')?.getBoundingClientRect(), svg = el.querySelector('svg')?.getBoundingClientRect();
        const card = el.closest('[data-testid="anh-sau"]')?.getBoundingClientRect();
        return { inside: ib.left >= ob.left - 1 && ib.right <= ob.right + 1 && ib.top >= ob.top - 1 && ib.bottom <= ob.bottom + 1, inCard: card ? ob.left >= card.left - 1 && ob.right <= card.right + 1 : false,
          sameOverlay: img && svg ? Math.abs(img.left - svg.left) < 1.5 && Math.abs(img.top - svg.top) < 1.5 && Math.abs(img.width - svg.width) < 1.5 && Math.abs(img.height - svg.height) < 1.5 : 'không có lớp phủ' };
      });
      const txt = await s.text('can-huong-dau');
      await check(`XO-${R} xoay ${R}°: ảnh "Sau" nằm trọn trong khung và thẻ, lớp phủ trùng ảnh, trang không tràn ngang`,
        new RegExp(`xoay ${R}°`).test(txt) && r.inside && r.inCard && r.sameOverlay !== false && (await s.overflow()) <= 1, `${txt} ${JSON.stringify(r)}`);
      await s.shot(`xo-so-sanh-xoay-${R}`);
    }
    await s.b.close();
  }

  // ===== VT. Ba vai trò, ba cỡ màn sau FONT_SCALE 1,0 =====
  if (want('vt')) {
    for (const [W, H] of [[360, 800], [390, 844], [430, 932]]) {
      for (const [role, user] of [['bac-si', 'bacsi'], ['benh-nhan', 'benhnhan'], ['quan-tri', 'quantri']]) {
        const s = await session(user, W, H);
        await s.go('/', 2200);
        const of = await s.overflow();
        const clipped = await s.p.evaluate(() => [...document.querySelectorAll('div[dir="auto"], span')].filter((e) => e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflow === 'hidden' && !e.textContent.includes('…') && e.clientWidth > 0 && !getComputedStyle(e).webkitLineClamp?.match(/\d/)).length);
        await check(`VT-${role}-${W} trang chủ ${role} ${W} × ${H}: không tràn ngang`, of <= 1, `tràn ${of}px · ${clipped} phần tử cắt chữ không có dấu …`);
        await s.shot(`vt-${role}-${W}`);
        await s.b.close();
      }
    }
  }

  const ok = results.filter((r) => r.ok).length;
  console.log(`\n${ok}/${results.length} đạt`);
  fs.writeFileSync(path.join(OUT, 'ket-qua.json'), JSON.stringify(results, null, 2));
  process.exit(ok === results.length ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
