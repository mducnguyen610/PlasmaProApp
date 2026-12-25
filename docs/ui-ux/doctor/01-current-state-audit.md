# Kiến trúc và phạm vi thực tế

Bản web Expo Router xuất tĩnh từ e49c1c2. Màn ở `src/app`, component ở `src/components`. `useStore` và lớp persistence cung cấp hồ sơ cục bộ. `Guard` phân biệt xem và sửa; bác sĩ phụ trách mới được sửa hồ sơ. Năm tab chính xuất phát từ `src/app/doctor/_layout.tsx`. Cài đặt, trợ giúp, thông báo, biểu mẫu và chi tiết nằm ngoài năm tab. Dùng `DESIGN_SYSTEM.md`, hướng dẫn quét mã, tài liệu buồng chụp và tài liệu hồ sơ theo lượt làm chuẩn đối chiếu.

```mermaid
flowchart TD
 Home["Trang chủ bác sĩ"] --> People["Bệnh nhân"]
 Home --> Queue["Cần xử lý"]
 People --> Patient["Hồ sơ bệnh nhân"]
 Patient --> Wound["Vết thương"]
 Patient --> Visit["Lần khám"]
 Wound --> Camera["Chụp và kiểm chứng"]
 Wound --> History["Lịch sử và so sánh"]
 Camera --> Form["Phiếu đánh giá"]
 Visit --> Form
 Queue --> Patient
 Wound --> Plan["Phác đồ"]
 Plan --> Session["Phiên điều trị"]
```

Album và danh sách đánh giá cũng có lối vào trực tiếp từ tab. Một bệnh nhân có nhiều vết; từng ảnh và đánh giá phải giữ liên kết riêng với vết. Một lượt khám có thể chứa nhiều vết. Thiết bị gắn bệnh nhân, còn phác đồ và ảnh theo dõi gắn với vết. Không suy một bộ ảnh từ việc trùng ngày.

**Thành phần cần giữ đồng bộ**: RoleTabs, Header/Screen, PatientScanRow và SearchRow, DoctorQuickTabs, FilterSheet/ActiveFilters, Sheet, DoctorPatientCard, WoundPhoto/PhotoViewer, EvaluationForm, CaptureCamera, CoverageReview, NoAccess. Thay component chung phải kiểm lại người dùng còn lại trước phát hành; audit này chỉ kết luận cho bác sĩ.

## Kiểm kê tuyến trong phiên bác sĩ

53 lần mở URL ở 1366×768, gồm cả bí danh, đường cũ, ca âm và nhiều tab trên cùng một route. Mỗi dòng là phép quan sát sau khi điều hướng; không suy ra mọi nút đã đạt. Xem routes.json để đối chiếu viewport, văn bản đầu/cuối và số điều khiển.

| Ảnh/lần mở | URL đã yêu cầu | Đích thực tế hoặc tiêu đề | Quan sát phạm vi |
|---|---|---|---|
| R01 | `/doctor` | Plasma Pro | Mở được màn; xem routes.json khi chạy lại. |
| R02 | `/doctor/patients` | Bệnh nhân | Mở được màn; xem routes.json khi chạy lại. |
| R03 | `/doctor/images` | Hình ảnh | Mở được màn; xem routes.json khi chạy lại. |
| R04 | `/doctor/evaluations` | Đánh giá | Mở được màn; xem routes.json khi chạy lại. |
| R05 | `/doctor/devices` | Thiết bị | Mở được màn; xem routes.json khi chạy lại. |
| R06 | `/doctor/account` | Cài đặt | Mở được màn; xem routes.json khi chạy lại. |
| R07 | `/doctor/dataset` | Hình ảnh | Chuyển tuyến; không đếm là một màn độc lập. |
| R08 | `/notifications` | Thông báo | Mở được màn; xem routes.json khi chạy lại. |
| R09 | `/patients/new` | Quét mã bệnh nhân | Mở được màn; xem routes.json khi chạy lại. |
| R10 | `/patients/p-3` | BN003 | Mở được màn; xem routes.json khi chạy lại. |
| R11 | `/patient-info?id=p-3&from=edit` | Không có quyền | Hồ sơ cũ thiếu identity code_only; đã mở lại biểu mẫu bằng fixture hợp lệ ở age-form. |
| R12 | `/patient-edit/p-3` | Chỉnh sửa hồ sơ | Mở được màn; xem routes.json khi chạy lại. |
| R13 | `/wound-new/p-3` | Thêm vết thương | Mở được màn; xem routes.json khi chạy lại. |
| R14 | `/wounds/w-3` | Vết thương | Mở được màn; xem routes.json khi chạy lại. |
| R15 | `/wounds/w-3?the=danh-gia` | Vết thương | Mở được màn; xem routes.json khi chạy lại. |
| R16 | `/wounds/w-3?the=phac-do` | Vết thương | Mở được màn; xem routes.json khi chạy lại. |
| R17 | `/wound-edit/w-3` | Chỉnh sửa vị trí | Mở được màn; xem routes.json khi chạy lại. |
| R18 | `/wound-cause/w-3` | Nguyên nhân vết thương | Mở được màn; xem routes.json khi chạy lại. |
| R19 | `/capture?bn=p-3` | Chụp ảnh mới | Mở được màn; xem routes.json khi chạy lại. |
| R20 | `/new-capture?bn=p-3` | Chụp ảnh mới | Chuyển tuyến; không đếm là một màn độc lập. |
| R21 | `/guided-capture?woundId=w-3` | Học cách chụp | Mở được màn; xem routes.json khi chạy lại. |
| R22 | `/images/IMG9103` | Chi tiết ảnh | Mở được màn; xem routes.json khi chạy lại. |
| R23 | `/compare/w-3` | So sánh ảnh | Mở được màn; xem routes.json khi chạy lại. |
| R24 | `/wound-history/w-3` | Lịch sử vết thương | Mở được màn; xem routes.json khi chạy lại. |
| R25 | `/wound-history/w-3/anh/IMG9103` | Xem ảnh | Mở được màn; xem routes.json khi chạy lại. |
| R26 | `/wound-history/w-3/ban-ghi/IMG9103?loai=photo` | Không tìm thấy | Sai loại bản ghi; thử lại loai=anh ở history-record. |
| R27 | `/wound-history/w-3/dot-dieu-tri` | Đợt điều trị | Mở được màn; xem routes.json khi chạy lại. |
| R28 | `/measurements/IMG9103` | Bản ghi đo thủ công | Mở được màn; xem routes.json khi chạy lại. |
| R29 | `/evaluate/w-3` | Phiếu đánh giá | Mở được màn; xem routes.json khi chạy lại. |
| R30 | `/new-evaluation/w-3` | Phiếu đánh giá | Chuyển tuyến; không đếm là một màn độc lập. |
| R31 | `/evaluations/e-1` | Phiếu đánh giá | Mở được màn; xem routes.json khi chạy lại. |
| R32 | `/wound-assessments/w-3` | Xem đánh giá | Mở được màn; xem routes.json khi chạy lại. |
| R33 | `/visits/V-S?patientId=p-3` | Chi tiết ghi nhận | Mở được màn; xem routes.json khi chạy lại. |
| R34 | `/plan/p-3?woundId=w-3` | Đổi thông số | Mở được màn; xem routes.json khi chạy lại. |
| R35 | `/plan-detail/pr-3` | Phác đồ 01 | Mở được màn; xem routes.json khi chạy lại. |
| R36 | `/reports/r-93` | Báo cáo bất thường | Mở được màn; xem routes.json khi chạy lại. |
| R37 | `/devices` | Thiết bị | Mở được màn; xem routes.json khi chạy lại. |
| R38 | `/devices/d-1` | Thiết bị và nhật ký | Mở được màn; xem routes.json khi chạy lại. |
| R39 | `/session-detail/d-1-20261122-1` | Chi tiết phiên | Mở được màn; xem routes.json khi chạy lại. |
| R40 | `/criteria-survey` | Khảo sát bộ tiêu chí | Mở được màn; xem routes.json khi chạy lại. |
| R41 | `/experience-survey` | Trải nghiệm ứng dụng | Mở được màn; xem routes.json khi chạy lại. |
| R42 | `/help` | Hướng dẫn sử dụng | Mở được màn; xem routes.json khi chạy lại. |
| R43 | `/onboarding?review=1` | Plasma Pro | Chuyển tuyến; không đếm là một màn độc lập. |
| R44 | `/terms` | Điều khoản | Mở được màn; xem routes.json khi chạy lại. |
| R45 | `/compliance` | Căn cứ pháp lý | Mở được màn; xem routes.json khi chạy lại. |
| R46 | `/dept-templates` | Mẫu của khoa | Thông báo mẫu khoa đã chuyển sang danh mục chung. |
| R47 | `/dept-template-edit` | Mẫu của khoa | Thông báo mẫu khoa đã chuyển sang danh mục chung. |
| R48 | `/dept-assess/w-3` | Mẫu của khoa | Thông báo mẫu khoa đã chuyển sang danh mục chung. |
| R49 | `/device-diagnostics` | Không có quyền | Chặn role bác sĩ tại chẩn đoán kỹ thuật. |
| R50 | `/patients/not-found` | Không tìm thấy | Bản ghi không tồn tại. |
| R51 | `/doctor/images?scanned=p-3` | Hình ảnh | Mở được màn; xem routes.json khi chạy lại. |
| R52 | `/register` | Plasma Pro | Chuyển tuyến; không đếm là một màn độc lập. |
| R53 | `/activate` | Plasma Pro | Chuyển tuyến; không đếm là một màn độc lập. |


**Kiểm kê ngoài danh sách trên.** Trang gốc / đã thao tác nút demo-doctor để vào ca. +not-found, _sitemap và các _layout là tuyến hệ thống. admin*, admin-account, admin-criteria, admin-log và admin-survey thuộc quản trị. patient/*, patient-photo, report (gửi báo cáo), schedule, connect-device và session-monitor thuộc luồng bệnh nhân; bác sĩ đọc báo cáo qua reports/[id] và xem phiên qua session-detail/[id]. Quyền USB chỉ dành cho quản trị. Màn hướng dẫn ca đầu có minh họa riêng trong guided-capture.

## Ma trận tiêu chí và bằng chứng

| Cụm màn | Điểm đã kiểm tra trực tiếp | Rủi ro hoặc câu hỏi còn mở |
|---|---|---|
| Trang chủ, thông báo | Thứ bậc Cần xử lý → Vừa cập nhật; mã hồ sơ, thời điểm; mở thông báo và hồ sơ ở suite riêng | CTA quét nổi hơn danh sách xử lý cả ở nền tảng không hỗ trợ |
| Danh sách và hồ sơ bệnh nhân | Nhãn nút, tìm/ lọc, nhóm thời gian, 1.000 hồ sơ thêm, 51 trang, 12 lần mở và quay lại | Vị trí cuộn khi đổi trang, nguồn mã, định danh khi trùng tên |
| Chọn và sửa vết | 1/3/10/20 vết, chữ có dấu, thiếu vị trí, nhãn đọc màn hình, trạng thái khóa/mở, mất phần sửa | UX01, UX03, UX05; đọc nhãn bằng VoiceOver chưa thử |
| Album, ảnh và lịch sử | Back/refresh, lỗi tải ảnh, ảnh dọc/ngang, ngữ cảnh so sánh, ngày và đơn vị | UX04; bộ lọc sau đổi tài khoản và ngữ cảnh cần kiểm lại sau sửa |
| Phiếu, bản nháp, so sánh diện tích | 3 bước, trường bổ sung thu gọn, lưu/khôi phục; nguồn đo ghi riêng. Ca 5 ảnh và kiểm chứng có log cùng revision từ vòng trước | Chưa chứng minh một bác sĩ mới tự giải thích được mọi trạng thái |
| Thiết bị, phác đồ và phiên | Tìm theo mã, lọc, không kết quả, trạng thái bằng chữ; giả lập lỗi lưu và thử lại phác đồ | UX09; không kiểm máy vật lý hoặc thao tác điều trị thật |
| Hộp thoại/lỗi/trợ giúp | Mở bốn FilterSheet, 6 lần Tab và Escape sau khi ổn định, danh sách rỗng, ảnh 404, chuyển phiên | Cần kiểm Shift+Tab toàn chu kỳ, thứ tự đọc thực và focus trả về |
| Desktop đến mobile | Màu, khoảng cách, dòng dài, tiêu đề, vị trí CTA qua ảnh; CSS zoom trên 4 trang; kiểm bố cục camera kế thừa tại cùng commit | Không suy điểm WCAG từ chiều rộng document hay tương phản token |

Văn bản và ảnh tổng hợp có đủ để xem luồng, không đủ để suy ra thời gian học, mệt mỏi, lỗi của bác sĩ thật hoặc độ chính xác chuyên môn.
