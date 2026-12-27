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
| `scanEdge` | Cạnh dải ảnh ở chế độ từng phần. Mặc định 0. |
| `guideIndex` | Chỉ số 0–4. Khi chụp lại truyền chỉ số của ảnh thay thế. |
| `needTwo` | `true` cho từng phần, `false` cho toàn vết trong PR này. |
| `previous` | URI ảnh vuông liền trước cho từng phần. Để trống ở ảnh 1. |
| `instruction`, `primaryPhoto` | Lời nhắc theo bước và cờ kiểm tra bờ cho ảnh chính. |
| `prefer`, `onCapabilities` | Chế độ mở lại và callback nhận khả năng thiết bị. |
| `onCaptured(photo)` | Nhận `CapturedPhoto` sau khi chụp qua cổng và cắt theo khung ngắm (3:4 toàn vết, vuông từng phần). Có thể trả Promise. |

## Phiên camera và thao tác

| Trường | UI sử dụng |
| --- | --- |
| `phase` | `inactive` mất tiêu điểm, `permission` cần quyền, `idle` chờ mở, `opening` đang mở, `blocked` đang bị chặn, `ready` có thể chụp, `capturing` đang xử lý, `error` sự cố camera. |
| `liveVisible`, `useAr` | Gắn đúng một camera khi hiển thị. Dùng AR khi `useAr` là true. |
| `ready`, `allowed`, `canTake` | `ready` là có hình. `allowed` là kết quả cổng. `canTake` còn xét trạng thái hiển thị và đang bận. Nút chụp dùng `canTake`. |
| `gate.checks`, `gate.reasons`, `firstBlock`, `statusText` | Hiển thị lý do chặn và hành động khắc phục. Điều kiện chưa xác định có `ok = null`. |
| `permission`, `needsPermission`, `opening`, `busy` | Quản lý cấp quyền và khóa nút trong lúc xử lý. |
| `error`, `issueCode`, `blocked` | Lỗi thao tác, mã sự cố và lý do bị chặn tại lần bấm. Đọc riêng kể cả khi phase đã thay đổi. |
| `bindings` | Gọi `setView({width,height})` từ onLayout của vùng ảnh (3:4 khi chụp toàn vết, vuông khi chụp từng phần). Camera thường dùng `camera` làm ref, `onCameraReady`, `onCameraError` cho onMountError. AR dùng `arCamera`, `focusPoint`, `onTracking`, `onARError`. |
| `actions` | `start()` mở hoặc thử lại, `take()` chụp và kiểm lại điều kiện, `switchCamera()` đổi AR khi `arAvailable`, `dispatch(action)` điều khiển ảnh trước. |

`actions.take()` trả Promise<void>. Ảnh trả qua `onCaptured`, có `uri`, `width`, `height`, `takenAt`, `sessionId`, `imageSource`, `gate` và `ar?`. Để màn cha xử lý ảnh tạm. Không chụp màn hình, lưu lớp phủ, ghi log URI hay tự gọi camera từ nút UI.

## Dữ liệu hướng dẫn

[CameraGuidance](../../src/lib/capture/cameraGuidance.ts) được trả ở `c.guidance`. Các trường thời gian của preview tính bằng mili giây. Dùng mã trạng thái để xử lý, dùng chuỗi tiếng Việt để hiển thị.

| Trường | Miền giá trị và cách hiểu |
| --- | --- |
| `mode`, `index` | `standard` hoặc `sections`, chỉ số ảnh từ 0. |
| `direction`, `move` | `left/right/up/down/null` và hướng tiếng Việt. Hướng theo bước hoặc cạnh. Dùng `pose` để đọc chuyển động quan sát được. |
| `tip`, `correction`, `message`, `warning` | Lời hướng dẫn chính, chỉnh khung, thông báo phụ và cảnh báo. Ưu tiên `statusText` khi cổng bị chặn. |
| `stability`, `progress` | `unknown/acquiring/holding/steady/paused`, tiến độ 0–1. So khung liền kề và khung bắt đầu để phát hiện trôi chậm. Mốc 900 ms, mất mẫu quá 800 ms thì đặt lại. Vòng đầy không kích hoạt chụp. |
| `quality` | Có thể null. `code` là `dark/overexposed/glare/low_detail/insufficient/null`. `darkFraction` và `whiteFraction` trong 0–1. `smoothTiles` trong 0–16. null là chưa có dữ liệu hoặc chưa có cảnh báo. |
| `stamps` | `required` là số tem tối thiểu, 1 khi chụp toàn vết và 2 khi chụp từng phần. Có thêm tem hợp lệ vẫn cho phép tự chụp. `count = null` chưa có tín hiệu, 0 là đã dò và chưa thấy. `status` là `unknown/missing/review/detected`. `label` dùng để hiển thị. Bản dò hết hạn sau 1.400 ms. |
| `stamps.overlay` | null thì bỏ khung tem. Mỗi phần tử `markers` có `corners` chuẩn hóa 0–1, `margin`, `sideRatio`, `issues` gồm `near_edge/skew/uneven/unclear`. Vẽ theo kích thước vùng vuông. Kết quả nhận diện ảnh lưu vẫn do luồng sau chụp quyết định. |
| `ar` | `distanceM` tính bằng mét và `tiltDeg` tính từ hướng camera với pháp tuyến bề mặt AR. Thiếu tín hiệu để null. Không suy góc từ tỷ lệ cạnh tem. |
| `bandCorrelation` | Hệ số tương quan độ sáng đã trừ trung bình trên hai dải đối diện, từ −1 tới 1. null nếu thiếu dữ liệu, thiếu tương phản, ẩn lớp hoặc đang giữ xem toàn ảnh. Họa tiết lặp và tem có thể gây tương đồng giả. Không hiển thị như phần trăm độ phủ. |

## Kết quả xử lý ảnh và tư thế

Các trường dưới đây được tính trong hook. Chỉ đọc dữ liệu có mặt ở lần cập nhật hiện tại. Không tự duyệt ảnh hay thay thế xác nhận của bác sĩ.

### Tự chụp V5

Tự chụp bật khi chọn cách chụp cho bộ mới. Bấm nút giữa, mở trợ giúp, xem lại ảnh hoặc rời ứng dụng sẽ tạm dừng. Khi mở lại bản nháp, chọn “Tự chụp” để tiếp tục. Khi bật, `autoStep` kiểm tra tín hiệu mới, độ ổn định, tem và các cảnh báo. Máy AR cần đúng hướng nếu đang chụp góc bổ sung. Camera thường cần bác sĩ nhấn “Xác nhận góc chụp” trước khi tự chụp các góc bổ sung. Tạm dừng và chuyển góc đều xóa xác nhận cũ. Từ phần thứ hai cần nhận diện vùng chung. Chỉ mẫu mới làm tiến bộ đếm 3 giây. Khi không còn đạt điều kiện, thời gian tích lũy trở về 0. Bác sĩ có thể hủy hoặc bấm chụp tay.

Tự chụp dùng chung khóa và cổng với chụp tay. Hồ sơ lưu `steady_auto`, `preview_frames`, `holdMs=3000`. Vẫn phải kiểm tra tem trên ảnh gốc và xác nhận độ phủ khi chụp từng phần. Ứng dụng cần bản dựng AR mới để nhận khung RGBA lớn phục vụ dò tem. Nếu thiếu khung phù hợp, dùng chụp tay.

### Tem màu

`guidance.stamps.overlay?.markers[i]` bổ sung `valid` (tứ giác lồi), `diagonalRatio`, `maxAngleErrorDeg` (độ lệch lớn nhất của góc trong so với 90°), `minSide` và `seams`. Độ dài cạnh tính bằng pixel khi có raster, bằng phần cạnh khung khi chỉ truyền bốn góc chuẩn hóa. Góc trong ảnh không cho biết góc nghiêng máy. `skew` đánh dấu biến dạng. `unclear` báo thiếu chi tiết hoặc thiếu mẫu để đọc khe. `uneven` là cảnh báo từ các ô màu.

`seams` trả `support` và `weakest` trong khoảng 0–1, `medianContrast` theo thang độ sáng 8 bit và `unclear`. Trả null nếu mẫu không dùng được. Kiểm tra 36 vị trí dọc bốn khe sau khi chiếu thiết kế 15 mm lên ảnh. Cần trên 18 vị trí có độ tương phản ít nhất 18, mỗi khe đạt ít nhất 3/9. Đây là các ngưỡng thử nghiệm.

Sau chụp, `readColorStamps(...).evidence[i]` trả `geometry`, `seams`, `uneven` cùng thứ tự với `readings`, kể cả khi chọn vùng và khi chụp AR. Kết quả này nằm ngoài bản ghi lưu trữ. Khung AR nhỏ không đủ để kiểm tra tem trực tiếp.

### Từng phần

`guidance.overlap` dùng ảnh trước và mẫu hiện tại. Trả null khi thiếu ảnh, đang bận, mẫu hết hạn, đang giữ xem toàn ảnh hoặc đã ẩn lớp tham chiếu. `bandCorrelation` vẫn là điểm của dải cố định, độc lập với phép tìm vùng chung.

| `status` | Cách đọc |
| --- | --- |
| `matched` | `dx`, `dy` là vị trí gốc khung mới so với ảnh trước, chuẩn hóa theo cạnh, dương sang phải và xuống. `fraction` là phần diện tích giao hai khung ước tính từ tịnh tiến, trong khoảng 0–1. |
| `duplicate` | Độ dịch tối đa một ô lưới, có thể chụp trùng. Cùng trường dữ liệu với `matched`. |
| `insufficient`, `weak`, `ambiguous` | Thiếu chi tiết, khớp yếu hoặc nhiều vị trí tương đương. Không trả tỷ lệ. |

Tìm trên lưới 50×50, tối đa 42 ô dọc hướng đã chọn và 8 ô lệch ngang. `correlation` là tương quan độ sáng tại vị trí khớp. `support` là số dải con đồng thuận (2 hoặc 3). Xoay mạnh, thay khoảng cách hoặc bề mặt cong có thể làm sai kết quả. Không dùng `fraction` làm phần trăm vết thương đã chụp.

### Toàn vết

`guidance.pose` so với ảnh chính diện của cùng lượt chụp, từ ảnh 2 đến 5. Trả null khi thiếu mốc, mất phiên, không có mẫu mới hoặc đang chụp. Mở lại giữa bộ có thể thiếu mốc. Chỉ đọc `source` khi `status === 'tracked'`.

| Nguồn | Dữ liệu |
| --- | --- |
| `ar` | `rightM`, `upM`, `forwardM` tính bằng mét theo các trục camera ảnh đầu. `yawDeg`, `pitchDeg`, `angleDeg` mô tả hướng nhìn tương đối. `direction` là `expected/opposite/off_axis/stationary` so với bước. Dịch ngang và dọc dưới 1,5 cm tính theo độ dài vector được coi là đứng yên dù có quay máy. |
| `image` | `dx`, `dy` là dịch chuyển của **nội dung ảnh** tại tâm theo phần cạnh khung, dương sang phải và xuống. `rotationDeg` xoay trong mặt ảnh, dương theo chiều kim đồng hồ. `scale` là tỷ lệ phóng, `inliers` là số điểm khớp đồng thuận. Thiếu căn cứ trả `insufficient/ambiguous/weak`. Không quy đổi ra chuyển động 3D. |

AR cần bản dựng native mới gửi `ARTrackingEvent.viewMatrix`. Ma trận phải hợp lệ, cùng `sessionId` và mới hơn mốc ảnh đầu. `ar.tiltDeg` vẫn là góc với pháp tuyến bề mặt. Các tín hiệu mới không thay đổi `gate`, `canTake`, `onControls` hoặc `onCaptured`.

## Lớp ảnh trước

`c.reference` có `status` thuộc `unavailable/hidden/loading/ready/fallback`, `visible`, `holding`, `uri`, `layer` thuộc `soft/strong/outline`, `layerLabel`, `edge` (0 trái, 1 trên, 2 phải, 3 dưới), `edgeLabel`, `opacity`, `geometry` và `path`. Nhân các thành phần geometry với cạnh vùng ảnh. Dùng SVG viewBox 0 0 160 160 khi có path. Nếu không, dùng ảnh mờ. Dải rộng 24% là vùng tham chiếu bằng mắt.

Ở V5, `scanEdge` trong nháp giữ cạnh đặt dải ảnh mờ. Hướng đi phải, xuống, trái, lên lần lượt tương ứng các cạnh 0, 1, 2, 3. Khi đã truyền cạnh, hook cố định lớp `soft` và chỉ xử lý lưới so khớp. Có thể sửa hướng khi tạm dừng.

## Kiểm tra khi thay giao diện

Giữ testID của camera và tên truy cập của nút nếu chức năng giữ nguyên. Chạy `npm test`, `npx tsc --noEmit`, `npx expo lint`. Thử đủ 5 ảnh ở cả hai chế độ, chụp lại giữa bộ, từ chối quyền, đổi hướng, tạm dừng, học lại và chuyển nền. Kiểm tra lớp phủ khi mất tín hiệu hoặc khi chuyển sang ảnh khác.

[Xem nguồn tham khảo và giới hạn của bốn phương pháp](buong-chup-pr106.md). Các phép tính chạy trong ứng dụng. Không thêm dịch vụ hoặc gửi ảnh cho các repo tham khảo.
