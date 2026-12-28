# Hướng dẫn từng thao tác khi đánh dấu và gán nhãn ảnh (bác sĩ)

14/12/2026, nhánh `ui/huong-dan-danh-dau-tung-thao-tac` từ master 10f1ec0. Chuẩn tương tác: mẫu ba trạng thái "Chọn loại mô → Kéo các điểm → Đã ghi nhận vùng".

## 1. Cách hiển thị

- `StepPrompt` (src/components/capture/StepPrompt.tsx): một câu ngắn ngay trên ảnh, ngoài vùng ảnh, chiều cao cố định (ảnh không nhảy). Trạng thái bằng chữ và hình: bàn tay (cần làm), ✓ tròn (đã ghi nhận), chấm than (cần chú ý). `accessibilityLiveRegion` để trình đọc màn hình đọc lại khi câu đổi.
- Chỉ dẫn tại chỗ: vòng sáng quanh dấu chọn vết vừa chạm; mũi tên hướng đầu đi từ dấu chọn vết; điểm viền hoặc đầu mút đang chỉnh to hơn, có vòng viền (nhãn trợ năng thêm "đang chọn" / "đang chỉnh"); `DragHint` (tay + mũi tên) hiện một lần cạnh điểm kéo, ẩn sau lần kéo đầu tiên.
- Giữ thanh tiến trình, nút Bước trước, Hoàn tác, Bỏ qua theo logic cũ.

## 2. Từng thao tác

| Thao tác | Câu nhắc |
|---|---|
| Chọn vết | "Chạm một điểm bên trong vết thương" → "Đã chọn vết. Chạm vị trí khác để chỉnh" (vết quá lớn: "Chạm vào phần vết thương nhìn thấy") |
| Hướng đầu | "Chạm về phía đầu bệnh nhân" → "Đã chọn hướng đầu. Chạm chỗ khác để chỉnh". Góc tính từ dấu chọn vết (vẫn so với ảnh gốc, ý nghĩa dữ liệu không đổi). Giữ xác nhận, bỏ qua, dùng hướng ảnh trước |
| Đường viền | Gợi ý phù hợp: "Kiểm tra đường viền quanh vết" + Xác nhận đường viền / Khoanh lại. Thuộc vết khác: cảnh báo giữ nguyên, câu "Viền gợi ý thuộc vết khác. Khoanh thủ công quanh vết". Chưa có gợi ý: "Chưa có viền gợi ý. Khoanh thủ công quanh vết" |
| Chỉnh viền | "Kéo các điểm sát bờ vết". Xóa điểm khi còn 3 điểm: "Đường bao cần ít nhất 3 điểm" (trước đây nút chỉ bị khóa, không có lý do) |
| Dài, rộng | "Chạm đầu thứ nhất" → "Chạm đầu còn lại" → "Kéo đầu mút để chỉnh"; chỉ đầu mút vừa đặt hoặc đang kéo được làm nổi |
| Kiểm chứng | Ảnh vẽ đủ dấu (cả vùng mô); thẻ "Dấu đã đặt trên ảnh", chạm một mục về đúng bước. Xem lại: chạm cả dòng để sửa |

## 3. Gán vùng mô (TissueRegionEditor)

- Tạo vùng: "Chọn loại mô cho vùng mới"; nút chính ở chân màn "Thêm vùng mô hạt" (theo loại đang chọn, danh mục TISSUE_TYPES). Nút phụ trong màn "Tiếp, chưa gán vùng mô".
- Chỉnh vùng: "Kéo các điểm sát bờ mô", nhãn "Vùng 1 · Mô hạt" trên ảnh và "Đang khoanh: Vùng 1 · Mô hạt"; phóng to, kéo, thêm/xóa điểm, "Đổi loại mô của vùng 1", xóa vùng, hoàn tác. Nút chính "Xong vùng này".
- Khoanh xong: "Đã ghi nhận vùng 1", thu điểm kéo; "Thêm vùng khác" (thoát sửa trước khi chọn loại mô) hoặc "Tiếp tục". Chạm vùng cũ (ảnh hoặc danh sách) để sửa lại.
- Sửa lỗi master: trước đây vùng vừa thêm vẫn đang chọn, nên chọn loại mô cho vùng tiếp theo đổi luôn loại của vùng đó (Mô hạt thành Giả mạc). Nay chỉ trạng thái chỉnh vùng mới đổi loại vùng.
- ✓ "Đã khoanh" chỉ là khoanh xong vùng; xác nhận cho tập huấn luyện vẫn ở Xem lại. Chú giải phân biệt "Đường viền toàn vết" (nét đứt) và "Đường bao vùng mô" (vùng tô).
- Mở ảnh đã có nhãn: đọc vùng, phiên bản, trạng thái đã lưu. So sánh bằng `sameRegions` (làm tròn như khi lưu): mở rồi không đổi thì giữ "đã xác nhận"; sửa sau xác nhận thì "cần xác nhận lại".

## 4. Không đổi

Tọa độ 0..1 theo ảnh gốc, cách lưu phiên bản nhãn (`applyTissue`), điều kiện xuất, luồng chỉnh ảnh đã có (giữ ảnh nguồn, thời điểm chụp, lượt khám), các nhánh vết quá lớn, đã đóng, chỉ ghi nhận ảnh, bỏ qua, chưa có số đo.

## 5. Kiểm thử (web Chromium, camera giả y4m, 390 × 844)

- `scripts/kiem-thu-huong-dan-danh-dau.cjs <base> <out> <media>`: 48/48 (H1 câu nhắc, H2 Mô hạt → Xong → Thêm vùng khác → Giả mạc, lưu riêng hai đường bao, mở lại đúng vị trí, H3 hoàn tác, H4 bỏ qua và vết quá lớn, H5 ảnh đã xác nhận, H6 hủy chỉnh sửa, H7 Kiểm chứng).
- `npx tsc --noEmit`, `npx expo lint`, `npm test`: đạt.
- Hồi quy: kiem-thu-vung-mo 54/54 (cập nhật thao tác theo ba trạng thái), ho-so-luot-kham 37/37 (master 37/37), tab-quan-ly 31/31, bon-cho-sot 17/17, chinh-ui-ba-nhom 62/63 giống master (K3-11), bon-uu-tien dừng cùng chỗ trên master và nhánh (kịch bản lỗi thời).
- Ảnh: `scripts/chup-anh/chup-huong-dan-danh-dau.cjs <base> <out> <media>` chạy trên master và nhánh; ảnh ghép ở `docs/huong-dan-danh-dau/so-sanh/`.
- Chưa thử trên giả lập Android/iOS hay điện thoại thật: thao tác kéo và phóng to mới kiểm bằng chuột trên web.
