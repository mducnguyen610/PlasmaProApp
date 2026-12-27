# Plasma Pro: bản demo vai trò bác sĩ phục vụ trao đổi với Đại học Y Hà Nội

Ngày: 01/12/2026. Nhánh: `feat/doctor-discussion-demo`. Phiên bản danh mục: `dhyhn-demo-2026-12-01`.

> Mọi danh mục trong tài liệu này là **danh mục đề xuất để trao đổi, chưa được bệnh viện phê duyệt**. Không trình bày chúng như tiêu chuẩn của bệnh viện hay của Đại học Y Hà Nội.

## 1. Mục tiêu

1. Cho nhóm bác sĩ Đại học Y Hà Nội xem một quy trình chụp, kiểm chứng và đánh giá vết thương chạy được, có dữ liệu thật trong ứng dụng (dữ liệu mô phỏng cục bộ, không có backend).
2. Thống nhất hai luồng làm việc: vết thương mới (luồng A) và theo dõi vết thương cũ (luồng B), dùng chung một quy trình xử lý ảnh.
3. Bắt buộc điều kiện chụp: không còn đường nào chụp khi chưa đạt điều kiện. Chức năng "Vẫn chụp" cũ đã bị xóa khỏi mã, không chỉ ẩn nút.
4. Thu thập dữ liệu theo mã hồ sơ (BN-xxx), không thu thập họ tên, ngày sinh, điện thoại cho hồ sơ mới.
5. Đánh giá bằng danh mục mã cố định, không có ô chữ tự do trong biểu mẫu đánh giá và phân loại vết thương, để dữ liệu dùng được cho huấn luyện lại mô-đun nhận diện.
6. Đưa ra danh sách câu hỏi cần Đại học Y Hà Nội xác nhận (mục 11).

## 2. Cấu trúc Trang chủ bác sĩ

```
+--------------------------------------+
| Plasma Pro                  [chuông] [⋮] |   ⋮ = Thiết bị, Cài đặt
| Xin chào, bác sĩ ...                 |
| [        Chụp ảnh mới         ]      |   nút chính, mở màn chọn luồng A/B
| [Hồ sơ bệnh nhân] [Hình ảnh ]        |
| [Đánh giá       ] [Dữ liệu  ]        |
+--------------------------------------+
Thanh dưới: Hồ sơ | Hình ảnh | Đánh giá | Dữ liệu
```

| Mục | Màn | Nội dung |
|---|---|---|
| Chụp ảnh mới | `/new-capture` | Chọn "Vết thương mới" (luồng A) hoặc "Theo dõi vết thương cũ" (luồng B) |
| Hồ sơ bệnh nhân | `/doctor/patients` | Danh sách hồ sơ, nút "Tạo hồ sơ theo mã" |
| Hình ảnh | `/doctor/images` | Mọi ảnh: thời điểm, mã bệnh nhân, mã vết, nguồn ảnh, nhận diện, diện tích AI/AR, diện tích tham chiếu, kiểm chứng; lọc theo mã, thời gian, trạng thái kiểm chứng |
| Đánh giá | `/doctor/evaluations` | Lịch sử đánh giá có nhãn, mở chi tiết `/evaluations/[id]`, lối "Đánh giá mới" cho vết có sẵn |
| Dữ liệu | `/doctor/dataset` | 6 số liệu (tổng ảnh, ảnh có tham chiếu, ảnh có đánh giá, chưa đủ, bị loại, đủ điều kiện), lọc; không có nút xuất |

Thiết bị và Cài đặt vẫn mở được qua menu ⋮; chức năng không đổi.

## 3. Sơ đồ luồng A: vết thương mới

```mermaid
flowchart LR
  A1[1 Chụp<br/>cổng điều kiện] --> A2[2 Kết quả<br/>phân tích]
  A2 --> A3[3 Kiểm chứng]
  A3 --> A4[4 Đánh giá<br/>+ vị trí]
  A4 --> A5[5 Bệnh nhân<br/>chọn hoặc tạo BN-xxx]
  A5 --> A6[6 Vết thương<br/>VTxx + nguyên nhân]
  A6 --> A7[7 Xem lại và Lưu]
  A7 -->|một lần ghi| DB[(Hồ sơ → Vết → Ảnh → Đánh giá)]
```

- Ảnh chỉ nằm trong bộ nhớ cho đến bước 7. Hồ sơ mới, vết thương mới, ảnh và đánh giá được ghi trong **một lần ghi** (`applyCaptureRecord`), nên hủy giữa chừng không để lại bản ghi rời.
- Bấm Lưu lặp với cùng lần chụp không tạo bản ghi trùng (khóa theo `captureId`).
- Rời màn khi chưa lưu thì ứng dụng hỏi; tệp ảnh tạm bị xóa.

## 4. Sơ đồ luồng B: theo dõi vết thương cũ

```mermaid
flowchart LR
  B1[1 Bệnh nhân<br/>tìm theo mã] --> B2[2 Vết thương<br/>chọn woundId]
  B2 --> B3[3 Chụp<br/>cùng cổng]
  B3 --> B4[4 Kết quả]
  B4 --> B5[5 Kiểm chứng]
  B5 --> B6[6 Đánh giá<br/>vị trí lấy từ hồ sơ]
  B6 --> B7[7 Xem lại và Lưu]
  B7 -->|giữ woundId| DB[(imageId mới + đánh giá mới<br/>trong vết cũ)]
```

- Thẻ vết thương ở bước 2 hiện mã, vị trí, nguyên nhân, ngày bắt đầu, ảnh gần nhất, diện tích gần nhất, đánh giá gần nhất.
- Bước 6 không hỏi lại vị trí và nguyên nhân. Nếu bác sĩ thấy vị trí trên hồ sơ có vẻ sai, ứng dụng chỉ cảnh báo kiểm tra hồ sơ, không đổi vị trí hay mã vết thương trong luồng chụp. Sửa nguyên nhân làm ở màn riêng `/wound-cause/[id]`, có lưu lịch sử.
- Có thẻ "Đánh giá trước" để so sánh.

## 5. Điều kiện camera

Cổng điều kiện nằm ở `src/lib/capture/gate.ts`. Nút "Chụp ảnh" chỉ mở khi mọi điều kiện bắt buộc là **đạt** (giá trị chưa xác định cũng chặn). Lúc bấm, cổng được kiểm lại; khóa nút giữ đến khi chụp xong, nên bấm liên tiếp chỉ chụp một lần. Kho dữ liệu kiểm lại bản ghi cổng của mọi ảnh do bác sĩ lưu, nên đường thực thi khác cũng không lưu được ảnh chưa đạt.

| Hồ sơ chụp | Điều kiện bắt buộc | Ngưỡng hiện có trong mã |
|---|---|---|
| Camera thường (`standard_live`) | Camera sẵn sàng; Vết thương được khoanh vùng (tín hiệu không cũ hơn giới hạn); Độ sáng | Độ sáng trung bình vùng vết < 55 hoặc tỷ lệ điểm chói > 12% là không đạt |
| Camera AR (`ar_live`) | Camera; Theo dõi AR ổn định; Vết thương; Độ sáng; Khoảng cách | Ánh sáng môi trường AR < 350 hoặc cường độ điểm ảnh < 0,18 là thiếu sáng; khoảng cách 20 đến 60 cm. Góc chụp (cos ≥ 0,8, khoảng 37°) chỉ chặn khi đo được và sai |
| Ảnh từ thư viện (`gallery_static`) | Đọc được ảnh; Vết thương; Độ sáng; Độ nét | Dùng cùng bộ phân tích chất lượng ảnh tĩnh của mô-đun hiện có |

- Ảnh thư viện có nhãn nguồn riêng "Ảnh từ thư viện (kiểm tra ảnh tĩnh)", không bao giờ mang nhãn "chụp trực tiếp".
- Khi không đạt, màn hiện lý do và cách chỉnh (ví dụ "Vết thương quá tối. Chiếu thêm đèn vào vết thương.").
- Các ngưỡng trên là ngưỡng kỹ thuật của bản thử nghiệm, chưa được hiệu chỉnh trên dữ liệu lâm sàng.

## 6. Kiểm chứng

Sau bước Kết quả, bác sĩ kiểm chứng kết quả nhận diện:

| Mã | Nhãn | Khi nào |
|---|---|---|
| `match` | Phù hợp | Có vùng khoanh, bác sĩ thấy đúng |
| `mismatch` | Không phù hợp | Có vùng khoanh, bác sĩ thấy sai |
| `no_result` | Không có kết quả để kiểm chứng | Bắt buộc khi mô-đun không khoanh được |

- Diện tích tham chiếu là tùy chọn, ô trống khi mở (không chép số AI sang). Nếu nhập thì phải > 0 và phải chọn phương pháp đo.
- Số AI/AR (`automaticMeasurement`) và số tham chiếu của bác sĩ (`manualReference`) được lưu riêng; số tham chiếu không ghi đè số AI. Thiếu giá trị là `null`, không thành 0.
- Bản web và camera thường không có AR, nên "Diện tích AI/AR" hiện "Không có". Ứng dụng không tạo số diện tích giả.

## 7. Danh mục vị trí (đề xuất)

Vị trí = Vùng cơ thể + Vị trí cụ thể + Bên. Hiển thị dạng "Chi dưới · Gót chân · Phải".

| Vùng | Vị trí cụ thể |
|---|---|
| Đầu và cổ | Đầu, Mặt, Cổ |
| Thân mình | Ngực, Bụng, Lưng, Mông, Vùng cùng cụt |
| Chi trên | Vai, Cánh tay, Khuỷu tay, Cẳng tay, Cổ tay, Bàn tay, Ngón tay |
| Chi dưới | Đùi, Đầu gối, Cẳng chân, Mắt cá, Gót chân, Bàn chân, Ngón chân |
| Khác | Vị trí khác, Chưa xác định |

Bên: Trái, Phải, Đường giữa, Không áp dụng. Tổng 5 vùng, 24 vị trí cụ thể.

## 8. Danh mục nguyên nhân (đề xuất)

| Nhóm | Phân loại chi tiết |
|---|---|
| Chấn thương | Va đập, Trầy xước, Vết cắt, Vết đâm xuyên, Chấn thương khác |
| Phẫu thuật hoặc thủ thuật | Vết mổ, Sau thủ thuật, Vết mổ chậm liền |
| Tì đè | Áp lực kéo dài, Áp lực kết hợp lực trượt, Chưa xác định cơ chế |
| Liên quan đái tháo đường | Loét bàn chân liên quan đái tháo đường, Chưa phân loại chi tiết |
| Bệnh lý mạch máu | Suy tĩnh mạch, Thiếu máu động mạch, Phối hợp động mạch và tĩnh mạch |
| Bỏng | Bỏng nhiệt, Bỏng hóa chất, Bỏng điện |
| Nguyên nhân khác | Viêm mạch, Liên quan khối u, Nguyên nhân khác |
| Chưa xác định | (không có phân loại chi tiết) |

Trạng thái xác nhận nguyên nhân: Đã xác định, Nghi ngờ, Chưa đủ thông tin. Mỗi lần sửa nguyên nhân được lưu vào lịch sử (`causeHistory`); đánh giá cũ giữ nguyên ảnh chụp nguyên nhân tại thời điểm đánh giá (`snapshot`). Danh sách đầy đủ ở `src/lib/clinicalCatalog.ts`.

## 9. Danh mục nhãn đánh giá (đề xuất)

| Trường | Kiểu | Giá trị |
|---|---|---|
| Mức độ | một lựa chọn | Nhẹ, Trung bình, Nặng, Chưa phân loại |
| Mô nền vết thương | nhiều lựa chọn | Mô hạt, Biểu mô mới, Giả mạc, Mô hoại tử, Không xác định (loại trừ) |
| Dịch tiết | một lựa chọn | Không có, Ít, Vừa, Nhiều, Chưa đánh giá |
| Dấu hiệu nghi nhiễm trùng | nhiều lựa chọn | Đỏ, Sưng, Tăng nhiệt, Đau tăng, Dịch mủ, Không ghi nhận (loại trừ), Chưa đánh giá (loại trừ) |
| Bờ và da quanh vết thương | nhiều lựa chọn | Bình thường (loại trừ), Đỏ, Ẩm ướt/mềm nhũn, Tổn thương da, Không xác định (loại trừ) |
| Đau | một lựa chọn | 0 đến 10, Không đánh giá được |
| Tiến triển | một lựa chọn | Cải thiện, Ít thay đổi, Diễn biến bất lợi, Chưa đủ thông tin (bắt buộc khi chưa có đánh giá trước) |
| Theo dõi tiếp theo | một lựa chọn | Tiếp tục theo dõi, Cần tái đánh giá sớm, Cần khám trực tiếp, Cần hội chẩn, Chưa xác định |
| Nguồn thông tin triệu chứng | một lựa chọn | Bác sĩ thăm khám, Bệnh nhân báo qua ứng dụng, Người hỗ trợ cung cấp, Không xác định |
| Ngày tái đánh giá | chọn nhanh | Sau 3, 7, 14, 28 ngày, hoặc Chưa xác định; không nhận ngày trong quá khứ |
| Hiển thị cho bệnh nhân | Có/Không | |

- Nhãn loại trừ: chọn nhãn loại trừ thì bỏ các nhãn khác trong cùng trường; kho dữ liệu cũng từ chối bản ghi mâu thuẫn.
- Không có ô chữ tự do trong biểu mẫu đánh giá và phân loại vết thương (đã kiểm thử tự động: 0 ô nhập).
- Mỗi đánh giá lưu `catalogVersion` để sau này đổi danh mục vẫn biết bản ghi theo phiên bản nào.

## 10. Cấu trúc hồ sơ theo mã

```
Patient (BN-xxx, identity = 'code_only', researchConsent)
 └─ Wound (VTxx, locationCode, cause, causeHistory[])
     └─ WoundImage (imageId, imageSource, takenAt, gate, detection,
                    automaticMeasurement, manualReference, verification)
         └─ Evaluation (labels{...catalogVersion}, patientId, capturedAt,
                        evaluatedAt, snapshot{location, cause, verification})
```

- Mã hồ sơ tự sinh BN-xxx = số lớn nhất hiện có + 1, không trùng mã cũ.
- Hồ sơ mới không có trường họ tên, năm sinh, giới, điện thoại. Không dùng thông tin định danh giả để điền trường bắt buộc.
- Hồ sơ cũ có họ tên vẫn giữ nguyên, không bị xóa tự động; ứng dụng chỉ hiện "Thông tin định danh: Không thu thập (hồ sơ theo mã)" cho hồ sơ mới.
- Đánh giá cũ (trước danh mục, chữ tự do) vẫn đọc được, ghi rõ không ánh xạ sang nhãn mới.
- Trạng thái dữ liệu cho huấn luyện: bị loại, chưa có đánh giá, chưa đủ, thiếu đồng ý, đủ điều kiện (`dataStatus` trong `src/lib/captureRecord.ts`).

## 11. Các mục cần Đại học Y Hà Nội xác nhận

1. Danh mục vị trí (mục 7): đủ chưa, có cần chia nhỏ (ví dụ mặt trước, mặt sau, mu bàn chân, gan bàn chân) không.
2. Danh mục nguyên nhân và trạng thái xác nhận (mục 8).
3. Danh mục nhãn đánh giá (mục 9), đặc biệt: thang mức độ Nhẹ/Trung bình/Nặng có dùng được không hay cần thang chuẩn khác; danh sách mô nền; dấu hiệu nghi nhiễm trùng.
4. Ngưỡng điều kiện chụp (mục 5): khoảng cách 20 đến 60 cm, độ sáng, góc chụp.
5. Phương pháp đo diện tích tham chiếu nào được chấp nhận cho dữ liệu huấn luyện.
6. Có cho dùng ảnh từ thư viện cho dữ liệu huấn luyện không, hay chỉ ảnh chụp trực tiếp.
7. Hồ sơ theo mã: ai giữ bảng đối chiếu mã với danh tính bệnh nhân (ngoài ứng dụng), và quy trình đồng ý dùng dữ liệu.
8. Mốc tái đánh giá (3, 7, 14, 28 ngày) có phù hợp không.
9. Điều kiện để một ảnh được coi là "đủ điều kiện" vào tập dữ liệu, và ai duyệt.
10. Quy trình xuất dữ liệu (hiện chưa mở rộng quyền xuất).

## 12. Đã triển khai

- Trang chủ bác sĩ mới (Chụp ảnh mới + 4 mục) và thanh dưới 4 mục.
- Màn chọn luồng; luồng A 7 bước, luồng B 7 bước dùng chung bước camera (`CaptureCamera`) và thanh tiến trình.
- Cổng điều kiện chụp cho camera thường, AR, ảnh thư viện; kiểm lại lúc bấm; kho kiểm lại bản ghi cổng. Đã xóa chức năng "Vẫn chụp (bỏ qua kiểm tra)" và mọi tham số bỏ qua (kiểm thử GATE-10 quét mã nguồn).
- Kiểm chứng kết quả, diện tích tham chiếu tách khỏi số AI.
- Danh mục mã cố định (vị trí, nguyên nhân, nhãn) và biểu mẫu chỉ có lựa chọn.
- Hồ sơ theo mã BN-xxx, tạo ở luồng A hoặc ở màn Hồ sơ.
- Lưu một lần ghi, chống lưu trùng, kiểm quyền (chỉ bác sĩ phụ trách, hồ sơ chưa lưu trữ).
- Màn Hình ảnh, Đánh giá (danh sách và chi tiết), Dữ liệu (số liệu và lọc), sửa nguyên nhân có lịch sử, chi tiết ảnh có thẻ kiểm chứng.
- Vai trò bệnh nhân và quản trị: chỉ sửa phần hiển thị để đọc được hồ sơ không có họ tên; chức năng giữ nguyên.

## 13. Chưa triển khai hoặc chưa kiểm chứng

- **Chưa thử camera thật và AR trên điện thoại thật.** Kiểm thử tự động chạy trên bản web với camera giả (video dựng sẵn). Bản web không có AR.
- Mô-đun nhận diện hiện là bộ dò màu thử nghiệm (`color_lab_otsu_v1`), chưa phải mô hình đã huấn luyện; độ tin cậy và ngưỡng chưa hiệu chỉnh lâm sàng.
- Không có backend, không đồng bộ giữa hai máy; dữ liệu nằm trong bộ nhớ cục bộ của ứng dụng.
- Không mở rộng quyền xuất; màn Dữ liệu của bác sĩ không có nút xuất.
- Danh mục chưa được bệnh viện phê duyệt.
- Một số kịch bản kiểm thử cũ hỏng do thay đổi có chủ đích (mục 14).
- Rời màn bằng nút lùi trình duyệt trên bản web dùng hộp hỏi của trình duyệt; trên điện thoại dùng hộp hỏi của ứng dụng (chưa thử trên máy thật).

## 14. Kết quả kiểm thử

Chạy ngày 01/12/2026 trên nhánh `feat/doctor-discussion-demo`.

| Kiểm thử | Kết quả |
|---|---|
| `npx tsc --noEmit` | đạt, 0 lỗi |
| `npm run lint` | đạt, 0 lỗi |
| `npm test` (gồm 3 bộ mới: danh mục 11/11, cổng chụp 10/10, bản ghi 15/15, và các bộ cũ) | đạt |
| `scripts/kiem-thu-demo-dhyhn.cjs` (luồng A 12 ca, luồng B 12 ca, chung 12 ca, 3 ca lỗi JS) | 39/39 đạt |
| `kiem-thu-tb-6` (quản trị) | 21/21 đạt |
| `kiem-thu-gd-b-cn4` (thiết bị) | 21/21 đạt |
| `kiem-thu-benh-nhan-giao-dien` | 34/35; lỗi GD-32 do thanh dưới bác sĩ đổi có chủ đích |
| `kiem-thu-logic-chot` | 24/25; lỗi LC-01 do Trang chủ bác sĩ đổi có chủ đích |
| `kiem-thu-giao-dien-bac-si` | dừng ở ca đầu vì không còn ô Trang chủ cũ (thay đổi có chủ đích) |

Các kịch bản cũ khác giả định giao diện bác sĩ cũ (ô Trang chủ, màn Dữ liệu, ô chữ tự do trong đánh giá, ô họ tên khi tạo hồ sơ, chế độ "Bệnh nhân mới" ở màn chụp) cũng sẽ hỏng vì cùng lý do và cần viết lại nếu giữ.

## 15. Hướng dẫn chạy và demo

```bash
npm install
npx expo start            # chạy trên điện thoại bằng bản cài phát triển (cần cho AR)
# hoặc bản web:
npx expo export -p web --output-dir dist-web --clear
npx serve dist-web        # hay máy chủ tĩnh bất kỳ, có chuyển hướng về index.html
```

Tài khoản demo (mật khẩu `Demo@123`): `bacsi`, `bacsi2`, `benhnhan`, `quantri`.

Kiểm thử e2e (cần Playwright Chromium và thư mục media có `wound.y4m`, `dark.y4m`, `wound.jpg`, `gray.jpg`):

```bash
node scripts/kiem-thu-demo-dhyhn.cjs http://localhost:<cổng> <thư mục kết quả> <thư mục media>
```

Trình tự demo đề xuất (khoảng 8 phút):

1. Đăng nhập `bacsi`, giới thiệu Trang chủ.
2. Chụp ảnh mới → Vết thương mới. Hướng camera vào chỗ tối để thấy nút bị khóa và lý do; sau đó đủ sáng, chụp.
3. Kết quả → Kiểm chứng (Phù hợp, nhập diện tích tham chiếu và phương pháp) → Đánh giá (chỉ ra nhãn loại trừ, không có ô chữ) → Tạo hồ sơ BN-xxx → Vết thương VT01 với nguyên nhân → Lưu.
4. Chụp ảnh mới → Theo dõi vết thương cũ: tìm BN001, chọn VT01, chụp, kiểm chứng, đánh giá với thẻ đánh giá trước, lưu vào vết cũ.
5. Mở Hình ảnh, Đánh giá, Dữ liệu để thấy bản ghi vừa tạo và số liệu.
6. Thử Chọn ảnh có sẵn với ảnh không có vết thương để thấy bị từ chối.
