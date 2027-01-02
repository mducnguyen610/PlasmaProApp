# Plasma Pro

Plasma Pro là ứng dụng di động hỗ trợ bác sĩ thu thập ảnh, gán nhãn và theo dõi vết thương theo thời gian, lập phác đồ và theo dõi điều trị bằng máy plasma lạnh cầm tay. Ứng dụng viết bằng React Native, TypeScript và Expo SDK 58. Máy chủ bản thử viết bằng NestJS và PostgreSQL 18.

> **Chỉ dùng dữ liệu mô phỏng với bản trình diễn.** Không nhập thông tin, mã định danh hoặc ảnh của bệnh nhân thật. Trên màn hình đầu tiên, chọn **Bác sĩ**, **Bệnh nhân** hoặc **Quản trị viên**. Thao tác chọn vai trò không xác thực danh tính.

Người tiếp nhận dự án đọc [tài liệu bàn giao](docs/ban-giao.md) trước.

## Các phần của hệ thống

| Phần | Vị trí | Cần máy chủ |
| --- | --- | --- |
| Ứng dụng bản đầy đủ: bác sĩ, bệnh nhân, quản trị viên | [src](src) | Không bắt buộc |
| Ứng dụng bản thu thập ảnh: chỉ bác sĩ | Cùng mã nguồn, chọn khi dựng. Xem [hai bản ứng dụng](docs/huong-dan/hai-ban-ung-dung.md) | Không |
| Máy chủ bản thử | [server](server/README.md) | |

## Dữ liệu được lưu ở đâu?

Bản đầy đủ có hai chế độ hồ sơ. Hai chế độ tách nhau, không tự chuyển dữ liệu qua lại.

- **Hồ sơ trên máy.** Hồ sơ, ảnh, nhãn và phiếu nằm trên thiết bị đang dùng, không tự sao lưu và không đồng bộ. Để xem báo cáo do bệnh nhân tạo, bác sĩ phụ trách mở tài khoản của mình trên cùng thiết bị. Quản trị viên khôi phục dữ liệu mẫu sẽ xóa mọi thay đổi đã lưu trên thiết bị.
- **Hồ sơ máy chủ (bản thử).** Bấm **Đăng nhập máy chủ (bản thử)** ở màn đầu. Hồ sơ nằm trên máy chủ và dùng chung giữa các thiết bị. Một số màn của bệnh nhân chưa làm ở chế độ này. Xem [hồ sơ máy chủ trên ứng dụng](server/README.md).

## Quy trình dành cho bác sĩ

1. Chọn hồ sơ đã lưu hoặc tạo hồ sơ mới với tuổi và giới tính. Không ghi họ tên.
2. Chọn vết thương hoặc tìm vị trí mới bằng từ khóa, ví dụ “got trai”. Ghi nguyên nhân, mức xác nhận và thời điểm xuất hiện.
3. Chọn cách chụp, dán tem 15 × 15 mm và chụp trực tiếp đúng 5 ảnh.

   | Cách chụp | Khi nào dùng | Tem tối thiểu |
   | --- | --- | --- |
   | Vừa khung | Thấy trọn vết trong một ảnh | 1 tem mỗi ảnh |
   | Vết lớn | Vẫn thấy trọn vết nhưng vết lớn | 2 tem ở hai phía đối diện |
   | Từng phần | Không thấy trọn vết. Phần sau có vùng chung với phần trước | 2 tem riêng biệt mỗi ảnh |
   | Hai mặt | Vết nằm trên hai mặt phẳng | 1 tem trên mỗi mặt |

4. Chọn ảnh đại diện và kiểm tra các khung vàng rồi xác nhận cùng lúc. Nếu chụp từng phần, chỉ nhập diện tích toàn vết khi có số đo độc lập. Nếu chưa có, chọn “Chưa có số đo” để phiếu ghi nhận “Không thể đo”. Chuyển đến bước 8, đánh giá mô trên phiếu. Không cộng diện tích các phần.
5. Với ảnh toàn vết, kiểm tra đường viền gợi ý hoặc di ngón tay để khoanh bờ.
6. Xác nhận ước tính theo tem hoặc đo lại. Đoạn AB dùng để đối chiếu khoảng cách. Số đo độc lập được lưu riêng.
7. Khoanh và xác nhận từng vùng mô rồi chọn **Điền phiếu**.
8. Điền đủ các mục bắt buộc rồi chọn **Xem lại**.
9. Chọn **Lưu ảnh và phiếu** để ghi cả bộ ảnh và phiếu vào hồ sơ. Chưa điền phiếu thì chọn **Lưu ảnh, điền phiếu sau**. Trước đó, ứng dụng chỉ giữ bản nháp. Các bộ cũ ít hơn 5 ảnh vẫn xem được.

Mỗi bộ ảnh được lưu riêng, kể cả khi chụp cùng vết thương nhiều lần trong ngày. Lịch sử xếp theo giờ chụp sớm nhất trong bộ. Đổi ảnh đại diện hoặc hoàn thành phiếu sau đó vẫn giữ nguyên mốc chụp.

## Gợi ý đường viền bằng V5

Bản Android và bản iPhone dựng riêng có mô-đun `PlasmaSeg` chạy mô hình V5 ngay trên điện thoại sau khi chụp hoặc chọn ảnh. Khi đánh dấu ảnh đại diện, kiểm tra đường viền gợi ý rồi xác nhận hoặc chỉnh sửa. Nếu có nhiều vùng, chọn vùng phù hợp. Khi thiếu gợi ý hoặc viền sai, chạm vào giữa vết, trên khung camera hoặc trên ảnh đã chụp, để tìm lại viền. Vẫn không được thì di ngón tay theo bờ để vẽ trực tiếp.

V5 chưa được kiểm chứng lâm sàng. Tem 15 × 15 mm dùng để quy đổi diện tích sau khi xác nhận đường viền. Expo Go trên iPhone và bản web dùng bộ dò màu để ngắm khi chụp, và chỉ gợi ý viền trên ảnh khi đã chạm vào vết. Lấy nét đúng điểm chạm chỉ có trên bản Android. Xem [cách kiểm tra V5 và các giới hạn](modules/plasma-seg/README.md).

## Cài đặt và chạy thử

### Android

Tải tệp APK từ [trang phát hành](https://github.com/mducnguyen610/PlasmaProApp/releases) nếu phiên bản cần thử đã có tệp đính kèm. Sau khi cài đặt, ứng dụng có thể chạy độc lập trên điện thoại.

- [Quét mã bệnh nhân trên Android](docs/huong-dan/quet-ma-benh-nhan.md)
- [Tạo bản cài đặt và kiểm tra kết nối USB](docs/huong-dan/chay-usb-android.md)

### iPhone với Expo Go

Cài **Expo Go** tương thích với Expo SDK 58 trên iPhone. Máy tính cần có Node.js phiên bản 22.13 trở lên trong nhánh 22 hoặc phiên bản 24.3 trở lên.

1. Kết nối iPhone và máy tính với cùng một mạng Wi-Fi.
2. Trên máy tính, mở cửa sổ dòng lệnh tại thư mục chứa `PlasmaProApp` và chạy các lệnh sau.

   ```bash
   cd PlasmaProApp
   npm install
   npx expo start --go
   ```

   Trên Windows, bạn cũng có thể nhấp đúp vào [chay-tren-iphone.bat](scripts/chay-tren-iphone.bat) để cài thư viện và khởi động Expo.

3. Mở **Camera** trên iPhone, quét mã QR trong cửa sổ dòng lệnh và chọn **Mở trong Expo Go**.

Nếu mạng Wi-Fi chặn kết nối giữa các thiết bị, chạy `npx expo start --tunnel`. Để chạy thử trên trình duyệt, dùng `npm run web` trong thư mục dự án.

Để thử quét mã bằng Expo Go, xem [quét mã thử nghiệm](docs/huong-dan/quet-ma-thu-nghiem.md).

### Máy chủ

Cần Docker. Các lệnh nằm trong [server/README.md](server/README.md).

## Cấu trúc dự án

| Thư mục | Nội dung |
| --- | --- |
| [src/app](src/app) | Màn hình và điều hướng bằng Expo Router |
| [src/components](src/components) | Thành phần giao diện dùng chung |
| [src/lib](src/lib) | Nghiệp vụ, lưu trữ và kiểm thử đơn vị |
| [modules](modules) | Mô-đun gốc: mã vạch, đo sáng, USB và mô hình V5 |
| [server](server/README.md) | API NestJS, cơ sở dữ liệu PostgreSQL, sao lưu và kiểm thử |
| [assets](assets) | Biểu tượng, phông chữ và [nguồn ảnh mẫu](assets/public-wounds/README.md) |
| [scripts](scripts) | Kịch bản kiểm thử trên trình duyệt và công cụ phát triển |
| [docs](docs/README.md) | Thiết kế, hướng dẫn, tài liệu bàn giao và báo cáo lịch sử |

Quy ước phát triển nằm trong [AGENTS.md](AGENTS.md). Xem [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) khi sửa giao diện.

## Kiểm tra mã nguồn

```bash
npx tsc --noEmit
npx expo lint
npm test
```

Kiểm thử máy chủ chạy riêng trong thư mục `server`, cần PostgreSQL. Khi chạy kịch bản Playwright, làm theo hướng dẫn đầu mỗi tệp. Ghi kết quả vào `test-results/`, Git bỏ qua thư mục này.

## Tạo và phát hành bản cài đặt Android

[Quy trình tạo tệp APK](.github/workflows/android-apk.yml) chỉ chạy trên GitHub Actions khi được yêu cầu: khởi chạy thủ công trong thẻ **Actions**, đẩy mã lên nhánh `apk/*` hoặc đẩy tag phát hành. Mở, cập nhật hay gộp yêu cầu hợp nhất mã (pull request) không tự dựng APK.

- **Tải bản kiểm thử.** Đăng nhập GitHub, mở lần chạy thành công và tải tệp trong mục **Artifacts**.
- **Phát hành phiên bản.** Khi đẩy thẻ phiên bản bắt đầu bằng `v`, chẳng hạn `v1.0.1`, quy trình sẽ tạo tệp APK và đính kèm vào bản phát hành tương ứng trong **Releases**.
- **Tạo bản cài đặt bằng EAS.** Dùng cấu hình `usb-thu` trong [eas.json](eas.json).
