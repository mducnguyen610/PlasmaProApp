# Quét mã bệnh nhân trên Android

Hướng dẫn này áp dụng cho bản Android có mô-đun `plasma-barcode`. Khi thử trên iPhone hoặc Expo Go Android, xem [hướng dẫn quét mã bằng Expo Go](../../README.md#quét-mã-thử-nghiệm-trên-iphone-và-expo-go-android).

**Chỉ dùng mã thử nghiệm.** Ứng dụng lưu hồ sơ trên điện thoại và không truy vấn cơ sở dữ liệu của bệnh viện. Chức năng quét không tự phân biệt mã bệnh nhân với mã lượt khám hoặc mã vật tư. Hãy dùng mã giả có định dạng phù hợp với cơ sở thử nghiệm và giữ nguyên mã cho từng bệnh nhân qua các lần chụp.

## Phạm vi sử dụng

- Mỗi điện thoại dùng một kho hồ sơ cho một cơ sở. Biến môi trường `EXPO_PUBLIC_HOSPITAL_ID` xác định cơ sở khi tạo bản cài đặt. Giá trị mặc định là `local-single-site`. Giữ nguyên giá trị này trong suốt thời gian sử dụng kho hồ sơ.
- Mỗi điện thoại có khóa và bộ đếm mã bệnh nhân (BN) riêng. Không ghép hồ sơ từ nhiều điện thoại chỉ dựa trên mã BN.
- Gỡ ứng dụng hoặc xóa dữ liệu có thể làm mất khả năng đối chiếu mã. Khi thay đổi mô-đun quét mã, cần tạo lại bản cài đặt Android. Bản web cho phép chọn hồ sơ từ danh sách.

## Quét và liên kết mã

1. Nếu bệnh nhân đã có hồ sơ chưa gắn mã, hãy mở hồ sơ đó. Chọn **Ảnh mã vạch bệnh viện** trong trình đơn rồi **Liên kết mã bệnh viện** để tránh tạo hồ sơ trùng.
2. Từ **Bệnh nhân**, chọn **Quét mã bệnh nhân** để tìm hoặc tạo hồ sơ. Từ Trang chủ hoặc **Chụp ảnh mới**, thao tác quét đưa đến bước chọn vết thương.
3. Đưa trọn một mã vào giữa khung, che các mã khác và giữ yên. Chọn **Bật đèn** khi thiếu sáng. Nếu khó nhận diện, chọn **Chuyển sang chụp mã** khi gợi ý xuất hiện, rồi bấm **Chụp mã**. Kiểm tra ảnh cắt trước khi lưu.
4. Với mã mới, chỉ chọn **Tạo hồ sơ** khi đã kiểm tra đúng mã và bệnh nhân chưa có hồ sơ. Với mã đã liên kết, đối chiếu mã BN và chọn **Mở hồ sơ** hoặc **Tiếp tục**. Chọn **Quét lại** nếu sai. Quét lại không thay ảnh đối chiếu.
5. **Hình ảnh** và **Đánh giá** chỉ lọc theo bệnh nhân đang theo dõi. Chọn **Bỏ lọc** để bỏ giới hạn theo bệnh nhân. Trong **Hồ sơ đã lưu trữ**, quét chỉ mở hồ sơ đã lưu trữ. Cả ba màn đều không tạo hồ sơ mới.

## Xem và bàn giao ảnh đối chiếu

Bác sĩ phụ trách có thể xem ảnh, thay ảnh của cùng một mã và kiểm tra lịch sử trong mục **Quản lý**. Đối với hồ sơ đã lưu trữ, bác sĩ chỉ có thể xem và bàn giao ảnh. Bác sĩ khác không được mở ảnh đối chiếu.

Để bàn giao ảnh của từng hồ sơ, chọn **Xuất ảnh đối chiếu** và chọn thư mục được bệnh viện cho phép. Kiểm tra mã BN và mở lại tệp để đối chiếu trước khi bàn giao.

**Tệp JPEG xuất ra mang mã BN và không được mã hóa.** Không lưu tệp trong thư mục huấn luyện AI, thư mục Google Drive dùng cho nghiên cứu hoặc thư mục công cộng.

## Cách ứng dụng xử lý mã

Ở chế độ tự động, ứng dụng đợi hai lần đọc ổn định rồi đối chiếu mã trên khung xem trước với mã trong ảnh chụp. Ứng dụng xử lý ảnh toàn khung trong bộ nhớ. ML Kit đọc mã, cắt vùng chứa mã và đọc lại ảnh JPEG. Hai lần đọc trên ảnh và bản cắt phải cho cùng giá trị và định dạng. Bản cắt chỉ được lưu khi bác sĩ xác nhận liên kết, tạo hồ sơ hoặc thay ảnh.

Ứng dụng dùng HMAC-SHA256 để tra cứu và giữ nguyên sự khác biệt về số 0 ở đầu, chữ hoa, chữ thường và dấu phân cách. Hồ sơ không lưu chuỗi mã gốc. Ảnh đối chiếu được mã hóa bằng AES-GCM với khóa riêng trong Android Keystore và được lưu tại `noBackupFilesDir`.

Chỉ mục `barcodeLinks` được lưu riêng với danh sách ảnh vết thương `images` và dữ liệu nhãn. Dữ liệu đã được giả danh hóa nhưng vẫn có thể đối chiếu với hồ sơ gốc. Không dùng ảnh mã làm dữ liệu huấn luyện AI.

## Kiểm thử trên điện thoại

Các kết quả dưới đây là tiêu chí cần kiểm tra.

| Tình huống | Kết quả cần kiểm tra |
|---|---|
| Quét mã thử nghiệm A lần đầu khi không có mạng | Tạo một hồ sơ mới và một ảnh mã đọc được. Hồ sơ chưa có vết thương và chưa ghi nhận sự đồng ý tham gia nghiên cứu |
| Quét lại A sau khi đóng và mở ứng dụng | Mở đúng hồ sơ, giữ nguyên ảnh mã, vết thương và lịch sử |
| Quét mã chỉ khác A ở số 0 đầu tiên | Hai chuỗi khác nhau được coi là hai mã riêng |
| Ảnh quá mờ, có hai mã đọc được hoặc người dùng từ chối cấp quyền camera | Không tạo hồ sơ |
| Thay ảnh A bằng mã B | Từ chối, giữ ảnh và lịch sử cũ |
| Thay ảnh A bằng ảnh rõ hơn của A | Một ảnh đang dùng, thêm một mục lịch sử |
| Hồ sơ cũ đã gắn A, gắn A cho hồ sơ khác | Từ chối liên kết cùng một mã với hai hồ sơ |
| Đổi tài khoản, mở hồ sơ lưu trữ | Chặn truy cập khi không đủ quyền, không tạo bản sao |
| Xuất ảnh đối chiếu và bộ dữ liệu AI | Ảnh JPEG bàn giao vẫn đọc được đúng mã. Bộ dữ liệu AI và album vết thương không có ảnh mã hoặc khóa tra cứu |
| Chuyển sang ứng dụng khác khi đang xem ảnh | Khi quay lại, phải chọn **Xem ảnh mã** để mở lại ảnh |
