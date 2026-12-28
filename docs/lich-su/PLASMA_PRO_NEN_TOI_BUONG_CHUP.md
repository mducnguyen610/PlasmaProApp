# Nền tối cho buồng chụp bác sĩ (14/12/2026)

Nhánh `ui/nen-toi-buong-chup` từ master 34de1bc.

## Phạm vi
- Nền tối (#121417) từ "Chụp và đánh dấu" đến hết "Xem lại", cho ảnh chụp mới và chỉnh nhãn ảnh cũ (kể cả ảnh bệnh nhân gửi). Hồ sơ, phiếu đánh giá 6 bước và luồng A (Vết thương mới) giữ nền trắng.
- Biến thể theme qua `SurfaceContext` ('light' | 'stage'), bảng màu `stage`/`STAGE_C` trong theme.ts; màn bệnh nhân, quản trị dùng chung thành phần không đổi màu.

## Thay đổi chính
- Thanh tiêu đề, vùng quanh ảnh, chân màn tối; giữ thanh tiến trình; khối nhận diện gọn (vết, lượt khám).
- Camera: khung ngắm bốn góc trắng, vùng ngoài khung tối (`khung-ngam`, chỉ là lớp hiển thị, không ghi vào ảnh).
- Từ bước kiểm tra ảnh: ảnh gốc nguyên tỉ lệ (contain, nền đen), không cắt tròn; toạ độ chuẩn hoá theo ảnh gốc.
- Một câu nhắc chữ trắng dưới ảnh, chiều cao cố định để ảnh không xê dịch.
- Nút chính cố định ở chân màn; Bước trước, Hoàn tác, Đặt lại, Hủy dạng phụ (ghost).
- Chọn vết: bỏ dòng "Bước tiếp theo: xác định hướng đầu".
- Đường viền: gợi ý nét đứt màu hổ phách, viền đã xác nhận hoặc chỉnh nét liền, có viền lót tối để thấy trên ảnh sáng và tối; chú giải dưới ảnh.
- Gán vùng mô: giữ ba trạng thái; bỏ dòng tên vùng lặp dưới ảnh; trạng thái xong có "Chạm vào vùng để sửa", "Tiếp tục" chính, "Thêm vùng khác" phụ.
- Kiểm chứng: "Chưa có số đo. Có thể tiếp tục." chỉ khi chưa có số đo; cảnh báo riêng cho ảnh một phần.
- Xem lại: giữ nút đúng luồng ("Lưu ảnh, đánh giá tiếp", "Chỉ lưu ảnh", "Lưu nhãn").

## Kiểm thử
Chỉ trên web (Chromium, Playwright, camera giả y4m), thao tác chuột. Chưa thử giả lập Android/iOS, chưa thử cảm ứng trên điện thoại thật.

| Kịch bản | Kết quả |
|---|---|
| npx tsc --noEmit, npx expo lint, npm test (gồm 26 cặp tương phản nền tối) | đạt |
| kiem-thu-nen-toi-buong-chup (N1..N9: hai lối vào, bước trước, phóng to, kéo điểm sát mép, đổi khung 360, chân màn, hủy chỉnh, rời buồng chụp, ca chấp nhận Mô hạt + Giả mạc lưu và mở lại) | 47/47 |
| danh-gia-6-buoc | 42/42 |
| vung-mo | 54/54 |
| ho-so-luot-kham | 37/37 |
| tab-quan-ly | 31/31 |
| huong-dan-danh-dau | 47/48 (H1-07 lỗi cả trên master: 47/48) |
| chinh-ui-ba-nhom | 52/63 (giống master sau PR 95, K4 kiểm thang cũ) |

## Giả định, còn lại
- Luồng A giữ nền trắng (không thuộc "Chụp và đánh dấu").
- Mở lại ảnh đã có vùng mô vẫn ở trạng thái "Chọn loại mô cho vùng mới" như PR 94 (đổi sang trạng thái xong làm hỏng DG-11a, H2-14).
- Nút chụp ở thân màn ngay dưới khung ngắm, chưa đưa xuống chân màn.
- Nhãn dài ở chân màn có thể xuống hai dòng ("Xác nhận hướng đầu"); chân màn Xem lại có ba nút xếp dọc.

## Tệp
- Ảnh, nhật ký: /mnt/project-files/datn/nen-toi-buong-chup/
- Kịch bản: scripts/chup-anh/chup-nen-toi-buong-chup.cjs, scripts/kiem-thu-nen-toi-buong-chup.cjs
