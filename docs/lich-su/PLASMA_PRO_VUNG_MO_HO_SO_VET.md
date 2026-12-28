# Gán vùng mô và hồ sơ vết ba tab (bác sĩ), 09/12/2026

Nhánh `feat/vung-mo-ho-so-vet-ba-tab` tách từ master 4e1d523 (đã có PR 86 lịch sử khám, PR 87 tab Quản lý).

## 1. Bước "Gán vùng mô"

- Thứ tự chụp mới: Chụp → Kiểm tra ảnh → Chọn điểm → Hướng đầu → Đường viền → **Gán vùng mô** → Dài → Rộng → Kiểm chứng → Đánh giá → Xem lại (`captureSteps.ts`). Bước chỉ có ở nhánh ảnh nằm trọn khung; ảnh một phần, ảnh mờ, ảnh vượt khung, ảnh chỉ lưu không có bước này.
- `components/capture/TissueRegionEditor.tsx`: chọn loại mô, "Thêm vùng ...", nhiều vùng cùng loại; chạm vùng để chọn, đổi loại, kéo điểm (dùng lại `DragHandle` của `OutlineEditor`), thêm điểm, xóa điểm, xóa vùng, hoàn tác; vùng đang chọn tô đậm và có nhãn tên mô đặt phía trên đa giác; phóng 1×, 2×, 3× (tọa độ chuẩn hóa nên vùng luôn khớp ảnh); đường viền toàn vết hiện nét đứt để đối chiếu.
- Mã mô ổn định dùng lại danh mục `TISSUE_TYPES` của `clinicalCatalog` (bỏ `tissue_unknown`): `granulation` Mô hạt, `epithelial` Biểu mô mới, `slough` Giả mạc, `necrotic` Mô hoại tử. Dịch tiết, dấu hiệu nhiễm trùng vẫn ở phiếu đánh giá.
- Được Tiếp mà không gán vùng nào. Trạng thái tách bạch: "Chưa gán vùng mô" / "Vùng mô nháp (chưa xác nhận)" / "Vùng mô đã xác nhận". Xác nhận bằng ô "Xác nhận vùng mô cho tập huấn luyện" ở Xem lại.
- AI chỉ gợi ý đường viền toàn vết, không gợi ý vùng mô.

## 2. Một luồng cho ảnh mới và ảnh đã có

- Tab Ảnh có nút "Gán nhãn" (ảnh chưa có nhãn) hoặc "Chỉnh sửa nhãn". Mở `/guided-capture?anh=IMGxxxx`: Kiểm tra ảnh → Chọn điểm → Hướng đầu → Đường viền → Gán vùng mô → Dài → Rộng → Kiểm chứng → Xem lại → "Lưu nhãn" (`labelEditSteps`). Không có Chụp lại, không có phiếu mới.
- Áp dụng cho ảnh lần khám và ảnh bệnh nhân tự chụp. Hàm `applyImageMarks` (captureRecord.ts) giữ nguyên id, nguồn (`capturedBy`, `source`), thời điểm chụp, `visitId`, liên kết; không tạo lượt khám, không tạo phiếu. Người gán nhãn ghi riêng ở `tissue.updatedBy`, `label.labeledBy`.
- Lưu xong quay lại đúng ảnh (`?anh=` trên hồ sơ vết). "Hủy chỉnh nhãn" không ghi gì. Nháp chỉnh nhãn lưu ở `AppData.labelDrafts`; mở lại có thẻ "Tiếp tục" / "Bắt đầu lại".
- Đổi đa giác hoặc loại mô sau khi đã xác nhận: phiên bản tăng, trạng thái về nháp, phải xác nhận lại mới vào tập phân đoạn; phiên bản đã xác nhận trước vẫn được ghi lại.

## 3. Lưu trữ và xuất dữ liệu

- `WoundImage.tissue: TissueLabel` (tách khỏi `ImageLabel`, giữ `outline`, `traits` cũ): `regions[{id, tissue, polygon}]` (tọa độ 0..1 trên ảnh gốc, làm tròn 4 chữ số), `version`, `updatedAt`, `updatedBy`, `confirmedVersion`, `confirmedAt`, `confirmedBy`, `history`.
- Kiểm tra đa giác (`regionProblems`): ít nhất 3 điểm, trong 0..1, không tự cắt, diện tích tối thiểu.
- Ảnh chụp mới không thừa kế nhãn của ảnh cũ (kể cả Chụp lại).
- Xuất nghiên cứu (`research.ts`, `export.ts`): `image_width`, `image_height` đọc từ đầu tệp ảnh gốc; `tissue_state`, `tissue_label_version`, `tissue_confirmed_version`; `tissue_regions` chỉ có khi phiên bản hiện tại đã xác nhận; thêm `tissue-codes.json`, README. Quyền xuất, đồng ý dùng dữ liệu, điều kiện chất lượng giữ nguyên.
- Ảnh cũ: không tự tạo vùng mô, hiển thị "Chưa gán vùng mô".

## 4. Hồ sơ vết ba tab

- Đầu màn: "Gót chân trái", dưới là "Bệnh nhân BN003"; Chi tiết (menu) có mã vết, mã BN, trạng thái. Vị trí trùng hiện "Gót chân trái · VT02" (`woundDisplayName`).
- `Segmented` giống hồ sơ bệnh nhân: Ảnh (n) → Đánh giá (n) → Phác đồ, mặc định Ảnh, lưu ở `?the=anh|danh-gia|phac-do`.
- Ảnh bìa (`coverImage`): ảnh mới nhất có thời điểm chụp, kể cả ảnh bệnh nhân; không có thì dùng "Gửi lúc ...". Vuốt ảnh không đổi ảnh bìa.
- **Ảnh**: ảnh lớn vuốt được, dòng nguồn ("Ảnh lần khám · 08/12/2026 · 15:00 · LK03" / "Bệnh nhân tự chụp · 09/12/2026 · 08:00"), dải ảnh nhỏ mới trước, viền xanh theo id ảnh, ẩn dải khi một ảnh; trạng thái nhãn, công tắc lớp phủ, Gán nhãn / Chỉnh sửa nhãn. "Chụp ảnh" thành "Chụp lại · LKxx" (hỏi xác nhận) khi lượt mở đã có ảnh của vết. Bỏ thẻ "Ảnh ngoài lần khám", "Tất cả ảnh". Lịch sử lần khám (PR 86) giữ ở cuối tab.
- **Đánh giá**: biểu đồ diện tích theo lần khám (không điểm 0 giả), "Thêm đánh giá mới", danh sách phiếu mới trước: ngày giờ, mã lượt, mẫu, điểm, trạng thái, 2 nhãn + "+N"; chạm mở phiếu hoặc tiếp tục nháp.
- **Phác đồ**: "Thêm phác đồ mới" (chọn sẵn BN, vết), phác đồ đang áp dụng, lịch, buổi điều trị, Liền thương và kết thúc theo dõi. Quy tắc nháp giữ nguyên.

## 5. Thay đổi dữ liệu và quy tắc

- Mỗi vết mỗi lượt khám chỉ một ảnh đang dùng. Chụp lại: ảnh cũ chuyển "Không sử dụng" (`replacedBy`, lý do), không xóa; ảnh mới `replaces`. Lượt lịch sử đã có nhiều ảnh giữ nguyên. REC-17, REC-19 sửa theo quy tắc này.
- `WoundImage` thêm `tissue`, `capturedAt`, `replacedBy`, `replaces`; `AppData` thêm `labelDrafts`. Trường mới đều tùy chọn, dữ liệu cũ đọc được không cần chuyển đổi.

## Kiểm thử (web, Playwright Chromium 390 × 844)

- `scripts/kiem-thu/kiem-thu-vung-mo.cjs` 54/54, dữ liệu `scripts/chung/du-lieu-vung-mo.cjs` (BN003 VT02: LK02 08:30 IMG9301, LK03 15:00 IMG9303, ảnh bệnh nhân IMG9309 09/12 08:00). Nhóm: V1 vuốt 3 ảnh, ảnh bìa; V2 ảnh bệnh nhân 2 Mô hạt + 1 Mô hoại tử, lưu, mở lại, sửa một vùng, nguồn giữ, số lượt không đổi; V3 xuất ảnh đã xác nhận, dựng lại lớp vùng từ tệp xuất; V4 nhãn cũ, nháp, sửa sau xác nhận, tài khoản không có quyền xuất; V5 chụp mới, Chụp lại, hủy thay thế, tiếp tục sau gián đoạn, lượt nhiều ảnh lịch sử; V6 phiếu 08:30 và 15:00, Thêm phác đồ mới mở BN003 VT02.
- Hồi quy: `kiem-thu-ho-so-luot-kham.cjs` 37/37, `kiem-thu-chinh-ui-ba-nhom.cjs` 63/63, `kiem-thu-tab-quan-ly.cjs` 31/31 (hai kịch bản đầu đã chỉnh theo ba tab và quy tắc một ảnh mỗi lượt).
- `npm test` (thêm `tissueRegions.test.ts`, `woundImages.test.ts`), `npx tsc --noEmit`, `npx expo lint`: đạt.

## Chưa xác minh

- Giả lập Android/iOS, máy thật (kéo điểm bằng ngón tay, cuộn ngang khi phóng to).
- Ảnh tạm của lần chụp mới không khôi phục sau khi tải lại trang; tiếp tục sau gián đoạn đã kiểm cho luồng chỉnh nhãn ảnh đã có.
- Nhãn chung của ảnh (loại ảnh, đặc điểm, chất lượng) vẫn xác nhận ở màn chi tiết ảnh; V3 đặt sẵn trong dữ liệu để ảnh đủ điều kiện xuất.

## Ảnh so sánh

`docs/vung-mo-ho-so-vet/so-sanh/` (01..08).
