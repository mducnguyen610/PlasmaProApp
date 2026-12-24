# Kết quả và cách chạy lại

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
  node scripts/audit-ux-bac-si.cjs dist ket-qua "$mode" || exit 1
done
node scripts/audit-ux-bac-si-ngoai-le.cjs dist ket-qua
node scripts/doi-chieu-audit-bac-si.cjs ket-qua --acceptance
```

Mã thoát 1 ở bước cuối được mong đợi với revision đang audit vì có tiêu chí FAIL. Đường dẫn localhost và tọa độ có thể khác theo runtime; dữ liệu test nằm trong browser context riêng. Mỗi lần chạy cục bộ tạo dấu vết và ảnh riêng. PR lưu kết quả từng ca và các số đo hình học. Bản HTML gửi riêng có ảnh của phiên demo.
