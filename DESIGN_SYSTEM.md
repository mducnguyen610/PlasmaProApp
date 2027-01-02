# Design System Plasma Pro

Cập nhật ngày 27/12/2026, sau đợt hiệu chuẩn theo việc (PR 160) và các thay đổi ở PR 161. Tài liệu này là chuẩn giao diện cho mọi màn của ba vai trò, ở cả bản đầy đủ và bản thu thập.

Token nằm trong mã. Khi tài liệu và mã khác số, mã đúng; sửa lại tài liệu trong cùng PR.

| Tệp | Nội dung |
| --- | --- |
| `src/theme.ts` | Màu `C`, `stage`, `semantic`; khoảng cách `space`; bo góc `radius`, `radiusExtra`; bóng `elevation`, `groupCard`; cỡ chữ `T`, `typeScale`; kích thước `size`, `navigation`; `footerEdge`, `interaction` |
| `src/theme.status.ts` | Màu và biểu tượng cho trạng thái thiết bị, điều trị, kết quả AI, nhãn ảnh |
| `src/theme.contrast.test.ts`, `src/theme.status.test.ts` | Kiểm tương phản WCAG 2.2, tên biểu tượng, nghĩa màu. Chạy trong `npm test` |
| `src/components/base/ui.tsx`, `src/components/base/Lead.tsx` | Component dùng chung và ba mức thông tin |

## Tóm tắt ngôn ngữ thiết kế

Đọc phần này trước khi sửa bất kỳ màn nào, rồi mở mục chi tiết ở cột phải.

| Quyết định | Quy tắc | Mục |
| --- | --- | --- |
| Tổ chức | Theo việc cần làm, không theo loại dữ liệu. Một màn trả lời một câu hỏi | 1.14 |
| Phân cấp | Một khối chính (`LeadBlock` hoặc `MainCard`), thẻ chi tiết nhỏ hơn (`Card`, `FoldCard`), phần phụ nằm trên nền | 1.10 |
| Màu | Mỗi màu một nghĩa, luôn kèm chữ và biểu tượng. Nút chính màu navy `C.action` | 1.11, 2.2 |
| Nút bắt đầu việc | Đầu màn, `Screen topAction` | 1.14 |
| Nút kết thúc bước | Cuối màn, `Screen footer` | 1.14 |
| Tiêu đề màn | `Header`, `T.screenTitle` đậm | 1.14 |
| Nhận diện | `Header identity` hoặc `IdentityLine` ngay dưới tiêu đề, không khung, không nền | 1.14 |
| Độ đậm | 400, 600, 700 | 3.1 |
| Khoảng cách | Chỉ dùng `space`. Giữa hai nhóm `GROUP_GAP` 28, giữa hai thẻ 12, trong thẻ 8, lề màn 16 | 3.2 |
| Thẻ và bóng | Mỗi nhóm chạm được, mỗi đối tượng, mỗi câu hỏi lựa chọn là một thẻ bóng. Phân cấp bằng kích thước, không bằng việc bỏ bóng | 3.4 |
| Bảng chọn, hộp hỏi | Bảng chọn mở từ đáy. Câu hỏi xác nhận và cảnh báo ở giữa màn | 4 |
| Câu chữ | Mỗi câu một ý, nút là động từ, từ dùng chung ở mục 1.9 | 1.9, 3.1 |
| Ngày giờ | Bác sĩ theo 1.5, bệnh nhân theo `patientDate.ts` | 1.5, 1.10 |
| Độ dài | Màn chính của tab trả lời xong trong màn hình đầu ở 390 × 844 | 1.13 |
| Trạng thái | Đủ trống, đang tải, bị khóa, lỗi, ngoại tuyến | 5 |

Mẫu để đối chiếu khi dựng màn mới:

| Loại màn | Màn mẫu |
| --- | --- |
| Màn vào của vai trò | `src/app/doctor/index.tsx`, `src/app/patient/index.tsx` |
| Hồ sơ, chi tiết | `src/app/patients/[id].tsx`, `src/components/wound/DoctorWound.tsx` |
| Danh sách tra cứu | `src/app/doctor/patients.tsx` |
| Biểu mẫu nhiều bước | `src/app/plan/[patientId].tsx`, `src/components/assessment/EvaluationForm.tsx` |
| Màn chụp nền tối | `src/app/guided-capture.tsx` |

## 1. Nguyên tắc

1. **An toàn trước, đẹp sau.** Màn có máy đang phát plasma hoặc đang nạp phác đồ luôn có đúng một hành động chính. Hành động dừng luôn dễ thấy nhất khi máy đang chạy.
2. **Một màu, một nghĩa.** Năm vai trò ngữ nghĩa (mục 2.2). Không dùng màu trạng thái để trang trí.
3. **Màu không đứng một mình.** Mỗi trạng thái có biểu tượng và chữ đi kèm (WCAG 2.2 SC 1.4.1).
4. **Đọc nhanh.** Số quan trọng to, nhãn ngắn, cặp nhãn và giá trị thẳng hàng; thuật ngữ tiếng Việt, mã kỹ thuật vào "Chi tiết kỹ thuật".
5. **Hai kênh thiết bị, hai từ.** Cáp USB/UART dùng "kết nối"; đồng bộ máy chủ qua Wi-Fi dùng "trực tuyến/ngoại tuyến".
6. **Dùng lại trước khi thêm.** Thêm giá trị mới vào `theme.ts` một lần rồi gọi theo tên; không viết mã màu, cỡ chữ, khoảng cách trực tiếp trong màn.

### 1.1 Bố cục ưu tiên thao tác

- Giữ một hành động chính. Trong buồng chụp, luôn để hướng dẫn, thao tác cần thiết và cách xử lý lỗi trong vùng nhìn thấy, kể cả khi thanh nút cố định.
- Không lặp tiêu đề nhóm nếu tên tiêu chí đã đủ nghĩa. Rút gọn câu trước khi điều chỉnh bố cục, không thu nhỏ chữ để ép vừa một dòng.
- Kiểm tra cả chiều cao và chiều rộng khả dụng sau khi trừ vùng an toàn, thanh nút và bàn phím.

Khi mở màn hình, người dùng cần nhận ra ngay đối tượng đang xử lý, việc cần làm và cách chuyển sang bước tiếp theo. Áp dụng nguyên tắc này cho bác sĩ, bệnh nhân và quản trị viên trên cả nền sáng và nền tối.

- **Một nhiệm vụ chính cho mỗi màn hình.** Dành phần lớn diện tích cho ảnh, biểu mẫu hoặc kết quả đang xem. Làm nổi bật một hành động chính theo trạng thái. Giữ các công cụ phục vụ trực tiếp nhiệm vụ ở gần nội dung.
- **Tạo khoảng trống có chủ đích.** Đặt nhãn sát giá trị tương ứng. Dùng khoảng cách giữa các nhóm lớn hơn khoảng cách trong nhóm theo mục 3.2. Ưu tiên khoảng trống và căn hàng trước khi thêm thẻ, đường viền hoặc bóng. Tránh lồng nhiều lớp thẻ.
- **Giảm chữ trùng lặp.** Bỏ tiêu đề lặp lại nhiệm vụ đã rõ, lời giải thích cho nút có nhãn dễ hiểu và thông báo thành công trùng với trạng thái hiện có. Chỉ dùng thanh tiến trình khi nó giúp người dùng xác định bước hiện tại hoặc phần còn lại.
- **Hiện thông tin đúng lúc.** Đặt hướng dẫn ngắn ngay tại nơi thao tác. Đưa thông số kỹ thuật và tùy chọn ít dùng vào mục mở rộng hoặc menu. Giữ thông tin nhận diện cần thiết, cảnh báo, lỗi lưu, lý do chặn và cách khắc phục ở nơi dễ thấy. Luôn ưu tiên thao tác dừng khi thiết bị đang chạy.
- **Phân biệt các vùng bấm.** Dùng động từ cụ thể và nhãn trợ năng cho nút biểu tượng. Giữ vị trí nút ổn định khi trạng thái thay đổi. Kiểm tra cả vùng nhận chạm mở rộng để tránh bấm nhầm. Tách hành động xóa khỏi nút chính và yêu cầu xác nhận theo mục 4.
- **Hạn chế cuộn khi thao tác.** Ưu tiên giữ nội dung đang xử lý và nút chính trong tầm nhìn. Chia biểu mẫu dài theo nhóm công việc, giữ dữ liệu khi quay lại. Cho phép cuộn khi màn hình nhỏ, chữ lớn hoặc bàn phím mở. Không thu nhỏ chữ hay vùng chạm để ép nội dung vừa màn hình.

Khi biểu mẫu dài, chia trang theo nhiệm vụ. Khảo sát tiêu chí hiển thị tối đa ba câu mỗi trang ở các phần B, C và D. Lưu vị trí cùng bản nháp và mở đúng trang khi sửa câu còn thiếu. Danh mục quản trị mở theo từng nhóm. Lịch bệnh nhân theo mục 1.12. Giữ nguyên vị trí ưu tiên của cảnh báo, ghi chú của bác sĩ và lời mời khảo sát.

### 1.2 Áp dụng cho quy trình ghi nhận vết thương

Buồng chụp là mẫu về cách phân cấp thông tin và tách vùng bấm. Các màn khác chọn nền và công cụ phù hợp với nhiệm vụ.

| Nhiệm vụ | Nội dung ưu tiên | Cách bố trí |
| --- | --- | --- |
| Chụp ảnh | Hồ sơ đang mở, vị trí vết và khung ngắm | Gộp thông tin nhận diện vào thanh trên. Đặt dải 5 ảnh dưới khung ngắm, trên nút chụp. Hiện hướng dẫn ngay trong khung, tránh che vết thương và tem. |
| Chọn ảnh đại diện | Ảnh đang xem và dải ảnh cùng bộ | Đánh dấu rõ ảnh được chọn bằng viền và dấu chọn. Cho phép xem lại trước khi đo. |
| Kiểm tra ảnh | Phạm vi và tem | Tự nhận diện tem trên cả 5 ảnh. Chỉ mở công cụ chọn vùng khi chưa nhận diện đủ. |
| Khoanh bờ, gán nhãn | Ảnh đại diện và vùng đang thao tác | Chỉ hiện công cụ liên quan đến bước hiện tại. Giữ vùng cần quan sát và nút hoàn tác dễ tiếp cận. |
| Đánh giá | Nhóm tiêu chí đang nhập cho toàn vết thương | Ảnh và số đo ở đầu, mỗi câu một thẻ thu gọn được, chỉ rõ mục bắt buộc còn thiếu |
| Xem lại phiếu | Mục còn thiếu, diện tích, 5 ảnh, tiến triển và dấu hiệu nghi nhiễm trùng | Một thẻ chính: ảnh lớn trải hết bề ngang thẻ ở đầu (`SetPager`), vuốt để xem ảnh kế, chạm để mở trọn ảnh toàn màn hình; một vạch tối mảnh ở mép dưới ảnh, dải 5 ảnh đánh số ngay dưới, rồi vạch `divider` và diện tích một hàng. Ảnh lớn chỉ cắt trên dưới, đường viền và tem luôn thấy trọn, không vừa thì thu ảnh lại. Không ghi chữ góc chụp, chỉ đọc qua nhãn trợ năng. Dòng dưới dải chỉ hiện khi là “Ảnh đo”, “Ảnh bìa” hoặc “Chỉ tham khảo”. Không thêm ảnh đại diện lần nữa. Cảnh báo xem ngay trên dải: ô có dấu, chạm thì lý do hiện dưới dải, không có nút, bảng hay dòng đếm riêng. Ảnh lần trước là ảnh nhỏ, chạm để phóng. “Sửa” ở hàng tên của từng nhóm, thấy được cả khi thu. |
| Xem lại nhãn | Bốn nhóm khớp bốn bước gán, ảnh viền nhỏ cạnh diện tích | Mỗi nhóm có “Sửa” về đúng bước. “Quay lại” và nút chính ở chân màn, còn thiếu gì thì ghi ngay trên nút. “Lưu nháp” ở hàng tên bước, nút × đóng phần gán. |

Buồng chụp bác sĩ chỉ nhận ảnh từ camera. Trước khi chụp, yêu cầu chọn khả năng lấy trọn vết trong một ảnh, không chọn sẵn. Hướng dẫn dán tem theo lựa chọn. Chỉ chuyển sang chọn ảnh đại diện khi đủ 5 ảnh hợp lệ. Khi thiếu tem, cho phép kéo, phóng ảnh và chọn vùng để ứng dụng dò lại trên ảnh đã chụp. Giữ tem đã nhận diện được. Không yêu cầu bác sĩ chỉnh góc hoặc hiệu chuẩn màu.

- Chụp toàn vết ở 5 góc. Mỗi ảnh thấy trọn bờ và ít nhất 1 tem. Sau hiệu chuẩn, chuyển thẳng đến đường viền, xác nhận diện tích rồi gán vùng mô. Mở phiếu ngay sau gán mô. Nếu không thể xác định mô, phải ghi rõ lý do. Không gán tỷ lệ bằng 0 khi thiếu nhãn.
- Chụp 5 phần chồng lấn. Mỗi phần thấy ít nhất 2 tem riêng biệt. Xác nhận lần lượt 4 cặp liền kề rồi xác nhận độ phủ cả bộ. Khi thay ảnh, kiểm tra lại các cặp có ảnh vừa thay. Chỉ nhận số đo độc lập toàn vết nếu có. Chuyển sang phiếu để đánh giá mô.

Ghi góc chụp hoặc phần cần chụp trong nhãn trợ năng của dải ảnh và trên tiêu đề. Dải ảnh không in “3/5”. Cảnh báo ảnh gần giống chỉ để đối chiếu, không chặn chụp. Hiển thị độ lệch diện tích tuyệt đối và theo phần trăm so với tem chính.

Phiếu đánh giá dùng `QuestionCard` và `ChoiceGrid`: các câu của một bước nằm chung một thẻ trắng (`QuestionSheet`), cách nhau bằng đường kẻ mảnh, không đóng khung từng câu. Câu mở sẵn, chạm tên câu để thu (câu đã thu vẫn hiện câu trả lời, câu thiếu luôn mở). Lựa chọn là viên bo tròn rộng theo chữ, tự xuống dòng; đang chọn thì nền `primary`, chữ trắng đậm. Thang số giữ lưới sáu cột. Ô nhìn thấy cao 40, vùng chạm 48, chữ 15. Dưới thanh bước có ảnh đại diện nhỏ (ô vuông 96, máy thấp 84), đứng yên (`PhotoStrip`), không kèm dải 5 ảnh (bộ ảnh xem ở Xem lại phiếu): ảnh cắt quanh vết nhưng luôn thấy trọn vết, vùng nhìn theo câu hỏi (bờ thì gần, da quanh vết thì lùi ra), kèm diện tích. Chạm ảnh để mở lớn, bật “Viền”, giữ “Lần trước” để xem ảnh cũ. Các thao tác này không đổi câu trả lời hay ảnh đo. Có số đo rồi thì bước đầu bỏ thẻ diện tích, viên “Chỉnh” nằm cạnh “Viền”, dưới cách đo. Trả lời xong dấu tích thay chỗ mũi tên cạnh tên câu, khối không đổi màu và không nhảy hàng. Còn thiếu thì viền đỏ và chữ “Chưa chọn”. Kết quả lần trước ghi dưới tên câu, không điền sẵn. Câu có cách khám hoặc định nghĩa lựa chọn thì có nút (i) ở cuối hàng tên câu, mở bảng giải thích. “Không rõ” và “Chưa đủ dữ liệu” là viên viền mảnh đứng cuối các lựa chọn, cạnh ô số, hoặc ở hàng tên câu với thang số. Danh sách dấu hiệu nhiễm trùng chia ba nhóm theo IWII; “Chảy mủ” tự ghi theo câu tính chất dịch tiết; lần khám đầu ẩn lựa chọn so với lần trước. Câu hỏi thêm nằm ngay dưới câu làm nó hiện ra; câu “Bờ vết” và “Hốc dưới bờ” kèm hình mặt cắt (`WoundSketch`). Hai câu trả lời không khớp nhau thì hiện `Notice` dưới câu và ở bước Xem lại, không chặn lưu. Độ sâu nhập và hiện bằng mm, lưu bằng cm. Tiêu chí mới thêm vào nhóm có sẵn, không thêm màn. Trạng thái lưu, xem ảnh và hướng dẫn nằm trong menu ba chấm. Phiếu mở riêng, ngoài chuỗi chụp, có thêm "Lưu nháp" trong menu này.

Câu hỏi ngoài phiếu (`src/lib/assessment/clinicalQuestions.ts`) dùng `QuestionList`, cùng kiểu thẻ: một lần mỗi bệnh nhân, một lần mỗi vết theo nguyên nhân, bước “Trước khi kê” của phác đồ, sau phiên, kết cục. Không hỏi lại điều máy đã báo hoặc hồ sơ đã có. Câu một lần còn thiếu thì nhắc bằng `FormPrompt`, đủ rồi chỉ còn trong menu ba chấm.

Bước đo toàn vết ghim ở chân màn, theo thứ tự: một dòng diện tích ước tính theo tem, câu hỏi “Đường viền đã đúng bờ vết chưa?”, hai câu trả lời “Sai” và “Đúng”. Câu hỏi luôn nằm sát hai nút, không chen nội dung khác vào giữa. Ảnh vừa phần còn lại nên không phải cuộn để thấy diện tích; chỉ khi có cảnh báo hoặc nhiều tem mới có thẻ dưới ảnh. “Sai” mở `BottomTools` “Cần sửa gì?” ở đáy màn: bốn ô có hình và một hàng “Không đo được vết này”, không phủ mờ ảnh. Chi tiết hiệu chuẩn chỉ hiện khi có từ 2 tem. Phiếu hỏi “Nền vết có mô nào?” (tên mục trong phiếu lưu vẫn là “Loại mô thấy được”), cho chọn nhiều loại. Tỷ lệ chỉ lấy từ vùng đã vẽ, không ghi 0% cho loại chưa vẽ. Bác sĩ chọn loại mô để vẽ ngay. Chỉ cho lưu chính thức cả bộ ảnh và phiếu khi đã điền đủ các tiêu chí bắt buộc. Không yêu cầu kế hoạch theo dõi trên phiếu. Đủ 5 ảnh thì “Chụp lại ảnh này” nằm ở chân màn bộ ảnh, cạnh “Dùng ảnh này”; nút lùi ở màn này là thoát lần khám, không về buồng chụp. Menu ba chấm của buồng chụp dùng `TopMenu` (`components/capture/StageMenu.tsx`), thả ngay dưới nút ở góc trên, không có tiêu đề, chạm ra ngoài để đóng. Các nhóm cách nhau một khe: việc của bước đang làm, “Thoát, làm tiếp sau”, mục “Hướng dẫn” thu gọn, cuối cùng là “Xóa 5 ảnh, chụp lại” (kiểu `danger`). Khi ảnh chưa lưu xong, mục thoát ghi “Thoát lần khám”. Một việc dùng một tên ở mọi bước. Khi đã có ảnh, mục thoát nằm trong menu ba chấm; ảnh và dấu đã tự lưu (mục 1.14). Lỗi lưu phải hiện ngay cả khi menu đóng. Ảnh chưa gửi được ở hồ sơ máy chủ được giữ trên điện thoại tới khi gửi xong; nơi hiện tình trạng này là `ServerDraftNotice` và `StuckDrafts` (`src/components/server/ServerDrafts.tsx`).

### Khung ảnh hiệu chuẩn và gán nhãn

- Dùng khung theo tỷ lệ ảnh gốc khi kiểm tra ảnh, xem tem, xác định hướng, khoanh viền và gán vùng mô. Giới hạn chiều cao bằng cách thu cả hai chiều theo cùng tỷ lệ. Không thêm dải đen, kéo méo hoặc cắt ảnh để lấp khung. Giới hạn bề rộng (`maxWidth`) và giữ tỷ lệ (`aspectRatio`) phải nằm ở hai lớp khác nhau, vì trên điện thoại đặt chung sẽ thừa khoảng trống dưới ảnh. Khi phóng ảnh, giữ nguyên khung nhìn. Nét vẽ trên ảnh phóng dùng `ZoomSvg`, chỉ dựng phần đang thấy: trên Android, `Svg` lớn bằng cả ảnh phóng làm ứng dụng tắt. Mọi khung ảnh dùng một bộ thao tác của `useZoom.tsx`: hai ngón phóng 1× đến 4× và kéo cùng lúc, điểm giữa hai ngón đứng yên; một ngón thuộc công cụ đang chọn, không có công cụ thì kéo ảnh đang phóng; một nút ở góc dưới bên phải ảnh đổi 1×, 2×, 4×. Nét hoặc điểm đang kéo thì bỏ qua ngón thứ hai. Riêng tìm tem chụm được tới 12×. Kéo ngang giữa màn là vẽ, kéo ảnh hoặc đổi ảnh, không phải quay lại; iPhone chỉ quay lại khi vuốt từ mép trái. Không chặn vuốt quay lại, nhưng thao tác đó rời buồng chụp thì luôn hỏi trước. Bước chỉnh đường viền và Gán vùng mô thu ảnh để các nút dưới ảnh hiện trọn. Mỗi lúc chỉ một nút hủy: chưa có viền thì dùng “Hủy” ở chân màn, đang vẽ lại thì thêm “Giữ viền cũ”. Màn viền của bộ ảnh lùi bằng nút ở thanh đầu, chân màn không lặp lại “Bước trước”. Kiểm tra chiều dài hiện đoạn AB ở chân màn, ngay trên diện tích và câu hỏi về viền. Ảnh và nút nằm chung một vùng cuộn, chỉ khóa khi tay đang trên ảnh, để màn thấp hoặc chữ lớn vẫn kéo tới được mọi nút.
- Ở 1×, căn giữa và hiển thị trọn ảnh theo tỷ lệ gốc. Vùng sáng của hướng dẫn và vùng nhận điểm khớp với ảnh. Tính tọa độ theo phần ảnh thật, kể cả khi đã phóng và cuộn.
- Đặt công cụ dưới ảnh. Tại Gán vùng mô, ảnh sát hai mép; thông báo, “Tô nốt” và nút phóng nằm trong ảnh. Một hàng chọn cọ gồm 5 chấm mô, vạch ngăn và Tẩy, chỉ một vòng chọn. Nhãn của 5 loại mô luôn hai dòng để thẳng hàng. Ảnh tự thu để hàng này hiện trọn. Chỉ khóa cuộn khi tay đang trên ảnh, không khóa suốt bước, để máy quá thấp hoặc chữ lớn vẫn kéo tới được hàng này. Chân màn cố định Hoàn tác, Làm lại, Xong. Sửa từng vùng mở từ nút ba chấm.

### Buồng chụp V5.1

- Khung camera toàn vết theo tỷ lệ 3:4, rộng hết màn khi đủ chỗ. Cỡ khung, cỡ ô ảnh và chỗ đặt thông báo tính trong `src/lib/capture/stageLayout.ts`. Ảnh lưu 3:4 đúng phần nhìn thấy, không thu nhỏ. Chụp từng phần vẫn dùng khung vuông.
- Thứ tự trên màn: thanh đầu có tên bước và tên vết, khung camera, dải 5 ảnh, nút chụp. Hướng dẫn cầm máy nằm trong bài học (dấu hỏi), không hiện khi ngắm.
- Mỗi lúc chỉ một thông báo, nằm trong ảnh. Ưu tiên lý do khóa chụp, rồi cảnh báo của ảnh vừa chụp, rồi hướng dẫn. Thông báo ở mép dưới, chuyển lên mép trên khi che tem, vết hoặc cung chỉ hướng.
- Một cung ở mép khung chỉ hướng đưa máy: cam kèm mũi tên khi chưa tới góc, xanh khi đã đúng góc. Không làm mờ vùng ngoài cung vì có thể che tem.
- Vừa khung và Vết lớn: góc máy đo từ tem trên khung xem, gộp vài khung và cảm biến xoay (`src/lib/capture/viewAngle.ts`). Câu nhắc luôn ở mép dưới khung, đĩa nhỏ (`AngleDial`) luôn ở góc trên trái, cung ở giữa cạnh cần đưa máy tới. Cả ba không né tem để không nhảy theo tay; tem nằm dưới đĩa thì đĩa mờ đi. Đang chụp thì đĩa giữ chỗ, màu xám. Khung quá nhỏ thì ẩn đĩa. Trên đĩa: chấm là góc hiện tại, vòng là góc cần chụp, cam khi còn lệch, xanh khi đã vào vòng. Chấm đi cùng chiều với máy. Câu nhắc và cung lấy hướng từ cùng số đo này, kể cả khi đã nghiêng quá mức. Ảnh nghiêng 20° ± 10°, ảnh chính diện lệch tối đa 10°; các mức này là tạm, chờ bác sĩ xác nhận. Chưa đọc được góc thì đĩa chỉ có vòng xám, không có chấm. Chưa có kết quả tem thì câu nhắc là “Đang đọc tem để đo góc”, không có mũi tên. Số đo góc không khóa nút chụp và không dùng để tính diện tích.
- Đếm ngược trên nút chụp. Màu cam cần nêu thao tác cụ thể hoặc lý do đang chờ. Chỉ báo lỗi có tín hiệu xác định.
- Dùng hướng trên màn hình để chỉ bờ đầu, bờ cuối và hướng dịch. Sơ đồ đánh dấu phần đã chụp, phần đang căn và phần còn lại. Khi có thể, đặt mũi tên ở vị trí tránh che tem.
- Thiếu tem trên ảnh gốc thì ưu tiên chụp lại. Chỉ hiện phóng to khi chọn tìm tem. Đánh số tem theo thứ tự hiệu chuẩn và giữ trạng thái ước tính cạnh diện tích.
- Kiểm tra chất lượng trước khi xác nhận độ phủ. Cảnh báo có nút xem tại nhóm ảnh. Sau lưu, hiển thị thông báo trong phiếu và đặt liên kết góp ý ở cuối nếu đủ điều kiện.

- Cố định nút chụp giữa màn hình và lớp ảnh mờ theo hướng đi. Chỉ hiện hướng dẫn bước hiện tại và thao tác liên quan. Dấu hỏi mở lại bài tập. Không đặt menu tùy chỉnh trong camera; ngoại lệ duy nhất là nút đèn flash ở góc trên phải khung, mặc định tắt. Đèn sáng liên tục, không nháy theo lần chụp.
- Ghép màu viền khung và nút với biểu tượng và lời nhắc. Đỏ là chưa nên chụp (quá tối, quá sáng, thiếu tem, camera lỗi), cam là chụp được nhưng nên chỉnh (hơi tối, lóa, tem hoặc vết bị bóng che), xanh sẵn sàng, xám đang mở camera, đang chụp hoặc kiểm tra ảnh. Xanh nghĩa là chụp được ngay: đúng góc, tem rõ, đủ sáng. Không đòi giữ yên trước, vì lúc bấm máy tự chờ tay yên; chỉ tự chụp mới cần yên từ trước, đo bằng cảm biến xoay. Từ lúc bấm tới khi có ảnh hiện “Đang chụp. Hãy giữ yên máy”, sau đó mới hiện “Đang kiểm tra ảnh”. Chụp tay toàn vết thì trong lúc kiểm tra ảnh, màn hướng dẫn luôn góc kế và nút chụp còn khóa, đọc tem xong mới đo góc; vết được nhận diện sau khi đủ ảnh; ảnh bị loại thì quay lại góc đó. Camera chưa mở được sau 5 giây hoặc thôi trả hình thì tự mở lại một lần, vẫn hỏng thì hiện “Camera không phản hồi” kèm nút “Mở lại camera”. Đỏ chỉ hiện khi tình trạng kéo dài nửa giây. Mỗi lời nhắc chỉnh máy đứng yên tối thiểu 2 giây rồi mới nhường lời nhắc chỉnh khác (`promptHold.ts`); xanh, đỏ, đổi sang ảnh khác và hướng ngược lại hiện ngay. Lưu nháp chạy nền, không thay nút chụp. Câu nhắc nêu tình trạng rồi gợi ý bằng “Hãy…”. Thiếu sáng, chói và khoảng cách chỉ nhắc, không khóa chụp tay. Bóng che mà tem vẫn đọc rõ thì không chặn xanh và không thay câu chỉ hướng. Đĩa góc ghi số độ còn lệch. Nút “Tự chụp” sáng nền khi đang bật. Mặc định bấm tay; bật “Tự chụp” thì máy chụp sau 1 giây liên tục đủ điều kiện (một khung trượt tem thì đếm tiếp, hai khung liền thì đếm lại), gồm đủ sáng. Mức sáng đọc từ ô trắng của tem, không theo màu da hay màu vết; không đọc được tem thì đo theo vết. Tem quá sáng, bạc màu, nhòe nhẹ hoặc dưới đèn vàng vẫn được nhận sau khi kéo giãn màu (`findStamps`) và bù độ sáng (`stampColor.ts`). Camera tự giảm sáng từng nấc 0,7 EV, tối đa 2,8 EV (`nextBias`); màu lưu lại là màu gốc của ảnh. Kiểm tra lại ảnh gốc sau khi chụp: độ nét đo bằng khe đen trên tem, chỉ khe nhòe mới không nhận ảnh. Vết ít chi tiết thì nhận ảnh và nhắc xem lại. Không đọc được tem và vết cũng thiếu chi tiết thì coi là ảnh mờ.
- Vừa khung và Vết lớn chụp theo thứ tự: chính diện, từ trái, từ phải, từ trên, từ dưới (`SHOT_ORDER` trong `src/lib/capture/protocol.ts`). Ảnh chính diện chụp đầu tiên, lúc tay chưa mỏi. Góc máy lúc chụp ảnh này (`capture.viewAngle`) là mốc cho vòng đích của bốn góc còn lại (`aimFrom`), và mỗi ảnh nghiêng được so ngay với nó để báo góc gần giống. Ảnh chính diện mặc định là ảnh đại diện để đo và gán nhãn; bác sĩ vẫn đổi được. Hai mặt và Từng phần giữ thứ tự riêng. Góc của từng ảnh lưu ở `framing.view`; bộ cũ không có trường này thì góc là vị trí trong bộ, chính diện trước.
- Khi ảnh chính diện chụp sau ảnh khác (chụp lại, nháp cũ), nêu tối đa một việc cần chỉnh rút từ ảnh vừa chụp, hiện 6 giây, tự chụp chờ trong lúc đó. Ảnh trước đạt thì không hiện gì.
- Ảnh chính diện: tem trong khung xem cho thấy máy nghiêng quá 20° thì chỉ khóa tự chụp, vẫn chụp tay được. Ảnh đã lưu nghiêng quá 15° thì cảnh báo và cho chụp lại. Ngưỡng khung xem rộng hơn vì tem trên khung xem nhỏ, đọc góc kém chính xác.
- Tự chụp mặc định khi bắt đầu bộ mới. Chụp tay, mở trợ giúp, mở lại nháp hay ứng dụng chuyển nền đều cần chủ động tiếp tục. Với camera thường, ảnh góc bổ sung chỉ tự chụp khi góc đo từ tem đã vào vòng hoặc bác sĩ chạm “Xác nhận góc”. Nút này hiện khi chưa vào vòng, để vẫn chụp được khi không đọc được góc hoặc không đưa máy tới góc đó được.

### Hướng dẫn động tác của bác sĩ

- Lớp hướng dẫn làm tối cả màn hình. Hình mẫu chuyển động nằm trong hộp ở giữa màn hình. Chạm “Đã hiểu” trước khi thao tác trên ảnh. Không chuyển tiếp sự kiện chạm xuống ảnh.
- Mặc định bật. Mỗi thao tác chỉ tự hiện một lần trên máy, tính từ lúc chạm “Đã hiểu”. Tắt rồi bật lại công tắc thì hiện lại từ đầu. Công tắc “Hướng dẫn thao tác” trong mục “Hướng dẫn” của menu ba chấm và trên lớp hướng dẫn dùng chung tùy chọn lưu trên thiết bị. “Xem lại hướng dẫn” mở lại thao tác hiện tại kể cả khi đã tắt tự động. “Xem từ đầu” cho phép xem lần lượt các hình mẫu mà không chuyển bước trên hồ sơ.
- Loại vết chỉ chọn một lần trước khi chụp, không hỏi lại phạm vi ảnh. Ảnh cũ và ảnh bệnh nhân gửi mặc định thấy trọn vết, đổi trong nút ba chấm.
- Vị trí tem do ứng dụng nhận, không có bước kéo góc. Khung lệch thì chụp lại, ảnh cũ thì chọn “Bỏ qua hiệu chuẩn”. Không vẽ thao tác minh họa lên ảnh bệnh nhân. Khi bật giảm chuyển động, dùng hình tĩnh và chỉ dẫn chữ.
- Kiểm thử luồng 5 ảnh bằng `scripts/kiem-thu/kiem-thu-nam-anh.cjs` với camera giả lập. Tạo ảnh hình học cho bài thử tem bằng `scripts/cong-cu/tao-anh-kiem-thu-tem.py` trong thư mục `kt-anh` của bản web.

### Vị trí nút thao tác

- Mỗi màn có tối đa một nút chính, nền navy `C.action` trên nền sáng, `C.primary` trên nền tối của buồng chụp. Nút bắt đầu việc ở `Screen topAction`, nút kết thúc bước ở `Screen footer` (mục 1.14).
- Nút “Quét mã bệnh nhân” chỉ hiện khi máy hỗ trợ quét và hồ sơ lưu trên máy. Các trường hợp khác mở danh sách bệnh nhân. Ở Bệnh nhân, Hình ảnh và Đánh giá, nút này nằm trong `PatientScanRow`, tách khỏi nút bộ lọc. Giữ nguyên nút dừng điều trị và các điều kiện an toàn.
- Trong Bệnh nhân, Hình ảnh và Đánh giá của bác sĩ, khi cuộn xuống qua nút lọc, đưa lối mở bộ lọc lên thanh tiêu đề. Cuộn lên để hiện lại hàng lọc nhanh. Chừa sẵn chiều rộng trên thanh tiêu đề để tránh đổi chiều cao khi cuộn. Giữ vị trí đọc khi đóng bảng hoặc áp dụng lại cùng tiêu chí. Khi đổi tiêu chí hoặc sắp xếp, đưa danh sách về đầu để hiện kết quả đầu tiên. Khi album đổi số cột, tránh để hàng lọc nhanh che nút lọc gốc.
- Dùng `Screen.footer` ngoài vùng cuộn, cùng nền màn hình, không viền hay bóng. Lề hàng nút lấy từ `footerEdge` trong `theme.ts`, không ghi số riêng ở từng màn:
  - Dưới: cách thanh hệ thống 12 dp; máy không có thanh hệ thống (vùng an toàn bằng 0) cách mép kính 24 dp, riêng màn thấp dưới 640 dp là 16 dp để không che nội dung. Công thức `max(vùng an toàn + 12, 24)`.
  - Hai bên: theo lề nội dung 16 dp. Khi nội dung phía trên sát mép và nút nằm ở góc màn (Gán vùng mô) dùng 24 dp, bằng lề dưới tối thiểu để góc nút cách đều góc bo của máy. Màn hẹp hơn 360 dp giữ 16 dp.
  - Giữa các nút: 12 dp. Nút tròn 52 dp, vùng chạm tối thiểu 48 dp.
  - Mốc đối chiếu: Material 3 `FloatingToolbarDefaults.ScreenOffset` 16 dp; Signal iOS (thanh sửa ảnh) lề dưới tối đa 28 pt trên máy có thanh Home, lề bên bằng lề dưới. Mức 24 dp là lựa chọn của ứng dụng trong khoảng này.
- Một nút chiếm hết chiều rộng nội dung. Với hai nút, dùng `BottomActionBar` chia phần còn lại theo tỷ lệ 40/60, cách nhau 12 dp. Nút phụ ở trái, nút chính ở phải. Nút cao tối thiểu 52 dp. Nhãn nào không vừa một dòng thì thanh tự xếp dọc cả hàng, nút chính ở dưới.
- Thao tác riêng của từng thẻ nằm cạnh nội dung dưới dạng liên kết. Nút chung của bộ ảnh phải dùng đúng bộ ảnh đang hiển thị, cùng quyền sửa và điều kiện khóa như trong thẻ.
- Buồng chụp đặt nút chụp ở giữa. Chỉ nâng tâm nút chụp và vùng chạm của nó lên 16 dp. Hiệu chuẩn và đánh dấu dùng bố cục nút của biểu mẫu trên nền tối.
- Khi vuốt quá 10 dp, hủy lần nhấn. Chặn nhấn lặp trong 350 ms giữa các bước, tiếp tục dùng trạng thái bận trong khi lưu. Không trì hoãn nút dừng điều trị.

### 1.3 Màn sáng của ba vai trò

Các quy tắc sau được chốt ở giao diện bác sĩ và áp dụng cho cả bệnh nhân, quản trị viên từ 22/12/2026. Buồng chụp và đánh dấu giữ nền tối, chữ nhắc thao tác 18 và kích thước vùng ảnh hiện có.

- Danh sách tra cứu dài (Bệnh nhân, Đánh giá, Máy) dùng hàng phẳng phân cách bằng đường mảnh. Nhóm lối vào và nhóm việc (`FlatRows`, `ListCard`) nằm trong một thẻ bóng. Mỗi hàng mở đúng một mục. Tên chính bên trái, ngày bên phải. Vị trí và thời điểm chụp cùng dòng phụ khi đủ chỗ. Trạng thái có chữ, màu chỉ hỗ trợ. Không cắt tên khi tăng cỡ chữ.
- Thẻ trắng bo 16 dp theo `groupCard`, bóng bậc 1; khối chính bo 20 dp (mục 1.10, 3.4). Ẩn nhóm công việc khi trống.
- Font Plasma Pro Sans (mục 3.1). Cỡ hiển thị do `displaySize` trong `theme.ts` tính, gồm hệ số vai trò và phần bù theo font. Màn hình chỉ chọn token `T`, không tự bù. Giữ khả năng phóng chữ của hệ điều hành.
- Nút quay lại bên trái trở về cấp vừa mở. Nút × bên phải đóng lớp phủ. Vòng tròn 40 dp, vùng chạm 48 dp. Hướng dẫn ở cấp đầu chỉ có ×, các cấp sau giữ lịch sử, từ khóa và vị trí cuộn. Màn độc lập như Việc cần làm có nút quay lại.
- Màn chi tiết truyền hồ sơ vào `Header.identity` để hiện thông tin theo vai trò. Với bác sĩ, dùng thời điểm tạo hồ sơ nếu có, kèm vị trí vết. Mã hồ sơ nội bộ không xuất hiện trong nội dung, nhãn trợ năng, tìm kiếm hoặc xác nhận. Không nhắc lại vị trí khi tiêu đề đã nêu. Biểu mẫu giữ tên chức năng, hiển thị số bước và tên bước. Đưa phiên bản, đợt khảo sát vào dòng phụ.
- Chừa khoảng trống theo chiều cao thực của thanh điều hướng khi chữ xuống dòng. Thử `scripts/kiem-thu/kiem-thu-danh-sach-bac-si.cjs` với bản web cục bộ cùng `kiem-thu-quet-benh-nhan.cjs`, `kiem-thu-bo-anh-khao-sat.cjs` và `kiem-thu-thong-bao.cjs`. Kiểm tra bàn phím và chữ lớn trên Android thật trước khi đánh giá thao tác tại bệnh viện.

### 1.4 Nhóm thời gian trong danh sách lịch sử

Chỉ dùng cho việc đã xảy ra: ba màn tra cứu của bác sĩ, phiên đã thực hiện của bệnh nhân, lỗi đồng bộ của quản trị viên. Lịch điều trị sắp tới xếp theo ngày, không dùng các nhóm này.

- Tính theo lịch Việt Nam. Nhóm đầu (hôm nay) ghi “Hôm nay” trong danh sách bệnh nhân của bác sĩ, “Vừa thực hiện” ở các danh sách còn lại, “3 ngày qua” là 1 đến 3 ngày trước, “7 ngày qua” là 4 đến 7 ngày trước, “Gần đây” là các ngày cũ hơn. Ẩn nhóm trống. Tên nhóm `T.titleM` đậm, số mục sau lọc `T.small` màu xám. Danh sách nằm thẳng trên nền, không có thẻ ngoài, chỉ có đường mảnh giữa hai hàng (`ActivityCard`). Khi lọc theo bệnh nhân đã quét, hiện thời điểm tạo hồ sơ nếu có và nút “Bỏ chọn bệnh nhân”. Nút này bỏ hồ sơ, vết thương và lần chụp đang chọn, giữ các tiêu chí độc lập và thẻ đang xem. Khi không có kết quả, “Xóa tất cả bộ lọc” bỏ mọi tiêu chí. Hình ảnh và Đánh giá giữ thẻ đang xem. Bệnh nhân về “Tất cả” và trang đầu.
- Hồ sơ mặc định theo cập nhật gần nhất. Xếp trước khi phân trang và đếm trên toàn bộ kết quả. Chỉ mở xem không làm đổi nhóm. Chọn cách sắp xếp khác thì ưu tiên thứ tự đã chọn. Khi chọn “Còn việc”, ghi lý do ở từng hồ sơ.
- Đánh giá nhóm, sắp xếp và lọc theo ngày chụp của bộ ảnh, hoặc ngày đánh giá khi không có ảnh. Thẻ “Cần đánh giá” đưa việc từ các ngày trước lên nhóm “Chờ từ trước” (lâu nhất trước), rồi đến “Hôm nay”. Phiếu chưa xong và xác nhận lại dùng cùng ký hiệu, viền với album, kèm chữ màu, không dùng Chip. Mỗi hàng có ảnh nhận diện 3:4, vị trí vết đứng trước, dòng hồ sơ bên dưới. Phiếu đã lưu ghi diện tích và mức thay đổi bằng số, không gắn nhãn tiến triển.
- Hình ảnh dùng một album theo bộ ảnh với khung 3:4, ba cột trên điện thoại, giảm số cột khi chữ lớn. Chú thích ghi vị trí vết và thời điểm (hồ sơ nằm trong nhãn trợ năng và màn Xem ảnh); chỉ ghi số ảnh khi bộ chưa đủ 5. Việc còn lại hiện bằng ký hiệu ở góc ảnh theo `EVALUATION_TODO`: vòng rỗng xám (chưa đánh giá), bút xanh kèm viền nét đứt (chưa hoàn tất), dấu chấm than cam kèm viền liền (xác nhận lại). “Chú giải” thu gọn trên một dòng, mở ra mỗi trạng thái một dòng. “Từng ảnh” nằm trong menu ba chấm; lọc kiểm chứng và điều kiện xuất chỉ hiện ở chế độ này. Mỗi nhóm chỉ có một đường bao kể cả khi ảnh trải trên nhiều hàng. Cảnh báo nằm dưới ảnh, tránh che vùng cần xem. Chế độ bộ ảnh tính mỗi bộ một lần, theo thời gian chụp ảnh đầu tiên của bộ mới. Ảnh chưa rõ ngày chụp dùng ngày tải lên để xếp và vẫn ghi rõ ngày chụp chưa rõ.

- Trên mỗi thẻ bệnh nhân của bác sĩ, ghi “Cập nhật” kèm mốc rút gọn (giờ hoặc “hôm nay” trong ngày, ngày tháng nếu cũ hơn; chưa có thì “Cập nhật chưa rõ”). Dòng đầu là giới tính và tuổi, rồi ghi chú nhận diện (nếu có), vị trí vết chính, vị trí thứ hai. Ảnh vết `size.patientPhoto` (72) là dấu hiệu nhận ra bệnh nhân, chỉ thuộc vị trí chính. Hồ sơ dễ nhầm có thêm dòng cam “Có hồ sơ tương tự, xem kỹ ảnh vết”. Khi thiếu ảnh, hiện biểu tượng trống. Nút “Xem thêm … vết khác” và “Thu gọn” tách khỏi vùng mở hồ sơ. Trong “Còn việc”, nhóm công việc theo vị trí vết thương. Nhãn trợ năng đọc đủ giới, tuổi, vị trí vết, cảnh báo tương tự, lần cập nhật gần nhất (đủ ngày và giờ) và tổng số vết. Dùng cùng dữ liệu cập nhật trên Trang chủ, danh sách, kết quả lọc, mọi cách sắp xếp và hồ sơ lưu trữ. Ngày khám là thông tin riêng.
- Đánh giá căn phải mốc thời gian bằng chữ 13 Regular màu xám. Hôm nay hiện HH:mm nếu có giờ thực. Trong lịch sử bệnh nhân và biểu đồ, hiện thêm giây khi hai bộ trùng phút. Từ 1 đến 7 ngày trước hiện DD/MM. Cũ hơn hiện DD/MM/YYYY. Ảnh chụp hôm nay không lặp ngày dưới ảnh, các nhóm ảnh khác hiện DD/MM. Hiện giờ chụp khi có và giữ cảnh báo ngày chưa rõ. Khi lọc theo bệnh nhân đã quét, giữ ngày đầy đủ. Trình đọc màn hình vẫn có ngày đầy đủ.

### 1.5 Ngày giờ trong hồ sơ bác sĩ

Trong hồ sơ bệnh nhân và hồ sơ vết thương, dùng “Hôm nay”, DD/MM cho 1 đến 7 ngày trước và DD/MM/YYYY cho mốc cũ hơn. Nếu có giờ thực, ghép HH:mm theo giờ Việt Nam của cùng bộ ảnh. Dưới tiêu đề ngày chỉ hiện giờ chụp mỗi bộ. Không tự thêm giờ cho dữ liệu chỉ có ngày. Giữ đầy đủ ngày hẹn, thời hạn phác đồ và nhật ký thay đổi.

### 1.6 Chuẩn chung cho Bác sĩ, Bệnh nhân và Quản trị viên

Ba vai trò dùng cùng màu, cỡ chữ, khoảng cách, tiêu đề, thẻ, nút, tab, danh sách, bộ lọc và hộp xác nhận. Khác biệt chỉ nằm ở nội dung, quyền và nhiệm vụ. Bác sĩ xử lý chuyên môn. Bệnh nhân cần câu ngắn, việc kế tiếp rõ và ít lựa chọn. Quản trị viên cần cái nhìn tổng quan, tra cứu nhanh và quản lý.

| Loại màn | Khung dùng chung | Ghi chú |
| --- | --- | --- |
| Tab chính | `Header` có tiêu đề bên trái, `rightInline`, `TabActions` (trợ giúp, menu ba chấm; bệnh nhân và quản trị viên có thêm chuông) | Thao tác ít dùng nằm trong menu. Bác sĩ không có chuông vì việc đã nằm trong Trang chủ |
| Trang chủ | `HomeBar`, `HomeAlert` (`HomeShell.tsx`), `LeadBlock`, `FlatRow` (`Lead.tsx`): nút bắt đầu việc nếu có, cảnh báo, việc cần làm, nội dung chính | Ẩn cảnh báo khi không có. Mỗi vai trò tự chọn thứ tự nội dung sau cảnh báo. Bệnh nhân không dùng truy cập nhanh và hỗ trợ (mục 1.8) |
| Chi tiết, biểu mẫu | `Header back`, `help`, `identity` nếu gắn với bệnh nhân hoặc vết thương | Cần menu ba chấm thì dùng `MoreMenu`, không dùng `TabActions` vì ba nút sẽ đè tiêu đề |
| Danh sách tra cứu | `SearchRow`, `ActiveFilters`, `FilterSheet`, nhóm, `LookupRow` | Phân biệt "chưa có dữ liệu" với "không tìm thấy". Khi không tìm thấy, có nút xóa tìm kiếm và bộ lọc |
| Phần có tiêu đề | `Section` | Không lồng thêm thẻ khi nội dung đã là danh sách |
| Quy trình nhiều bước | Dòng "Bước 2/4 · Tên bước" và `StepRow compact` | Không viết tên bước dưới từng vạch vì chữ bị ngắt trên màn hẹp |
| Hướng dẫn | `HelpButton`, `Guide` theo vai trò: bài ngắn, sau đó là hướng dẫn đầy đủ | Nội dung ở `doctorHelp.ts`, `patientHelp.ts`, `adminHelp.ts` |
| Cài đặt | `AccountScreen` | Một màn cho ba vai trò, hiện mục theo quyền |
| Thang đau 0 đến 10 | `PainScale` | Báo bất thường và cảm giác sau phiên |
| Ảnh | `PhotoGallery`, `PhotoPreview` | Quyền xem ảnh và chi tiết kỹ thuật do màn gọi quyết định |
| Vết thương | `DoctorWound`, `PatientWoundDashboard`: một trang, không chia tab | Xem mục 1.7 |
| Sau khi lưu phiếu | `SavedResult` | Một màn: cặp ảnh, thay đổi diện tích, mục khác phiếu trước. Bản đầy đủ thêm thẻ "Cho bệnh nhân xem" (ảnh chính diện và lời dặn, mặc định tắt) |

Quy tắc riêng cho bệnh nhân:

- Không kết luận vết thương liền hoặc nặng hơn từ diện tích. Không hiện điểm tiến triển. Nhận xét chỉ lấy từ bác sĩ.
- Không hiện mã giao thức, tên lệnh hoặc dữ liệu cấu hình. Dùng "nạp phác đồ", "máy đã nhận phác đồ".
- Phần đã lưu trên máy phải nói rõ là chỉ lưu trên máy, không ghi "đã gửi bác sĩ". Tình huống khẩn cấp hướng tới 115 hoặc cơ sở y tế.
- Không tự thêm hướng dẫn điều trị hoặc thông số thiết bị.

Quy tắc riêng cho quản trị viên:

- Chỉ hiện mã hồ sơ. Không hiện họ tên bệnh nhân và dữ liệu lâm sàng.
- Khóa tài khoản, thu quyền, xóa và khôi phục dữ liệu nằm trong menu ba chấm hoặc mục mở rộng, dùng kiểu `danger`, không đặt cạnh nút dùng thường xuyên. Hộp xác nhận nêu đúng đối tượng và hậu quả, nút xác nhận lặp lại động từ.
- Đánh dấu lỗi đã xử lý chỉ có trong màn chi tiết, sau khi đã xem nội dung lỗi.

### 1.7 Màn theo dõi vết thương (26/12/2026)

Thứ tự nội dung: ảnh lần đầu cạnh ảnh gần nhất, thay đổi diện tích, thẻ phác đồ (chỉ bản đầy đủ), danh sách lần khám. Màn của bệnh nhân đặt lời dặn của bác sĩ và phiên tiếp theo lên trước ảnh.

- Hai bản ứng dụng dùng chung một màn. Bản đầy đủ thêm đúng một thẻ `WoundPlanCard` theo `features.plan`, chạm mở màn `/wound-plan`. Không viết màn riêng cho từng bản.
- `PhotoPair` (`src/components/images/PhotoPair.tsx`) hiện ảnh trọn khung, không cắt. Một lần chụp thì hiện một ảnh. Chạm trần chiều cao thì khung thu cả hai chiều và đứng giữa, không hở dải tối.
- `ChangeSummary` chỉ hiện phần trăm khi hai lần đo so được với nhau. Thiếu số đo hoặc khác cách đo thì nêu lý do. Mũi tên chỉ chiều tăng giảm của diện tích, dùng màu trung tính, không phải kết luận liền hay nặng.
- Không gắn nhãn "Cải thiện", "Xấu đi" ở màn tóm tắt. Nhận định diễn biến do bác sĩ ghi và chỉ đọc trong phiếu. Bệnh nhân không thấy nhận định này và không thấy phần trăm tăng giảm, vì vết nhỏ đi chưa chắc là tốt hơn (người dùng chốt 26/12/2026).
- Nút chính ở đầu màn (`Screen topAction`) theo việc còn thiếu của lần khám gần nhất (`visitFooter`). Khi việc đó không phải là chụp, có thêm nút phụ "Chụp".
- Việc ít dùng nằm trong menu ba chấm: lịch sử đầy đủ, đánh dấu đã liền, kết thúc, mở lại theo dõi. Vết đã kết thúc hiện thêm nút "Mở lại theo dõi" ngay trên màn.
- "Cần tái khám" do bác sĩ đặt, ngày hẹn không bắt buộc, và tự hết khi lưu lần khám mới của vết đó (`revisitFlagged` trong `src/lib/wound/woundStatus.ts`).
- Không hiện thẻ trống khi trạng thái trống khác đã nói cùng nội dung.
- Màn so sánh dùng nền tối (`SurfaceContext` = `stage`), kết quả nằm ở tiêu đề.

Biểu đồ tròn tỷ lệ mô (`TissueDonut`, `src/lib/measure/tissueChart.ts`) chỉ hiện với bác sĩ. Mỗi lát có tên và số bên cạnh. Phần chưa khoanh là lát "Chưa phân loại", không quy thành 100%. Không vẽ khi vùng mô chồng nhau hoặc nằm ngoài bờ vết. Phiếu đã lưu đọc số trong phiếu, không đọc lại từ ảnh.

### Tab trong màn và xem ảnh

Ba vai trò dùng chung `Segmented` cho các tab bên trong màn. Màn vết thương (mục 1.7) và Hồ sơ của bệnh nhân không có tab: các phần xếp trên một trang. Danh sách dài hiện 3 dòng gần nhất rồi “Xem tất cả N lần” mở tại chỗ. Bộ lọc loại trừ nhau ở đầu màn (Lịch sử vết, Dữ liệu) cũng dùng `Segmented`. Thiết bị tách Tổng quan và Nhật ký. Giữ nội dung ghi chú khi đổi tab.

Dùng `PhotoGallery` cho album, hồ sơ vết thương và bộ ảnh. Dùng `PhotoPreview` cho ảnh đơn. Chạm ảnh hoặc biểu tượng ở góc trên bên phải để mở toàn màn hình. Nút “Xem chi tiết” đặt ở cuối màn xem ảnh của bác sĩ. Ảnh bổ sung trong bộ có nút “Về ảnh đại diện”.

Ảnh nằm trọn trong khung nền tối. Khi xem toàn màn hình, chạm để ẩn hoặc hiện các nút. Vuốt ngang ở 1× để đổi ảnh trong danh sách hiện tại. Khi đã phóng to, kéo để di chuyển ảnh. Chỉ cắt ảnh ở ô thu nhỏ. Khi có lớp đánh dấu, ảnh và nhãn dùng chung khung đúng tỷ lệ và cùng phép biến đổi. Nút phóng giữ chỗ đang xem, về 1× thì ảnh nằm giữa. Nút đóng nằm bên phải cửa sổ, nút quay lại nằm bên trái màn hình điều hướng.

### 1.8 Màn điều trị của bệnh nhân (26/12/2026)

- Nạp phác đồ có ba bước, mỗi bước một màn và một nút chính ở chân màn: "Đọc phác đồ" (nút "Tôi đã đọc"), "Nối máy và nạp" ("Kết nối", rồi "Nạp phác đồ vào máy"), "Bắt đầu trên máy" (không có nút, máy chạy thì tự sang đồng hồ). Tên bước là tiêu đề màn, kèm `StepRow compact`, không thêm dòng "Bước x/y" và không dùng thanh trạng thái thiết bị.
- Máy xác nhận nhận phác đồ thì tự sang màn theo dõi. Chỉ ghi "Máy đã nhận phác đồ" khi có bản ghi lần nạp được xác nhận.
- "Ngắt kết nối" nằm trong menu ba chấm.
- Phác đồ và Trang chủ đặt ngày điều trị lên trước: `NextSession`, dải `WeekStrip` (dấu tích đã làm, chấm có lịch, dấu hỏi chưa hoàn thành hoặc chưa đủ dữ liệu; không tự ghi "bỏ lỡ"), `ProgressLine`. Lịch cả đợt, tái khám và thông số nằm trong mục mở rộng. Không dùng chuỗi ngày hay huy hiệu.
- Không hiện cho bệnh nhân: lý do sửa hoặc gia hạn phác đồ, mức độ vết thương.
- Trang chủ không có "Truy cập nhanh" và "Hỗ trợ" vì đã có thanh tab và menu. Vị trí của "Báo bất thường" ở mục 1.13.
- Phác đồ của một vết có một màn gốc (`wound-plan`): “Đổi thông số”, “Gia hạn” hoặc “Tiếp tục phác đồ” nằm ở đầu màn, tạm dừng và kết thúc nằm trong menu ba chấm của thẻ. Chi tiết phác đồ chỉ để đọc, dùng cùng bố cục với màn của bệnh nhân (`NextSession`, `WeekCard`, `ProgressLine`, ghi chú, mục mở rộng), thêm dòng trạng thái kèm ngày bệnh nhân đã đọc, "Kết quả từng phiên" (chỉ nêu nhóm khác 0) và "Lịch sử thay đổi". Mục "Xóa phác đồ" chỉ hiện khi xóa được. "Đang áp dụng" dùng màu info.
- Bệnh nhân thấy đường diện tích qua các lần đo (số và ngày) ở màn vết thương; không thấy mức chênh lệch, phần trăm hay nhãn cải thiện, xấu đi.

### 1.9 Thông tin hiển thị và từ ngữ chung (26/12/2026)

- Mỗi bản ghi chỉ có một màn gốc. Lịch sử vết thương của bác sĩ là dòng thời gian; mỗi dòng mở màn gốc của ảnh, phiếu, phiên hoặc phác đồ. Không tạo thêm màn xem lại cho cùng dữ liệu.
- Tên màn (27/12/2026):
  - Một dòng ở máy rộng 320 dp, chữ 100%: không quá 224 dp, khoảng 16 ký tự.
  - Màn để xem là danh từ ("Hồ sơ", "Lịch sử vết"). Màn để làm bắt đầu bằng động từ ("Tạo phác đồ", "Sửa vị trí").
  - Tên riêng luôn ngắn (mã máy, tên phác đồ) được làm tên màn. Tên có thể dài như vị trí vết thì nằm ở dòng nhận diện bên dưới. Chi tiết ảnh là ngoại lệ, dùng vị trí vết làm tên màn.
  - Không lặp lại dòng nhận diện, tab hoặc tiêu đề nhóm ngay bên dưới.
  - Nhãn mở màn và tên màn dùng chung từ khóa; nhãn tab được ngắn hơn.
  - Hai loại màn khác nhau của một vai trò không dùng chung tên.
- Người dùng nhận ra hồ sơ và ảnh theo nội dung, không theo mã: bác sĩ thấy giới tính, tuổi (`patientTitle`) cùng vị trí và ảnh vết, không thấy mã nội bộ hay ngày tạo hồ sơ; ảnh gọi theo ngày chụp và góc chụp; bệnh nhân thấy vị trí vết. Mã vết chỉ xuất hiện khi hai vết của một người trùng vị trí (`woundDisplayName`). Quản trị viên chỉ thấy mã.
- Giới, tuổi và ảnh vết không phải thông tin định danh, hai người có thể trùng. `similarRecords` (`src/lib/patient/patientMatch.ts`) tìm hồ sơ cùng bác sĩ, cùng vị trí vết, không khác giới, chênh không quá 10 tuổi để nhắc so ảnh. Ngưỡng 10 tuổi là đề xuất.
- Trước khi lưu phác đồ và trước khi giao máy, hỏi “Đúng bệnh nhân này?” bằng `PatientCheck`: ảnh vết lớn, giới, tuổi, vị trí, lần khám gần nhất; có hồ sơ tương tự thì đặt ảnh cạnh nhau. “Chưa chắc” không lưu và giữ dữ liệu đã nhập. Không dùng hộp này cho việc khác, vì hỏi nhiều thì bác sĩ bấm theo thói quen. Hộp gia hạn và tiếp tục phác đồ chỉ thêm hàng `PatientRow`.
- Bệnh nhân trả lời “Đây có phải vết thương của bạn?” (`OwnWoundQuestion`) trước khi xác nhận đã đọc phác đồ mới. Chỉ hiện ảnh bác sĩ đã cho xem. Trả lời “Không” rồi báo thì phác đồ khóa tới khi bác sĩ trả lời ở màn báo cáo bằng một trong hai nút “Sai vết, kết thúc phác đồ” và “Phác đồ đúng vết”, cả hai đều hỏi xác nhận.
- Thông tin phục vụ nghiên cứu (điều kiện xuất, kiểm chứng, AI) nằm trong mục mở rộng "Dữ liệu nghiên cứu", đóng sẵn ở bản đầy đủ và mở sẵn ở bản thu thập. Không có dữ liệu thì không hiện dòng trống.
- Ngày đứng trước giờ.
- "Phác đồ" là kế hoạch điều trị. "Buổi điều trị" là lần hẹn trong lịch. Một lần máy chạy gọi là "lần điều trị" với bệnh nhân, "phiên" với bác sĩ và quản trị viên. Không dùng "đợt điều trị", "liệu trình" cho phác đồ.
- "Máy" là máy plasma, "điện thoại" là nơi lưu hồ sơ. Không dùng "thiết bị" cho cả hai.
- "Lần khám" thay cho "lần ghi nhận", "lượt khám". "Tái khám" thay cho "tái đánh giá với bác sĩ" ở màn của bệnh nhân. Vết thương "liền", không dùng "lành".
- "Chạm" là thao tác trong ứng dụng. "Bấm" dành cho nút trên máy và nút chụp.
- Câu báo nói việc đã xảy ra rồi đến việc cần làm: "Không gửi được ảnh. Hãy kiểm tra mạng rồi thử lại." Dùng "Không thành công" thay "Thất bại", "Không còn" thay "không khả dụng". Mỗi câu một ý, không dùng dấu chấm phẩy.
- Bệnh nhân được dặn "gọi bác sĩ". Không viết như thể ứng dụng tự báo cho bác sĩ khi hồ sơ chỉ lưu trên điện thoại.
- Tên nút trích trong hướng dẫn phải trùng nhãn đang hiện.
- "Ảnh đại diện" là ảnh dùng để đo và đánh giá; "ảnh bìa" chỉ là ảnh hiển thị đầu bộ. Không dùng lẫn.
- Bo góc lấy từ `radius`, cỡ chữ lấy từ `T`. ESLint báo lỗi khi viết số trực tiếp (`no-restricted-syntax` trong `eslint.config.js`).

### 1.10 Ba mức thông tin, ngày của bệnh nhân và logo (26/12/2026)

Ba mức thông tin trên mỗi màn (cập nhật 27/12/2026):

| Mức | Trả lời câu hỏi | Trình bày | Số lượng |
|---|---|---|---|
| 1 | Cần làm hoặc biết gì trước | `LeadBlock` nền màu theo mục 1.11, hoặc `MainCard`: thẻ lớn, ảnh hết chiều ngang, số lớn nhất màn, bo 20 | Một khối, không thu gọn được |
| 2 | Chi tiết và lối vào | `Card`, `FoldCard`, `FlatRows`, `ListCard`: thẻ bóng nhỏ hơn, tiêu đề `T.body`, cách nhau 12 dưới một tiêu đề nhóm | Không giới hạn, mỗi nhóm một thẻ |
| 3 | Đọc thêm | Chữ nhỏ trên nền: người ghi, phiên bản, giải thích, trạng thái trống; danh sách dữ liệu dài | Không giới hạn |

- Không đặt hai khối mức 1 trên một màn. Màn danh sách và biểu mẫu nhập chữ có thể không có khối mức 1.
- Mọi giá trị trong thẻ chi tiết đậm như nhau. Không in mờ, không in đậm chọn lọc.
- Hồ sơ một vết: vết là khối chính. Màn vết thương: cặp ảnh và diện tích. Phiếu đánh giá: ảnh, diện tích, tiến triển, dấu hiệu nghi nhiễm trùng. Báo cáo bất thường: nội dung báo cáo trên nền cam. Hướng dẫn của bác sĩ: phần học chụp.
- Cách kiểm: làm mờ ảnh chụp màn. Khối chính phải nổi hơn hẳn các thẻ còn lại.

Ẩn và hiện (27/12/2026), hỏi lần lượt:

1. Bỏ sót thì có thể chụp nhầm vết, kê sai hoặc sót dấu hiệu? Luôn hiện: bệnh nhân, vị trí vết, cảnh báo, lỗi, câu còn thiếu, nút chính, khối mức 1. Dấu hiệu nghi nhiễm trùng hiện cả khi “Không ghi nhận”.
2. Lần mở nào cũng cần đọc? Mở sẵn, cho thu (`FoldCard`, `QuestionCard`): biểu đồ diện tích, nền vết, bờ vết, da và triệu chứng, câu hỏi của phiếu.
3. Chỉ thỉnh thoảng cần? Đóng sẵn (`Disclosure`): thông tin kỹ thuật, lịch sử sửa.

Thẻ đã thu còn tên và tóm tắt. Màn có nhiều thẻ thu được thì có “Thu gọn tất cả”. Biểu đồ diện tích ở màn vết thương mở sẵn khi có từ hai lần đo.

Ngày ở màn của bệnh nhân lấy từ `src/lib/patient/patientDate.ts`:

- Sắp tới: "Hôm nay, thứ ba 22/12", "Ngày mai, thứ tư 23/12", sau đó "Thứ sáu, 25/12". Khác năm hiện tại thì thêm năm.
- Đã qua: "6/12, 16 ngày trước".
- Bác sĩ và quản trị viên giữ định dạng ở mục 1.5.

Màu và logo:

- `C.action` (navy) dành cho nút chính. Khối mức 1 dùng màu ở mục 1.11. `C.primary` (xanh) dành cho liên kết, mục đang chọn và nút trong buồng chụp nền tối.
- Biểu tượng là hình đặc, vẽ bằng `AppIcon` (`src/components/base/AppIcon.tsx`), hình nằm trong `src/theme.icons.ts` do `scripts/cong-cu/tao-hinh-bieu-tuong.cjs` sinh từ bộ Phosphor. Nét thường (`line`) chỉ dùng cho tab chưa chọn, nút trợ giúp và chuông trên thanh tiêu đề. Hình rỗng chỉ dùng cho ô chưa chọn và trạng thái chưa có gì. Máy Plasma giữ hình tự vẽ có dây.
- Mỗi việc một hình ở mọi màn: Khảo sát tiêu chí `criteria-survey`, Góp ý ứng dụng `chatbox-ellipses-outline`, Đánh giá và phiếu `assessment-list`, Phác đồ `treatment-plan`, Bệnh nền và thuốc `comorbidity`, Báo bất thường `warning-outline`, Báo sự cố máy `device-fault`, Lời dặn và ghi chú `note`, Hồ sơ `patient-record`, chụp và chụp lại `camera`, Dữ liệu `server-outline`, Chỉnh đường viền `capture-edit-outline`, Khoanh thủ công `capture-draw-outline`, Tem `scan-outline`, Chiều dài `resize-outline`, Nhập số đo tay `keypad-outline`, Chạm hoặc thao tác trên ảnh `capture-tap`. Trong bảng ô, hình bám mép trên để thẳng hàng.
- Logo chỉ xuất hiện ở biểu tượng cài đặt, màn mở đầu, màn chọn vai trò và đầu thanh bên của màn rộng. Không đặt logo trong nội dung. Hình vẽ ở `AppMark.tsx` phải khớp `scripts/cong-cu/tao-bieu-tuong.cjs`.

### 1.11 Nghĩa của màu (26/12/2026)

Mỗi màu có một nghĩa ở cả ba vai trò:

| Màu | Nghĩa | `LeadBlock` |
|---|---|---|
| Xanh nhạt `C.todaySoft` | Việc hôm nay | `today` |
| Trắng | Việc sắp tới, thông tin thường | `next` |
| Xanh lục | Đã xong | `done` |
| Cam nhạt `C.amberSoft` | Báo cáo bất thường, việc cần xử lý | `attention` |
| Đỏ nhạt `C.redSoft` | Khẩn cấp, máy báo lỗi | `danger` |
| Navy `C.action` | Nút chính, chữ tiêu đề | không dùng làm nền khối |

- Màu luôn đi kèm chữ. `LeadBlock` bắt buộc có `eyebrow` và biểu tượng, để người khó phân biệt màu vẫn hiểu.
- Không tô cam hoặc đỏ cho việc bình thường như lịch khám, phiên bản phác đồ hay hồ sơ lưu trên điện thoại.
- Nền navy còn giữ ở thanh bên màn rộng và bảng đếm giờ khi máy đang chạy (`session-monitor`), vì hai chỗ này không phải thông báo.
- Không có tông tím. Chuỗi thứ hai trong biểu đồ phân biệt bằng nét và nhãn.

### 1.12 Lịch và thanh tab của bệnh nhân (26/12/2026)

- Lịch (`CareCalendar`) mở ra ở tuần này. "Cả tháng" mở rộng thành lưới tháng ngay tại chỗ, không sang màn khác. Lịch nằm thẳng trên nền, không có thẻ. Mũi tên lật tuần hoặc tháng, "Về hôm nay" chỉ hiện khi đã lật đi.
- Mỗi ngày chỉ có dấu khi có việc: dấu tích là đã làm, chấm là có buổi điều trị, dấu hỏi là chưa đủ dữ liệu, dấu nhân là đã hoãn hoặc hủy, tờ lịch là tái khám. Ngày nghỉ để trống. Chú giải chỉ nêu dấu đang có.
- Hôm nay có nền `C.todaySoft`, ngày đang chọn có viền `C.primary`. Khối mức 1 dưới lịch là việc của ngày đang chọn, nên màn vẫn chỉ có một khối.
- "Tiếp theo" liệt kê ba ngày có việc gần nhất, lấy từ toàn bộ lịch. Không cắt theo số ngày, vì cắt làm danh sách bỏ sót buổi.
- Khối nền xanh "việc hôm nay" kèm nút làm chỉ có ở “Trang chủ”. Ở tab Lịch, hôm nay là một ngày như mọi ngày: thẻ trắng, tên việc, vị trí; chạm thẻ để sang “Trang chủ”.
- “Trang chủ” không lặp lại dải tuần. Màn này trả lời "hôm nay làm gì", tab Lịch trả lời "ngày nào làm gì".
- Thanh tab xếp theo thứ tự dùng trong ngày: Trang chủ, Lịch, Máy plasma, Hồ sơ. Cách chia bề rộng ở mục 1.14.

### 1.13 Giảm cuộn (26/12/2026)

Màn chính của mỗi tab phải trả lời xong câu hỏi của nó trong màn hình đầu ở cỡ 390 x 844. Cuộn chỉ để tra cứu.

- Thẻ bóng gom theo nhóm, không tách mỗi hàng một thẻ. Danh sách dữ liệu dài nằm thẳng trên nền.
- Một giá trị ngắn đặt ở bên phải của hàng (`FlatRow value`), không xuống dòng phụ.
- Cả thẻ dẫn tới một nơi thì chạm cả thẻ, kèm mũi tên. Không thêm một dòng liên kết riêng.
- Không nêu nhóm bằng 0, không ghi điều tiêu đề đã nói, không giữ thẻ chỉ để báo "chưa có".
- Đã có dữ liệu thì hiện tóm tắt kèm nút sửa, không mở sẵn biểu mẫu.
- Biểu mẫu dài: phần đã điền thu thành một dòng tóm tắt đủ giá trị. Phần thiếu hoặc sai luôn tự mở.
- "Báo bất thường" ở “Trang chủ” của bệnh nhân đứng ngay sau lời dặn, trước danh sách vết thương, và luôn nằm trên thanh tab, không phải cuộn.
- Kiểm bằng `scripts/kiem-thu/kiem-thu-do-cuon.cjs`.

### 1.14 Tổ chức theo việc và một ngôn ngữ trình bày (26/12/2026)

**Theo việc**

- Bác sĩ có ba tab: Trang chủ, Bệnh nhân, Máy plasma (bản thu thập: Dữ liệu). Bệnh nhân: Trang chủ, Lịch, Máy plasma, Hồ sơ. Quản trị: Trang chủ, Tài khoản, Máy, Dữ liệu, Lỗi. Hình ảnh và Đánh giá mở từ menu ba chấm của Bệnh nhân.
- "Trang chủ" có tối đa một khối "Làm trước", một danh sách việc (`doctorTodo.ts`) và một nút chính ở đầu màn: "Quét mã bệnh nhân". Tiêu đề là tên ứng dụng, dòng dưới là tên người dùng, không ghi ngày. Bác sĩ không có biểu tượng chuông; `/notifications` là màn "Việc cần làm". Dưới danh sách việc luôn có nhóm "Khảo sát" với hai dòng "Khảo sát tiêu chí" và "Góp ý ứng dụng" kèm tình trạng, ở cả hai bản; hồ sơ máy chủ chưa có khảo sát nên không hiện.
- Dòng trong "Việc cần làm": tên là vị trí vết hoặc mã máy, thời điểm ở bên phải (giờ nếu là hôm nay), dòng phụ thứ nhất là việc, dòng thứ hai là giới và tuổi; dòng theo mã máy thêm vị trí vết. Đầu dòng là ảnh vết, biểu tượng loại việc nằm ở góc ảnh (`WoundThumb`). "Làm trước" xếp máy báo lỗi, đau từ 7/10, rồi báo cáo còn lại. Mỗi nhóm hiện 3 việc rồi "Xem thêm N việc"; máy báo lỗi và đau nhiều luôn hiện đủ.
- Hồ sơ bệnh nhân không chia tab: cảnh báo, vết thương, ba dòng tra cứu, lần khám trước, một nút "Chụp lần khám mới". Từ hai vết thì chọn vết ở bảng mở từ đáy.
- Chụp, viền, vùng mô và phiếu là một chuỗi. Không mời "lưu nháp" trong chuỗi này. Ảnh và dấu tự lưu; thoát giữa chừng thì ghi "Chưa hoàn tất" và mở lại đúng bước dở.
- Phiếu hiện ngay dưới ảnh trong lần khám.
- Tạo phác đồ và đổi thông số đi cùng một luồng: Thông số, Trước khi kê, Xem lại; không có thanh tiến trình. Màn Thông số là một thẻ, mỗi thông số một dòng, không gom vào dòng "Khác", cùng thứ tự ở hai luồng; chạm dòng nào mở ô của dòng đó. Tạo mới: mục còn thiếu mở sẵn, nút cuối màn ghi "Còn thiếu N mục". Đổi thông số: mọi dòng thu gọn, chưa đổi gì thì không đi tiếp được.
- Màn xem lại cố định: luôn đủ mọi dòng, đúng thứ tự của màn Thông số, không tách khối "Giữ nguyên". Dòng đã đổi ghi "cũ → mới" màu cam tại chỗ. Số thay đổi là dòng phụ dưới tên phiên bản. Không nhập liệu ở màn này; chạm một dòng thì về màn Thông số với đúng dòng đó mở sẵn.
- "Trước khi kê" chỉ hỏi lại khi đổi liều hoặc tần suất; không cần hỏi thì dòng vẫn hiện, ghi "Không cần hỏi lại". Lý do đổi và ô xác nhận luôn bắt buộc.
- "Không thể đánh giá" ở hàng tiêu đề câu hỏi hiện chữ ngắn "Không rõ"; giá trị lưu và phiếu đã lưu ghi đủ. Lựa chọn này là viên bo tròn như các lựa chọn khác, chọn thì đổi nền đặc, không có dấu tích. Dấu đã trả lời là dấu tích trong hình tròn đặc xanh lá. Mũi tên chỉ dùng cho thu gọn.
- Vị trí nút chính (27/12/2026):
  - Đầu màn (`Screen topAction`), ngay dưới tiêu đề và cố định: nút bắt đầu việc ở màn vào và màn tra cứu, gồm Trang chủ, hồ sơ bệnh nhân, Vết thương. Nội dung các màn này ngắn dài khác nhau, đặt ở đáy thì nút tách khỏi nội dung.
  - Cuối màn (`Screen footer`): nút kết thúc bước, gồm tiếp tục, lưu, xác nhận, đánh dấu đã xử lý, nút chụp. Phải đọc hoặc điền xong mới bấm, và ngón cái với tới dễ hơn.
  - Khối màu cảnh báo ("Làm trước") đứng ngay dưới nút đầu màn, trước mọi danh sách.
- Màn để làm việc không phải cuộn để thấy nút chính. Màn để tra cứu được cuộn.
- Bảng chọn mở từ đáy, có nút đóng. Câu hỏi xác nhận và cảnh báo nằm giữa màn.

**Thanh tab**

- Mọi tab luôn có tên, kể cả tab chưa chọn. Tab đang chọn có nền hình viên thuốc sau biểu tượng.
- Bề rộng chia theo độ dài tên. Chỉ xuống hai dòng khi tổng các tên không vừa một hàng; không thu nhỏ chữ.
- Tên tab nói đúng nội dung của màn: màn "Lỗi đồng bộ" có tên tab "Lỗi", không phải "Đồng bộ".
- Khoảng cách giữa các nhóm trên màn: `GROUP_GAP` 28.

**Một ngôn ngữ trình bày, kể cả màn nhỏ**

| Phần | Quy tắc |
|---|---|
| Tiêu đề màn | `T.screenTitle`, đậm. Riêng lúc camera đang mở dùng `T.titleM` để nhường chỗ cho khung ngắm |
| Nhận diện | `IdentityLine` ngay dưới tiêu đề: bệnh nhân `T.small` đậm vừa, vị trí vết dòng kế tiếp màu nhạt. Không khung, không nền màu |
| Tiêu đề nhóm | `SectionTitle`, viết hoa chữ đầu, không viết hoa cả dòng |
| Dòng nội dung | Tên `T.body` đậm vừa, dòng phụ `T.small` màu nhạt, giá trị bên phải |
| Số đo chính | `T.stat` đậm; đồng hồ phiên theo cỡ vòng |
| Câu nhắc thao tác | `StepPrompt`, `T.body` đậm vừa |
| Độ đậm | 400, 600, 700. Không dùng 800 |
| Khoảng cách | Mục 3.2 |
| Câu hỏi của phiếu | Một câu một thẻ bóng, thu gọn được; câu thiếu có viền đỏ |

Các phần giữ nguyên tính năng: khung 3:4 và dải năm ảnh, cung chỉ hướng, vòng đếm trên nút chụp, năm chấm mô và Tẩy, phiếu ba nhóm điền trên năm màn, biểu đồ tròn tỷ lệ mô, ảnh lần đầu cạnh ảnh gần nhất, vòng "Còn lại" của phiên và nút dừng riêng.

## 2. Màu sắc

### 2.1 Màu gốc

Lấy từ `src/theme.ts`. Mọi cặp chữ và nền đạt tối thiểu 4,5:1 (kiểm trong `theme.contrast.test.ts`). Nghĩa của từng màu ở mục 1.11.

| Token | Mã | Dùng cho | Tương phản |
| --- | --- | --- | --- |
| `C.action` | #17324D | Nút chính | Chữ trắng 13,1:1 |
| `C.primary` | #1F67A3 | Liên kết, mục đang chọn, biểu tượng | Trên nền trắng 6,0:1 |
| `C.primarySoft` | #EAF3FA | Nền mục đang chọn, biểu tượng | `primary` trên nó 5,3:1 |
| `C.todaySoft` | #DCECF9 | Nền khối việc hôm nay | `primary` 4,9:1, `textBody` 10,5:1 |
| `C.bg` | #FFFFFF | Nền màn |  |
| `C.card` | #FFFFFF | Nền thẻ, ô chọn |  |
| `C.surfaceMuted` | #F1F5F9 | Nền ô số liệu, khối mã |  |
| `C.text` | #17324D | Tiêu đề, giá trị | 13,1:1 |
| `C.textBody` | #243447 | Thân bài (mặc định của `Text`) | 12,7:1 |
| `C.textSoft` | #526173 | Nhãn, mô tả | 6,3:1 |
| `C.textFaint` | #5B6B7E | Gợi ý, placeholder | 5,5:1 |
| `C.border` | #E2E8F0 | Vạch chia trong thẻ | Trang trí, không mang thông tin |
| `C.cardBorder` | #D6DEE8 | Viền khung nội dung, ô nhập | Trang trí, không mang thông tin |

### 2.2 Vai trò ngữ nghĩa (`semantic`)

| Vai trò | `fg` trên `bg` | `solid` (chữ trắng) | Nghĩa duy nhất | Ví dụ |
| --- | --- | --- | --- | --- |
| `success` | #1F7A50 trên #E6F4EC, 4,7:1 | #1F7A50 | Hoàn thành, đạt | Máy đã nhận phác đồ, phiên xong, đã có diện tích |
| `warning` | #9A5A12 trên #FBF0E2, 4,9:1 | không có | Cần chú ý, chưa nguy hiểm | Bỏ lỡ, buổi gián đoạn, ngoại tuyến, chưa đo, độ tin cậy AI thấp |
| `danger` | #B8323F trên #FBE9EB, 5,0:1 | #B8323F, 5,9:1 | Lỗi, nguy hiểm, không thể hoàn tác | NAK, lỗi trên máy, mức Nặng, nút Dừng chiếu, Xóa |
| `info` | #1F67A3 trên #EAF3FA, 5,3:1 | #1F67A3 | Đang diễn ra, thông tin có nhấn | Đang chiếu, phác đồ đang áp dụng, lịch hẹn, gợi ý của AI |
| `neutral` | #526173 trên #EDF1F5, 5,6:1 | không có | Không hoạt động, không mang trạng thái | Chưa kết nối, nháp, kết thúc, mức Nhẹ, nút bị khóa, ô số liệu |

Mỗi vai trò có thêm `bar` (vạch biểu đồ) và `tone` (tên tông để truyền vào `Chip`, `Notice`, `IconBadge`, `NumberTile`).

Quy tắc:

- `blue` (tông `primary`) không dùng cho trạng thái.
- Ô số liệu (`NumberTile`, `Stat`) mặc định `neutral`; chỉ đổi vai trò khi chính con số cần xử lý (bỏ lỡ > 0 thành `warning`, lỗi chưa xử lý > 0 thành `danger`).
- Một thẻ chỉ có một thông báo cho một sự kiện. Không đặt thông báo `success` và `warning` liền nhau cho cùng một việc.
- `Dữ liệu mô phỏng` (`SimBadge`) giữ tông `warning`: đây là lời nhắc thật cho người dùng.

## 3. Typography, spacing, radius, shadow, kích thước

### 3.1 Typography (`typeScale`)

Một họ chữ: Plasma Pro Sans, dựng từ Josefin Sans bằng `scripts/cong-cu/tao-font.py` (thêm chữ số cùng bề rộng, tăng chiều cao dòng cho dấu tiếng Việt; đổi tên vì giấy phép OFL giữ riêng tên gốc). Chữ thường của font này thấp hơn font hệ thống 15 đến 19% nên `faceSize` bù 17% cho cỡ từ 18 trở xuống và 12% cho cỡ lớn hơn. Chiều cao dòng tối thiểu 1,27 lần cỡ chữ. Buồng chụp trên máy hẹp dưới 340 dp bỏ phần bù (`CompactTextContext`) để khung ngắm không bị thu nhỏ. Ba độ đậm: 400 (Regular), 600 (Medium), 700 (Bold); `src/components/base/Text.tsx` tự chọn tệp. Không dùng 800. Mã cũ còn ghi 500, cùng tệp với 600; đổi thành 600 khi sửa tới chỗ đó. Chữ đơn cách `MONO` chỉ cho mã giao thức. Dùng token cỡ gốc trong component. `Text`, `TextInput` và `useScaledSize` áp dụng `displaySize` một lần. Cỡ tối thiểu là 14 trước khi áp dụng cỡ chữ trợ năng của thiết bị.

| Thành phần | Token gốc | Cỡ gốc | Chưa đăng nhập, buồng chụp | Trong phiên của ba vai trò |
| --- | --- | --- | --- | --- |
| Tiêu đề màn | `T.screenTitle` | 22 | 25 | 27 |
| Tiêu đề lớn | `T.titleL` | 20 | 22 | 25 |
| Tiêu đề nhóm | `T.titleM` | 18 | 21 | 22 |
| Nội dung, tên hồ sơ, nhãn | `T.body`, `T.cardTitle`, `T.label` | 16 | 19 | 21 |
| Mô tả | `T.small` | 15 | 18 | 19 |
| Chú thích | `T.caption` | 14 | 16 | 19 |

Hai cột cuối là cỡ vẽ ra sau `displaySize`, đã gồm phần bù của font.

- Chưa đăng nhập và phần thao tác buồng chụp có `FontScaleContext` riêng dùng 1,0. Bài học trước khi vào camera kế thừa cỡ trong phiên. Thanh tab dưới dùng 15 khi rộng dưới 420 và 16 từ 420 trở lên.
- Sau đăng nhập, ba vai trò cùng dùng `APP_SCALE` 1,125. `displaySize` làm tròn và bù theo font. Hộp thông báo giữa màn hình dùng cùng quy tắc. Không đặt trực tiếp cỡ hiển thị thay token gốc.
- Bảng `typeScale` dưới đây ghi cỡ và chiều cao dòng gốc. Khi có chiều cao dòng định sẵn, điều chỉnh theo tỷ lệ cỡ hiển thị trên cỡ gốc.

| Bậc | Cỡ gốc / dòng | Đậm | Dùng cho |
| --- | --- | --- | --- |
| `display` | 40 / 48 | 700 | Một số chính của màn |
| `timer` | 44 / (không đặt) | 700 | Đồng hồ đếm ngược của phiên |
| `screenTitle` | 22 / 30 | 700 | Tiêu đề thanh trên |
| `sectionTitle` | 18 / 26 | 700 | Tiêu đề mục (`SectionTitle`) |
| `boxTitle` | 18 / 25 (hiển thị 20 / 28) | 600 | Tiêu đề hộp thông báo giữa màn hình |
| `boxBody` | 16 / 23 (hiển thị 18 / 26) | 400 | Nội dung hộp thông báo giữa màn hình |
| `cardTitle` | 16 / 24 | 700 | Tiêu đề thẻ (bằng `T.cardTitle`) |
| `stat` | 28 / 34 | 700 | Số trong ô số liệu (`NumberTile`) |
| `statCompact` | 24 / 30 | 700 | Số đo chính trong thẻ (bằng `T.stat`) |
| `body` | 16 / 24 | 400 | Thân bài |
| `bodyStrong` | 16 / 24 | 600 (mã còn ghi 500) | Giá trị thông số điều trị |
| `label` | 16 / 24 | 600 (mã còn ghi 500) | Nhãn ô nhập, nhãn thông số, chữ lựa chọn |
| `small` | 15 / 22 | 400 | Mô tả, ghi chú, chú giải biểu đồ |
| `caption` | 14 / 21 | 600 | Chữ trong Badge; không dùng cho nội dung cần đọc kỹ |

Số đếm thời gian dùng `fontVariant: ['tabular-nums']` để không nhảy. Tiêu đề không cắt chữ ở 360 px: rút gọn chữ hoặc cho xuống 2 dòng.

#### Hai quy tắc cho mọi màn hình

1. **Câu từ và ngắt câu.** Dùng tiếng Việt tự nhiên. Mỗi câu diễn đạt một ý. Thông báo lỗi nêu việc chưa thực hiện được và cách khắc phục. Ví dụ “Chưa lưu được phiếu. Kiểm tra bộ nhớ rồi thử lại.” Tách hướng dẫn dài thành các đoạn theo thao tác. Chỉ dùng dấu · giữa dữ liệu ngắn như mã vết và ngày chụp. Dùng động từ cho nút và đặt số lượng ở dòng phụ. Giữ rõ chủ thể, phủ định, điều kiện, cảnh báo và mức độ chắc chắn.
2. **Xuống dòng và khoảng cách dòng.** Dùng thang chữ trên. Nút dùng cỡ 16, dòng 22. Ưu tiên nhãn một dòng, tiêu đề tối đa hai dòng nếu đủ chỗ. Cho phép khung giãn theo nội dung. Khi nhãn dài, đổi số cột hoặc xếp dọc trước khi cân nhắc rút gọn câu. Không thu nhỏ chữ để ép vừa khung, không cắt mã nhận diện, số đo, cảnh báo hay hành động. Tránh ngắt giữa cụm từ và tránh để một từ đứng riêng cuối đoạn. Không chèn ký tự xuống dòng để căn theo chiều rộng thiết bị.

Khoảng trắng không ngắt chỉ dùng ở lớp hiển thị cho cụm đọc như một từ: số với đơn vị hoặc từ đếm (12,5 cm², 3 ảnh, 68 tuổi), bên của cơ thể (chân trái, mặt trước), thứ với ngày (thứ ba 22/12). Quy tắc nằm ở `displayText`, không tự chèn ở từng màn. Không thay đổi dữ liệu nhập, mã kỹ thuật, tên tệp và nội dung xuất. Đồng hồ và số liệu lớn giữ quy tắc riêng. Kiểm tra dấu tiếng Việt ở cả chữ thường và chữ đậm.

### 3.2 Spacing (`space`)

Không viết số trực tiếp cho `gap`, `padding`, `margin`. Thang 4 pt: `xxs` 2, `xs` 4, `s` 8, `m` 12, `l` 16, `xl` 24, `xxl` 32.

| Chỗ dùng | Giá trị |
| --- | --- |
| Lề trái phải của màn | `l` 16 |
| Đệm trong thẻ | ngang `l` 16, dọc `m` 12 |
| Giữa các phần tử trong thẻ | `s` 8 |
| Giữa hai thẻ | `m` 12 |
| Giữa tiêu đề mục và thẻ đầu tiên | `s` 8 |
| Giữa hai mục, hai nhóm trên màn | `GROUP_GAP` 28, do `Screen` tự đặt |
| Giữa nhãn và ô nhập | `s` 8 |

### 3.3 Bán kính

`radius.s` 6 (viên trạng thái, ô tích), `radius.m` 10 (ô nhập, ảnh, khối trong thẻ), `radius.card` 16 (mọi thẻ), `radius.sheet` 16 (bảng trượt), `radiusExtra.button` 14 (nút), `radiusExtra.pill` 999 (mục đang chọn ở thanh tab).

### 3.4 Bóng (`elevation`)

| Bậc | Dùng cho |
| --- | --- |
| Không khung | `Card flat`: chữ để đọc, ô nhập chữ, trạng thái trống; danh sách dữ liệu dài và lưới ảnh |
| 0 | Thẻ lồng trong thẻ khác, ô lựa chọn: không bóng, viền 1 dp |
| 1 (`shadow`) | Thẻ: khối chính, nhóm lối vào, đối tượng (vết, máy, phác đồ), câu hỏi lựa chọn. Không giới hạn số thẻ, mỗi nhóm một thẻ |
| 2 | Menu nổi |
| 3 | Bảng trượt và hộp thoại, bóng hắt lên trên |

Bóng bậc 1 gồm hai lớp (27/12/2026): lớp sát mép 0/0/2 dp 16% vẽ rõ bốn cạnh trên nền trắng, lớp dưới 0/2/8 dp 8% tạo độ nổi. Độ lan tối đa 10 dp, ngắn hơn khoảng cách giữa hai thẻ, nên bóng không chồng lên thẻ kế. Khối có nền màu (cam, xanh nhạt) không đổ bóng. Dùng `boxShadow`, không dùng `shadow*` hay `elevation` của Android, để hai hệ máy ra cùng một bóng. Android 8 trở xuống không vẽ bóng này.

Chọn cách trình bày (27/12/2026), hỏi lần lượt:

1. Là đối tượng chính hoặc việc phải làm ngay của màn? Dùng `MainCard` hoặc `LeadBlock`, một khối mỗi màn.
2. Là nhóm chạm được, một đối tượng, hay một câu hỏi lựa chọn? Dùng `Card`, `FoldCard`, `FlatRows` hoặc `ListCard`.
3. Còn lại nằm trên nền: chữ để đọc, ô nhập chữ, trạng thái trống, danh sách dữ liệu dài.

`ListCard` và `FlatRows` nằm trong một thẻ khác thì chỉ còn đường mảnh. Thẻ lồng thẻ không đổ bóng. Buồng chụp nền tối vẫn dùng khối viền mảnh để tách khỏi ảnh.

Không dùng bóng để phân biệt trạng thái. Nút bị khóa không có bóng.

### 3.5 Kích thước (`size`)

| Token | Giá trị | Ghi chú |
| --- | --- | --- |
| `size.touch` | 44 | Vùng chạm tối thiểu mọi phần tử bấm được (Apple HIG). Nút điều hướng dùng `navigation.touch` 48 |
| `size.input` | 48 | Chiều cao ô nhập |
| `size.button` | 52 | Nút chính |
| `size.buttonDanger` | 56 | Nút dừng khi máy đang chạy |
| `size.icon` | 16 / 20 / 22 / 24 | Trong Badge / trong nút / đầu dòng `FlatRow` / thanh tiêu đề, thanh tab. Ngoài bốn cỡ này chỉ có 12 trong Badge và từ 28 trở lên cho hình minh họa |
| `size.avatar` | 40 | `IconBadge` |
| `size.tabBar` | 56 | Bằng `TAB_BAR_HEIGHT` |
| `size.maxContent` | 600 | Bề rộng nội dung tối đa trên máy tính bảng và web |

## 4. Component dùng chung

Tìm trong bảng này trước khi viết component mới. Thiếu biến thể thì thêm prop vào component có sẵn.

| Cần | Dùng | Tệp |
| --- | --- | --- |
| Khung màn, nút đầu và cuối màn | `Screen` (`topAction`, `footer`), `BottomActionBar` | `ui.tsx` |
| Tiêu đề, nhận diện | `Header`, `IdentityLine`, `HomeBar` | `ui.tsx`, `HomeShell.tsx` |
| Nhóm có tiêu đề | `Section`, `SectionTitle` | `ui.tsx` |
| Ba mức thông tin | `LeadBlock`, `Card`, `FlatRows`, `FlatRow` | `Lead.tsx`, `ui.tsx` |
| Bảng mở từ đáy, hộp giữa màn | `Sheet`, `Sheet centered` | `Sheet.tsx` |
| Menu ba chấm | `MoreMenu`, `TabActions` | `MoreMenu.tsx`, `TabActions.tsx` |
| Tìm và lọc | `SearchRow`, `PatientScanRow`, `FilterSheet`, `ActiveFilters` | `SearchRow.tsx`, `Filters.tsx` |
| Câu hỏi lâm sàng | `QuestionCard`, `ChoiceGrid`, `QuestionList` | `components/assessment/` |
| Câu nhắc khi chụp | `StepPrompt` | `components/capture/` |
| Trạng thái trống | `Empty` | `ui.tsx` |

### Button (`Button`, `TextLink`, `HeaderButton`)

| Biến thể | Hình thức | Khi nào |
| --- | --- | --- |
| `primary` | Nền đặc `C.action`, chữ trắng đậm, không bóng. Trong buồng chụp nền `C.primary` | Tối đa một nút mỗi màn hoặc mỗi bước |
| `secondary` | Nền trắng, viền `primary`. Trong chân màn: nền `neutralSoft`, không viền | Hành động thay thế |
| `danger` | Nền `redSoft`, chữ `red` | Xóa, kết thúc, đăng xuất, luôn có xác nhận |
| `dangerSolid` | Nền đỏ đặc, cao `size.buttonDanger` | Dừng khi máy đang chạy |
| `ghost` | Viền mảnh `primary`, chữ `primary`. Trong chân màn: nền `neutralSoft`, không viền | Thoát, quay lại trong bước |
| `TextLink` | Viền mảnh `primary`, khung cao 36, vùng chạm 44 × 44 (`TextPill`). `plain`: chữ gạch chân, chỉ cho liên kết tới văn bản | Thao tác riêng của một dòng |

Không dùng chữ xanh trơn làm nút. Hàng bấm cả hàng thì có mũi tên ở cuối; nút tự dựng bằng `Pressable` đặt `TextPill` bên trong.

Nhãn: động từ và đối tượng, một dòng ở 360 px, không chứa chú thích kỹ thuật. Nút khóa truyền `reason` để hiện lý do ngay dưới nút. Nút đang chạy truyền `loading`.

### Input (`Field`, `TextInput` trong `Text.tsx`)

Nhãn trên ô (`label`), ô cao ≥ 48, nền trắng, bo `radius.m`. Viền theo `interaction.inputBorder`: nghỉ `#B4C1D0`, đang nhập `primary` 2 pt, lỗi `red`. Lỗi hiện ngay dưới ô, `accessibilityLiveRegion="polite"` (đã có), giữ nội dung đã nhập. Ô tùy chọn ghi "(không bắt buộc)" sau nhãn; không dùng dấu * và không dùng placeholder "Bắt buộc". Placeholder chỉ là ví dụ, bắt đầu bằng "Ví dụ:". Ô ngày ghi "dd/mm/yyyy". Bàn phím theo dữ liệu: `number-pad` cho năm sinh, giây, mã kích hoạt; `phone-pad` cho số điện thoại. Ngày gõ số, tự thêm dấu gạch bằng `maskDateInput`.

### Select (`Segmented`, `Choices`, `SwitchRow`)

| Tình huống | Component |
| --- | --- |
| 2 đến 4 lựa chọn ngắn, loại trừ nhau (giới tính, Triệu chứng/Sự cố) | `Segmented` |
| 2 đến 8 lựa chọn, nhãn có độ dài khác nhau (mức năng lượng, chế độ, phân loại vết thương) | `Choices` (xuống dòng) |
| Bật hoặc tắt một quyền có hiệu lực ngay | `SwitchRow` |
| Xác nhận có hậu quả (bác sĩ xác nhận liều) | Ô tích có câu đầy đủ, không dùng công tắc |
| Danh sách dài (chọn bệnh nhân) | Quét mã bệnh viện trên thiết bị hỗ trợ hoặc chọn từ công việc được giao. Không yêu cầu bác sĩ biết mã hồ sơ |

Ứng dụng không có danh sách thả xuống và không cần thêm.

### Thẻ và hàng (`LeadBlock`, `Card`, `FlatRow`, `ListCard`, `Notice`, `Disclosure`)

| Loại | Hình thức | Dùng cho |
| --- | --- | --- |
| `LeadBlock` | Nền theo nghĩa màu ở mục 1.11, bo 16 | Khối mức 1, tối đa một mỗi màn |
| `MainCard` | Trắng, bóng bậc 1, bo 20, ảnh hết chiều ngang | Khối mức 1, tối đa một mỗi màn |
| `Card` | Trắng, bóng bậc 1, bo 16. Thẻ lồng tự phẳng, viền mảnh | Mức 2 |
| `FoldCard` | `Card` có hàng tiêu đề bấm để thu, mở; `action` đặt thao tác “Sửa” trên hàng tiêu đề | Chi tiết chuyên môn mở sẵn, cho thu |
| `Card flat` | Không khung, cùng lề với tiêu đề nhóm | Chữ để đọc, ô nhập chữ, trạng thái trống |
| `FlatRows` + `FlatRow` | Một thẻ bóng, các hàng cách nhau bằng đường mảnh, giá trị ngắn bên phải | Nhóm lối vào, thông tin tra cứu |
| `ListCard` | Một thẻ bóng, các dòng cách nhau bằng đường mảnh | Nhóm bản ghi ngắn chạm được |
| `Notice` | Nền nhạt của vai trò, vạch trái, biểu tượng và chữ | Cảnh báo, lỗi, kết quả cần nói rõ |
| `Disclosure` | Thu gọn kèm một dòng tóm tắt | Chi tiết kỹ thuật, phần phụ |

Thông số điều trị: nhãn trái, giá trị phải, thứ tự cố định Mức năng lượng, Chế độ, Thời gian chiếu, Số lần mỗi buổi, ở mọi màn.

### Bảng số liệu (`InfoRow`, `NumberTile`, `ListCard`)

React Native không có bảng; ứng dụng dùng ba dạng:

- Cặp khóa và giá trị: `InfoRow` (nhãn `textSoft` trái, giá trị `text` phải; `stack` khi giá trị dài; `mono` cho mã giao thức).
- Ô số liệu: `NumberTile`, `Stat`.
- Danh sách nhiều thuộc tính: `ListCard` mỗi dòng một bản ghi, tối đa hai `Chip` mỗi dòng.

Không dựng bảng nhiều cột trên điện thoại.

### Dialog (`confirm`, `notify` trong `src/lib/dialog.ts`)

Ba vai trò dùng chung hộp thoại trong ứng dụng, xếp hàng lần lượt. Hộp kết quả, cảnh báo, giải thích, hỏi xác nhận, hướng dẫn nhanh và minh họa thao tác luôn ở giữa màn hình (`Sheet centered`). Menu, bộ lọc, bảng chọn và biểu mẫu mở từ dưới lên, trừ menu ba chấm của buồng chụp thả từ trên. Kiểm bằng `scripts/kiem-thu/kiem-thu-hop-giua-man.cjs`. Việc có hậu quả lớn dùng `confirmDanger`. Tiêu đề là câu hỏi hoặc kết quả; nút xác nhận là động từ của việc sắp làm ("Xóa giai đoạn", "Khôi phục"), không dùng "OK". Bắt buộc xác nhận trước việc không hoàn tác: xóa, khôi phục dữ liệu mô phỏng, ngắt cáp khi đang chiếu. Nếu kết quả chưa rõ từ trạng thái trên màn hình, dùng một `Notice` ngắn để báo thành công.

Chữ trong hộp giữa màn hình dùng một bộ kiểu duy nhất (`boxText` trong `ui.tsx`, token `boxTitle`, `boxBody`):

- Tiêu đề `boxTitle` độ đậm 600, nội dung `boxBody` độ đậm 400. Chữ đậm chỉ dùng cho nhãn nút chính. Tên nhóm, tên nút được trích và số bước dùng độ đậm vừa.
- Tiêu đề và nội dung căn trái cùng một mép. Biểu tượng, dòng đầu của tiêu đề và nút đóng thẳng hàng. Danh sách dùng `Bullets` để dòng xuống hàng thẳng với chữ.
- `Muted`, `Notice` trong hộp tự lấy cỡ chữ nội dung qua `BoxTextContext`. Cỡ chữ không đổi trong buồng chụp.
- Hai nút dùng `DialogActions`: cạnh nhau khi đủ chỗ, xếp dọc khi máy hẹp hoặc nhãn dài, luôn nằm ở chân hộp để không bị cuộn mất.
- Câu chữ: tiêu đề hỏi kết thúc bằng dấu hỏi, kết quả bắt đầu bằng "Đã", lỗi bắt đầu bằng "Chưa ... được" và không có dấu chấm cuối. Mỗi câu một ý, không dùng dấu chấm phẩy hay ngoặc đơn để nối ý. Hệ quả và lời khuyên khẩn cấp tách thành đoạn riêng (ngăn bằng `\n`). Nút hủy là "Hủy", hoặc "Ở lại" khi rời màn.

### Badge (`Chip`, `StatusChip`, `SimBadge`, `IconBadge`)

Bo `radius.s`, chữ `caption`, biểu tượng 12 đến 16. Tông lấy từ `semantic[role].tone` hoặc từ bảng trong `theme.status.ts`, không chọn tông theo cảm tính. Tối đa hai Badge trạng thái mỗi dòng danh sách. Badge không bấm được; cần bấm thì dùng `Choices` hoặc `TextLink`.

### Navigation (`Header`, `HeaderButton`, `RoleTabs`)

- Màn chính đặt tiêu đề bên trái. Bên phải là `TabActions`. Màn chi tiết và biểu mẫu căn giữa tiêu đề, dùng nút quay lại tròn 40 dp trong vùng chạm 48 dp.
- Hàng điều hướng cao tối thiểu 56 dp, không tính vùng an toàn. Ưu tiên tên một dòng, nhường khoảng trống cho tên dài và cho phép tăng chiều cao khi người dùng tăng cỡ chữ. Không cắt thông tin hồ sơ hoặc tên vị trí.
- Thanh tiêu đề giữ nguyên nền của màn hình, không kẻ viền và không đổ bóng kể cả khi cuộn. Ngày khám gần nhất nằm trong nội dung hồ sơ. Nhận diện hồ sơ và vị trí vết là `IdentityLine` ngay dưới tiêu đề, không khung, không nền.
- Buồng chụp dùng cùng hàng điều hướng trên nền tối, không bóng. Hiện ngữ cảnh hồ sơ và vị trí vết. Tiêu đề nêu bước đang làm, không có thanh tiến trình trên ảnh. Mũi tên lùi một bước. Menu có thao tác thoát khi đang đánh dấu.
- `RoleTabs` hiển thị các mục theo vai trò. Nhãn tối thiểu 14 pt và được xuống dòng. Nội dung trang chừa khoảng trống theo chiều cao thực tế của thanh điều hướng sau khi thay đổi cỡ chữ.
- Bước trong một luồng: dòng tên bước và `StepRow compact`, dùng chung ở lập phác đồ và chuẩn bị phiên.

## 5. Trạng thái giao diện

| Trạng thái | Quy tắc | Token |
| --- | --- | --- |
| Default | Như mục 4 | |
| Hover (chỉ web) | Nút và dòng bấm được: nền đậm thêm một bậc (`primarySoft` cho nút phụ). Không dùng hover để hiện thông tin | |
| Focus | Viền `interaction.focusRing` (2 pt `primary`, cách 2 pt) trên web và bàn phím; trên máy dựa vào khung của TalkBack, VoiceOver, nên mọi phần tử bấm được phải có `accessibilityLabel` | `interaction.focusRing` |
| Active (đang nhấn) | `opacity` `interaction.pressedOpacity` 0,8 (đã dùng ở `Button`, `Card`) | `interaction.pressedOpacity` |
| Selected | `Choices`: nền `primary`, chữ trắng. `Segmented`: nền `primarySoft`, chữ `primary` đậm. `ChoiceGrid`: nền `primary`, chữ trắng đậm | `interaction.selected` |
| Disabled | Nền `neutralSoft`, chữ `textSoft` 5,6:1, không bóng, kèm một dòng lý do. `accessibilityState.disabled` | `interaction.disabled` |
| Loading | Nút giữ nhãn, thay biểu tượng bằng `ActivityIndicator`, `busy: true` (đã có). Danh sách và thẻ: khối giữ chỗ cùng kích thước nội dung, không dùng vòng quay toàn màn | |
| Success | Nếu cần phản hồi riêng, dùng `Notice` vai trò `success` một dòng ghi việc đã xong + bước tiếp theo nếu có ("Máy đã nhận phác đồ. Bấm nút trên máy để bắt đầu.") | `semantic.success` |
| Error | Lỗi ô nhập: dưới ô. Lỗi thao tác: `Notice` `danger` gồm nguyên nhân bằng lời thường + việc người dùng làm được + mã gốc trong ngoặc (mẫu `sendResultLabel`, `nakHint`) | `semantic.danger` |
| Warning | `Notice` `warning`, như Error nhưng việc vẫn tiếp tục được | `semantic.warning` |
| Empty | `Empty`: biểu tượng + một câu nói vì sao trống + hành động kế tiếp nếu có ("Chưa có ảnh. Chụp ảnh có hướng dẫn") | `neutral` |
| Offline | Dải `warning` ở đầu màn: "Ngoại tuyến, dữ liệu lúc …". Hành động cần máy chủ bị khóa kèm lý do | `CLOUD_LINK.offline` |

## 6. Màu cho trạng thái thiết bị, điều trị và kết quả AI

Bảng đầy đủ nằm trong `src/theme.status.ts`; mỗi mục trả về `{ role, icon }`, màu lấy từ `semantic[role]`.

### 6.1 Thiết bị

| Kênh | Trạng thái | Vai trò | Biểu tượng | Chữ |
| --- | --- | --- | --- | --- |
| USB/UART (`USB_LINK`) | Chưa kết nối | neutral | unlink | Chưa kết nối |
| | Đang kết nối | info | sync | Đang kết nối |
| | Đã kết nối | success | link | Đã kết nối |
| | Lỗi kết nối | danger | alert-circle | Lỗi kết nối |
| Wi-Fi tới máy chủ (`CLOUD_LINK`) | Đồng bộ gần đây | success | cloud-done | Trực tuyến |
| | Quá `CLOUD_STALE_HOURS` (48 giờ, đề xuất chưa có nguồn) | warning | cloud | Lâu chưa đồng bộ |
| | Mất kết nối | warning | cloud-offline | Ngoại tuyến |
| | Chưa đồng bộ lần nào | neutral | cloud | Chưa đồng bộ lần nào |
| Gửi cấu hình (`SEND_RESULT`) | Máy nhận (ACK) | success | checkmark-circle | `sendResultLabel` |
| | NAK, không tương thích, không hợp lệ | danger | close-circle, alert-circle | |
| | Hết thời gian, dữ liệu hỏng, mất cáp, chưa nhận diện máy | warning | time, warning, unlink, help-circle | |

Thẻ thiết bị luôn hiện hai kênh tách biệt khi cả hai có nghĩa ở màn đó; "Ngoại tuyến" không dùng tông xám.

### 6.2 Điều trị

| Đối tượng | Trạng thái → vai trò |
| --- | --- |
| Phiên chiếu (`SESSION`) | Chờ → neutral; Đang chiếu → info; Đã xong → success; Đã dừng giữa chừng → warning; Lỗi trên máy → danger |
| Phác đồ (`PLAN`) | Nháp → neutral; Đang áp dụng → info; Tạm dừng → warning; Kết thúc → neutral |
| Vết thương (`WOUND`) | Đang điều trị, chờ xác nhận liền → info; Tạm dừng → warning; Đã liền, đang theo dõi → success; Kết thúc → neutral |
| Mức độ (`SEVERITY_ROLE`) | Nhẹ → neutral; Trung bình → warning; Nặng → danger |
| Xu hướng diện tích (`TREND_ROLE`) | Cải thiện → success; Ổn định, chưa đủ dữ liệu → neutral; Xấu đi → danger |

Khi `SESSION` là `running`: chỉ một nút dừng, biến thể `dangerSolid`, cao 56.

### 6.3 Kết quả AI và nhãn ảnh

| Đối tượng | Trạng thái → vai trò |
| --- | --- |
| Nguồn số liệu (`SOURCE`) | Gợi ý của AI → info (sparkles); Bác sĩ nhập → neutral (person). Luôn hiện cạnh số diện tích |
| Độ tin cậy (`AI_CONFIDENCE`, `aiConfidenceLevel`) | Cao, trung bình → info; Thấp → warning, kèm "cần bác sĩ kiểm"; Không có → neutral, ghi "Mô-đun không cung cấp độ tin cậy" |
| Nhãn diện tích (`LABEL`) | Đã có → success; Chưa có → warning; Loại khỏi bộ dữ liệu → neutral |

Kết quả AI không bao giờ dùng `success`, kể cả độ tin cậy cao: chưa có bác sĩ xác nhận thì vẫn là gợi ý. Khi bác sĩ bấm dùng số của AI, nguồn chuyển thành "Bác sĩ xác nhận từ gợi ý AI". Ngưỡng `AI_CONFIDENCE_THRESHOLDS` (0,8 và 0,5) là giá trị tạm, chờ nhóm AI cung cấp theo mô hình thật; `RecognitionResult.confidence` hiện là `null` với bộ dò màu nên mọi kết quả hiện "Mô-đun không cung cấp độ tin cậy".

## 7. Bảng rà chi tiết

Rà từng dòng trên ảnh chụp của từng màn và từng trạng thái đã liệt kê (AGENTS.md, "Khi tạo hoặc sửa màn hình"). Ghi đạt, lỗi hoặc không áp dụng kèm lý do.

| Mã | Kiểm gì | Đạt khi |
| --- | --- | --- |
| R1 | Tiêu đề, nhận diện | `Header` đúng cỡ. Màn gắn với bệnh nhân hoặc vết có dòng nhận diện ngay dưới tiêu đề, không lặp lại ở nội dung |
| R2 | Phân cấp | Làm mờ ảnh vẫn thấy khối chính nổi nhất. Tối đa một khối mức 1; mỗi nhóm một thẻ, không thẻ lồng thẻ có bóng. Cảnh báo và câu thiếu không bị ẩn khi thu |
| R3 | Nút chính | Một nút. Bắt đầu việc ở đầu màn, kết thúc bước ở cuối màn. Thấy được ngay, không phải cuộn, trên màn làm việc |
| R4 | Mép và hàng | Tiêu đề, chữ, thẻ và nút cùng mép trái 16. Biểu tượng thẳng dòng chữ đầu. Các ô cùng hàng bằng nhau |
| R5 | Khoảng cách | Cùng loại phần tử thì cùng khoảng cách. Giữa hai nhóm rộng hơn trong nhóm. Không có hai khoảng cộng dồn hoặc khoảng trống thừa cuối màn |
| R6 | Viền, bóng, bo | Bóng không bị cắt ở mép và không chồng thẻ kế. Đường mảnh không thừa ở hàng cuối. Bo góc cùng loại giống nhau |
| R7 | Chữ | Đúng `T` và 400, 600, 700. Dấu tiếng Việt không bị cắt. Không có một từ lẻ ở dòng cuối của nút hoặc tiêu đề. Số đi liền đơn vị |
| R8 | Câu chữ | Từ dùng theo mục 1.9. Không lặp ý với tiêu đề. Nút là động từ |
| R9 | Màu | Đúng nghĩa ở mục 1.11, có chữ và biểu tượng đi kèm |
| R10 | Trạng thái | Đã xem đủ: chưa có dữ liệu, một mục, nhiều mục, tên dài nhất, đang tải, đang lưu, bị khóa kèm lý do, lỗi, ngoại tuyến |
| R11 | Vùng chạm | Tối thiểu 44, không chồng nhau. Có trạng thái đang nhấn. Nút chỉ có biểu tượng có `accessibilityLabel` |
| R12 | Che khuất | Thanh tab, chân màn, bàn phím, tai thỏ không che nội dung hoặc nút. Cuộn được tới dòng cuối |
| R13 | Co giãn | 320 × 568 và 390 × 844, chữ 100% và 130%: không tràn ngang, không cắt chữ, nút không vỡ hàng |
| R14 | Lớp phủ | Menu, bảng chọn, hộp hỏi, thông báo mở từ màn này cũng đã xem. Đóng được, và quay lại đúng chỗ |
| R15 | Bản và vai trò | Màn dùng chung đã xem ở mọi vai trò và cả hai bản. Hồ sơ trên máy và hồ sơ máy chủ đều đúng |
| R16 | Nơi nhắc lại | Tên nút, tên màn vừa đổi đã đổi theo trong `doctorHelp.ts`, `patientHelp.ts`, `adminHelp.ts`, kịch bản `scripts/` và tài liệu này |

## 8. Kiểm tra

Rà bằng mắt theo mục 7, rồi chạy kịch bản dưới đây theo phần đã sửa. Khi thay đổi giao diện, đối chiếu bản trước và sau ở 320 × 568 và 390 × 844. Thử thêm cỡ chữ lớn và bàn phím mở nếu có ô nhập. Kiểm tra các trạng thái liên quan gồm chưa có dữ liệu, đang xử lý, đủ điều kiện, bị chặn và lỗi. Xác nhận nút chính dễ tìm, vùng bấm tách biệt, thanh cố định không che nội dung và người dùng biết cách khắc phục khi bị chặn.

Khi sửa văn bản, kiểm tra chiều rộng 320, 360, 390 và 430 dp ở cỡ chữ 100%, 115% và 130%. Đối chiếu nhãn dài nhất, thông tin hồ sơ, số đo, hướng dẫn, lỗi và trạng thái trống. Kiểm tra cả khi thay đổi cỡ chữ trong lúc sử dụng.

Khi sửa buồng chụp, chạy `scripts/kiem-thu/kiem-thu-nam-anh.cjs` cho cả hai chế độ. Dùng `SECTIONS=1 RETAKE=1 ZOOM=1 REVIEW_EDIT=1` để thử kiểm tra độ phủ, thay ảnh và sửa ba bước của phiếu. Chạy thêm `scripts/kiem-thu/kiem-thu-bo-anh-khao-sat.cjs` cho ảnh mờ, phiếu đánh giá và khảo sát. Kiểm tra cả lúc mở menu, chụp lại và khôi phục nháp.

Chạy thêm `scripts/kiem-thu/kiem-thu-14-muc-buong-chup.cjs` (35 ca: thao tác sau khi đủ 5 ảnh, nhận diện vết, cảnh báo theo ảnh, bố cục, nhãn số đo) và `scripts/kiem-thu/kiem-thu-bon-to-hop.cjs` (hai chế độ, liên kết dữ liệu, lỗi lưu, quyền camera) cho cả bản đầy đủ và bản thu thập. Khi sửa tên vết, thẻ hồ sơ, bài học hoặc cỡ chữ, chạy `scripts/kiem-thu/kiem-thu-tuong-thich-pr111.cjs` (HC01 đến HC06: thẻ hồ sơ và ngày, nhiều vết, bộ lọc việc còn lại, quy tắc tem, bố cục 320 đến 430 px với chữ 100, 115 và 130%). Mỗi lần chỉ chạy một bản: hai bản cùng lúc làm máy thử chậm và khung xem giả lập không kịp cập nhật.

Quy tắc của buồng chụp bác sĩ:

- Lệnh di chuyển và mũi tên luôn nói về ảnh sắp chụp. Cảnh báo của ảnh đã chụp nằm trong khung camera, thay chỗ câu hướng dẫn, nêu số ảnh và lý do, không ra lệnh di chuyển.
- Lúc ngắm chỉ đánh dấu tem, không vẽ viền vết. Viền gợi ý chỉ hiện trên ảnh đã chụp để bác sĩ xác nhận.
- Diện tích đo theo tem luôn ghi “Ước tính theo tem” (`src/lib/wound/areaLabel.ts`). Trước khi bác sĩ bấm “Đúng”, màn đang hỏi về viền không ghi thêm gì; nơi khác ghi thêm “Chưa kiểm chứng”. Sau đó ghi “Bác sĩ đã duyệt viền”. Không ghi “Đã kiểm chứng”. “Bờ vết” là mép thật của vết trên da; “đường viền” là nét vẽ trên ảnh để tính diện tích, thao tác vẽ gọi là “khoanh viền”. Không dùng “mép vết”. Ở chỗ có dòng riêng, hai ý nằm trên hai dòng (`AreaMethod`), không viết liền một câu để gãy giữa cụm từ.
- Ô ảnh, chip và biểu đồ dùng dạng ngắn “· Ước tính”; chi tiết số đo giữ nhãn đầy đủ. Bệnh nhân chỉ thấy “Số ước tính”, không thấy tên phương pháp và người nhập.
- Màn đọc số đo lấy qua `src/lib/measure/stampArea.ts`, không đọc thẳng `areaCm2`. Ảnh góc bổ sung ghi tên góc, không ghi “Chưa đo”.
- Tên vết ở màn bác sĩ lấy từ `src/lib/wound/woundIdentity.ts`, không hiện mã vết.
- Số tem của từng chế độ lấy từ `stampRule` (`src/lib/capture/protocol.ts`): toàn vết mỗi ảnh ít nhất 1 tem, từng phần mỗi ảnh ít nhất 2 tem riêng biệt. Không viết lại con số này ở bài học, trợ giúp hoặc màn chuẩn bị.

- Khi sửa component dùng chung hoặc màn của bệnh nhân, quản trị viên: chạy `scripts/kiem-thu/kiem-thu-ba-vai-tro-bo-cuc.cjs` (mọi màn, khung 320 × 568, 360 × 800, 390 × 844, 414 × 896, 430 × 932, chữ 100, 115 và 130%) và `scripts/kiem-thu/kiem-thu-ba-vai-tro.cjs` (luồng thao tác, quyền truy cập, danh sách dài và trống). So ảnh màn bác sĩ trước và sau bằng `scripts/chup-anh/chup-ba-vai-tro.cjs`.
- Khi sửa màn vết thương, một lần khám, so sánh hoặc kết quả đánh giá: chạy `node scripts/kiem-thu/kiem-thu-vet-thuong-mot-trang.cjs <web bản đầy đủ> <web bản thu thập>`.
- Khi sửa phác đồ, phiên điều trị, lưu trữ hoặc phiếu nháp: chạy `kiem-thu-phac-do.cjs`, `kiem-thu-phien-dieu-tri.cjs`, `kiem-thu-loi-luu.cjs`, `kiem-thu-phieu-nhap.cjs` trong `scripts/`. Khi sửa thanh tab: chạy `scripts/kiem-thu/kiem-thu-thanh-tab.cjs`.
- `npm test`: `theme.contrast.test.ts` (mọi cặp chữ/nền ≥ 4,5:1, chữ trắng trên mọi điểm dừng gradient) và `theme.status.test.ts` (vai trò ngữ nghĩa ≥ 4,5:1, nút khóa đọc được, biểu tượng có trong `src/theme.icons.ts`, các quy tắc 6.2 và 6.3).
- Chưa kiểm được trên bản web: cỡ chữ lớn nhất của hệ điều hành, TalkBack, VoiceOver, chế độ tối (`app.json` khóa giao diện sáng).

## Nguồn

- W3C, 2023. Web Content Accessibility Guidelines (WCAG) 2.2: SC 1.4.1 Use of Color, SC 1.4.3 Contrast (Minimum), SC 1.4.11 Non-text Contrast. https://www.w3.org/TR/WCAG22/
- Apple. Human Interface Guidelines, Accessibility: vùng chạm tối thiểu 44 × 44 pt. https://developer.apple.com/design/human-interface-guidelines/accessibility
- Google. Material Design 3, Accessibility: vùng chạm 48 × 48 dp. https://m3.material.io/foundations/designing/structure
- Báo cáo "Đánh giá UI/UX ứng dụng Plasma Pro", 12/11/2026.
