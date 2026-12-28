# Hồ sơ bệnh nhân và hồ sơ vết: phác đồ một chạm, biểu đồ diện tích theo lần khám

Ngày 09/12/2026 (giờ máy 08/12/2026 UTC). Nhánh `feat/ho-so-vet-phac-do-bieu-do`, tách từ master `8a79d97` (sau khi PR 82 đã merge). Chờ chủ dự án xác nhận OK rồi mới merge.

## 1. Kết quả theo mục tiêu

Từ hồ sơ bệnh nhân, một chạm mở, tạo hoặc tiếp tục phác đồ của đúng vết. Mở hồ sơ vết thấy ngay phác đồ và biểu đồ diện tích.

| Yêu cầu | Đã làm | Kiểm thử |
|---|---|---|
| Hồ sơ BN: tab Vết thương mặc định, giữ Lần khám, Quản lý | `Segmented` ba tab, ghi tab lên đường dẫn (`?the=`) | HS-01, HS-06, HS-07 |
| Báo cáo chờ xem gần đầu trang | Dải "n báo cáo của bệnh nhân cần xem", chạm sang tab Quản lý | HS-03, HS-06 |
| Thẻ vết gọn: ảnh mới nhất, vị trí, mã, lần khám gần nhất | `WoundRecordCard` viết lại; chạm tên hoặc ảnh mở hồ sơ vết; giữ hai dòng so sánh diện tích của PR 82 | HS-04, HS-05 |
| Thẻ phác đồ trên từng thẻ vết, nút là vùng chạm riêng | `PlanCard` + `planCard.ts`: đang áp dụng / chờ áp dụng / nháp / chưa có | HS-04, HS-05, PD-01..07 |
| Có bản hiệu lực và bản chờ áp dụng | Hiện bản hiệu lực, thêm dòng "Phiên bản mới áp dụng từ dd/mm/yyyy" | `planCard.test.ts` |
| "Tạo phác đồ" mở thẳng biểu mẫu, điền sẵn patientId, woundId | `/plan/[patientId]?woundId=` | PD-03 |
| "Tiếp tục bản nháp" | Nháp biểu mẫu phác đồ `AppData.planDrafts` (theo vết, theo bác sĩ); nút "Lưu nháp" ở chân biểu mẫu | PD-04..06 |
| Hồ sơ vết: mã BN, vị trí → phác đồ → biểu đồ → lịch sử lần khám | `DoctorWound` sắp lại; ba thẻ Ảnh, Đánh giá, Phác đồ giữ dưới "Điều trị và đánh giá" | VT-01, VT-02 |
| Chi tiết phác đồ: lịch, phiên bản, trạng thái bệnh nhân xác nhận, thao tác | Thêm dòng "Bệnh nhân xác nhận đã đọc" (cả bản chờ áp dụng) và lối "Tạm dừng, gia hạn hoặc kết thúc" | PD-02 |
| Biểu đồ diện tích: chỉ số đo bác sĩ xác nhận, cm², chạm điểm mở nguồn, một số đo là một điểm, chưa đo ghi "Chưa có số đo" | `VisitAreaChart`: mỗi lần khám một vị trí trên trục, lần chưa đo là vạch đứt "Chưa đo", không vẽ 0 | VT-03..06, VT-09 |
| revPWAT ở Đánh giá | Biểu đồ PWAT, phiếu, "Thêm đánh giá mới" giữ ở thẻ Đánh giá; biểu đồ diện tích cũ trong thẻ này bỏ vì đã lên đầu | VT-08, album E15 |
| Hai nút lần khám | "Bắt đầu lần khám" (lượt mới) và "Thêm ảnh vào lần khám này (LKxx · HH:MM)" (giữ mã lượt); bỏ tự nhập ảnh chiều vào lượt sáng | LK-03..06, REC-17 |
| Một lượt nhiều vết, nhóm ảnh theo vết; mở từ một vết chỉ thấy vết đó | Màn mới `/visits/[visitKey]` | LK-01, LK-02 |
| Album và biểu đồ dùng cùng thông tin lần khám | Cùng `visits.ts` (mã LK, giờ, nguồn số đo đại diện) | VT-03..07 |
| Ảnh bệnh nhân gửi tách riêng; ảnh cũ thiếu liên kết "Chưa xác định lần khám" | Mục "Ảnh ngoài lần khám (n)" | VT-07, `visits.test.ts` |
| Chọn vị trí thống nhất: sơ đồ cơ thể + danh sách, trái/phải theo người bệnh | `BodyLocationPicker` dùng ở Thêm vết thương, Sửa vị trí, luồng chụp vết mới | VI-01..06 |
| Trùng vị trí: mở vết cũ, hoặc mã mới kèm mô tả | `woundLocation.ts`; trùng mà không có mô tả thì không tạo | VI-01..04 |
| Vai trò | Bệnh nhân: thẻ phác đồ đã gửi của đúng vết, xác nhận ở màn phác đồ; bác sĩ khác: chỉ xem, không thấy nháp; hồ sơ lưu trữ: chỉ xem | BN-01, BN-02, VT-10, VT-11 |
| 360 và 390 px, tên vị trí dài | Không tràn ngang; nút phác đồ 268 × 48 px (360) và 298 × 48 px (390) | MH-360, MH-390 |

## 2. Dữ liệu mới (tùy chọn, dữ liệu cũ đọc được)

- `AppData.visits?: VisitRecord[]` gồm `{ id, patientId, code: 'LK01'…, startedAt, startedBy }`. Lượt được tạo khi lưu ảnh đầu tiên của một lần "Bắt đầu lần khám". `captureRecord` kiểm tra mã lượt truyền vào có thuộc đúng hồ sơ, nếu không thì từ chối.
- `AppData.planDrafts?: PlanDraftRecord[]` lưu các ô của biểu mẫu phác đồ. Đây không phải phiên bản phác đồ: không gửi bệnh nhân, không vào vòng đời, bị xóa khi lưu phác đồ thật.
- `Wound.locationCode` (đã có từ trước) nay được ghi ở cả Thêm vết thương và Sửa vị trí. `Wound.location` là câu theo danh mục, thêm mô tả nếu có.
- `visits.ts`:
  - Lần khám có thêm `code`, `at` và `inferred`.
  - Sắp theo ngày rồi giờ.
  - Ảnh cũ không mã lượt chỉ nhập vào lượt có mã khi ngày đó có đúng một lượt. Ngày có từ hai lượt trở lên thì ảnh vào "Chưa xác định lần khám".
  - Hàm mới: `patientVisits`, `woundLooseImages`, `openVisit`, `nextVisitCode`, `lastVisit`.

## 3. Kiểm thử

Mọi kiểm thử chạy trên **web** (bản `expo export -p web`, Chromium của Playwright, camera giả bằng tệp y4m). **Chưa chạy trên máy ảo hay máy thật.**

- `npx tsc --noEmit`: đạt. `npx expo lint`: 0 lỗi, 0 cảnh báo. `npm test`: đạt, có thêm `planCard.test.ts`, ca lượt khám trong `visits.test.ts` và REC-17 trong `captureRecord.test.ts`.
- Kịch bản mới `scripts/kiem-thu-ho-so-vet-phac-do.cjs` (dữ liệu `scripts/chung/du-lieu-ho-so-vet.cjs`): **42/42 đạt**.
- Hồi quy:

  | Kịch bản | Kết quả | Ghi chú |
  |---|---|---|
  | ho-so-dien-tien | 44/44 | Đã chỉnh theo bố cục mới: dải ảnh và ô "+" trên thẻ vết chuyển vào hồ sơ vết; F2-13 nay kiểm "Thêm ảnh vào lần khám này" thay cho tự nhập lượt |
  | quan-ly-theo-ma | 31/31 | Thao tác thiết bị mở ở `?the=quan-ly` |
  | bon-uu-tien | 23/23 | Thao tác thiết bị mở ở `?the=quan-ly` |
  | danh-gia-tung-buoc-album | 31/31 | E15: biểu đồ diện tích không còn trong thẻ Đánh giá |
  | mau-danh-gia-theo-khoa | 28/28 | |

## 4. Điểm chờ duyệt

1. **Nháp phác đồ là nháp biểu mẫu** (`planDrafts`), không phải phiên bản `status: 'draft'`. Lý do: giữ nguyên vòng đời đã chốt 25/11. Nháp chỉ có khi lập phác đồ mới, không có khi đổi thông số của phác đồ đang mở.
2. **Lượt đang mở** để "Thêm ảnh vào lần khám này" là lượt có mã bắt đầu gần nhất trong hôm nay (giờ Việt Nam) của hồ sơ. Lượt ngày trước thêm ảnh được từ màn lần khám.
3. **Ảnh cũ không mã lượt:**
   - Ảnh gom theo ngày, hiện "Theo ngày chụp", vẫn có điểm trên biểu đồ.
   - Ảnh không rõ ngày, hoặc cùng ngày với từ hai lượt có mã trở lên, vào "Chưa xác định lần khám" và không vẽ.
4. **Thẻ vết bỏ dải ảnh và ô "+" của PR 82.** Hai việc này chuyển vào hồ sơ vết: lịch sử lần khám, "Bắt đầu lần khám" và album. Thẻ vết giữ ảnh mới nhất, "Số lần khám, Chưa đo" và một dòng so sánh với lần trước và lần đầu.
5. **Phân biệt mô theo loại** chưa làm thành biểu đồ riêng:
   - Biểu đồ PWAT chỉ vẽ bản ghi đủ 8 tiêu chí.
   - Đánh giá theo mẫu của khoa không vẽ chung thang.
   - Lịch sử đánh giá vẫn liệt kê từng lần.
6. **Sơ đồ cơ thể là sơ đồ khối đơn giản**, vẽ bằng react-native-svg và không dùng hình vẽ của Minuteful. Vùng chạm trên sơ đồ nhỏ hơn 44 px ở một số chi, nên danh sách bên dưới là cách chọn chính. Vùng "Đầu" ở mặt trước ghi là Đầu; Mặt chọn bằng danh sách.
7. **Header hồ sơ vết** giữ "Vết thương 01" cho thống nhất với các màn khác. Vị trí là tiêu đề lớn trong khối đầu, khác mẫu một chút.
8. **"Buổi kế tiếp"** lấy phiên đầu tiên có trạng thái "Đến hạn hôm nay" hoặc "Sắp tới", kèm giờ bắt đầu của khung giờ. Vì vậy chiều nay vẫn hiện buổi hôm nay lúc 08:30 nếu buổi đó chưa có dữ liệu.

## 5. Tệp

- Ảnh trước/sau (cùng dữ liệu, cùng kích thước 390 và 360 px, `deviceScaleFactor` 2):
  - Bản đầy đủ: `/mnt/project-files/datn/ho-so-vet-phac-do/so-sanh-truoc-sau/`
  - Bản nhỏ trong repo: `docs/ho-so-vet-phac-do/so-sanh/`
- Kết quả kiểm thử, ảnh từng bước, nhật ký hồi quy: `/mnt/project-files/datn/ho-so-vet-phac-do/kiem-thu/`, `hoi-quy/`.
