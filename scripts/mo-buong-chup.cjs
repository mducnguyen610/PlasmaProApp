// Dùng chung: từ màn "Chuẩn bị chụp" tới buồng chụp. Chọn chế độ trước, rồi học qua giao diện các bài còn thiếu của chế độ đó.
// quet: hướng quét của chế độ từng phần, 0 phải, 1 xuống, 2 trái, 3 lên. Trả về các bài đã học.
module.exports = async function moBuongChup(page, { mode = 'Chụp toàn vết', quet = 0 } = {}) {
  const learn = require('./hoc-chup.cjs');
  const course = page.getByTestId(/^hoc-chup-\d$/).filter({ visible: true }).first();
  const choose = page.getByRole('button', { name: mode, exact: true }).last();
  const direction = page.getByTestId('huong-quet-' + quet).last();
  const camera = page.getByTestId('khung-camera').last();
  const learned = [];
  await course.or(choose).first().waitFor();
  if (await course.count()) learned.push(...await learn(page)); // bản trước 25/12/2026 dạy cả khóa trước khi chọn chế độ
  await choose.click();
  await course.or(camera).or(direction).first().waitFor();
  if (await course.count()) learned.push(...await learn(page));
  if (mode !== 'Chụp toàn vết') await direction.click();
  await camera.waitFor();
  return learned;
};
