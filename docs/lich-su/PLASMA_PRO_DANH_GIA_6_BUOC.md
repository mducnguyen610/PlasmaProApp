# Đánh giá vết thương 6 bước theo danh mục chung (14/12/2026)

Nhánh `feat/danh-gia-6-buoc-danh-muc`, tách từ master `bfa5e84`. Ảnh so sánh ở `docs/lich-su/danh-gia-6-buoc/so-sanh/`, chụp từ bản web đang chạy (master dựng ở cổng 8090, nhánh ở cổng 8091), không dùng ảnh dựng tay.

## 1. Hiện trạng trước khi sửa (master bfa5e84)

- Bác sĩ chọn thang PUSH 3.0, revPWAT hoặc "Mẫu của khoa" trước khi đánh giá; bác sĩ có cờ `templateEditor` được tạo, sửa mẫu của khoa.
- Luồng chụp có bước "Đánh giá" (phiếu revPWAT một màn dài) nằm giữa Kiểm chứng và Xem lại.
- revPWAT có tổng điểm; tỷ lệ mô do bác sĩ chọn mức, không lấy từ vùng mô đã gán ở Scan & Marking.

## 2. Chức năng đã thay đổi

- **Danh mục chung** (`src/lib/criteriaCatalog.ts`): 25 tiêu chí, 6 nhóm, dùng cho mọi khoa. Không tổng điểm, không tự phân loại nhẹ/vừa/nặng.
- **Phiếu 6 bước** (`/evaluate/[woundId]`): đầu màn có tên vết, vị trí, mã bệnh nhân, thanh 6 đoạn (chạm để nhảy nhóm), "N/6" và tên nhóm; ảnh tham chiếu thu gọn, phóng to được; "Lần trước: ..." chỉ để xem; ít lựa chọn hiện tại chỗ, từ 5 lựa chọn mở bảng chọn; chân màn "Lưu nháp" + "Tiếp tục" ("Xem lại" ở bước 6). Nháp tự lưu khi đổi bước, mở lại đúng bước. Mục bắt buộc chỉ kiểm khi "Xác nhận và lưu".
- **Đồng bộ Scan & Marking**: chiều dài, rộng, diện tích lấy từ số đo bác sĩ đã xác nhận; chưa hiệu chuẩn thì không quy đổi pixel sang cm. Tỷ lệ từng loại mô = diện tích hợp các vùng cùng loại nằm trong đường bao / diện tích đường bao × 100, phần chồng lấn không cộng hai lần. Loại mô chưa gán ghi "Chưa gán" (không phải 0%), bác sĩ chọn Không có / Ước lượng / Chưa đánh giá được. Kết quả AI chỉ hiện "AI đề xuất, chưa xác nhận"; số lưu là số bác sĩ xác nhận.
- **Sửa đường bao, vùng mô từ phiếu**: "Chỉnh sửa vùng đo" (1/6) và "Chỉnh sửa vùng mô" (2/6) mở công cụ của đúng ảnh, lưu xong quay về đúng bước, không tạo ảnh, lượt hay phiếu mới. Số đo hoặc vùng mô đổi sau khi đã xem thì phiếu yêu cầu "Đã kiểm tra, xác nhận lại".
- **Luồng chụp**: bỏ bước "Đánh giá"; Xem lại có "Lưu ảnh, đánh giá tiếp" (mở phiếu 6 bước của ảnh vừa lưu) và "Chỉ lưu ảnh".
- **Xem lại**: thông tin bệnh nhân, vết, ảnh, kết quả 6 nhóm kèm nguồn, mục còn thiếu, "Chỉnh sửa" từng nhóm, hướng theo dõi, ngày tái đánh giá, cho bệnh nhân xem; "Xác nhận và lưu" chống lưu trùng.
- **Quản trị "Tiêu chí đánh giá"** (`/admin-criteria`): thêm, sửa, sắp thứ tự, ngừng/dùng lại tiêu chí, xem trước phiếu, danh sách phiên bản. Kiểu: số, %, có/không, chọn một, chọn nhiều, thang điểm, liên kết Scan & Marking (khóa).
- **Mẫu của khoa**: màn mẫu, sửa mẫu, đánh giá theo mẫu chỉ còn thông báo đã bỏ; quyền sửa mẫu trong màn tài khoản thay bằng ghi chú.

## 3. Tệp đã đổi

Mới: `src/lib/criteriaCatalog.ts`, `src/lib/criteriaAssessment.ts` (+ 2 tệp test), `src/components/assessment/CriteriaParts.tsx`, `CriteriaResultView.tsx`, `src/app/admin-criteria/index.tsx`, `[id].tsx`, `scripts/chung/du-lieu-danh-gia-6-buoc.cjs`, `chup-danh-gia-6-buoc.cjs`, `kiem-thu-danh-gia-6-buoc.cjs`.

Sửa: `types.ts`, `store.tsx`, `deptTemplate.ts`, `captureSteps.ts`, `captureRecord.ts` (+ test), `evaluationView.ts`, `guided-capture.tsx`, `evaluate/[woundId].tsx` (viết lại), `new-evaluation/[woundId].tsx` (chuyển hướng), `doctor/evaluations.tsx`, `wound-assessments/[woundId].tsx`, `evaluations/[id].tsx`, `DeptTemplate.tsx`, `dept-templates.tsx`, `dept-template-edit.tsx`, `dept-assess/[woundId].tsx`, `admin-account/[id].tsx`, `admin/index.tsx`, `package.json`; kịch bản hồi quy `kiem-thu-vung-mo.cjs`, `kiem-thu-chinh-ui-ba-nhom.cjs` (đổi tên nút lưu).

## 4. Luồng dữ liệu

Ảnh (WoundImage: `label.outline`, `verification`, `dims`, `lines`, `tissue`) là nguồn duy nhất. Phiếu nháp `EvaluationDraftRecord.criteria` giữ `version` danh mục, `step`, các mục nhập tay và `ack` (dấu phiên bản số đo, vùng mô đã xem). Khi lưu, `applyFinalizeCriteria` tính lại các mục liên kết từ ảnh hiện tại, kiểm lại toàn bộ, ghi `Evaluation.criteria` gồm 25 kết quả; mỗi kết quả có nguồn, trạng thái (đã đánh giá, không ghi nhận dấu hiệu, không áp dụng, chưa đánh giá được, chưa nhập), phiên bản danh mục, người và giờ xác nhận, mã ảnh, phiên bản số đo và vùng mô. null, false và 0 lưu khác nhau. Lưu phiếu không đổi ảnh, đường bao, vùng mô.

## 5. Phân quyền

`canConfigureCatalog` chỉ cho quản trị viên chưa khóa; kiểm ở tầng dữ liệu (`applyCatalogEdit`), không chỉ ẩn nút. Bác sĩ (kể cả có cờ sửa mẫu cũ) mở `/admin-criteria` thấy "Không có quyền". `saveDeptTemplate`, `addCustomEvaluation` báo lỗi "đã bỏ".

## 6. Giữ dữ liệu cũ

Phiếu revPWAT và phiếu mẫu của khoa cũ vẫn đọc được, không chuyển đổi. Mỗi lần sửa danh mục tạo một phiên bản mới; phiếu đã lưu giữ phiên bản cũ; nháp đang mở giữ phiên bản lúc mở và báo có phiên bản mới. Tiêu chí đã có dữ liệu không xóa cứng, chỉ ngừng dùng; lựa chọn đã có dữ liệu chỉ ngừng dùng.

## 7. Kết quả kiểm thử đã chạy

- `npx tsc --noEmit`, `npx expo lint`, `npm test` (gồm criteriaCatalog.test, criteriaAssessment.test, captureSteps 9/9, captureRecord 25/25, architecture.test 269 tệp): đạt.
- `scripts/kiem-thu-danh-gia-6-buoc.cjs` trên bản web: **42/42 kiểm tra đạt**, phủ DG-01..DG-21 (ảnh mới, ảnh đã có, ảnh bệnh nhân gửi, không có AI, chưa hiệu chuẩn, đã đo, đã gán đủ/chưa đủ, chồng lấn và ngoài đường bao, sửa đường bao, sửa vùng mô, quay lại không mất dữ liệu, nháp sau tải lại, lần đầu, có lần trước, bác sĩ không cấu hình, quản trị cập nhật, phiếu cũ giữ phiên bản, đọc revPWAT và mẫu khoa cũ, chống lưu trùng, dữ liệu xuất không đổi).
- DG-22 hồi quy (cùng kịch bản, master và nhánh):

| Kịch bản | master | nhánh |
|---|---|---|
| kiem-thu-vung-mo | 54/54 | 54/54 (sau khi đổi tên nút lưu) |
| kiem-thu-ho-so-luot-kham | 37/37 | 37/37 |
| kiem-thu-tab-quan-ly | 31/31 | 31/31 |
| kiem-thu-huong-dan-danh-dau | 48/48 | 48/48 |
| kiem-thu-chinh-ui-ba-nhom | 62/63 | 52/63 |
| kiem-thu-bon-cho-sot | 17/17 | dừng ở ca đầu |

Chỗ khác master đều do thay đổi theo yêu cầu: `chinh-ui-ba-nhom` K4-06, 07, 09..16 kiểm phiếu revPWAT một màn và giữ chọn PUSH/revPWAT/Mẫu của khoa (đã bỏ); K3-11 lỗi cả trên master. `bon-cho-sot` kiểm nút (i) của PUSH trong bảng chọn thang (đã bỏ) nên dừng ở ca đầu. Các kịch bản này chưa viết lại.

## 8. Giới hạn còn lại

- Chưa chạy trên giả lập, máy Android/iOS thật; chỉ kiểm trên bản web (Chromium, khung 390×844).
- Dữ liệu lưu cục bộ, danh mục quản trị sửa trên một máy chưa đồng bộ sang máy khác (chưa có máy chủ).
- Nháp tự lưu khi đổi bước hoặc bấm "Lưu nháp", không lưu theo từng lần chạm.
- Nội dung nháp revPWAT cũ không chuyển sang phiếu mới; mở lại nháp cũ sẽ bắt đầu phiếu 6 bước.
- Danh sách lựa chọn của 25 tiêu chí là danh mục cấu hình được, cần chuyên môn lâm sàng thống nhất.
- Tỷ lệ mô tính trên lưới điểm 240×240 trong khung bao đường viền nên là giá trị gần đúng (chưa đo sai số so với tính hình học chính xác).
- AI chỉ đề xuất diện tích; mọi số lưu là số bác sĩ xác nhận.

## Ảnh so sánh

![Danh sách](danh-gia-6-buoc/so-sanh/01-danh-sach.jpg)
![Mở phiếu](danh-gia-6-buoc/so-sanh/02-mo-phieu.jpg)
![Phiếu](danh-gia-6-buoc/so-sanh/03-phieu.jpg)
![Mẫu khoa](danh-gia-6-buoc/so-sanh/04-mau-khoa.jpg)
![Quản trị](danh-gia-6-buoc/so-sanh/05-quan-tri.jpg)
![Chỉnh vùng đo](danh-gia-6-buoc/so-sanh/06-chinh-vung-do.jpg)
![Phiếu cũ](danh-gia-6-buoc/so-sanh/07-phieu-cu.jpg)
![Bước 1-3](danh-gia-6-buoc/so-sanh/08-sau-buoc-1-3.jpg)
![Bước 4-6](danh-gia-6-buoc/so-sanh/09-sau-buoc-4-6.jpg)
![Xem lại](danh-gia-6-buoc/so-sanh/10-sau-xem-lai.jpg)
![Tiêu chí](danh-gia-6-buoc/so-sanh/11-sau-tieu-chi.jpg)
