# Hai bản ứng dụng từ một kho mã

| | Bản đầy đủ (`day-du`) | Bản thu thập ảnh (`thu-thap`) |
|---|---|---|
| Tên trên máy | Plasma Pro | Plasma Pro Thu thập |
| Tên ở đầu Trang chủ | Plasma Pro | Plasma Pro |
| Mã ứng dụng | `vn.edu.hust.plasmapro` | `vn.edu.hust.plasmapro.thuthap` |
| Vai trò | Bác sĩ, bệnh nhân, quản trị viên | Bác sĩ |
| Phác đồ, thiết bị | Có | Không |
| Dữ liệu lúc cài | Hồ sơ mô phỏng | Trống, bác sĩ khai họ tên |
| Đồng ý dùng ảnh | Bệnh nhân bật trong tài khoản | Bác sĩ hỏi trực tiếp, ứng dụng không ghi nhận |
| Xuất dữ liệu | Quản trị viên | Bác sĩ, mục Dữ liệu |

Hai bản cài song song trên cùng điện thoại và không dùng chung dữ liệu.

## Dựng

```bash
npx expo start                                                     # bản đầy đủ
EXPO_PUBLIC_APP_VARIANT=thu-thap npx expo start --clear            # bản thu thập
EXPO_PUBLIC_APP_VARIANT=thu-thap npx expo export -p web --clear --output-dir dist-thu-thap
node scripts/kiem-thu/kiem-thu-ban-thu-thap.cjs dist-thu-thap
```

Đổi bản thì thêm `--clear`, vì giá trị biến được ghi vào gói JS lúc dựng.

GitHub Actions chỉ dựng APK khi được yêu cầu: chạy tay ở thẻ Actions (chọn nhánh và chọn bản ở ô "Bản cần dựng"), đẩy nhánh `apk/*` (dựng cả hai) hoặc đẩy tag phát hành. Mở, cập nhật hay gộp PR không tự dựng.

| Tag | APK trên trang Release |
|---|---|
| `v*`, `datn-v*` | Bản đầy đủ |
| `thu-thap-v*` | Bản thu thập |

## Thêm hoặc sửa chức năng

- Màn dùng chung sửa một lần, cả hai bản đổi theo.
- Mục chỉ thuộc một bản: bọc bằng `features.plan`, `features.devices`... trong `src/lib/variant.ts`.
- Màn mới mặc định chỉ có ở bản đầy đủ. Muốn có ở bản thu thập thì thêm tên tuyến vào `COLLECT_ROUTES`.

## Trước khi dùng với bệnh nhân thật

- Có phê duyệt của hội đồng đạo đức và mẫu phiếu đồng ý.
- Tạo khóa ký riêng và lưu vào 4 secret `ANDROID_*`. Khóa thử nghiệm của mẫu Expo là khóa công khai. Đổi khóa sau khi phát sẽ phải gỡ ứng dụng, mất dữ liệu trên máy.
- Máy có khóa màn hình. Dữ liệu trong ứng dụng chưa được mã hóa riêng và chưa có đăng nhập bằng mật khẩu.
- Dữ liệu chỉ nằm trên điện thoại. Xuất tệp ZIP thường xuyên.
- Trên iPhone, quét mã mới chỉ dùng được mã thử nghiệm.
- Không đưa ảnh bệnh nhân hoặc tệp xuất vào kho mã công khai.
