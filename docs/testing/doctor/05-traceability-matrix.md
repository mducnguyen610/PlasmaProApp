# Từ vấn đề tới kiểm thử

| Issue | Màn và nguyên nhân | Test cũ / điểm mù | Test bổ sung | Loại và kết quả |
|---|---|---|---|---|
| UX01 | Chọn vết; nhãn giống nhau | ten-vet-bac-si dùng mô tả phân biệt | T01/02/11/12/20 | DOM, tương tác; T01 FAIL, ba ca bảo toàn PASS. T20 NOT RUN |
| UX02 | Thẻ BN và tạo hồ sơ từ barcode; nguồn mã khác yêu cầu | quet-benh-nhan chủ yếu kiểm UI web | T19 | Native BLOCKED; đã đối chiếu nguồn và HDSD |
| UX03 | Bộ chọn; formatter giả định chuỗi | Fixture luôn đủ location | T03 | Fault injection FAIL hai dạng dữ liệu |
| UX04 | Album; scope trong state | Back có kiểm, thiếu refresh | T04/05 | E2E Back PASS, refresh FAIL |
| UX05 | Sửa vị trí; state mất sau Back | phieu-nhap chỉ kiểm phiếu | T06 | E2E FAIL |
| UX06 | Danh sách web; CTA quét và không có ô nhập mã | quet-benh-nhan đòi đúng hành vi cũ | T07/10 | Khả năng tra cứu FAIL; chọn chính xác 12 hồ sơ PASS |
| UX07 | Phân trang; giữ offset khi đổi tập hàng | Thiếu assertion vị trí hàng đầu | T08 | Hình học DOM FAIL |
| UX08 | Màn chặn; dùng chung lý do | Test quyền chỉ so có bị chặn | T09/17 | Thông điệp thiếu phiên FAIL; quyền PASS |
| UX09 | Thiết bị; tràn ở CSS zoom cao | Chữ 130% chưa tương đương zoom toàn trang | T15 | 141/144 phép đo trong ngưỡng; ca gộp FAIL |

Các kiểm tra đối chứng T13, T14, T16 và T18 đạt. Kịch bản tái tạo tasks.json, edges.json, stress.json, matrix.json và routes.json trong thư mục kết quả cục bộ. Kết quả đối chiếu được lưu tại [cases.json](../../ui-ux/doctor/evidence/cases.json).
