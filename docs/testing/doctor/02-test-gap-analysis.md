# Các giả định từng làm lọt lỗi

| Vấn đề | Giả định trong test cũ | Assertion hoặc fixture còn thiếu | Tổng quát hóa |
|---|---|---|---|
| UX01 | Cùng vị trí nhưng khác phần mô tả | 3 radio giống hệt, ngày khác nhau; kiểm accessible name lẫn dấu hiệu nhìn thấy | Bộ chọn chụp, danh sách vết, bộ lọc ảnh, phiếu, modal, lịch sử |
| UX02 | Tạo được hồ sơ bằng mã BN là đúng thiết kế cũ | Đối chiếu mã hiển thị với quy ước của bệnh viện, cả hồ sơ cũ và hai thiết bị | Header, thẻ hồ sơ, máy quét, phiếu và tên ảnh hiển thị |
| UX03 | Mọi Wound.location đều là chuỗi theo TypeScript | Null, thiếu trường và tên rỗng; khẳng định ít nhất các hàng hợp lệ còn thao tác được | Tất cả caller định dạng tên vết; kiểm riêng vai trò sau khi sửa helper |
| UX04 | Chip đúng sau Áp dụng và Back | Reload, đổi patient, đổi vai trò, nhiều bộ lọc; kiểm tập ID và chip | Ảnh, đánh giá, bệnh nhân và thiết bị; không mặc định cần lưu mọi bộ lọc lâu dài |
| UX05 | Đã có test tự lưu phiếu | Nhập vào form khác, Back/Forward, reload, Hủy chủ động, kiểm đúng giá trị | Form vị trí, nguyên nhân, tạo mới và phác đồ |
| UX06 | Có CTA quét và fallback là đủ | Thử hoàn thành tìm một mã ở trang cuối khi camera không có | Home, danh sách bệnh nhân, ảnh và đánh giá |
| UX07 | Sang trang đổi đúng nội dung | Bounding box hàng đầu khi đổi trang, giữ offset khi Back | Mọi danh sách phân trang có CTA ở cuối |
| UX08 | Màn từ chối chặn được dữ liệu | Phân biệt thiếu phiên, quyền, ID không tồn tại qua thông điệp và hành động phục hồi | Mọi tuyến dùng Guard; kiểm không lộ hồ sơ |
| UX09 | Bộ lọc ở 320 px và chữ 130% là đủ | Kiểm document, từng phần tử và cụm đang có focus ở nhiều mức phóng | Danh sách chứa input, mã dài, chip và nút cạnh nhau |
