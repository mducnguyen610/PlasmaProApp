# Phân đoạn ảnh vết thương bằng V5

## Phạm vi

Mô-đun Expo `PlasmaSeg` chạy ONNX Runtime 1.22.0 trên CPU, ở Android và iPhone. Cần tạo lại APK hoặc bản iPhone để nạp mô-đun. Expo Go không có mô-đun này nên dùng bộ dò màu. Ảnh và kết quả được xử lý trên thiết bị. Camera trực tiếp vẫn dùng bộ dò màu để hướng dẫn chụp. V5 chỉ chạy trên ảnh tĩnh.

Tệp được cung cấp dưới tên `requirements.txt` thực chất là mô hình ONNX 57.304.585 byte, opset 17. Mười phần trong `android/src/main/assets/plasmaseg` được ghép theo thứ tự 0–9 và kiểm tra SHA-256: Android làm một lần rồi lưu vào vùng lưu trữ riêng, iPhone đọc thẳng từ gói ứng dụng mỗi lần nạp mô hình. Hai nền tảng dùng chung các tệp này. Mã băm là `2d5674ae42736916974ef6c57fc8d3e5ca8e748a8081a3d2f7cd3979f856cc15`. Thay mô hình cần cập nhật mã băm, kích thước, phiên bản và kiểm tra lại quy cách đầu vào, đầu ra.

ONNX Runtime cho iPhone không lấy từ CocoaPods vì máy chủ `download.onnxruntime.ai` trả sai chứng chỉ TLS, `pod install` thất bại ([microsoft/onnxruntime#34408](https://github.com/microsoft/onnxruntime/issues/34408), xem ngày 26/12/2026). `ios/fetch_onnxruntime.rb` tải gói chính thức `Microsoft.ML.OnnxRuntime` 1.22.0 từ nuget.org (121 MB) ở lần `pod install` đầu, kiểm tra SHA-256 rồi lấy `onnxruntime.xcframework` trong gói. Đổi phiên bản thì đổi cả `android/build.gradle`.

## Cách xử lý

- Mô hình nhận `rgb` và trả về `probability`. Đồ thị đã có phép trừ trung bình, chia độ lệch chuẩn và Sigmoid.
- Do thiếu chương trình dự đoán gốc, bản thử nghiệm dùng RGB trong khoảng 0–1, định dạng NCHW, sửa hướng theo EXIF, giữ tỉ lệ và đệm đen thành 512 × 512 pixel. Ngưỡng thử nghiệm là 0,5. Các lựa chọn này cần được nhóm AI xác nhận.
- `V5Scales` (Java cho Android, C++ cho iPhone, phải giữ giống nhau) chạy mạng tối đa hai lượt. Lượt đầu đưa cạnh dài của ảnh về 128 điểm giữa khung 512 để tìm vết. Lượt sau chọn tỉ lệ 0,4, 0,6 hoặc 1 để cạnh dài của vết gần 50 điểm, là cỡ mạng nhận tốt. Vết lớn trong khung dùng ngay lượt đầu. Lượt đầu lâu hơn 5 giây và đã thấy vết thì không chạy lượt sau.
- Bỏ phần đệm và tách vùng liên thông theo 4 hướng. Loại vùng chạm mép (trừ ảnh chụp từng phần, vì khung cắt ngang vết) hoặc chiếm dưới 0,02% hay từ 68% diện tích ảnh. Ngưỡng dưới áp dụng cho cả số pixel của vùng và diện tích đa giác sau khi rút gọn. Đường bao ngoài bỏ qua lỗ bên trong, tối đa 32 đỉnh. Vùng lớn nhất dùng để định vị ban đầu. Chỉ gợi ý nếu đúng một đường bao chứa điểm bác sĩ chọn.
- Khi V5 chạy thành công nhưng không có vùng phù hợp, bác sĩ khoanh thủ công. Nếu thiếu mô-đun, gặp lỗi kỹ thuật hoặc chờ quá 12 giây, ứng dụng dùng bộ dò màu. Kết quả của bộ dò màu không được ghi là V5. Trên máy không có V5, khi bác sĩ chạm vào vết mà không tìm được bờ quanh điểm chạm, ứng dụng gợi ý vùng của bộ dò màu nếu vùng đó chứa điểm chạm và ghi phiên bản `1+color_mlp_v2`. Ảnh cũ có dự đoán đã lưu tiếp tục dùng dự đoán đó.
- Khi có vùng được nhận diện, ảnh lưu mã bộ nhận diện và phiên bản cùng đường bao dự đoán. Không gán độ tin cậy giả. Diện tích ước tính từ tem được lưu riêng với số đo bác sĩ nhập.

## Kiểm tra

Chạy tại thư mục gốc sau khi cài các thư viện dự án. Tập lệnh Python được viết lại để kiểm tra độc lập. Tệp PNG là mặt nạ nhị phân ở độ phân giải suy luận sau khi bỏ đệm, trước khi lọc vùng và rút gọn đường bao.

```bash
node src/lib/ai/result.test.ts
javac -d /tmp/v5-test scripts/cong-cu/v5/V5ScalesTest.java modules/plasma-seg/android/src/main/java/expo/modules/plasmaseg/V5Scales.java
java -cp /tmp/v5-test expo.modules.plasmaseg.V5ScalesTest
g++ -std=c++20 -Wall -o /tmp/v5-scales modules/plasma-seg/test/V5ScalesTest.cpp && /tmp/v5-scales
python -m pip install -r scripts/cong-cu/v5/requirements.txt
python scripts/cong-cu/v5/predict.py assets/public-wounds/wound_main-1219.jpg v5-mask.png
```

Trên điện thoại Android, cài APK của PR rồi thử ở chế độ máy bay với ảnh mẫu công khai. Mở thông tin ảnh để kiểm tra tên mô-đun. Thử ảnh ngang, ảnh dọc, ảnh xoay theo EXIF, ảnh có nhiều vùng và ảnh không có gợi ý. Đổi điểm chọn, kiểm tra vị trí đường viền, hiệu chỉnh, lưu rồi mở lại. Thử lại trên Expo Go để kiểm tra chế độ dự phòng. Chỉ dùng dữ liệu mô phỏng. Chưa có kết quả đánh giá độ chính xác lâm sàng.

## Kiểm thử lại bộ lọc vùng nhỏ trên PR #105

So sánh với commit 9c5a7a1 trên Linux, ONNX Runtime 1.21, CPU, RGB 512 × 512, nội suy song tuyến tính, ngưỡng pixel 0,5. Cả 248 bản đồ xác suất trùng khớp với lần chạy trước. So sánh hai phiên bản TypeScript trên cùng mặt nạ nhị phân. Tính Dice và IoU riêng cho mỗi ảnh rồi lấy trung bình, kiểm tra tâm pixel nằm trong đa giác.

| FUSeg validation, 195 ảnh có nhãn không rỗng | 0,08% | 0,02% |
| --- | ---: | ---: |
| Có đường viền | 182 | 193 |
| Có nhiều đường viền | 59 | 80 |
| Dice của hợp các đường viền | 0,7793 | 0,8058 |
| IoU của hợp các đường viền | 0,6973 | 0,7142 |
| Dice từ 0,8 trở lên | 142 | 139 |
| Chọn được một viền theo điểm mô phỏng | 179 | 188 |
| Dice của viền được chọn so với toàn bộ nhãn | 0,7937 | 0,8256 |

Điểm mô phỏng là tâm pixel xa nền nhất trong nhãn chuẩn theo khoảng cách Euclid. Tính cả ca không chọn được với Dice bằng 0. Phép thử có sử dụng nhãn để đặt điểm nên chỉ đánh giá chức năng chọn vùng. Bác sĩ vẫn cần xác nhận hoặc chỉnh viền. Dữ liệu có cặp FU0303 và FU0339 trùng ảnh nhưng khác nhãn, giữ cả hai để so sánh với lần trước.

Ở 5 ảnh FUSeg có nhãn rỗng, cả hai phiên bản đều tạo viền trên 4 ảnh. Mendeley v3 có 6 ảnh, mỗi ảnh thử bản gốc, ba góc xoay, lật ngang, hai mức sáng và làm mờ Gaussian. Số lượt có viền tăng từ 38 lên 39 trên 48 lượt, chưa có nhãn để tính độ chính xác. Đây là tập đã dùng để chọn ngưỡng. Chưa kiểm chứng trên tập độc lập hoặc trên điện thoại.

## Chạy hai cỡ ảnh, 25/12/2026

Mạng bỏ sót vết chiếm phần lớn khung. So sánh bản một lượt và bản hai lượt bằng chính `V5Scales.java` với ONNX Runtime 1.22.0 trên JVM (Linux, CPU) và `fromV5`. Ảnh FUSeg validation đã bỏ viền đen. Ảnh gần và ảnh từng phần được cắt từ cùng ảnh: ô vuông có cạnh bằng 1,8 lần vết, hoặc 1,1 lần vết với tâm nằm ở mép vết. Dice trung bình của đường viền lớn nhất, tính 0 khi không có viền.

| Ảnh | Ảnh chẵn, dùng để chọn tỉ lệ | Ảnh lẻ, chỉ để đối chiếu |
| --- | ---: | ---: |
| Toàn cảnh | 0,806 → 0,808 | 0,755 → 0,767 |
| Chụp gần, trọn vết | 0,196 → 0,759 | 0,181 → 0,710 |
| Từng phần, khung cắt ngang vết | 0,059 → 0,469 | 0,038 → 0,380 |

Trung bình 1,6 lượt chạy mỗi ảnh. Ở 5 ảnh có nhãn rỗng, cả hai bản đều tạo viền trên 4 ảnh. Chưa rõ V5 có học từ tập này không. Chưa đo thời gian và độ chính xác trên điện thoại.
