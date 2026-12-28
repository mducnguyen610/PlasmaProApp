# Đưa ứng dụng iPhone lên TestFlight

Dựng và tải lên bằng EAS của Expo. Chạy được từ Windows, Linux hoặc macOS, không cần máy Mac [1].

## Cần có trước

| Việc | Ghi chú |
|---|---|
| Tài khoản Apple bật xác thực hai lớp, đã đăng ký Apple Developer Program | 99 USD mỗi năm [2] |
| Tài khoản Expo | Gói miễn phí có 15 lượt dựng iOS, hàng chờ ưu tiên thấp [3] |
| Node 22 và kho mã trên máy | `npm ci` |

## Lệnh

```bash
npx eas-cli@latest login
npx eas-cli@latest init                      # một lần, ghi mã dự án Expo vào app.json; commit thay đổi này
npx eas-cli@latest build -p ios --profile testflight-thu-thap --auto-submit
```

Đổi `testflight-thu-thap` thành `testflight-day-du` để gửi bản đầy đủ. Hai bản là hai ứng dụng riêng trên App Store Connect.

Lần đầu, lệnh hỏi đăng nhập Apple. Nhập trực tiếp trên máy của người giữ tài khoản. Để EAS tạo chứng chỉ, hồ sơ cấp phép và khóa App Store Connect API. Ứng dụng không dùng thông báo đẩy từ máy chủ, nên nếu được hỏi tạo khóa Push Notifications thì chọn không.

Không đưa mật khẩu, tệp `.p8`, `.p12` hoặc `.mobileprovision` vào kho mã.

## Sau khi tải lên

1. Apple xử lý bản dựng rồi gửi thư [4].
2. Nếu báo "Missing Compliance", trả lời câu hỏi mã hóa xuất khẩu trên App Store Connect. Đây là khai báo của chủ tài khoản.
3. Vào tab TestFlight và chọn người thử.

| Nhóm | Ai | Duyệt của Apple |
|---|---|---|
| Nội bộ, tối đa 100 | Người đã được thêm làm người dùng App Store Connect | Không [4] |
| Bên ngoài, tối đa 10.000 | Mời bằng thư hoặc liên kết | Bản đầu có thể phải qua Beta App Review [5] |

Mỗi bản dựng thử được trong 90 ngày [5].

## Giới hạn trên iPhone

- Chưa chạy trên iPhone thật. Kiểm camera, nhận vùng vết (V5), đo tem và xuất ZIP trước khi giao cho bác sĩ.
- Quét mã bệnh nhân chỉ dùng được mã thử nghiệm.
- Không có USB tới máy Plasma. Bản đầy đủ chạy với thiết bị giả lập.
- Điều kiện trước khi dùng với bệnh nhân thật: xem [hai-ban-ung-dung.md](hai-ban-ung-dung.md).

## Nguồn

1. Expo, "Submit to the Apple App Store", https://docs.expo.dev/submit/ios/
2. Apple, "Membership Details", https://developer.apple.com/programs/whats-included/
3. Expo, "Pricing", https://expo.dev/pricing
4. Expo, "Distribute an iOS app with TestFlight", https://docs.expo.dev/submit/testflight/
5. Apple, "TestFlight overview", https://developer.apple.com/help/app-store-connect/test-a-beta-version/overview-of-testflight/
