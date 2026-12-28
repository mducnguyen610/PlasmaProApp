# Plasma Pro · Đánh giá giao diện trước hiệu chuẩn

Ngày 25/12/2026. Mốc đối chiếu là `master` tại `3f27d7f`, sau khi gộp #108. Phạm vi gồm bác sĩ ở bản đầy đủ và bản thu thập ảnh, bệnh nhân và quản trị viên ở bản đầy đủ.

**Nên sửa hướng dẫn đặt tem đầu tiên.** Ở lần mở buồng chụp đầu tiên, bác sĩ thấy hình một tem, đọc câu “ít nhất 1 tem ở mỗi góc”, rồi gặp quy tắc “mỗi ảnh trọn bờ và ít nhất 1 tem” ở bước chọn cách chụp. Câu hướng dẫn khiến người đọc phải tự đoán “góc” là góc chụp, góc của vết hay góc của tem.

## Các phát hiện và cách nghiệm thu

P0 cần xử lý đầu tiên vì hướng dẫn ảnh hưởng trực tiếp thao tác chụp. P1 ảnh hưởng khả năng hiểu trạng thái hoặc chọn việc tiếp theo. P2 là các điểm biên tập và nhận diện có thể chỉnh sau.

| Mức | Màn hình và điều kiện | Quan sát và ảnh hưởng | Đề xuất và dấu hiệu đạt |
| --- | --- | --- | --- |
| P0 | Bác sĩ, cả hai bản · Buồng chụp → Học cách chụp → Bài 1/5 | Hình toàn vết có một tem. Lời hướng dẫn nói “ít nhất 1 tem ở mỗi góc”. Bài trợ giúp bác sĩ lặp lại câu đó. Ở 320 × 568, hướng dẫn hai tem nằm dưới vùng đọc ban đầu trong khi nút “Tiếp tục” đã hiện. | Viết “Chụp toàn vết: mỗi ảnh cần thấy trọn vết thương và ít nhất 1 tem rõ. Giữ nguyên vị trí tem khi đổi góc chụp.” Tách câu “Chụp từng phần: mỗi ảnh cần thấy ít nhất 2 tem riêng biệt.” Giữ yêu cầu thấy rõ bốn góc **của tem** khi kiểm tra chất lượng. Đặt quy tắc của mỗi chế độ trước hình tương ứng. So hình, bài học, trợ giúp và bước xác nhận với cùng hai ví dụ. |
| P1 | Bác sĩ · Web thu thập, lần đầu, kho trống | Sau khi khai tên, “Xem bệnh nhân phụ trách” mở danh sách có bộ lọc và câu “Chưa có hồ sơ bệnh nhân.” Màn này không chỉ cách có hồ sơ đầu tiên. Giới hạn quét đã được giải thích ở màn khác. | Đưa giải thích vào ngay trạng thái trống. Ví dụ “Để tạo hồ sơ đầu tiên, hãy quét mã vạch bệnh viện trong ứng dụng trên điện thoại hỗ trợ.” Phân biệt kho trống với lọc không có kết quả. Bác sĩ không phải nhập mã hồ sơ. |
| P1 | Bệnh nhân · Trang chủ, dữ liệu mẫu có phiên ngày mai và nhắc chụp ảnh hôm nay | “Phiên sắp tới — Ngày mai” đứng trước “Hẹn bác sĩ chụp ảnh VT01: hôm nay”. Đây là hai việc khác nhau. Mốc hôm nay nằm cuối hàng và yêu cầu bệnh nhân nhận biết mã vết. | Khi có nhắc đến hạn, đặt “Hôm nay” đầu hàng, nêu việc và vị trí vết, ví dụ “Hôm nay · Hẹn bác sĩ chụp ảnh cẳng chân trái, mặt trước”. Dành một nhóm riêng cho phiên ngày mai. Mốc dự kiến vẫn phải thể hiện đúng tính chất dự kiến. |
| P1 | Quản trị viên · Trang chủ, có báo cáo sự cố nhưng không có tài khoản chờ duyệt hoặc hồ sơ chờ phân công | “1 sự cố máy do bệnh nhân báo” nằm ngay trên “Không có việc đang chờ.” Câu thứ hai tính hai hàng đợi quản lý tài khoản nhưng đọc như kết luận cho cả trang. | Ẩn dòng trống khi đã có cảnh báo, hoặc ghi “Không có tài khoản chờ duyệt hoặc hồ sơ chờ phân công”. Kiểm tra ba trường hợp: chỉ có sự cố, chỉ có việc chờ, cả hai đều trống. |
| P1 | Bác sĩ thu thập và quản trị viên · Dữ liệu, chưa có ảnh đủ điều kiện | Tab “Hiệu chỉnh màu” thực tế chọn **bộ ảnh dùng để hiệu chỉnh màu** và thao tác kế tiếp là tải tệp. Với “Ảnh có nhãn” trên bản thu thập trống, người dùng phải đi qua “Mã nghiên cứu → Tất cả” và bốn cách đặt tên trước khi tới lý do nút bị khóa. Ở 320 × 568, nhãn nút bắt đầu tại y = 583 px. | Đổi lựa chọn thứ nhất thành “Bộ ảnh hiệu chỉnh màu”. Đặt số ảnh và điều kiện còn thiếu cạnh nhau. Chỉ mở tùy chọn đặt tên khi có ảnh có thể xuất. Kiểm tra lại quyền xuất, đồng ý, lý do chặn và đường dẫn xem chi tiết trong cả hai chế độ. |
| P1 | Cỡ chữ dùng chung · màn trong phiên so với đăng nhập, thanh tab và buồng chụp | Chuẩn thiết kế mô tả hệ số 1,0 cho ba vai trò, tiêu đề 22 và thân bài 16. Mã dùng hệ số 1,125 sau khi vào vai trò, có ngoại lệ. Trên web 390 px, tiêu đề “Bệnh nhân” là 24 px, tên hồ sơ 18 px, nhãn tab 15 px. Áp số trong tài liệu trực tiếp vào một màn sẽ tạo thêm chênh lệch. | Chốt cỡ **thực hiển thị** theo từng nhiệm vụ trong bộ thành phần chung. Đối chiếu tiêu đề, nội dung, chú thích và tab trước khi thay giá trị. Duy trì khả năng tăng cỡ chữ thiết bị. |
| P2 | Nhận diện · mở ứng dụng, biểu tượng cài đặt và tab web | Bộ biểu tượng cài đặt phân biệt bản đầy đủ (hình máy) với bản thu thập (khung quét có mắt). Màn khai tên của bản thu thập dùng khung quét rỗng trên nền navy. Hai bản web xuất ra favicon giống hệt nhau, cùng hình máy. | Dùng cùng hình gốc của từng bản cho màn vào ứng dụng, thanh bên và favicon. Duyệt ở 16/24/48 px, kiểm tra khi mở cạnh nhau hai tab và đối chiếu với biểu tượng cài đặt. |
| P2 | Bác sĩ · Bệnh nhân → bộ lọc “Chưa xong” và nhóm “Vừa thực hiện” | “Chưa xong” không nêu rõ việc của ai. Bộ lọc gom ảnh cần chụp lại, ảnh chưa gán nhãn và việc bác sĩ đang làm. Nhóm “Vừa thực hiện” bao trùm cả ngày, trong khi từng hàng có thể đã ghi “Hôm nay”. | Thử “Còn việc” cho bộ lọc, kèm lý do cụ thể ở hồ sơ khi đang lọc. Dùng “Hôm nay” cho nhóm có ngày tương ứng. Hàng chỉ cần ghi giờ khi biết giờ, giữ ngày đầy đủ ở chi tiết. |
| P2 | Bác sĩ · Bệnh nhân, danh sách nhiều hồ sơ, trên màn hẹp | Ở 320 px, hai tiêu đề mẫu kế tiếp cách nhau 151 px, so với 101 px ở 390 px. Dòng tên xuống hàng, “Hôm nay” và ngày tạo cạnh tranh với thông tin nhận diện. | Giữ vị trí vết và ảnh dễ thấy, xếp thời điểm vào cùng nhóm thông tin phụ. Ưu tiên bỏ ngày trùng trước khi thay đệm thẻ. Dùng cùng dữ liệu ở 320 và 390 px để kiểm tra lại tiêu đề dài và ngày trùng. |
| P2 | Biên tập tiếng Việt · trên giao diện và trong mã của trạng thái ít gặp | “Tên lưu trên máy này để ghi người gán nhãn” xuất hiện ngay dưới ô khai tên. Hai câu trong mã có cụm lặp khi đọc: “Nơi nhận đã xác nhận nhận được ảnh” (trạng thái đã gửi) và “Đánh giá cũ giữ nguyên nguyên nhân ghi lúc đánh giá”. | Dùng “Máy này lưu tên bác sĩ để ghi lại ai đã gán nhãn. Tệp xuất không chứa tên bác sĩ.”, “Bên nhận xác nhận ảnh đã đến nơi.” và “Phiếu đánh giá cũ vẫn ghi nguyên nhân tại thời điểm đánh giá.” Thử cả trạng thái chỉ lưu trên máy và trạng thái đã được bên nhận xác nhận trước khi đổi lời báo. |

## Những điểm nên giữ

- Bộ chọn vết đặt vị trí và ảnh nhận diện trước nút “Chụp vết thương này”. Giữ nút chụp ở giữa trong buồng chụp và để vùng ngắm dành cho thao tác căn ảnh.
- Trang chủ bác sĩ đã có một hành động chính. Trên điện thoại hỗ trợ quét, mã vạch bệnh viện là thao tác quét. Ở danh sách và trạng thái trống, tiếp tục dùng ngữ cảnh công việc, vị trí vết và thời điểm để mở hồ sơ.
- Ở bản thu thập, thông tin đồng ý và điều kiện xuất là hai trạng thái riêng. Khi rút gọn dàn trang, vẫn phải thấy lý do ảnh chưa xuất được.
- Biểu mẫu báo bất thường của bệnh nhân đã nói rõ báo cáo chỉ lưu trên thiết bị. Giữ thông tin đó ngay tại chỗ khi biên tập nhãn hoặc thay cách trình bày.

## Cách kiểm chứng

Dựng riêng hai bản Expo web từ cùng commit. Chạy bằng Chromium 158 với dữ liệu demo hoặc dữ liệu kiểm thử cục bộ. Đối chiếu trực quan 25 tổ hợp màn hình và vai trò ở mỗi cỡ 320 × 568 và 390 × 844. Kiểm tra thêm ba màn thu thập ở 320 px với chữ mô phỏng 130% và hai màn quản trị ở 1280 × 800.

| Bản | Vai trò | Các màn được đọc trực tiếp ở hai cỡ điện thoại |
| --- | --- | --- |
| Đầy đủ | Chung | Chọn vai trò |
| Đầy đủ | Bác sĩ | Trang chủ, bệnh nhân, chọn vết để chụp, hình ảnh, đánh giá, hồ sơ vết, bài hướng dẫn trong buồng chụp |
| Đầy đủ | Bệnh nhân | Trang chủ, lịch điều trị, báo bất thường, thiết bị, trợ giúp |
| Đầy đủ | Quản trị viên | Trang chủ, tài khoản, dữ liệu, lỗi đồng bộ, thiết bị |
| Thu thập | Bác sĩ | Khai tên, trang chủ, bệnh nhân, hình ảnh, đánh giá, dữ liệu, trợ giúp |

- Kịch bản bố cục tự động bản đầy đủ kiểm tra 54 tổ hợp màn hình và vai trò ở chữ 100%, 115% và 130%. Năm khung 320 × 568, 360 × 800, 390 × 844, 414 × 896 và 430 × 932 cho 810 lượt kiểm tra, không có lỗi theo các phép đo của kịch bản.
- Kịch bản bản thu thập đạt 23/23, gồm khởi tạo, quyền theo bản, ghi nhận và rút đồng ý, điều kiện xuất, tạo tệp và màn hẹp. TypeScript, Expo lint và bộ kiểm thử đơn vị đều đạt.
- Các số đo là px CSS. Phần mô phỏng cỡ chữ trên web dùng để đối chiếu bố cục. Kiểm tra trên điện thoại thật còn gồm kích thước chữ hệ điều hành, bàn phím, trình đọc màn hình và biểu tượng khi cài đặt. Hai câu ở trạng thái ít gặp trong dòng biên tập được xác nhận từ mã nguồn.

## Nguồn trong kho mã

- [Bài hướng dẫn chụp](../../../src/components/capture/CaptureTraining.tsx#L63), [bài trợ giúp bác sĩ](../../../src/lib/doctorHelp.ts#L299), [ngưỡng tem theo chế độ](../../../src/lib/capture/protocol.ts#L7) và [lời nhắc khi chọn chế độ](../../../src/components/capture/FramingReview.tsx#L41).
- [Danh sách bệnh nhân](../../../src/app/doctor/patients.tsx#L60), [hành động tra cứu theo nền tảng](../../../src/components/SearchRow.tsx#L45), [nhóm thời gian](../../../src/lib/activityGroups.ts#L7).
- [Trang chủ bệnh nhân](../../../src/app/patient/index.tsx#L99), [nguồn nhắc chụp ảnh](../../../src/lib/reminders.ts#L46), [trang chủ quản trị](../../../src/app/admin/index.tsx#L48) và [màn xuất dữ liệu dùng chung](../../../src/app/admin/dataset.tsx#L63).
- [Chuẩn cỡ chữ](../../../DESIGN_SYSTEM.md), [cỡ hiển thị](../../../src/theme.ts#L236), [màn vào ứng dụng](../../../src/app/index.tsx#L56), [thanh bên](../../../src/components/RoleTabs.tsx#L106), [biểu tượng bản thu thập](../../../app.config.js) và [favicon web](../../../app.json#L25).
- [Trạng thái gửi ảnh](../../../src/app/patient-photo.tsx#L171) và [dòng trợ giúp nguyên nhân vết](../../../src/app/wound-cause/%5Bid%5D.tsx#L57).
