# Hồ sơ thiết kế phần mềm Plasma Pro

Nghiên cứu, thiết kế và phát triển ứng dụng điện thoại hỗ trợ quản lý quá trình điều trị vết thương bằng thiết bị Plasma Pro, tích hợp mô-đun nhận diện vết thương và giao tiếp USB/UART.

Hồ sơ áp dụng quy trình 15 bước trong bài giảng *Phương pháp luận thiết kế*, phần 1, trang chiếu 12 (TS. Lương Thị Hồng Liên, 10/04/2026). Mỗi yêu cầu kỹ thuật cần có căn cứ từ yêu cầu chức năng. Các yêu cầu chức năng được đối chiếu với yêu cầu người dùng và ba câu hỏi ở bước hình thành ý tưởng.

Đợt thiết kế này bắt đầu ngày 10/11/2026. Mã nguồn và [đặc tả yêu cầu tổng thể](../YEU_CAU_TONG_THE_PLASMA_PRO.md) của đợt trước (10/10–10/11/2026) được dùng làm tài liệu tham khảo.

## Tiến độ theo hồ sơ thiết kế

Bảng dưới đây phản ánh tiến độ tại thời điểm lập hồ sơ. Xem [README của ứng dụng](../../README.md) để biết chức năng hiện có. Phương án máy chủ và cơ sở dữ liệu trong hồ sơ này vẫn là đề xuất.

| Bước | Tài liệu | Tình trạng |
| --- | --- | --- |
| 0 | [Phạm vi đề tài và giả định về phần cứng](00-pham-vi-va-gia-dinh.md) | Đã xác định phạm vi. Các giả định chờ nhóm phần cứng xác nhận. |
| 1 | [Ý tưởng ban đầu](01-y-tuong-ban-dau.md) | Bản nháp. |
| 2 | [Nghiên cứu](02-nghien-cuu.md) | Bản nháp còn thiếu thông số phần cứng. |
| 3 | [Yêu cầu người dùng](03-nhu-cau-nguoi-dung.md) | Đã tổng hợp 17 yêu cầu, chưa xác nhận với người dùng thực tế. |
| 4 | [Phân tích](04-phan-tich.md) | Đã xác định 5 mâu thuẫn và đề xuất phương án xử lý. |
| 5 | [Yêu cầu chức năng và phi chức năng](05-nhu-cau-tinh-nang.md) | Có 18 yêu cầu chức năng và 7 yêu cầu phi chức năng. Một số ngưỡng cần được xác nhận. |
| 6 | [Đề xuất giải pháp](06-tim-giai-phap.md) | Đã chọn S1. Việc lựa chọn C1 hoặc C2 phụ thuộc vào dạng mô-đun AI. Nền tảng chưa được xác định. |
| 7 | [Thiết kế sơ bộ](07-thiet-ke-cau-truc.md) | Đã xác định 15 yêu cầu kỹ thuật. |
| 8 | [Kiểm chứng và xác nhận thiết kế](08-kiem-chung-thiet-ke.md) | Đã đạt bước kiểm chứng trên tài liệu. Đã soạn 7 kịch bản V1–V7 nhưng chưa thử nghiệm. |
| 9 | [Yêu cầu thiết kế](09-yeu-cau-thiet-ke.md) | Bản nháp có 15 yêu cầu thiết kế, đang chờ xác nhận. |
| 10 | [Kiến trúc tổng thể](10-kien-truc-tong-the.md) và [Thiết kế chi tiết](10-thiet-ke-chi-tiet.md) | Bản nháp. |
| 11 | [Hồ sơ kỹ thuật sản phẩm](11-ho-so-ky-thuat.md) | Đã lập bảng mối nguy và đề cương hướng dẫn. |
| 12 | [Kiểm chứng và xác nhận sản phẩm](12-kiem-chung-san-pham.md) | Các kiểm thử tự động đã đạt. Chưa xác nhận sản phẩm trong điều kiện sử dụng dự kiến. |
| 13 | [Nguyên mẫu](13-nguyen-mau.md) | Đã có bản trình diễn trên trình duyệt. Bản Android hỗ trợ USB thuộc giai đoạn 2. |
| 14 | [Thử nghiệm](14-thu-nghiem.md) | Đã xây dựng kịch bản sử dụng dữ liệu mô phỏng. |
| 15 | [Sản xuất công nghiệp](15-cong-nghiep-hoa.md) | Ngoài phạm vi đồ án. |

## Tài liệu bổ trợ

- [Đối chiếu yêu cầu với mã nguồn](doi-chieu-ma-nguon.md) liệt kê các tệp tương ứng với từng yêu cầu chức năng và phi chức năng, các phần còn thiếu và các phần ngoài yêu cầu.
- [Đối chiếu hai quy trình thiết kế](doi-chieu-quy-trinh-8-buoc.md) chỉ ra điểm tương ứng và khác biệt giữa quy trình 8 bước của đồ án và quy trình 15 bước.
- [Câu hỏi và tài liệu tham khảo](cau-hoi-mo-va-tai-lieu.md) tổng hợp 12 câu hỏi, các câu trả lời đã có và danh mục nguồn tham khảo.
- [Đề xuất thiết kế máy chủ](de-xuat-backend.md) trình bày kiến trúc, quan hệ giữa yêu cầu chức năng và API, phương án đồng bộ và bảo mật.
- [Đề xuất cơ sở dữ liệu](de-xuat-co-so-du-lieu.md) trình bày sơ đồ thực thể và mối quan hệ, các bảng dữ liệu và kết quả đối chiếu với `src/lib/types.ts`.
- Hồ sơ giao diện giai đoạn 5 gồm [danh sách 35 màn hình](giao-dien-01-danh-sach-man.md), [sơ đồ điều hướng theo vai trò](giao-dien-02-luong-man.md) và [bản phác thảo từng màn hình](giao-dien-03-wireframe.md).
- [Đặc tả giao tiếp USB/UART](icd-usb-uart.md) là bản nháp mô tả khung dữ liệu, bản tin, 10 trường dữ liệu và ví dụ đối chiếu để nhóm phát triển phần mềm nhúng xác nhận.
- [Hướng dẫn kiểm tra kết nối USB trên Android](../huong-dan/chay-usb-android.md) trình bày cách tạo bản cài đặt và thử với mạch Plasma Pro.

## Quy ước đọc tài liệu

| Ký hiệu | Ý nghĩa |
| --- | --- |
| UR | Yêu cầu người dùng |
| FR | Yêu cầu chức năng |
| NFR | Yêu cầu phi chức năng |
| TR | Yêu cầu kỹ thuật |
| DR | Yêu cầu thiết kế |
| GA | Giả định về phần cứng |
| A | Mâu thuẫn được xác định ở bước phân tích |

Các giá trị có ký hiệu `(đx)` là đề xuất chưa có nguồn, cần giảng viên hoặc bác sĩ xác nhận. Số trong ngoặc vuông, chẳng hạn [3, mục 4.7], dẫn đến danh mục tài liệu tham khảo.

Theo trang chiếu 27 của bài giảng, nếu kết quả xác nhận ở bước 8 chưa đạt, cần xem lại yêu cầu người dùng hoặc yêu cầu chức năng. Theo quy ước của đợt thiết kế này, chỉ thực hiện thay đổi lớn đối với mã nguồn sau khi bước 8 đạt yêu cầu. Khi đó, cập nhật [bảng đối chiếu mã nguồn](doi-chieu-ma-nguon.md) trong cùng PR.
