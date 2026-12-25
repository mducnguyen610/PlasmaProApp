/** Đặt trong server/.env (tạo bằng db/make-env.mjs) hoặc biến môi trường. Không có giá trị mặc định cho mật khẩu. */
export function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Thiếu ${name}. Tạo server/.env theo server/README.md.`);
  return value;
}

export const databaseUrl = process.env.DATABASE_URL
  ?? `postgres://plasma:${encodeURIComponent(required('POSTGRES_PASSWORD'))}@localhost:${process.env.DB_PORT ?? 5432}/plasma`;
