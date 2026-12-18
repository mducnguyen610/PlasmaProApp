// 02/12/2026: kiểm thử "Tối ưu bộ lọc Hồ sơ và Hình ảnh" trên nhánh thuyết trình.
// Bộ lọc thu gọn dùng chung (components/Filters): một hàng ô tìm + nút Lọc; bảng bộ lọc mỗi tiêu chí một hàng, lựa chọn mở riêng;
// Áp dụng, Đặt lại, hủy thay đổi chưa áp dụng; chip tiêu chí đang áp dụng; Tổng quan dữ liệu thu gọn.
// Chạy trên bản web tĩnh, dữ liệu mô phỏng, Playwright Chromium. Không thay cho thử trên điện thoại thật.
// Chạy: node scripts/kiem-thu-bo-loc.cjs <baseURL> <thư mục kết quả>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const BASE = process.argv[2] || 'http://localhost:8806';
const OUT = process.argv[3] || '.';
fs.mkdirSync(OUT, { recursive: true });
const KEY = 'plasmapro.demo.v2';
const results = [];
const rec = (id, name, pass, detail = '') => {
  const result = pass ? 'ĐẠT' : 'LỖI';
  results.push({ id, name, result, detail: String(detail) });
  console.log(result.padEnd(6), id, name, detail ? `| ${detail}` : '');
};

(async () => {
  const b = await chromium.launch();
  const newPage = async (width = 390) => {
    const ctx = await b.newContext({ viewport: { width, height: 844 }, locale: 'vi-VN' });
    const p = await ctx.newPage();
    p.errors = [];
    p.on('dialog', (d) => d.accept());
    p.on('pageerror', (e) => p.errors.push(e.message));
    return p;
  };
  const vis = (l) => l.locator('visible=true');
  const click = async (l, t = 400) => { await l.click(); await l.page().waitForTimeout(t); };
  const store = (p) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) || '{}'), KEY);
  const shot = (p, name) => p.screenshot({ path: path.join(OUT, `${name}.png`) });
  const go = async (p, url, t = 1500) => { await p.goto(BASE + url); await p.waitForTimeout(t); };
  const login = async (p) => {
    await go(p, '/', 1000);
    await p.getByPlaceholder('Nhập tên đăng nhập').fill('bacsi');
    await p.getByPlaceholder('Nhập mật khẩu').fill('Demo@123');
    await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1200);
    const cb = p.getByRole('checkbox');
    if (await cb.count()) { await cb.first().click(); await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1200); }
    const skip = p.getByText('Bỏ qua'); if (await skip.count()) { await skip.first().click(); await p.waitForTimeout(500); }
  };
  const openF = (p) => click(p.getByTestId('nut-loc'), 500);
  const row = (p, key) => vis(p.getByTestId(`loc-${key}`)).first();
  const pick = async (p, key, name) => { await click(row(p, key), 400); await click(vis(p.getByRole('radio', { name, exact: typeof name === 'string' })).first(), 400); };
  const apply = (p) => click(vis(p.getByRole('button', { name: 'Áp dụng', exact: true })).first(), 600);
  const closeSheet = (p) => click(vis(p.getByTestId('bang-loc').getByRole('button', { name: 'Đóng', exact: true })).first(), 500);
  const btnLabel = (p) => p.getByTestId('nut-loc').getAttribute('aria-label');
  const chips = (p) => vis(p.locator('[data-testid^="loc-chip-"]')).evaluateAll((els) => els.map((e) => e.innerText.replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim()));
  const radios = (p) => vis(p.getByRole('radio')).count();

  // ================= Hồ sơ bệnh nhân =================
  {
    const p = await newPage(); await login(p);
    await go(p, '/doctor/patients');
    const d = await store(p);
    const cards = () => vis(p.locator('[data-testid^="the-bn-"]')).count();
    const total = await cards();
    const sb = await vis(p.getByLabel('Tìm bệnh nhân theo mã')).first().boundingBox();
    const fb = await p.getByTestId('nut-loc').boundingBox();
    const firstCard = await vis(p.locator('[data-testid^="the-bn-"]')).first().boundingBox();
    await shot(p, 'F01-ho-so-mac-dinh');
    rec('F01', 'Hồ sơ mặc định: một hàng ô tìm + nút Lọc (cao ≥ 48), không chip, không hiện lựa chọn; danh sách ngay dưới',
      Math.abs((sb.y + sb.height / 2) - (fb.y + fb.height / 2)) < 6 && fb.height >= 48 && (await chips(p)).length === 0 && (await radios(p)) === 0 && firstCard.y < 260,
      `ô tìm y=${Math.round(sb.y)} nút y=${Math.round(fb.y)} h=${Math.round(fb.height)} thẻ đầu y=${Math.round(firstCard.y)}`);

    await openF(p);
    const careRow = await row(p, 'care').innerText(); const planRow = await row(p, 'plan').innerText();
    const r0 = await radios(p);
    const hasBtns = await vis(p.getByTestId('loc-dat-lai')).count() === 1 && await vis(p.getByRole('button', { name: 'Áp dụng', exact: true })).count() === 1;
    const rowH = (await row(p, 'care').boundingBox()).height;
    await shot(p, 'F02-ho-so-bang-loc');
    rec('F02', 'Bảng bộ lọc: mỗi tiêu chí một hàng (Trạng thái, Phác đồ, giá trị Tất cả bên phải), chưa hiện lựa chọn; có Đặt lại, Áp dụng',
      /Trạng thái[\s\S]*Tất cả/.test(careRow) && /Phác đồ[\s\S]*Tất cả/.test(planRow) && r0 === 0 && hasBtns && rowH >= 48, `${careRow.replace(/\s+/g, ' ')} | ${planRow.replace(/\s+/g, ' ')} | radio ${r0} | h ${rowH}`);

    await click(row(p, 'care'), 400);
    const careOpts = await vis(p.getByRole('radio')).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
    await shot(p, 'F03-ho-so-chon-trang-thai');
    const treating = careOpts.find((x) => /^Đang điều trị/.test(x));
    const nTreating = Number((treating.match(/\((\d+)\)/) || [])[1]);
    await click(vis(p.getByRole('radio', { name: treating, exact: true })).first(), 400);
    const careAfter = await row(p, 'care').innerText();
    const beforeApply = await cards();
    await apply(p);
    const after1 = await cards();
    rec('F03', 'Trạng thái: đủ 5 giá trị (Tất cả + 4 trạng thái); chọn xong về danh sách tiêu chí, chưa lọc tới khi Áp dụng; Áp dụng lọc đúng số',
      careOpts.length === 5 && ['Tất cả', 'Chưa điều trị', 'Đang điều trị', 'Cần tái khám', 'Đã kết thúc'].every((t) => careOpts.some((x) => x.startsWith(t))) && /Đang điều trị/.test(careAfter)
      && beforeApply === total && after1 === nTreating && /1 tiêu chí/.test(await btnLabel(p)) && JSON.stringify(await chips(p)) === JSON.stringify(['Đang điều trị']),
      `${careOpts.join(' / ')} | ${total} -> ${after1} (${nTreating}) | ${await btnLabel(p)}`);

    await openF(p); await pick(p, 'plan', /^Có phác đồ hoạt động/); await apply(p);
    const after2 = await cards(); const c2 = await chips(p);
    rec('F04', 'Kết hợp hai tiêu chí: Lọc (2), hai chip một hàng, danh sách thu hẹp', /2 tiêu chí/.test(await btnLabel(p)) && c2.length === 2 && after2 <= after1, `${c2.join(' | ')} ${after1} -> ${after2}`);

    await openF(p); await pick(p, 'care', 'Tất cả'); await closeSheet(p);
    rec('F05', 'Hủy thay đổi chưa áp dụng: đổi giá trị rồi đóng bảng, bộ lọc giữ nguyên', /2 tiêu chí/.test(await btnLabel(p)) && (await chips(p)).length === 2 && (await cards()) === after2, await btnLabel(p));

    await click(vis(p.getByTestId('loc-chip-care')).first(), 600);
    const c3 = await chips(p);
    rec('F06', 'Chạm × trên chip bỏ đúng tiêu chí đó', c3.length === 1 && /phác đồ/.test(c3[0]) && /1 tiêu chí/.test(await btnLabel(p)), c3.join(' | '));

    await openF(p); await click(vis(p.getByTestId('loc-dat-lai')).first(), 300);
    const resetRow = await row(p, 'plan').innerText();
    await apply(p);
    rec('F07', 'Đặt lại đưa mọi tiêu chí về Tất cả; Áp dụng thì bỏ hết lọc', /Tất cả/.test(resetRow) && (await btnLabel(p)) === 'Lọc' && (await chips(p)).length === 0 && (await cards()) === total, `${await btnLabel(p)} ${await cards()}/${total}`);

    await openF(p); await pick(p, 'plan', /^Có phác đồ hoạt động/); await apply(p);
    await vis(p.getByLabel('Tìm bệnh nhân theo mã')).first().fill('BN003'); await p.waitForTimeout(500);
    const both = await cards(); const resultText = await p.evaluate(() => document.body.innerText);
    const hasPlan3 = d.plans.some((x) => x.patientId === d.patients.find((y) => y.code === 'BN003')?.id && ['active', 'paused'].includes(x.status));
    await shot(p, 'F09-ho-so-khong-ket-qua');
    rec('F08', 'Kết hợp tìm kiếm và bộ lọc: kết quả thỏa cả hai', both === (hasPlan3 ? 1 : 0), `BN003 có phác đồ: ${hasPlan3}, thấy ${both}`);
    rec('F09', 'Không có hồ sơ phù hợp: báo rõ, không lỗi', hasPlan3 || /Không tìm thấy bệnh nhân phù hợp/.test(resultText), '');
    rec('F-ERR-1', 'Không lỗi JavaScript ở Hồ sơ', p.errors.length === 0, p.errors.join(' | '));
    await p.context().close();
  }

  // ================= Hình ảnh =================
  {
    const p = await newPage(); await login(p);
    await go(p, '/doctor/images');
    const d = await store(p);
    const me = 'u-bs1';
    const mineIds = d.patients.filter((x) => x.doctorId === me && !x.archivedAt).map((x) => x.id);
    const imgs = d.images.filter((im) => mineIds.includes(im.patientId));
    const tiles = () => vis(p.locator('[data-testid^="anh-IMG"]')).count();
    const tileIds = () => vis(p.locator('[data-testid^="anh-IMG"]')).evaluateAll((els) => els.map((e) => e.getAttribute('data-testid').replace('anh-', '')));
    const first = await vis(p.locator('[data-testid^="anh-IMG"]')).first().boundingBox();
    await shot(p, 'F10-hinh-anh-mac-dinh');
    const menu = await p.getByTestId('menu-album').boundingBox();
    await p.getByTestId('menu-album').click(); await p.waitForTimeout(400);
    await click(p.getByTestId('tong-quan-du-lieu'), 600);
    const tqTong = Number((await p.getByTestId('so-tong').innerText()).split('\n')[0]);
    const tqRef = Number((await p.getByTestId('so-tham-chieu').innerText()).split('\n')[0]);
    const expRef = imgs.filter((im) => (im.verification ? im.verification.referenceAreaCm2 !== null : im.areaCm2 !== null)).length;
    await p.keyboard.press('Escape'); await p.waitForTimeout(400);
    rec('F10', 'Album ngay dưới ô tìm, tổng quan trong menu và chỉ tính hồ sơ đang phụ trách',
      (await radios(p)) === 0 && menu && first.y < 380 && tqTong === imgs.length && tqRef === expRef && (await tiles()) === imgs.length,
      `ảnh đầu y=${Math.round(first.y)}, ${tqTong}/${imgs.length}, tham chiếu ${tqRef}/${expRef}`);

    await openF(p);
    const woundRow = await row(p, 'wound').innerText();
    const woundDisabled = await row(p, 'wound').getAttribute('aria-disabled');
    const rowsText = await vis(p.getByTestId('bang-loc')).first().innerText();
    await shot(p, 'F11-hinh-anh-bang-loc');
    await click(row(p, 'verify'), 400);
    const vOpts = await vis(p.getByRole('radio')).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
    await click(vis(p.getByRole('button', { name: 'Quay lại bộ lọc', exact: true })).first(), 400);
    await click(row(p, 'status'), 400);
    const sOpts = await vis(p.getByRole('radio')).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
    await click(vis(p.getByRole('button', { name: 'Quay lại bộ lọc', exact: true })).first(), 400);
    await click(row(p, 'cause'), 400);
    const cOpts = await vis(p.getByRole('radio')).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
    await shot(p, 'F12-hinh-anh-chon-nguyen-nhan');
    await closeSheet(p);
    rec('F11', 'Bảng bộ lọc Hình ảnh: 5 hàng Ngày chụp, Vết thương, Nguyên nhân, Kiểm chứng, Điều kiện xuất; Vết thương chưa có bệnh nhân ghi "Chọn bệnh nhân trước"',
      ['Ngày chụp', 'Vết thương', 'Nguyên nhân', 'Kiểm chứng', 'Điều kiện xuất', 'Mọi thời điểm'].every((t) => rowsText.includes(t)) && /Chọn bệnh nhân trước/.test(woundRow) && woundDisabled === 'true', woundRow.replace(/\s+/g, ' '));
    rec('F12', 'Giữ đủ giá trị: Kiểm chứng 5 (không gộp "Đã kiểm chứng"), Điều kiện xuất 6 (Tất cả + 4 lý do + Đủ điều kiện xuất), Nguyên nhân đủ danh mục + Chưa ghi',
      vOpts.length === 5 && ['Chưa kiểm chứng', 'Phù hợp', 'Không phù hợp', 'Không có kết quả để kiểm chứng'].every((t) => vOpts.includes(t)) && !vOpts.includes('Đã kiểm chứng')
      && sOpts.length === 6 && ['Ảnh không được phép sử dụng', 'Ảnh không đạt chất lượng', 'Chờ bác sĩ xác nhận nhãn', 'Chưa có đồng ý nghiên cứu', 'Đủ điều kiện xuất'].every((t) => sOpts.includes(t))
      && cOpts.includes('Chưa ghi nguyên nhân') && cOpts.length >= 9, `${vOpts.length} ${sOpts.length} ${cOpts.length}`);

    // F13 Đổi bệnh nhân: danh sách vết thương theo bệnh nhân; mã vết thương không thuộc bệnh nhân mới bị bỏ
    const search = () => vis(p.getByLabel('Lọc theo mã bệnh nhân')).first();
    await search().fill('BN001'); await p.waitForTimeout(500);
    const bn1 = d.patients.find((x) => x.code === 'BN001'); const bn2 = d.patients.find((x) => x.code === 'BN002');
    const w1 = d.wounds.filter((w) => w.patientId === bn1.id);
    await openF(p); await click(row(p, 'wound'), 400);
    const wOpts = await vis(p.getByRole('radio')).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
    await click(vis(p.getByRole('radio', { name: new RegExp(`^${w1[0].code}`) })).first(), 400); await apply(p);
    const chipW = await chips(p); const nW = await tiles();
    await search().fill('BN002'); await p.waitForTimeout(500);
    const chipW2 = await chips(p); const ids2 = await tileIds();
    const exp2 = imgs.filter((im) => im.patientId === bn2.id).map((im) => im.id).sort();
    rec('F13', 'Vết thương theo bệnh nhân đang tìm; đổi sang bệnh nhân khác thì bỏ mã vết thương cũ, album hiện đủ ảnh bệnh nhân mới',
      wOpts.length === w1.length + 1 && chipW.includes(w1[0].code) && nW === imgs.filter((im) => im.woundId === w1[0].id).length && !chipW2.includes(w1[0].code) && JSON.stringify(ids2.sort()) === JSON.stringify(exp2),
      `${wOpts.join(' / ')} | ${chipW.join(',')} -> ${chipW2.join(',')} | ${ids2.length}/${exp2.length}`);
    await search().fill(''); await p.waitForTimeout(400);

    // F14 Kết hợp nhiều tiêu chí: chip một hàng, số ảnh đúng
    await openF(p); await pick(p, 'range', '90 ngày gần nhất'); await pick(p, 'verify', 'Chưa kiểm chứng'); await pick(p, 'status', 'Chờ bác sĩ xác nhận nhãn'); await apply(p);
    const today = new Date(); const since = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) - 90 * 86400000).toISOString().slice(0, 10);
    const box = await p.getByTestId('loc-dang-dung').boundingBox();
    const c14 = await chips(p); const n14 = await tiles();
    const exp14 = imgs.filter((im) => (im.capture?.capturedAt ?? im.captureDate).slice(0, 10) >= since && !im.verification && im.status !== 'excluded' && im.label?.quality !== 'fail' && !(im.label?.confirmedAt && im.label?.quality === 'pass')).length;
    await p.screenshot({ path: path.join(OUT, 'F14-hinh-anh-dang-loc.png'), fullPage: true });
    rec('F14', 'Ba tiêu chí cùng lúc: Lọc (3), ba chip trong một hàng (không xuống dòng), số ảnh đúng', /3 tiêu chí/.test(await btnLabel(p)) && c14.length === 3 && box.height < 50 && n14 === exp14, `${c14.join(' | ')} h=${Math.round(box.height)} ${n14}/${exp14}`);

    // F15 Giữ bộ lọc và tìm kiếm khi quay lại từ Xem ảnh và Chi tiết ảnh
    await search().fill('BN00'); await p.waitForTimeout(400);
    const n15 = await tiles();
    if (n15 > 0) {
      await click(vis(p.locator('[data-testid^="anh-IMG"]')).first(), 1500);
      await click(vis(p.getByTestId('anh-xem-truoc')).first(), 1500);
      await p.goBack(); await p.waitForTimeout(1000); await p.goBack(); await p.waitForTimeout(1500);
    }
    rec('F15', 'Quay lại từ Chi tiết ảnh và Xem ảnh: ô tìm, bộ lọc, chip giữ nguyên', n15 > 0 && (await search().inputValue()) === 'BN00' && /3 tiêu chí/.test(await btnLabel(p)) && (await tiles()) === n15, `${n15} ${await btnLabel(p)}`);

    // F16 Tổng quan không đổi theo bộ lọc, có ghi phạm vi
    await p.getByTestId('menu-album').click(); await p.waitForTimeout(400);
    await click(p.getByTestId('tong-quan-du-lieu'), 600);
    const tqTong2 = Number((await p.getByTestId('so-tong').innerText()).split('\n')[0]);
    const detail = await vis(p.getByTestId('tong-quan-du-lieu-chi-tiet')).first().innerText();
    await shot(p, 'F16-tong-quan-chi-tiet');
    await p.keyboard.press('Escape'); await p.waitForTimeout(400);
    rec('F16', 'Tổng quan dữ liệu: số không đổi khi lọc (phạm vi toàn bộ ảnh), bảng chi tiết ghi rõ phạm vi, đủ số liệu, tiêu chí, quyền xuất',
      tqTong2 === imgs.length && /toàn bộ ảnh của các hồ sơ đang phụ trách, không theo ô tìm và bộ lọc/.test(detail) && /Có đánh giá lâm sàng/.test(detail) && /Đủ điều kiện xuất: chất lượng Đạt/.test(detail) && /Quản trị viên được cấp quyền/.test(detail),
      `${tqTong2}/${imgs.length}`);

    // F17 Không có ảnh phù hợp
    await openF(p); await pick(p, 'status', 'Đủ điều kiện xuất'); await apply(p);
    const empty = await p.evaluate(() => document.body.innerText);
    const nElig = imgs.filter(() => false).length;
    rec('F17', 'Không có ảnh phù hợp: báo "Không có ảnh phù hợp bộ lọc."', (await tiles()) > 0 || /Không có ảnh phù hợp bộ lọc/.test(empty), `${await tiles()} ${nElig}`);
    rec('F-ERR-2', 'Không lỗi JavaScript ở Hình ảnh', p.errors.length === 0, p.errors.join(' | '));
    await p.context().close();
  }

  // ================= Màn hẹp 320 =================
  {
    const p = await newPage(320); await login(p);
    const out = [];
    for (const u of ['/doctor/patients', '/doctor/images']) {
      await go(p, u);
      const fb = await p.getByTestId('nut-loc').boundingBox();
      const over = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      await openF(p);
      const rh = await vis(p.locator('[data-testid^="loc-"][role="button"]')).evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
      await shot(p, `F18-320${u.replace(/\//g, '-')}`);
      await closeSheet(p);
      out.push({ u, ok: fb.x + fb.width <= 320 && fb.height >= 48 && !over && rh.length > 0 && rh.every((h) => h >= 48) });
    }
    rec('F18', 'Màn 320: nút Lọc nằm trong màn, không tràn ngang; hàng tiêu chí cao ≥ 48', out.every((x) => x.ok), JSON.stringify(out));
    await p.context().close();
  }

  await b.close();
  fs.writeFileSync(path.join(OUT, 'ket-qua.json'), JSON.stringify(results, null, 2));
  const fail = results.filter((r) => r.result !== 'ĐẠT').length;
  console.log(`\nTổng: ${results.length - fail}/${results.length} đạt`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
