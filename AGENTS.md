Ứng dụng Expo/React Native (Expo SDK 58, Expo Router, TypeScript) cho thiết bị Plasma Pro. Bản demo: dữ liệu mô phỏng, lưu cục bộ, chưa có backend.

## Expo thay đổi theo từng SDK

API Expo, EAS, React Native có thể đổi tên, chuyển chỗ hoặc bị bỏ ở mỗi SDK; tra tài liệu thay vì dựa vào trí nhớ. Lấy số SDK từ gói `expo` trong `package.json` rồi đọc `https://docs.expo.dev/versions/v<major>.0.0/`; mục lục toàn bộ tài liệu ở https://docs.expo.dev/llms.txt.

## Lệnh

```bash
npx expo install <gói>   # thêm thư viện: chọn phiên bản khớp SDK (thay cho npm install <gói>)
npx tsc --noEmit         # kiểm kiểu
npx expo lint            # lint
npm test --silent > /tmp/test.log 2>&1 || tail -40 /tmp/test.log   # kiểm thử đơn vị, chỉ in đoạn cuối khi lỗi
```

Một việc chỉ xong khi cả ba lệnh kiểm tra đều đạt. Mỗi tệp kiểm thử chạy bằng `node` và được liệt kê từng tệp trong script `test` của `package.json`: tệp kiểm thử mới phải thêm vào đó.

## Đọc tiết kiệm

- Tệp rất lớn: `src/app/guided-capture.tsx`, `src/lib/store.tsx`, `src/components/ui.tsx`, `src/app/evaluate/[woundId].tsx`, `DESIGN_SYSTEM.md`. Tìm bằng `grep -n` trước, rồi chỉ đọc đoạn cần.
- `docs/PLASMA_PRO_*`, `docs/stage-*`, `docs/task-based-ui/`, `plans/` là báo cáo lịch sử, không phản ánh mã hiện tại. Chỉ đọc khi được hỏi về đợt đó. Tệp `.ignore` đã loại chúng khỏi `rg`.
- Lệnh có đầu ra dài (dựng web, kịch bản Playwright) ghi ra tệp rồi lọc dòng lỗi.

## Cấu trúc và ranh giới tầng

- `src/app/`: chỉ chứa màn hình Expo Router (`_layout.tsx` là navigator). Component dùng chung ở `src/components/`, nghiệp vụ ở `src/lib/`.
- `src/lib/architecture.test.cjs` kiểm ranh giới tầng trên câu import thật. Đọc tệp đó trước khi thêm import chéo tầng. Tóm tắt: AsyncStorage chỉ dùng trong `lib/store.tsx` và `lib/persistence.ts`; giao diện gọi thiết bị qua lớp trên, không gọi `lib/device/` tầng giao thức, mã hóa khung, đường truyền (ngoại lệ duy nhất `app/device-diagnostics.tsx`); `lib/` không import `app/` hay `components/`; `lib/device/` không import `lib/store`.

## Hai bản ứng dụng

Một kho mã dựng ra bản đầy đủ và bản thu thập ảnh, chọn bằng `EXPO_PUBLIC_APP_VARIANT` (`day-du` mặc định, `thu-thap`). Đọc `docs/huong-dan/hai-ban-ung-dung.md` trước khi thêm màn hoặc mục liên quan đến phác đồ, thiết bị, vai trò.

- Khác biệt khai báo ở `src/lib/variant.ts`. Giao diện hỏi `features.<tên>`, không so tên bản và không tạo bản sao của màn.
- Màn mới chỉ thuộc bản đầy đủ cho tới khi thêm vào `COLLECT_ROUTES`.
- Sửa phần dùng chung thì chạy kịch bản của cả hai bản. Dựng web bản thu thập bằng `EXPO_PUBLIC_APP_VARIANT=thu-thap npx expo export -p web --clear`.

## Giao diện

- `DESIGN_SYSTEM.md` là chuẩn giao diện. Màu, cỡ chữ, khoảng cách lấy theo tên từ `src/theme.ts` và `src/theme.status.ts`; giá trị mới thêm vào `theme.ts` rồi gọi theo tên. Component dùng chung ở `src/components/ui.tsx`, không thêm thư viện UI ngoài.
- Chữ trên giao diện bằng tiếng Việt; gọi người được điều trị là "bệnh nhân" (không dùng "người bệnh").

### Nhất quán giữa ba vai trò

Bác sĩ, bệnh nhân và quản trị viên dùng một bộ component và một chuẩn ở mục 1.6 của `DESIGN_SYSTEM.md`. Giao diện bác sĩ là chuẩn về bố cục, phân cấp thông tin và tương tác.

- Mở rộng component chung bằng props hoặc biến thể. Không tạo bản sao cho từng vai trò. Khi sửa component chung, so lại ảnh màn của cả ba vai trò.
- Khác biệt giữa các vai trò chỉ ở nội dung, quyền và nhiệm vụ. Không mở rộng quyền xem ảnh, hồ sơ hoặc thao tác khi đồng bộ giao diện.
- Hướng dẫn viết riêng theo vai trò trong `doctorHelp.ts`, `patientHelp.ts`, `adminHelp.ts`. Tên nút trong hướng dẫn phải trùng nhãn trên màn hình.

### Hai quy tắc về văn bản cho mọi vai trò

1. **Câu từ.** Viết mỗi câu một ý. Nêu tình trạng rồi chỉ rõ cách xử lý. Nút bắt đầu bằng động từ, số lượng và giải thích thuộc dòng phụ. Dùng dấu chấm giữa các câu, chỉ dùng dấu giữa dòng cho dữ liệu ngắn. Giữ nguyên nghĩa lâm sàng, nội dung đồng ý, cảnh báo và điều kiện thao tác.
2. **Trình bày.** Dùng Text, TextInput và thang chữ ở mục 3.1. Không chèn ngắt dòng để căn theo một điện thoại. Giữ số đi cùng đơn vị khi hiển thị. Cho khung tăng chiều cao và đổi hàng hoặc xếp dọc khi chữ dài. Không thu nhỏ hoặc cắt nội dung quan trọng. Kiểm tra các cỡ màn hình và mức chữ ở mục 8.

### Khi tạo hoặc sửa màn hình

1. Đọc mục 1.1, 1.6 và 8 của [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md), thêm mục con khác khi màn liên quan (`grep -n "^##" DESIGN_SYSTEM.md` để lấy số dòng). Xác định đối tượng, nhiệm vụ chính và bước tiếp theo. Dùng buồng chụp làm mẫu về khoảng trống, cách phân nhóm và sự rõ ràng của nút chức năng cho mọi vai trò.
2. Ưu tiên nội dung đang thao tác và một hành động chính. Bỏ tiêu đề, hướng dẫn và thông báo lặp. Đưa tùy chọn ít dùng vào menu hoặc mục mở rộng. Luôn giữ thông tin nhận diện cần thiết, cảnh báo, lỗi lưu và thao tác dừng dễ thấy.
3. Tách vùng bấm, giữ vị trí nút ổn định và tránh để thanh cố định che nội dung. Cho phép cuộn khi cần. Giữ nguyên điều kiện chuyển bước, xác nhận trước khi xóa và dữ liệu đã nhập khi tinh gọn bố cục.
4. So sánh ảnh trước và sau ở 320 × 568 và 390 × 844. Thử chữ lớn, bàn phím và các trạng thái liên quan theo mục 8. Cập nhật kiểm thử khi vị trí hoặc nhãn thay đổi, giữ kiểm tra hành vi. Trong PR, ghi rõ màn hình đã kiểm tra, kết quả, môi trường và phần chưa kiểm chứng trên thiết bị thật.

## Mô-đun gốc và bản dựng

- `modules/plasma-usb` (USB/UART, chỉ Android) và `modules/plasma-ar` (AR) là mã gốc viết tay, được sửa. Mã JS nạp chúng bằng `requireOptionalNativeModule`, nên Expo Go và bản web vẫn chạy nhưng không có USB thật hay AR; khi thêm chỗ gọi mô-đun gốc, giữ đường lùi đó.
- Thư mục `/ios`, `/android` ở gốc repo do Expo sinh ra (Continuous Native Generation) và nằm trong `.gitignore`; cấu hình gốc đặt trong `app.json` và config plugin.
- Dựng APK thử USB: `npx eas-cli@latest build -p android --profile usb-thu` (hồ sơ duy nhất trong `eas.json`). Hướng dẫn đầy đủ: `docs/huong-dan/chay-usb-android.md`.

## Kiểm thử giao diện trên web

`scripts/kiem-thu-*.cjs` chạy Playwright trên bản web tĩnh (`npx expo export -p web`), tham số ghi ở đầu mỗi tệp. `scripts/da-bo/` chứa kịch bản của giao diện cũ, không chạy. Kịch bản cần AR giả lập phải chạy `node scripts/tiem-ar-kiem-thu.cjs` rồi dựng với `npx expo export -p web --clear`: thiếu `--clear` thì Metro dùng bộ nhớ đệm, bản dựng không có `__TEST_AR__` và kiểm thử lỗi giả.
