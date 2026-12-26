function jwtSecret(): string {
  const value = process.env.JWT_SECRET ?? '';
  if (value.length < 32) throw new Error('Đặt JWT_SECRET: chuỗi ngẫu nhiên dài ít nhất 32 ký tự. Tạo server/.env theo server/README.md.');
  return value;
}

export const config = {
  jwtSecret: jwtSecret(),
  accessTokenSeconds: 15 * 60,
  refreshTokenDays: 30,
  activationDays: 7,
  /** Mã đặt lại mật khẩu của bác sĩ đã kích hoạt. */
  resetDays: 1,
  /** Số lần gọi đăng nhập, kích hoạt, làm mới phiên trong một phút từ một địa chỉ mạng. */
  authPerMinute: Number(process.env.AUTH_PER_MINUTE ?? 10),
  /** Sai liên tiếp ngần này lần thì khóa tạm tên đăng nhập; mỗi lần khóa sau dài gấp đôi, tối đa một ngày. */
  loginAttempts: 5,
  loginLockMinutes: 15,
  /** Địa chỉ dịch vụ gửi đẩy, ví dụ https://exp.host/--/api/v2/push/send. Trống thì thông báo chỉ nằm trong ứng dụng. */
  pushUrl: process.env.PUSH_URL ?? '',
  pushAccessToken: process.env.PUSH_ACCESS_TOKEN ?? '',
  /** Thư mục chứa tệp ảnh. Sao lưu cùng cơ sở dữ liệu. */
  storageDir: process.env.STORAGE_DIR ?? 'storage',
  corsOrigins: (process.env.CORS_ORIGINS ?? '').split(',').map((o) => o.trim()).filter(Boolean),
  port: Number(process.env.PORT ?? 3000),
  host: process.env.HOST ?? '127.0.0.1',
};
