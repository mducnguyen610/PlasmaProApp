Ứng dụng Expo/React Native (Expo SDK 58, Expo Router, TypeScript) cho thiết bị Plasma Pro. Bản demo: dữ liệu mô phỏng, lưu cục bộ, chưa có backend.

## Expo thay đổi theo từng SDK

API Expo, EAS, React Native có thể đổi tên, chuyển chỗ hoặc bị bỏ ở mỗi SDK; tra tài liệu thay vì dựa vào trí nhớ. Lấy số SDK từ gói `expo` trong `package.json` rồi đọc `https://docs.expo.dev/versions/v<major>.0.0/`; mục lục toàn bộ tài liệu ở https://docs.expo.dev/llms.txt.

## Lệnh

```bash
npx expo install <gói>   # thêm thư viện: chọn phiên bản khớp SDK (thay cho npm install <gói>)
npx tsc --noEmit         # kiểm kiểu
npx expo lint            # lint
npm test                 # kiểm thử đơn vị, gồm architecture.test và kiểm tương phản màu
```

Một việc chỉ xong khi cả ba lệnh kiểm tra đều đạt. Mỗi tệp kiểm thử chạy bằng `node` và được liệt kê từng tệp trong script `test` của `package.json`: tệp kiểm thử mới phải thêm vào đó.

## Cấu trúc và ranh giới tầng

- `src/app/`: chỉ chứa màn hình Expo Router (`_layout.tsx` là navigator). Component dùng chung ở `src/components/`, nghiệp vụ ở `src/lib/`.
- `src/lib/architecture.test.cjs` kiểm ranh giới tầng trên câu import thật. Đọc tệp đó trước khi thêm import chéo tầng. Tóm tắt: AsyncStorage chỉ dùng trong `lib/store.tsx` và `lib/persistence.ts`; giao diện gọi thiết bị qua lớp trên, không gọi `lib/device/` tầng giao thức, mã hóa khung, đường truyền (ngoại lệ duy nhất `app/device-diagnostics.tsx`); `lib/` không import `app/` hay `components/`; `lib/device/` không import `lib/store`.

## Giao diện

- `DESIGN_SYSTEM.md` là chuẩn giao diện. Màu, cỡ chữ, khoảng cách lấy theo tên từ `src/theme.ts` và `src/theme.status.ts`; giá trị mới thêm vào `theme.ts` rồi gọi theo tên. Component dùng chung ở `src/components/ui.tsx`, không thêm thư viện UI ngoài.
- Chữ trên giao diện bằng tiếng Việt; gọi người được điều trị là "bệnh nhân" (không dùng "người bệnh").

## Mô-đun gốc và bản dựng

- `modules/plasma-usb` (USB/UART, chỉ Android) và `modules/plasma-ar` (AR) là mã gốc viết tay, được sửa. Mã JS nạp chúng bằng `requireOptionalNativeModule`, nên Expo Go và bản web vẫn chạy nhưng không có USB thật hay AR; khi thêm chỗ gọi mô-đun gốc, giữ đường lùi đó.
- Thư mục `/ios`, `/android` ở gốc repo do Expo sinh ra (Continuous Native Generation) và nằm trong `.gitignore`; cấu hình gốc đặt trong `app.json` và config plugin.
- Dựng APK thử USB: `npx eas-cli@latest build -p android --profile usb-thu` (hồ sơ duy nhất trong `eas.json`). Hướng dẫn đầy đủ: `docs/huong-dan/chay-usb-android.md`.

## Kiểm thử giao diện trên web

`scripts/kiem-thu-*.cjs` chạy Playwright trên bản web tĩnh (`npx expo export -p web`), tham số ghi ở đầu mỗi tệp. Kịch bản cần AR giả lập phải chạy `node scripts/tiem-ar-kiem-thu.cjs` rồi dựng với `npx expo export -p web --clear`: thiếu `--clear` thì Metro dùng bộ nhớ đệm, bản dựng không có `__TEST_AR__` và kiểm thử lỗi giả.
