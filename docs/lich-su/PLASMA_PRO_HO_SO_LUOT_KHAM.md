# Hồ sơ và lượt khám (bác sĩ)

Ngày 09/12/2026. Nhánh `feat/ho-so-luot-kham` từ master `7f2d395` (đã gồm PR 85 và commit "Vết thương quá lớn"). Ảnh trước/sau: `docs/ho-so-luot-kham/so-sanh/` (cùng dữ liệu BN003, cùng khổ 390 x 844).

## Đối chiếu nhánh trước khi sửa

- master `7f2d395`: đã gồm PR 82 đến 85. PR 85 đã merge, không còn PR mở.
- Nhánh chụp/đánh dấu (`feat/scan-danh-dau-tung-buoc`) đã merge qua PR 84 và không còn trên kho; luồng chụp, đánh dấu, "Vết thương quá lớn", thời điểm mở đánh giá và phân quyền giữ nguyên, lần này không sửa.
- Tái sử dụng: `patientVisits`, `woundVisits`, `woundLooseImages` (lib/visits.ts), `draftOf` (phiếu nháp theo bác sĩ phụ trách), `PlanLink` và `WoundRecordCard` (PR 85), biểu đồ `VisitAreaChart`.

## Mỗi cấp hồ sơ trả lời một câu hỏi

1. **Hồ sơ bệnh nhân (mỗi lần đến khám đã ghi nhận những vết nào)**: giữ ba tab, mặc định "Vết thương", giữ danh sách vết đã duyệt (ảnh, vị trí và bên, mã vết, khám gần nhất; hàng mở hồ sơ vết; dòng phác đồ mở thẳng phác đồ hoặc màn tạo đã chọn sẵn vết). Tab "Lần khám" đổi tên "Lịch sử khám": nhóm theo ngày, mới nhất trước; mỗi lượt một dòng gồm giờ (nếu có), vị trí các vết, mã lượt, tổng số ảnh; hai lượt cùng ngày là hai dòng. Tab chỉ để tra cứu: không có lời dặn, đặt lịch hay xác nhận tái khám (trên master tab này vốn không có phần "Lời dặn tái khám", nên không có gì phải bỏ).
2. **Hồ sơ vết (riêng vết này diễn biến ra sao)**: giữ bố cục PR 85 (đầu màn vị trí, mã vết, mã BN; "Bắt đầu lần khám", "Thêm ảnh vào LK03 · 15:00" khi có lượt mở hôm nay; Phác đồ hiện tại, Diễn biến diện tích cm², Lịch sử lần khám). Dòng lịch sử đổi thành "08/12/2026 · 15:00" và "LK03 · 1 ảnh" (số ảnh của riêng vết), ảnh đại diện lớn hơn; mặc định 3 lượt, "Xem tất cả" khi còn. Lượt chỉ khám vết khác không vào biểu đồ hay lịch sử của vết đang xem.
3. **Chi tiết lượt khám (lượt này ghi nhận ảnh và phiếu nào)**: một màn `/visits/[visitKey]`, hai cách mở.
   - Từ hồ sơ BN: "Lần khám LK03", "BN003 · 08/12/2026 · 15:00"; mỗi vết một nhóm có ba vùng chạm tách rời: hàng tên "Cổ chân phải / VT03 · 1 ảnh ›" mở hồ sơ vết; mỗi ảnh mở chính ảnh đó ở chế độ một vết của cùng lượt; "Xem phiếu đánh giá VT03 ›" mở phiếu của vết trong lượt (phiếu đã hoàn tất mở chế độ xem).
   - Từ hồ sơ vết, hoặc sau khi chạm một ảnh: đầu màn "Cổ chân phải", "VT03 · BN003", "LK03 · 08/12/2026 · 15:00"; ảnh đang chọn lớn, "Ảnh 1/1", ảnh thu nhỏ khi có nhiều ảnh (viền ảnh đang chọn), Diện tích, khung "Phiếu đánh giá · Đã hoàn tất · VT03 · LK03", "Xem phiếu đánh giá VT03 ›". Nút quay lại trả về đúng màn vừa mở.
   - Phiếu nháp: chỉ bác sĩ phụ trách thấy "Tiếp tục phiếu nháp"; bác sĩ khác và bệnh nhân không thấy. Chưa có phiếu thì bác sĩ phụ trách có "Điền phiếu cho VT03 trong lượt này" (mang mã lượt, mã ảnh).
   - Liên kết bằng mã (bệnh nhân, lượt, vết, ảnh, phiếu); ngày giờ và tên vị trí chỉ để hiển thị.
4. **Nhãn nguồn ảnh**: màn ảnh ghi "Bệnh nhân gửi từ nhà · không tính là lần khám" hoặc "Ảnh cũ · chưa xác định lượt khám" (theo quy tắc `woundLooseImages` sẵn có); hồ sơ vết giữ nhóm "Ảnh ngoài lần khám".
5. **Thời điểm khám**: không đổi quy tắc: bắt đầu lượt thì ghi thời điểm bắt đầu; bổ sung ảnh vào lượt cũ giữ thời điểm lượt; dữ liệu cũ chỉ có ngày hiện ngày và "Theo ngày chụp". Bác sĩ không phải nhập giờ.

## Chưa làm theo ảnh minh họa (chờ duyệt)

- Ảnh 2 có nút "+ Bắt đầu lần khám" ở tab Lịch sử khám cấp bệnh nhân. Chưa thêm, vì yêu cầu bằng chữ đặt hành động này ở hồ sơ vết và luồng chụp cần chọn vết trước.
- Ảnh 1 ghi "Khám 08/12 lúc 15:00", đầu màn "Hồ sơ BN003" và "+ Thêm vết". Giữ danh sách và đầu màn đã duyệt ở PR 85 ("Khám gần nhất …", nút "Thêm vết thương" cuối danh sách).
- Tiêu đề thanh trên của hồ sơ vết giữ "Vết thương 03" (tên vị trí nằm ở khối đầu màn).
- Dữ liệu: VT01 không có lượt nào trong ba lượt mục 5 nên hiện "Chưa có lần khám". "Cổ chân phải" không có trong danh mục vị trí nên VT03 lưu dạng chữ (như hồ sơ cũ).

## Kiểm thử (chỉ web, Playwright Chromium, 390 x 844)

- `npx tsc --noEmit`, `npx eslint`, `npm test` đạt (thêm VIS-LS-01 cho nhóm lượt theo ngày).
- `scripts/kiem-thu-ho-so-luot-kham.cjs` 37/37 (dữ liệu `scripts/chung/du-lieu-ho-so-luot-kham.cjs`): a) 3 lượt cấp BN, VT03 chỉ LK03 và LK01, LK03 3 ảnh ở cấp BN và 1 ảnh ở cấp VT03; b) từ LK03 chạm tên, ảnh, phiếu VT03 đúng đích; từ hồ sơ VT03 mở lượt 15:00 cùng ảnh, cùng phiếu; quay lại đúng màn ở cả hai đường; chuyển ảnh trong lượt; nhãn nguồn ảnh; c) phác đồ một chạm, hồ sơ vết có phác đồ và biểu đồ không qua tab; d) lượt thiếu số đo giữa hai lượt có số đo làm ngắt đường, chạm mốc mở lượt; phiếu nháp chỉ bác sĩ phụ trách thấy.
- Hồi quy: `scripts/kiem-thu-chinh-ui-ba-nhom.cjs` 63/63 sau khi chỉnh 6 bước kiểm theo chữ mới (tên tab, dòng lượt, đầu màn lượt, mã phiếu theo vết, dòng lịch sử không còn diện tích).
- Chưa kiểm chứng: giả lập, máy Android/iOS thật, ảnh thật; sáu kịch bản cũ trước PR 85 vẫn chưa cập nhật.
