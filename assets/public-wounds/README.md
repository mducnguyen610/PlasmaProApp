# Ảnh công khai dùng thử giao diện

Md Masudul Islam (2026). [Lower Limb and Feet Wound Image Dataset for Medical Analysis](https://doi.org/10.17632/hsj38fwnvr.3), Mendeley Data, phiên bản 3, công bố ngày 11/02/2026. [Giấy phép CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Sáu JPEG 331 × 331 được sao chép nguyên byte từ thư mục `wound_main` trong `Wound Image Dataset.zip`. Tệp `retired.png` là thông báo thay thế của Plasma Pro cho các chỉ số mẫu cũ.

| Mã mẫu | Tệp gốc |
| --- | --- |
| MD1177 | wound_main-1177.jpg |
| MD1219 | wound_main-1219.jpg |
| MD1597 | wound_main-1597.jpg |
| MD1639 | wound_main-1639.jpg |
| MD1723 | wound_main-1723.jpg |
| MD1765 | wound_main-1765.jpg |

SHA-256 của tệp ZIP bên trong gói tải về là `00370cab8eebe941fb25c7d7fc0e8fd34fc513cb96a04e695d0b6b2c8610bd2c`.

## Phạm vi sử dụng

- Mỗi mã là một ví dụ độc lập để thử giao diện. Mã hồ sơ và ngày nhập do ứng dụng tạo. Không suy diễn ngày chụp, chẩn đoán hay diễn biến điều trị giữa các ảnh.
- Không nhập mặt nạ, diện tích, nhãn mô hoặc kết quả AI. Ảnh đóng gói không thuộc tập xuất huấn luyện của ứng dụng.
- Dùng dữ liệu khởi tạo mới để xem đủ sáu mẫu. Giữ dữ liệu đã lưu trên máy. Không dùng lại các mã ảnh cũ cho ảnh mới để tránh ghép nhầm với đường viền hoặc số đo đã lưu.
- Các PNG tổng hợp cũ trong `assets/demo` chỉ phục vụ kiểm thử hồi quy của bộ phát hiện. Ứng dụng không nạp chúng.
