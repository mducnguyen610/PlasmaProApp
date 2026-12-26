-- Khóa tạm khi đăng nhập sai nhiều lần và nhật ký xem hồ sơ.

-- Khóa theo tên đăng nhập đã băm, kể cả tên không có thật: trả lời giống nhau nên không lộ tài khoản nào tồn tại.
-- Người dùng có thể gõ nhầm mật khẩu vào ô tên, nên không lưu chữ đã gõ.
CREATE TABLE login_guard (
  username_hash bytea PRIMARY KEY CHECK (octet_length(username_hash) = 32),
  failures int NOT NULL CHECK (failures >= 0),
  locked_until timestamptz
);
GRANT UPDATE ON login_guard TO plasma_app;

-- Tìm "người này vừa xem hồ sơ này chưa" và xem nhật ký theo người.
CREATE INDEX ON audit_log (actor_id, at DESC);

-- Kết quả từng lần sao lưu, do ops/backup.sh ghi. Quản trị xem trong ứng dụng để biết khi lịch sao lưu hỏng.
CREATE TABLE backup_run (
  seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  name text NOT NULL,
  ok boolean NOT NULL,
  detail text NOT NULL
);
CREATE TRIGGER t_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON backup_run FOR EACH STATEMENT EXECUTE FUNCTION reject_change();
REVOKE INSERT ON backup_run FROM plasma_app;
