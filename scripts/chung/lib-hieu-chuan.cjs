// Bước "Hiệu chuẩn" (tem tham chiếu) chen giữa Kiểm tra ảnh và Chọn vết. Các kịch bản cũ không kiểm hiệu chuẩn
// đi qua bước này bằng "Bỏ qua hiệu chuẩn" → "Không có tem" (đúng thao tác của bác sĩ khi ảnh không có tem), hoặc "Tiếp"
// nếu ảnh đã có quyết định hiệu chuẩn. Kiểm thử riêng của màn Hiệu chuẩn ở kiem-thu-hieu-chuan-tem.cjs.
async function quaHieuChuan(p, t = 700) {
  const title = p.locator('[data-testid="ten-buoc"]:visible').last();
  if (!(await title.count())) return false;
  const btn = (name) => p.getByRole('button', { name, exact: true }).locator('visible=true').last();
  // Từ 22/12/2026 xác nhận tem nằm trong Kiểm tra ảnh. Ảnh không có tem hiện "Bỏ qua hiệu chuẩn" ngay tại bước này.
  const step = (await title.innerText()).trim();
  if (step !== 'Hiệu chuẩn' && !(step === 'Kiểm tra ảnh' && (await btn('Bỏ qua hiệu chuẩn').count()))) return false;
  if (await btn('Bỏ qua hiệu chuẩn').count()) {
    // Cả hai nút có thể nằm cùng thanh thao tác, có khóa nhấn lặp 350 ms.
    await btn('Bỏ qua hiệu chuẩn').click();
    await p.waitForTimeout(450);
    await btn('Không có tem').click();
    await p.waitForTimeout(t);
  } else if (await btn('Tiếp').count()) {
    await btn('Tiếp').click();
    await p.waitForTimeout(t);
  }
  return true;
}

// Một ảnh đi thẳng vào kiểm tra. Với nhiều ảnh, chọn ảnh đại diện trong bộ.
async function quaBoAnh(p, opts = {}) {
  const n = opts.n ?? 3,
    rep = opts.rep ?? 1,
    wait = opts.wait ?? 3500;
  const tid = (id) => p.locator(`[data-testid="${id}"]:visible`).last();
  const btn = (name) => p.getByRole('button', { name, exact: true }).locator('visible=true').last();
  if (!(await tid('dai-anh').count())) return false;
  const count = async () =>
    Number(
      ((
        await tid('dai-anh')
          .getAttribute('aria-label')
          .catch(() => '0')
      ).match(/(\d+)\s*\/\s*5/) || [0, 0])[1],
    );
  if ((await count()) < 1) return false;
  for (let guard = 0; guard < 8 && (await count()) < n; guard++) {
    await tid('nut-chup-bo').click();
    await p.waitForTimeout(wait);
  }
  if (await btn('Hoàn tất chụp').count()) {
    await btn('Hoàn tất chụp').click();
    await p.waitForTimeout(700);
  }
  if (n === 1) return true;
  await tid(`chon-dai-dien-${rep}`).click();
  await p.waitForTimeout(400);
  await btn('Chọn ảnh này').click();
  await p.waitForTimeout(opts.after ?? 1200);
  return true;
}

// Phiếu mới mặc định dùng bộ V1.0 (3 màn, cốt lõi và bổ sung). Hai kịch bản hồi quy của phiếu 6 bước (danh-gia-6-buoc,
// danh-gia-toi-uu) chạy trên trạng thái dữ liệu: có V1.0 (phiên bản 2) và quản trị viên đã phát hành một phiên bản không phân tầng
// (phiên bản 3, nội dung như phiên bản 1). Khi đó phiếu mới đi theo 6 màn như trước, để kiểm lại phần logic phiếu 6 bước không đổi.
// Đoạn mã chèn vào hàm vá dữ liệu (biến d).
function danhMuc6Buoc() {
  const { DEFAULT_CATALOG, TRIAL_CATALOG } = require('../../src/lib/assessment/criteriaCatalog.ts');
  const v3 = {
    ...DEFAULT_CATALOG,
    version: 3,
    publishedAt: '2026-12-02T00:00:00.000Z',
    note: 'Danh mục 6 nhóm không phân tầng (kiểm thử hồi quy)',
  };
  return `d.criteriaCatalogs = ${JSON.stringify([DEFAULT_CATALOG, TRIAL_CATALOG, v3])};`;
}
module.exports = { quaHieuChuan, quaBoAnh, danhMuc6Buoc };
