# Kịch bản đã bỏ

Các kịch bản ở đây kiểm giao diện hoặc luồng cũ. Giữ để đối chiếu, không chạy trong bộ hồi quy.

Ngày 24/12/2026 chuyển thêm 66 kịch bản vì chúng không chạy hết trên bản hiện tại. Trong đó 45 kịch bản còn dùng ô đăng nhập đã bỏ, 21 kịch bản trượt vì màn hình hoặc luồng đã đổi. Cả 66 kịch bản đã trượt trên master trước khi có quy trình 5 ảnh.

`kiem-thu-bo-anh-khao-sat-luong-cu.cjs` là bản cũ của `scripts/kiem-thu-bo-anh-khao-sat.cjs`, còn phần chụp 1 đến 5 ảnh và chọn lần khám.

## Kịch bản web thay thế

| Nội dung | Kịch bản hiện dùng | Kịch bản cũ để tham khảo |
|---|---|---|
| Lập, đổi, tạm dừng, hết hạn và gia hạn phác đồ; hoãn, hủy phiên | `kiem-thu-phac-do.cjs` | `kiem-thu-het-han.cjs`, `kiem-thu-gd-b-cn3.cjs` |
| Phiên điều trị đủ giờ, dừng, mất kết nối, rời màn | `kiem-thu-phien-dieu-tri.cjs` | `kiem-thu-tb-7.cjs`, `kiem-thu-p0.cjs` |
| Lỗi ghi, dữ liệu hỏng, kho không đọc được | `kiem-thu-loi-luu.cjs` | `kiem-thu-9c-bcd.cjs` |
| Tự chụp khi mất tem, rung, lóa, camera chậm, rời ứng dụng; nhắc trùng góc; không nhận ra vết | `kiem-thu-buong-chup.cjs` (camera giả trong `lib-camera-gia.cjs`) | |
| Lề và nhãn thanh tab (TC13) | `kiem-thu-thanh-tab.cjs` | `kiem-thu-giao-dien.cjs` |

Các kịch bản này dùng máy giả lập và bản web. Chưa thay cho thử cáp USB, máy Plasma Pro hoặc điện thoại thật.

Khi cần dùng lại, viết kịch bản mới trong `scripts/` theo giao diện hiện tại. Dùng `lib-kiem-thu.cjs` cho các bước chung, `chon-vai-tro.cjs` để chọn vai trò và `mo-buong-chup.cjs` để vào buồng chụp.
