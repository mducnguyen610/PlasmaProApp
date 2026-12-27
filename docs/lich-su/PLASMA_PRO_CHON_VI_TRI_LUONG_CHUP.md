# Chọn vị trí vết thương trước khi chụp và luồng chụp, đánh dấu, gán nhãn của bác sĩ

Ngày 15/12/2026. Nhánh `feat/chon-vi-tri-truoc-khi-chup` từ master `bdaa434`, đã gộp master `63e17c5` (sau PR 98, có bước Hiệu chuẩn). Ảnh TRƯỚC chụp trên master `63e17c5`. Ảnh so sánh ở `docs/lich-su/chon-vi-tri-luong-chup/` (cỡ 390×844, thu nhỏ 50%); bộ đủ 3 cỡ 360×800, 390×844, 430×932 nằm ở thư mục tài liệu dự án `datn/chon-vi-tri-truoc-khi-chup/`.

## 1. Luồng trước và sau

![Sơ đồ luồng](chon-vi-tri-luong-chup/so-do-luong.png)

Trước (master):
- Chụp ảnh mới mở màn chọn luồng (vết mới hoặc vết đang theo dõi).
- Luồng A chụp trước, sau đó mới chọn bệnh nhân và vị trí trên sơ đồ cơ thể, chọn nguyên nhân. Luồng A nền trắng.
- "Chỉ lưu ảnh" quay thẳng về hồ sơ vết.

Sau:
- Luồng A: Chụp ảnh mới → Chọn bệnh nhân → Thêm vết thương mới → Bước 1/2 Chọn vùng cơ thể → Bước 2/2 Vị trí cụ thể và bên → Xác nhận → (nếu trùng vị trí: bảng chọn) → camera → Kiểm tra ảnh → Hiệu chuẩn (tem) → Chọn vết → Hướng đầu → Đường viền, đo → Gán vùng mô → Kiểm chứng → Xem lại → Lưu và đánh giá hoặc Chỉ lưu ảnh.
- Luồng B: Chụp ảnh mới → Chọn bệnh nhân → Chọn vết đang theo dõi → camera → các bước như luồng A. Không chọn lại vị trí.
- Hai luồng dùng chung buồng chụp nền tối #121417 và cùng các bước gán nhãn.

## 2. Màn đã đổi

| Màn | Thay đổi |
|---|---|
| Chụp ảnh mới (`/capture`) | Bỏ màn chọn luồng; chọn bệnh nhân, rồi chọn vết đang theo dõi hoặc "Thêm vết thương mới". `/new-capture` chuyển hướng về đây. |
| Vị trí vết thương (`/wound-new/[patientId]`) | Viết lại: Bước 1/2 lưới 9 vùng, chạm là sang Bước 2/2; vị trí cụ thể, bên cơ thể, tên tổng hợp, nút Xác nhận cố định ở chân màn. Bỏ sơ đồ cơ thể. |
| Bảng "Đã có vết thương tại vị trí này" | Mới: ảnh, mã vết, ngày ghi nhận gần nhất; Tiếp tục theo dõi / Tạo vết thương mới / Quay lại. Không chặn, không gộp. |
| Buồng chụp (`/guided-capture`) | Luồng A không còn bước Bệnh nhân, Vết thương; khối nhận diện hai dòng (vị trí; BNxxx · VTxx); câu nhắc theo yêu cầu; nút "Lưu và đánh giá"; màn "Đã lưu ảnh" sau "Chỉ lưu ảnh". Chỉnh nhãn ảnh đã có thêm dòng nguồn ảnh. |
| Sửa thông tin vết (`/wound-edit/[id]`) | Dùng cùng lưới vùng và danh sách vị trí; mở đúng vị trí cũ, kể cả vết tạo từ sơ đồ cơ thể. |
| Hồ sơ bệnh nhân | Thêm nút "Chụp ảnh" cạnh "Thêm vết thương". |
| Trang chủ bác sĩ | "Chụp ảnh mới" mở thẳng màn chọn bệnh nhân. |

## 3. Thành phần dùng lại và mới

Dùng lại: `Sheet`, `Card`, `Field`, `Button`, `WoundPhoto`, `StepPrompt`, `CaptureCamera`, `TissueRegionEditor` (không sửa), `saveCaptureRecord`/`applyCaptureRecord`, `captureSteps`, theme `stage`.

Mới: `src/lib/woundSites.ts` (cấu trúc dữ liệu vùng → vị trí → quy tắc bên, dùng chung cho mọi màn), `src/components/WoundSitePicker.tsx` (SiteProgress, AreaGrid, SitePanel, DuplicateSheet), `Header.onBack`. Bỏ `BodyLocationPicker.tsx`.

## 4. Danh mục vị trí

- 9 nhóm hiển thị: Đầu và cổ, Ngực và bụng, Lưng, Mông và vùng cùng cụt, Chi trên, Chi dưới, Bàn tay, Bàn chân, Khác.
- Giữ nguyên 24 mã vị trí cũ; thêm 15 mã (vd. mu bàn tay, lòng bàn tay, kẽ ngón tay, mu bàn chân, lòng bàn chân, bờ trong, bờ ngoài, kẽ ngón chân, bả vai, thắt lưng, ụ ngồi, mục "Khác" theo nhóm). Mã chỉ thêm, không đổi, không xóa.
- Không trùng: Bàn tay chỉ nằm ở nhóm Bàn tay, Bàn chân chỉ nằm ở nhóm Bàn chân (kiểm bằng WS-03).
- Quy tắc bên: trái/phải (chi), trái/phải/đường giữa (thân), chỉ đường giữa (vùng cùng cụt, không hỏi bên), "Không phân bên" cho mục Khác. Không chọn sẵn bên.
- Danh mục là mẫu minh họa theo yêu cầu, chưa được phê duyệt lâm sàng.

## 5. Bảo toàn dữ liệu

- Xác nhận vị trí không tạo bản ghi; vị trí đi theo tham số vào buồng chụp. Vết thương, ảnh, lần khám chỉ được tạo trong một lần ghi khi lưu (khóa theo mã lần chụp, bấm lưu hai lần vẫn một vết, một ảnh).
- Hủy ở bất kỳ bước nào trước khi lưu không tạo vết, ảnh, lần khám.
- Vết mới vào lần khám đang mở trong ngày nếu có; không tự đóng lần khám.
- Chụp lại giữ ảnh cũ (chuyển Không sử dụng) cho tới khi ảnh mới được lưu.
- Dữ liệu cũ: mã `LocationCode` cũ (kể cả từ sơ đồ cơ thể) vẫn đọc, hiển thị và sửa được; trường `area` mới là tùy chọn.
- Tọa độ nhãn vẫn theo không gian ảnh gốc; không đổi logic đánh giá 6 bước (PR 95, 97).
- Nguyên nhân vết không còn hỏi trong luồng chụp; vết mới lưu không có nguyên nhân, bổ sung ở hồ sơ vết.

## 6. Kiểm thử

- `npx tsc --noEmit`: đạt. `npx expo lint`: 0 lỗi, 0 cảnh báo. `npm test`: đạt (woundSites 7/7 mới; captureRecord thêm REC-VT; captureSteps CS-04, clinicalCatalog CAT-02 cập nhật).
- Web (Playwright, bản xuất tĩnh, camera giả): `scripts/kiem-thu-chon-vi-tri.cjs` 39/39, phủ kịch bản 01..21 trừ các mục ghi ở mục 7.
- Hồi quy so với master `63e17c5` (sau PR 98), cùng máy, mỗi bên chạy kịch bản của chính mình:

| Kịch bản | master 63e17c5 | nhánh |
|---|---|---|
| hiệu chuẩn tem (PR 98) | 46/46 | 46/46 |
| giao diện bác sĩ tổng thể (PR 98) | 35/35 | 35/35 |
| nền tối buồng chụp | 47/47 | 47/47 |
| đánh giá 6 bước | 42/42 | 42/42 |
| vùng mô | 54/54 | 54/54 |
| lượt khám | 37/37 | 37/37 |
| tab Quản lý | 31/31 | 31/31 |
| hướng dẫn đánh dấu | 47/48 | 47/48 (H1-07 lỗi cả master) |
| tối ưu đánh giá | 37/37 | 37/37 |
| chỉnh UI ba nhóm | 52/63 | 52/63 (K4 chưa viết lại từ PR 95) |

Các kịch bản cũ được cập nhật chỉ ở câu chữ, nhãn nút và hành vi đã đổi có chủ đích (câu nhắc, "Lưu và đánh giá", màn "Đã lưu ảnh", khối nhận diện, luồng A nền tối).

## 7. Chưa kiểm được

- Chưa chạy trên giả lập, máy Android thật: camera thật, AR, nút lùi phần cứng (kịch bản 22).
- Lỗi lưu và thử lại (20) chỉ qua nhánh `saveFailed` sẵn có, chưa giả lập mất kết nối.
- Kịch bản 14, 16 dựa trên bộ hồi quy vùng mô và đánh giá 6 bước.

## 8. Cần chủ dự án xác nhận

1. Danh mục vị trí (nhóm, tên, thứ tự, quy tắc bên) là mẫu, cần người có chuyên môn duyệt.
2. Bỏ hỏi nguyên nhân trong luồng chụp vết mới.
3. Giữ "Chọn vết" là bước riêng trước "Đường viền". Phương án gộp: chạm vết thành điểm khởi đầu cho viền gợi ý ngay trong bước Đường viền, bớt một bước nhưng mất trạng thái "Bỏ qua chọn vết" riêng.
4. Bước Hiệu chuẩn bằng tem (PR 98) đã có trong chuỗi bước chung của cả hai luồng, sau Kiểm tra ảnh.
5. Hiển thị vết cũ ở đường giữa: "Cổ (đường giữa)".
6. "Chỉ lưu ảnh" nay mở màn "Đã lưu ảnh" thay vì về thẳng hồ sơ vết.
7. Khối nhận diện buồng chụp không còn mã lần khám (ghi ở Xem lại).

## 9. Gộp với PR 98

Đã gộp master `63e17c5` vào nhánh (commit gộp). Xung đột ở `guided-capture.tsx` (câu nhắc camera, Kiểm chứng, khối nhận diện: giữ bản PR 100), `ui.tsx` (Header giữ cả `titleTestID`, `subtitleTestID`, `rightInline` của PR 98 và `onBack`), `patients/[id].tsx` (thẻ vết của PR 98, thêm hàng nút Thêm vết thương, Chụp ảnh), `captureRecord.test.ts` (giữ cả REC-VT và REC-TEM), `package.json`, kịch bản `chinh-ui-ba-nhom`. Kịch bản PR 100 đi qua bước Hiệu chuẩn bằng `scripts/chung/lib-hieu-chuan.cjs`.
