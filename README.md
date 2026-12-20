# Plasma Pro

Ứng dụng Expo SDK 58, React Native và TypeScript hỗ trợ thu thập ảnh và theo dõi vết thương trong đồ án Plasma Pro.

**Bản trình diễn chỉ dùng dữ liệu mô phỏng.** Chọn vai trò **Bác sĩ**, **Bệnh nhân** hoặc **Quản trị viên** ngay trên màn hình đầu. Việc chọn vai trò không xác thực danh tính. Không nhập thông tin bệnh nhân thật.

## Luồng bác sĩ

1. Quét mã thử nghiệm hoặc chọn bệnh nhân đã có trên máy.
2. Chọn hoặc tạo vết thương. Nên chụp 3–5 ảnh cho mỗi vết thương trong một lần khám.
3. Chọn ảnh đại diện, hiệu chuẩn bằng tem 25 × 25 mm và đánh dấu vết thương.
4. Hoàn thành phiếu đánh giá cho vết thương. Kiểm tra lại phiếu đã lưu trong mục **Đánh giá**.

**Lưu trữ dữ liệu**

Bản trình diễn hoạt động không cần máy chủ (backend). Hồ sơ, ảnh, nhãn và phiếu đánh giá chỉ lưu trên thiết bị đang dùng. Ứng dụng không tự sao lưu lên máy chủ hoặc đồng bộ giữa các thiết bị. Bác sĩ chỉ xem được báo cáo của bệnh nhân khi mở đúng tài khoản trên cùng thiết bị. Việc xuất tệp nghiên cứu là thao tác riêng.

Khôi phục dữ liệu mô phỏng bằng tài khoản quản trị sẽ xóa các thay đổi trên máy.

## Chạy trên iPhone (Expo Go)

1. Cài **Expo Go** tương thích SDK 58 từ App Store trên iPhone. Laptop cần Node.js 22.13 trở lên (hoặc 24.3 trở lên).
2. iPhone và laptop dùng chung một mạng Wi-Fi.
3. Trên laptop:

   ```bash
   cd PlasmaProApp
   npm install
   npx expo start --go
   ```

   Trên Windows, nhấp đúp `scripts/chay-tren-iphone.bat` để chạy các lệnh trên.

4. Mở app **Camera** trên iPhone, quét mã QR hiện trong terminal, chọn "Mở trong Expo Go".

Nếu mạng trường chặn kết nối giữa các máy, chạy `npx expo start --tunnel`.

Chạy thử trên trình duyệt bằng `npm run web`.

### Quét mã mô phỏng trên iPhone trong Expo Go

Chạy `npx expo start --go` rồi chọn vai trò bác sĩ. Chỉ dùng mã giả lập, không dùng dữ liệu bệnh nhân thật.

1. Mở **Quét mã bệnh nhân** và cho phép dùng camera. Đưa một mã QR hoặc Code 128 chứa `DEMO-001` vào camera.
2. Giữ yên máy để tự chụp. Kiểm tra ảnh cắt, đối chiếu phần cuối mã rồi chọn **Tạo hồ sơ**. Quét lại cùng mã trên iPhone này để mở hồ sơ đã tạo.
3. Để liên kết bệnh nhân đã có, mở menu hồ sơ, chọn **Mã thử nghiệm** rồi **Liên kết mã thử nghiệm**. Thử với mã khác, ví dụ `DEMO-002`.
4. Từ Hình ảnh hoặc Đánh giá, mã chưa liên kết sẽ không tạo bệnh nhân mới.

Mã dài 1 đến 64 ký tự, bắt đầu bằng chữ cái Latin không dấu hoặc chữ số. Các ký tự sau có thể thêm dấu chấm, gạch dưới và gạch nối. Mã phân biệt hoa thường, giữ số 0 ở đầu. Không dùng URL.

Mỗi bệnh nhân có một ảnh mã JPEG cục bộ trong thư mục riêng `demo-barcode`. Quét lại để mở hồ sơ không thay ảnh. Liên kết cũ chưa có ảnh được bổ sung khi xác nhận. Trong **Mã thử nghiệm**, chọn **Xem ảnh mã** hoặc **Thay ảnh mã** và quét lại đúng mã để thay. Với QR, ứng dụng đọc lại ảnh cắt để kiểm tra. Với mã vạch một chiều, cần tự đối chiếu ảnh trước khi lưu.

Ảnh có thể đọc được mã gốc và không được mã hóa riêng. Chỉ dùng mã giả. Chỉ mục lưu giá trị băm và tên tệp ngẫu nhiên. Ảnh không thuộc bộ ảnh vết thương hoặc dữ liệu xuất cho AI. Xóa dữ liệu ứng dụng sẽ mất ảnh và liên kết. Bản Android tiếp tục dùng kho ảnh mã riêng.

## Cấu trúc dự án

| Thư mục | Nội dung |
| --- | --- |
| [src/app](src/app) | Màn hình và điều hướng Expo Router |
| [src/components](src/components) | Thành phần giao diện dùng chung |
| [src/lib](src/lib) | Nghiệp vụ, lưu trữ và kiểm thử đơn vị |
| [modules](modules) | Mô-đun gốc cho AR, mã vạch, đo sáng và USB |
| [assets](assets) | Biểu tượng, phông chữ và [nguồn ảnh mẫu](assets/public-wounds/README.md) |
| [scripts](scripts) | Kịch bản kiểm thử và công cụ phát triển |
| [docs](docs/README.md) | [Mục lục tài liệu](docs/README.md) gồm hồ sơ thiết kế, hướng dẫn và báo cáo theo từng đợt |

Quy ước phát triển nằm trong [AGENTS.md](AGENTS.md). Xem [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) khi sửa giao diện.

## Kiểm tra mã nguồn

```bash
npx tsc --noEmit
npx expo lint
npm test
```

Khi chạy kịch bản Playwright, truyền thư mục lưu kết quả theo hướng dẫn đầu mỗi tệp. Ví dụ khi bản web đang chạy trên cổng 8081 và môi trường đã có Playwright cùng Chromium

```bash
node scripts/kiem-thu-trang-chu-quet.cjs http://localhost:8081 test-results/trang-chu-quet
```

Nếu bỏ qua thư mục đầu ra, ba kịch bản `kiem-thu-dot-12.cjs`, `kiem-thu-gd-b-cn2.cjs` và `kiem-thu-tb-8.cjs` ghi vào các thư mục con tương ứng của `test-results/`. Git bỏ qua thư mục này. Chỉ đưa bằng chứng kiểm thử đã chọn lọc và kiểm tra dữ liệu vào `docs/`.

## Android

Tải APK ở trang [Releases](https://github.com/mducnguyen610/PlasmaProApp/releases) rồi cài thẳng lên điện thoại Android. Ứng dụng chạy không cần máy tính. Dữ liệu lưu trên điện thoại.

[Quy trình Android APK](.github/workflows/android-apk.yml) tự dựng APK trên GitHub Actions mỗi khi mở pull request hoặc push vào master. Tải APK ở mục Artifacts của lần chạy.

Để đưa APK lên trang Releases, tạo Release mới với tag bắt đầu bằng `v`, ví dụ `v1.0.1`. APK được dựng và gắn vào Release đó sau khoảng 20 phút.

Xem [hướng dẫn dựng và thử kết nối USB trên Android](docs/huong-dan/chay-usb-android.md). Khi dựng bằng EAS, dùng cấu hình `usb-thu` trong [eas.json](eas.json).

[README của bản trước khi dọn kho](https://github.com/mducnguyen610/PlasmaProApp/blob/73d7b3458102c7287fc6ef6c41b362a17a3dcb26/README.md) lưu bảng đối chiếu đặc tả cũ và liên kết đến các APK SDK 57 để tham khảo.
