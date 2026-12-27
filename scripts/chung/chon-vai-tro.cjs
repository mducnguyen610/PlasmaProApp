// Dùng chung cho kịch bản Playwright. Các ca có người dùng thứ hai
// thay đổi quan hệ trong dữ liệu thử, không thêm lối đăng nhập vào ứng dụng.
module.exports = async function chonVaiTro(page, username) {
  const role = { bacsi: 'doctor', benhnhan: 'patient', quantri: 'admin' }[username];
  if (!role) throw new Error('Không có vai trò demo cho ' + username);
  await page.getByTestId('demo-' + role).click();
  await page.waitForURL(
    (url) => url.pathname.startsWith('/' + role) || (role === 'patient' && url.pathname === '/onboarding'),
  );
  await page.waitForTimeout(500);
};
