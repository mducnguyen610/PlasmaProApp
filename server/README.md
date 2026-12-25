# Máy chủ Plasma Pro

Hiện có cơ sở dữ liệu lõi trên PostgreSQL 18. Chưa có API, ứng dụng chưa kết nối tới đây.
Bảng viết theo kiểu dữ liệu ứng dụng đang dùng ở [`src/lib/types.ts`](../src/lib/types.ts). Khi tài liệu thiết kế khác mã ứng dụng thì theo mã.

## Chạy

Cần Docker. Chạy trong thư mục `server/`:

```bash
docker compose up -d db          # PostgreSQL ở localhost:5432
docker compose run --rm setup    # tạo bảng, nạp dữ liệu mô phỏng
docker compose exec db psql -U plasma   # mở dòng lệnh SQL
```

- Cổng 5432 đang bận thì đặt `DB_PORT=5433` trước lệnh đầu tiên.
- Xóa hết để làm lại: `docker compose down -v`. Lệnh này xóa toàn bộ dữ liệu trong cơ sở dữ liệu.
- Kiểm thử: `docker compose run --rm setup sh -c "npm ci && npm test"`. Kiểm thử tạo một cơ sở dữ liệu tạm rồi xóa.
- Có Node 22 trở lên thì chạy thẳng được `npm ci`, `npm run db:migrate`, `npm run db:seed`, `npm test`. Nếu đã đổi cổng, đặt `DATABASE_URL`.

Mật khẩu trong `docker-compose.yml` chỉ dành cho máy phát triển. Không dùng tệp này để chạy máy chủ thật.

## Bảng

```mermaid
erDiagram
  account ||--o{ auth_session : "đăng nhập"
  account ||--o{ account_activation : "kích hoạt"
  account ||--o{ patient : "bác sĩ phụ trách"
  patient |o--o| account : "tài khoản bệnh nhân"
  patient ||--o{ research_consent : "đồng ý, rút lại"
  patient ||--o{ wound : ""
  patient ||--o{ visit : ""
  wound ||--o{ wound_cause : ""
  wound ||--o{ capture_set : ""
  visit |o--o{ capture_set : ""
  capture_set |o--o{ wound_image : "tối đa 5 ảnh"
  wound ||--o{ wound_image : ""
  wound_image ||--o{ ai_result : ""
  wound_image ||--o{ image_label : "phiên bản"
  wound_image ||--o{ tissue_label : "phiên bản"
  wound_image ||--o{ measurement : ""
  wound ||--o{ evaluation : ""
  capture_set |o--o| evaluation : "một phiếu hiệu lực"
  evaluation ||--o{ evaluation_revision : "bản cũ"
```

Ngoài ra có `department`, `patient_demographic`, `tracking_event`, `audit_log` và `schema_migration`.

## Cơ sở dữ liệu tự bảo đảm

- Ảnh, bộ ảnh, lượt khám, phiếu và vết thương luôn cùng một bệnh nhân.
- Bộ ảnh có đúng một ảnh đại diện thuộc chính bộ đó, và tối đa 5 ảnh. Bộ ảnh cùng các ảnh lưu trong một giao dịch.
- Phiếu mới chỉ gắn ảnh đại diện của bộ ảnh đang dùng. Mỗi bộ ảnh có một phiếu, sửa phiếu thì bản cũ được giữ lại.
- Kết quả AI, nhãn, số đo, đồng ý nghiên cứu và nhật ký chỉ được thêm. Tệp ảnh gốc không thay được.
- Cột `version` tăng ở mỗi lần sửa. API cập nhật kèm điều kiện `version` cũ để hai người không ghi đè nhau.

## Máy chủ phải tự kiểm

- Quyền xem và sửa theo vai trò, theo bác sĩ phụ trách.
- Bộ ảnh mới đủ 5 ảnh. Ứng dụng đang yêu cầu đủ 5, nhưng bộ ảnh cũ có thể ít hơn nên cơ sở dữ liệu chỉ chặn quá 5.
- Mã vị trí, nguyên nhân, tiêu chí đúng danh mục. Các danh mục còn thay đổi nên chưa khóa trong bảng.
- Trùng hồ sơ theo họ tên, ngày sinh, số điện thoại.

## Chưa có

- Phác đồ, thiết bị, phiên điều trị, báo cáo triệu chứng: làm sau khi chốt giao thức với nhóm firmware.
- Mẫu đánh giá của khoa. Phiếu nháp và bộ ảnh đang chụp dở vẫn nằm trên máy.
- Chuyển dữ liệu cũ từ điện thoại. Mã cũ như `IMG0001` có thể trùng giữa hai máy nên lưu ở `client_ref`, khóa chính là UUID.
- Tài khoản mô phỏng chưa có mật khẩu. Phần đăng nhập sẽ đặt mật khẩu băm Argon2id.

## Đổi bảng

Thêm tệp SQL mới vào `db/migrations/` theo số thứ tự kế tiếp. Không sửa tệp đã chạy: lệnh migrate so mã băm và dừng nếu tệp cũ bị đổi.
