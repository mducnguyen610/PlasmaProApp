# Cải thiện giao diện vai trò bác sĩ (15/12/2026)

Nhánh `ui/bac-si-tong-the` từ master `bdaa434` (sau PR 95, 96, 97). Theo ảnh mẫu ba màn: Hồ sơ bệnh nhân, hồ sơ vết "Gót chân trái", Gán vùng mô nền tối.

## 1. Nguyên tắc chung (token dùng chung, `src/theme.ts`)

| Token | Trước | Sau |
|---|---|---|
| `radius.card` | 12 | 16 |
| `shadow` | opacity thấp | opacity 0,1, bán kính 14, lệch 4, elevation 3 |
| `raised.borderWidth` | 1 | 0 (thẻ tách bằng bóng, không viền) |
| `size.button` | 48 | 52 |
| `radiusExtra.button` | 10 | 14 |

Các token này áp dụng cho cả ba vai trò (bác sĩ, bệnh nhân, quản trị). Màu không đổi; kiểm tương phản (`npm test`) vẫn đạt.

Component mới: `InfoTip` (nút (i) 44×44 mở bảng giải thích), `OverlayPhoto` (ảnh giữ tỉ lệ gốc, lớp viền và vùng mô theo tọa độ 0..1, không sửa ảnh gốc). `Header` thêm `titleTestID`, `subtitleTestID`, `rightInline`. `HomeTile` thêm huy hiệu số. `FilterBar` thêm `extra`, `chips`; thêm `SortButton`.

## 2. Màn đã sửa

- Trang chủ: huy hiệu số trên 4 ô (báo cáo chờ, ảnh cần xử lý, phiếu nháp, máy báo lỗi; chỉ hiện khi > 0). Mục "Đang thực hiện" (`lib/inProgress.ts`): phiếu nháp, nhãn ảnh gán dở, lần khám mở hôm nay do mình bắt đầu; chỉ bệnh nhân mình phụ trách, chưa lưu trữ; chạm mở đúng bệnh nhân, vết, lần khám, bước. Ẩn khi trống.
- Danh sách bệnh nhân: mỗi bệnh nhân một thẻ (mã nổi bật, huy hiệu trạng thái, khám gần nhất, số vết đang theo dõi, số phác đồ). Nút sắp xếp vào cùng hàng tìm kiếm và Lọc; bỏ thẻ "Sắp xếp" riêng.
- Hồ sơ bệnh nhân: thẻ vết có ảnh lớn (nguồn và ngày của chính ảnh bìa ghi trên ảnh), diện tích mới nhất và % so với lần đo trước (`cardArea`), dòng ngày đo và mã lượt của số đo. Lịch sử khám dạng dòng thời gian, mỗi lần khám một thẻ có giờ, ảnh thu nhỏ, kết quả. Quản lý: thẻ Thông tin bệnh nhân, Thiết bị, Quyền truy cập, Lưu trữ hồ sơ.
- Hồ sơ vết: tiêu đề là vị trí vết, dòng phụ `BN · VT`. Tab Ảnh: ảnh lớn tối đa 48% chiều cao giữ tỉ lệ gốc, vuốt, nút phóng to, công tắc lớp nhãn, nguồn và ngày, dải ảnh nhỏ (ảnh đang xem viền màu thương hiệu), "So sánh ảnh". Mã ảnh chuyển sang Chi tiết ảnh. Tab Đánh giá: biểu đồ, ba ô chỉ số (hiện tại, so với lần trước, so với lần đầu), "Đánh giá mới". Tab Phác đồ: thanh tiến độ, lịch tuần có chú giải.
- So sánh ảnh: hai cột Trước/Sau (dưới 360 px xếp dọc), ngày, nguồn, diện tích đã xác nhận, công tắc lớp nhãn, giải thích vào nút (i).
- Buồng chụp (nền tối PR 96): tên bước và "n/m" một hàng, thanh chia đoạn; câu nhắc theo mẫu.
- Gán vùng mô: mở lại ảnh đã có vùng ở trạng thái xem và chỉnh ("Chạm vào vùng để chỉnh sửa"), không tự sang tạo vùng mới; Phóng, Hoàn tác, Làm lại (mới) là nút biểu tượng 48; "Thêm vùng"; chú giải chấm màu theo loại mô có trên ảnh; dòng trạng thái ngắn kèm (i).
- Phiếu 6 bước: bỏ "Lưu nháp" trùng trong menu (chân màn đã có).

## 3. Quy tắc số liệu

- % thay đổi chỉ tính từ hai số đo bác sĩ xác nhận (`Visit.areaCm2`) của cùng vết ở hai lần khám khác nhau; thiếu thì "—", không coi là 0. Hai số đo không liền kề ghi "So với lần đo trước".
- Mũi tên màu trung tính: không kết luận lành hay xấu đi từ diện tích.
- Ngày trên thẻ vết là ngày đo; ảnh bìa ghi nguồn và ngày của chính ảnh.

## 4. Kiểm thử

`scripts/kiem-thu-giao-dien-bac-si-tong-the.cjs` (35 ca). Ảnh: `scripts/chup-giao-dien-bac-si.cjs <base> <out> <media> [kích thước] [lọc]`.
