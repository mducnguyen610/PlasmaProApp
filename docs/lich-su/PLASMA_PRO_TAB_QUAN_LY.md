# Tab "Quản lý" hồ sơ bệnh nhân (bác sĩ), 09/12/2026

Nhánh `feat/tab-quan-ly-ho-so` tách từ `feat/ho-so-luot-kham` (PR 86, d93690c) vì cả hai cùng sửa `src/app/patients/[id].tsx`. Master lúc kiểm tra: 7f2d395.

## Đã làm

1. **Ba hàng ngay dưới thanh tab**, theo thứ tự, mặc định thu gọn, chạm để mở, chạm lại để thu gọn (dùng `Disclosure` sẵn có, đường phân cách `Divider`):
   - **Thiết bị** (biểu tượng phích cắm `plug-zap`): "1 thiết bị liên kết" hoặc "Chưa liên kết thiết bị". Mở ra: mã máy, kết nối, máy báo lỗi, Lịch sử điều trị; nút Giao hoặc Thu hồi chỉ cho bác sĩ phụ trách và hồ sơ chưa lưu trữ (quy tắc giao máy giữ nguyên).
   - **Tài khoản liên kết** (biểu tượng người): "Đã liên kết tài khoản bệnh nhân", "Đã cấp mã, chờ bệnh nhân kích hoạt", "Tài khoản chưa kích hoạt" hoặc "Chưa liên kết tài khoản". Mở ra: tên đăng nhập, trạng thái, cấp mã kích hoạt (chỉ bác sĩ phụ trách), đồng ý dùng dữ liệu.
   - **Lưu trữ hồ sơ** (biểu tượng hộp): "Hồ sơ đang theo dõi" hoặc "Đã lưu trữ ngày ...". Chạm hàng chỉ mở chi tiết; lưu trữ hoặc khôi phục vẫn qua nút riêng và hộp xác nhận hiện có (`ArchiveSheet`, `ReasonSheet`). Trong chi tiết còn có bác sĩ phụ trách, ngày tạo, định danh, lịch sử theo dõi và lưu trữ, lịch sử sửa hồ sơ (trước đây ở mục "Thông tin hồ sơ").
2. **Bỏ báo cáo khỏi hồ sơ bệnh nhân**: nhóm "Báo cáo cần xử lý", dòng "Không có báo cáo...", nhóm "Báo cáo đã xử lý", dải "n báo cáo cần xử lý" ở đầu các tab (người dùng yêu cầu bỏ lúc 12:52 ngày 09/12/2026) và phần "n báo cáo" trong chip "Cần xem" (giữ phần ghi chú).
3. **Thông báo có nhóm "Báo cáo bất thường"** (báo cáo chưa xử lý của hồ sơ mình phụ trách, mới trước, tính cả hồ sơ đã lưu trữ). Mỗi dòng: tên báo cáo, mã BN, vết (vị trí, mã) hoặc mã máy, thời điểm. Chạm mở màn mới `/reports/[id]`: nội dung, mức đau, trạng thái, nút "Đánh dấu đã xử lý" (chỉ bác sĩ phụ trách), lối vào hồ sơ BN, vết, thiết bị liên quan, và các báo cáo khác của cùng hồ sơ (kể cả đã xử lý). Quyền xem theo `reportsVisibleTo`.
4. Hàm thuần `src/lib/reportView.ts` (`reportTitle`, `openReportsFor`), `doctorTasks` thêm `reports` (chuông Trang chủ đếm cả báo cáo).

## Kiểm thử (web, Playwright Chromium, 390 x 844)

- `scripts/kiem-thu-tab-quan-ly.cjs`: 31/31 (A: BN003 có máy, tài khoản; B: BN004 chưa liên kết; C: Thông báo mở đúng báo cáo; D: bác sĩ khác chỉ xem). Dữ liệu `scripts/du-lieu-tab-quan-ly.cjs`.
- Hồi quy: `kiem-thu-ho-so-luot-kham.cjs` 37/37; `kiem-thu-chinh-ui-ba-nhom.cjs` 63/63 (K1-13, K1-14 sửa theo hành vi mới).
- `npm test` (thêm `reportView.test.ts`), `npx tsc --noEmit`, `npx expo lint`: đạt.

## Chưa xác minh

- Giả lập Android/iOS, máy thật.
- Thông báo đẩy của hệ điều hành: "thông báo giả lập" trong kiểm thử là dòng trong màn Thông báo của ứng dụng; chưa có thông báo đẩy về báo cáo.
- Kịch bản cũ còn kiểm hành vi cũ (sẽ lỗi có chủ đích): `kiem-thu-ho-so-vet-phac-do.cjs` HS-06, các kịch bản trước PR 85 mở `?the=quan-ly`.

## Chờ duyệt

- Thông tin hồ sơ (bác sĩ phụ trách, ngày tạo, nhật ký) chuyển vào hàng Lưu trữ hồ sơ; đồng ý dùng dữ liệu vào hàng Tài khoản liên kết.
- "Theo dõi gần đây" (ghi chú sau buổi cần chú ý, phiên chưa gắn vết) vẫn ở tab Quản lý, dưới ba hàng, chỉ hiện khi có.
- Tên báo cáo dựng từ dữ liệu ("Bệnh nhân báo đau nhiều (7/10)"), không viết "đau tăng" vì báo cáo không lưu mức đau trước đó.
- Báo cáo đã xử lý chỉ xem được từ màn một báo cáo khác của cùng hồ sơ (hoặc màn thiết bị với sự cố máy).
- Tiêu đề "Hồ sơ BN003" như ảnh mẫu chưa làm (giữ "Hồ sơ bệnh nhân" và khối định danh).

## Ảnh

`docs/tab-quan-ly/so-sanh/`: 01 BN003, 02 cuộn, 03 BN004, 04 Thông báo, 05 tab Vết thương (trước/sau), 06 mở rộng một mục, 07 Thông báo mở báo cáo.
