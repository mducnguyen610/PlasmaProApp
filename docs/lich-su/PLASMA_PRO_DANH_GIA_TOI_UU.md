# Tối ưu giao diện và sửa đồng bộ phiếu đánh giá 6 bước

14/12/2026. Nhánh `fix/wound-assessment-ux-and-sync` từ master `34de1bc` (sau PR 95). Phạm vi chỉ gồm chức năng đánh giá vết thương. Những phần sau giữ nguyên:

- danh mục 25 tiêu chí mặc định;
- phân quyền bác sĩ và quản trị viên;
- phiếu cũ (revPWAT, mẫu khoa);
- ảnh gốc, đường bao, mặt nạ vùng mô;
- xuất dữ liệu huấn luyện;
- phạm vi AI: AI chỉ đề xuất diện tích, và đề xuất đó không dùng làm kết quả.

## 1. Lỗi đồng bộ: nguyên nhân và cách sửa

| Mục | Hiện tượng trên master | Nguyên nhân | Cách sửa |
|---|---|---|---|
| 12.1 Nháp và ảnh vừa chọn | Mở `/evaluate/w-4?imageId=IMG9303` khi đang có nháp của IMG9309 thì màn mở nháp IMG9309, bỏ qua ảnh vừa chọn (ảnh 09 cột trái). | Lúc khởi tạo, màn ưu tiên nháp đã lưu hơn tham số `imageId`. Mỗi vết chỉ có một nháp (`draftOf`). | `imageId` hợp lệ được ưu tiên. Nếu đã có nháp của ảnh khác, màn hỏi ba lựa chọn: "Tạo đánh giá cho ảnh vừa chọn", "Tiếp tục phiếu nháp" hoặc "Hủy". Nháp cũ không bị xóa. Mỗi vết giữ được nhiều nháp (`draftsOf`, `criteriaDraftsOf`). `applySaveCriteriaDraft` lưu theo `draftId`; không có `draftId` thì tạo nháp mới. |
| 12.2 Lần trước | Có thể lấy ảnh mới hơn, hoặc ảnh cùng lần khám, làm "lần trước". | `prevImg` chọn bất kỳ ảnh nào khác ảnh hiện tại. | `previousOf` chỉ nhận phiếu có ảnh sớm hơn mốc ảnh đang đánh giá, khác ảnh và khác lần khám, rồi chọn phiếu gần nhất. Hai phiếu cùng mốc thì lấy phiếu lưu sau. Ảnh và diện tích lấy cùng một nguồn; phiếu cũ không ghi diện tích thì dùng diện tích đã xác nhận của ảnh đó. Phần trăm thay đổi chỉ tính khi cả hai diện tích hợp lệ và diện tích trước lớn hơn 0. `applyFinalizeCriteria` dùng cùng mốc này. |
| 12.3 Vùng mô chưa xác nhận | Tỷ lệ mô tính từ vùng chưa xác nhận vẫn được coi là kết quả và đánh dấu tiêu chí đã xong. | `linkedValue` không xét `tissueState`. | Vùng mô chưa xác nhận chỉ được ghi là "Tạm tính · chưa xác nhận" (`provisional`). Giá trị chính thức để trống, và lưu bị chặn với thông báo "Tỷ lệ mô hạt: vùng mô chưa xác nhận". Sửa vùng mô sau khi đã nhập thì yêu cầu xác nhận lại. |
| 12.4 Đổi ảnh | Đổi sang ảnh của lần khám khác thì nháp vẫn giữ `visitId` cũ. | `changeImage` gọi `persist` với `visit` cũ, do state chưa cập nhật. | `imageId` và `visitId` được đổi cùng lúc và truyền thẳng vào `persist`. Số đo và vùng mô của ảnh cũ bị bỏ. Trước khi chuyển sang lần khám khác, màn hỏi xác nhận. |

## 2. Giao diện

- **Đầu màn**
  - Tiêu đề "Đánh giá vết thương" và dòng "Gót chân trái · VT02 · BN003".
  - Thanh tiến trình theo trạng thái:
    - xám: chưa làm;
    - xanh dương: đang làm;
    - xanh lá kèm dấu tích: đã xong;
    - vàng kèm dấu "!": còn thiếu. Chỉ hiện ở Xem lại hoặc sau khi đã bấm lưu.
  - Chạm vào một đoạn để nhảy tới bước đó.
  - Dòng "1/6 Kích thước và hình thái". Ngay dưới là "Đã lưu 16:30", hoặc "Đã lưu 10/12 · 16:30" nếu lưu từ ngày khác; dòng này chỉ hiện khi đã lưu thành công.
  - Menu ⋯ gồm: Lưu nháp, Đổi ảnh đánh giá, Bỏ phiếu nháp (có hỏi xác nhận).
- **Chân màn và điều hướng**
  - Chân màn có "Lưu nháp" và nút chính. Nút chính là "Tiếp tục", thành "Xem lại" ở bước 6 và "Xác nhận và lưu" ở màn Xem lại.
  - Lưu lỗi thì hiện lỗi kèm "Thử lại".
  - Nút quay lại:
    - bước 2..6: về bước trước;
    - Xem lại: về bước vừa sửa, hoặc bước 6;
    - bước 1: rời màn, có tự lưu nháp.
  - Đổi bước thì cuộn về đầu.
- **Bước 1**
  - Ảnh cao 160..200 dp, không kéo giãn; đường bao khớp ảnh.
  - Số đo ba cột: Chiều dài, Chiều rộng, Diện tích.
  - Một dòng nguồn chung, ví dụ "Đã xác nhận · Thước đo trên vết thương".
  - Nút "Chỉnh sửa vùng đo".
- **Bước 2**
  - Công tắc "Hiện vùng mô" và nhãn "Vùng mô chưa xác nhận" hoặc "Vùng mô đã xác nhận".
  - Thanh phủ kèm "Đã gán nhãn 60,5%" và "Còn 39,5% chưa gán nhãn".
  - Một khối cảnh báo duy nhất (chồng lấn, ngoài đường bao).
  - Mỗi loại mô một dòng: chấm màu, tên, tỷ lệ.
  - Loại mô chưa có vùng thì có ba lựa chọn một hàng: "Không ghi nhận", "Ước lượng", "Chưa đánh giá được". Thanh trượt chỉ hiện khi chọn Ước lượng; ô để trống, không mặc định 0%, và tổng không bị chuẩn hóa về 100%.
- **Bước 3, 4**
  - Ảnh thu nhỏ.
  - Lượng dịch dạng lưới 2×2; tính chất dịch chọn từ danh sách thả.
  - Đỏ da, Sưng nề, Tăng nhiệt, Mềm nhũn: ba ô một hàng (Có, Không, Chưa đánh giá được), không có ô nào chọn sẵn.
  - Đoạn giải thích dài chuyển vào nút (i).
- **Bước 5**
  - "Nguồn thông tin" là danh sách thả.
  - NRS 0..10 dùng ô đều nhau, chia hai hàng khi màn hẹp, kèm dòng "0: Không đau · 10: Đau nhất có thể".
  - Đau tăng: Có, Không, Chưa đủ dữ liệu.
- **Bước 6**
  - Hai cột ảnh "Lần trước" và "Hiện tại", mỗi cột có ngày giờ và diện tích, không hiện mã ảnh.
  - Dòng "Diện tích giảm 12,2%".
  - Tiến triển dạng lưới 2×2.
  - Chưa có lần trước thì hiện "Chưa có dữ liệu để so sánh."
- **Xem lại**
  - "Còn N mục cần hoàn thành" và nút "Kiểm tra các mục còn thiếu". Nút mở bảng nhóm theo nhóm; chạm một mục để về đúng bước và đúng tiêu chí.
  - Thông tin bệnh nhân, vết, ảnh và số đo.
  - Sáu nhóm thu gọn, mỗi nhóm có số mục và "Chỉnh sửa"; nhóm còn thiếu mở sẵn.
  - Giữ phần theo dõi tiếp, chia sẻ với bệnh nhân và chống lưu trùng.

Ảnh so sánh (trái: master, phải: nhánh; 390×844; cùng dữ liệu `scripts/chung/du-lieu-danh-gia-6-buoc.cjs`, đồng hồ cố định 10/12/2026 16:30). Ảnh 360×800, 430×932 và toàn trang nằm trong thư mục báo cáo của dự án.

![01](danh-gia-toi-uu/so-sanh/01-kich-thuoc.png)
![02](danh-gia-toi-uu/so-sanh/02-thanh-phan-nen.png)
![03](danh-gia-toi-uu/so-sanh/03-dich-tiet.png)
![04](danh-gia-toi-uu/so-sanh/04-da-quanh.png)
![05](danh-gia-toi-uu/so-sanh/05-trieu-chung.png)
![06](danh-gia-toi-uu/so-sanh/06-dien-bien.png)
![07](danh-gia-toi-uu/so-sanh/07-xem-lai-con-thieu.png)
![08](danh-gia-toi-uu/so-sanh/08-xem-lai-du.png)
![09](danh-gia-toi-uu/so-sanh/09-nhap-khi-mo-anh-moi.png)
![10](danh-gia-toi-uu/so-sanh/10-vung-mo-chua-xac-nhan.png)

## 3. Kiểm thử đã chạy (chỉ trên web, Chromium qua Playwright)

| Lệnh | Kết quả |
|---|---|
| `npx tsc --noEmit` | đạt |
| `npx expo lint` | đạt |
| `npm test` | đạt. `criteriaAssessment.test.ts` có thêm ca cho vùng mô chưa xác nhận, nháp theo `draftId` và `previousOf` (ảnh lịch sử, hai ảnh một lần khám, phiếu lưu muộn, phiếu không ghi diện tích). |
| `scripts/kiem-thu-danh-gia-6-buoc.cjs` (cập nhật theo giao diện và quy tắc mới) | 42/42 |
| `scripts/kiem-thu-danh-gia-toi-uu.cjs` (mới, 37 ca TU-01..TU-35) | 37/37 |
| Hồi quy `kiem-thu-vung-mo` | 54/54 (master 54/54) |
| Hồi quy `kiem-thu-ho-so-luot-kham` | 37/37 (master 37/37) |
| Hồi quy `kiem-thu-tab-quan-ly` | 31/31 (master 31/31) |
| Hồi quy `kiem-thu-huong-dan-danh-dau` | 48/48 (master 48/48) |
| Hồi quy `kiem-thu-chinh-ui-ba-nhom` | 52/63. Master cũng 52/63, lỗi cùng 11 ca (K3-11, K4-06..16). Các ca K4 kiểm thang đánh giá cũ đã bỏ từ PR 95. |

## 4. Chưa kiểm thử, giới hạn

- Chưa chạy trên giả lập Android/iOS, cũng chưa chạy trên điện thoại thật.
- Nút Back Android chưa thử trên máy.
  - Trên web, nút lùi của trình duyệt không đi qua bộ chặn của React Navigation, nên rời màn thay vì về bước trước. TU-05 chỉ kiểm rằng dữ liệu không mất và mở lại đúng bước.
  - Nút quay lại ở đầu màn đi đúng quy tắc (TU-04, TU-07, TU-08).
- Bàn phím ảo, vùng an toàn (tai thỏ, thanh điều hướng) và cỡ chữ hệ thống lớn chưa kiểm được trên web.
- Lỗi lưu nháp chỉ được giả lập bằng cách chặn ghi bộ nhớ trình duyệt (TU-29, TU-30).
- Không có đồng bộ giữa các máy: dữ liệu vẫn lưu cục bộ như bản demo.
- Tỷ lệ mô tính trên lưới điểm 240×240 điểm trong khung bao quanh đường bao, nên có sai số rời rạc nhỏ.
- Kịch bản `kiem-thu-bon-cho-sot.cjs` và các ca K4 của `kiem-thu-chinh-ui-ba-nhom.cjs` vẫn kiểm thang cũ, chưa viết lại.

## 5. Tệp thay đổi

- `src/lib/criteriaAssessment.ts`: các hàm `linkedValue` (tạm tính), `draftProblems`, `applySaveCriteriaDraft` (`draftId`), `criteriaDraftsOf`, `imageAt`, `previousOf`, `areaChange`.
- `src/lib/criteriaAssessment.test.ts`, `src/lib/evaluationDraft.ts` (`draftsOf`), `src/lib/store.tsx`.
- `src/app/evaluate/[woundId].tsx`: màn phiếu.
- `src/components/assessment/CriteriaParts.tsx`: `StepBar`, `AssessPhoto`, `Options`, `SelectField`, `PercentInput`, NRS, `InfoButton`.
- `src/app/wound-assessments/[woundId].tsx`, `src/components/WoundTabs.tsx`: hiện nhiều phiếu nháp.
- Kịch bản: `scripts/kiem-thu-danh-gia-6-buoc.cjs` (cập nhật), `scripts/kiem-thu-danh-gia-toi-uu.cjs` (mới), `scripts/chup-anh/chup-danh-gia-toi-uu.cjs` (mới, chụp ảnh trước và sau).
