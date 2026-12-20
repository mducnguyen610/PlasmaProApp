# Quét mã bệnh nhân trên Android

## Phạm vi

Bản này dùng một kho hồ sơ cục bộ cho một cơ sở trên một máy. Quét mã không gọi cơ sở dữ liệu bệnh viện. Dùng barcode có giá trị ổn định theo bệnh nhân. Ứng dụng chưa biết quy tắc cấp mã của từng bệnh viện nên không tự phân biệt được mã lượt khám, mã vật tư và mã bệnh nhân. Cần thử bằng mã giả đúng định dạng của cơ sở trước khi triển khai.

Biến môi trường EXPO_PUBLIC_HOSPITAL_ID đặt phạm vi mã khi dựng ứng dụng. Mặc định là local-single-site. Giữ cố định trong suốt thời gian sử dụng kho. Không dùng một máy cho nhiều cơ sở. Hai máy có khóa và bộ đếm mã BN độc lập. Không ghép dữ liệu nhiều máy chỉ dựa vào mã BN. Gỡ ứng dụng hoặc xóa dữ liệu máy có thể làm mất khả năng đối chiếu. Cần dựng lại bản Android có mô-đun plasma-barcode. Expo Go và web chỉ hỗ trợ tra cứu hồ sơ có sẵn bằng mã BN.

## Sử dụng

1. Vào Hồ sơ bệnh nhân hoặc Chụp ảnh mới, chọn Quét mã bệnh nhân. Chỉ đưa một mã vào khung. Bấm Quét mã.
2. Mã mới tạo hồ sơ BN. Mã cũ mở hồ sơ trên máy, không thay ảnh. Nếu hồ sơ đã có từ trước khi triển khai quét mã, mở đúng hồ sơ và chọn Quản lý → Mã bệnh viện → Liên kết mã bệnh viện trước lần quét đầu tiên để tránh hồ sơ trùng.
3. Bác sĩ phụ trách có thể xem ảnh, thay ảnh cùng mã và kiểm tra lịch sử trong Quản lý. Hồ sơ đã lưu trữ chỉ cho xem và bàn giao. Bác sĩ khác không được mở ảnh đối chiếu.
4. Để bàn giao riêng từng hồ sơ, chọn Xuất ảnh đối chiếu và chọn thư mục bệnh viện cho phép. Tệp JPEG mang mã BN là bản rõ. Không lưu trong thư mục huấn luyện, Drive nghiên cứu hoặc thư mục công cộng. Xác nhận đúng mã BN và đọc lại tệp trước khi bàn giao.

## Dữ liệu

Ảnh toàn khung được xử lý trong bộ nhớ. ML Kit đọc một mã, cắt vùng mã rồi đọc lại JPEG. Ứng dụng yêu cầu cùng giá trị và định dạng ở hai lần đọc. Giá trị mã gốc không đi vào dữ liệu hồ sơ. Tra cứu dùng HMAC-SHA256 có phân biệt số 0 đầu, chữ hoa và dấu phân cách. Tệp ảnh đối chiếu dùng AES-GCM và khóa Android Keystore riêng, đặt trong noBackupFilesDir. Chỉ mục barcodeLinks tách khỏi images và dữ liệu nhãn. Đây là dữ liệu giả danh hóa. Không dùng ảnh đối chiếu làm dữ liệu AI.

## Kiểm thử trên máy thật

| Tình huống | Kết quả cần kiểm tra |
|---|---|
| Mã giả A, lần đầu, ngoại tuyến | Một hồ sơ BN mới, một ảnh mã đọc được, chưa có vết thương và chưa bật đồng ý nghiên cứu |
| Quét lại A sau khi đóng và mở ứng dụng | Mở đúng BN, giữ nguyên ảnh mã, vết thương và lịch sử |
| Mã khác A ở số 0 đầu | Tách biệt khi chuỗi giải mã khác nhau |
| Ảnh mờ không đọc được, hai mã cùng đọc được, từ chối quyền | Không tạo hồ sơ |
| Thay ảnh A bằng mã B | Từ chối, giữ ảnh và lịch sử cũ |
| Thay ảnh A bằng ảnh rõ hơn của A | Một ảnh đang dùng, thêm một mục lịch sử |
| Hồ sơ cũ đã gắn A, gắn A cho hồ sơ khác | Từ chối liên kết chéo |
| Đổi tài khoản, mở hồ sơ lưu trữ | Chặn truy cập trái quyền, không tạo bản sao |
| Xuất ảnh đối chiếu, xuất tập AI | JPEG bàn giao đọc lại đúng mã. Tập AI và album vết thương không có ảnh mã hoặc khóa tra cứu |
| Chuyển ứng dụng khi xem ảnh | Khi trở lại phải bấm xem lại |
