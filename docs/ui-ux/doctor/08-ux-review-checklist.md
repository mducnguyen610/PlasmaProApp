# Checklist trước PR giao diện

- [ ] Chạy ca bác sĩ mới từ trang đầu, từ hồ sơ và từ liên kết lịch sử. Kiểm tra đúng hồ sơ sau quét mà không yêu cầu bác sĩ biết mã. Đối chiếu nguồn dữ liệu, tên vết, bên và ngày ngay tại điểm ghi.
- [ ] Thử cùng tên, cùng ngày, cùng vị trí, một hàng thiếu mô tả; chỉ chọn khi phân biệt được. Không lộ mã VT trong chữ, accessible name, filename hiển thị hay chip.
- [ ] Thử từ 1 đến 20 vết, 1.000 hồ sơ, chuỗi dài và dữ liệu cũ. Đọc được đầy đủ nội dung có ý nghĩa; ngăn chọn nhầm sau cuộn và phân trang.
- [ ] Kiểm đổi tab, Back/Forward, tải lại, hai tab khác bệnh nhân, mất phiên, ảnh lỗi. Xác minh DB liên kết đúng cả khi thao tác bị hủy hoặc lặp.
- [ ] Thử bảng lọc bằng chuột, Tab, Shift+Tab, Escape; kiểm focus khi mở/đóng, áp dụng/hủy, trạng thái rỗng và vùng kết quả.
- [ ] Kiểm ở desktop, tablet và điện thoại; cỡ chữ/zoom lớn, bàn phím mở, thông tin dài. Kiểm ảnh gốc đúng tỉ lệ, điều khiển còn trong tầm nhìn.
- [ ] Nếu đổi component chung, lập danh sách caller, kiểm quyền xem/sửa và hồi quy cả bác sĩ, bệnh nhân, quản trị. Nếu chỉ đổi nhãn, kiểm trợ giúp và locator.
- [ ] Tách ca xác nhận lỗi, tiêu chí đề xuất và CI đã duyệt; giữ bằng chứng trước/sau và ghi rõ phần chưa thử trên thiết bị thực.
