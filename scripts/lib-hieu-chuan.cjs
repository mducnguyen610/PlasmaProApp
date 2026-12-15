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
module.exports = { quaHieuChuan };
