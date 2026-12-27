# Bốn ưu tiên vai trò bác sĩ (07/12/2026)

Nhánh `feat/bac-si-chup-anh-thiet-bi-gan-nhan`, tách từ master `d73ea06` (sau PR 79). Không mở PR, không gộp vào master.

## 0. Nguồn và cách làm

- Đối chiếu nhánh `feat/bac-si-quan-ly-theo-ma` (commit `1d4c077`). Phần master chưa có được đưa vào: ô Thiết bị (biểu tượng phích cắm), Cài đặt và Máy lỗi ở menu ⋮, tên hồ sơ chỉ hiện mã, ảnh mờ khóa Tiếp, kịch bản `kiem-thu-quan-ly-theo-ma.cjs`, tài liệu `docs/lich-su/PLASMA_PRO_BAC_SI_QUAN_LY_THEO_MA.md`. Phần master đã có (bản thuyết trình qua PR 79) giữ nguyên.
- Mọi ca kiểm thử chạy trên **bản web** (`expo export --platform web`) bằng Playwright Chromium với **camera giả** (tệp y4m: ảnh vết thương rõ và ảnh mờ). **Không ca nào chạy trên điện thoại thật.** Camera thật, AR, USB chưa thử.
- Ca "AI không trả đường viền" dùng móc kiểm thử chỉ chạy trên web: `localStorage['plasmapro.test.aiOffAfterCapture']='1'` (`aiOffAfterCaptureForTest` trong `src/lib/ai/index.ts`). Ứng dụng thật không đọc móc này ngoài web.
- Dữ liệu kiểm thử: một bệnh nhân (BN001) với hai vết (VT01 có sẵn, VT02 tạo mới bằng luồng A).

## 1. Ưu tiên 1: chặn ảnh mờ ngay sau khi chụp (FR9)

Đã làm (`src/app/guided-capture.tsx`, `src/components/capture/CaptureCamera.tsx`):
- Ảnh mờ: thông báo "Ảnh bị mờ. Chụp lại để tiếp tục.", nút Tiếp bị khóa, bước lưu cũng chặn (kiểm lại trong `save()`).
- Ảnh từ camera: "Chụp lại" là nút chính, mở lại camera ngay. Ảnh từ thư viện: nút chính "Chọn ảnh khác".
- Ảnh mờ và "AI không tìm được đường viền" là hai trạng thái riêng. Ảnh rõ không có viền AI vẫn đi tiếp, bác sĩ khoanh thủ công ở bước Kiểm chứng.
- Chụp lại: chỉ ảnh cuối vào hồ sơ.

| Ca | Môi trường | Kết quả |
|---|---|---|
| P1-01 Ảnh rõ: không cảnh báo mờ, AI khoanh được, Tiếp mở | web, camera giả | Đạt |
| P1-02 Chụp lại rồi lưu: hồ sơ chỉ thêm 1 ảnh (ảnh cuối), đúng VT01 | web, camera giả | Đạt |
| P1-03 Ảnh rõ, AI không có viền: báo riêng, không coi là mờ, Tiếp mở | web, camera giả + móc kiểm thử | Đạt |
| P1-04 Ảnh không có viền AI: nút "Khoanh thủ công", viền lưu vào nhãn (manual) | web, camera giả + móc kiểm thử | Đạt |
| P1-05 Ảnh mờ: thông báo đúng câu, Tiếp khóa, "Chụp lại" là nút chính, không lưu ảnh | web, camera giả mờ | Đạt |
| Ảnh mờ từ thư viện, nút "Chọn ảnh khác" | | **Chưa chạy**. Cổng ảnh thư viện (galleryGate) đã chặn ảnh mờ trước bước này nên kịch bản không tới được nhánh này; nút chỉ kiểm bằng đọc mã |

## 2. Ưu tiên 2: Thiết bị trên trang chủ, chỉ hiện mã bệnh nhân

Đã làm:
- Trang chủ: "Chụp ảnh mới" ở trên; lưới 2×2 Hồ sơ bệnh nhân, Hình ảnh / Đánh giá, Thiết bị (phích cắm, một chạm mở danh sách máy). Thanh dưới cùng bốn mục. Cài đặt ở menu góc phải, giữ chuông.
- Danh sách máy, chi tiết máy, lịch sử máy, phần giao máy trong Hồ sơ bệnh nhân: chỉ hiện mã hồ sơ, kể cả hồ sơ cũ có họ tên và nhãn trình đọc màn hình.
- Hộp xác nhận: "Giao máy TB-001 cho BN001?" và "Thu hồi máy TB-001 từ BN001?" (mã bệnh nhân theo dữ liệu mẫu là BN001, không có gạch). Nội dung ghi "Đối chiếu mã máy ... và mã hồ sơ ...".
- Không đổi quy tắc giao, thu hồi, khử khuẩn, máy lỗi, phân quyền.

| Ca | Môi trường | Kết quả |
|---|---|---|
| P2-01 Bố cục trang chủ, thanh dưới, menu Cài đặt, chuông | web | Đạt |
| P2-02 Thiết bị và lịch sử máy không lộ họ tên (cả nhãn đọc màn hình) | web | Đạt |
| P2-03 Hộp xác nhận có cả mã máy và mã bệnh nhân | web | Đạt |
| P2-04 Một lượt thu hồi, khử khuẩn, giao lại: lịch sử ghi đúng TB-001 và BN001 | web | Đạt |

## 3. Ưu tiên 3: thống nhất trạng thái ảnh giữa bác sĩ và quản trị (FR15, FR16, FR18)

Đã làm:
- Một quy tắc duy nhất `exportBlockers` trong `src/lib/imageLabel.ts`. `captureRecord.ts` (trạng thái bác sĩ), `trainingImages` (tệp xuất thật) và màn Dữ liệu quản trị cùng dùng.
- "Đủ điều kiện xuất" khi: đạt chất lượng, nhãn đã được bác sĩ xác nhận, ảnh được phép sử dụng, bệnh nhân còn đồng ý. Lý do khi chưa đủ: "Ảnh không được phép sử dụng", "Ảnh không đạt chất lượng", "Chờ bác sĩ xác nhận nhãn", "Chưa có đồng ý nghiên cứu".
- Điều kiện của ảnh tách khỏi quyền xuất của tài khoản quản trị (`canExportResearch`). Quản trị chưa có quyền vẫn thấy số ảnh đủ điều kiện nhưng không tải được.
- Chi tiết ảnh và Xem ảnh: thẻ "Điều kiện xuất dữ liệu" nêu lý do; ảnh chờ xác nhận có nút mở thẳng phần gán nhãn (`/images/[id]?nhan=1`).
- Bộ lọc màn Hình ảnh: hàng "Điều kiện xuất" (5 giá trị + Tất cả) thay hàng "Dữ liệu" 7 giá trị cũ.

| Ca (cùng một ảnh, cùng phạm vi BN001) | Môi trường | Kết quả |
|---|---|---|
| P3-01 Trước xác nhận nhãn: bác sĩ "Chờ bác sĩ xác nhận nhãn"; ảnh không có trong ZIP xuất; số đủ điều kiện hai bên bằng nhau | web | Đạt |
| P3-02 Sau xác nhận: "Đủ điều kiện xuất"; ảnh có trong ZIP thật | web | Đạt |
| P3-03 Bệnh nhân rút đồng ý: "Chưa có đồng ý nghiên cứu"; ảnh không còn trong ZIP | web | Đạt |
| P3-04 Quản trị chưa có quyền: thấy số ảnh, không tải được | web | Đạt |
| P3-05 Nút "Gán nhãn" mở thẳng phần gán nhãn, không vào chế độ đo | web | Đạt |

Tệp xuất được kiểm bằng cách tải ZIP thật trên web và giải nén (jszip) để lấy mã ảnh.

## 4. Ưu tiên 4: chỉnh đường viền ở bước Kiểm chứng (FR16, FR17)

Đã làm:
- Ở "Vùng khoanh có đúng?", chọn "Không phù hợp, cần chỉnh sửa" mới hiện "Chỉnh đường viền" dưới ảnh; AI không có viền thì "Khoanh thủ công".
- Dùng lại `OutlineEditor`: kéo, thêm, xóa điểm; "Xong chỉnh viền" hoặc "Hủy" (Hủy khôi phục viền trước). Bản chỉnh giữ trong bản nháp tới khi lưu; đang chỉnh thì không sang bước sau, không lưu.
- Lưu tách riêng: ảnh gốc, viền AI ban đầu (`capture.wound.hull`), viền bác sĩ (`label.outline`, nguồn `ai_edited` hoặc `manual`), người sửa, thời điểm. Tọa độ theo ảnh gốc.
- Lịch sử nhãn ghi `outlineBefore` và `outlineAfter`, hiện "Xem hình trước và sau" (viền xám nét đứt là trước, xanh là sau), kể cả khi chỉ dời một điểm.
- "Không phù hợp" vẫn gắn với dự đoán AI gốc. "Xong chỉnh viền" chỉ kết thúc chỉnh hình. Ảnh chỉ đủ điều kiện xuất sau khi nhãn được xác nhận và đủ điều kiện ưu tiên 3.
- Chỉ ranh giới toàn bộ vết thương; không nhiều vùng, không gán loại mô.

| Ca | Môi trường | Kết quả |
|---|---|---|
| P4-01 Nút chỉ hiện khi chọn "Không phù hợp"; kéo, thêm, xóa điểm; Hủy khôi phục; đang chỉnh không sang bước sau | web, camera giả | Đạt |
| P4-02 Ảnh gốc, viền AI, viền bác sĩ tách riêng; "Không phù hợp" giữ; nhãn chưa xác nhận | web, camera giả | Đạt |
| P4-03 Lịch sử giữ hình trước và sau, cùng 12 điểm, khác tọa độ | web | Đạt |
| P4-04 Một bệnh nhân hai vết: ảnh, viền gắn đúng VT02 (luồng A) và VT01 (luồng B) sau tải lại | web, camera giả | Đạt |
| P4-05 "Xem hình trước và sau" trong Lịch sử nhãn | web | Đạt |

## 5. Kiểm thử tổng hợp

- `npx tsc --noEmit`: đạt. `npm run lint`: đạt. `npm test`: đạt (captureRecord 19/19, imageLabel có thêm khối viền và quy tắc xuất).
- Kịch bản mới `scripts/kiem-thu-bon-uu-tien.cjs`: **23/23 đạt** (gồm 4 ca không lỗi JavaScript), trên bản dựng cuối.
- Hồi quy giao diện (web, camera giả):

| Kịch bản | Kết quả | Ghi chú |
|---|---|---|
| quan-ly-theo-ma | 31/31 | |
| demo-dhyhn | 39/39 | G08 cập nhật nhãn trạng thái mới |
| danh-gia-tung-buoc-album | 31/31 | |
| bo-loc | 20/20 | F11, F12, F14, F16, F17 cập nhật theo hàng "Điều kiện xuất" |
| dashboard-cai-dat | 17/17 | D10 cập nhật |
| toi-uu-buoc-4-7 | 20/22, 2 bỏ qua | 2 ca cần AR thật, không tính là đạt; T04b cập nhật: ảnh bác bỏ vùng khoanh là "Chờ bác sĩ xác nhận nhãn" |
| benh-nhan-logic | 28/28 | |
| quan-ly-ho-so | 39/40 | AR-12 lỗi sẵn có trên master |
| benh-nhan-giao-dien | 34/35 | GD-32 lỗi có chủ đích (thanh dưới bác sĩ đã đổi) |
| tb-6 (quản trị) | 21/21 | |
| logic-chot | 21/25 | LC-01, 08, 09, 11 lỗi có chủ đích (bố cục cũ, họ tên, ngày sinh), giống nhánh quan-ly-theo-ma |

## 6. Còn lại

- Chưa thử trên điện thoại thật: camera thật, độ nét thật, AR, USB.
- Nhánh "Chọn ảnh khác" sau ảnh mờ từ thư viện chưa có ca chạy (xem mục 1).
- Bản ghi cũ trước 07/12 không có `outlineBefore/outlineAfter` trong lịch sử nên không hiện so sánh hình.
- Danh mục PWAT và mã lâm sàng vẫn chờ ĐH Y xác nhận.
