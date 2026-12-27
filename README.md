# Plasma Pro

Plasma Pro là ứng dụng di động hỗ trợ bác sĩ thu thập ảnh, gán nhãn và theo dõi vết thương theo thời gian. Ứng dụng được phát triển bằng React Native, TypeScript và Expo SDK 58.

> **Bản trình diễn chỉ dùng dữ liệu mô phỏng.** Không nhập thông tin, mã định danh hoặc ảnh của bệnh nhân thật. Trên màn hình đầu tiên, chọn **Bác sĩ**, **Bệnh nhân** hoặc **Quản trị viên**. Thao tác chọn vai trò không xác thực danh tính.

## Dữ liệu được lưu ở đâu?

Ứng dụng lưu hồ sơ, ảnh, nhãn và phiếu đánh giá **trên thiết bị đang dùng**. Bản trình diễn hoạt động không cần máy chủ. Dữ liệu không tự động sao lưu lên máy chủ hay đồng bộ giữa các thiết bị.

Để xem báo cáo do bệnh nhân tạo, bác sĩ phụ trách cần mở tài khoản của mình trên cùng thiết bị. Người có quyền xuất dữ liệu nghiên cứu có thể tạo tệp riêng.

**Lưu ý khi khôi phục dữ liệu mẫu.** Thao tác này của quản trị viên sẽ xóa các thay đổi đã lưu trên thiết bị.

## Quy trình dành cho bác sĩ

1. Quét mã thử nghiệm hoặc chọn hồ sơ đã lưu. Khi tạo hồ sơ bằng mã, ghi tuổi tại ngày ghi nhận và giới tính.
2. Chọn vết thương hoặc tìm vị trí mới bằng từ khóa, ví dụ “got trai”. Ghi nguyên nhân, mức xác nhận và thời điểm xuất hiện.
3. Chọn có chụp trọn vết thương trong một ảnh được không. Dán tem 15 × 15 mm và chụp trực tiếp đúng 5 ảnh.
   * **Có**. Chụp 5 góc, mỗi ảnh thấy toàn bộ bờ và ít nhất 1 tem.
   * **Không**. Chụp 5 phần liên tiếp, mỗi ảnh thấy ít nhất 2 tem riêng biệt. Phần sau phải có vùng chung với phần trước. Xem lại và xác nhận cả bộ phủ đủ vết thương.
4. Chọn ảnh đại diện và kiểm tra các khung vàng rồi xác nhận cùng lúc. Nếu chụp từng phần, chỉ nhập diện tích toàn vết khi có số đo độc lập. Nếu chưa có, chọn “Chưa có số đo” để phiếu ghi nhận “Không thể đo”. Chuyển đến bước 8, đánh giá mô trên phiếu. Không cộng diện tích các phần.
5. Với ảnh toàn vết, kiểm tra đường viền gợi ý hoặc di ngón tay để khoanh bờ.
6. Xác nhận ước tính theo tem hoặc đo lại. Đoạn AB dùng để đối chiếu khoảng cách. Số đo độc lập được lưu riêng.
7. Khoanh và xác nhận từng vùng mô rồi chọn **Điền phiếu**.
8. Điền đủ các mục bắt buộc rồi chọn **Xem lại**.
9. Chọn **Lưu ảnh và phiếu** để ghi cả bộ ảnh và phiếu vào hồ sơ. Trước đó, ứng dụng chỉ giữ bản nháp. Các bộ cũ ít hơn 5 ảnh vẫn xem được.

Mỗi bộ ảnh được lưu riêng, kể cả khi chụp cùng vết thương nhiều lần trong ngày. Lịch sử xếp theo giờ chụp sớm nhất trong bộ. Đổi ảnh đại diện hoặc hoàn thành phiếu sau đó vẫn giữ nguyên mốc chụp.

## Gợi ý đường viền bằng V5

Bản Android và bản iPhone dựng riêng có mô-đun `PlasmaSeg` chạy mô hình V5 ngay trên điện thoại sau khi chụp hoặc chọn ảnh. Khi đánh dấu ảnh đại diện, kiểm tra đường viền gợi ý rồi xác nhận hoặc chỉnh sửa. Nếu có nhiều vùng, chọn vùng phù hợp. Khi thiếu gợi ý hoặc viền sai, chạm vào giữa vết, trên khung camera hoặc trên ảnh đã chụp, để tìm lại viền. Vẫn không được thì di ngón tay theo bờ để vẽ trực tiếp.

V5 chưa được kiểm chứng lâm sàng. Tem 15 × 15 mm dùng để quy đổi diện tích sau khi xác nhận đường viền. Expo Go trên iPhone và bản web dùng bộ dò màu để ngắm khi chụp, và chỉ gợi ý viền trên ảnh khi đã chạm vào vết. Lấy nét đúng điểm chạm chỉ có trên bản Android. Xem [cách kiểm tra V5 và các giới hạn](modules/plasma-seg/README.md).

## Cài đặt và chạy thử

### Android

Tải tệp APK từ [trang phát hành](https://github.com/mducnguyen610/PlasmaProApp/releases) nếu phiên bản cần thử đã có tệp đính kèm. Sau khi cài đặt, ứng dụng có thể chạy độc lập trên điện thoại.

- [Hướng dẫn quét mã bệnh nhân trên Android](docs/huong-dan/quet-ma-benh-nhan.md)
- [Hướng dẫn tạo bản cài đặt và kiểm tra kết nối USB](docs/huong-dan/chay-usb-android.md)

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

### Quét mã thử nghiệm trên iPhone và Expo Go Android

Chọn vai trò **Bác sĩ** và chuẩn bị một mã QR hoặc mã vạch Code 128 chứa chuỗi `DEMO-001`. Quét từ **Hôm nay** hoặc **Bệnh nhân** để mở hồ sơ, rồi chọn **Chụp lần khám mới**. Mã BN nội bộ dùng để đối chiếu. Nếu không có camera, chọn hồ sơ trong danh sách. Bản web chỉ xem được danh sách, không quét mã.

1. Mở **Quét mã bệnh nhân** và cho phép ứng dụng sử dụng camera. Chỉ đưa một mã vào khung hình.
2. Giữ yên máy trong khung để đọc cùng mã hai lần. Chọn **Bật đèn** khi thiếu sáng. Kiểm tra ảnh đã cắt, đối chiếu các ký tự cuối của mã rồi chọn **Tạo hồ sơ**.
3. Quét lại mã đó trên cùng thiết bị để mở hồ sơ. Thao tác này giữ nguyên ảnh mã đã lưu.
4. Nếu hồ sơ đã có sẵn, mở trình đơn của hồ sơ, chọn **Mã thử nghiệm** rồi chọn **Liên kết mã thử nghiệm**. Dùng một mã chưa liên kết, chẳng hạn `DEMO-002`.

Trong **Hình ảnh** và **Đánh giá**, quét mã đã liên kết rồi chọn **Xem kết quả** để lọc theo đúng bệnh nhân. Chọn **Bỏ lọc** để xem lại danh sách. Từ **Hồ sơ đã lưu trữ**, chỉ mở được hồ sơ lưu trữ. Các màn này không tạo hồ sơ mới.

**Định dạng mã.** Mã có từ 1 đến 64 ký tự, bắt đầu bằng chữ cái Latinh không dấu hoặc chữ số. Các ký tự tiếp theo có thể gồm cả dấu chấm, dấu gạch dưới và dấu gạch nối. Ứng dụng phân biệt chữ hoa với chữ thường và giữ nguyên các số 0 ở đầu mã. Không dùng đường dẫn URL làm mã.

**Ảnh đối chiếu.** Mỗi hồ sơ đã liên kết có một ảnh mã định dạng JPEG trong thư mục `demo-barcode`. Mở **Mã thử nghiệm** để xem, bổ sung hoặc thay ảnh. Khi thay ảnh, quét lại đúng mã đã liên kết. Ứng dụng đọc lại ảnh đã cắt để kiểm tra mã QR. Trên Expo Go Android, ứng dụng đọc lại ảnh đã cắt. Trên iPhone, với mã vạch một chiều, cần tự đối chiếu ảnh trước khi lưu.

**Giới hạn lưu trữ trên iPhone và Expo Go Android.** Chỉ mục lưu giá trị băm của mã và tên tệp ngẫu nhiên. Ảnh không được mã hóa riêng nên vẫn có thể đọc mã gốc từ ảnh. Ứng dụng lưu ảnh mã trong thư mục riêng và không đưa ảnh mã vào bộ dữ liệu vết thương xuất cho mô hình AI. Xóa dữ liệu ứng dụng sẽ làm mất ảnh mã và liên kết với hồ sơ. Bản Android có mô-đun `plasma-barcode` sử dụng kho ảnh mã riêng. Các bản không chia sẻ liên kết mã.

## Cấu trúc dự án

| Thư mục | Nội dung |
| --- | --- |
| [src/app](src/app) | Các màn hình và chức năng điều hướng bằng Expo Router |
| [src/components](src/components) | Thành phần giao diện dùng chung |
| [src/lib](src/lib) | Nghiệp vụ, lưu trữ và kiểm thử đơn vị |
| [modules](modules) | Mô-đun gốc cho AR, mã vạch, đo sáng và USB |
| [assets](assets) | Biểu tượng, phông chữ và [nguồn ảnh mẫu](assets/public-wounds/README.md) |
| [scripts](scripts) | Kịch bản kiểm thử và công cụ phát triển |
| [docs](docs/README.md) | Mục lục hồ sơ thiết kế, hướng dẫn và báo cáo theo từng đợt |

Quy ước phát triển nằm trong [AGENTS.md](AGENTS.md). Xem [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) khi sửa giao diện.

## Kiểm tra mã nguồn

```bash
npx tsc --noEmit
npx expo lint
npm test
```

Khi chạy kịch bản Playwright, truyền thư mục lưu kết quả theo hướng dẫn đầu mỗi tệp. Nếu đã cài Playwright và Chromium, có thể chạy lệnh sau khi ứng dụng web đang hoạt động tại cổng 8081.

```bash
node scripts/kiem-thu-quet-benh-nhan.cjs http://localhost:8081 test-results/quet-benh-nhan
```

Nên ghi kết quả vào `test-results/`. Git bỏ qua thư mục này. Trước khi đưa kết quả kiểm thử vào `docs/`, hãy chọn lọc minh chứng và kiểm tra nội dung từng tệp. Kịch bản của giao diện cũ nằm trong [scripts/da-bo](scripts/da-bo/README.md), không chạy trong bộ hồi quy.

## Tạo và phát hành bản cài đặt Android

[Quy trình tạo tệp APK](.github/workflows/android-apk.yml) chỉ chạy trên GitHub Actions khi được yêu cầu: khởi chạy thủ công trong thẻ **Actions**, đẩy mã lên nhánh `apk/*` hoặc đẩy tag phát hành. Mở, cập nhật hay gộp yêu cầu hợp nhất mã (pull request) không tự dựng APK.

- **Tải bản kiểm thử.** Đăng nhập GitHub, mở lần chạy thành công và tải tệp trong mục **Artifacts**.
- **Phát hành phiên bản.** Khi đẩy thẻ phiên bản bắt đầu bằng `v`, chẳng hạn `v1.0.1`, quy trình sẽ tạo tệp APK và đính kèm vào bản phát hành tương ứng trong **Releases**.
- **Tạo bản cài đặt bằng EAS.** Dùng cấu hình `usb-thu` trong [eas.json](eas.json).

[README của phiên bản trước](https://github.com/mducnguyen610/PlasmaProApp/blob/73d7b3458102c7287fc6ef6c41b362a17a3dcb26/README.md) có bảng đối chiếu đặc tả cũ và liên kết đến các bản cài đặt dùng Expo SDK 57.
