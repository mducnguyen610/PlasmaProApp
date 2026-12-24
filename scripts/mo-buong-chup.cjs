// Dùng chung: từ màn "Chuẩn bị chụp" tới buồng chụp toàn vết. Học chụp qua giao diện nếu bác sĩ chưa học.
module.exports = async function moBuongChup(page) {
  const course = page.getByTestId('hoc-chup-0');
  const whole = page.getByRole('button', { name: 'Chụp toàn vết', exact: true }).last();
  await course.or(whole).first().waitFor();
  if (await course.count()) await require('./hoc-chup.cjs')(page);
  await whole.click();
  await page.getByTestId('khung-ngam').last().waitFor();
};
