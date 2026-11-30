# Giao diện bác sĩ và bản chạy thử

Cập nhật ngày 01/12/2026, từ PR [#71](https://github.com/mducnguyen610/PlasmaProApp/pull/71), commit `157f45ab544d409c933cf1d27f8eb5bebcbdf785` của nhánh `benh-nhan-logic-fr14`.

## Phạm vi

Đây là giao diện Expo/React Native được sửa trực tiếp trong mã ứng dụng. Trang `/doctor-preview.html` nhúng chính bản Expo Web bằng iframe; các nút 320, 390 và 430 px thay đổi chiều rộng mà không tải lại ứng dụng.

| Màn hình | Thay đổi |
| --- | --- |
| Trang chủ | Bốn ô 2 × 2 đồng đều; biểu tượng và tên ngắn; định danh bác sĩ gọn; giữ chuông thông báo. |
| Danh sách bệnh nhân | Tên 18 px, mã hồ sơ có nền riêng, số vết thương tách rõ; thông tin phụ 14 px. |
| Vết thương | Tên vết và bệnh nhân chỉ ở header; vị trí, trạng thái và diện tích trong một thẻ; tab `Ảnh (n)` đưa lên sớm. |
| Chi tiết vết | Nhóm vết, ngày ghi nhận và lần đo đầu ở `⋯ → Chi tiết vết thương`; dữ liệu vẫn được giữ đầy đủ. |
| Phác đồ | Nút chính `Xem phác đồ` hoặc `Tạo phác đồ`; nút viền `Lịch điều trị`; thao tác quản lý ở `⋯`; lịch sử thu gọn. |
| Thiết bị | Nhãn trạng thái ở dòng riêng để sê-ri và mã bệnh nhân không bị ép thành cột chữ hẹp. |

Giữ màu hiện có: primary `#1F67A3`, navy `#17324D`, nền `#F5F8FB` và các màu trạng thái. Button outline và Header compact là tùy chọn, không đổi mặc định của các màn khác.

Quyền bác sĩ phụ trách, hồ sơ lưu trữ, điều kiện xóa vết nhập sai, xác nhận liền thương và các yêu cầu lý do vẫn được kiểm tra. Các bước liền thương cần xử lý tiếp vẫn hiện ngay. Bác sĩ không có thao tác khởi động hoặc điều khiển điều trị trên máy.

Sửa thêm lỗi hiển thị giờ trong lịch: lấy phần `HH:mm` của `fmtDateTime` theo UTC+7, thay vì lấy năm chữ số cuối chuỗi ngày giờ. Mở chi tiết phiên từ lịch sẽ đóng bảng trước khi điều hướng.

## Chạy từ mã nguồn

```bash
npm ci
npm run web
```

Mở `/doctor-preview.html` trên địa chỉ do Expo cung cấp. Chọn tài khoản mẫu **BS. Trần Minh An**, hoặc dùng `bacsi` / `Demo@123`. Lần đầu, hoàn tất bước đồng ý điều khoản của bản mô phỏng.

Tạo bản web để đặt trên dịch vụ lưu trữ tĩnh:

```bash
npm run build:web
```

Thư mục xuất là `dist`. `web.output` dùng `single`; dịch vụ lưu trữ phải trả `index.html` cho đường dẫn ứng dụng chưa khớp tệp tĩnh để tải lại được các route động. `.openai/hosting.json` cấu hình bản Sites riêng tư với thư mục này.

## Kiểm tra đã thực hiện

- `npm run lint`: đạt.
- `npx tsc --noEmit`: đạt.
- `npm test`: đạt toàn bộ chuỗi kiểm thử sẵn có, gồm quyền truy cập, vòng đời phác đồ, lịch phiên, logic bệnh nhân và kiến trúc.
- `npm run build:web`: xuất Expo Web thành công.
- Kiểm tra trực tiếp bản web: trang chủ ở 320/390/430 px; danh sách bệnh nhân và thiết bị ở 320/390 px; vết thương và phác đồ ở 390 px; bảng lịch và biểu mẫu gia hạn ở 320 px.
- Thao tác đã mở: bệnh nhân → vết thương, menu → chi tiết vết, phác đồ → lịch → chi tiết phiên, menu → gia hạn/tạm dừng, thiết bị → trang chủ.
- Rà soát mã độc lập xác nhận menu chỉnh sửa bị ẩn với bác sĩ khác/hồ sơ lưu trữ và store tiếp tục kiểm quyền. Chưa kiểm hai trường hợp này bằng thao tác trình duyệt trong vòng giao diện này.

Ảnh dưới đây chụp từ ứng dụng chạy thật trên Expo Web, dữ liệu mẫu cục bộ:

| Trang chủ | Bệnh nhân |
| --- | --- |
| ![Trang chủ](doctor-ui-preview/home-390.jpg) | ![Bệnh nhân](doctor-ui-preview/patients-390.jpg) |

| Vết thương | Phác đồ |
| --- | --- |
| ![Vết thương](doctor-ui-preview/wound-390.jpg) | ![Phác đồ](doctor-ui-preview/protocol-390.jpg) |

| Chi tiết vết | Thiết bị |
| --- | --- |
| ![Chi tiết vết](doctor-ui-preview/wound-details-390.jpg) | ![Thiết bị](doctor-ui-preview/devices-390.jpg) |

## Giới hạn

Bản web dùng tài khoản, ảnh minh họa và dữ liệu mô phỏng lưu trên trình duyệt. Kiểm tra chiều rộng iframe không thay thế kiểm thử trên Android/iOS thật. Vòng này chưa kiểm camera, USB, AR, thiết bị HFP hoặc máy chủ thật và chưa tạo APK mới.
