# Màn "Đang điều trị" của bệnh nhân (14/12/2026)

Nhánh `ui/benh-nhan-dang-dieu-tri` từ master 281f9d1, theo ảnh minh họa Plasma Pro người dùng gửi.

## Màn đã xác định

Luồng bệnh nhân: Thiết bị (N07) hoặc Kết nối thiết bị (T01) → Nạp phác đồ vào máy → Theo dõi phiên điều trị → `/session-monitor` (T02).
Màn này chỉ mở cho vai trò Bệnh nhân (vai trò khác nhận NoAccess từ Giai đoạn B, AU-03), nên bố cục mới không chạm giao diện Bác sĩ và Quản trị viên.
Bố cục mới chỉ dùng khi bản tin trạng thái cuối của máy là `running` (kể cả khi bản tin đã cũ hoặc vừa mất kết nối). Chưa bắt đầu, máy báo xong, đã dừng hoặc lỗi: giữ nguyên bố cục cũ.

## Bố cục (trên xuống)

| Khối | Nguồn dữ liệu |
|---|---|
| Đầu màn: nút quay lại, phích cắm, "Plasma Pro", `vị trí · mã vết` | vết thương của phiên (`woundId` trên đường dẫn) |
| Vòng tròn xanh có quầng sáng, "Còn lại", đồng hồ `MM:SS`, cung tiến độ từ 12 giờ | `remaining_s` trong bản tin STA của máy; tổng = thời lượng đợt (dự phòng: số giây còn lại lớn nhất đã thấy) |
| Dòng trạng thái có chấm màu | `liveSessionView` (src/lib/liveSessionView.ts) |
| Thẻ ba cột Chế độ, Mức, Thời lượng (chỉ đọc) | thông số đợt đã nạp (`coursePlan`, như thẻ "Thiết bị và liệu trình" cũ) |
| Nút "Dừng phiên" navy, biểu tượng vuông, ở chân màn cố định | gọi đúng `requestStop` cũ |

Vòng tròn đo chỗ trống thật (đầu màn, chân màn, phần dưới vòng) rồi co lại, tối thiểu 140, tối đa 380, để nút dừng luôn thấy và thân màn không phải cuộn.

## Trạng thái

Thứ tự ưu tiên dòng trạng thái: Mất kết nối với máy > Chưa nhận trạng thái từ máy N giây > Đang yêu cầu dừng > Chưa nhận xác nhận dừng (quá 5 giây) > Đang điều trị.

- Bấm "Dừng phiên": ghi mốc bấm, gửi lệnh dừng như cũ; nút khóa, có vòng quay, ghi "Đang yêu cầu dừng". Không đổi sang "đã dừng" cho tới khi máy gửi bản tin kết thúc sau mốc bấm (`stopRequestView`, không đổi). Đồng hồ về 00:00 không đổi trạng thái.
- Quá 5 giây chưa xác nhận: giữ cảnh báo cũ "Chưa nhận xác nhận dừng từ máy sau N giây…".
- Mất kết nối hoặc quá 5 giây không có bản tin: đồng hồ "--:--", ghi giá trị nhận lần cuối, giữ cảnh báo "không gửi được yêu cầu dừng" và nút Kết nối.
- Mở lại app: đồng hồ lấy từ bản tin mới nhất của máy; AppState `active` tính lại độ cũ ngay (không đổi).
- Hỏi lại khi rời màn, ghi phiên, ghi "Chưa đủ dữ liệu": giữ nguyên.

Không đổi: giao thức firmware, `src/lib/device/`, logic điều khiển, giao diện Bác sĩ và Quản trị viên.

## Tệp

- Mới: `src/components/LiveSession.tsx`, `src/lib/liveSessionView.ts` (+ `.test.ts`), `scripts/chup-anh/chup-dang-dieu-tri.cjs`.
- Sửa: `src/app/session-monitor.tsx`, `src/theme.ts` (bảng màu `orb`), `src/theme.contrast.test.ts`, `package.json` (script test), kịch bản `kiem-thu-tb-7`, `kiem-thu-9b`, `kiem-thu-9c-bcd`, `kiem-thu-tb-8` đổi nhãn nút.

## Kiểm tra

Nền tảng: web (Chromium headless, react-native-web, bản `expo export -p web --clear`), 390 × 844 và 375 × 667, 360 × 640, 320 × 568; thiết bị giả lập. Chưa chạy Android, iOS, máy thật.

- `npx tsc --noEmit`, `npx expo lint`, `npm test`: đạt (thêm liveSessionView.test 9 nhóm, kiểm tương phản chữ trắng trên vòng).
- `scripts/chup-anh/chup-dang-dieu-tri.cjs`: 13/13 (đang chạy, mở lại sau 20 giây ở nền, yêu cầu dừng, không xác nhận dừng, mất kết nối, hết giờ, nút dừng không cần cuộn ở 4 khổ).
- Hồi quy, so với master 281f9d1: Stage 7 (`kiem-thu-tb-7`) 30/30 cả hai; `kiem-thu-9b` 15/18 cả hai, cùng 3 lỗi có sẵn; `kiem-thu-9c-bcd` 18/19 cả hai (9C-C-01 lỗi sẵn, dừng ở cùng chỗ); `kiem-thu-benh-nhan-giao-dien` 33/35, `kiem-thu-benh-nhan-logic` 26/28, `kiem-thu-p0`, `kiem-thu-dot-8`: như master; `kiem-thu-tb-8` dừng ở bước đăng ký trên cả hai bản (lỗi thời).
- Trạng thái chờ xác nhận: giả lập trả "stopped" ngay khi nhận lệnh; kịch bản chụp làm chậm bản tin đó trong trình duyệt kiểm thử (không sửa mã ứng dụng) để thấy "Đang yêu cầu dừng".

## Ảnh

`docs/benh-nhan-dang-dieu-tri/so-sanh/` (trước, sau cùng mốc 02:18 và 01:56), `05-chua-nhan-xac-nhan-dung.png`, `01b-man-thap-360x640.png`.
