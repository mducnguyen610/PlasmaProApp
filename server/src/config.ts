const production = process.env.NODE_ENV === 'production';
const devSecret = 'chi-dung-tren-may-phat-trien-khong-dung-that';

function jwtSecret(): string {
  const value = process.env.JWT_SECRET ?? (production ? '' : devSecret);
  if (value.length < 32 || (production && value === devSecret)) {
    throw new Error('Đặt biến môi trường JWT_SECRET: chuỗi ngẫu nhiên dài ít nhất 32 ký tự.');
  }
  return value;
}

export const config = {
  jwtSecret: jwtSecret(),
  accessTokenSeconds: 15 * 60,
  refreshTokenDays: 30,
  activationDays: 7,
  /** Số lần gọi đăng nhập, kích hoạt, làm mới phiên trong một phút từ một địa chỉ mạng. */
  authPerMinute: Number(process.env.AUTH_PER_MINUTE ?? 10),
  /** Thư mục chứa tệp ảnh. Sao lưu cùng cơ sở dữ liệu. */
  storageDir: process.env.STORAGE_DIR ?? 'storage',
  corsOrigins: (process.env.CORS_ORIGINS ?? '').split(',').map((o) => o.trim()).filter(Boolean),
  port: Number(process.env.PORT ?? 3000),
  host: process.env.HOST ?? '127.0.0.1',
};
