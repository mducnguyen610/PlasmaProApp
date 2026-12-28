# Tài liệu bàn giao

Tài liệu này giúp người tiếp nhận chạy được hệ thống, biết phần nào đã làm thật, phần nào là mô phỏng và cần nhận những gì ngoài kho mã.

## Sơ đồ hệ thống

```mermaid
flowchart LR
  subgraph phone[Điện thoại]
    app[Ứng dụng Expo] --> local[(Hồ sơ trên máy)]
    app --> v5[Mô hình V5, Android và iPhone]
  end
  app -- "USB/UART, chỉ Android" --> device[Máy plasma]
  app -- "HTTPS, bản thử" --> api[API NestJS]
  api --> db[(PostgreSQL 18)]
  api --> files[(Tệp ảnh)]
```

## Bắt đầu trong ngày đầu

1. Cài Node.js theo mức ghi trong `engines` của [server/package.json](../server/package.json) và mục cài đặt của [README](../README.md). Cài Docker nếu chạy máy chủ.
2. Chạy `npm ci`, rồi `npx tsc --noEmit`, `npx expo lint`, `npm test`. Cả ba phải đạt.
3. Chạy `npm run web` và thử lần lượt ba vai trò với dữ liệu mô phỏng.
4. Chạy máy chủ theo [server/README.md](../server/README.md) rồi đăng nhập bằng tài khoản mô phỏng.
5. Đọc [AGENTS.md](../AGENTS.md) trước khi sửa mã và [DESIGN_SYSTEM.md](../DESIGN_SYSTEM.md) trước khi sửa giao diện.

## Tìm mã ở đâu

| Việc | Tệp bắt đầu |
| --- | --- |
| Lưu và đọc hồ sơ trên máy | `src/lib/store.tsx`, kiểu dữ liệu ở `src/lib/types.ts` |
| Quyền theo vai trò | `src/lib/access.ts` |
| Hồ sơ máy chủ trên ứng dụng | `src/lib/server/serverWorkspace.ts`, `src/lib/server/serverClinical.ts`, `src/lib/server/serverPatient.ts` |
| Phác đồ, lịch buổi điều trị | `src/lib/plan/planRules.ts`, `src/lib/plan/planLifecycle.ts`, `src/lib/plan/sessionSchedule.ts` |
| Buồng chụp 5 ảnh | `src/app/guided-capture.tsx`, quy tắc ở `src/lib/capture/protocol.ts` |
| Đo diện tích bằng tem | `src/lib/measure/stampCalibration.ts`, `src/lib/measure/stampArea.ts` |
| Phiếu đánh giá | `src/components/assessment/EvaluationForm.tsx`, `src/lib/assessment/criteriaCatalog.ts` |
| Giao tiếp với máy plasma | `src/lib/device/`, [đặc tả USB/UART](thiet-ke/icd-usb-uart.md) |
| Khác biệt giữa hai bản ứng dụng | `src/lib/variant.ts` |

## Phần nào là thật, phần nào là mô phỏng

| Phần | Tình trạng |
| --- | --- |
| Chọn vai trò ở màn đầu | Mô phỏng, không xác thực danh tính |
| Hồ sơ, máy và phiên có sẵn khi cài bản đầy đủ | Dữ liệu mô phỏng |
| Mức năng lượng, thời gian, lịch của phác đồ mẫu | Giá trị mô phỏng, không phải chỉ định điều trị |
| Giao thức USB/UART | Giả định của ứng dụng, chờ nhóm firmware xác nhận. Sửa ở `src/lib/device/protocol.config.ts` |
| Đo diện tích bằng tem và mô hình V5 | Chạy thật, chưa kiểm chứng lâm sàng. V5 trên iPhone mới thử trên máy giả lập |
| Máy chủ | Chạy thật với dữ liệu mô phỏng, đang là bản thử |

## Việc còn mở

- Ở hồ sơ máy chủ, bệnh nhân chưa xem được lịch sử hồ sơ, vết thương và ảnh. Danh sách màn đã mở nằm ở `src/lib/server/serverWorkspace.ts`.
- Máy chủ chỉ yêu cầu mật khẩu từ 8 ký tự, chưa chặn mật khẩu phổ biến.
- Hồ sơ trên máy chưa mã hóa riêng và chưa có mã khóa ứng dụng.
- Bệnh nhân mẫu có buổi điều trị vào thứ hai, tư, sáu. Trình diễn vào ngày khác thì bác sĩ đổi lịch phác đồ trước.
- Phần máy chủ chưa làm được liệt kê ở mục "Chưa có" của [server/README.md](../server/README.md).

Trước khi dùng với bệnh nhân thật, làm đủ các điều kiện trong [hai bản ứng dụng](huong-dan/hai-ban-ung-dung.md).

## Nhận ngoài kho mã

Không ghi giá trị của khóa hoặc mật khẩu vào kho mã. Bảng dưới chỉ ghi nơi giữ.

| Mục | Nơi giữ |
| --- | --- |
| Quyền quản trị kho mã | GitHub |
| Khóa ký APK, 4 giá trị `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` | Secrets của kho mã trên GitHub. Đổi khóa thì người dùng phải gỡ ứng dụng cũ và mất dữ liệu trên máy |
| Tệp `server/.env` | Trên máy chạy máy chủ. Tạo bằng `server/db/make-env.mjs` |
| Bản sao lưu cơ sở dữ liệu và khóa giải mã | Theo mục "Sao lưu và khôi phục" của [server/README.md](../server/README.md) |
| Tài khoản Expo, nếu dựng bằng EAS | Người dựng bản cài đặt |

## Trước khi ký nhận

- [ ] Chạy lại được ứng dụng và máy chủ từ bản sao mới của kho mã.
- [ ] Nhận đủ các mục ngoài kho mã.
- [ ] Thống nhất kho mã để công khai hay riêng tư. Kho đang dùng giấy phép MIT và `docs/thiet-ke` có trích dẫn bài giảng kèm tên giảng viên.
- [ ] Xử lý hoặc đóng các pull request còn mở.
