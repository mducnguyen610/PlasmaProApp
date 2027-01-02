// Dùng chung: từ màn "Chuẩn bị chụp" tới buồng chụp. Chọn chế độ trước, rồi học qua giao diện các bài còn thiếu của chế độ đó.
// quet: hướng quét của chế độ từng phần, 0 phải, 1 xuống, 2 trái, 3 lên. Trả về các bài đã học.
// Loại vết và nút cần bấm lần lượt để tới chế độ đó.
const DUONG = {
  'Chụp toàn vết': ['Vừa khung'],
  'Vết lớn': ['Vết lớn', 'Thấy trọn vết'],
  'Chụp từng phần': ['Vết lớn', 'Không thấy trọn'],
  'Hai mặt': ['Hai mặt'],
};
module.exports = async function moBuongChup(page, { mode = 'Chụp toàn vết', quet = 0, tuChup = false } = {}) {
  const learn = require('./hoc-chup.cjs');
  const course = page
    .getByTestId(/^hoc-chup-\d$/)
    .filter({ visible: true })
    .first();
  const choose = page.getByRole('button', { name: DUONG[mode][0], exact: true }).last();
  const direction = page.getByTestId('huong-quet-' + quet).last();
  const camera = page.getByTestId('khung-camera').last();
  const learned = [];
  await course.or(choose).first().waitFor();
  if (await course.count()) learned.push(...(await learn(page))); // bản trước 25/12/2026 dạy cả khóa trước khi chọn chế độ
  await choose.click();
  for (const buoc of DUONG[mode].slice(1)) await page.getByRole('button', { name: buoc, exact: true }).last().click();
  await course.or(camera).or(direction).first().waitFor();
  if (await course.count()) learned.push(...(await learn(page)));
  if (mode === 'Chụp từng phần') await direction.click();
  await camera.waitFor();
  // Ứng dụng mặc định bấm tay. Ảnh đầu là chính diện, máy thẳng là tự chụp ngay, nên chỉ bật cho ca cần tự chụp.
  if (tuChup)
    await page
      .getByRole('button', { name: 'Bật tự chụp' })
      .last()
      .click({ timeout: 3000 })
      .catch(() => undefined);
  return learned;
};
