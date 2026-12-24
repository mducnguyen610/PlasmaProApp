# Kịch bản đã bỏ

Các kịch bản ở đây kiểm giao diện hoặc luồng cũ. Giữ để đối chiếu, không chạy trong bộ hồi quy.

Ngày 24/12/2026 chuyển thêm 66 kịch bản vì chúng không chạy hết trên bản hiện tại. Trong đó 45 kịch bản còn dùng ô đăng nhập đã bỏ, 21 kịch bản trượt vì màn hình hoặc luồng đã đổi. Cả 66 kịch bản đã trượt trên master trước khi có quy trình 5 ảnh.

`kiem-thu-bo-anh-khao-sat-luong-cu.cjs` là bản cũ của `scripts/kiem-thu-bo-anh-khao-sat.cjs`, còn phần chụp 1 đến 5 ảnh và chọn lần khám.

## Phần chưa có kịch bản web thay thế

| Nội dung | Kịch bản cũ để tham khảo |
|---|---|
| Trạng thái Hết hạn của phác đồ | `kiem-thu-het-han.cjs` |
| Mất kết nối khi đang chiếu | `kiem-thu-tb-7.cjs`, `kiem-thu-p0.cjs` |
| Lỗi ghi dữ liệu, báo "Chưa lưu được" | `kiem-thu-9c-bcd.cjs` |
| Soạn và gửi phác đồ | `kiem-thu-gd-b-cn3.cjs`, `kiem-thu-bon-uu-tien.cjs` |
| Lề thanh tab ở 320 px (TC13) | `kiem-thu-giao-dien.cjs` |

`kiem-thu-ba-vai-tro.cjs` còn kiểm một phiên điều trị với máy giả lập. `npm test` còn kiểm giao thức thiết bị và lớp lưu trữ, nhưng không kiểm các màn trên.

Khi cần dùng lại, viết kịch bản mới trong `scripts/` theo giao diện hiện tại. Dùng `chon-vai-tro.cjs` để chọn vai trò và `mo-buong-chup.cjs` để vào buồng chụp.
