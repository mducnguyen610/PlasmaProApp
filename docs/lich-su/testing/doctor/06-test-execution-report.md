# Kết quả và cách chạy lại

## Kiểm tra lại sau khi sửa trên PR #108

Bản sửa [6c0fa4f](https://github.com/mducnguyen610/PlasmaProApp/commit/6c0fa4fd91b30056c44d3ea5706823d95fa60517) đã tích hợp cả hai bản ứng dụng từ #109. Dùng dữ liệu giả, Expo web, Playwright và Chromium 158 chạy không giao diện. Kho kiểm thử ban đầu được giữ lại để đối chiếu.

| Nội dung | Kết quả |
|---|---|
| Bản đầy đủ, T01–T18 | 18/18 đạt, trước đó 10/18 |
| Mã hồ sơ trong giao diện bác sĩ | 0/53 lượt mở URL có mã mẫu hoặc lời nhắc nhập mã. Đã đọc cả nhãn trợ năng, ô nhập, chú thích và văn bản. Bao gồm đường dẫn chuyển hướng và từ chối quyền. |
| Danh sách bệnh nhân | 12/12 lần mở đúng bản ghi và trở lại đúng trang trong thử nghiệm thêm 1.000 hồ sơ. Đối chiếu bằng liên kết nội bộ thay vì tên hiển thị. |
| Bộ chọn vết | Các vết trùng vị trí nhưng khác ngày có nhãn riêng. Khi thiếu cả chữ và vị trí có cấu trúc, màn chỉ rõ thông tin thiếu và có nút xem lại hồ sơ. |
| Tải lại album và rời biểu mẫu | Giữ bộ lọc của đúng hồ sơ. T06 kiểm tra việc hủy thao tác rời trang sau cảnh báo và giữ phần đang sửa. Nếu xác nhận bỏ, phần sửa không được tự lưu. |
| Phóng to trên web | 144/144 tổ hợp không tràn ngang quá 1 px. Bốn danh sách ở chín kích thước, zoom CSS 100%, 125%, 150% và 200%. |
| Bản thu thập và kiểm tra chéo | 23/23 đạt. Kiểm tra 21 màn, nhãn trợ năng, hướng dẫn, phiếu đồng ý và mục Dữ liệu. Mã phiếu giấy, mã nghiên cứu và mã hồ sơ là các trường khác nhau. |
| T19 và T20 | Chưa có Android thật để xác minh quét lại và từ chối sai quyền tại máy. Chưa có bác sĩ lần đầu sử dụng để thử chọn vết tại giường. |

Trong quá trình sửa đã đối chiếu ảnh 320 × 568 và 390 × 844, kiểm tra bố cục ba vai trò ở 320, 360, 390, 430 px với ba cỡ chữ. Đã chạy thử chụp toàn vết và từng phần bằng nguồn hình giả lập trên trình duyệt. Phép thử này không xác minh camera hay quét mã gốc của Android.

Danh sách dùng vị trí vết, thông tin công việc và ngày tạo để hỗ trợ đối chiếu. Các thông tin này có thể trùng nhau. Chúng không được dùng để tự ghép bệnh nhân. Khi thử tại giường, cần đối chiếu hồ sơ hoặc quét lại nếu còn nghi ngờ.

## Kết quả ban đầu

Mốc e49c1c2; Chromium headless, Expo web tĩnh. Người dùng demo bacsi, dữ liệu trong context Playwright cục bộ; đồng hồ fixture cố định 22/12/2026. Ngày lập báo cáo 25/12/2026.

| Đại lượng | Kết quả |
|---|---:|
| Tệp/chương trình unit hiện có; script UI kiem-thu ở cấp trên cùng | 98; 32 |
| Tổng test case cũ trên mọi biến thể | Chưa có registry để đếm chính xác |
| Khoảng trống vấn đề có mã | 9 |
| Ca audit bổ sung / ca cũ bị sửa | 20 / 0 |
| Ca tự động / ca cần người hoặc thiết bị | 18 / 2 |
| PASS / FAIL / BLOCKED / NOT RUN trong 20 ca | 10 / 8 / 1 / 1 |

Chạy lại 7 nhóm/chương trình sẵn có trên bản web: tên vết, quét bệnh nhân, xem ảnh, tab hồ sơ, hồ sơ/thông báo, phiếu nháp (13/13), lỗi lưu phác đồ (4/4). Các nhóm kết thúc mã 0. Điểm FAIL ở audit có thể cùng tồn tại với suite cũ đạt vì assertion khác nhau.

## Ma trận

Bốn danh sách Bệnh nhân, Hình ảnh, Đánh giá, Thiết bị đều đã đo ở từng ô. Mỗi ô gồm 4 trang với zoom CSS 100%, 125%, 150%, 200%. PASS hình học nghĩa là document không tràn ngang quá 1 px; không chứng nhận mọi control nhìn thấy hoặc sử dụng được.

| Viewport | 100% | 125% | 150% | 200% |
|---|---|---|---|---|
|1280×720|4/4|4/4|4/4|4/4|
|1366×768|4/4|4/4|4/4|4/4|
|1440×900|4/4|4/4|4/4|4/4|
|1536×864|4/4|4/4|4/4|4/4|
|1920×1080|4/4|4/4|4/4|4/4|
|2560×1440|4/4|4/4|4/4|4/4|
|768×1024|4/4|4/4|4/4|4/4|
|390×844|4/4|4/4|4/4|3/4|
|320×568|4/4|4/4|3/4|3/4|

**Giới hạn.** Chưa kiểm ma trận 144 ô trên mọi màn chi tiết. Zoom gốc bằng menu Chrome bị chặn khi mở Chrome đầy đủ (socket khởi tạo profile không được phép); CSS zoom của headless shell không thay thế. Loading/skeleton/timeout máy chủ và hết hạn token thật chưa thể xác minh trên demo cục bộ. Đã thử offline khi lọc, ảnh 404, lỗi ghi cục bộ, dữ liệu thiếu/sai kiểu, hai tab, hết phiên giả lập và nhấn đúp radio. Chưa thử hai tab đồng thời ghi, toàn bộ điểm double-submit, mọi modal, tất cả điểm phục hồi focus, mọi màn ở trạng thái read-only, hoặc trình đọc màn hình gốc. Không diễn giải các mục này là PASS.

## Tái lập

Từ gốc repository sau khi có dependency và Playwright, xuất bản web, đặt CHROMIUM_PATH trỏ Chromium khả dụng và chạy:

```sh
npx expo export -p web --output-dir dist
for mode in routes matrix tasks stress; do
  node scripts/chup-anh/audit-ux-bac-si.cjs dist ket-qua "$mode" || exit 1
done
node scripts/chup-anh/audit-ux-bac-si-ngoai-le.cjs dist ket-qua
node scripts/chup-anh/doi-chieu-audit-bac-si.cjs ket-qua --acceptance
```


Chạy thêm cho bản thu thập và kiểm tra chéo hai bản.

```sh
EXPO_PUBLIC_APP_VARIANT=thu-thap npx expo export -p web --clear --output-dir dist-thu-thap
node scripts/kiem-thu/kiem-thu-ban-thu-thap.cjs dist-thu-thap ket-qua/thu-thap dist
```

Bản sửa cần trả mã 0 khi chạy với `--acceptance`. Chỉ T01–T18 được tính tự động. T19 và T20 phải được xác nhận riêng. Đường dẫn localhost và tọa độ có thể khác theo runtime; dữ liệu test nằm trong browser context riêng. Mỗi lần chạy cục bộ tạo dấu vết và ảnh riêng. PR lưu kết quả từng ca và các số đo hình học. Bản HTML gửi riêng có ảnh của phiên demo.
