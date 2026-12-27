# Mẫu đánh giá theo khoa (08/12/2026)

Nhánh `feat/mau-danh-gia-theo-khoa`, tách từ `master` cda9d1d. Tham chiếu giao diện: ảnh "Plasma Pro three-screen assessment flow.png" người dùng gửi (chọn mẫu đánh giá, chỉnh tiêu chí, phiếu đánh giá mới có nhóm "Tiêu chí chưa sử dụng").

## 1. Đã triển khai

| Yêu cầu | Cách làm |
|---|---|
| Trang Đánh giá giữ danh sách và "Thêm đánh giá mới", mở được "Mẫu của khoa" không cần hồ sơ | Dòng "Mẫu của khoa · Khoa Ngoại tổng hợp · n mẫu" ngay dưới ô tìm |
| "Thêm đánh giá mới" có ba lựa chọn | PUSH 3.0, revPWAT, Mẫu của khoa (`ScalePicker`), sau đó chọn vết thương |
| Mở từ hồ sơ một vết thương giữ sẵn mã | Nút ở thẻ Đánh giá của vết thương mở `/new-evaluation/[woundId]`, mã bệnh nhân và mã vết thương giữ nguyên tới phiếu |
| revPWAT | Dùng lại biểu mẫu hiện có (`/evaluate/[woundId]`). Tổng trên 32 chỉ khi đủ 8 tiêu chí; thiếu thì "Chưa đủ dữ liệu · n/8 tiêu chí" (logic sẵn có trong `pwat.ts`, nay thêm ca kiểm thử). Xem lại đánh giá cũ và biểu đồ PWAT theo vết thương giữ nguyên |
| PUSH 3.0 | Hiện lựa chọn với trạng thái "Chưa khả dụng", không có phiếu chấm (xem mục 3) |
| Không tự quy đổi Nhẹ/Trung bình/Nặng | Đánh giá theo mẫu không có `severity`, không tổng điểm; revPWAT giữ cách hiện tổng điểm như trước |
| Mẫu của khoa: tên khoa, danh sách, "+ Tạo mẫu", "Dùng mẫu", "Chỉnh sửa" theo quyền | `/dept-templates` |
| Tạo, chỉnh mẫu: tên + tích tiêu chí, bắt buộc tên và ít nhất 1 tiêu chí; mẫu thứ hai thêm mục mới | `/dept-template-edit`, kiểm tra ở cả giao diện và tầng lưu (`applySaveTemplate`) |
| Gắn mẫu với mã khoa, tách quyền dùng và quyền sửa | `Account.departmentCode`, `Account.templateEditor` (quản trị cấp hoặc thu ở màn tài khoản); `canUseTemplates`, `canEditTemplates` |
| Phiếu dùng mẫu | `/dept-assess/[woundId]`: tên mẫu, mã bệnh nhân, mã vết thương; chỉ tiêu chí đã chọn có ô kết quả; nhóm thu gọn "Tiêu chí chưa sử dụng (n)" chỉ có tên chữ xám |
| "Lưu mẫu" khác "Lưu đánh giá" | "Lưu mẫu" tạo phiên bản mới của mẫu cho cả khoa; "Lưu đánh giá" chỉ thêm một bản ghi đánh giá |
| Bản ghi lưu mã, phiên bản mẫu, tiêu chí áp dụng, kết quả từng mục, người ghi, thời điểm | `Evaluation.custom` (`CustomAssessment`) |
| Bốn trạng thái | Không thuộc mẫu (không có trong `applied`), Chưa đánh giá (`not_assessed`), Không ghi nhận dấu hiệu (`no_sign`), giá trị (`value`, điểm đau 0 là giá trị) |
| Mẫu 4 lên 5 tiêu chí | Lần mới dùng 5 mục; bản ghi cũ và phiếu đang mở giữ phiên bản đã mở (phiếu chụp phiên bản lúc mở, tầng lưu đối chiếu với `history`) |

Danh mục minh họa Khoa Ngoại tổng hợp (K-NGTH): tình trạng mép mổ (Khép kín / Hở một phần / Hở hoàn toàn), đỏ quanh vết mổ, sưng, mức đau (0 đến 10), nóng tại chỗ, dịch tiết (Ít / Vừa / Nhiều). Lựa chọn của từng mục là dữ liệu minh họa, không phải quy định lâm sàng. Dữ liệu mẫu không tạo sẵn mẫu nào; bác sĩ có quyền tạo "Theo dõi vết mổ" (4 mục đầu) và "Theo dõi vết thương hở".

Tài khoản mẫu: `bacsi` thuộc K-NGTH, có quyền sửa mẫu; `bacsi2` thuộc Khoa Chấn thương chỉnh hình (K-CTCH), chưa có quyền sửa, danh mục khoa này để trống. Dữ liệu đã lưu trên máy từ bản cũ được bổ sung khoa và danh mục khi mở ứng dụng, không đổi bản ghi nào khác.

## 2. Còn thiếu

- Chưa có máy chủ: mẫu, danh mục và quyền chỉ nằm trên một máy, CHƯA đồng bộ giữa các thiết bị. Phân quyền là kiểm tra phía ứng dụng.
- Master chưa có thông tin khoa trước đây; nay mã khoa gắn cho hai tài khoản bác sĩ mẫu. Chưa có màn gắn khoa cho tài khoản mới, chưa có màn quản lý danh mục tiêu chí của khoa.
- Chức danh hiển thị của `bacsi` vẫn là "Da liễu" (giữ dữ liệu cũ) dù mã khoa minh họa là Ngoại tổng hợp.
- Đánh giá theo mẫu không hiện cho bệnh nhân (`visibleToPatient: false`) và không vào tệp xuất nghiên cứu.
- Chưa thử trên điện thoại thật.

## 3. PUSH 3.0

Không tìm thấy trong dự án (repo, tài liệu nguồn, báo cáo) căn cứ nào về quyền tích hợp biểu mẫu PUSH Tool 3.0 hay bản tiếng Việt đã kiểm định. Vì vậy lựa chọn hiển thị "Chưa khả dụng", chưa nhúng phiếu chấm chính thức. Nguồn tham khảo về công cụ: bản PUSH Tool 3.0 phát hành kèm bài Gardner và cs. (J Wound Ostomy Continence Nurs, 2011) tại https://cdn-links.lww.com/permalink/jwocn/a/jwocn_38_4_2011_04_07_gardner_1_sdc1.pdf.

## 4. Kiểm thử

- `npx tsc --noEmit`, `npx expo lint`, `npm test` (thêm `src/lib/deptTemplate.test.ts`, 13 ca) đều đạt.
- `scripts/kiem-thu-mau-danh-gia-theo-khoa.cjs` (bản web, Playwright, 390x844): 28/28 đạt. Gồm tạo hai mẫu, mở lại sau khi đóng ứng dụng, dùng đúng mẫu cho đúng vết thương (BN001 và BN002), sửa mẫu 4 lên 5 tiêu chí và đối chiếu bản ghi cũ/mới, quyền dùng/sửa giữa hai khoa và khi quản trị thu quyền, revPWAT mở biểu mẫu cũ.
- revPWAT đủ điểm và thiếu điểm: `scripts/kiem-thu-danh-gia-tung-buoc-album.cjs` (E14, E16) chạy lại trên bản mới.
- Hồi quy, chạy cùng điều kiện trên bản master (trước) và bản nhánh (sau), camera giả dựng lại bằng ffmpeg từ `assets/demo/demo_3.png`:

| Bộ | Master cda9d1d | Nhánh mới |
|---|---|---|
| kiem-thu-danh-gia-tung-buoc-album | 31/31 | 31/31 |
| kiem-thu-demo-dhyhn | 39/39 | 39/39 |
| kiem-thu-quan-ly-theo-ma | 31/31 | 31/31 |
| kiem-thu-bon-uu-tien | dừng ở P1-03 (2 đạt, 1 lỗi) | dừng ở P1-03 (2 đạt, 1 lỗi), giống master |

P1-03 lỗi như nhau trên cả hai bản, nghi do tệp camera giả dựng lại khác tệp gốc của đợt 07/12 (ca này cần ảnh rõ nhưng AI không trả viền); không do thay đổi của nhánh này, chưa xác minh thêm.
