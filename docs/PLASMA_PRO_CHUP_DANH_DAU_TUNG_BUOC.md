# Chụp và đánh dấu từng bước (bác sĩ)

Ngày 09/12/2026 (giờ VN). Nhánh `feat/scan-danh-dau-tung-buoc` từ master `ca470c5`. Chờ chủ dự án xác nhận OK rồi mới merge.

"Quét" ở đây là chụp ảnh bằng camera hiện có. Không có sơ đồ cơ thể trong luồng, không quét video 3D, không thêm mô-đun AI. Mọi điểm chọn nằm trên ảnh vết thương.

## 1. Ngữ cảnh

- `patientId`, `woundId`, `visitId` đi suốt luồng. Đầu mỗi màn có dòng ngữ cảnh (`ngu-canh-chup`), ví dụ `BN003 · VT01 · Chi trên · Bàn tay · Trái · mu bàn tay · LK02 · 15:10`.
- Mở từ vết mà chưa có lần khám: nếu hôm nay đã có lần khám, bác sĩ phải chọn "Thêm vào lần khám đang có · LKxx" hoặc "Bắt đầu lần khám mới" trước khi camera hiện. Lần khám sáng và chiều cùng ngày là hai bản ghi riêng (`todayVisits` trong `src/lib/visits.ts`).
- "Bắt đầu lần khám" trên hồ sơ vết mở thẳng lần khám mới (`lanKham=moi`). "Thêm ảnh vào lần khám này" giữ đúng lần khám, không hỏi lại.
- Luồng A (vết mới, chụp trước khi gắn hồ sơ) giữ hành vi cũ; bệnh nhân, vết, lần khám được chọn ở các bước cuối, trước khi lưu chính thức.

## 2. Các màn, mỗi màn một việc

| Bước | Màn | Việc chính |
|---|---|---|
| 1 | Chụp | "Đưa trọn vết thương và nhãn đo vào khung hình" |
| 2 | Phân loại | Kết quả phân tích (độ nét, viền gợi ý, nhãn đo) và 4 lựa chọn: Nằm trọn trong khung, Vượt khung, Vết đã đóng, Chỉ ghi nhận ảnh |
| 3 | Chọn vết | "Chạm một điểm bên trong vết VT01"; chạm lại để dời dấu |
| 4 | Hướng đầu | "Chạm về phía đầu người bệnh"; mũi tên, ±15°, Xóa, Bỏ qua; gợi ý từ ảnh trước phải bấm xác nhận |
| 5 | Đường viền | Có viền gợi ý: "Xác nhận đường viền" hoặc "Khoanh lại". Không có: "Khoanh thủ công" hoặc "Tiếp tục, chưa có đường viền" |
| 5a | Khoanh tay (màn riêng) | Hoàn tác, Hủy, Lưu đường viền |
| 6 | Chiều dài | Đặt hai đầu mút, kéo chỉnh, xác nhận hoặc bỏ qua |
| 7 | Chiều rộng | Như chiều dài |
| 8 | Xem lại | "Ảnh gốc" / "Ảnh có đánh dấu", từng mục có "Sửa", nút lưu ghi đích "Lưu vào VT01 · LK02" |

Sau khi lưu (luồng B): màn "Đã lưu ảnh" với "Tiếp tục phiếu đánh giá VT01 · LK02" (mở `/evaluate/[woundId]?imageId=...`, lần khám theo ảnh), "Chụp thêm ảnh cho lần khám này", "Mở hồ sơ VT01".

Số bước hiển thị đổi theo lựa chọn phân loại (`captureSteps` trong `src/lib/captureSteps.ts`): trọn khung 8 bước; vượt khung giữ ảnh một phần 5 bước; vết đã đóng hoặc chỉ ghi nhận ảnh 3 bước.

### Nhãn đo, tỷ lệ

Ứng dụng chưa có mô-đun nhận diện nhãn đo, nên màn Phân loại luôn ghi "Nhãn đo, tỷ lệ: Chưa xác định" và không bao giờ hiện "Đã nhận diện nhãn" hay "Đã xác định tỷ lệ". Đường đo trên ảnh không đổi sang cm ("Chưa có thước tham chiếu"). Số đo thực tế bác sĩ nhập tay phải chọn phương pháp (thước giấy, thước dây, ...).

### Hai vết gần nhau

Điểm chọn chỉ xác định vùng cần đánh giá; ứng dụng không nói AI đã dùng điểm này. Nếu điểm chọn nằm ngoài viền gợi ý (`suggestionFit` = `other_region`), màn Đường viền báo viền gợi ý thuộc vùng khác và không cho "Xác nhận đường viền", chỉ cho khoanh tay hoặc tiếp tục không viền.

### Ảnh mờ

Ảnh mờ báo "Chụp lại ngay", không có lựa chọn phân loại và không có nút Tiếp; "Chụp lại" mở camera cùng vết, cùng lần khám.

## 3. Vượt khung và thiếu dữ liệu

- Chọn "Vượt khung": ảnh giữ trên màn, thông báo "Một phần bờ vết thương nằm ngoài ảnh. Chưa thể tính diện tích toàn vết từ ảnh này."
- "Chụp lại" (chính): mở camera cùng bệnh nhân, vết, lần khám; xóa phân loại và dấu của ảnh cũ; ảnh cũ không lưu.
- "Giữ ảnh một phần" (phụ): lưu với nhãn "Ảnh một phần", trạng thái "Chưa có số đo toàn vết"; bỏ đường viền, chiều dài, chiều rộng; vẫn giữ chọn vết và hướng đầu; ảnh mở được trong album.
- Ca nghiệm thu: LK02 đã có ảnh toàn cảnh 6,0 cm² bác sĩ xác nhận; thêm ảnh cận cảnh vượt khung thì album có 2 ảnh, biểu đồ vẫn một điểm 6,0, chạm điểm mở ảnh toàn cảnh (VK-07..VK-09).
- "Vết đã đóng", "Chỉ ghi nhận ảnh": đi thẳng tới Xem lại; không tự ghi 0 cm², không kết luận lành, không tự kết thúc theo dõi.

## 4. Dữ liệu

- `WoundImage.target?: TargetMark { point, at, by }` (mới). Điểm chọn, hướng đầu, đường viền, đầu mút lưu theo tọa độ ảnh gốc; ảnh gốc giữ nguyên.
- `photoMarks.measurable` chỉ đúng với `within` hoặc chưa phân loại: ảnh vượt khung không còn đo được (thay đổi so với PR 82). `marksProblem` từ chối đường viền, số đo cho ảnh vượt khung, đã đóng, chỉ ghi nhận; từ chối điểm chọn cho ảnh đã đóng, chỉ ghi nhận.
- `ManualDims.method`: có giá trị thì phải có phương pháp.
- `captureRecord`: luồng B gửi `labels: null`, chỉ lưu ảnh, không tạo phiếu; phiếu mở sau khi lưu theo luồng hiện có. Luồng A vẫn bắt buộc đánh giá ban đầu.
- Đổi điểm chọn sau khi đã xác nhận viền hoặc đường đo: các dấu phụ thuộc bị đánh dấu "Cần kiểm tra lại" (`staleMarks`); bấm Tiếp đi lần lượt qua các màn cần xác nhận lại rồi mới về Xem lại.
- Quay lại bước trước giữ nguyên dấu trên cùng ảnh. Bấm lưu hai lần không tạo ảnh, lần khám trùng (khử trùng theo `captureId`).
- Không tính diện tích bằng dài × rộng. Thiếu số đo hiển thị "Chưa có số đo".

## 5. Kiểm thử

Chỉ chạy trên web (Expo export web, Playwright, camera giả `.y4m`), 390 px và 360 px. Không chạy giả lập Android/iOS, không chạy máy thật.

- `npm test` đạt (thêm `captureSteps.test.ts` 8/8, `captureRecord.test.ts` 22/22 có REC-18, REC-19).
- `npx tsc --noEmit` đạt, `npx expo lint` đạt.
- `scripts/kiem-thu-chup-danh-dau.cjs` 68/68: trọn khung, hai vết cạnh nhau, ảnh mờ, thiếu nhãn, vượt khung rồi chụp lại, giữ ảnh một phần, bỏ qua hướng đầu và đường đo, quay lại sửa, bấm lưu hai lần; bệnh nhân 2 vết, 2 lần khám cùng ngày.
- Hồi quy: hồ sơ diễn tiến 45/45, bốn ưu tiên 23/23, quản lý theo mã 31/31, hồ sơ vết phác đồ 42/42, album 31/31, mẫu theo khoa 28/28 (kịch bản cũ đã chỉnh theo các bước mới).
- Ảnh so sánh: `scripts/chup-so-sanh-chup-danh-dau.cjs <baseURL> <out> <truoc|sau> <width> <media>`.

Chưa kiểm chứng: camera thật, cảm ứng thật (chạm, kéo đầu mút), AR, máy Android/iOS thật, mô-đun nhãn đo và hiệu chuẩn (chưa có trong ứng dụng).

## 6. Điểm chờ duyệt

1. Luồng B bỏ bước Đánh giá trong luồng chụp; phiếu mở sau khi lưu ảnh.
2. Ảnh vượt khung không còn đo được (PR 82 cho đo).
3. Ảnh một phần vẫn giữ điểm chọn vết và hướng đầu.
4. Nhập diện tích tay nằm trong mục thu gọn ở màn Đường viền.

Ảnh: `docs/chup-danh-dau-tung-buoc/so-sanh/` (trước | sau, 390 px), `docs/chup-danh-dau-tung-buoc/chuoi-man/` (chuỗi màn mới).
