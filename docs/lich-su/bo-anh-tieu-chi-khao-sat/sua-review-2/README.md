# Kiểm thử lại PR #101 ngày 16/12/2026

Bên trái là bản `994b8a5`. Bên phải là bản đã sửa giao diện. Ảnh được chụp trên Chromium với camera giả lập và dữ liệu minh họa của dự án.

## 1. Chụp tiếp bộ ảnh nháp

Sau khi mở lại bộ có 2 ảnh, bác sĩ có thể chụp tiếp mà không cần cuộn để tìm nút. Kiểm tra vị trí hàng nút trên hai kích thước màn hình 390 × 844 và 320 × 568.

![Buồng chụp trước và sau](01-buong-chup.png)

## 2. Thay toàn bộ ảnh đã lưu

Nút chụp lại ghi rõ phạm vi thay thế. Khi bác sĩ chọn chụp lại cả bộ, ứng dụng yêu cầu xác nhận. Bộ cũ vẫn nằm trong lịch sử sau khi lưu bộ mới.

![Chụp lại cả bộ trước và sau](02-chup-lai-ca-bo.png)

## 3. Đổi ảnh đại diện

Nếu ảnh mới cần đo lại, nút chính mở bước đo. Sau khi đo, bác sĩ xác nhận lại phiếu cũ. Bác sĩ vẫn có thể xem các ảnh hỗ trợ trong phiếu.

![Hành động khi đổi ảnh đại diện](03-do-lai.png)

## 4. Trạng thái phiếu trong hồ sơ vết thương

Các tab Ảnh, Đánh giá và Phác đồ cùng chỉ ra bước cần thực hiện. Phiếu đang chờ xác nhận lại không còn được hiển thị là đã hoàn tất.

![Tab Đánh giá trước và sau](04-tab-danh-gia.png)

## Kết quả kiểm thử

| Nhóm | Kết quả |
| --- | --- |
| Kiểm tra kiểu, lint, kiểm thử đơn vị và dựng web | Đạt với `npx tsc --noEmit`, `npx expo lint`, `npm test` và `npx expo export -p web` |
| `captureSetIntegrity.test.ts` | 32/32, gồm chặn chuyển phiếu sang ảnh lịch sử và ngăn trùng nháp |
| `surveyIntegrity.test.ts` | 19/19, gồm giữ thống kê sử dụng theo khoa và số phiếu trong CSV sau khi đóng khảo sát |
| `draftImages.test.ts` | 9/9 |
| `persistence.test.ts` | Đạt, gồm khôi phục bộ 5 ảnh, lỗi ghi ảnh, lỗi ghi hồ sơ và ảnh bị thiếu |
| `scripts/kiem-thu-sua-review-pr101.cjs` | 38/38 trên Chromium |
| `scripts/kiem-thu/kiem-thu-bo-anh-khao-sat.cjs` | 61/61 trên Chromium, gồm mở lại 4 ảnh chính thức sau khi tải lại hồ sơ |

Khi lưu 4 ảnh lớn, bản web cũ báo lỗi ghi vì hồ sơ chứa cả nội dung ảnh. Bản sửa lưu nội dung từng ảnh của bộ trong IndexedDB và lưu tham chiếu trong localStorage. Dữ liệu vẫn nằm trên trình duyệt đang dùng. Xóa dữ liệu trang sẽ xóa cả ảnh và hồ sơ.

Các đợt khảo sát mới đóng lưu số liệu tại thời điểm đóng. Đợt cũ chưa có bản lưu thống kê được lọc theo thời điểm đóng và dữ liệu còn có. Nếu phiếu đã bị sửa tại chỗ, có thể không khôi phục chính xác thống kê cũ.

Chưa kiểm thử trên điện thoại thật, với camera thật hoặc phím Back của Android.
