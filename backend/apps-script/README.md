# Đồng bộ ảnh nghiên cứu Plasma Pro

Bản thử nghiệm cho Android và iOS. Bác sĩ đăng nhập Plasma Pro, kết nối kho một lần rồi xác nhận nhãn như thường lệ. Ứng dụng gửi khi đang mở, kiểm tra lại sau khi quay về màn hình và giữ hàng đợi SQLite khi mất mạng. Google Drive và Google Sheets chạy dưới tài khoản của người triển khai.

## Cài đặt kho thử nghiệm

1. Dùng tài khoản quản lý kho tạo **một Google Sheet riêng, trống**. Chỉ cấp quyền chỉnh sửa Sheet cho người quản trị tin cậy vì họ cũng có thể sửa Apps Script gắn với bảng.
2. Mở **Extensions → Apps Script**. Chép nội dung [Code.gs](Code.gs) vào trình soạn thảo, lưu và chạy `setupResearch`. Cấp quyền cho script. Quay lại Sheet, dán URL thư mục Drive đích. Tài khoản triển khai cần quyền tạo tệp ở đó. Đặt quyền truy cập chung là **Hạn chế** và kiểm tra từng người có quyền truy cập. Hàm tạo trang `dataset_index` trong Sheet riêng, tạo hoặc dùng lại hai thư mục `images`, `labels` ngay trong thư mục đã chọn. Gọi lại trên cùng dự án sẽ sử dụng kho cũ.
3. Chọn **Deploy → New deployment → Web app**. Đặt **Execute as → Me**. Với kho thử nghiệm cho bác sĩ không đăng nhập Google, chọn **Who has access → Anyone** nếu tài khoản cho phép. Địa chỉ này nhận yêu cầu từ Internet. Mỗi lần ghi cần có mã riêng của bác sĩ. Nếu tổ chức chặn truy cập ẩn danh, phương án này cần thay đổi cơ chế đăng nhập.
4. Sao chép phần ID giữa `/s/` và `/exec` trong URL triển khai. Đặt vào `.env.local` ở gốc ứng dụng, hoặc trong cấu hình bản dựng di động.

```dotenv
EXPO_PUBLIC_RESEARCH_SCRIPT_ID=THAY_BANG_ID_TRIEN_KHAI
```

5. Cài phụ thuộc bằng `npm ci`, chạy `npx expo start --clear` và mở trên điện thoại dùng Expo SDK 58. Nếu dùng bản dựng riêng cũ, dựng lại để có expo-sqlite và expo-secure-store. ID triển khai là thông tin công khai. Mã cá nhân chỉ nhập trên điện thoại.
6. Trên điện thoại vào **Bác sĩ → Cài đặt → Đồng bộ ảnh nghiên cứu**. Gửi mã tài khoản hiển thị cho quản trị viên. Dùng tài khoản riêng cho từng bác sĩ. Các tài khoản demo có cùng mã giữa nhiều máy.
7. Quản trị viên chạy `issueDoctorCode` trong trình soạn thảo, quay lại Sheet, nhập mã tài khoản và chuyển riêng mã kết nối cho đúng bác sĩ. Cấp mới sẽ thay mã cũ. Dùng `revokeDoctorCode` để thu hồi. Mã đã cấp lưu dưới dạng băm phía script. Điện thoại lưu mã bằng SecureStore, tách theo kho, tài khoản và lần khôi phục demo.
8. Bác sĩ dán mã và bấm **Kết nối và bật tự động gửi**. Thao tác này bao gồm cả ảnh cũ đủ điều kiện đang chờ của bác sĩ. Khi đổi mã, ngắt kết nối rồi nhập mã mới. Khi cập nhật Code.gs, dùng **Manage deployments → Edit → New version** để giữ ID hiện hành.

## Kiểm tra với dữ liệu giả lập

- Dùng hồ sơ mẫu đã đồng ý nghiên cứu. Bác sĩ phụ trách chụp một vật mẫu mới, hoàn thành nhãn với chất lượng Đạt rồi xác nhận. Ảnh minh họa đóng gói sẵn và ảnh bệnh nhân tự gửi bị loại. Hồ sơ chỉ có mã mặc định chưa đồng ý.
- Xem số chờ gửi và đã gửi trong Cài đặt. Đối chiếu một dòng `complete` với hai ID tệp Drive. JSON phải khớp kích thước ảnh, đường bao, vùng mô đã xác nhận và phiếu tiêu chí phù hợp phiên bản nếu có. Không gửi ghi chú tự do, họ tên, mã hồ sơ lâm sàng hay đường dẫn máy. Kiểm tra bằng mắt nội dung ảnh trước khi xác nhận.
- Thử ngắt mạng và mở lại ứng dụng. Mỗi lần gửi lại dùng cùng mã. Có thể bấm **Thử gửi lại**. Giới hạn tự đặt của bản thử là 12 MiB cho PNG sau chuyển đổi. Ảnh quá lớn giữ ở máy. Kiểm tra số lần gọi và dung lượng với tài khoản triển khai.
- Khi sửa nhãn hoặc rút đồng ý trên thiết bị, lần chạy kế tiếp của bác sĩ đã gửi sẽ yêu cầu đánh dấu bản cũ `withdrawn`. Trong thời gian chờ, trạng thái trên Drive có thể còn cũ. Các tệp vẫn tồn tại. Người quản lý cần kiểm soát các bản đã bàn giao và xử lý theo quy trình của đơn vị.
- Khi bàn giao, chỉ lấy cặp tệp có trạng thái `complete` của phiên bản hợp lệ mới nhất sau đối chiếu đồng ý. Giữ thư mục gốc và bảng chỉ mục riêng tư. Script dựa trên xác nhận từ bản ứng dụng cục bộ, chưa có nguồn đồng ý hay phân công bệnh nhân tập trung giữa các máy. Chỉ thử bằng dữ liệu mẫu trong khi chờ phê duyệt hạ tầng và quyền sử dụng dữ liệu thật.

## Kiểm thử tự động

Chạy `node src/lib/researchStorage.test.cjs` từ gốc repo để thử SQLite và trình xử lý Code.gs với các dịch vụ Google mô phỏng. Mã kiểm thử nằm trong `fakeGoogle.cjs`. Chỉ chép Code.gs lên Apps Script.

[Tài liệu triển khai web app](https://developers.google.com/apps-script/guides/web) · [Phản hồi ContentService](https://developers.google.com/apps-script/guides/content) · [Hạn mức](https://developers.google.com/apps-script/guides/services/quotas)
