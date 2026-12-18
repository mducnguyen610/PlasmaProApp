// 15/12/2026 (PR 98, mục 6.1): bước "Hiệu chuẩn" (tem tham chiếu) chen giữa Kiểm tra ảnh và Chọn vết. Các kịch bản cũ không kiểm hiệu chuẩn
// đi qua bước này bằng "Không có tem / Không sử dụng được" → "Không có tem" (đúng thao tác của bác sĩ khi ảnh không có tem), hoặc "Tiếp"
// nếu ảnh đã có quyết định hiệu chuẩn. Kiểm thử riêng của màn Hiệu chuẩn ở kiem-thu-hieu-chuan-tem.cjs.
async function quaHieuChuan(p, t = 700) {
  const title = p.locator('[data-testid="ten-buoc"]:visible').last();
  if (!(await title.count()) || (await title.innerText()).trim() !== 'Hiệu chuẩn') return false;
  const btn = (name) => p.getByRole('button', { name, exact: true }).locator('visible=true').last();
  if (await btn('Không có tem / Không sử dụng được').count()) {
    await btn('Không có tem / Không sử dụng được').click(); await p.waitForTimeout(300);
    await btn('Không có tem').click(); await p.waitForTimeout(t);
  } else if (await btn('Tiếp').count()) { await btn('Tiếp').click(); await p.waitForTimeout(t); }
  return true;
}

// 16/12/2026 (bộ ảnh 3 đến 5 ảnh): buồng chụp mới (không phải chụp lại một ảnh đã có) cần tối thiểu 3 ảnh hợp lệ, chọn ảnh đại diện rồi
// "Đo và gán nhãn". Kịch bản cũ chụp một ảnh rồi đi tiếp: gọi quaBoAnh ngay sau lần bấm "Chụp ảnh" đầu tiên để chụp thêm cho đủ 3 ảnh,
// Hoàn tất chụp, chọn ảnh 1 làm ảnh đại diện, Đo và gán nhãn; sau đó màn ở bước Kiểm tra ảnh như trước. Ảnh mờ (chưa được nhận) thì không làm gì.
async function quaBoAnh(p, opts = {}) {
  const n = opts.n ?? 3, rep = opts.rep ?? 1, wait = opts.wait ?? 3500;
  const tid = (id) => p.locator(`[data-testid="${id}"]:visible`).last();
  const btn = (name) => p.getByRole('button', { name, exact: true }).locator('visible=true').last();
  if (!(await tid('dem-anh').count())) return false;
  const count = async () => Number(((await tid('dem-anh').innerText().catch(() => '0')).match(/(\d+)\s*\/\s*5/) || [0, 0])[1]);
  if ((await count()) < 1) return false;
  for (let guard = 0; guard < 8 && (await count()) < n; guard++) {
    for (let k = 0; k < 30 && !(await btn('Chụp ảnh').count()); k++) await p.waitForTimeout(400);
    await btn('Chụp ảnh').click(); await p.waitForTimeout(wait);
  }
  if (await btn('Hoàn tất chụp').count()) { await btn('Hoàn tất chụp').click(); await p.waitForTimeout(700); }
  await tid(`chon-dai-dien-${rep}`).click(); await p.waitForTimeout(400);
  await btn('Đo và gán nhãn').click(); await p.waitForTimeout(opts.after ?? 1200);
  return true;
}

// 16/12/2026: phiếu mới mặc định dùng bộ V1.0 (3 màn, cốt lõi và bổ sung). Hai kịch bản hồi quy của phiếu 6 bước (danh-gia-6-buoc,
// danh-gia-toi-uu) chạy trên trạng thái dữ liệu: có V1.0 (phiên bản 2) và quản trị viên đã phát hành một phiên bản không phân tầng
// (phiên bản 3, nội dung như phiên bản 1). Khi đó phiếu mới đi theo 6 màn như trước, để kiểm lại phần logic phiếu 6 bước không đổi.
// Đoạn mã chèn vào hàm vá dữ liệu (biến d).
function danhMuc6Buoc() {
  const { DEFAULT_CATALOG, TRIAL_CATALOG } = require('../src/lib/criteriaCatalog.ts');
  const v3 = { ...DEFAULT_CATALOG, version: 3, publishedAt: '2026-12-02T00:00:00.000Z', note: 'Danh mục 6 nhóm không phân tầng (kiểm thử hồi quy)' };
  return `d.criteriaCatalogs = ${JSON.stringify([DEFAULT_CATALOG, TRIAL_CATALOG, v3])};`;
}
module.exports = { quaHieuChuan, quaBoAnh, danhMuc6Buoc };
