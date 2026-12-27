# Plasma Pro: bộ ảnh 3 đến 5 ảnh, bộ tiêu chí V1.0, khảo sát bộ tiêu chí (16/12/2026)

Triển khai yêu cầu sau buổi làm việc với bệnh viện ngày 15/12/2026: khai báo nguyên nhân khi tạo vết, bộ ảnh 3 đến 5 ảnh cho mỗi vết trong mỗi lần khám (1 ảnh đại diện để đo, gán nhãn), bộ tiêu chí thử nghiệm V1.0 (12 cốt lõi, 13 bổ sung) và khảo sát bộ tiêu chí cho bác sĩ, quản trị viên. Nhánh `feat/wound-photo-set-assessment-survey` từ master `d0eadab`. **Không merge, không bật auto-merge; chỉ merge khi chủ dự án xác nhận "OK merge".** Không đụng PR #99.

## 1. Yêu cầu trước và sau

| Mục biên bản | Trước (master d0eadab) | Sau (PR này) |
|---|---|---|
| III. Khai báo vết mới | Vị trí → camera; nguyên nhân khai ở hồ sơ vết sau | Vị trí → **Nguyên nhân** (8 nhóm, có "Chưa xác định", trạng thái xác nhận) + thời điểm xuất hiện (ngày/tháng/năm hoặc tháng/năm, không ở tương lai) → camera. Không hỏi lại mỗi lần khám, không suy nguyên nhân từ ảnh |
| IV. Chụp | 1 ảnh mỗi vết mỗi lần khám | Bộ 3 đến 5 ảnh hợp lệ; dải 5 ô, "n/5 ảnh", "Chụp tối thiểu 3 ảnh"; 0 đến 2: lưu nháp; 3 đến 4: Chụp thêm / Hoàn tất chụp; 5: tự sang Xem lại bộ ảnh; ảnh mờ bị từ chối; chụp lại chỉ thay khi ảnh mới hợp lệ, có lịch sử; nháp tự lưu, mở lại tiếp tục (giữ cả lần khám đã chọn), bỏ nháp có xác nhận, không tạo bộ trùng |
| V. Xem lại bộ ảnh | Không có | Lưới ảnh, phóng to, chụp lại, xóa, thêm khi dưới 5; đúng 1 ảnh đại diện (viền, dấu chọn, nhãn "Ảnh đại diện"); "Đo và gán nhãn" khóa khi chưa đủ 3 ảnh hoặc chưa chọn; hiệu chuẩn, đo, vùng mô chỉ trên ảnh đại diện; đổi ảnh đại diện sau khi đo có cảnh báo, giữ kết quả cũ làm lịch sử, ảnh mới không thừa hưởng |
| VI. Bộ tiêu chí | Danh mục 25 tiêu chí, phiếu 6 màn | Thêm phiên bản V1.0 (giữ 25 tiêu chí và mã): 12 cốt lõi hiện sẵn, 13 bổ sung trong "Đánh giá bổ sung" thu gọn mặc định, không bắt buộc; phiếu 3 màn; phiếu giữ phiên bản lúc tạo; phiếu và nháp cũ giữ phiên bản cũ (6 màn); ghi tiêu chí đã hiện, số lần mở phần bổ sung, thời gian thao tác (không tính lúc chạy nền) |
| VII. Khảo sát bác sĩ | Không có | "Khảo sát bộ tiêu chí" trong mục Đánh giá và lời nhắc ở Trang chủ; 5 trạng thái; điều kiện tối thiểu N phiếu V1.0 (mặc định 1); phần A đến E, thanh tiến độ, không chọn sẵn, tự lưu, mở lại tiếp tục, Xem lại và gửi, sửa và gửi lại khi đợt còn mở (vẫn 1 phản hồi), ghi thời điểm |
| VIII. Quản trị viên | Không có | "Khảo sát tiêu chí": tạo, mở, đóng đợt, đổi số phiếu tối thiểu; bác sĩ đủ điều kiện, đã gửi, tỷ lệ phản hồi; lọc đợt, khoa; mỗi tiêu chí có tử số, mẫu số, N hợp lệ; Likert có phân bố, trung vị, IQR; thống kê sử dụng; ý kiến, đề xuất; xuất CSV không có thông tin bệnh nhân; ghi rõ kết quả chỉ trên thiết bị này. Danh mục đang khảo sát không sửa trực tiếp: thay đổi vào bản chuẩn bị |
| IX. Hồ sơ vết | Dải ảnh từng ảnh | Thêm thẻ "Bộ ảnh theo lần khám" (ảnh đại diện làm bìa, "N ảnh", diện tích từ ảnh đại diện, đã/chưa đánh giá, mở xem cả bộ, phân biệt ảnh đại diện và ảnh hỗ trợ, đổi ảnh đại diện); ảnh hỗ trợ không có nút gán nhãn; biểu đồ một điểm mỗi lần khám từ ảnh đại diện, thiếu số đo không thành 0; danh sách việc chỉ tính ảnh đại diện cần gán nhãn |
| X, XI. Dữ liệu AI | Không phân biệt vai trò ảnh | CSV/labels.json thêm `capture_set_id`, `set_seq`, `image_role`, `criteria_version`; ảnh hỗ trợ không vào tập có nhãn |

## 2. Tính năng thay đổi

- `src/lib/captureSet.ts` (mới): bộ ảnh, nháp, chọn và đổi ảnh đại diện, xác nhận lại, gắn phiếu.
- `src/lib/captureRecord.ts`, `visits.ts`, `woundImages.ts`, `imageLabel.ts`, `research.ts`: lưu bộ, thay cả bộ khi chụp lại, diện tích lần khám chỉ từ ảnh đại diện, ảnh hỗ trợ không cần nhãn.
- `src/lib/criteriaCatalog.ts`: V1.0, phân tầng, màn gộp, bản chuẩn bị khi phiên bản đang khảo sát.
- `src/lib/criteriaSurvey.ts` (mới): đợt, phản hồi, kiểm tra thiếu, thống kê, CSV.
- Màn: `wound-new` (Bước 3/3 Nguyên nhân), `guided-capture` (buồng chụp bộ ảnh, Xem lại bộ ảnh), `evaluate` (V1.0), `criteria-survey` (mới), `admin-survey` (mới), `admin-criteria` (bản chuẩn bị), `doctor/index`, `doctor/evaluations`, `WoundTabs` + `WoundSets` (mới), `DoctorWound` (thời điểm xuất hiện).

## 3. Sơ đồ luồng mới

Ảnh `so-do-luong.png` (gửi trong luồng dự án và ở `datn/bo-anh-tieu-chi-khao-sat/`). Tóm tắt: Chọn bệnh nhân, vết → (vết mới) vị trí → nguyên nhân → buồng chụp 3 đến 5 ảnh → Xem lại bộ ảnh, chọn ảnh đại diện → Kiểm tra ảnh, Hiệu chuẩn, đánh dấu trên ảnh đại diện → Xem lại, lưu bộ → phiếu V1.0 (3 màn) → đủ N phiếu thì mở khảo sát A đến E → quản trị viên xem kết quả, xuất CSV.

## 4. Thay đổi cấu trúc dữ liệu

- `Wound.onsetDate?` (yyyy-mm hoặc yyyy-mm-dd).
- `WoundImage.captureSetId?`, `setSeq?`, `setRole?: 'representative' | 'supporting'`.
- `AppData.captureSets?: CaptureSet[]` (imageIds, representativeImageId, assessmentId, status complete/replaced, replacedBy, repHistory, needsReconfirm, shotHistory), `captureDrafts?`, `surveyCampaigns?`, `surveyResponses?`.
- `CatalogCriterion.tier?`, `CriteriaCatalog.label?`, `prepared?`; `CriteriaAssessment.usage?`, `captureSetId?`.

## 5. Bảo toàn dữ liệu cũ

Mọi trường mới là tùy chọn. Khi đọc dữ liệu: thêm mảng rỗng cho bộ ảnh, nháp, phản hồi; thêm V1.0 là phiên bản kỹ thuật mới (lớn nhất + 1) dựng từ phiên bản hiện hành, không ghi đè phiên bản lịch sử; tạo đợt khảo sát mặc định chỉ khi chưa có. Ảnh cũ không thuộc bộ nào được xử lý như trước (vẫn là nguồn số đo, vẫn cần nhãn). Phiếu và nháp cũ giữ phiên bản lúc tạo và mở lại theo 6 màn. Không xóa dữ liệu nào.

## 6. Kết quả kiểm thử thật

Phân biệt bốn mức: **đã triển khai**, **đã kiểm thử tự động** (unit), **đã kiểm thử giao diện** (Playwright trên bản web dựng từ nhánh, camera giả), **chưa kiểm thử**. Không ca nào chưa chạy được ghi là đạt.

**Kiểm tra tĩnh và unit (chạy 16/12/2026 trên commit cuối):**
- `npx tsc --noEmit`: 0 lỗi. `npx expo lint`: 0 lỗi, 0 cảnh báo mới.
- `npm test`: đạt toàn bộ, gồm hai tệp mới `captureSet.test.ts` (17 ca: ràng buộc 3 đến 5 ảnh, đúng một ảnh đại diện, đổi đại diện cần xác nhận lại, liên kết phiếu với bộ) và `criteriaSurvey.test.ts` (20 ca: đợt mặc định, điều kiện tối thiểu, tử số/mẫu số/N hợp lệ, trung vị và IQR, CSV không có mã bệnh nhân, mã vết, tên).

**Giao diện web mới** `scripts/kiem-thu/kiem-thu-bo-anh-khao-sat.cjs`: **60/60** (A-UI khai báo nguyên nhân và thời điểm xuất hiện; B-UI chụp bộ 3 đến 5 ảnh, chọn và đổi ảnh đại diện, chỉ ảnh đại diện được đo; H-UI hồ sơ vết nhóm theo lần khám và bộ ảnh, biểu đồ lấy từ ảnh đại diện; C-UI phiếu V1.0 3 màn, "Đánh giá bổ sung" thu gọn, khảo sát bác sĩ A đến E, quản trị đợt, kết quả, CSV).

**Hồi quy 11 kịch bản cũ trên nhánh, so với master d0eadab:**

| Kịch bản | Nhánh | master | Ghi chú |
|---|---|---|---|
| hieu-chuan-tem | 46/46 | chưa chạy lại trên d0eadab | 46/46 khi kiểm PR 100 |
| giao-dien-bac-si-tong-the | 35/35 | chưa chạy lại trên d0eadab | 35/35 khi kiểm PR 100 |
| nen-toi-buong-chup | 47/47 | 47/47 | |
| danh-gia-6-buoc | 42/42 | 42/42 | dùng danh mục 6 màn không phân tầng; số phiên bản kỳ vọng đổi theo dữ liệu mẫu |
| danh-gia-toi-uu | 37/37 | 37/37 | như trên |
| vung-mo-ho-so-vet | 54/54 | 54/54 | đếm ảnh không phải ảnh hỗ trợ |
| ho-so-luot-kham | 37/37 | 37/37 | |
| tab-quan-ly | 31/31 | 31/31 | |
| huong-dan-danh-dau | 47/48 | 47/48 | H1-07 lỗi giống master |
| chon-vi-tri | 39/39 | chưa chạy lại trên d0eadab (39/39 khi merge PR 100) | thêm Bước 3/3 Nguyên nhân; 8a nay kỳ vọng nguyên nhân "Chưa xác định" đã khai báo (thay "không có nguyên nhân"); 21 đếm một ảnh đại diện |
| chinh-ui-ba-nhom | 52/63 | 51/63 | 11 ca lỗi chung với master (K4-06..16 phiếu kiểu cũ, K3-11); lần chạy master có thêm K3-15 lỗi; K3-10, K3-15 sửa kỳ vọng theo bộ ảnh |

Các kịch bản cũ đi qua bước bộ ảnh bằng `quaBoAnh()` trong `scripts/chung/lib-hieu-chuan.cjs` (chụp đủ 3 ảnh, chọn ảnh 1 làm đại diện). Những chỗ sửa kỳ vọng chỉ phản ánh thay đổi có chủ đích của yêu cầu, không nới lỏng điều kiện khác.

**Chưa kiểm thử:** máy Android, iOS thật; nút Back phần cứng Android; cỡ chữ hệ thống lớn; camera thật (chỉ camera giả y4m); nhiều thiết bị cùng gửi khảo sát (dữ liệu khảo sát chỉ lưu trên thiết bị, chưa có backend).

## 7. Ảnh so sánh (PNG, 390×844, tỷ lệ 2)

20 ảnh ghép TRƯỚC (master d0eadab) / SAU, cùng dữ liệu (`scripts/chung/du-lieu-ho-so-vet.cjs`), cùng thao tác; màn mới chỉ có ảnh SAU. Đã gửi trong luồng dự án và lưu ở `datn/bo-anh-tieu-chi-khao-sat/so-sanh-truoc-sau/` (kèm zip). Chụp lại: `node scripts/chup-anh/chup-bo-anh-khao-sat.cjs <base> <out> <media>` (màn đã có) và `node scripts/kiem-thu/kiem-thu-bo-anh-khao-sat.cjs <base> <out> <media>` (màn mới, thư mục `anh/`).

## 8. Giới hạn

- Chưa thử trên máy thật (camera thật, phím Back Android, cỡ chữ hệ thống lớn, iOS). Toàn bộ kiểm thử giao diện chạy trên bản web với camera giả.
- Kết quả khảo sát chỉ gồm dữ liệu trên một thiết bị; chưa có đồng bộ (không triển khai backend, Drive theo yêu cầu).
- Thời gian thao tác của phiếu là ước lượng trên thiết bị (dừng khi ứng dụng chạy nền).
- Xem lại bộ ảnh chỉ phóng to từng ảnh, chưa so sánh hai ảnh trong bộ.
- Trên web, ảnh nháp của bộ ảnh giữ bằng địa chỉ tạm của trình duyệt; tải lại trang có thể mất ảnh nháp (máy thật chép ảnh vào bộ nhớ ứng dụng).

## 9. Mục lâm sàng cần bác sĩ xác nhận

1. Cách gộp 6 nhóm thành 3 màn (Kích thước + Nền vết; Dịch tiết + Da quanh vết; Triệu chứng + Diễn biến).
2. Tên hiển thị V1.0 của 4 tiêu chí: "Tình trạng da quanh vết thương", "Tính chất dịch tiết", "Mức độ đau (NRS 0–10)", "Tiến triển vết thương".
3. Số phiếu tối thiểu để mở khảo sát (đang để 1).
4. Đổi ảnh đại diện khi đã có phiếu: hiện chỉ đánh dấu "Cần xác nhận lại", không tự hủy phiếu.
5. Ngưỡng trung vị (từ 3 phản hồi hợp lệ) và IQR (từ 4) trong bảng kết quả.
6. Danh sách nhóm vết thương và thang điểm tại khoa ở phần A.

## 10. Đánh giá xung đột với PR #99

PR #99 (SQLite, Drive) sửa 18 tệp; trùng 3 tệp với PR này. Gộp thử cục bộ bằng `git merge-tree` (không đổi nhánh PR #99): `src/lib/store.tsx`, `src/lib/types.ts` tự gộp được; `package.json` xung đột ở dòng script `test` (hai bên cùng thêm tệp kiểm thử), sửa tay bằng cách giữ cả hai. Sau khi gộp, lược đồ SQLite và gói gửi Drive của PR #99 cần thêm các trường mới (`captureSets`, `captureDrafts`, `surveyCampaigns`, `surveyResponses`, `setRole`, `captureSetId`) nếu muốn lưu, đồng bộ chúng. PR #99 không bị thay đổi hay đóng.

## 11. Cách chạy và kiểm thử

```bash
npx tsc --noEmit && npx expo lint && npm test
npx expo export -p web --output-dir /tmp/web && python3 scripts/cong-cu/tao-anh-kiem-thu-tem.py /tmp/web/kt-anh
# phục vụ /tmp/web tại http://localhost:8090 (máy chủ tĩnh, chuyển tuyến về index.html)
node scripts/kiem-thu/kiem-thu-bo-anh-khao-sat.cjs http://localhost:8090 ./kq <thư mục có wound.y4m, blur.y4m>
```

Tài liệu: `docs/lich-su/PLASMA_PRO_BO_ANH_TIEU_CHI_KHAO_SAT.md`.
