/** Chuỗi kết nối mặc định trùng với docker-compose.yml, chỉ dùng trên máy phát triển. */
export const databaseUrl = process.env.DATABASE_URL ?? 'postgres://plasma:plasma_dev@localhost:5432/plasma';
