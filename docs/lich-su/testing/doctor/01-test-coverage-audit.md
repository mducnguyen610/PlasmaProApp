# Hệ thống kiểm thử đã có

Ở e49c1c2, package.json liệt kê 98 tệp/chương trình kiểm thử nối tiếp. Thư mục scripts có 32 điểm vào kiem-thu-*.cjs ở cấp trên cùng. Hai con số là **số chương trình**, không phải số test case. Nhiều tệp dùng tổ hợp biến môi trường và nhiều assertion cho một ca, nên chưa có tổng case toàn repo đáng tin cậy. scripts/da-bo chứa luồng đã nghỉ.

| Nguồn | Đã bao phủ | Vòng này |
|---|---|---|
| kiem-thu-ten-vet-bac-si | Kiểm tra mã VT, tên tự nhiên, hai vết cùng vị trí **có mô tả khác nhau**; sửa rồi kiểm tra liên kết dữ liệu | Chạy lại đạt. Không thể phát hiện hai hàng hoàn toàn giống nhau hoặc location thiếu trường. |
| kiem-thu-quet-benh-nhan, danh-sach-bac-si | Nút quét, phân biệt web/native, lọc nhanh, chữ lớn, danh sách nháp | Chạy lại quét ở 320/360/390/430. Chưa có điều kiện đạt cho tiếp nhận hàng ngàn hồ sơ khi web không quét được. |
| kiem-thu-phieu-nhap | Tạo/khôi phục nháp, tránh nháp trống, phân biệt bệnh nhân/vết/ảnh | 13/13. Chưa bao phủ dirty state của form sửa mô tả vị trí. |
| kiem-thu-xem-anh, tab-ho-so, ho-so-thong-bao-bac-si | Ảnh dọc/ngang, zoom, bộ ảnh, tab, ghi chú, thông báo và quyền | Ba suite trả 0. Chưa bao phủ refresh sau lọc một vết trong album. |
| kiem-thu-loi-luu, nhóm phac-do | Giả lập đầy bộ nhớ, thử lại không nhân đôi bản ghi | 4/4. Lỗi lưu thực tế khác với thoát khi chưa lưu. |
| kiem-thu-nam-anh, bo-cuc-chup, bo-anh-khao-sat | Xác nhận tem, đủ bộ, sửa ảnh, độ phủ, lưu và khảo sát | Kế thừa kết quả cùng e49c1c2: hai luồng lưu, 36 bố cục và 46/46; không tính là ca mới trong audit. |
| theme.contrast, typography, architecture và tài liệu docs/lich-su/kiem-thu | Tương phản nền–chữ theo token, nguyên tắc kiến trúc, các báo cáo QA trước | Token đạt không chứng minh toàn giao diện đạt WCAG. Ảnh chụp không tự là visual regression theo pixel. |

Đã thêm ba script ngoài CI: bộ kiểm kê chính, thử ngoại lệ vòng hai và đối chiếu tiêu chí. Vì test thực hiện ở trình duyệt cục bộ, mọi dữ liệu tạo thêm chỉ ở browser context của test.
