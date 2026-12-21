# Phân đoạn ảnh vết thương bằng V5

## Phạm vi

Mô-đun Expo `PlasmaSeg` chạy ONNX Runtime Android 1.22.0 trên CPU. Cần tạo lại APK để nạp mô-đun. Ảnh và kết quả được xử lý trên thiết bị. Camera trực tiếp vẫn dùng bộ dò màu để hướng dẫn chụp. V5 chỉ chạy trên ảnh tĩnh.

Tệp được cung cấp dưới tên `requirements.txt` thực chất là mô hình ONNX 57.304.585 byte, opset 17. Mười phần trong `android/src/main/assets/plasmaseg` được ghép theo thứ tự 0–9 và kiểm tra SHA-256 khi cài mô hình lần đầu vào vùng lưu trữ riêng. Mã băm là `2d5674ae42736916974ef6c57fc8d3e5ca8e748a8081a3d2f7cd3979f856cc15`. Thay mô hình cần cập nhật mã băm, kích thước, phiên bản và kiểm tra lại quy cách đầu vào, đầu ra.

## Cách xử lý

- Mô hình nhận `rgb` và trả về `probability`. Đồ thị đã có phép trừ trung bình, chia độ lệch chuẩn và Sigmoid.
- Do thiếu chương trình dự đoán gốc, bản thử nghiệm dùng RGB trong khoảng 0–1, định dạng NCHW, sửa hướng theo EXIF, giữ tỉ lệ và đệm đen thành 512 × 512 pixel. Ngưỡng thử nghiệm là 0,5. Các lựa chọn này cần được nhóm AI xác nhận.
- Bỏ phần đệm và tách vùng liên thông theo 4 hướng. Loại vùng chạm mép hoặc chiếm dưới 0,08% hay từ 68% diện tích ảnh. Đường bao ngoài bỏ qua lỗ bên trong, tối đa 32 đỉnh. Vùng lớn nhất dùng để định vị ban đầu. Chỉ gợi ý nếu đúng một đường bao chứa điểm bác sĩ chọn.
- Khi V5 chạy thành công nhưng không có vùng phù hợp, bác sĩ khoanh thủ công. Nếu thiếu mô-đun, gặp lỗi kỹ thuật hoặc chờ quá 12 giây, ứng dụng dùng bộ dò màu. Kết quả của bộ dò màu không được ghi là V5. Ảnh cũ có dự đoán đã lưu tiếp tục dùng dự đoán đó.
- Khi có vùng được nhận diện, ảnh lưu mã bộ nhận diện và phiên bản cùng đường bao dự đoán. Không gán độ tin cậy giả. Diện tích ước tính từ tem được lưu riêng với số đo bác sĩ nhập.

## Kiểm tra

Chạy tại thư mục gốc sau khi cài các thư viện dự án. Tập lệnh Python được viết lại để kiểm tra độc lập. Tệp PNG là mặt nạ nhị phân ở độ phân giải suy luận sau khi bỏ đệm, trước khi lọc vùng và rút gọn đường bao.

```bash
node src/lib/ai/result.test.ts
python -m pip install -r scripts/v5/requirements.txt
python scripts/v5/predict.py assets/public-wounds/wound_main-1219.jpg v5-mask.png
```

Trên điện thoại Android, cài APK của PR rồi thử ở chế độ máy bay với ảnh mẫu công khai. Mở thông tin ảnh để kiểm tra tên mô-đun. Thử ảnh ngang, ảnh dọc, ảnh xoay theo EXIF, ảnh có nhiều vùng và ảnh không có gợi ý. Đổi điểm chọn, kiểm tra vị trí đường viền, hiệu chỉnh, lưu rồi mở lại. Thử lại trên Expo Go để kiểm tra chế độ dự phòng. Chỉ dùng dữ liệu mô phỏng. Chưa có kết quả đánh giá độ chính xác lâm sàng.
