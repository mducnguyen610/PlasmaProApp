Ứng dụng Expo/React Native (Expo SDK 58, Expo Router, TypeScript) cho thiết bị Plasma Pro. Có hai chế độ hồ sơ: hồ sơ trên máy (dữ liệu mô phỏng, lưu cục bộ) và hồ sơ máy chủ (`server/`, NestJS và PostgreSQL, xem `server/README.md`). `useStore().server` có giá trị khi đang mở hồ sơ máy chủ.

## Expo thay đổi theo từng SDK

API Expo, EAS, React Native có thể đổi tên, chuyển chỗ hoặc bị bỏ ở mỗi SDK; tra tài liệu thay vì dựa vào trí nhớ. Lấy số SDK từ gói `expo` trong `package.json` rồi đọc `https://docs.expo.dev/versions/v<major>.0.0/`; mục lục toàn bộ tài liệu ở https://docs.expo.dev/llms.txt.

## Lệnh

```bash
npx expo install <gói>   # thêm thư viện: chọn phiên bản khớp SDK (thay cho npm install <gói>)
npx tsc --noEmit         # kiểm kiểu
npx expo lint            # lint
npm test --silent > /tmp/test.log 2>&1 || tail -40 /tmp/test.log   # kiểm thử đơn vị, chỉ in đoạn cuối khi lỗi
npm test -- viewAngle    # khi đang sửa: chỉ các tệp có đường dẫn chứa chuỗi này
```

Một việc chỉ xong khi cả ba lệnh kiểm tra đều đạt. Sửa `server/` thì chạy thêm `npm test` trong thư mục đó. Sửa giao diện còn phải qua bốn bước ở mục "Khi tạo hoặc sửa màn hình". `scripts/chay-logic.cjs` tự tìm mọi tệp `*.test.*` trong `src/` và `modules/`, chạy từng tệp bằng `node` và chạy song song: tệp mới không phải khai báo, không được dùng chung tệp tạm với tệp khác.

## Đọc tiết kiệm

- Tệp rất lớn: `src/app/guided-capture.tsx`, `src/lib/store.tsx`, `src/components/base/ui.tsx`, `src/app/evaluate/[woundId].tsx`, `DESIGN_SYSTEM.md`. Tìm bằng `grep -n` trước, rồi chỉ đọc đoạn cần.
- Lệnh có đầu ra dài (dựng web, kịch bản Playwright) ghi ra tệp rồi lọc dòng lỗi.

## Cấu trúc và ranh giới tầng

- `src/app/`: chỉ chứa màn hình Expo Router (`_layout.tsx` là navigator). Component dùng chung ở `src/components/` (chia theo việc; khung và phần tử nền ở `base/`), nghiệp vụ ở `src/lib/`.
- `src/lib/` chia theo việc: `patient/` hồ sơ bệnh nhân và mã vạch; `wound/` vết thương, lượt khám, diện tích theo thời gian; `capture/` chụp, bộ ảnh, nháp ảnh; `images/` ảnh đã lưu và nhãn; `measure/` tem, số đo, vùng mô; `assessment/` phiếu, tiêu chí, kiểm dữ liệu; `plan/` phác đồ, lịch, phiên; `equipment/` quản lý máy; `device/` giao thức và đường truyền; `server/` hồ sơ máy chủ; `research/` bộ dữ liệu, xuất, khảo sát; `roles/` việc và hướng dẫn theo vai trò; `ai/`. Tệp ở gốc `lib/` là phần nền dùng chung (store, types, persistence, quyền, định dạng).
- `src/lib/architecture.test.cjs` kiểm ranh giới tầng trên câu import thật. Đọc tệp đó trước khi thêm import chéo tầng. Tóm tắt: AsyncStorage chỉ dùng trong `lib/store.tsx` và `lib/persistence.ts`; giao diện gọi thiết bị qua lớp trên, không gọi `lib/device/` tầng giao thức, mã hóa khung, đường truyền (ngoại lệ duy nhất `app/device-diagnostics.tsx`); `lib/` không import `app/` hay `components/`; `lib/device/` không import `lib/store`.

## Hai bản ứng dụng

Một kho mã dựng ra bản đầy đủ và bản thu thập ảnh, chọn bằng `EXPO_PUBLIC_APP_VARIANT` (`day-du` mặc định, `thu-thap`). Đọc `docs/huong-dan/hai-ban-ung-dung.md` trước khi thêm màn hoặc mục liên quan đến phác đồ, thiết bị, vai trò.

- Khác biệt khai báo ở `src/lib/variant.ts`. Giao diện hỏi `features.<tên>`, không so tên bản và không tạo bản sao của màn.
- Màn mới chỉ thuộc bản đầy đủ cho tới khi thêm vào `COLLECT_ROUTES`.
- Sửa phần dùng chung thì chạy kịch bản của cả hai bản. Dựng web bản thu thập bằng `EXPO_PUBLIC_APP_VARIANT=thu-thap npx expo export -p web --clear`.

## Giao diện

- `DESIGN_SYSTEM.md` là chuẩn giao diện. Đọc phần "Tóm tắt ngôn ngữ thiết kế" ở đầu tệp trước khi sửa màn đầu tiên trong phiên làm việc. Màu, cỡ chữ, khoảng cách lấy theo tên từ `src/theme.ts` và `src/theme.status.ts`; giá trị mới thêm vào `theme.ts` rồi gọi theo tên. Component dùng chung liệt kê ở mục 4 của tệp đó, không thêm thư viện UI ngoài.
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

Lỗi hay gặp là sửa đúng màn được nêu rồi dừng, bỏ sót màn dùng chung, trạng thái ít gặp và chi tiết nhỏ. Làm đủ bốn bước, theo thứ tự. Mỗi bước để lại một kết quả ghi trong PR.

**Bước 1. Liệt kê phạm vi trước khi viết mã.**

- Chép từng ý trong yêu cầu thành một dòng riêng, kể cả ý nhỏ. Giữ nguyên lời người yêu cầu.
- Tìm mọi nơi dùng component, nhãn, tuyến sắp đổi: `grep -rn "<TênComponent\|nhãn cũ" src scripts`. Mỗi nơi là một dòng.
- Với mỗi màn trong danh sách, ghi vai trò, bản ứng dụng, chế độ hồ sơ và các trạng thái ở R10 của mục 7 trong `DESIGN_SYSTEM.md`.
- Xong khi mỗi kết quả `grep` đã có dòng tương ứng, hoặc lý do không cần sửa.

**Bước 2. Chụp ảnh trước và chọn mẫu.**

- Chụp các màn đã liệt kê ở 320 × 568 và 390 × 844 trên bản web tĩnh (`scripts/chup-anh/chup-ba-vai-tro.cjs`).
- Chọn một màn mẫu cùng loại trong bảng ở phần Tóm tắt. Đọc mục 1.10, 1.14 và mục riêng của màn đó.
- Xong khi có đủ ảnh trước và đã ghi tên màn mẫu.

**Bước 3. Sửa.**

- Dùng component và token có sẵn. Giữ nguyên điều kiện chuyển bước, xác nhận trước khi xóa, cảnh báo, nội dung đồng ý và dữ liệu đã nhập.
- Đổi ở component chung thì đổi hết các nơi dùng trong cùng PR.
- Đổi quy tắc hoặc thêm token thì sửa `DESIGN_SYSTEM.md` ở đúng mục đang có, thay câu cũ. Không thêm mục mới nói khác mục cũ.
- Xong khi mọi dòng ở bước 1 đã được đánh dấu.

**Bước 4. Rà trên ảnh, không rà trên mã.**

- Dựng lại web, chụp lại đúng danh sách ở bước 1, mở từng ảnh ra xem. Đặt cạnh ảnh trước và ảnh màn mẫu.
- Đi hết R1 đến R16 ở mục 7 của `DESIGN_SYSTEM.md` cho từng màn. Ghi lỗi thấy được, kể cả lỗi có sẵn từ trước.
- Sửa rồi chụp lại các màn vừa sửa và rà lại từ R1. Lặp tới khi một lượt rà không còn lỗi mới.
- Quét phần vừa thêm để bắt giá trị viết tay và từ cũ. Mỗi dòng in ra phải sửa hoặc có lý do:

```bash
git diff origin/master -U0 -- src | grep -E "^\+" | grep -nE "(gap|[pP]adding[A-Za-z]*|margin[A-Za-z]*): ?[1-9]|fontWeight: ?'(500|800)'|#[0-9A-Fa-f]{6}|người bệnh|liệu trình|đợt điều trị"
```

- Chạy kịch bản web liên quan ở mục 8. Nhãn hoặc vị trí đổi thì cập nhật kịch bản, giữ nguyên kiểm tra hành vi.
- Xong khi lượt rà cuối không còn lỗi mới và lệnh quét không còn dòng thiếu lý do.

**Trong PR** ghi: danh sách ở bước 1 với trạng thái từng dòng, ảnh trước và sau, các mã R có lỗi đã sửa, lỗi còn lại, môi trường đã thử, và phần chưa kiểm trên máy thật. Mục nào chưa rà thì ghi "chưa rà", không ghi "đạt".

## Mô-đun gốc và bản dựng

- `modules/plasma-usb` (USB/UART, chỉ Android) là mã gốc viết tay, được sửa. Mã JS nạp mô-đun gốc bằng `requireOptionalNativeModule`, nên Expo Go và bản web vẫn chạy nhưng không có USB thật; khi thêm chỗ gọi mô-đun gốc, giữ đường lùi đó.
- Chia sẻ tệp qua `src/lib/shareFile.ts`, không gọi thẳng `expo-sharing`: trên Android, ứng dụng nhận tệp có thể đóng màn hình của app, khi đó mọi lần chia sẻ sau đều bị từ chối. `modules/plasma-share` (chỉ Android) mở bảng tách khỏi app và không chờ.
- Thư mục `/ios`, `/android` ở gốc repo do Expo sinh ra (Continuous Native Generation) và nằm trong `.gitignore`; cấu hình gốc đặt trong `app.json` và config plugin.
- Dựng APK thử USB: `npx eas-cli@latest build -p android --profile usb-thu`. Hướng dẫn đầy đủ: `docs/huong-dan/chay-usb-android.md`.
- Gửi bản iPhone lên TestFlight: hồ sơ `testflight-*` trong `eas.json`, xem `docs/huong-dan/testflight-ios.md`.

## Định dạng mã và chú thích

- Prettier định dạng mã (`npm run format`), CI kiểm bằng `npm run format:check`. Không sửa định dạng bằng tay.
- Chú thích nêu lý do, không ghi ngày sửa: ngày nằm trong git. Chỉ giữ ngày khi nó là mốc của dữ liệu cũ hoặc của một quyết định đã chốt.
- Bỏ qua commit định dạng khi xem `git blame`: `git config blame.ignoreRevsFile .git-blame-ignore-revs`.

## Kiểm thử giao diện trên web

`npm run kiem-thu:web` chạy mọi kịch bản trong `scripts/kiem-thu/` (Playwright) trên hai bản web tĩnh; tham số ghi ở đầu `scripts/chay-kiem-thu.cjs`. Chạy một kịch bản: tham số ghi ở đầu mỗi tệp.

- Khi đang sửa: `npm run kiem-thu:web -- --dung --loc=<tên kịch bản liên quan>`. Có lượt không đạt thì sửa rồi chạy lại bằng `--dung --chi-loi`.
- Trước khi xin merge: chạy đủ một lần `npm run kiem-thu:web -- --dung`. Mã không đổi thì dùng lại kết quả đó.
- `--dung` giữ bộ nhớ đệm riêng cho từng bản. Tự dựng bằng `npx expo export` thì phải kèm `--clear`, vì hai bản dùng chung bộ nhớ đệm mặc định và bản dựng có thể mang mã của bản kia.

`scripts/chung/` là thư viện và dữ liệu mẫu của các kịch bản, `scripts/chup-anh/` chụp ảnh màn hình để so sánh, `scripts/cong-cu/` sinh từ điển, biểu tượng, phông chữ và kiểm mã ngoài TypeScript.
