# Chụp và đánh dấu từng bước (bác sĩ)

Nhánh `feat/scan-danh-dau-tung-buoc` từ master `ca470c5`, PR 84. Bản 2 (08/12/2026 giờ VN) cập nhật theo quyết định đã chốt của chủ dự án: giữ nghiệp vụ luồng B của bản thuyết trình (nhánh `thuyet-trinh`, mục 4 `docs/lich-su/PLASMA_PRO_DOCTOR_DISCUSSION_DEMO.md`, ca B09 đến B12 `scripts/kiem-thu-demo-dhyhn.cjs`), chỉ tách phần đánh dấu thành từng màn. Chờ chủ dự án xác nhận OK rồi mới merge.

Phạm vi: luồng chụp và đánh dấu trên ảnh. "Quét" là chụp ảnh bằng camera hiện có. Không có sơ đồ cơ thể, không quét video 3D, không thêm mô-đun AI.

## 1. Luồng B (vết đã có hồ sơ)

Chụp ảnh → Phân loại khung → Đánh dấu từng màn → Kiểm chứng → Đánh giá → Xem lại → **Lưu ảnh và đánh giá**.

| Phân loại | Các màn (`captureSteps`, `src/lib/captureSteps.ts`) |
|---|---|
| Nằm trọn khung | Chụp, Phân loại, Chọn vết, Hướng đầu, Đường viền (khoanh lại là màn riêng), Chiều dài, Chiều rộng, Kiểm chứng, Đánh giá, Xem lại (10) |
| Vượt khung, Giữ ảnh một phần, Tiếp tục | Chụp, Phân loại, Kiểm chứng, Đánh giá, Xem lại (5) |
| Vượt khung, Giữ ảnh một phần, Đánh dấu trên ảnh | Chụp, Phân loại, Chọn vết, Hướng đầu, Kiểm chứng, Đánh giá, Xem lại (7) |
| Vết đã đóng, Chỉ ghi nhận ảnh | Chụp, Phân loại, Đánh giá, Xem lại (4) |

- Đầu mỗi màn có dòng ngữ cảnh `BN003 · VT01 · vị trí · LK02 · 15:10`. Hôm nay đã có lần khám thì phải chọn "Thêm vào lần khám đang có" hoặc "Bắt đầu lần khám mới" trước khi mở camera.
- Bỏ qua được hướng đầu, đường dài, đường rộng.
- Đánh giá: vị trí và nguyên nhân lấy từ hồ sơ vết đang mở (không chọn lại); "Kiểm tra vị trí" chỉ cảnh báo, không đổi vị trí hay mã vết; thẻ đánh giá trước hiện để đối chiếu.
- Xem lại: "Ảnh gốc" / "Ảnh có đánh dấu", từng mục có "Sửa", dòng "Lưu vào VT01 · LK02", tóm tắt phiếu đánh giá.
- Một lần "Lưu ảnh và đánh giá" tạo đúng một ảnh mới và một phiếu đánh giá có `imageId` trỏ tới ảnh đó, cùng bệnh nhân, vết, lần khám. Bấm lưu hai lần không tạo bản ghi trùng (khóa theo `captureId`). Lưu xong mở trang vết thương (B09).
- Luồng A (vết mới) giữ nguyên, thêm màn Kiểm chứng trước Đánh giá.

## 2. Ảnh vượt khung

- Chọn "Vượt khung": ảnh giữ trên màn, thông báo "Một phần bờ vết thương nằm ngoài ảnh. Chưa thể tính diện tích toàn vết từ ảnh này."
- "Chụp lại": mở camera cho cùng bệnh nhân, vết, lần khám; xóa mọi dấu của ảnh cũ.
- "Giữ ảnh một phần": gắn nhãn "Ảnh một phần", chưa lưu. Hai lựa chọn tiếp theo:
  - "Tiếp tục" (chính): thẳng tới Kiểm chứng, không cần điểm chọn hay hướng đầu.
  - "Đánh dấu trên ảnh": Chọn vết (có "Bỏ qua chọn vết"), Hướng đầu (có "Bỏ qua hướng đầu"), rồi Kiểm chứng.
- Ảnh một phần không có khoanh viền, đường dài, đường rộng; không suy ra diện tích, không ghi 0 cm², không tạo điểm biểu đồ. Ảnh vẫn mở được trong album. Trang ảnh không mở sẵn ô nhập diện tích, và `labelImage` từ chối ghi diện tích lên ảnh vượt khung, đã đóng, chỉ ghi nhận.

## 3. Ghi số đo thủ công tại Kiểm chứng

- Đã bỏ ô diện tích khỏi màn Đường viền. Màn Kiểm chứng có nút "Ghi số đo thủ công" (ảnh toàn cảnh và ảnh một phần), mở màn riêng nhập diện tích (cm²) và phương pháp đo, rồi về Kiểm chứng. Chưa đo vẫn sang Đánh giá với "Chưa có số đo".
- Ảnh toàn cảnh: số đo ghi vào ảnh như trước (`areaCm2`, `measureMethod`, `manualReference`); điểm biểu đồ mở đúng ảnh toàn cảnh.
- Ảnh một phần: chỉ ghi khi bác sĩ đánh dấu "Đây là kết quả đo độc lập toàn vết, không tính từ ảnh một phần này" và chọn phương pháp. Lưu thành `WoundImage.independentArea { areaCm2, method, source: 'independent', confirmedBy, confirmedAt }`; ảnh vẫn `areaCm2 = null`.
- Biểu đồ (`src/lib/visits.ts`): lần khám có ảnh toàn cảnh đã xác nhận thì dùng ảnh đó; nếu không, dùng số đo độc lập (`areaFrom.kind = 'measurement'`), chạm điểm mở `/measurements/[id]` (giá trị, phương pháp, nguồn, người và thời điểm xác nhận, ảnh đi kèm); nếu không có cả hai thì "Chưa có số đo".
- Không tính diện tích bằng dài × rộng.

## 4. Dữ liệu và mã

- `src/lib/captureSteps.ts`: bước `verify` (Kiểm chứng), tham số `partialMarking`.
- `src/lib/captureRecord.ts`: `independentArea` trong đầu vào lưu, `independentAreaProblem` (chỉ ảnh vượt khung, > 0, phương pháp trong danh mục, đã xác nhận).
- `src/lib/types.ts`: `IndependentArea`, `WoundImage.independentArea`.
- `src/lib/visits.ts`: `indepArea`, nguồn `measurement`.
- `src/app/guided-capture.tsx`: màn Kiểm chứng, màn Ghi số đo thủ công, nhánh ảnh một phần, Đánh giá trong luồng B, nút "Lưu ảnh và đánh giá".
- `src/app/measurements/[id].tsx` (mới), `src/components/WoundVisits.tsx`, `src/app/visits/[visitKey].tsx`, `src/app/images/[id].tsx`, `src/lib/store.tsx`.

## 5. Kiểm thử

Chỉ chạy trên web (Expo export web, Playwright Chromium, camera giả `.y4m`), 390 px và 360 px. Không chạy giả lập Android/iOS, không chạy máy thật.

- `npm test` đạt: `captureSteps` 8/8, `captureRecord` 23/23 (REC-20: một ảnh một phiếu trỏ đúng ảnh, lưu hai lần, số đo độc lập), `visits.test` (ảnh một phần chưa đo, có số đo độc lập, ưu tiên ảnh toàn cảnh).
- `npx tsc --noEmit` đạt, `npx expo lint` đạt.
- `scripts/kiem-thu-chup-danh-dau.cjs` 93/93:
  - A: trọn khung qua Kiểm chứng, Ghi số đo thủ công, Đánh giá (vị trí từ hồ sơ, kiểm tra vị trí, đánh giá trước), Xem lại; quay lại sửa điểm chọn; lưu hai lần: một ảnh, một phiếu trỏ đúng ảnh, đúng vết, đúng LK02, không thêm vết (đối chiếu B09 đến B12).
  - B: vượt khung → Chụp lại → Giữ ảnh một phần → Tiếp tục → Kiểm chứng (không chọn điểm, hướng đầu); LK02 có ảnh toàn cảnh 6,0 cm² thêm ảnh một phần: album 2 ảnh, biểu đồ một điểm 6,0 mở IMG9103; lần khám LK03 chỉ có ảnh một phần, nhánh Đánh dấu trên ảnh, số đo độc lập 5,5 cm²: điểm 5,5 mở bản ghi đo thủ công có phương pháp; lần khám LK04 ảnh một phần chưa đo: không có điểm, "Chưa có số đo".
  - C (360 px): chọn lần khám, vết đã đóng, chỉ ghi nhận ảnh, khoanh tay có hoàn tác, bỏ qua đường đo, quay lại từ Xem lại; hai vết và các lượt cùng ngày không lẫn ảnh, phiếu.
  - D: hai vết cạnh nhau; E: ảnh mờ.
- Hồi quy (kịch bản cũ chỉnh theo bước mới, giữ điều kiện nghiệp vụ): hồ sơ diễn tiến 45/45, bốn ưu tiên 23/23, quản lý theo mã 31/31 (M15 trở lại: 1 ảnh và 1 phiếu), hồ sơ vết phác đồ 42/42, album 31/31, mẫu theo khoa 28/28.
- Chưa kiểm chứng: camera thật, cảm ứng thật, AR, máy Android/iOS thật, giả lập; mô-đun nhận diện nhãn đo và hiệu chuẩn chưa có trong ứng dụng. Kịch bản `kiem-thu-demo-dhyhn.cjs` của nhánh thuyết trình không chạy nguyên văn vì bố cục khác; các điều kiện B09 đến B12 được kiểm lại trong ca A.

## 6. Điểm chờ duyệt

1. Phương pháp đo độc lập dùng danh mục hiện có (Thước đo trên vết thương, Phần mềm đo trên ảnh), kèm ô xác nhận "không tính từ ảnh một phần này". Chưa có danh mục riêng cho đo độc lập.
2. Phiếu đánh giá của ảnh một phần không chép số đo độc lập vào `areaCm2` của phiếu; số đo chỉ nằm ở bản ghi đo thủ công.
3. Vết đã đóng, Chỉ ghi nhận ảnh không có màn Kiểm chứng (không có gì để đo).

Ảnh: `docs/chup-danh-dau-tung-buoc/so-sanh/` (trước | sau, 390 px), `docs/chup-danh-dau-tung-buoc/chuoi-man/` (chuỗi màn mới).
