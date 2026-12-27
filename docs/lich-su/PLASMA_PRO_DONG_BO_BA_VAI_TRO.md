# Đồng bộ giao diện Bác sĩ, Bệnh nhân và Quản trị viên

Ngày 22/12/2026, PR #105. Giao diện bác sĩ là chuẩn về bố cục, component và cách tương tác. Quy tắc áp dụng về sau nằm ở mục 1.6 của [DESIGN_SYSTEM.md](../../DESIGN_SYSTEM.md) và mục "Nhất quán giữa ba vai trò" của [AGENTS.md](../../AGENTS.md).

## Màn đã rà soát và chỉnh sửa

### Bệnh nhân

| Màn | Thay đổi chính |
| --- | --- |
| Trang chủ | Cảnh báo, phiên sắp tới, việc cần làm, vết thương, ghi chú của bác sĩ, truy cập nhanh, hỗ trợ |
| Lịch điều trị | Tách "Sắp tới" và "Đã thực hiện". Phiên tương lai xếp theo ngày, phiên đã qua xếp theo nhóm thời gian |
| Hồ sơ và lịch sử | Danh sách vết thương, bệnh sử và phiên đã ghi dùng cùng kiểu hàng với bác sĩ |
| Theo dõi vết thương | Ba tab Tổng quan, Ảnh, Nhận xét. Không kết luận lành hoặc nặng hơn từ diện tích, không có điểm tiến triển |
| Lịch sử số đo, So sánh ảnh, chi tiết lần ghi nhận | Thanh nhận diện và nút trợ giúp chung |
| Phác đồ, Thiết bị | Bỏ mã lệnh, dữ liệu cấu hình và các dòng trạng thái lặp |
| Chuẩn bị phiên, Theo dõi phiên, Kết quả phiên, Ảnh sau điều trị | Hiện bước hiện tại, mã bệnh nhân và mã vết. Giữ nguyên lệnh, điều kiện gửi và cách ghi phiên |
| Báo bất thường, Báo sự cố thiết bị | Cùng biểu mẫu, nói rõ báo cáo chỉ lưu trên máy, có danh sách báo cáo đã lưu |
| Thông báo, Hướng dẫn, Hướng dẫn lần đầu, Cài đặt | Dùng khung chung, nội dung theo vai trò |

### Quản trị viên

| Màn | Thay đổi chính |
| --- | --- |
| Trang chủ | Cảnh báo, việc đang chờ, tổng quan, quản lý, hoạt động gần đây |
| Tài khoản, Phân công | Tìm kiếm và bộ lọc chung, tài khoản chờ duyệt xếp trước |
| Chi tiết tài khoản | Khóa tài khoản và quyền xuất dữ liệu nằm trong menu ba chấm, vẫn hỏi xác nhận |
| Thiết bị, Chi tiết thiết bị | Cùng danh sách với bác sĩ. Quản trị viên chỉ đăng ký, sửa thông tin và tra cứu |
| Tiêu chí đánh giá, Sửa tiêu chí | Thao tác từng dòng nằm trong menu. Hỏi trước khi rời biểu mẫu đang sửa |
| Dữ liệu, Khảo sát và góp ý | Phần giải thích được thu gọn, dùng màu và khoảng cách chung |
| Lỗi đồng bộ, Chi tiết lỗi | Tách "Chưa xử lý" và "Đã xử lý". Chỉ đánh dấu đã xử lý trong màn chi tiết |
| Chẩn đoán kết nối, Thông báo, Hướng dẫn, Cài đặt | Dùng khung chung, nội dung theo vai trò |

## Component dùng chung

- Khung màn: `Header`, `TabActions`, `RoleTabs`, `HomeShell`, `Section`, `Sheet`.
- Danh sách: `SearchRow`, `ActiveFilters`, `FilterSheet`, `LookupRow`, `ActivityHeading`, `ActivityCard`, `DeviceList`.
- Biểu mẫu và trạng thái: `PainScale`, `StepRow`, `DeviceForm`, `MoreMenu`, `Notice`, `Empty`.
- Trợ giúp và tài khoản: `HelpGuide` với ba sách hướng dẫn, `AccountScreen`, `RoleNotices`.
- `DoctorHelp`, `DoctorSearchRow`, `DoctorTabActions` đổi tên thành `HelpGuide`, `SearchRow`, `TabActions` vì dùng cho cả ba vai trò.

## Kết quả kiểm thử

Kiểm trên bản web tĩnh bằng Chromium và dữ liệu mô phỏng, ngày 22/12/2026. Chưa kiểm trên điện thoại thật hoặc trình giả lập.

| Lệnh | Kết quả |
| --- | --- |
| `npx tsc --noEmit` | Đạt |
| `npx expo lint` | Đạt, không có lỗi hoặc cảnh báo |
| `npm test` | Đạt. Thêm `roleHelp.test.ts`, `roleTasks.test.ts` |
| `node scripts/kiem-thu/kiem-thu-ba-vai-tro-bo-cuc.cjs <thư mục web>` | 615 lượt màn, 0 lỗi. 41 màn của bệnh nhân và quản trị viên, 5 khung, chữ 100, 115 và 130% mô phỏng bằng CSS. Kiểm tràn chữ, vùng chạm 44 px, tương phản, ngắt giữa từ, tiêu đề đè nút, thanh tab che nội dung |
| `node scripts/kiem-thu/kiem-thu-ba-vai-tro.cjs <thư mục web>` | 89/89. Luồng bệnh nhân, phiên điều trị với máy giả lập, quản trị, quyền truy cập ba vai trò, 200 tài khoản, dữ liệu trống |
| Ảnh 13 màn bác sĩ trước và sau | So với 0e6def2: chữ giống hệt, 12 màn trùng từng điểm ảnh, màn Hình ảnh lệch tối đa 1/255 trên một kênh màu |
| 15 kịch bản web cũ còn dùng được, chạy lại sau khi gộp 0e6def2 | 14 đạt. `kiem-thu-hieu-chuan-tem` đạt 11 ca rồi dừng ở NS-03, giống bản gốc 0e6def2 |
| 20 kịch bản web cũ khác, chạy trước khi gộp 0e6def2 | Không đạt, cùng kết quả trên bản gốc 875f977 |

Trong các kịch bản không đạt, phần lớn tìm nhãn hoặc nút đã đổi ở các đợt trước. Các kịch bản chụp ảnh dùng ảnh và video giả tạo lại trong lần kiểm này, có thể khác bộ mẫu cũ. 45 kịch bản khác còn đăng nhập bằng form đã bỏ nên không chạy được. Cần một đợt riêng để cập nhật hoặc bỏ các kịch bản này.

Commit 0e6def2 thêm lớp hướng dẫn lần đầu và gộp xác nhận tem vào Kiểm tra ảnh, làm bốn kịch bản cũ không chạy qua được buồng chụp, kể cả trên bản gốc. Bốn kịch bản (`bo-anh-khao-sat`, `nut-bac-si`, `so-do-va-anh`, `chu-va-trang`) và `lib-hieu-chuan.cjs` đã được cập nhật theo luồng mới: tắt lớp hướng dẫn trước khi thao tác, đi qua tem ngay ở Kiểm tra ảnh. `nut-bac-si` kiểm nút “Chỉnh tem” thay cho “Dùng ảnh này” vì ảnh thử không có tem.

Kiểm thử đã phát hiện và sửa một lỗi mới: đường dẫn cũ tới ảnh của bệnh nhân chuyển sang tab Ảnh nhưng chưa lọc ảnh gắn nhầm mã bệnh nhân. Tab Ảnh hiện lọc theo cả mã vết và mã bệnh nhân.

## Sửa sau đợt rà soát 22/12/2026

- Ảnh sau điều trị của bệnh nhân: quay lại khi camera đang mở chỉ đóng camera. Ảnh tạm bị xóa khi chọn lại hoặc rời màn.
- Khoảng cách chụp dùng chung 15–20 cm cho bác sĩ và bệnh nhân, theo chủ dự án chốt.
- Minh họa thao tác trong buồng chụp chỉ tự hiện một lần cho mỗi thao tác.
- Số buổi đã làm không còn bị ngắt giữa chừng ở màn 320 px, chữ 130%.
- Tem hiệu chuẩn chỉ dùng cỡ 15 × 15 mm, theo chủ dự án chốt. Xác nhận lại tem trên ảnh cũ sẽ ghi cỡ 15 × 15 mm.
- Kiểm bằng `scripts/kiem-thu/kiem-thu-sua-loi-ra-soat.cjs <thư mục web>`.

## Vấn đề còn lại

- Chưa có trạng thái đã đọc và chưa đọc của thông báo ở cả ba vai trò. Danh sách được tính từ dữ liệu hiện có. Muốn thêm phải đổi cấu trúc lưu trữ.
- Chưa có chức năng đổi tên, đổi vai trò hoặc xóa tài khoản. Đây là phần nghiệp vụ, không thêm trong đợt giao diện.
- Ghi chú phác đồ mẫu còn câu "theo dạng liệu trình trên slide 34 và 39". Câu này thuộc dữ liệu mô phỏng nên được giữ nguyên.
- Tên chế độ điều trị còn là "Cold" theo dữ liệu thiết bị. Cần bác sĩ chốt cách gọi tiếng Việt.
- Nội dung hướng dẫn cho bệnh nhân cần bác sĩ duyệt trước khi dùng với bệnh nhân thật.
- Chưa kiểm tra trên điện thoại thật, TalkBack, VoiceOver, bàn phím và cỡ chữ hệ thống của máy.
