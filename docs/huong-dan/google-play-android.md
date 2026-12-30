# Đưa ứng dụng Android lên Google Play

Dựng tệp AAB đã ký trên GitHub Actions, tải tệp về rồi tải lên Play Console. Không cần tài khoản Expo. Các quy định dưới đây xem ngày 30/12/2026.

Nên bắt đầu ở kênh **thử nghiệm nội bộ**: tối đa 100 người, mở được khi chưa khai xong hồ sơ ứng dụng, người thử nhận bản mới sau vài phút [1].

## Kiểm tra trước khi tạo ứng dụng

| Việc | Vì sao |
|---|---|
| Xem loại tài khoản: cá nhân hay tổ chức | Google yêu cầu ứng dụng y tế và ứng dụng nghiên cứu trên người đăng ký bằng tài khoản tổ chức [2] |
| Xuất ZIP dữ liệu trên máy đã cài APK từ GitHub | Bản từ Google Play có chữ ký khác nên phải gỡ APK cũ. Gỡ ứng dụng thì mất dữ liệu trên máy |
| Chốt mã ứng dụng | Không đổi được sau lần tải lên đầu tiên [1]. Mã của hai bản: [hai-ban-ung-dung.md](hai-ban-ung-dung.md) |

## 1. Tạo khóa tải lên (một lần)

Cần Java (JDK). Chạy trên máy của người giữ khóa, ở thư mục ngoài kho mã:

```bash
keytool -genkeypair -v -keystore plasmapro-upload.jks -storetype PKCS12 -alias upload -keyalg RSA -keysize 2048 -validity 10000
```

Lệnh hỏi mật khẩu và tên. Sao lưu tệp `.jks` cùng mật khẩu ở nơi riêng. Kho mã đang công khai: không đưa tệp hoặc mật khẩu vào kho.

Đổi tệp thành chuỗi base64 trên Windows PowerShell, chuỗi nằm sẵn trong bộ nhớ tạm:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("$PWD\plasmapro-upload.jks")) | Set-Clipboard
```

Trên macOS dùng `base64 -i plasmapro-upload.jks | pbcopy`.

Vào kho mã trên GitHub, **Settings > Secrets and variables > Actions > New repository secret**, thêm đủ bốn mục:

| Tên | Giá trị |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | Chuỗi base64 vừa tạo |
| `ANDROID_KEYSTORE_PASSWORD` | Mật khẩu đã nhập |
| `ANDROID_KEY_ALIAS` | `upload` |
| `ANDROID_KEY_PASSWORD` | Cùng mật khẩu trên |

Quy trình dựng APK dùng chung bốn mục này. Sau khi thêm, APK mới từ GitHub không cài đè lên APK ký bằng khóa thử nghiệm. Xuất dữ liệu trước khi gỡ bản cũ.

## 2. Dựng AAB

1. Mở tab **Actions**, chọn **Google Play AAB**, bấm **Run workflow**.
2. Chọn bản `thu-thap` hoặc `day-du`. Mỗi bản là một ứng dụng riêng trên Play Console.
3. Khi chạy xong, tải tệp ở mục **Artifacts** và giải nén để lấy tệp `.aab`.

Mỗi lần dựng có `versionCode` lớn hơn lần trước. Muốn đổi số phiên bản người dùng thấy thì sửa `version` trong `app.json`.

## 3. Tải lên kênh thử nghiệm nội bộ

1. Trên Play Console, bấm **Create app**. Nhập tên, ngôn ngữ, chọn App và Free.
2. Vào **Test and release > Testing > Internal testing**. Ở thẻ **Testers**, tạo danh sách email người thử.
3. Bấm **Create new release**. Ở phần khóa ký, chọn **Google-generated key** [3].
4. Tải tệp `.aab` lên, nhập ghi chú phát hành, bấm **Next** rồi **Save and publish**.
5. Sao chép liên kết ở thẻ **Testers** và gửi cho người thử. Lần đầu, liên kết có thể cần vài giờ mới dùng được [1].

## 4. Trước khi mở rộng ra ngoài nhóm nội bộ

| Yêu cầu | Tình trạng |
|---|---|
| Tài khoản tổ chức cho ứng dụng y tế [2] | Chủ tài khoản kiểm tra |
| Tài khoản cá nhân tạo sau ngày 13/11/2023: thử nghiệm kín với ít nhất 12 người trong 14 ngày liên tục trước khi xin phát hành chính thức [4] | Chưa làm |
| Khai báo ứng dụng sức khỏe, bắt buộc từ kênh thử nghiệm kín [5] | Chủ tài khoản khai |
| Chính sách quyền riêng tư: đường dẫn trên Play Console và nội dung trong ứng dụng [6] | Ứng dụng có màn Điều khoản. Chưa có trang web công khai |
| Ghi trong phần mô tả rằng ứng dụng không phải thiết bị y tế và không chẩn đoán, điều trị. Nếu được quản lý như thiết bị y tế thì phải có giấy chứng nhận khi Google yêu cầu [6] | Chủ đề tài xác định. Bản đầy đủ có điều khiển máy plasma |
| Phê duyệt của hội đồng đạo đức khi nghiên cứu trên người [6] | Xem [hai-ban-ung-dung.md](hai-ban-ung-dung.md) |
| Nhắm Android 16 (API 36) trở lên [7] | Đạt theo cấu hình Expo SDK 58 |
| Thư viện gốc hỗ trợ trang nhớ 16 KB. Từ ngày 01/02/2027, bản cập nhật không đạt sẽ không phát hành được [8] | Quy trình dựng tự kiểm tra |

## Nguồn

1. Google, "Set up an open, closed, or internal test", https://support.google.com/googleplay/android-developer/answer/9845334
2. Google, "Play Console Requirements", https://support.google.com/googleplay/android-developer/answer/10788890
3. Expo, "Manually submit an Android app to the Google Play Store", https://docs.expo.dev/submit/android-manual/
4. Google, "App testing requirements for new personal developer accounts", https://support.google.com/googleplay/android-developer/answer/14151465
5. Google, "Provide information for the Health apps declaration form", https://support.google.com/googleplay/android-developer/answer/14738291
6. Google, "Health Content and Services", https://support.google.com/googleplay/android-developer/answer/16679511
7. Google, "Target API level requirements for Google Play apps", https://support.google.com/googleplay/android-developer/answer/11926878
8. Android Developers, "Support 16 KB page sizes", https://developer.android.com/guide/practices/page-sizes
