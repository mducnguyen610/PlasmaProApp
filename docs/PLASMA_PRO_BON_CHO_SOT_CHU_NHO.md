# Bốn chỗ sót và chữ nhỏ toàn ứng dụng (10/12/2026)

Nhánh `ui/bon-cho-sot-chu-nho` từ master a97520e (sau PR 91). Giữ nền trắng và bóng thẻ đã duyệt. Không đổi logic nghiệp vụ, cách tính điểm, cỡ chữ; không cắt chữ bằng "…"; không bỏ nhãn trợ năng.

## 1. Bốn chỗ sửa

| Chỗ | Trước | Sau |
|---|---|---|
| PUSH 3.0, màn "Thêm đánh giá mới" | Nhãn "Chưa khả dụng" và câu giải thích lặp ở cuối màn | Giữ nhãn; nút (i) cạnh nhãn mở lý do ngay trong thẻ; bỏ câu cuối màn. Nút (i) bấm được, nhãn trợ năng "Lý do PUSH 3.0 chưa khả dụng", có trạng thái mở/đóng (aria-expanded). Phần tên và nhãn vẫn aria-disabled; nút (i) đặt ngoài nhóm đó vì aria-disabled lan xuống phần tử con |
| revPWAT | "8 tiêu chí · tổng 32 khi đủ 8 tiêu chí" | "8 tiêu chí · tối đa 32 điểm". Phiếu đang chấm vẫn hiện "n/8 tiêu chí", tổng chỉ hiện khi đủ 8 (không đổi mã) |
| Mẫu của khoa | "[Khoa] · 0 mẫu" | "[Khoa] · Chưa có mẫu" hoặc "[Khoa] · N mẫu"; tài khoản chưa gắn khoa: "Tài khoản chưa gắn khoa". Hàm chung `deptTemplatesSub` dùng ở trang Đánh giá và màn Thêm đánh giá mới |
| Hồ sơ vết, tab Ảnh | Không có lượt mở: nút "Chụp ảnh" + dòng "Bắt đầu một lần khám mới." | Nút "Chụp ảnh lần khám mới", bỏ dòng. Lượt đang mở: giữ "Ảnh vào LKxx · giờ đang mở." Chụp lại: "LKxx (giờ): thay ảnh IMGxxxx." (gộp câu quy tắc "Mỗi vết một ảnh mới trong một lần khám" vì nút đã là "Chụp lại · LKxx"; hộp xác nhận và luồng chụp vẫn nêu ảnh bị thay) |

## 2. Rà chữ nhỏ

Danh sách màn lấy từ đường dẫn thật (`scripts/chup-nen-trang.cjs`): bác sĩ 44, bệnh nhân 12, quản trị 10, dùng chung 5; mở đúng vai trò với dữ liệu `du-lieu-vung-mo.cjs`, ghi chữ hiển thị từng màn rồi đối chiếu.

Đã sửa (bỏ, gộp):
- Mẫu của khoa: bỏ phụ đề đầu màn trùng tên khoa trong thẻ; dòng thông tin bỏ "0 mẫu" vì ngay dưới đã có "Khoa chưa có mẫu."
- Phiếu đánh giá: "Vị trí lúc đánh giá" chỉ hiện khi khác vị trí hiện tại (dòng ngữ cảnh đã có).
- Chi tiết phác đồ: tiêu đề nhóm "Phác đồ đang áp dụng" lặp chip trạng thái, và sai khi phác đồ tạm dừng; đổi thành "Hiệu lực".
- Báo cáo bất thường: bỏ chip "Mức đau n/10" vì tiêu đề đã ghi.
- Lượt khám một vết: thẻ phiếu bỏ "VT02 · LK02" lặp đầu màn, còn "revPWAT 15/32".
- Chi tiết ảnh: hai mục cùng tên kiểu "Lịch sử…"; mục ở cuối thực chất ghi lịch sử diện tích nên đổi "Lịch sử sửa diện tích" (cùng câu nhắc khi sửa số đo).
- Luồng chụp, bước số đo: "Không bắt buộc, chưa đo vẫn sang Đánh giá được. Không tính diện tích bằng dài × rộng." thành "Chưa đo vẫn sang Đánh giá được." (câu dài × rộng vẫn ở màn ghi số đo thủ công).
- Đăng ký, kích hoạt: bỏ câu "Việc dùng ảnh để nghiên cứu cần sự đồng ý riêng, không bắt buộc…" vì ô đồng ý nghiên cứu ngay dưới đã ghi "(không bắt buộc)". Màn đăng nhập lần đầu giữ câu (không có ô nghiên cứu).
- Điều khoản: bỏ dòng "Phiên bản: …" cuối thẻ, trùng phụ đề đầu màn.

Đã xem, giữ (ảnh hưởng quyết định hoặc theo đặc tả): nguồn và thời điểm chụp, mã lượt, đơn vị, nháp, dữ liệu thiếu, lỗi đồng bộ, lý do chụp lại, hệ quả; "Từ lần khám ngày …" ở từng trường điền sẵn; sáu dòng thiết bị ở màn chuẩn bị phiên (đặc tả Stage 7); "Phác đồ 01" trong thẻ lịch (cần khi có nhiều phác đồ); câu "Chỉ tính phiếu đủ 8 tiêu chí."

## 3. Kiểm thử (bản web, 390 x 844)

- `npx tsc --noEmit`, `npx expo lint`, `npm test`: đạt.
- `kiem-thu-bon-cho-sot.cjs` (mới) 17/17: mở lý do PUSH, mở phiếu revPWAT (0/8 tiêu chí, chưa có tổng), dòng mẫu khoa ba trạng thái, chọn Mẫu của khoa đúng vết, nút tab Ảnh và luồng chụp lần khám mới.
- `kiem-thu-vung-mo.cjs` 54/54: chụp vào đúng lượt, chụp lại đúng ảnh, hủy giữ ảnh cũ (V5-01, V5-04 sửa theo chữ mới).
- `kiem-thu-mau-danh-gia-theo-khoa.cjs` 28/28: MK-W01 theo "Chưa có mẫu"; MK-W09 trên master dừng ở tab "Đánh giá" (tên tab nay có số), sửa để mở thẳng `?the=danh-gia`; MK-W09, W11, W14 khớp mã BN và VT trên hai dòng ngữ cảnh.
- `kiem-thu-ho-so-luot-kham.cjs` 37/37 (b-06 theo thẻ phiếu mới), `kiem-thu-tab-quan-ly.cjs` 31/31.
- `kiem-thu-chinh-ui-ba-nhom.cjs` 56 đạt rồi dừng ở nút camera "Chụp ảnh", giống master.
- Chỉ xem mã, chưa chạy: bước số đo của luồng chụp (câu đã gộp), phiếu đánh giá có vị trí khác vị trí hiện tại. Chưa thử Android, iOS.

Ảnh trước/sau: cùng dữ liệu, vai trò, khung, vị trí cuộn, giờ cố định 10/12/2026 09:00. Lưu ở `/mnt/project-files/datn/bon-cho-sot-chu-nho/`.
