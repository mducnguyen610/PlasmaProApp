# PlasmaPro · Trải nghiệm bác sĩ

## Cập nhật trên PR #108

Bác sĩ mở công việc được giao hoặc quét mã của bệnh viện trên thiết bị hỗ trợ. Mã hồ sơ do ứng dụng cấp chỉ dùng để liên kết dữ liệu. Danh sách hiển thị thời điểm tạo hồ sơ, vị trí vết và việc cần xử lý khi có. Ngày tạo có thể trùng nhau và không đủ để xác định bệnh nhân. Khi chưa phân biệt được, cần đối chiếu hồ sơ hoặc quét lại trước khi thao tác.

Đã sửa bộ chọn vết, bộ lọc ảnh, cảnh báo khi rời biểu mẫu, phân trang, màn hết phiên và bố cục tìm thiết bị. Xem [kết quả kiểm thử sau khi sửa](../../testing/doctor/06-test-execution-report.md). Cần kiểm tra lại bằng thiết bị Android và với bác sĩ thực tế.

## Hiện trạng ban đầu tại e49c1c2

**Ưu tiên ban đầu** — ưu tiên nhận diện đúng vết trước khi chụp và bỏ yêu cầu nhớ mã hồ sơ trước khi đổi giao diện tiếp nhận. Trên bản web e49c1c2, bác sĩ có thể chọn một trong ba vết có nhãn giống hệt nhau và tiếp tục chụp. Khi tải lại album, phạm vi từ một vết mở rộng thành cả bệnh nhân. Cả hai đều có thể xảy ra dù bác sĩ đã thao tác đúng ở bước trước.

Đây là audit role bác sĩ trên dữ liệu demo, phân tách từ PR106. **[Bốn mockup tương tác](mockups/Phuong_an_UI_bac_si.html)** cho phép đối chiếu kết quả quan sát, thử chọn vết, giữ phạm vi ảnh, thoát khi đang sửa và mở công việc đang xử lý.

## Kết quả ưu tiên

| Mức | Vấn đề → cải tiến đáng duyệt |
|---|---|
| P0 | **UX01.** Ba vết cùng tên, cùng vị trí và chưa có ảnh → hiển thị dấu hiệu phân biệt có thật và lối đối chiếu khi vẫn mơ hồ. |
| P0 có điều kiện | **UX02.** Mã do ứng dụng cấp là dữ liệu nội bộ. Khi quét lại, ứng dụng phải kiểm tra liên kết và quyền truy cập. Cần thử Android thật. |
| P1 | **UX03.** Một vị trí null/thiếu làm trắng cả bộ chọn → khôi phục các hàng hợp lệ, nêu rõ hàng thiếu dữ liệu. **UX04.** Tải lại album làm mất lọc vết → phục hồi scope theo đúng hồ sơ. |
| P1 | **UX05.** Back rồi Forward làm mất mô tả chưa lưu → bảo vệ phần đang sửa. **UX06.** Web dẫn tới màn quét không dùng được → mở danh sách công việc đã phân công. |
| P2 | **UX07.** Đổi trang giữ vị trí cuộn cũ → đưa hàng đầu vào vùng nhìn thấy. **UX08.** Thiếu phiên hiển thị lý do phân công → đưa về đúng đường đăng nhập. |
| P3 có điều kiện | **UX09.** Trang thiết bị tràn nhẹ ở ba tổ hợp CSS zoom trên điện thoại → xác định phần tử gây tràn và thử zoom gốc trước khi sửa. |

**Điểm nên giữ.** Khi có nhiều vết app không tự chọn. 12/12 lần đi từ danh sách đến hồ sơ rồi quay lại đúng mã và đúng trang. Ảnh 404 có nút thử lại; bảng lọc ổn định giữ focus khi Tab và thoát bằng Escape. Phiếu nháp tự lưu đúng vết, đúng ảnh. Màn đo ghi rõ nguồn số đo; dữ liệu chưa kiểm chứng có nhãn riêng.

## Bảng điểm có neo quan sát

Thang 10 dùng theo bậc: **2** khi tác vụ đại diện bị chặn hoặc không có căn cứ chọn đúng; **4** khi luồng thông thường hoạt động nhưng có rủi ro nhận diện/gián đoạn đáng kể; **6** khi hoàn thành được, còn phải làm lại hoặc có ngoại lệ tái lập; **8** khi mẫu đã quan sát nhất quán, có hồi quy trực tiếp; **10** cần cả thiết bị thật, người dùng và ngoại lệ liên quan đều được xác minh. N/A nếu bằng chứng chưa đủ. Đây là đánh giá có phạm vi, không lấy trung bình để kết luận độ an toàn.

| Tiêu chí | Hiện tại /10 | Căn cứ và giới hạn | Mục tiêu nghiệm thu |
|---|---:|---|---|
| Visual Design | 8 | Nền sáng, thanh nhận diện và CTA ổn định trên mẫu màn; buồng chụp tách nền tối | Giữ phân cấp và nhận diện ở cả chữ lớn |
| Usability | 6 | Tác vụ thường xong; chọn vết không đủ dấu hiệu, web có bước quét thừa | Chọn được đúng vết và đúng hồ sơ trên nền tảng hỗ trợ |
| Navigation | 6 | Back giữ trang 2 trong 12 lượt; chủ động chuyển trang có thể bỏ qua hàng đầu | T08 và T10 cùng đạt |
| Information Architecture | 6 | Chuỗi bệnh nhân → vết → ảnh → phiếu khá rõ; ngữ cảnh album mất sau refresh | T04 và T05 cùng đạt |
| Consistency | 6 | Cùng mẫu bảng lọc; CTA quét hiện cả khi không thể dùng | Nhãn tại điểm vào khớp khả năng của bản chạy |
| Readability | 6 | Mô tả 1.399 ký tự còn nguyên trong DOM; một radio có thể trống khi thiếu vị trí | Chuỗi dài xem đủ và mục thiếu có tên truy cập được |
| Accessibility | N/A | Lấy mẫu Tab, Escape, nhãn, tràn DOM; chưa đủ contrast thực trên ảnh, focus, zoom gốc và screen reader | Kiểm thủ công WCAG theo mức hỗ trợ trước phát hành |
| Workflow Efficiency | 6 | 24 thao tác mở/quay lại 12 hồ sơ; 4 lần bấm để lập lại bộ lọc | Giữ tốc độ nhánh thông thường, bỏ việc làm lại ở UX04 |
| Error Prevention | 4 | Chặn tự chọn hoạt động; chọn thủ công hàng trùng vẫn mở nút chụp | T01 và T02 đạt với dữ liệu đủ/thiếu |
| Responsive | 6 | 141/144 phép đo trang trong ngưỡng CSS; tập trung Tab/overlay cần kiểm riêng | T15 và kiểm thiết bị/zoom thật |
| Healthcare UX | 4 | Tách nguồn và đơn vị đo; vấn đề nhận diện vết và đối chiếu sau quét cần kiểm chứng | Duyệt bằng tác vụ đối chiếu tại giường với dữ liệu giả |

## Bản đồ tài liệu

1. [Kiến trúc, tuyến và phạm vi](01-current-state-audit.md)
2. [Tám hành trình và số thao tác](02-user-journeys.md)
3. [Chín vấn đề, điểm tái hiện, nguyên nhân và mức độ](03-ui-ux-issues.md)
4. [Năm sản phẩm tham khảo, nghiên cứu UX và chuẩn thiết kế](04-competitor-research.md)
5. [Phương án A/B/C và phản biện vòng hai](05-design-proposals.md)
6. [Lộ trình và điều kiện nghiệm thu](06-improvement-roadmap.md)
7. [Quy tắc dùng lâu dài](07-doctor-design-guidelines.md) và [checklist PR](08-ux-review-checklist.md)
8. [Báo cáo QA, ma trận và lệnh tái lập](../../testing/doctor/06-test-execution-report.md), [ca kiểm](../../testing/doctor/03-ui-ux-test-cases.md) và [truy vết](../../testing/doctor/05-traceability-matrix.md)

## Mức hoàn thành và giới hạn

Đã kiểm kê tuyến, đăng nhập demo, mở 53 URL có tính các bí danh và ca âm, thử 8 hành trình trong phạm vi nêu ở bảng, chạy 2 vòng đối chiếu, so sánh sản phẩm, lập mockup, bổ sung script, hướng dẫn và bộ hồi quy. Bộ audit riêng có **20 ca: 10 PASS, 8 FAIL, 1 BLOCKED, 1 NOT RUN**. Không gộp 144 phép đo layout với test case; không đếm lại kết quả của PR106 thành ca chạy mới.

**PARTIAL:** chưa thao tác từng control trên mọi biến thể, chưa xác minh toàn bộ ma trận trạng thái × màn × kích thước, zoom trình duyệt gốc, mọi đường chuyển focus và mọi kịch bản nhiều tab ghi đồng thời. **BLOCKED:** cần thiết bị cho Android barcode, AR, USB, VoiceOver/TalkBack; bản demo không có backend xác thực để kiểm hết hạn token thật. **NOT RUN:** nghiên cứu với bác sĩ tại bệnh viện; không có số liệu thời gian tiết kiệm hoặc tỷ lệ nhầm ngoài thực tế.
