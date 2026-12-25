# Ca kiểm và tiêu chí nghiệm thu

Bảng bên dưới ghi lại kết quả ban đầu tại e49c1c2. Xem [lần chạy lại trên PR #108](06-test-execution-report.md) để đối chiếu.

Mọi ca dùng role bác sĩ và dữ liệu giả. Viewport mặc định 1366×768; T03, T11, T12 dùng 320×568; T15 dùng ma trận; T19–20 cần điện thoại thật. T01–18 thực thi bằng script; T19 cần phần cứng, T20 cần bác sĩ. FAIL ở tiêu chí đề xuất là khoảng cách với yêu cầu đang xét duyệt, chưa phải điều kiện CI của sản phẩm.

| ID / yêu cầu | Module / ưu tiên | Given | When | Then | Thực tế / trạng thái | Khóa bằng chứng / phạm vi hồi quy |
|---|---|---|---|---|---|---|
| T01 / UX01 | Bộ chọn / P0 | BN003; 3 vết, cùng bên/tên, khác ngày, chưa có ảnh | Mở bộ chọn và đọc lần lượt 3 radio | Phân biệt ba vết bằng thông tin đã lưu trước chụp | Số nhãn riêng: 1 · **FAIL** | wounds-3 / Chụp, ảnh, bộ lọc |
| T02 / UX01 | Bộ chọn / P0 | 1/3/10/20 vết | Mở từng bộ trước khi bấm | Chọn sẵn chỉ khi có đúng một vết | 1, 3, 10, 20 vết · **PASS** | wounds-20 / Mọi điểm vào camera |
| T03 / UX03 | Dữ liệu cũ / P1 | locationCode hợp lệ, location null hoặc thiếu | Mở bộ chọn sau từng lần seed | Bộ chọn còn thao tác được khi location thiếu | Số điều khiển: 0/0 · **FAIL** | legacy-null / Mọi caller woundShortName |
| T04 / UX04 | Album / P1 | BN003; một album nhiều vết | Lọc bàn tay → mở ảnh → Back | Back giữ vết đã lọc | Giữ tên vết trên chip · **PASS** | wound-filter-on / Ảnh và đánh giá |
| T05 / UX04 | Album / P1 | Như T04 | Reload rồi đếm chip/kết quả | Tải lại giữ bộ lọc trong cùng hồ sơ | Số chip vết còn lại: 0 · **FAIL** | wound-filter-refresh / Ảnh và đánh giá |
| T06 / UX05 | Form vị trí / P1 | Vết w-3 có mô tả đã lưu | Sửa mô tả → Back → Forward | Back/Forward giữ phần sửa vị trí chưa lưu | mu bàn tay · **FAIL** | lost-edit / Các form có dirty state |
| T07 / UX06 | Web / P1 | Danh sách bệnh nhân trên web | Kiểm tra nút quét và lối vào công việc | Có bộ lọc công việc, không mời quét khi không hỗ trợ, không yêu cầu nhập mã | Còn nút quét · **FAIL** | R02, R09 |
| T08 / UX07 | Phân trang / P2 | Thêm 100 hồ sơ, trang 1 | Cuộn đến Trang sau → bấm → đo hàng đầu | Đổi trang đưa hàng đầu vào vùng nhìn thấy | Tọa độ y: -342 · **FAIL** | page-change / Danh sách phân trang |
| T09 / UX08 | Phiên / P2 | Xóa session demo, giữ dữ liệu mẫu | Mở URL hồ sơ bệnh nhân | Khi không còn phiên, giải thích cách đăng nhập |  Không có quyền  Tài khoản này không được phân công cho hồ sơ này nên không xem được. Quay lại · **FAIL** | session-cleared / Tuyến có Guard |
| T10 / UX06 | Ca liên tục / P1 | Trang 2/51; 12 hồ sơ khác mã | Mở từng thẻ → script kiểm đúng hồ sơ → Back | 12 hồ sơ đúng liên kết và quay về đúng trang | 12 lượt liên tiếp · **PASS** | shift-0…11 / Bệnh nhân, điều hướng |
| T11 / UX01 | Tên dài / P2 | Mã thử dài, mô tả vị trí dài | Đọc đủ chuỗi ở bộ chọn hẹp | Tên dài tồn tại trong nội dung bộ chọn | Khung 320 px; đối chiếu đủ chuỗi · **PASS** | long-picker / Bộ chọn, tiêu đề, bộ lọc |
| T12 / UX01 | Chọn liên tục / P1 | Hai vết trong bộ chọn | Nhấn đúp một radio, đếm số radio checked | Bấm hai lần chỉ chọn một vết | Số hàng chọn: 1 · **PASS** | double-select / Chụp, chọn ảnh |
| T13 / — | Ảnh lỗi / P2 | IMG9103 trả HTTP 404 | Mở chi tiết, tìm thông báo và nút Thử lại | Ảnh hỏng có thao tác thử lại | Ảnh trả 404 · **PASS** | image-error / Album, ảnh chi tiết |
| T14 / — | Bàn phím / P1 | Bốn màn có FilterSheet | Mở bảng, chờ focus, Tab 6 lần, Escape | Tab giữ focus trong modal sau khi mở ổn định và Esc đóng | 4 bảng × 6 Tab · **PASS** | keyboard-* / Các Sheet của bác sĩ |
| T15 / UX09 | Responsive / P2 | 9 viewport, 4 mức CSS zoom | Đo scrollWidth so với innerWidth ở 4 danh sách | Không tràn ngang toàn trang trong ma trận CSS | 4 danh sách × 9 viewport × 4 mức CSS zoom · **FAIL** | matrix.json / Danh sách, lọc thiết bị |
| T16 / — | Nội dung dài / P2 | Báo cáo giả dài 1.399 ký tự | Mở báo cáo, đối chiếu toàn chuỗi trong DOM | Giữ đủ phần chữ dài trong báo cáo | 1399 ký tự · **PASS** | long-description / Báo cáo và phiếu |
| T17 / — | Quyền / P1 | Vai trò bác sĩ | Truy cập đường kỹ thuật chỉ dành cho quản trị | Chặn tuyến kỹ thuật khi dùng bác sĩ | /device-diagnostics · **PASS** | R49 / Tuyến dùng Guard |
| T18 / — | Thiết bị / P2 | TB-001 có trong danh mục | Tìm chuỗi không khớp, rồi tb001 | Thiết bị có trạng thái rỗng và kết quả mở việc được giao | Hai truy vấn liên tiếp · **PASS** | device-search / Danh sách thiết bị |
| T19 / UX02 | Android / P0 | Hai nhãn thử | Quét lại và thử sai quyền | Ứng dụng đối chiếu đúng hồ sơ, không yêu cầu bác sĩ biết mã, chặn truy cập sai quyền | Thiếu thiết bị · **BLOCKED** | Kiểm thủ công |
| T20 / UX01 | Tại giường / P0 | Bác sĩ mới, mô hình có ba vết cùng vị trí | Chọn vị trí theo nhiệm vụ; hỏi căn cứ trước chụp | Bác sĩ lần đầu chọn đúng vết tại giường | Chưa có người tham gia. · **NOT RUN** | Chưa có / Chọn vết và camera |
