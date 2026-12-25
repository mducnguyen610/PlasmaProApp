# Máy chủ Plasma Pro

Gồm cơ sở dữ liệu trên PostgreSQL 18 và server NestJS cho đăng nhập, phân quyền, hồ sơ, vết thương, ảnh, phiếu đánh giá, theo dõi điều trị, đồng bộ và dữ liệu nghiên cứu. Ứng dụng nối tới đây bằng **Đăng nhập máy chủ (bản thử)** ở màn đầu, xem mục "Hồ sơ máy chủ trên ứng dụng".
Bảng viết theo kiểu dữ liệu ứng dụng đang dùng ở [`src/lib/types.ts`](../src/lib/types.ts). Khi tài liệu thiết kế khác mã ứng dụng thì theo mã.

## Chạy

Cần Docker. Chạy trong thư mục `server/`:

```bash
docker run --rm -v "${PWD}:/server" -w /server node:24-alpine node db/make-env.mjs   # tạo .env, hoặc thêm dòng còn thiếu
docker compose up -d api     # tạo bảng, nạp dữ liệu mô phỏng, khởi động server
docker compose logs -f api   # chờ dòng "Server chạy ở cổng 3000", bấm Ctrl+C để thoát
```

Mở <http://localhost:3000/docs> để thử từng API.

Tệp `.env` chứa mật khẩu ngẫu nhiên của chủ cơ sở dữ liệu (`POSTGRES_PASSWORD`), của vai trò server (`APP_DB_PASSWORD`), khóa ký phiên (`JWT_SECRET`) và mật khẩu tài khoản mô phỏng (`DEMO_PASSWORD`). Git bỏ qua tệp này, không gửi lên kho mã.

Cập nhật từ bản chưa có `APP_DB_PASSWORD`: chạy lại lệnh `make-env` ở trên rồi `docker compose up -d --force-recreate api`. Dữ liệu được giữ.

Máy đã chạy bản cũ (mật khẩu ghi trong mã): cơ sở dữ liệu vẫn giữ mật khẩu cũ nên bản mới không vào được. Chỉ có dữ liệu mô phỏng thì chạy `docker compose down -v` rồi `up` lại. Muốn giữ dữ liệu thì chạy `docker compose up -d db`, rồi `docker compose exec db psql -U plasma -c "ALTER USER plasma PASSWORD '<POSTGRES_PASSWORD trong .env>'"`; tài khoản mô phỏng khi đó vẫn dùng mật khẩu cũ.

- Cổng bận thì đặt `DB_PORT` hoặc `API_PORT` trước lệnh.
- Tắt: `docker compose stop`. Sau khi cập nhật mã, chạy lại `docker compose up -d --force-recreate api`.
- Mở dòng lệnh SQL: `docker compose exec db psql -U plasma`.
- Xóa hết để làm lại: `docker compose down -v`. Lệnh này xóa toàn bộ dữ liệu trong cơ sở dữ liệu.
- Kiểm thử: `docker compose run --rm -v ../src:/src:ro setup sh -c "npm ci && npm test"`. Kiểm thử tạo cơ sở dữ liệu tạm rồi xóa.

## Thử cùng ứng dụng

Chỉ dùng dữ liệu mô phỏng. Ở màn đầu của ứng dụng, bấm **Đăng nhập máy chủ (bản thử)**.

**Trên máy tính (bản web).** Không cần cài Node:

```bash
docker compose up -d api
docker compose --profile web up -d web   # lần đầu mất vài phút
```

Mở <http://localhost:8081> ở hai cửa sổ, một cửa sổ ẩn danh, để giả hai máy.

**Trên điện thoại.** Cài APK bản đầy đủ từ mục Artifacts của GitHub Actions. APK chỉ gọi được địa chỉ `https`, nên cần đường hầm:

```bash
docker compose up -d api
docker compose --profile tunnel up -d tunnel
docker compose logs tunnel               # tìm địa chỉ https://....trycloudflare.com
```

Đường hầm mở máy chủ ra Internet, ai có địa chỉ cũng gọi được. Tắt ngay sau khi thử: `docker compose --profile tunnel stop tunnel`. Địa chỉ đổi ở mỗi lần bật.

## Thử đăng nhập

Tài khoản mô phỏng, mật khẩu ở dòng `DEMO_PASSWORD` trong `.env`: `bacsi1`, `bacsi2`, `quantri`, `bn001`, `bn002`.

1. Ở trang `/docs`, mở `POST /auth/login`, bấm **Try it out**, rồi **Execute**.
2. Chép `accessToken` trong kết quả.
3. Bấm **Authorize** ở đầu trang và dán token. Token hết hạn sau 15 phút.

## API

| API | Ai gọi được |
|---|---|
| `POST /auth/login`, `/auth/refresh`, `/auth/activate` | Không cần đăng nhập, tối đa 10 lần mỗi phút |
| `GET /auth/me`, `POST /auth/logout`, `/auth/password` | Mọi tài khoản |
| `GET /patients` | Bác sĩ: mọi hồ sơ. Bệnh nhân: của mình. Quản trị: chỉ mã hồ sơ |
| `GET /patients/:id` | Bác sĩ: mọi hồ sơ. Bệnh nhân: của mình |
| `POST /patients/:id/activation` | Bác sĩ phụ trách |
| `POST /patients`, `PATCH /patients/:id` | Bác sĩ tạo; bác sĩ phụ trách sửa |
| `GET /patients/mine` | Bác sĩ: hồ sơ mình phụ trách, kèm vết thương và lịch sử theo dõi |
| `POST /patients/:id/demographics` | Bác sĩ phụ trách, hồ sơ theo mã |
| `POST /patients/:id/archive`, `/restore` | Bác sĩ phụ trách |
| `POST /patients/:id/wounds`, `PATCH /wounds/:id` | Bác sĩ phụ trách |
| `POST /wounds/:id/causes`, `/end`, `/reopen` | Bác sĩ phụ trách |
| `POST /wounds/:id/capture-sets` (5 ảnh) | Bác sĩ phụ trách |
| `POST /wounds/:id/photos` | Bệnh nhân, cho vết của mình |
| `GET /wounds/:id/images`, `/images/:id/file` | Bác sĩ; bệnh nhân chỉ ảnh đã duyệt |
| `PATCH /images/:id/share`, `/images/:id/marks` | Bác sĩ phụ trách |
| `GET /wounds/:id/evaluations` | Bác sĩ; bệnh nhân chỉ phiếu đã công bố |
| `POST /wounds/:id/evaluations`, `PATCH /evaluations/:id` | Bác sĩ phụ trách |
| `GET /evaluations/:id/revisions` | Bác sĩ |
| `GET`, `POST /patients/:id/consents` | Bệnh nhân tự đồng ý hoặc rút; bác sĩ phụ trách ghi phiếu giấy; mọi bác sĩ xem |
| `GET`, `POST /images/:id/annotations` | Bác sĩ xem; bác sĩ phụ trách gán nhãn |
| `GET`, `POST /datasets`, `GET /datasets/eligibility`, `GET /datasets/:id/export` | Bác sĩ được cấp quyền dữ liệu nghiên cứu |
| `GET /accounts`, `PATCH /accounts/:id`, `PATCH /patients/:id/doctor` | Quản trị |

Quyền xem lấy theo mã ứng dụng: bác sĩ khác xem được hồ sơ và lịch sử nhưng không sửa (`src/app/patients/[id].tsx`), quản trị không mở được hồ sơ lâm sàng (`src/lib/adminView.ts`).

Trước khi chạy máy chủ thật: đặt `NODE_ENV=production`, dùng `.env` riêng cho máy đó, đặt HTTPS phía trước. Chưa có lệnh tạo tài khoản quản trị đầu tiên và cấu hình proxy. Hai phần này làm ở bước triển khai.

## Bảng

```mermaid
erDiagram
  account ||--o{ auth_session : "đăng nhập"
  account ||--o{ account_activation : "kích hoạt"
  account ||--o{ patient : "bác sĩ phụ trách"
  patient |o--o| account : "tài khoản bệnh nhân"
  patient ||--o{ research_consent : "đồng ý, rút lại"
  patient ||--o{ wound : ""
  patient ||--o{ visit : ""
  wound ||--o{ wound_cause : ""
  wound ||--o{ capture_set : ""
  visit |o--o{ capture_set : ""
  capture_set |o--o{ wound_image : "tối đa 5 ảnh"
  wound ||--o{ wound_image : ""
  wound_image ||--o{ ai_result : ""
  wound_image ||--o{ image_label : "phiên bản"
  wound_image ||--o{ tissue_label : "phiên bản"
  wound_image ||--o{ measurement : ""
  wound ||--o{ evaluation : ""
  capture_set |o--o| evaluation : "một phiếu hiệu lực"
  evaluation ||--o{ evaluation_revision : "bản cũ"
```

Ngoài ra có `department`, `patient_demographic`, `tracking_event`, `audit_log` và `schema_migration`.

## Cơ sở dữ liệu tự bảo đảm

- Ảnh, bộ ảnh, lượt khám, phiếu và vết thương luôn cùng một bệnh nhân.
- Bộ ảnh có đúng một ảnh đại diện thuộc chính bộ đó, và tối đa 5 ảnh. Bộ ảnh cùng các ảnh lưu trong một giao dịch.
- Phiếu mới chỉ gắn ảnh đại diện của bộ ảnh đang dùng. Mỗi bộ ảnh có một phiếu, sửa phiếu thì bản cũ được giữ lại.
- Kết quả AI, nhãn, số đo, đồng ý nghiên cứu và nhật ký chỉ được thêm. Tệp ảnh gốc không thay được.
- Server đăng nhập bằng vai trò `plasma_app`: không xóa được dòng nào, không đổi được bảng, chỉ sửa được các bảng được cấp `UPDATE` trong migration 007. Migration và sao lưu dùng tài khoản chủ `plasma`. Bảng mới muốn server sửa được thì migration phải cấp `UPDATE` (009 cấp cho `draft`, `draft_file`).
- Hồ sơ, vết thương, lượt khám, ảnh, phiếu, phác đồ, báo cáo không xóa được, kể cả bằng tài khoản chủ khi chưa gỡ trigger.
- Ảnh đã lưu không đổi được tệp, người bệnh, vết thương, nguồn, người tải và thời điểm.
- Sửa ghi chú sau phiên thì bản trước nằm trong `session_note_revision`.
- Cột `version` tăng ở mỗi lần sửa. API cập nhật kèm điều kiện `version` cũ để hai người không ghi đè nhau.

## Gửi lại và sửa đồng thời

- Khi tạo, ứng dụng gửi kèm `id` (UUID) tự sinh. Mất mạng rồi gửi lại cùng `id` thì nhận bản đã lưu, không tạo thêm.
- Khi sửa hồ sơ, vết thương gửi `version`; sửa phiếu gửi `revision`. Người sửa sau với số cũ nhận mã 409.
- Ảnh lưu thành tệp trong `STORAGE_DIR` (Docker: volume `photos`). Sao lưu phải gồm cả tệp và cơ sở dữ liệu.
- Ảnh JPEG, PNG, WebP được gỡ siêu dữ liệu (vị trí, máy chụp) trước khi lưu. HEIC bị từ chối.

## API ghi dữ liệu phải tự kiểm

- Bộ ảnh mới đủ 5 ảnh. Ứng dụng đang yêu cầu đủ 5, nhưng bộ ảnh cũ có thể ít hơn nên cơ sở dữ liệu chỉ chặn quá 5.
- Mã vị trí, nguyên nhân, tiêu chí đúng danh mục. Các danh mục còn thay đổi nên chưa khóa trong bảng.
- Trùng hồ sơ theo họ tên, ngày sinh, số điện thoại.

## Chưa có

- Mẫu đánh giá của khoa.
- Chuyển dữ liệu cũ từ điện thoại. Mã cũ như `IMG0001` có thể trùng giữa hai máy nên lưu ở `client_ref`, khóa chính là UUID.
- Loại ảnh, yêu cầu chụp lại, sửa diện tích tay hoặc đường viền trên ảnh đã lưu, gia hạn và xóa phác đồ từ ứng dụng.
- API cho vùng mô, số đo, kết quả AI, xác nhận liền thương, xóa vết nhập sai, thay bộ ảnh chụp lại, loại ảnh.

## Đổi bảng

Thêm tệp SQL mới vào `db/migrations/` theo số thứ tự kế tiếp. Không sửa tệp đã chạy: lệnh migrate so mã băm và dừng nếu tệp cũ bị đổi.

## Tiền tố

Mọi API nằm dưới `/api/v1`, ví dụ `POST /api/v1/auth/login`. Trang `/docs` không có tiền tố. Các đường dẫn ghi bên dưới bỏ phần tiền tố.

## Hồ sơ máy chủ trên ứng dụng

Đăng nhập bằng tài khoản bác sĩ rồi bấm **Mở hồ sơ trên máy chủ**. Trang chủ, danh sách, chi tiết hồ sơ và vết thương khi đó đọc, ghi thẳng máy chủ (`src/lib/serverWorkspace.ts`).

- Dữ liệu trên máy giữ nguyên, không trộn và không tự chuyển lên máy chủ. Hồ sơ máy chủ không ghi xuống máy: đóng ứng dụng thì đăng nhập lại.
- Mất mạng thì xem được bản đã tải, không ghi được. Bấm lại cùng nội dung không tạo bản ghi thứ hai.
- Kết quả lưu và lỗi tải lại luôn hiện, kể cả khi ảnh đang tải nền hoặc nháp vừa sửa. Kết quả về sau khi đã đóng phiên bị bỏ; việc còn đợi của phiên đó không gửi nữa.
- Ảnh, phiếu đánh giá, phác đồ và thiết bị cũng đọc, ghi trên máy chủ: chụp bộ 5 ảnh kèm phiếu, sửa phiếu, gán nhãn chất lượng ảnh, cho bệnh nhân xem ảnh, tạo phác đồ và phiên bản mới, tạm dừng, chạy tiếp, kết thúc, giao và thu hồi máy, ghi đã khử khuẩn. Bác sĩ nay ghi được trạng thái khử khuẩn và sẵn sàng của máy (trước đó chỉ quản trị).
- Phiếu nháp, phác đồ nháp và bộ ảnh đang chụp được gửi lên máy chủ ở nền (xem **Nháp**). Phần chưa gửi xong chỉ ở bộ nhớ: đăng xuất hoặc đóng ứng dụng là mất. Hồ sơ phải có trước khi chụp.
- Nhãn ảnh gán ở màn chính được ghi vào `marks` và thành phiên bản trong `image_label` ở cùng một giao dịch. Lý do tạm dừng phác đồ không hiện lại sau khi tải lại.
- Ảnh được tải toàn bộ về bộ nhớ, chỉ hợp với lượng dữ liệu thử.
- Chưa nối: loại ảnh, yêu cầu chụp lại, sửa diện tích tay, sửa đường viền ảnh đã lưu, gia hạn và xóa phác đồ, hoãn và hủy phiên, xác nhận liền thương, đăng ký và chăm sóc máy, báo cáo của bệnh nhân, tệp độ sâu. Ứng dụng báo rõ và không ghi.
- Ứng dụng và máy chủ phải cập nhật cùng lúc (migration 008).

### Nháp

Bảng `draft`, `draft_file` (migration 009), API `/drafts`, ứng dụng dùng `src/lib/draftSync.ts`.

- Nháp không phải hồ sơ: không API nào khác đọc. Chỉ bác sĩ tạo nháp đọc được, và chỉ khi còn phụ trách hồ sơ. Tài khoản khác nhận 404 hoặc danh sách trống.
- `PUT /drafts/:kind/:id` gửi nội dung kèm mã lần lưu và các mã nó dựa vào. Máy khác đã sửa thì trả 409 `draft_conflict`, đã lưu thành hồ sơ hoặc đã bỏ thì 409 `draft_closed`. `overwrite` chỉ gửi khi bác sĩ chọn giữ bản của máy mình.
- Ảnh gửi từng tệp qua `POST /drafts/capture/:id/files/:key`. `missing` rỗng nghĩa là máy chủ có đủ.
- Lưu phiếu, bộ ảnh, phác đồ mới gửi kèm `draft`: nháp đóng trong cùng giao dịch. Lưu lỗi thì nháp còn nguyên.
- Đóng nháp thì xóa nội dung và tệp, chỉ giữ mã. Tệp nằm ở thư mục con `drafts/` của `STORAGE_DIR`; tệp mồ côi được dọn lúc khởi động và mỗi giờ.
- Chạy migration 009 trước khi chạy máy chủ mới. Ứng dụng mới gặp máy chủ cũ thì nháp chỉ ở bộ nhớ (`sessionOnly`). Ứng dụng cũ vẫn chạy với máy chủ mới.

## Thử phác đồ và phiên trên ứng dụng

Màn **Tài khoản > Máy chủ (bản thử)** của bản đầy đủ. Bác sĩ (`bacsi1`): mở **Theo dõi điều trị** ở một hồ sơ, ban hành phác đồ, giao máy. Bệnh nhân (`bn001`): đọc phác đồ, ghi phiên mô phỏng, gửi báo cáo. Mất mạng thì phiên và báo cáo nằm chờ trên máy, bấm **Đồng bộ** khi có mạng.

## Dữ liệu nghiên cứu

- Đồng ý: mỗi lần đổi là một dòng mới, dòng mới nhất đang áp dụng. Phiếu giấy có ngày ký không sau lần rút gần nhất bị từ chối.
- Nhãn: mỗi lần sửa gửi đủ nội dung và `baseVersion`, tạo phiên bản mới. Nội dung không đổi thì không tạo phiên bản.
- `PATCH /images/:id/marks` đổi nhãn thì phải kèm `annotation` (kiểu `CreateAnnotation`) trùng với `marks.label`. Thiếu thì trả 400: ứng dụng bản cũ cần cập nhật. Đổi trường khác thì không cần `annotation`.
- Máy chủ không suy ra xác nhận từ `marks`. `GET /patients/mine` trả `research` theo từng ảnh: phiên bản, đã xác nhận, chất lượng và lý do chưa đủ điều kiện (`blockers`).
- Lý do: `excluded`, `invalid_source`, `supporting`, `frame_partial`, `no_consent`, `quality_fail`, `awaiting_label`, `label_unsynced` (nhãn trên ảnh khác phiên bản mới nhất, hoặc nhãn cũ ghi đã xác nhận mà không có bản xác nhận). `GET /datasets/eligibility` đếm theo lý do, thêm `no_file`.
- Đối soát nhãn cũ: xem số `label_unsynced`. Không tự chuyển. Bác sĩ mở ảnh, kiểm tra và bấm xác nhận lại thì mới có phiên bản đã xác nhận.
- `POST /datasets` đóng băng mọi ảnh đang đủ điều kiện cùng phiên bản nhãn: nhãn mới nhất đã xác nhận, chất lượng Đạt, ảnh không bị loại, bệnh nhân còn đồng ý. Ảnh mô phỏng không có tệp nên không vào bộ.
- Mỗi lần xuất xét lại đồng ý: người đã rút thì ảnh bị bỏ khỏi tệp mới. Tệp đã tải về trước đó không thu hồi được; bảng `dataset_export` ghi ảnh nào đã ra ngoài.
- Tệp ZIP chỉ có ảnh đã gỡ siêu dữ liệu và `labels.json`, dùng mã người bệnh riêng của bộ. Không có họ tên, mã hồ sơ, ngày thật hay ghi chú tự do. Khuôn mặt hoặc chữ nằm trong ảnh thì không tự che.

## Sao lưu và khôi phục

```bash
docker compose --profile backup run --rm backup     # tạo thư mục backups/<ngày-giờ>
docker compose stop api
BACKUP=<ngày-giờ> docker compose --profile backup run --rm restore
docker compose start api
```

Trên PowerShell, đặt `$env:BACKUP = "<ngày-giờ>"` trước rồi chạy lệnh `restore`.

- Bản sao lưu cũ hơn mã đang chạy: chạy `docker compose run --rm setup` sau `restore`, trước `start api`, để tạo lại bảng và quyền còn thiếu.

- Khôi phục thay toàn bộ cơ sở dữ liệu đang có. Sao lưu bản hiện tại trước.
- Bản sao lưu chưa mã hóa và chứa đủ hồ sơ, ảnh. Cất ở máy khác, nơi chỉ người phụ trách mở được. Lịch chạy tự động làm ở bước triển khai.
- Đồng ý bị rút sau lúc sao lưu sẽ mất khi khôi phục. Ghi lại các lần rút đó trước khi xuất dữ liệu.

## Phác đồ, phiên, báo cáo, đồng bộ

Danh sách và định dạng yêu cầu xem ở `/docs` khi chạy phát triển.

- Phác đồ: `POST /plans` tạo phiên bản mới. Sửa phác đồ đang mở phải gửi `planKey` và `baseVersion`; gốc đã cũ thì trả 409.
- Phiên: không trùng theo (`deviceId`, `deviceSessionId`). Bệnh nhân phải đang giữ máy lúc phiên bắt đầu.
- Đồng bộ: `POST /sync/push` nhận `changes: [{ changeId, type, data }]`, `type` là `plan.create`, `plan.ack`, `session.create`, `session.note`, `report.create`, `link.create`. Gửi lại giữ nguyên `changeId`. `GET /sync/pull?since=` trả thay đổi có `seq` lớn hơn, lần sau dùng `next`. Đổi bác sĩ phụ trách thì máy chủ phát lại dữ liệu của hồ sơ đó với `seq` mới.
- Yêu cầu bị từ chối vì ngoài quyền được ghi vào nhật ký, quản trị xem ở `GET /audit`.

Chưa có: gia hạn, hoãn và hủy phiên dự kiến; điều kiện ảnh căn cứ khi lập phác đồ mới; đồng bộ ảnh và phiếu; `GET /doctor/overview`.
