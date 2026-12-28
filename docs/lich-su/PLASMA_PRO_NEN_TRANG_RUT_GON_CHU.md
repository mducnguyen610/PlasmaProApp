# Nền trắng, bóng thẻ nhẹ và rút gọn chữ toàn ứng dụng (10/12/2026)

Nhánh `ui/nen-trang-rut-gon-chu` từ master `afde369`. Mẫu nghiệm thu: thẻ "Diễn biến diện tích".

## 1. Phạm vi rà soát

- Danh sách màn lấy từ 72 route trong `src/app`. Kịch bản `scripts/chup-anh/chup-nen-trang.cjs` mở 70 màn của bốn nhóm (bác sĩ 46, bệnh nhân 13, quản trị 10, dùng chung 5), chụp màn đầu và sau khi cuộn (138 ảnh), ghi lại toàn bộ chữ hiển thị để rà từng dòng.
- Màn chỉ mở được giữa luồng (các bước chụp và gán nhãn `guided-capture`, `capture`, bản ghi lịch sử `ban-ghi`, `wound-cause`, `onboarding`) rà theo mã nguồn và qua kịch bản hồi quy web có camera giả.
- Rà cả nội dung trong hộp thoại, bảng trượt, thẻ mở rộng (Disclosure) và component dùng chung.

## 2. Nền trắng và bóng thẻ

- `C.bg` từ `#F5F8FB` thành `#FFFFFF`; thêm `C.hairline` (`#E8EDF3`) và kiểu `raised` (viền 1 px rất nhạt cộng bóng nhẹ: navy 9%, bán kính 12, lệch 3).
- `Card`: thẻ bao ngoài luôn có `raised`; thẻ nằm trong thẻ khác (nhận biết qua context) phẳng, chỉ viền mảnh, không đổ bóng.
- Khối tự vẽ đóng vai thẻ ngoài nhận cùng kiểu: ô Trang chủ (`HomeShell`), lựa chọn ở Chụp ảnh mới, mẫu của khoa (`DeptTemplate`), thẻ Phác đồ hiện tại (`PlanSummary`).
- Giữ nguyên: thanh nhận diện navy, thanh tab, trạng thái tab đang chọn, viền ô nhập, màu cảnh báo, nền đen của camera và vùng xem ảnh. Kiểm thử tương phản (`theme.contrast.test.ts`) vẫn đạt với nền trắng.

## 3. Thẻ "Diễn biến diện tích"

- Tiêu đề "Diễn biến diện tích (cm²)", dòng dưới "Đã đo X trong Y lần khám" (`areaTrend` trong `lib/visits.ts`, mỗi lượt tính một lần).
- So sánh chỉ hiện khi hai lượt tương ứng đều có số đo; lần trước cũng là lần đầu thì chỉ một dòng. Không còn dòng "Chưa đủ dữ liệu".
- Biểu đồ: "Chưa đo" trên đầu vạch đứt; khi mọi điểm đều ghi số thì bỏ lưới và thang dọc; trục ngang ghi mã lượt và ngày. Bỏ dòng hướng dẫn chạm; chạm điểm vẫn mở ảnh hoặc phiếu nguồn, chạm "Chưa đo" vẫn mở lượt khám (nhãn trợ năng giữ nguyên).

## 4. Rút gọn chữ (bỏ, gộp, giữ)

| Nhóm | Thay đổi chính |
|---|---|
| Hồ sơ, ảnh, lịch sử | Bỏ dòng phụ ở thanh tiêu đề khi thanh ngữ cảnh (mã BN, mã vết, vị trí) đã có ngay dưới (8 màn). Điều kiện xuất ở chi tiết ảnh không lặp lý do trùng nhãn trạng thái. Ô nhập diện tích bỏ câu nhắc lại tiêu đề. So sánh trước/sau gộp còn "Cách nhau n ngày". |
| Chụp, đánh dấu, gán nhãn | Bỏ ví dụ, câu "Hoàn tất bước này để sang bước sau", lý do "Chưa có thay đổi để lưu". Rút gọn hướng dẫn vùng mô, cảnh báo nhầm vị trí, câu lưu lần chụp. Giữ: lý do chụp lại, thông báo ảnh sắp bị thay, trạng thái xác nhận nhãn, ảnh một phần. |
| Đánh giá, phác đồ, lịch | Thẻ phác đồ trong tab Phác đồ không lặp trạng thái và nút "Xem phác đồ" đã có ở thẻ Phác đồ hiện tại. Màn Đợt điều trị (bác sĩ) không lặp số buổi và buổi kế tiếp đã có ở bảng số. Giữ thông số phác đồ, lời dặn bác sĩ, buổi kế tiếp của bệnh nhân. |
| Thiết bị, đồng bộ, quản trị | Danh sách máy gộp "Đang giao cho bệnh nhân" và "Bệnh nhân đang giữ máy" thành "Đang giữ: BNxxx". Màn Dữ liệu bỏ đoạn điều kiện lặp với khung ghi chú bên dưới. Giữ máy lỗi, thời điểm, việc cần làm. |
| Biểu mẫu, hộp thoại, cài đặt | Bỏ "Đăng nhập để tiếp tục...", lý do khóa nút đăng nhập khi chưa nhập, "Mọi thao tác ở đây đều hỏi xác nhận". Sơ đồ cơ thể dùng "bệnh nhân" thay "người bệnh". Giữ quy tắc nhập, lỗi cụ thể, hệ quả lưu mẫu. |

Không ẩn hàng loạt chữ phụ, không cắt chữ bằng "…", không giảm cỡ chữ; nhãn trợ năng và hành vi nút giữ nguyên.

## 5. Kiểm thử (web, Chromium 390 × 844)

- `npm test` đạt (thêm 6 trường hợp `areaTrend`), `tsc --noEmit` đạt, `expo lint` không lỗi.
- Hồi quy web trên bản dựng nhánh: vùng mô 54/54, hồ sơ lượt khám 37/37, tab Quản lý 31/31, chỉnh UI ba nhóm 56 bước đạt như master (K1-10 cập nhật theo chữ mới; kịch bản dừng ở cùng bước "Chụp ảnh" như trên master). `kiem-thu-ho-so-vet-phac-do` lỗi giống hệt trên master (bố cục cũ từ PR 87), không do nhánh này.
- Trạng thái trống và thiếu dữ liệu: vết chưa đo lượt nào ("Đã đo 0 trong 1 lần khám"), vết có lượt cuối chưa đo (không hiện so sánh), danh sách phiếu trống, mẫu khoa trống.
- Chưa chạy Android/iOS (giả lập hoặc máy thật): bóng `elevation` trên Android và `shadow*` trên iOS chưa xác minh bằng mắt.
