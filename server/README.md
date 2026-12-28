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
| `GET /patients/mine` | Bác sĩ: hồ sơ mình phụ trách, kèm vết thương và lịch sử theo dõi. `?view=summary`: bản gọn cho danh sách và trang chủ |
| `GET /images/:id/results` | Bác sĩ: lịch sử số đo, vùng mô, kết quả AI |
| `POST /device-events` | Bệnh nhân đang giữ máy |
| `GET /patients/:id/device-events` | Bác sĩ; bệnh nhân: của mình |
| `GET /devices/:id/events` | Quản trị: chỉ mã hồ sơ |
| `GET /notifications`, `POST /notifications/:id/read`, `PUT /notifications/push-token` | Bác sĩ, bệnh nhân: của mình |
| `GET /patients/:id/record` | Bác sĩ: đầy đủ một hồ sơ |
| `GET /patients/me` | Bệnh nhân: hồ sơ của mình để xem phác đồ, nạp máy và xem phiên |
| `POST /patients/:id/demographics` | Bác sĩ phụ trách, hồ sơ theo mã |
| `POST /patients/:id/archive`, `/restore` | Bác sĩ phụ trách |
| `POST /patients/:id/wounds`, `PATCH /wounds/:id` | Bác sĩ phụ trách |
| `POST /wounds/:id/causes`, `/end`, `/reopen` | Bác sĩ phụ trách |
| `POST /wounds/:id/capture-sets` (5 ảnh) | Bác sĩ phụ trách |
| `POST /wounds/:id/photos` | Bệnh nhân, cho vết của mình |
| `GET /wounds/:id/images`, `/images/:id/file` (`?size=thumb`: ảnh thu nhỏ) | Bác sĩ; bệnh nhân chỉ ảnh đã duyệt |
| `PATCH /images/:id/share`, `/images/:id/marks` | Bác sĩ phụ trách |
| `GET /wounds/:id/evaluations` | Bác sĩ; bệnh nhân chỉ phiếu đã công bố |
| `POST /wounds/:id/evaluations`, `PATCH /evaluations/:id` | Bác sĩ phụ trách |
| `GET /evaluations/:id/revisions` | Bác sĩ |
| `GET`, `POST /patients/:id/clinical-forms` | Bác sĩ xem; bác sĩ phụ trách ghi |
| `GET`, `POST /patients/:id/consents` | Bệnh nhân tự đồng ý hoặc rút; bác sĩ phụ trách ghi phiếu giấy; mọi bác sĩ xem |
| `GET`, `POST /images/:id/annotations` | Bác sĩ xem; bác sĩ phụ trách gán nhãn |
| `GET`, `POST /datasets`, `GET /datasets/eligibility`, `GET /datasets/:id/export` | Bác sĩ được cấp quyền dữ liệu nghiên cứu |
| `GET /accounts`, `PATCH /accounts/:id`, `PATCH /patients/:id/doctor` | Quản trị |
| `POST /sync/push`, `GET /sync/pull` | Bác sĩ, bệnh nhân |
| `PATCH /sync/held/:id` | Bác sĩ phụ trách: nhận hoặc không dùng một bản ghi đang giữ |
| `POST /accounts` (tạo bác sĩ), `/accounts/:id/activation` (cấp mã kích hoạt hoặc đặt lại mật khẩu bác sĩ) | Quản trị |

Quyền xem lấy theo mã ứng dụng: bác sĩ khác xem được hồ sơ và lịch sử nhưng không sửa (`src/app/patients/[id].tsx`), quản trị không mở được hồ sơ lâm sàng (`src/lib/roles/adminView.ts`).

## Đưa lên máy chủ có tên miền

Để bác sĩ kê phác đồ từ nơi khác. Mới dùng cho dữ liệu mô phỏng: chưa có xác thực hai lớp, mã hóa ổ đĩa và đánh giá an toàn thông tin.

Cần một máy Linux có Docker, một tên miền trỏ tới máy đó, mở cổng 80 và 443. Trên máy đó, sau lệnh `make-env`, thêm vào `.env`:

```
DOMAIN=plasma.example.vn
NODE_ENV=production
TRUST_PROXY=1
```

```bash
docker compose --profile https --profile schedule up -d api https backup-daily
```

- Ứng dụng nhập địa chỉ `https://<DOMAIN>` ở màn đăng nhập máy chủ.
- Với `NODE_ENV=production`, `setup` không nạp dữ liệu mô phỏng và khóa mọi tài khoản mô phỏng đã có. Tạo tài khoản quản trị đầu tiên bằng lệnh dưới (mật khẩu từ 12 ký tự, đặt trong biến `NEW_PASSWORD` của cửa sổ lệnh), rồi làm theo mục “Cấp tài khoản”:

```bash
docker compose run -e NEW_PASSWORD setup node db/create-account.mjs admin qt.an "Quản trị An"
```

- `NODE_ENV=production` cũng tắt trang `/docs`. Cơ sở dữ liệu, máy chủ và lịch sao lưu tự chạy lại khi lỗi hoặc khi máy khởi động lại. `TRUST_PROXY=1` chỉ đặt khi có đúng một proxy phía trước.

## Cấp tài khoản

Làm trong ứng dụng, màn **Đăng nhập máy chủ**. Người dùng mới chọn **Tôi có mã kích hoạt**, nhập mã 6 chữ số (hạn 7 ngày, thử tối đa 5 lần) và tự đặt mật khẩu.

- **Bác sĩ:** quản trị đăng nhập, mở **Thêm tài khoản bác sĩ**, đưa tên đăng nhập và mã cho bác sĩ. Chưa kích hoạt thì cấp lại mã được.
- **Bệnh nhân:** bác sĩ phụ trách bấm **Cấp mã đăng nhập cho bệnh nhân** ở hồ sơ. Cấp lại cũng là cách đặt lại mật khẩu.
- **Quản trị:** chỉ tạo được bằng `db/create-account.mjs` trên máy chủ.
- **Đổi mật khẩu:** đăng nhập máy chủ, mở **Đổi mật khẩu**. Các máy khác bị đăng xuất.
- **Bác sĩ quên mật khẩu:** quản trị bấm **Đặt lại mật khẩu** ở thẻ tài khoản, đưa mã (hạn 1 ngày) cho bác sĩ. Mật khẩu cũ mất hiệu lực khi mã được dùng.
- **Quản trị quên mật khẩu:** tạo tài khoản quản trị khác bằng `db/create-account.mjs`.
- Quản trị cấp mã nên có thể tự dùng mã để vào tài khoản bác sĩ và xem hồ sơ lâm sàng. Nhật ký `GET /audit` ghi ai tạo (`account_create`) và ai cấp mã đặt lại (`password_reset_issue`); bác sĩ bị chiếm tài khoản sẽ thấy mật khẩu cũ không vào được. Chỉ giao quyền quản trị cho người được tin cậy.

- **Tạm khóa:** sai mật khẩu 5 lần liền thì tài khoản tạm khóa 15 phút, sai tiếp thì thời gian khóa gấp đôi, tối đa 24 giờ. Quản trị bấm **Bỏ tạm khóa** để mở sớm. Người đang đăng nhập không bị ảnh hưởng.

## Nhật ký

Quản trị xem ở mục **Nhật ký** trong màn đăng nhập máy chủ, hoặc `GET /audit?group=login|view|change`.

- **Đăng nhập:** thành công, sai mật khẩu, bị chặn do tạm khóa, kèm địa chỉ mạng.
- **Xem hồ sơ:** ai mở hồ sơ hoặc ảnh nào. Chỉ có mã, không có nội dung lâm sàng.
- **Thay đổi:** mọi lần ghi và yêu cầu bị từ chối vì ngoài quyền.

Máy chủ không sửa, không xóa được nhật ký. Người giữ tài khoản chủ cơ sở dữ liệu thì vẫn làm được.

## Bảng

Tên và nghĩa từng cột của gói xuất nằm ở [từ điển dữ liệu](../docs/tu-dien-du-lieu.md). Kiểm thử báo lỗi khi mục này thiếu bảng hoặc nhắc tới bảng không có.

**Tài khoản, hồ sơ, vết thương và ảnh**

```mermaid
erDiagram
  department |o--o{ account : "khoa"
  account ||--o{ auth_session : "đăng nhập"
  account ||--o{ account_activation : "kích hoạt"
  account ||--o{ patient : "bác sĩ phụ trách"
  patient |o--o| account : "tài khoản bệnh nhân"
  patient ||--o{ patient_demographic : "bản sửa"
  patient ||--o{ research_consent : "đồng ý, rút lại"
  patient ||--o{ tracking_event : "mốc theo dõi"
  patient ||--o{ wound : ""
  patient ||--o{ visit : ""
  wound ||--o{ wound_cause : ""
  wound ||--o{ capture_set : ""
  visit |o--o{ capture_set : ""
  capture_set |o--o{ wound_image : "tối đa 5 ảnh"
  wound ||--o{ wound_image : ""
  wound_image ||--o{ image_label : "phiên bản nhãn"
  wound_image ||--o{ ai_result : "kết quả AI"
  wound_image ||--o{ tissue_label : "phiên bản vùng mô"
  wound_image ||--o{ measurement : "mỗi lần đo một dòng"
  wound ||--o{ evaluation : ""
  capture_set |o--o| evaluation : "một phiếu hiệu lực"
  evaluation ||--o{ evaluation_revision : "bản cũ"
```

**Điều trị và câu hỏi lâm sàng**

```mermaid
erDiagram
  patient ||--o{ treatment_plan : "phiên bản phác đồ"
  wound ||--o{ treatment_plan : ""
  device ||--o{ device_assignment : "giao, thu hồi"
  patient ||--o{ device_assignment : ""
  device ||--o{ device_link_log : "quét mã"
  device ||--o{ device_event : "sự kiện máy"
  patient ||--o{ device_event : ""
  treatment_plan |o--o{ treatment_session : ""
  device |o--o{ treatment_session : "máy ghi"
  treatment_session ||--o| session_note : "ghi chú"
  treatment_session ||--o{ session_note_revision : "bản cũ"
  patient ||--o{ symptom_report : "báo cáo"
  patient ||--o{ clinical_form : "mỗi lần lưu một dòng"
  wound |o--o{ clinical_form : ""
  treatment_session |o--o{ clinical_form : ""
```

**Nghiên cứu, nháp và vận hành**

```mermaid
erDiagram
  dataset ||--o{ dataset_item : "ảnh đã đóng băng"
  dataset_item }o--|| image_label : "đúng phiên bản nhãn"
  dataset ||--o{ dataset_export : "mỗi lần xuất"
  account ||--o{ draft : "nháp của bác sĩ"
  draft ||--o{ draft_file : "ảnh nháp"
  patient |o--o{ sync_change : "thay đổi để đồng bộ"
  patient ||--o{ held_change : "bản ghi chờ bác sĩ xem"
  account |o--o{ audit_log : "nhật ký"
  account ||--o{ notification : "hàng đợi thông báo"
  patient ||--o{ notification : ""
  auth_session ||--o{ push_token : "điện thoại nhận tin"
  login_guard
  backup_run
```

`login_guard` đếm số lần đăng nhập sai theo mã băm của tên đã gõ; `backup_run` ghi kết quả từng lần sao lưu. Hai bảng này không nối bảng nào. `schema_migration` ghi các tệp SQL đã chạy. Ứng dụng đọc số đo, vùng mô và kết quả AI ở `wound_image.marks`, `wound_image.capture`; ba bảng `measurement`, `tissue_label`, `ai_result` giữ lịch sử (xem **Lịch sử số đo, sự kiện máy, thông báo**). Câu hỏi trước khi kê nằm trong `treatment_plan.extra.checks`.

## Cơ sở dữ liệu tự bảo đảm

- Ảnh, bộ ảnh, lượt khám, phiếu và vết thương luôn cùng một bệnh nhân.
- Bộ ảnh có đúng một ảnh đại diện thuộc chính bộ đó, và tối đa 5 ảnh. Bộ ảnh cùng các ảnh lưu trong một giao dịch.
- Phiếu mới chỉ gắn ảnh đại diện của bộ ảnh đang dùng. Mỗi bộ ảnh có một phiếu, sửa phiếu thì bản cũ được giữ lại.
- Kết quả AI, nhãn, số đo, câu hỏi lâm sàng, đồng ý nghiên cứu, sự kiện máy và nhật ký chỉ được thêm. Tệp ảnh gốc không thay được.
- Server đăng nhập bằng vai trò `plasma_app`: không xóa được dòng nào, không đổi được bảng, chỉ sửa được các bảng được cấp `UPDATE` trong migration 007. Migration và sao lưu dùng tài khoản chủ `plasma`. Bảng mới muốn server sửa được thì migration phải cấp `UPDATE` (009 cấp cho `draft`, `draft_file`; 013 cho `notification`, `push_token`).
- Hồ sơ, vết thương, lượt khám, ảnh, phiếu, phác đồ, báo cáo không xóa được, kể cả bằng tài khoản chủ khi chưa gỡ trigger.
- Ảnh đã lưu không đổi được tệp, người bệnh, vết thương, nguồn, người tải và thời điểm.
- Sửa ghi chú sau phiên thì bản trước nằm trong `session_note_revision`.
- Ảnh tối đa 20000 điểm ảnh mỗi chiều. Thời điểm chụp và đánh giá từ 2020, không muộn hơn lúc lưu quá 10 phút. Diện tích của phiếu tối đa 100000 cm² (migration 010). Bản đang có dòng cũ sai thì dòng đó được giữ, chỉ dòng mới và lần sửa sau bị chặn; lệnh migrate không báo lỗi.
- Bản ghi giữ lại (`held_change`) không xóa được, nội dung gốc không sửa được; chỉ ghi thêm kết quả xử lý, một lần.
- Phác đồ mới phải có mức năng lượng, chế độ và thời gian. Phiên hoàn thành phải chạy hơn 0 giây; phiên và lần nạp từ 2020; lần nạp phải có máy (migration 016).
- Báo cáo `wrong_wound` phải gắn phác đồ của chính bệnh nhân và chỉ được đánh dấu đã xử lý khi có `outcome` (migration 017).
- Cột `version` tăng ở mỗi lần sửa. API cập nhật kèm điều kiện `version` cũ để hai người không ghi đè nhau.

## Gửi lại và sửa đồng thời

- Khi tạo, ứng dụng gửi kèm `id` (UUID) tự sinh. Mất mạng rồi gửi lại cùng `id` thì nhận bản đã lưu, không tạo thêm.
- Khi sửa hồ sơ, vết thương gửi `version`; sửa phiếu gửi `revision`. Người sửa sau với số cũ nhận mã 409.
- Ảnh lưu thành tệp trong `STORAGE_DIR` (Docker: volume `photos`). Sao lưu phải gồm cả tệp và cơ sở dữ liệu.
- Ảnh JPEG, PNG, WebP được gỡ siêu dữ liệu (vị trí, máy chụp) trước khi lưu. HEIC bị từ chối.

## API ghi dữ liệu phải tự kiểm

Quy tắc dùng chung với ứng dụng nằm ở [`src/lib/assessment/recordRules.ts`](../src/lib/assessment/recordRules.ts), nạp qua `src/shared.ts`. Dữ liệu ứng dụng không cho lưu thì gọi API trực tiếp cũng bị từ chối bằng mã 400. API ghi mới phải gọi các hàm này trước khi `INSERT` hoặc `UPDATE`; quy tắc mới viết ở `recordRules.ts`, không viết riêng trong server.

| Dữ liệu | Được kiểm |
|---|---|
| Bộ ảnh | Đủ 5 ảnh, đúng quy trình chụp như nút lưu ở buồng chụp, không có hai tệp giống hệt |
| Mọi ảnh | Kích thước khai báo khớp tệp, thời điểm chụp, số đo không âm và trong giới hạn |
| Phiếu | Đúng phiên bản danh mục, đủ mục bắt buộc, giá trị thuộc danh mục, diện tích và tiến triển khớp nội dung |
| Vết thương | Mã vị trí, nguyên nhân thuộc danh mục |
| Phác đồ | Đủ thông số máy cần và có trong bảng của dòng máy; tổng thời gian mỗi ngày không quá 24 giờ; giai đoạn đúng thứ tự, không chồng nhau, phủ hết đợt (`src/lib/plan/planRules.ts`). Chưa có ngưỡng lâm sàng |
| Phiên, lần nạp máy | Giờ từ 2020, không muộn hơn hiện tại quá 10 phút, kết thúc sau bắt đầu; phiên hoàn thành phải chạy hơn 0 giây |
| Câu hỏi lâm sàng, câu trước khi kê | Đúng phiên bản bộ câu, đủ câu của đúng ngữ cảnh, câu trả lời thuộc lựa chọn |
| Hồ sơ | Trùng họ tên, ngày sinh, số điện thoại |

- Các quy tắc này kiểm tính hợp lệ, không chứng minh số đo đúng với thực tế.
- Dòng ghi trước khi có quy tắc không được kiểm lại.
- Server nạp thẳng tệp `.ts` của `src/lib`, nên cần Node từ 22.18 và thư mục `src/` nằm cạnh `server/` (Docker Compose gắn sẵn `../src`). Đổi `src/lib` thì khởi động lại `api`.

## Chưa có

- Mẫu đánh giá của khoa.
- Chuyển dữ liệu cũ từ điện thoại. Mã cũ như `IMG0001` có thể trùng giữa hai máy nên lưu ở `client_ref`, khóa chính là UUID.
- Loại ảnh, yêu cầu chụp lại, sửa diện tích tay hoặc đường viền trên ảnh đã lưu, gia hạn và xóa phác đồ từ ứng dụng.
- Màn hình lịch sử số đo, sự kiện máy và danh sách thông báo; đăng ký nhận tin đẩy trên điện thoại (cần tài khoản Expo và Firebase).
- API riêng cho xác nhận liền thương, xóa vết nhập sai, thay bộ ảnh chụp lại, loại ảnh.

## Lịch sử số đo, sự kiện máy, thông báo

Migration 013.

- **Số đo, vùng mô, kết quả AI.** Mỗi lần lưu ảnh hoặc sửa `marks`, hàm `record_image_results` chép phần đã đổi vào ba bảng trong cùng giao dịch. Giá trị không đổi thì không thêm dòng. Số đo từ tem chỉ lấy khi bác sĩ đã chấp nhận. Ảnh bệnh nhân gửi chỉ lấy kết quả AI. Thay đổi `marks` ở nơi mới thì phải gọi hàm này.
- Migration chép bản đang có của ảnh cũ, lấy thời điểm tải ảnh lên. Các lần sửa trước đó đã bị ghi đè nên không có lịch sử. Xóa số đo khỏi `marks` không tạo dòng mới.
- **Sự kiện máy.** `device_event` nhận nối, ngắt, mất tín hiệu, máy báo lỗi, cảnh báo, thông số. Giao thức hiện chưa gửi cảnh báo và thông số nên ứng dụng chưa ghi hai loại này.
- **Thông báo.** Bệnh nhân nhận khi có phác đồ mới hoặc thay đổi; bác sĩ phụ trách nhận khi có báo cáo mới, máy báo lỗi hoặc bản ghi chờ xem. Bản phác đồ chờ chỉ báo khi tới ngày áp dụng, máy chủ kiểm mỗi phút.
- Câu chữ không nêu tên hay nội dung lâm sàng vì có thể hiện trên màn hình khóa.
- Gửi đẩy mặc định tắt. Đặt `PUSH_URL=https://exp.host/--/api/v2/push/send` trong `.env` để bật, thêm `PUSH_ACCESS_TOKEN` nếu tài khoản Expo yêu cầu. Gửi lỗi mạng, 429 hoặc 5xx thì thử lại, tối đa 5 lần. `sent` nghĩa là Expo đã nhận, chưa chắc điện thoại đã hiện.

## Ngày hẹn tái khám

Cột `wound.revisit_date` (migration 014), trả ra là `revisitDate` (`yyyy-mm-dd` hoặc `null`) ở mọi chỗ có `revisitAt`.

- `PATCH /wounds/:id` nhận `revisitDate` kèm `revisit: true`. Không gửi ngày thì ngày hẹn cũ bị bỏ; `revisit: false` bỏ cả dấu và ngày.
- Trả 400 khi ngày trước hôm nay (giờ Việt Nam), không có thật, hoặc gửi mà không đặt dấu.
- Máy chủ chưa có migration 014 từ chối trường này, nên cập nhật máy chủ trước ứng dụng. Ứng dụng cũ vẫn đặt và bỏ dấu được.

## Giờ kết thúc phác đồ

Cột `treatment_plan.ended_at` (migration 015), trả ra là `endedAt`: lúc bác sĩ kết thúc phác đồ. Trống khi phác đồ còn mở, hết hạn, hoặc phiên bản bị thay. Ghi rồi thì không sửa được. Migration điền lại phác đồ đã kết thúc trước đó từ nhật ký `plan_end`. Ứng dụng dùng giờ này để biết vết đã tái khám chưa và ngày cuối của lịch.

## Đổi bảng

Thêm tệp SQL mới vào `db/migrations/` theo số thứ tự kế tiếp. Không sửa tệp đã chạy: lệnh migrate so mã băm và dừng nếu tệp cũ bị đổi.

## Tiền tố

Mọi API nằm dưới `/api/v1`, ví dụ `POST /api/v1/auth/login`. Trang `/docs` không có tiền tố. Các đường dẫn ghi bên dưới bỏ phần tiền tố.

## Hồ sơ máy chủ trên ứng dụng

Đăng nhập bằng tài khoản bác sĩ rồi bấm **Mở hồ sơ trên máy chủ**. Trang chủ, danh sách, chi tiết hồ sơ và vết thương khi đó đọc, ghi thẳng máy chủ (`src/lib/server/serverWorkspace.ts`).

- Dữ liệu trên máy giữ nguyên, không trộn và không tự chuyển lên máy chủ. Hồ sơ máy chủ không ghi xuống máy: đóng ứng dụng thì đăng nhập lại.
- Mở ứng dụng chỉ tải danh sách gọn. Bấm vào hồ sơ nào thì tải đủ hồ sơ đó; ứng dụng giữ 8 hồ sơ mở gần nhất. Lưu xong chỉ tải lại hồ sơ vừa sửa.
- Ảnh hiện bản thu nhỏ trước, mở ảnh mới tải ảnh gốc. Bản thu nhỏ tạo ở lần xem đầu, nằm trong `thumbs/` cạnh ảnh gốc, xóa đi thì tự tạo lại.
- Mất mạng thì chỉ xem được hồ sơ đã mở trong lần dùng này, không ghi được. Bấm lại cùng nội dung không tạo bản ghi thứ hai.
- Kết quả lưu và lỗi tải lại luôn hiện, kể cả khi ảnh đang tải nền hoặc nháp vừa sửa. Kết quả về sau khi đã đóng phiên bị bỏ; việc còn đợi của phiên đó không gửi nữa.
- Ảnh, phiếu đánh giá, phác đồ và thiết bị cũng đọc, ghi trên máy chủ: chụp bộ 5 ảnh kèm phiếu, sửa phiếu, gán nhãn chất lượng ảnh, cho bệnh nhân xem ảnh, tạo phác đồ và phiên bản mới, tạm dừng, chạy tiếp, kết thúc, giao và thu hồi máy, ghi đã khử khuẩn. Bác sĩ nay ghi được trạng thái khử khuẩn và sẵn sàng của máy (trước đó chỉ quản trị).
- Câu hỏi về người bệnh, vết thương, phiên và kết cục đọc, ghi bảng `clinical_form`. Mỗi lần lưu là một bản mới, bản cuối có hiệu lực. Máy khác đã lưu trước thì nhận mã 409.
- Phiếu nháp, phác đồ nháp và bộ ảnh đang chụp được gửi lên máy chủ ở nền (xem **Nháp**). Phần chưa gửi xong chỉ ở bộ nhớ: đăng xuất hoặc đóng ứng dụng là mất. Hồ sơ phải có trước khi chụp.
- Nhãn ảnh gán ở màn chính được ghi vào `marks` và thành phiên bản trong `image_label` ở cùng một giao dịch. Lý do tạm dừng phác đồ không hiện lại sau khi tải lại.
- Ảnh được tải toàn bộ về bộ nhớ, chỉ hợp với lượng dữ liệu thử.
- Chưa nối: loại ảnh, yêu cầu chụp lại, sửa diện tích tay, sửa đường viền ảnh đã lưu, hoãn và hủy phiên, xác nhận liền thương, đăng ký và chăm sóc máy, báo cáo của bệnh nhân, tệp độ sâu. Ứng dụng báo rõ và không ghi.
- Ứng dụng và máy chủ phải cập nhật cùng lúc (migration 010, bộ câu hỏi và danh mục tiêu chí đúng phiên bản).

### Nháp

Bảng `draft`, `draft_file` (migration 009), API `/drafts`, ứng dụng dùng `src/lib/capture/draftSync.ts`.

- Nháp không phải hồ sơ: không API nào khác đọc. Chỉ bác sĩ tạo nháp đọc được, và chỉ khi còn phụ trách hồ sơ. Tài khoản khác nhận 404 hoặc danh sách trống.
- `PUT /drafts/:kind/:id` gửi nội dung kèm mã lần lưu và các mã nó dựa vào. Máy khác đã sửa thì trả 409 `draft_conflict`, đã lưu thành hồ sơ hoặc đã bỏ thì 409 `draft_closed`. `overwrite` chỉ gửi khi bác sĩ chọn giữ bản của máy mình.
- Ảnh gửi từng tệp qua `POST /drafts/capture/:id/files/:key`. `missing` rỗng nghĩa là máy chủ có đủ.
- Lưu phiếu, bộ ảnh, phác đồ mới gửi kèm `draft`: nháp đóng trong cùng giao dịch. Lưu lỗi thì nháp còn nguyên.
- Đóng nháp thì xóa nội dung và tệp, chỉ giữ mã. Tệp nằm ở thư mục con `drafts/` của `STORAGE_DIR`; tệp mồ côi được dọn lúc khởi động và mỗi giờ.
- Chạy migration 009 trước khi chạy máy chủ mới. Ứng dụng mới gặp máy chủ cũ thì nháp chỉ ở bộ nhớ (`sessionOnly`). Ứng dụng cũ vẫn chạy với máy chủ mới.

## Bệnh nhân trên hồ sơ máy chủ

Đăng nhập tài khoản bệnh nhân rồi bấm **Mở hồ sơ trên máy chủ**. Trang chủ, Lịch điều trị, Thiết bị, nạp phác đồ xuống máy và theo dõi phiên dùng hồ sơ máy chủ (`src/lib/server/serverPatient.ts`). Ảnh, phiếu và lịch sử hồ sơ chưa nối.

- Ngay trước khi nạp, ứng dụng tải lại phác đồ. Không tải được thì không nạp.
- Lần nạp, phiên và báo cáo ghi vào hàng đợi trên điện thoại rồi mới gửi. Mất mạng thì gửi ở lần tải sau.
- Phiên "chưa đủ dữ liệu" được bổ sung một lần khi máy báo kết thúc (migration 011).
- Phiên từ máy giả lập mang `source = simulated`.
- Máy chủ ghi thông báo khi có phác đồ mới hoặc thay đổi, nhưng ứng dụng chưa hiện. Bệnh nhân vẫn thấy phác đồ mới khi mở ứng dụng hoặc tải lại.
- Nối máy, ngắt máy, mất tín hiệu và máy báo lỗi được gửi thành sự kiện máy, theo hàng đợi riêng: gửi lỗi không chặn phiên và báo cáo.
- Gia hạn đổi ngày kết thúc và ghi vào `extensions`, bệnh nhân phải xác nhận lại. Xóa chỉ được khi chưa nạp xuống máy và chưa có phiên, dòng vẫn còn trong cơ sở dữ liệu với trạng thái `deleted`.

## Thử phác đồ và phiên trên ứng dụng

Màn **Tài khoản > Máy chủ (bản thử)** của bản đầy đủ. Bác sĩ (`bacsi1`): mở **Theo dõi điều trị** ở một hồ sơ, xem phác đồ, giao máy, xem phiên và báo cáo. Kê phác đồ ở hồ sơ máy chủ, vì cần ảnh hôm nay và câu trả lời trước khi kê. Bệnh nhân (`bn001`): đọc phác đồ, ghi phiên mô phỏng, gửi báo cáo. Mất mạng thì phiên và báo cáo nằm chờ trên máy, bấm **Đồng bộ** khi có mạng.

## Dữ liệu nghiên cứu

- Đồng ý: mỗi lần đổi là một dòng mới, dòng mới nhất đang áp dụng. Phiếu giấy có ngày ký không sau lần rút gần nhất bị từ chối.
- Nhãn: mỗi lần sửa gửi đủ nội dung và `baseVersion`, tạo phiên bản mới. Nội dung không đổi thì không tạo phiên bản.
- `PATCH /images/:id/marks` đổi nhãn thì phải kèm `annotation` (kiểu `CreateAnnotation`) trùng với `marks.label`. Thiếu thì trả 400: ứng dụng bản cũ cần cập nhật. Đổi trường khác thì không cần `annotation`.
- Máy chủ không suy ra xác nhận từ `marks`. `GET /patients/mine` trả `research` theo từng ảnh: phiên bản, đã xác nhận, chất lượng và lý do chưa đủ điều kiện (`blockers`).
- Lý do: `excluded`, `invalid_source`, `supporting`, `frame_partial`, `no_consent`, `quality_fail`, `awaiting_label`, `label_unsynced` (nhãn trên ảnh khác phiên bản mới nhất, hoặc nhãn cũ ghi đã xác nhận mà không có bản xác nhận). `GET /datasets/eligibility` đếm theo lý do, thêm `no_file`.
- Đối soát nhãn cũ: xem số `label_unsynced`. Không tự chuyển. Bác sĩ mở ảnh, kiểm tra và bấm xác nhận lại thì mới có phiên bản đã xác nhận.
- `POST /datasets` đóng băng mọi ảnh đang đủ điều kiện cùng phiên bản nhãn: nhãn mới nhất đã xác nhận, chất lượng Đạt, ảnh không bị loại, bệnh nhân còn đồng ý. Ảnh mô phỏng không có tệp nên không vào bộ.
- Mỗi lần xuất xét lại đồng ý: người đã rút thì ảnh bị bỏ khỏi tệp mới. Tệp đã tải về trước đó không thu hồi được; bảng `dataset_export` ghi ảnh nào đã ra ngoài.
- Tệp ZIP cùng cấu trúc với gói xuất từ ứng dụng: `images/`, `labels.csv`, `labels.json`, `patients.csv`, `wounds.csv`, `plans.csv`, `sessions.csv`, `reports.csv` (báo cáo triệu chứng, không có lời kể tự do), các bảng mã `*-codes.json`, `README.txt`, `SHA256SUMS.txt` và từ điển `datapackage.json`. Nghĩa từng cột: [docs/tu-dien-du-lieu.md](../docs/tu-dien-du-lieu.md).
- Nhãn lấy đúng phiên bản đã đóng băng. Số đo, vùng mô, phiếu, câu hỏi lâm sàng, phác đồ và phiên lấy tại lúc xuất, nên hai lần xuất cùng một bộ có thể khác nhau ở phần này.
- Gói dùng mã người bệnh riêng của bộ và số thứ tự ảnh. Không có họ tên, mã hồ sơ, mã trong cơ sở dữ liệu, ngày thật hay ghi chú tự do. Ảnh đã gỡ siêu dữ liệu, nhưng khuôn mặt hoặc chữ nằm trong ảnh thì không tự che.
- Bên nhận kiểm gói: `sha256sum -c SHA256SUMS.txt`, rồi `frictionless validate datapackage.json` (cài bằng `pip install "frictionless[json]"`).

## Sao lưu và khôi phục

```bash
docker compose --profile backup run --rm backup        # sao lưu ngay, tạo thư mục backups/<ngày-giờ>
docker compose --profile schedule up -d backup-daily   # tự sao lưu hằng ngày
```

- **Khóa:** bản sao lưu mã hóa bằng `BACKUP_KEY` trong `.env`. Chép khóa ra nơi khác ngoài máy chủ: mất khóa thì không mở được bản nào. Máy đã có `.env` từ trước thì chạy lại `make-env` để thêm khóa.
- **Tự kiểm:** mỗi lần sao lưu đều thử khôi phục vào cơ sở dữ liệu tạm rồi so mã SHA-256 của từng ảnh. Không đạt thì bản đó bị bỏ và màn quản trị hiện cảnh báo. Quá hạn chưa có bản mới cũng cảnh báo. Chưa gửi tin nhắn hay email.
- **Đặt trong `.env` khi cần:** `BACKUP_AT` (giờ chạy, mặc định 02:00), `BACKUP_KEEP_DAYS` (số ngày giữ, mặc định 14), `BACKUP_DIR` (thư mục lưu, ví dụ ổ cứng ngoài hoặc ổ mạng đã gắn).
- **Bản thứ hai:** phải chép thư mục sao lưu sang máy khác. Bản nằm cùng ổ với dữ liệu sẽ mất cùng ổ đó.

Khôi phục thay toàn bộ dữ liệu đang có, nên sao lưu bản hiện tại trước:

```bash
docker compose stop api
BACKUP=<ngày-giờ> docker compose run --rm restore
docker compose run --rm setup
docker compose --profile erase run --rm erase --replay
docker compose start api
```

Trên PowerShell, đặt `$env:BACKUP = "<ngày-giờ>"` trước rồi chạy lệnh `restore`.

- Sai khóa hoặc tệp hỏng thì lệnh dừng trước khi đụng tới dữ liệu. Bản cũ chưa mã hóa vẫn khôi phục được.
- `setup` tạo lại bảng và quyền còn thiếu khi bản sao lưu cũ hơn mã đang chạy. `erase --replay` xóa lại các hồ sơ đã xóa theo yêu cầu sau lúc sao lưu.
- Đồng ý bị rút sau lúc sao lưu sẽ mất khi khôi phục. Ghi lại các lần rút đó trước khi xuất dữ liệu.

## Xóa dữ liệu theo yêu cầu của bệnh nhân

Chỉ chạy trên máy chủ, không có trong ứng dụng, không hoàn tác được. Người chịu trách nhiệm pháp lý phải duyệt trước: hồ sơ bệnh án có thời hạn lưu giữ riêng.

```bash
docker compose --profile erase run --rm erase BN001                                          # xem sẽ xóa gì
docker compose --profile erase run --rm erase BN001 --reason "Đơn số 12" --confirm BN001     # xóa
```

- Xóa ảnh, vết thương, phiếu, phác đồ, phiên, báo cáo, nháp và tài khoản đăng nhập. Giữ một dòng chỉ còn mã hồ sơ, để nhật ký còn chỗ trỏ tới.
- Lần xóa được ghi vào nhật ký và `da-xoa.jsonl` trong thư mục sao lưu. Chép tệp này cùng các bản sao lưu.
- Các bản sao lưu cũ vẫn còn dữ liệu đó tới khi hết `BACKUP_KEEP_DAYS`. Bộ dữ liệu đã tải về trước đó không thu hồi được.

## Phác đồ, phiên, báo cáo, đồng bộ

Danh sách và định dạng yêu cầu xem ở `/docs` khi chạy phát triển.

- Phác đồ: `POST /plans` tạo phiên bản mới. Sửa phác đồ đang mở phải gửi `planKey` và `baseVersion`; gốc đã cũ thì trả 409.
  - Mọi phiên bản phải có câu trả lời trước khi kê (`extra.checks`), hoặc `extra.checksFrom` khi liều và lịch không đổi. Phiên bản 1 cần thêm `extra.basisImageId`: ảnh của chính vết đó, chụp hôm nay, chất lượng Đạt.
  - Gia hạn và chạy lại cũng kiểm thông số. Phác đồ cũ thiếu thông số vẫn tạm dừng, kết thúc được.
- Phiên: không trùng theo (`deviceId`, `deviceSessionId`). Bệnh nhân phải đang giữ máy lúc phiên bắt đầu.
- Đồng bộ: `POST /sync/push` nhận `changes: [{ changeId, type, data }]`, `type` là `plan.create`, `plan.ack`, `session.create`, `session.note`, `report.create`, `link.create`, `event.create`. Gửi lại giữ nguyên `changeId`. `GET /sync/pull?since=` trả thay đổi có `seq` lớn hơn, lần sau dùng `next`. Đổi bác sĩ phụ trách thì máy chủ phát lại dữ liệu của hồ sơ đó với `seq` mới.
- Mỗi kết quả bị từ chối của `/sync/push` có `reason` (`invalid`, `bad_time`, `not_holder`, `forbidden`, `not_found`, `conflict`, `unsupported_type`), `held` và `retry`. `held: true`: máy chủ đã giữ bản gốc, điện thoại được phép xóa. `held: false`: điện thoại giữ lại và gửi lại sau. Loại máy chủ chưa biết chỉ làm hỏng bản ghi đó, không hỏng cả lượt.
- **Bản ghi giữ lại.** Bản ghi của bệnh nhân bị từ chối nằm ở `held_change`, trừ `plan.ack`. Chưa tính vào hồ sơ, tiến độ hay gói nghiên cứu. Bác sĩ phụ trách thấy ở `heldChanges` của hồ sơ. `PATCH /sync/held/:id` nhận `{ action: 'accept' | 'dismiss', note }`: nhận được khi lý do là `not_holder`, nội dung sai thì vẫn bị kiểm và trả lỗi; bỏ phải có lý do. Sự kiện máy bị từ chối cũng được giữ nhưng không đưa cho bác sĩ.
- Báo cáo có `occurredAt` (lúc xảy ra) và `recordedAt` (lúc bấm lưu) theo điện thoại, `createdAt` là lúc máy chủ nhận. Header `X-Client-Time` cho `clockSkewSec`: giờ điện thoại trừ giờ máy chủ. Báo cáo không bao giờ bị từ chối vì giờ lạ; ứng dụng đánh dấu cho bác sĩ. Báo cáo cũ để trống, không suy ra.
- **Báo phác đồ sai vết.** Bệnh nhân gửi báo cáo `kind: 'wrong_wound'` kèm `planId`. Vết lấy theo phác đồ. Nhận cả khi phác đồ vừa kết thúc, vì báo cáo có thể tới muộn.
  - Khi còn báo cáo chưa trả lời, `POST /plans/ack` trả 409 cho mọi phiên bản của phác đồ đó và ứng dụng không cho nạp máy. Trạng thái phác đồ không tự đổi.
  - Bác sĩ phụ trách trả lời bằng `PATCH /reports/:id` với `{ handled: true, outcome }`. `plan_wrong` kết thúc phác đồ, `plan_correct` cho bệnh nhân xác nhận tiếp. Thiếu `outcome` thì trả 400. Một câu trả lời áp dụng cho mọi báo cáo còn mở của phác đồ. Bệnh nhân nhận thông báo `report_answered`.
  - Phiên và lần nạp đã xảy ra vẫn được ghi. Máy đã nạp từ trước không dừng từ xa được.
- Yêu cầu bị từ chối vì ngoài quyền được ghi vào nhật ký, quản trị xem ở `GET /audit`.
- **Cập nhật lên migration 016.** Cập nhật máy chủ trước ứng dụng: máy chủ cũ từ chối báo cáo có `occurredAt`. Trước khi cập nhật, chạy `node db/list-invalid-plans.mjs` (hoặc `docker compose run --rm --no-deps api node db/list-invalid-plans.mjs`) để biết phác đồ đang mở nào thiếu thông số. Ứng dụng cũ vẫn gửi được phiên và báo cáo; bản ghi bị từ chối thì ứng dụng cũ xóa khỏi điện thoại, nhưng máy chủ mới đã giữ.
- **Cập nhật lên migration 017.** Cập nhật máy chủ trước ứng dụng. Ứng dụng mới gửi `wrong_wound` tới máy chủ ở migration 016 thì bản ghi vào `held_change`, chưa chặn được phác đồ. Ứng dụng cũ không đánh dấu xử lý được báo cáo này và nhận câu báo cập nhật.
- **Cập nhật lên migration 018.** Thêm cột `body_region`, `body_site`, `body_side`, `body_surface`, `body_digit` cho bảng `wound`, tự tính từ `location_code`. Cập nhật máy chủ trước ứng dụng: ứng dụng mới gửi mã vị trí mới (ví dụ mấu chuyển lớn) mà máy chủ cũ không biết thì bị từ chối. Vết ghi trước đó để trống mặt và số ngón.

Chưa có: hoãn và hủy phiên dự kiến; ngưỡng lâm sàng của liều và số ngày; đồng bộ ảnh và phiếu; `GET /doctor/overview`.
