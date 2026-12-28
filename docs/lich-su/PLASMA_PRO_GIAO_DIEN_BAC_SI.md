# Cải thiện giao diện vai trò bác sĩ (15/12/2026)

Nhánh `ui/bac-si-tong-the` từ master `bdaa434` (sau PR 95, 96, 97). Theo ảnh mẫu ba màn: Hồ sơ bệnh nhân, hồ sơ vết "Gót chân trái", Gán vùng mô nền tối.

## 1. Nguyên tắc chung (token dùng chung, `src/theme.ts`)

| Token | Trước | Sau |
|---|---|---|
| `radius.card` | 12 | 16 |
| `shadow` | opacity thấp | opacity 0,1, bán kính 14, lệch 4, elevation 3 |
| `raised.borderWidth` | 1 | 0 (thẻ tách bằng bóng, không viền) |
| `size.button` | 48 | 52 |
| `radiusExtra.button` | 10 | 14 |

Các token này áp dụng cho cả ba vai trò (bác sĩ, bệnh nhân, quản trị). Màu không đổi; kiểm tương phản (`npm test`) vẫn đạt.

Component mới: `InfoTip` (nút (i) 44×44 mở bảng giải thích), `OverlayPhoto` (ảnh giữ tỉ lệ gốc, lớp viền và vùng mô theo tọa độ 0..1, không sửa ảnh gốc). `Header` thêm `titleTestID`, `subtitleTestID`, `rightInline`. `HomeTile` thêm huy hiệu số. `FilterBar` thêm `extra`, `chips`; thêm `SortButton`.

## 2. Màn đã sửa

- Trang chủ: huy hiệu số trên 4 ô (báo cáo chờ, ảnh cần xử lý, phiếu nháp, máy báo lỗi; chỉ hiện khi > 0). Mục "Đang thực hiện" (`lib/inProgress.ts`): phiếu nháp, nhãn ảnh gán dở, lần khám mở hôm nay do mình bắt đầu; chỉ bệnh nhân mình phụ trách, chưa lưu trữ; chạm mở đúng bệnh nhân, vết, lần khám, bước. Ẩn khi trống.
- Danh sách bệnh nhân: mỗi bệnh nhân một thẻ (mã nổi bật, huy hiệu trạng thái, khám gần nhất, số vết đang theo dõi, số phác đồ). Nút sắp xếp vào cùng hàng tìm kiếm và Lọc; bỏ thẻ "Sắp xếp" riêng.
- Hồ sơ bệnh nhân: thẻ vết có ảnh lớn (nguồn và ngày của chính ảnh bìa ghi trên ảnh), diện tích mới nhất và % so với lần đo trước (`cardArea`), dòng ngày đo và mã lượt của số đo. Lịch sử khám dạng dòng thời gian, mỗi lần khám một thẻ có giờ, ảnh thu nhỏ, kết quả. Quản lý: thẻ Thông tin bệnh nhân, Thiết bị, Quyền truy cập, Lưu trữ hồ sơ.
- Hồ sơ vết: tiêu đề là vị trí vết, dòng phụ `BN · VT`. Tab Ảnh: ảnh lớn tối đa 48% chiều cao giữ tỉ lệ gốc, vuốt, nút phóng to, công tắc lớp nhãn, nguồn và ngày, dải ảnh nhỏ (ảnh đang xem viền màu thương hiệu), "So sánh ảnh". Mã ảnh chuyển sang Chi tiết ảnh. Tab Đánh giá: biểu đồ, ba ô chỉ số (hiện tại, so với lần trước, so với lần đầu), "Đánh giá mới". Tab Phác đồ: thanh tiến độ, lịch tuần có chú giải.
- So sánh ảnh: hai cột Trước/Sau (dưới 360 px xếp dọc), ngày, nguồn, diện tích đã xác nhận, công tắc lớp nhãn, giải thích vào nút (i).
- Buồng chụp (nền tối PR 96): tên bước và "n/m" một hàng, thanh chia đoạn; câu nhắc theo mẫu.
- Gán vùng mô: mở lại ảnh đã có vùng ở trạng thái xem và chỉnh ("Chạm vào vùng để chỉnh sửa"), không tự sang tạo vùng mới; Phóng, Hoàn tác, Làm lại (mới) là nút biểu tượng 48; "Thêm vùng"; chú giải chấm màu theo loại mô có trên ảnh; dòng trạng thái ngắn kèm (i).
- Phiếu 6 bước: bỏ "Lưu nháp" trùng trong menu (chân màn đã có).

## 3. Quy tắc số liệu

- % thay đổi chỉ tính từ hai số đo bác sĩ xác nhận (`Visit.areaCm2`) của cùng vết ở hai lần khám khác nhau; thiếu thì "—", không coi là 0. Hai số đo không liền kề ghi "So với lần đo trước".
- Mũi tên màu trung tính: không kết luận lành hay xấu đi từ diện tích.
- Ngày trên thẻ vết là ngày đo; ảnh bìa ghi nguồn và ngày của chính ảnh.

## 4. Kiểm thử

`scripts/kiem-thu-giao-dien-bac-si-tong-the.cjs` (35 ca). Ảnh: `scripts/chup-anh/chup-giao-dien-bac-si.cjs <base> <out> <media> [kích thước] [lọc]`.

## Cập nhật 15/12/2026 (chiều) theo yêu cầu 12:01 và 12:03 của chủ dự án
Cập nhật trực tiếp PR này, không mở PR mới. **Không tự merge, không bật auto-merge; chỉ merge khi chủ dự án xác nhận "OK merge".**

### Thay đổi
1. **Cỡ chữ.** `FONT_SCALE` 1,125 → 1,0 (chữ thân 16), giữ thang cấp chữ; `MIN_DISPLAY_FONT` 13 để chữ chú thích vẫn nhỏ hơn chữ phụ 14. Không tắt `allowFontScaling`: cỡ chữ hệ điều hành vẫn áp.
2. **Thẻ, bóng, nút** chung cho ba vai trò như đã duyệt (bo thẻ 16, bo nút 14, cao 52); không đổi logic hay quyền bệnh nhân, quản trị. Chụp lại ba vai trò ở ba cỡ màn.
3. **Tab Đánh giá.** Nhãn "Lần đo gần nhất" (kèm ngày đo và mã lần khám), "So với lần đo trước", "So với lần đo đầu"; mũi tên và % màu trung tính, chỉ dùng số đo đã xác nhận. Lần khám mới nhất chưa đo: dòng "Lần khám LKxx ngày … chưa có số đo. Số liệu trên là lần đo ngày …". Thiếu dữ liệu: "—" kèm "Chưa đủ dữ liệu", không ghi 0.
4. **Ảnh bìa thẻ vết.** Giữ khung 16:10 nhưng `contentFit="contain"` trên nền tối trung tính: trọn ảnh gốc, không méo; nguồn và ngày chuyển xuống dưới khung nên không đè ảnh.
5. **Thêm vùng** giữ nguyên thêm, sửa, xóa, hoàn tác, làm lại; mở lại ở chế độ xem và chỉnh.
6. **Hiệu chuẩn bằng tem** (thay mục 6 cũ):
   - Bước **"Hiệu chuẩn"** sau Kiểm tra ảnh, trước Chọn vết (nhánh ảnh nằm trọn khung, nơi có đo từ ảnh). Thanh tiến trình, số bước, Bước trước, nháp, Tiếp tục, Xem lại (dòng "Hiệu chuẩn", sửa được) đã cập nhật.
   - Màn nền tối: ảnh gốc đúng tỷ lệ, phóng 1×..3× và kéo ngang; chạm 4 góc, đường nối và vùng tem bán trong suốt, kéo góc; Hoàn tác, Làm lại, Đặt lại; đếm 0/4..4/4. Tem cố định **25 × 25 mm** cho ảnh mới. Bác sĩ xác nhận bốn góc, không chọn kích thước. Nếu tem khác cỡ, bỏ qua hiệu chuẩn. Ảnh cũ giữ kích thước đã lưu. Không tự quy đổi ảnh cũ thiếu kích thước. Nút "Xác nhận tem", "Không có tem / Không sử dụng được" (chọn lý do), "Chụp lại" (chụp mới).
   - Logic (`src/lib/stampCalibration.ts`): góc chuẩn hóa 0..1 theo ảnh gốc; kiểm đủ 4 điểm, trùng, thẳng hàng, tự cắt, tứ giác lồi, kích thước > 0; chuẩn hóa thứ tự góc; **phép biến đổi phối cảnh (homography)** sang mm, không dùng một hệ số px/cm. `calibrationOf()`/`segmentCm()` trong `photoMarks.ts` là thước theo px/cm cần `validated: true`, không phù hợp ảnh nghiêng nên không dùng lại; giữ nguyên cho dữ liệu cũ.
   - Ba trạng thái: (1) chưa hiệu chuẩn, (2) đã xác định tem, quy đổi **chưa kiểm chứng**, (3) phương pháp đã kiểm chứng: **chỉ làm 1 và 2**. Bác sĩ xác nhận vị trí tem không làm phương pháp thành đã kiểm chứng (`methodValidated: false` cố định).
   - Bước đo: có tem thì dài, rộng thử từ đường 2 điểm và **diện tích thử từ đa giác đường viền trong tọa độ thật** (không dài × rộng), ghi "Ước tính từ tem, chưa kiểm chứng"; vẫn nhập tay độc lập; ước tính không vào `areaCm2`, không vào biểu đồ diễn tiến. Không có tem hoặc tem không hợp lệ: vẫn tiếp tục, khoanh viền, gán vùng mô, nhập tay; không tự quy đổi; không ghi 0.
   - Lưu theo ảnh: `WoundImage.stamp` (mã ảnh, loại tem, dài, rộng mm, 4 góc, kích thước ảnh px, phương pháp manual/ai/ai_edited, người và thời điểm xác nhận vị trí, ma trận, phiên bản thuật toán, lý do không hiệu chuẩn) và `WoundImage.stampEstimate` riêng; số đo tay (`dims`, `areaCm2`) và AR (`capture`) không bị ghi đè. Thay ảnh (Chụp lại): tem ảnh cũ bị vô hiệu (`invalidatedAt`), ảnh mới không thừa kế. Sửa góc hoặc kích thước tem, hoặc đường đo, đường viền: tính lại ước tính.
   - Sẵn cho AI: kiểu `StampDetection` (loại tem, góc, độ tin cậy, phiên bản mô hình); lưu đề xuất AI gốc (`aiProposal`) tách kết quả bác sĩ sửa (`method: 'ai_edited'`). Không phát triển mô hình, không giả lập kết quả AI.
   - Ảnh đã có mở để sửa viền hoặc vùng mô (từ phiếu đánh giá): chưa quyết định tem được coi là trạng thái 1, không chặn lưu nhãn.
7. **Lịch phác đồ:** 10 trạng thái (hoàn thành, đang chạy, hôm nay, sắp tới, hoãn, hủy, bỏ lỡ, gián đoạn, thất bại, chưa đủ dữ liệu), mỗi trạng thái một biểu tượng và màu; chú giải các trạng thái trong tuần, "Xem đủ chú giải" hiện đủ 10; chạm ngày xem chi tiết. **So sánh ảnh:** xoay 90°, 180°, 270° tính lại khung bao sau xoay, ảnh và lớp phủ xoay cùng nhau, không tràn, không cắt (bản trước tràn ra ngoài thẻ, xem ảnh).

### Kiểm thử (bản web tĩnh, Chromium)
- `npx tsc --noEmit`, `npx expo lint`, `npm test`: đạt. Thêm `stampCalibration.test.ts` (tem 20 × 20, 10 × 10, xoay 30°, nghiêng phối cảnh với ma trận biết trước, chạm thứ tự bất kỳ, trùng, thẳng hàng, tự cắt, kích thước, tem chữ nhật đặt ngang và dọc, không tem, diện tích từ đa giác, vô hiệu khi thay ảnh, tính lại khi đổi kích thước, AI và AI đã sửa); `captureRecord` REC-TEM; `captureSteps` CS-TEM; `visits` (lần mới nhất chưa đo, hai số đo cách nhau bởi lần chưa đo).
- Kịch bản mới `scripts/kiem-thu-hieu-chuan-tem.cjs`: **46/46** (màn Hiệu chuẩn 22 ca trên ảnh dựng sẵn 1600 × 900 có tem 200 px xoay 20° sát mép, đoạn 40 mm đo ra 4 cm; không tem 5; Đánh giá 3; ảnh bìa ngang, dọc, vuông 3; lịch 1; xoay 3; ba vai trò × 360/390/430 9).
- Hồi quy: giao diện bác sĩ tổng thể 35/35, nền tối 47/47, vùng mô 54/54, đánh giá 6 bước 42/42, tối ưu 37/37, lượt khám 37/37, tab Quản lý 31/31, hướng dẫn đánh dấu 47/48, chinh-ui-ba-nhom 52/63.
- **12 ca lỗi chạy trực tiếp trên master `bdaa434` (cổng 8090) cho kết quả giống hệt**: K4-06..K4-16 (kịch bản còn kiểm phiếu PUSH/revPWAT/Mẫu khoa đã bỏ ở PR 95), K3-11 (kiểm câu chữ cũ "quá lớn để chụp trọn"), H1-07 (mũi tên minh họa sau lần kéo đầu, lỗi cả master, chưa xác định nguyên nhân). Không phải lỗi mới; không sửa hay bỏ điều kiện của các ca này.
- Kịch bản cũ chỉ đổi phần đi qua bước mới (`scripts/chung/lib-hieu-chuan.cjs`: chọn "Không có tem") và N9-01 (Bước trước từ Chọn vết về Hiệu chuẩn rồi Kiểm tra ảnh); nhãn K1-10, T2-04, H1-11, H1-15 theo câu chữ chủ dự án yêu cầu.

### Chưa kiểm được
- Android, iOS (giả lập, máy thật): chưa chạy. Cỡ chữ hệ thống phóng to: bản web không giả lập được `fontScale` của Android/iOS; chỉ kiểm không tràn ở 360/390/430 với cỡ mặc định.
- Độ chính xác hiệu chuẩn trên **ảnh thật**: chưa kiểm chứng (mới kiểm thuật toán trên hình học biết trước). Giả định tem cùng mặt phẳng với vết; da cong (gót, ngón) sai số lớn hơn.
- Tem chữ nhật "Khác": cạnh dài (mm) gán cho cặp cạnh dài hơn trên ảnh; ảnh nghiêng mạnh có thể gán sai.

Ảnh: `docs/giao-dien-bac-si/cap-nhat-15-12/` (so-sanh/, hieu-chuan/). Chụp lại: `node scripts/chup-anh/chup-cap-nhat-pr98.cjs <base> <out>`; ảnh kiểm thử: `python3 scripts/cong-cu/tao-anh-kiem-thu-tem.py <bản web>/kt-anh`.
