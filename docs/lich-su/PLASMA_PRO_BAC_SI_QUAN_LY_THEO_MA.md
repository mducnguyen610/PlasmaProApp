# Cập nhật vai trò bác sĩ: Quản lý bệnh nhân theo mã (05/12/2026)

Nhánh: `feat/bac-si-quan-ly-theo-ma`, tách từ `master` 2313af7. Chưa gộp vào master.

## 1. Nguồn đối chiếu

- `SO_SANH_MASTER_VA_THUYET_TRINH.md` và `master-den-ban-thuyet-trinh.patch` (thư mục dự án `datn/so-sanh-master-thuyet-trinh/`).
- Bản vá được áp lên master, rồi đối chiếu với zip `PlasmaProApp-thuyet-trinh-pwat-2026-12-02.zip`: thư mục `src/` và `scripts/` trùng khớp từng tệp. Như vậy phần chưa commit của bản thuyết trình (revPWAT, album, bộ lọc, dashboard, SectionHeader, 22 màn) đã có đủ.
- Nhánh `feat/doctor-discussion-demo` trên GitHub vẫn ở `daabb7f`; phần chưa commit chỉ có trong zip và bản vá.

## 2. Phạm vi đã chuyển và phần giữ của master

Chuyển từ bản thuyết trình: Trang chủ, quy trình chụp A/B, đánh giá revPWAT 16 bước, hồ sơ, album Hình ảnh, bộ lọc, các thành phần dùng chung và kiểm thử đi kèm.

Giữ của master (không lấy từ bản thuyết trình):
- Cỡ chữ PR 75: bệnh nhân, quản trị, màn chưa đăng nhập 1,125. Hoàn lại `src/app/_layout.tsx`, `admin/accounts.tsx`, `admin/dataset.tsx`, `PatientSchedule.tsx`, `TodaySessions.tsx`, `ScheduleItemList.tsx` về bản master.
- Bác sĩ cũng dùng 1,125 (`ROLE_SCALE` cả ba vai trò 1,125), vì bố cục bác sĩ của bản thuyết trình được chỉnh ở cỡ này.
- Không đưa `docs/lich-su/PLASMA_PRO_DOCTOR_DISCUSSION_DEMO.md` (tài liệu buổi trao đổi).

## 3. Thay đổi theo từng mục yêu cầu

### 3.1 Trang chủ và điều hướng
- "Chụp ảnh mới" nổi bật phía trên; bốn ô 2 × 2: Hồ sơ bệnh nhân, Hình ảnh / Đánh giá, Thiết bị.
- Ô Thiết bị dùng biểu tượng phích cắm (`plug-zap`), mở thẳng màn quản lý thiết bị có sẵn trên master (giao máy, thu hồi, khử khuẩn, xử lý lỗi, lịch sử máy).
- Menu góc phải: Cài đặt, Máy báo lỗi (mở Thiết bị với bộ lọc Lỗi). Chuông thông báo giữ nguyên, vẫn có nhóm Máy báo lỗi.
- Thanh dưới: Hồ sơ bệnh nhân, Hình ảnh, Đánh giá, Thiết bị (có số máy lỗi). Cài đặt ẩn khỏi thanh, tuyến `/doctor/account` giữ nguyên.

### 3.2 Quản lý bệnh nhân theo mã
- Tạo hồ sơ từ "Hồ sơ bệnh nhân" (`/patients/new`) và từ "Chụp ảnh mới" (bước Bệnh nhân) dùng chung `nextPatientCode` và `codeOnlyPatient`: mã BN-xxx, không có ô nhập, không lưu họ tên, ngày sinh, số điện thoại, địa chỉ, không điền giá trị giả.
- Giao diện bác sĩ chỉ hiện mã, kể cả hồ sơ cũ có họ tên:
  - `patientTitle` trả về mã; bệnh nhân tự xem dùng `ownName` (vẫn thấy họ tên của mình).
  - Danh sách, thẻ hồ sơ, thanh ngữ cảnh, trang hồ sơ, chi tiết phiên, thiết bị, hộp xác nhận giao máy, "Bệnh nhân đang giữ máy" đều theo mã.
  - Với người xem là bác sĩ, `useLookups().account()` trả tài khoản bệnh nhân với tên là mã hồ sơ (dòng "Người tải", "Người ghi").
  - Trang hồ sơ cũ: bỏ dòng ngày sinh, giới, số điện thoại và nút "Chỉnh sửa hồ sơ" (màn này chỉ sửa các trường định danh). Nhật ký sửa hồ sơ hiện "đã sửa (thông tin định danh không hiển thị)" thay cho giá trị.
  - Ảnh đại diện chữ cái đầu đổi thành biểu tượng người.
- Tìm kiếm chỉ theo mã (bỏ tìm theo họ tên ở danh sách hồ sơ). So khớp bỏ khoảng trắng và dấu gạch: "BN001", "bn-001", "001" đều khớp.
- Hồ sơ cũ giữ nguyên mã và mọi liên kết; dữ liệu định danh vẫn lưu, không xóa. Luồng cấp mã kích hoạt và kích hoạt tài khoản bệnh nhân của master không đổi.
- Quyền vẫn kiểm theo tài khoản bác sĩ (danh sách lọc theo bác sĩ phụ trách; chi tiết của bác sĩ khác chỉ xem; kho kiểm `requireDoctor`).

### 3.3 Chụp ảnh vết thương
- Giữ hai luồng, cổng điều kiện chụp bắt buộc, kiểm chứng Phù hợp / Không phù hợp / Không có kết quả, `outline_rejected` khi không phù hợp, lưu một lần theo `captureId`.
- Thêm: ảnh bị xác định là mờ (độ nét `warn` sau phân tích) thì hiện "Ảnh bị mờ. Chụp lại ngay; ảnh này không được lưu", khóa Tiếp; Chụp lại bỏ ảnh ngay, không hỏi lại.
- Thêm: luồng B hiện ảnh lần trước của chính vết thương (ảnh mới nhất, không tính ảnh "Không sử dụng") ở bước Chụp.

### 3.4 Đánh giá vết thương
- Wizard 16 bước (8 revPWAT, 5 lâm sàng bổ sung, 3 kế hoạch), null cho "Chưa đủ thông tin để chấm", tổng /32 chỉ khi đủ 8 tiêu chí, biểu đồ PWAT theo từng vết.
- Màn Đánh giá: ô "Thêm đánh giá mới" (chọn hồ sơ và vết) và danh sách các lần đánh giá.
- Đánh giá cũ (trước danh mục và danh mục 01/12) đều mang nhãn "Danh mục cũ".
- Ghi chú biểu đồ: "Chưa đủ dữ liệu, không vẽ lên biểu đồ (không tính là 0): n đánh giá chưa đủ 8 tiêu chí".

### 3.5 Hồ sơ và hình ảnh
- Giữ của bản thuyết trình: album lưới hai cột, Xem ảnh, Chi tiết ảnh; nút Lọc, chip điều kiện, xóa lọc; kiểm chứng tách ba trạng thái.
- Thêm `aria-expanded` cho mục thu gọn (Disclosure) để trình đọc màn hình và kịch bản kiểm thử biết trạng thái mở.

## 4. Kiểm thử thực tế (05/12/2026, bản web, Playwright Chromium, camera giả)

Kiểm tra tĩnh: `tsc --noEmit` đạt, `expo lint` đạt (0 lỗi, 0 cảnh báo), `npm test` đạt (thêm ca cho `patientTitle`, `ownName`, `patientIdLine`, `matchesCode`).

Kịch bản mới `scripts/kiem-thu-quan-ly-theo-ma.cjs`: 31/31 đạt. Gồm: Trang chủ, menu, thanh dưới (M01 đến M04); tạo hồ sơ từ hai lối vào, mã không trùng, hồ sơ cũ giữ liên kết (M05 đến M08); rà 18 màn bác sĩ không còn họ tên, số điện thoại, nhãn trường định danh, kể cả nội dung trong mục thu gọn (M09); tìm theo mã (M10); quyền bác sĩ khác (M11); thu hồi, khử khuẩn, giao lại máy chỉ hiện mã (M12); một bệnh nhân hai vết thương, luồng B có ảnh lần trước, bấm lưu hai lần không trùng, ảnh và đánh giá không lẫn (M13 đến M15); ảnh mờ từ camera và từ thư viện (M16, M17); revPWAT đủ 8 (12/32), thiếu 1 (null, "Chưa đủ dữ liệu · 7/8 tiêu chí"), có tiêu chí 0 (8/32), mục bổ sung lưu riêng (M18 đến M21); biểu đồ theo từng vết (M22); đánh giá cũ "Danh mục cũ" (M23); lọc ảnh theo ba trạng thái kiểm chứng và xóa lọc (M24); chi tiết ảnh (M25); không lỗi JavaScript ở mọi phần.

Kịch bản có sẵn (lần chạy cuối trên bản dựng của commit này; cột master là mốc chạy trên master 2313af7 cùng ngày):

| Kịch bản | Nhánh này | master |
|---|---|---|
| kiem-thu-demo-dhyhn (A01 sửa theo trang chủ mới) | 39/39 | không có |
| kiem-thu-danh-gia-tung-buoc-album | 31/31 | không có |
| kiem-thu-bo-loc (nhãn ô tìm theo mã) | 20/20 | không có |
| kiem-thu-dashboard-cai-dat (D01, D03 đến D05, D07 sửa theo ô Thiết bị) | 17/17 | không có |
| kiem-thu-toi-uu-buoc-4-7 | 20/22, 2 bỏ qua (cần AR) | không có |
| kiem-thu-benh-nhan-logic (BN-18, BN-19 nhận nhãn "Buổi (n)") | 28/28 | 28/28 |
| kiem-thu-benh-nhan-giao-dien | 34/35 (GD-32) | 35/35 |
| kiem-thu-tb-5 (bệnh nhân) | 13/14 (TB5-04) | 13/14 (TB5-04) |
| kiem-thu-tb-6 (quản trị) | 21/21 | 21/21 |
| kiem-thu-n05 | 18/20 | 18/20 |
| kiem-thu-tb-7 (thiết bị) | 30 đạt, 1 ghi nhận BLOCKED máy thật | như nhánh |
| kiem-thu-gd-b-cn4 (thiết bị) | 21/21 | 21/21 |
| kiem-thu-quan-ly-ho-so (AR-03 kiểm mã thay họ tên, WD-07 không đòi khớp nguyên dòng) | 39/40 (AR-12) | 54/55 (AR-12) |
| kiem-thu-logic-chot | 21/25 | 25/25 |
| kiem-thu-giao-dien-bac-si | dừng ở ca đầu | 35/35 |

Màn đăng nhập và cỡ chữ 1,125 của bệnh nhân, quản trị được kiểm gián tiếp qua các bộ bệnh nhân, quản trị ở trên (cùng mốc master).

Ca lỗi theo chủ đích (kiểm thiết kế cũ đã được thay):
- `kiem-thu-logic-chot` LC-01 (trang chủ bản 25/11), LC-08 (tìm theo tên), LC-09 (thẻ có họ tên), LC-11 (trang hồ sơ có ngày sinh, giới, SĐT).
- `kiem-thu-benh-nhan-giao-dien` GD-32 (thanh dưới bác sĩ bản 30/11).
- `kiem-thu-giao-dien-bac-si` (giao diện bác sĩ 30/11) dừng ở ca đầu; đã lỗi như vậy từ bản thuyết trình.
- `kiem-thu-quan-ly-ho-so` phần A (sửa họ tên, ngày sinh, SĐT) bỏ qua vì nút đã bỏ; ghi ca PE-00.

Ca lỗi có sẵn trên master (không do thay đổi này): `kiem-thu-tb-5` TB5-04, `kiem-thu-n05` 2 ca, `kiem-thu-quan-ly-ho-so` AR-12.

## 5. Phần chỉ thử bằng camera giả, phần cần thử trên điện thoại

Chỉ thử trên web với camera giả (video y4m dựng từ ảnh tổng hợp): cổng điều kiện chụp, ảnh mờ, ảnh thư viện, nhận diện bằng bộ dò màu thử nghiệm. Ảnh mờ do video giả lọt qua cổng điều kiện và bị chặn ở bước Kết quả (ca M16).

Cần thử trên điện thoại: camera thật Android và iOS, AR và ước lượng diện tích (2 ca Bước 4-7 bỏ qua vì cần AR), ngưỡng độ nét trên ảnh thật, cỡ chữ 1,125 ở màn hẹp, cảm giác chạm, giao và thu hồi máy với máy thật qua USB.

## 6. Phần chưa đối chiếu được và điểm cần xác nhận

- Bản thuyết trình cuối chỉ có ở zip và bản vá 02/12 (đã khớp với nhau). Nếu máy trình bày có sửa sau 02/12 04:28 mà không lưu lại thì không đối chiếu được.
- Biểu đồ PWAT lấy một điểm mỗi ngày (lần đánh giá sau cùng trong ngày), theo bản thuyết trình. Nhiều lần đánh giá trong một ngày chỉ hiện lần cuối trên biểu đồ; danh sách vẫn đủ.
- Ảnh chưa có số đo bác sĩ mở Chi tiết ảnh ở chế độ đo (UX-11 của master); phần đánh giá liên quan hiện sau khi bấm Hủy.
- Nhãn thanh dưới "Hồ sơ bệnh nhân" xuống hai dòng ở khổ 320 đến 390 px.
- Màn sửa hồ sơ định danh (`/patient-edit/[id]`) vẫn còn tuyến nhưng không còn lối vào từ giao diện bác sĩ.
- Danh mục đánh giá và bản dịch revPWAT vẫn là đề xuất, chưa được ĐH Y xác nhận.
