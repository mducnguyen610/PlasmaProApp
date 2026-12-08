# Hồ sơ diễn tiến, chụp đúng vết, phiếu nháp, kết thúc theo dõi, sự cố (08/12/2026)

Nhánh `feat/ho-so-dien-tien-nhap-phieu`, gốc master `427162e`. Chưa merge; chờ chủ dự án duyệt.

Luồng bác sĩ sau thay đổi: mở hồ sơ → chọn đúng vết (thẻ vết có dải ảnh) → ô "+" mở camera của đúng vết → Kết quả → Phân loại (trọn khung, vượt khung, đã đóng, bỏ qua đo) → Đánh dấu (hướng đầu, hai đường đo, dài rộng nhập tay) → Kiểm chứng → Đánh giá → Xem lại (ảnh gốc, ảnh có viền) → lưu và quay về đúng hồ sơ; hoặc lưu phiếu nháp rồi hoàn tất sau.

## 1. Cách ứng dụng phân biệt các đối tượng

| Đối tượng | Nơi lưu | Ghi chú |
|---|---|---|
| Bệnh nhân | `AppData.patients` | Bác sĩ chỉ thấy mã BN-xxx (quyết định 05/12/2026). |
| Vết thương | `AppData.wounds` (`patientId`) | Trạng thái `active / follow_up / awaiting_closure / paused / closed`. |
| Lần khám | **Suy ra**, không có bảng riêng (`src/lib/visits.ts`) | Khóa nhóm: `visitId` của ảnh hoặc phiếu; không có thì `visitId` của phiếu gắn ảnh; không có thì ngày chụp. Ảnh, phiếu mới từ nhánh này luôn mang `visitId`; ảnh chụp thêm cùng ngày vào lần khám đang mở của ngày đó (`openVisitId`). Hồ sơ cũ không có `visitId` vẫn đọc được (nhóm theo ngày). |
| Phiên chiếu | `AppData.sessions` | Không đổi. |
| Ảnh bệnh nhân gửi | `WoundImage.source = 'patient'` | Không tạo lần khám, không vào so sánh diện tích. Trạng thái gửi ở `WoundImage.send`. |

Ngày khám và số đo xác nhận: ngày của lần khám = ngày chụp hoặc ngày phiếu sớm nhất trong nhóm; diện tích xác nhận = `areaCm2` của ảnh đã gán nhãn (`status = 'labeled'`) trong nhóm, không có thì `areaCm2` bác sĩ ghi ở phiếu. Số AI/AR không bao giờ được dùng.

Quyền ghi: `requireDoctor` và `canManagePatient` ở `store.tsx`; các hàm thuần mới (`evaluationDraft.ts`, `tracking.ts`) tự kiểm lại người thao tác, hồ sơ lưu trữ, vết đã kết thúc.

## 2. Nguồn dữ liệu cho từng mục hồ sơ

| Mục | Nguồn |
|---|---|
| Số lần khám | `visitSummary(woundVisits(...)).count` |
| Chưa đo | số lần khám không có diện tích xác nhận (nhiều ảnh cùng lần chỉ tính một) |
| So với lần trước | diện tích xác nhận lần mới nhất so với **đúng lần liền trước**, `(cur − base)/base × 100` |
| So với lần đầu | so với lần khám đầu tiên |
| "Chưa đủ dữ liệu" | thiếu một trong hai số, hoặc số gốc bằng 0, chỉ ở dòng bị ảnh hưởng |
| Dải ảnh | ảnh của vết, cũ đến mới; dưới ô là ngày và diện tích xác nhận của lần khám đó |
| Ô "Phiếu nháp" | `AppData.evaluationDrafts` của chính bác sĩ cho vết |
| Khám gần nhất (danh sách) | `lastVisitDate` trên các vết xem được; sửa thông tin, thêm ảnh bệnh nhân, lưu nháp không đổi giá trị này |
| Kết thúc theo dõi, lưu trữ | `Wound.status`, `Patient.archivedAt/archivedBy/archiveReason/archiveEffectiveDate`, lịch sử `AppData.trackingEvents` (người, giờ, lý do, trạng thái trước, `undoOf`) |
| Hướng đầu, đường đo | `WoundImage.head` (0..359° theo ảnh gốc), `WoundImage.lines` (tọa độ 0..1 theo ảnh gốc), `WoundImage.dims` (cm nhập tay) |
| Phân loại khung | `WoundImage.frameFit`; `beyond` thêm điều kiện chặn xuất "Vết vượt khung ảnh" |
| Trạng thái gửi | `WoundImage.send.state`: `saved_local / sending / failed / sent` |

## 3. Kết quả nghiệm thu (web tĩnh, Chromium, camera giả y4m)

`node scripts/kiem-thu-ho-so-dien-tien.cjs <baseURL> <thư mục kết quả> <thư mục media>`: **44/44 đạt**.

| Tình huống | Kết quả |
|---|---|
| F1 | 10, 8, 6 cm²: 3 lần khám, giảm 25%, giảm 40%. Lần giữa chưa đo: dòng lần trước "Chưa đủ dữ liệu", dòng lần đầu vẫn giảm 40%. Thêm ảnh vào lần 3: vẫn 3 lần. Đạt. |
| F2 | Ô "+" của VT02 mở đúng `woundId`; chụp lại xóa ảnh và đánh dấu; hướng đầu chạm, xoay; kéo hai đường, Áp dụng; lưu hai lần ra một ảnh, chỉ ở VT02, quay về hồ sơ, dải ảnh cập nhật; mở lại và xoay ngang vẫn khớp; vượt khung ẩn số AI/AR, cùng lần khám; vết đã đóng bỏ bước đo, không ghi 0, không đổi trạng thái; không hiệu chuẩn hiện câu "Chưa có thước tham chiếu – chỉ nhập số đo thủ công". Đạt. |
| F3 | Điền sẵn từ phiếu trước (ghi "Từ lần khám ngày …"), sửa một trường, lưu nháp, đóng và mở lại, giá trị còn; trước khi hoàn tất số lần khám và lần khám gần nhất không đổi; bấm Hoàn tất hai lần ra một phiếu. Đạt. |
| F4 | Kết thúc VT02 rồi Hoàn tác; kết thúc lại; lưu trữ BN003 (VT01 tạm dừng, VT02 kết thúc) với lý do, ngày hiệu lực, ô xác nhận; tải lại, khôi phục: từng vết giữ trạng thái, máy không giao lại; lịch sử đủ; bác sĩ khác chỉ xem. Đạt. |
| F5 | Sắp "Khám gần đây nhất" và "Lâu chưa khám", hồ sơ chưa khám ở cuối "Chưa có lần khám"; sửa thông tin không đổi thứ tự. Đạt. |
| F6 | Pin 15%, bộ nhớ 150 MB có cảnh báo, không chặn; web không đọc được thì không cảnh báo; từ chối quyền camera có "Mở cài đặt"; AI không có viền vẫn đi tiếp; gửi ảnh mất mạng "Gửi thất bại", Gửi lại thành "Đã gửi" không trùng ảnh; không có máy chủ thì "Đã lưu trên máy". Đạt. |

Hồi quy trên bản sau: mẫu theo khoa 28/28, quản lý theo mã 31/31, bốn ưu tiên 23/23, đánh giá từng bước và album 31/31 (các kịch bản cũ được thêm bước đi qua Phân loại, Đánh dấu và đổi tên nút "Lưu đánh giá" thành "Hoàn tất"). `npx tsc --noEmit`, `npx expo lint` (0 lỗi, 0 cảnh báo), `npm test` đạt.

## 4. Chỗ khác với logic bác sĩ đã chốt, quyết định cần duyệt

1. Lưu trữ khi còn phác đồ: logic chốt H12 chỉ chặn khi bệnh nhân đang giữ máy; yêu cầu v2 BS-73 chặn cả khi còn phác đồ. Nhánh theo H12, liệt kê phác đồ còn mở trong hộp lưu trữ, không tự tạm dừng.
2. Danh mục lý do kết thúc, lưu trữ: repo chưa có danh mục chốt. Lý do nhập tự do, có gợi ý ghi rõ "chờ duyệt".
3. Trường được điền sẵn: chỉ nguồn thông tin triệu chứng, hướng theo dõi, hiển thị cho bệnh nhân. Điểm revPWAT, dịch tiết, nhiễm trùng, đau, tiến triển, ngày tái đánh giá luôn của lần này. Danh sách chờ nhóm chuyên môn duyệt.
4. Kết thúc theo dõi bị chặn khi vết còn phác đồ đang mở (kết thúc phác đồ trước).
5. "Vết đã đóng" ở bước Phân loại không đổi trạng thái vết; kết thúc theo dõi là thao tác riêng.
6. Lần khám suy ra, không thêm bảng; khi có máy chủ nên tách thành thực thể riêng (đề xuất database).
7. Ngưỡng pin 20%, bộ nhớ 200 MB lấy theo tài liệu tham chiếu, đặt ở `DEVICE_THRESHOLDS`.
8. Sắp "theo tên" = theo mã hồ sơ, vì bác sĩ chỉ thấy mã (quyết định 05/12/2026).
9. Thêm phụ thuộc `expo-battery ~58.0.4` (cần dựng lại bản phát triển, không chạy trong Expo Go cũ).

## 5. Chưa kiểm chứng trên thiết bị thật

Camera, quyền camera và nút "Mở cài đặt" trên Android, iOS; đọc pin (`expo-battery`) và dung lượng (`expo-file-system`); kéo đầu mút bằng cảm ứng; khởi động lại ứng dụng thật (web dùng tải lại trang); AR và hiệu chuẩn (chưa có hồ sơ hiệu chuẩn hợp lệ nên luôn nhập tay); gửi ảnh qua mạng (chưa có máy chủ, chỉ giả lập bằng `plasmapro.test.sendMode`); USB/UART không đổi mã nhưng chưa chạy lại với máy thật.

Móc kiểm thử web mới: `plasmapro.test.device` = `{"battery":0.15,"charging":false,"freeMB":150}`, `plasmapro.test.sendMode` = `offline | server | ok`.
