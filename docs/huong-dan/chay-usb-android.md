# Kiểm tra kết nối USB trên Android

Để kết nối điện thoại với mạch Plasma Pro, cần dùng bản Android có mô-đun `modules/plasma-usb`. Expo Go và phiên bản web không hỗ trợ kết nối trực tiếp với mạch qua mô-đun này.

## Chuẩn bị

| Thành phần | Yêu cầu |
| --- | --- |
| Điện thoại Android | Hỗ trợ chế độ USB Host (OTG) |
| Cáp kết nối | Cáp OTG phù hợp với cổng điện thoại và cổng trên mạch. Nếu cả hai đều dùng USB-C, chọn cáp USB-C hỗ trợ truyền dữ liệu |
| Mạch Plasma Pro | Sử dụng bộ chuyển đổi USB/UART CP2102N. Nếu ứng dụng không nhận ra mạch, ghi lại mã nhà sản xuất và mã sản phẩm (VID:PID) |
| Môi trường tạo bản cài đặt | Tài khoản Expo nếu dùng EAS Build hoặc Android Studio và Android SDK nếu tạo bản cài đặt trên máy tính |

## Tạo bản cài đặt

Chạy một trong hai nhóm lệnh sau tại thư mục gốc của dự án.

### Cách 1. Dùng EAS Build

```bash
npm install
npx eas-cli@latest login
npx eas-cli@latest build -p android --profile usb-thu
```

Cấu hình `usb-thu` trong [eas.json](../../eas.json) tạo tệp APK có thể cài trực tiếp. Sau khi quá trình tạo bản cài đặt hoàn tất, mở liên kết tải tệp do EAS cung cấp trên điện thoại.

### Cách 2. Dùng Android Studio và Android SDK

Kết nối điện thoại với máy tính và bật chế độ gỡ lỗi qua USB.

```bash
npm install
npx expo run:android
```

Expo tự tạo thư mục `android/`, biên dịch ứng dụng và cài đặt trên điện thoại. Không chỉnh sửa trực tiếp thư mục này hoặc đưa thư mục vào Git.

## Kiểm tra đường truyền

1. Chọn vai trò **Quản trị viên**. Trong mục **Thiết bị**, chọn **Chẩn đoán kết nối USB/UART**.
2. Kiểm tra dòng **Đang dùng** trong phần **Đường truyền**. Nếu ứng dụng đang dùng **Thiết bị giả lập**, chọn **Dùng USB thật**. Dòng trạng thái cần hiển thị **USB thật (Android)**.
3. Kết nối điện thoại với mạch bằng cáp OTG. Chọn **Kết nối** và cấp quyền truy cập thiết bị USB khi Android yêu cầu.
4. Đối chiếu nhật ký với bảng dưới đây. Các câu hỏi F3, F8 và F13 thuộc [đặc tả giao tiếp USB/UART](../thiet-ke/icd-usb-uart.md).

| Dấu hiệu | Ý nghĩa | Cách kiểm tra |
| --- | --- | --- |
| Đã kết nối và có dòng **Gửi** `$INF*41` | Ứng dụng đã mở cổng và gửi lệnh truy vấn | Kiểm tra dòng **Nhận** |
| Có dòng **Nhận** `$INF,...` | Mạch đã phản hồi lệnh truy vấn | Ghi lại phiên bản phần mềm nhúng và mã mẫu máy |
| Không có phản hồi, ứng dụng dùng bảng dự phòng | Mạch có thể chưa hỗ trợ `INF`, `CAP` hoặc hai bên đặt tốc độ truyền khác nhau | Đối chiếu câu F3 và F8 với nhóm phần mềm nhúng |
| “Chưa thấy thiết bị USB nào” | Điện thoại chưa nhận thiết bị | Kiểm tra chế độ OTG và thử cáp khác |
| “Không thấy máy Plasma Pro” kèm mã VID:PID | Mã thiết bị khác `10C4:EA60` | Ghi lại mã để nhóm phát triển đối chiếu với `PROTOCOL.usb` và câu F13 |
| “Chưa được cho phép truy cập USB” | Ứng dụng chưa có quyền truy cập | Rút cáp, cắm lại, chọn **Kết nối** rồi chọn **Cho phép** |
| “Chỉ hỗ trợ cầu CP210x” | Bộ chuyển đổi chưa được hỗ trợ | Xác định loại bộ chuyển đổi và trình điều khiển cần bổ sung |

Rút cáp khi thiết bị đang kết nối để kiểm tra phản ứng của ứng dụng. Trạng thái dự kiến là **Chưa kết nối**, kèm thông báo **Đã rút cáp USB**.

## Kiểm tra nhật ký phiên điều trị

Màn hình chẩn đoán chỉ cho phép gửi cấu hình thử đến thiết bị giả lập. Khi kết nối với mạch thật, ứng dụng lấy thông số từ liệu trình đã được bác sĩ xác nhận và ghi nhật ký mỗi lần nạp.

1. Chọn vai trò **Bệnh nhân** với hồ sơ thử nghiệm đã được bác sĩ giao thiết bị. Kết nối lại cáp và mở mục **Thiết bị** để nạp liệu trình.
2. Mở **Theo dõi phiên điều trị** trước khi bắt đầu phiên trên thiết bị. Giữ màn hình này mở cho đến khi phiên kết thúc.
3. Kiểm tra bản ghi trong nhật ký và trạng thái **Đã chiếu** trên màn hình tổng quan của bác sĩ.
4. Mở lại màn hình chẩn đoán. Dòng **Gửi** cần bắt đầu bằng `$CFG,` rồi đến mã hồ sơ. Phản hồi dự kiến là `$ACK,CFG*27`. Đối chiếu từng byte với dữ liệu từ cổng gỡ lỗi của mạch.

Lưu ảnh chụp nhật ký ở dạng thập lục phân để đối chiếu với nhóm phần mềm nhúng và làm minh chứng cho Chương 4.

## Giới hạn của bản thử nghiệm

- Ứng dụng chỉ hỗ trợ bộ chuyển đổi CP210x. Các loại khác cần có trình điều khiển tương ứng.
- Sau khi cắm cáp, người dùng cần mở ứng dụng và chọn **Kết nối**.
- Các giá trị giao thức có dấu `confirmed: false` vẫn là giả định, cần nhóm phần mềm nhúng xác nhận.
- Phiên bản iPhone chưa hỗ trợ kết nối USB trực tiếp với mạch. Xem câu F4 trong đặc tả.

## Tài liệu tham khảo

Các liên kết sau được giữ từ tài liệu gốc và chưa được đối chiếu lại với cấu hình hiện tại.

1. Android Developers. [USB host overview](https://developer.android.com/develop/connectivity/usb/host).
2. Silicon Labs. [AN571: CP210x Virtual COM Port Interface](https://www.silabs.com/documents/public/application-notes/AN571.pdf).
3. Expo. [Create a development build](https://docs.expo.dev/develop/development-builds/create-a-build/).
