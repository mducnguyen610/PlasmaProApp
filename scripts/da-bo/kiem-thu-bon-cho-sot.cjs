// ĐÃ BỎ 24/12/2026: kiểm giao diện cũ, không chạy hết trên bản hiện tại. Xem scripts/da-bo/README.md.
// 10/12/2026 (bốn chỗ sót và chữ nhỏ): kiểm tra hành vi trên bản web, cùng dữ liệu du-lieu-vung-mo.cjs, khung 390 x 844.
// node scripts/da-bo/kiem-thu-bon-cho-sot.cjs <baseURL> <thư mục ảnh>
// Phạm vi: lý do PUSH 3.0 mở được, revPWAT mở phiếu (tiến độ, chưa có tổng), dòng Mẫu của khoa (chưa có mẫu, N mẫu, chưa gắn khoa),
// tab Ảnh khi chưa có lượt mở. Chụp vào đúng lượt và chụp lại đúng ảnh: kiem-thu-vung-mo.cjs (V5-01 đến V5-07).
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const { chromium } = pw;
const fs = require('fs');
const path = require('path');
const seed = require('../du-lieu-vung-mo.cjs');
const BASE = process.argv[2] || 'http://localhost:8091';
const OUT = process.argv[3] || './anh-bon-cho-sot';
fs.mkdirSync(OUT, { recursive: true });
const KEY = 'plasmapro.demo.v2';
const results = [];
const check = (id, ok, detail = '') => { results.push({ id, ok: !!ok, detail }); console.log(`${ok ? 'ĐẠT' : 'LỖI'}  ${id}${detail ? ` · ${String(detail).slice(0, 160)}` : ''}`); };

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'vi-VN' });
  const p = await ctx.newPage();
  await p.clock.setFixedTime(new Date('2026-12-10T02:00:00.000Z'));
  const go = async (url, t = 1800) => { await p.goto(BASE + url); await p.waitForTimeout(t); };
  const body = () => p.evaluate(() => document.body.innerText);
  const shot = (name) => p.screenshot({ path: path.join(OUT, `${name}.png`) });
  const patch = (fn) => p.evaluate(([k, s]) => { const d = JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(new Function('d', s)(d))); }, [KEY, fn]);

  await go('/', 800); await p.evaluate(() => localStorage.clear()); await go('/', 1000);
  await p.getByPlaceholder('Nhập tên đăng nhập').fill('bacsi');
  await p.getByPlaceholder('Nhập mật khẩu').fill('Demo@123');
  await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1300);
  const cb = p.getByRole('checkbox'); if (await cb.count()) { await cb.first().click(); await p.getByText('Đăng nhập', { exact: true }).last().click(); await p.waitForTimeout(1200); }
  const skip = p.getByText('Bỏ qua'); if (await skip.count()) { await skip.first().click(); await p.waitForTimeout(500); }
  await patch(seed());

  // 1. PUSH 3.0
  await go('/new-evaluation/w-4');
  let t = await body();
  const card = p.locator('[data-testid="thang-push-the"]'); const grp = p.locator('[data-testid="thang-push"]');
  const info = p.getByRole('button', { name: 'Lý do PUSH 3.0 chưa khả dụng', exact: true });
  check('P-01 thẻ PUSH giữ nhãn "Chưa khả dụng", thẻ bị vô hiệu', /PUSH 3\.0\s*Chưa khả dụng/.test(t) && (await grp.getAttribute('aria-disabled')) === 'true', await grp.getAttribute('aria-disabled'));
  check('P-02 không còn dòng giải thích lặp ở cuối màn', !/quyền tích hợp biểu mẫu PUSH/.test(t), t.slice(-160));
  check('P-03 nút (i) có nhãn trợ năng, bấm được, đang đóng', (await info.count()) === 1 && (await info.isEnabled()) && (await info.getAttribute('aria-expanded')) === 'false', await info.getAttribute('aria-expanded'));
  await info.click(); await p.waitForTimeout(400);
  t = await body();
  check('P-04 bấm (i) mở lý do ngay trong thẻ', /Chưa có xác nhận quyền tích hợp biểu mẫu PUSH 3\.0 và bản tiếng Việt\./.test(await card.innerText()) && (await info.getAttribute('aria-expanded')) === 'true', await card.innerText());
  check('P-05 thẻ PUSH vẫn không mở phiếu', p.url().includes('/new-evaluation/w-4'), p.url());
  await shot('P-push-ly-do-mo');
  await info.click(); await p.waitForTimeout(300);
  check('P-06 bấm lại thì đóng lý do', !/quyền tích hợp/.test(await card.innerText()) && (await info.getAttribute('aria-expanded')) === 'false');

  // 2. revPWAT
  await go('/new-evaluation/w-4');
  const pwat = p.locator('[data-testid="thang-pwat"]');
  check('R-01 dòng revPWAT "8 tiêu chí · tối đa 32 điểm"', /8 tiêu chí · tối đa 32 điểm/.test(await pwat.innerText()), await pwat.innerText());
  await pwat.click(); await p.waitForTimeout(1800);
  t = await body();
  const prog = (await p.locator('[data-testid="tong-tam-tinh"]').count()) ? await p.locator('[data-testid="tong-tam-tinh"]').first().innerText() : '';
  check('R-02 mở phiếu revPWAT, hiện số tiêu chí đã chấm, chưa hiện tổng', p.url().includes('/evaluate/w-4') && /0\/8 tiêu chí/.test(prog || t) && !/\d+\/32/.test(prog), `${p.url()} | ${prog}`);

  // 3. Mẫu của khoa
  await go('/new-evaluation/w-4');
  const dept = () => p.locator('[data-testid="thang-mau-khoa"]').innerText();
  check('D-01 khoa chưa có mẫu: "[Tên khoa] · Chưa có mẫu"', /Khoa Ngoại tổng hợp · Chưa có mẫu/.test(await dept()), await dept());
  await go('/dept-templates');
  t = await body();
  check('D-02 màn Mẫu của khoa: tên khoa một lần, không còn "0 mẫu"', (t.match(/Khoa Ngoại tổng hợp/g) || []).length === 2 && !/0 mẫu/.test(t) && /Khoa chưa có mẫu/.test(t), t.slice(0, 200));
  // Hai mẫu (tạo qua giao diện ở kiem-thu-mau-danh-gia-theo-khoa.cjs); ở đây nạp thẳng vào kho để kiểm tra chữ.
  await patch(`const me = d.accounts.find((a) => a.username === 'bacsi'); d.deptTemplates = [
    { id: 'dt-a', departmentCode: me.departmentCode, name: 'Theo dõi vết mổ', criteriaIds: [], version: 1, createdAt: '2026-12-09T01:00:00.000Z', updatedAt: '2026-12-09T01:00:00.000Z', createdBy: me.id, updatedBy: me.id, history: [] },
    { id: 'dt-b', departmentCode: me.departmentCode, name: 'Theo dõi vết thương hở', criteriaIds: [], version: 1, createdAt: '2026-12-09T01:00:00.000Z', updatedAt: '2026-12-09T01:00:00.000Z', createdBy: me.id, updatedBy: me.id, history: [] }]; return d;`);
  await go('/new-evaluation/w-4');
  check('D-03 khoa có mẫu: "[Tên khoa] · 2 mẫu"', /Khoa Ngoại tổng hợp · 2 mẫu/.test(await dept()), await dept());
  await p.locator('[data-testid="thang-mau-khoa"]').click(); await p.waitForTimeout(1500);
  check('D-04 chọn Mẫu của khoa mở danh sách mẫu cho đúng vết', p.url().includes('/dept-templates') && /Đánh giá cho BN003 · VT02/.test(await body()), p.url());
  await patch(`d.accounts.find((a) => a.username === 'bacsi').departmentCode = ''; d.deptTemplates = []; return d;`);
  await go('/new-evaluation/w-4');
  check('D-05 tài khoản chưa gắn khoa: trạng thái riêng', /Tài khoản chưa gắn khoa/.test(await dept()), await dept());
  await shot('D-chua-gan-khoa');
  await go('/doctor/evaluations');
  check('D-06 trang Đánh giá dùng cùng dòng chữ', /Mẫu của khoa\s*Tài khoản chưa gắn khoa/.test(await body()));

  // 4. Tab Ảnh khi chưa có lượt mở
  await go('/wounds/w-4');
  const nut = await p.locator('[data-testid="nut-chup-anh"]').innerText();
  check('A-01 chưa có lượt mở: nút "Chụp ảnh lần khám mới", bỏ dòng "Bắt đầu một lần khám mới"', nut.trim().endsWith('Chụp ảnh lần khám mới') && !/Bắt đầu một lần khám mới/.test(nut), nut);
  const btn = p.getByRole('button', { name: 'Chụp ảnh lần khám mới', exact: true });
  check('A-02 nút có nhãn trợ năng đúng chữ', (await btn.count()) === 1);
  await btn.click(); await p.waitForTimeout(1500);
  check('A-03 bấm nút mở luồng chụp với lần khám mới', p.url().includes('/guided-capture') && /lanKham=moi/.test(p.url()), p.url());

  await b.close();
  const pass = results.filter((r) => r.ok).length;
  fs.writeFileSync(path.join(OUT, 'ket-qua.json'), JSON.stringify(results, null, 2));
  console.log(`Kết quả: ${pass}/${results.length}`);
  process.exit(pass === results.length ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
