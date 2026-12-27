# Quét mã thử nghiệm trên iPhone và Expo Go Android

Hướng dẫn này dùng cho Expo Go. Bản Android cài từ APK dùng [hướng dẫn riêng](quet-ma-benh-nhan.md).

Chọn vai trò **Bác sĩ** và chuẩn bị một mã QR hoặc mã vạch Code 128 chứa chuỗi `DEMO-001`. Quét từ **Hôm nay** hoặc **Bệnh nhân** để mở hồ sơ, rồi chọn **Chụp lần khám mới**. Mã BN nội bộ dùng để đối chiếu. Nếu không có camera, chọn hồ sơ trong danh sách. Bản web chỉ xem được danh sách, không quét mã.

1. Mở **Quét mã bệnh nhân** và cho phép ứng dụng sử dụng camera. Chỉ đưa một mã vào khung hình.
2. Giữ yên máy trong khung để đọc cùng mã hai lần. Chọn **Bật đèn** khi thiếu sáng. Kiểm tra ảnh đã cắt, đối chiếu các ký tự cuối của mã rồi chọn **Tạo hồ sơ**.
3. Quét lại mã đó trên cùng thiết bị để mở hồ sơ. Thao tác này giữ nguyên ảnh mã đã lưu.
4. Nếu hồ sơ đã có sẵn, mở trình đơn của hồ sơ, chọn **Mã thử nghiệm** rồi chọn **Liên kết mã thử nghiệm**. Dùng một mã chưa liên kết, chẳng hạn `DEMO-002`.

Trong **Hình ảnh** và **Đánh giá**, quét mã đã liên kết rồi chọn **Xem kết quả** để lọc theo đúng bệnh nhân. Chọn **Bỏ lọc** để xem lại danh sách. Từ **Hồ sơ đã lưu trữ**, chỉ mở được hồ sơ lưu trữ. Các màn này không tạo hồ sơ mới.

**Định dạng mã.** Mã có từ 1 đến 64 ký tự, bắt đầu bằng chữ cái Latinh không dấu hoặc chữ số. Các ký tự tiếp theo có thể gồm cả dấu chấm, dấu gạch dưới và dấu gạch nối. Ứng dụng phân biệt chữ hoa với chữ thường và giữ nguyên các số 0 ở đầu mã. Không dùng đường dẫn URL làm mã.

**Ảnh đối chiếu.** Mỗi hồ sơ đã liên kết có một ảnh mã định dạng JPEG trong thư mục `demo-barcode`. Mở **Mã thử nghiệm** để xem, bổ sung hoặc thay ảnh. Khi thay ảnh, quét lại đúng mã đã liên kết. Ứng dụng đọc lại ảnh đã cắt để kiểm tra mã QR. Trên Expo Go Android, ứng dụng đọc lại ảnh đã cắt. Trên iPhone, với mã vạch một chiều, cần tự đối chiếu ảnh trước khi lưu.

**Giới hạn lưu trữ trên iPhone và Expo Go Android.** Chỉ mục lưu giá trị băm của mã và tên tệp ngẫu nhiên. Ảnh không được mã hóa riêng nên vẫn có thể đọc mã gốc từ ảnh. Ứng dụng lưu ảnh mã trong thư mục riêng và không đưa ảnh mã vào bộ dữ liệu vết thương xuất cho mô hình AI. Xóa dữ liệu ứng dụng sẽ làm mất ảnh mã và liên kết với hồ sơ. Bản Android có mô-đun `plasma-barcode` sử dụng kho ảnh mã riêng. Các bản không chia sẻ liên kết mã.
