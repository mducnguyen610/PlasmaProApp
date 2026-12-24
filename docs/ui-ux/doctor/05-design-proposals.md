# Lựa chọn trước khi triển khai

[Mở mockup tương tác](mockups/Phuong_an_UI_bac_si.html). Tải tệp HTML độc lập được gửi trong chat để dùng trên điện thoại. Bên trái là ảnh PR106; bên phải là mô phỏng xét duyệt.

| Vấn đề | A · Sửa tối thiểu | B · Phương án cân bằng | C · Phương án rộng | Chọn và đánh đổi |
|---|---|---|---|---|
| UX01 · Chọn đúng vết | Thêm ngày bắt đầu cho mọi hàng. Chi phí thấp nhưng danh sách thường dài hơn. | Chỉ mở rộng nhóm trùng; thêm mô tả, ngày, ảnh thật sự có; lối đối chiếu nếu vẫn trùng. Không tự chọn. | Sơ đồ cơ thể để chọn vết. Cần dữ liệu điểm đánh dấu, công nhập và xác minh. | **B**. Hai bấm ở nhánh rõ; ca thiếu căn cứ cần quay lại hồ sơ và xác minh. Ngày không phải khóa duy nhất. C chờ nghiên cứu người dùng. |
| UX02 · Nguồn mã | Ghi đúng nhãn “Mã hồ sơ ứng dụng”. Thực hiện nhanh, chỉ giảm hiểu nhầm. | Thống nhất nguồn hiển thị do cơ sở cấp, quy tắc đối chiếu và chính sách cho hồ sơ cũ; dựng nguyên mẫu với mã tổng hợp. | Tích hợp dịch vụ định danh bệnh viện và xử lý xung đột nhiều máy. Cần hợp đồng dữ liệu, quyền và phê duyệt. | **B cho thiết kế**. Không đưa ra cam kết chuyển đổi trước khi bệnh viện quyết định dữ liệu được phép hiển thị. Không đưa chuỗi barcode thô vào URL/log. |
| UX03 · Thiếu vị trí | Fallback theo cấu trúc hiện có và hiển thị trạng thái thiếu. | A + hướng dẫn mở hồ sơ sửa khi trường bắt buộc bị thiếu. | Quét và di trú toàn kho. Có rủi ro làm thay đổi ý nghĩa vị trí cũ. | **B**. Không suy ra vị trí từ mã thứ tự hay vết bên cạnh. Test nơi dùng chung trước phát hành. |
| UX04 · Phạm vi ảnh | Hiện thông báo khi trở về tất cả vết. Rẻ nhưng bác sĩ vẫn phải lọc lại. | Giữ lựa chọn theo tab, tài khoản và bệnh nhân. Khi reload kiểm tra hiệu lực, phục hồi hoặc thông báo. | Workspace lưu lâu dài, đồng bộ nhiều máy. Phạm vi và chi phí lớn. | **B**. Tối đa giảm bốn lần bấm cho ca đã đo. Tránh khóa bác sĩ vào bộ lọc của bệnh nhân trước. |
| UX05 · Thoát khi đang sửa | Hỏi “Bỏ thay đổi?” chỉ khi dirty, mặc định tiếp tục sửa. | Nháp tạm theo bác sĩ + vết và cho khôi phục sau tải lại. | Lưu trực tiếp mỗi lần gõ vào hồ sơ. Nguy cơ lưu mô tả dở dang. | **A** cho Back; cân nhắc B sau kiểm thử refresh/native. Chỉ nút Lưu mới cập nhật hồ sơ. |
| UX06 · Tiếp nhận trên web | Đổi CTA quét thành mở danh sách nơi thiếu camera. | A + tìm theo mã hợp lệ trong phạm vi hiện có, số kết quả rõ, không tự mở bản ghi khớp một phần. | Tìm liên cơ sở, cả thông tin nhân thân. Phải mở rộng quyền và mô hình dữ liệu. | **B sau UX02**. A có thể duyệt riêng. Giữ ca quét native; không bổ sung tên vào hồ sơ chỉ có mã. |
| UX07–09 | Cuộn đầu khi chủ động sang trang; phân biệt thiếu phiên; xác định phần tử tràn trước khi sửa layout. | Dùng lại các mẫu tốt ở danh sách khác sau khi xác nhận | Thiết kế lại toàn bộ danh sách | Ưu tiên thay đổi cục bộ; tránh hồi quy Back và cách xếp nút của điện thoại. |

## Tự phản biện vòng hai

| Góc nhìn mô phỏng | Điều chỉnh sau khi kiểm lại |
|---|---|
| Bác sĩ mới | Ngày bắt đầu vẫn có thể giống nhau; phải có đường đối chiếu và trạng thái thiếu. Không dùng “Vết 1/2/3” làm dấu nhận dạng. |
| Bác sĩ quen app | Không thêm xác nhận vào mọi lần chụp. Không tự cuộn đầu sau Back khi đang ở trang 2. |
| Bác sĩ lớn tuổi | Hiển thị chi tiết phân biệt ở hàng đã chọn; không giấu trong hover hoặc chỉ dùng viền màu. |
| Bác sĩ gấp | Gõ mã một lần và nhìn thấy kết quả đúng phạm vi. Không tự chụp hay tự mở hồ sơ chỉ vì khớp gần đúng. |
| UX Lead | Bỏ đề xuất đổi cả sidebar vì khoảng trắng desktop không chứng minh được trở ngại tác vụ. |
| QA Lead | Vòng đầu Tab ngay lúc modal chuyển động có thể chạm nền. Kiểm lại sau khi modal nhận focus: cả bốn bảng giữ sáu lần Tab và đóng được bằng Escape. Không kết luận lỗi kẹt focus. Vẫn cần kiểm lúc vừa mở và trả focus sau khi đóng. |
| Frontend Lead | State khôi phục phải có khóa phạm vi; đổi bệnh nhân hoặc đăng xuất phải vô hiệu. Hàm định dạng dùng chung cần xử lý bản ghi cũ. Không thay cấu trúc lưu trong PR audit. |

Nghiệm thu theo từng mã ở [bộ ca kiểm thử](../../testing/doctor/03-ui-ux-test-cases.md). Với UX02, trước khi cho triển khai phải có hai mã bệnh viện thử gần giống, quy tắc xử lý số 0 đầu và phương án cho BN cũ được phê duyệt.
