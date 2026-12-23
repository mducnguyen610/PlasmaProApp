# PR #106 · Tích hợp buồng chụp vào UI bác sĩ

## Điểm bắt đầu cho chat UI

Lấy phiên bản mới nhất của nhánh `feat/quy-trinh-5-anh-2212` trước khi sửa. Chỉ thay phần trình bày trong `src/components/capture/CaptureCamera.tsx` và `LiveGuide.tsx` nếu bố cục mới cần. Giữ liên kết với `src/app/guided-capture.tsx`, bao gồm `key`, `onControls` và `onCaptured`. Màn này quản lý bộ ảnh, chụp lại, ảnh đại diện, kiểm tra và lưu phiếu.

`CaptureCamera` đã gọi `useCaptureCamera`. Mỗi màn chụp chỉ cần một phiên hook. Khi tách màn hình thành component con, truyền dữ liệu và callback xuống. Gọi hook lần thứ hai để vẽ thanh nút sẽ tạo thêm phiên và bộ lấy mẫu.

```tsx
import { useCaptureCamera, type CaptureController } from '@/lib/capture/useCaptureCamera';
import { arViewInBuild } from '@/components/ARCameraView';
import type { CaptureCameraProps } from '@/components/capture/CaptureCamera';

// Bên trong CaptureCamera, thay thế phần trình bày hiện tại.
const c: CaptureController = useCaptureCamera({ ...props, arViewInBuild });
const { guidance: g, reference: ref, bindings, actions } = c;
const instruction = c.allowed ? g.tip : c.statusText;
const shutterDisabled = c.live ? !c.canTake : c.busy || c.opening;
const press = () => c.live ? actions.take() : actions.start();
```

Với thanh chụp cố định của màn cha, giữ `useLayoutEffect` và ref callback hiện có. Việc đưa cả controller vào dependency của `onControls` có thể khiến màn cha render lại ở từng khung hình.

## Đầu vào

`CaptureOptions` và `CaptureController` nằm trong [useCaptureCamera.ts](../../src/lib/capture/useCaptureCamera.ts). `CaptureCameraProps` giữ các props cũ. `arViewInBuild` do component truyền vào hook. `direction`, `feedback`, `adding` và `onControls` chỉ phục vụ trình bày.

| Đầu vào | Ý nghĩa |
| --- | --- |
| `compact` | Bật cho luồng 5 ảnh. |
| `guideIndex` | Chỉ số 0–4. Khi chụp lại truyền chỉ số của ảnh thay thế. |
| `needTwo` | `true` cho từng phần, `false` cho toàn vết trong PR này. |
| `previous` | URI ảnh vuông liền trước cho từng phần. Để trống ở ảnh 1. |
| `instruction`, `primaryPhoto` | Lời nhắc theo bước và cờ kiểm tra bờ cho ảnh chính. |
| `prefer`, `onCapabilities` | Chế độ mở lại và callback nhận khả năng thiết bị. |
| `onCaptured(photo)` | Nhận `CapturedPhoto` sau khi chụp qua cổng và cắt vuông. Có thể trả Promise. |

## Phiên camera và thao tác

| Trường | UI sử dụng |
| --- | --- |
| `phase` | `inactive` mất tiêu điểm, `permission` cần quyền, `idle` chờ mở, `opening` đang mở, `blocked` đang bị chặn, `ready` có thể chụp, `capturing` đang xử lý, `error` sự cố camera. |
| `liveVisible`, `useAr` | Gắn đúng một camera khi hiển thị. Dùng AR khi `useAr` là true. |
| `ready`, `allowed`, `canTake` | `ready` là có hình. `allowed` là kết quả cổng. `canTake` còn xét trạng thái hiển thị và đang bận. Nút chụp dùng `canTake`. |
| `gate.checks`, `gate.reasons`, `firstBlock`, `statusText` | Hiển thị lý do chặn và hành động khắc phục. Điều kiện chưa xác định có `ok = null`. |
| `permission`, `needsPermission`, `opening`, `busy` | Quản lý cấp quyền và khóa nút trong lúc xử lý. |
| `error`, `issueCode`, `blocked` | Lỗi thao tác, mã sự cố và lý do bị chặn tại lần bấm. Đọc riêng kể cả khi phase đã thay đổi. |
| `bindings` | Gọi `setView({width,height})` từ onLayout của vùng ảnh vuông. Camera thường dùng `camera` làm ref, `onCameraReady`, `onCameraError` cho onMountError. AR dùng `arCamera`, `focusPoint`, `onTracking`, `onARError`. |
| `actions` | `start()` mở hoặc thử lại, `take()` chụp và kiểm lại điều kiện, `switchCamera()` đổi AR khi `arAvailable`, `dispatch(action)` điều khiển ảnh trước. |

`actions.take()` trả Promise<void>. Ảnh trả qua `onCaptured`, có `uri`, `width`, `height`, `takenAt`, `sessionId`, `imageSource`, `gate` và `ar?`. Để màn cha xử lý ảnh tạm. Không chụp màn hình, lưu lớp phủ, ghi log URI hay tự gọi camera từ nút UI.

## Dữ liệu hướng dẫn

[CameraGuidance](../../src/lib/capture/cameraGuidance.ts) được trả ở `c.guidance`. Các trường thời gian của preview tính bằng mili giây. Dùng mã trạng thái để xử lý, dùng chuỗi tiếng Việt để hiển thị.

| Trường | Miền giá trị và cách hiểu |
| --- | --- |
| `mode`, `index` | `standard` hoặc `sections`, chỉ số ảnh từ 0. |
| `direction`, `move` | `left/right/up/down/null` và hướng tiếng Việt. Đây là hướng gợi ý theo bước hoặc cạnh, chưa đo dịch chuyển điện thoại trong không gian. |
| `tip`, `correction`, `message`, `warning` | Lời hướng dẫn chính, chỉnh khung, thông báo phụ và cảnh báo. Ưu tiên `statusText` khi cổng bị chặn. |
| `stability`, `progress` | `unknown/acquiring/holding/steady/paused`, tiến độ 0–1. So khung liền kề và khung bắt đầu để phát hiện trôi chậm. Mốc 900 ms, mất mẫu quá 800 ms thì đặt lại. Vòng đầy không kích hoạt chụp. |
| `quality` | Có thể null. `code` là `dark/overexposed/glare/low_detail/insufficient/null`. `darkFraction` và `whiteFraction` trong 0–1. `smoothTiles` trong 0–16. null là chưa có dữ liệu hoặc chưa có cảnh báo. |
| `stamps` | `required` là 1 hoặc 2. `count = null` chưa có tín hiệu, 0 là đã dò và chưa thấy. `status` là `unknown/missing/review/detected`. `label` dùng để hiển thị. Bản dò hết hạn sau 1.400 ms. |
| `stamps.overlay` | null thì bỏ khung tem. Mỗi phần tử `markers` có `corners` chuẩn hóa 0–1, `margin`, `sideRatio`, `issues` gồm `near_edge/skew/uneven`. Vẽ theo kích thước vùng vuông. Kết quả nhận diện ảnh lưu vẫn do luồng sau chụp quyết định. |
| `ar` | `distanceM` tính bằng mét và `tiltDeg` tính từ hướng camera với pháp tuyến bề mặt AR. Thiếu tín hiệu để null. Không suy góc từ tỷ lệ cạnh tem. |
| `bandCorrelation` | Hệ số tương quan độ sáng đã trừ trung bình trên hai dải đối diện, từ −1 tới 1. null nếu thiếu dữ liệu, thiếu tương phản, ẩn lớp hoặc đang giữ xem toàn ảnh. Họa tiết lặp và tem có thể gây tương đồng giả. Không hiển thị như phần trăm độ phủ. |

## Lớp ảnh trước

`c.reference` có `status` thuộc `unavailable/hidden/loading/ready/fallback`, `visible`, `holding`, `uri`, `layer` thuộc `soft/strong/outline`, `layerLabel`, `edge` (0 trái, 1 trên, 2 phải, 3 dưới), `edgeLabel`, `opacity`, `geometry` và `path`. Nhân các thành phần geometry với cạnh vùng ảnh. Dùng SVG viewBox 0 0 160 160 khi có path. Nếu không, dùng ảnh mờ. Dải rộng 24% là vùng tham chiếu bằng mắt.

| Sự kiện | `actions.dispatch(...)` |
| --- | --- |
| Đổi lớp | `'cycleLayer'` |
| Đổi cạnh | `'cycleEdge'` |
| Ẩn hoặc hiện | `'toggle'` |
| Nhấn giữ, thả tay | `'hold'`, `'release'` |

## Kiểm tra khi thay giao diện

Giữ testID của camera và tên truy cập của nút nếu chức năng giữ nguyên. Chạy `npm test`, `npx tsc --noEmit`, `npx expo lint`. Thử đủ 5 ảnh ở cả hai chế độ, chụp lại giữa bộ, từ chối quyền, đổi cạnh, đổi lớp, ẩn/hiện và chuyển nền. Kiểm tra lớp phủ khi mất tín hiệu hoặc khi chuyển sang ảnh khác.

[Xem nguồn tham khảo và giới hạn của bốn phương pháp](buong-chup-pr106.md). Các phép tính chạy trong ứng dụng. Không thêm dịch vụ hoặc gửi ảnh cho các repo tham khảo.
