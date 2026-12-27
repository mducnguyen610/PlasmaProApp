# Chỉnh UI/UX ba nhóm: Quản lý hồ sơ, Chụp ảnh và đánh dấu, Đánh giá

Ngày 08/12/2026. Nhánh `feat/chinh-ui-ho-so-chup-danh-gia` từ master `c456c74` (đã gồm PR 82, 83, 84). Ảnh trước/sau: `docs/chinh-ui-ba-nhom/so-sanh/` (cùng dữ liệu BN003, cùng khổ 390 x 844).

## Đối chiếu nhánh trước khi sửa

| Nhánh | Tình trạng | Ảnh hưởng tới lần sửa này |
|---|---|---|
| master `c456c74` | Đã gồm PR 82 (hồ sơ diễn tiến, nháp phiếu), PR 83 (hồ sơ vết, phác đồ một chạm, lượt LK), PR 84 (chụp, đánh dấu từng bước) | Gốc của nhánh này |
| `feat/scan-danh-dau-tung-buoc` | Đã merge vào master qua PR 84 | Không còn khác biệt |
| `thuyet-trinh` (luồng B mục 4 `docs/lich-su/PLASMA_PRO_DOCTOR_DISCUSSION_DEMO.md`) | Thứ tự luồng B đã có trên master | Giữ thứ tự: Chụp, Phân loại, Chọn vết, Hướng đầu, Viền, Dài, Rộng, Kiểm chứng, Đánh giá, Xem lại |

Khác với master và bản thuyết trình (có chủ đích, chờ duyệt):
1. Bước Đánh giá trong luồng chụp dùng phiếu một màn (nhóm tiêu chí, bảng chọn) thay cho trình hướng dẫn từng tiêu chí.
2. "Lưu ảnh một phần" đi thẳng tới Chọn điểm, Hướng đầu (vẫn bỏ qua được), thay cho lựa chọn "Tiếp tục / Đánh dấu trên ảnh" của PR 84.
3. Hồ sơ vết bỏ các tab; Đánh giá chuyển sang màn "Xem đánh giá" riêng.

## I. Quản lý hồ sơ

- **Hồ sơ bệnh nhân ("Cần mở vết nào?")**: giữ 3 tab, mặc định Vết thương. Dòng vết gọn: ảnh nhỏ, "Gót chân trái" in đậm, "VT02 · Khám gần nhất 08/12 lúc 15:00". Hai vùng chạm: ảnh hoặc tên mở hồ sơ vết; dòng phác đồ mở thẳng phác đồ ("Phác đồ đang áp dụng ›", "Tiếp tục phác đồ nháp ›", "Tạo phác đồ ›" chọn sẵn vết). Bỏ % diện tích, số lượt chưa đo, phiếu nháp khỏi dòng vết (chuyển vào hồ sơ vết).
- Tab Lần khám: ngày, giờ, mã lượt, từng vết kèm số ảnh. Tab Quản lý: "Báo cáo cần xử lý" đứng đầu; thông báo đầu hồ sơ mở đúng nhóm này; thiết bị, tài khoản, lưu trữ thu gọn.
- **Hồ sơ vết ("Đang điều trị và tiến triển thế nào?")**: đầu màn vị trí, mã vết, mã BN; "Bắt đầu lần khám" và "Thêm ảnh vào LK04 · 15:00" (mang đúng lượt). Sau đó: Phác đồ hiện tại, Diễn biến diện tích (cm², mỗi lượt một mốc, chỉ số đo đã xác nhận, lượt chưa đo ghi "Chưa đo" và đường nối bị ngắt, không về 0; chạm điểm mở ảnh hoặc phiếu nguồn, chạm mốc chưa đo mở lượt), Lịch sử lần khám (3 lượt gần nhất có ảnh nhỏ, "Xem tất cả", nhóm ảnh ngoài lần khám), Đánh giá (gần nhất, phiếu nháp), Tất cả ảnh.
- **Chi tiết lần khám ("Lượt này ghi nhận những gì?")**: mở từ BN thì nhóm theo vết; mở từ VT02 thì chỉ nhóm VT02. Ảnh đang xem lớn, số đo và phiếu ngay dưới, dải ảnh nhỏ có viền ảnh đang chọn. "So sánh hai lần khám" chỉ hiện khi vết có ít nhất 2 lượt có ảnh; "So sánh hai ảnh của lượt này" giữ cho hai góc chụp cùng lượt.

## II. Chụp ảnh và đánh dấu

- Mỗi màn có tên bước và hộp ngữ cảnh "Gót chân trái · VT02 / LK04 · 15:00 · BN003" (thêm nhãn "Ảnh một phần" khi giữ ảnh vượt khung).
- Màn camera: hướng dẫn "Lấy trọn vết thương và nhãn dán trong ảnh" và trạng thái điều kiện nằm ngoài khung camera; nút chụp dưới khung; danh sách điều kiện thu gọn.
- Kiểm tra ảnh: ảnh đạt có "Dùng ảnh này"; ảnh mờ chỉ có "Chụp lại"; vượt khung có tiêu đề màu hổ phách, "Chụp lại để đo" (chính) và "Lưu ảnh một phần" (phụ). Lời nhắc nhãn dán: ứng dụng chưa có bộ nhận diện nhãn, nên chỉ nhắc nhìn ảnh và chụp lại nếu nhãn bị cắt.
- "Chọn điểm trên vết", "Xác định hướng đầu", "Đường viền" là các màn riêng có nút "Xác nhận điểm", "Xác nhận hướng đầu", "Xác nhận đường viền"; ảnh đứng yên khi chạm. "Nhập diện tích thủ công" nằm trong mục thu gọn ở Đường viền (giữ quy tắc nguồn thủ công).
- Ảnh một phần: vẫn chọn điểm và hướng đầu, bỏ viền, dài, rộng, lưu trạng thái vượt khung, không tạo điểm diện tích.

## III. Đánh giá

- **Xem đánh giá** (`/wound-assessments/[woundId]`): kết quả gần nhất (lượt, ngày, giờ, tổng điểm, tên thang), biểu đồ điểm ghi rõ thang (không nối hai mẫu khác nhau), thẻ "Tiếp tục phiếu đánh giá nháp" có giờ lưu, "Thêm đánh giá mới", lịch sử. Mở phiếu từ ảnh hoặc lượt giữ đúng lượt và báo nếu đã có phiếu mới hơn.
- **Điền phiếu** (`/evaluate/[woundId]`): đầu phiếu vị trí, mã, lượt, giờ, mẫu; ảnh đối chiếu phóng to được; tiêu chí gom theo nhóm trên một màn; chân màn "Lưu nháp" và "Hoàn tất đánh giá". Nháp lưu cả lượt (`EvaluationDraftRecord.visitId`) và ảnh. Giữ PUSH 3.0 (chưa khả dụng), revPWAT, Mẫu của khoa và quyền; không suy mức độ nặng. Bệnh nhân chỉ thấy phiếu được phép xem.

## Kiểm thử (chỉ web, Playwright Chromium, camera giả y4m, 390 x 844)

- `npm test`, `npx tsc --noEmit`, `npx eslint` đạt.
- `scripts/kiem-thu-chinh-ui-ba-nhom.cjs` 63/63 (dữ liệu `scripts/du-lieu-chinh-ui-ba-nhom.cjs`): K1 hồ sơ và phác đồ một chạm, K2 lượt 08:30/15:00 từ hai lối vào, so sánh, biểu đồ đứt quãng, K3 chụp ảnh đạt, mờ, vượt khung, ảnh một phần (không diện tích, LK04 vẫn 2,9 cm²), K4 Xem đánh giá không tạo phiếu, nháp lưu/thoát/mở lại/hoàn tất, quyền bác sĩ khác và bệnh nhân.
- Hồi quy: `kiem-thu-mau-danh-gia-theo-khoa` 28/28. Sáu kịch bản cũ dừng ở chữ hoặc nút đã đổi có chủ đích (chưa cập nhật kịch bản): `chup-danh-dau` (nút "Thêm ảnh vào lần khám này (LK02"), `ho-so-vet-phac-do` (thẻ phác đồ cũ trong thẻ vết, HS-03..05), `ho-so-dien-tien` (tóm tắt diện tích và nút "Tiếp" ở Kiểm tra ảnh), `bon-uu-tien`, `quan-ly-theo-ma`, `danh-gia-tung-buoc-album` (nút "Tiếp" ở Kiểm tra ảnh nay là "Dùng ảnh này"). Phần các kịch bản này kiểm mà kịch bản mới không phủ (thiết bị, album, quản lý theo mã) chưa được kiểm lại trên nhánh này.
- Chưa kiểm chứng: giả lập, máy Android/iOS thật, camera thật, cảm ứng thật, AR; nhận diện nhãn dán và hiệu chuẩn chưa có.
