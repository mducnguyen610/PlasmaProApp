# Hướng dẫn tại buồng chụp 5 ảnh

## Cách dùng

- **Toàn vết.** Vết nhỏ dùng đúng 1 tem ngoài bờ. Giữ nguyên tem đó trong cả 5 ảnh. Bắt đầu ở chính diện. Từ ảnh thứ hai, mũi tên gợi ý vị trí máy so với vị trí chính diện. Hướng ống kính về tâm và kiểm tra bờ vết thương, kể cả ở góc nghiêng. Ưu tiên xử lý cảnh báo của camera khi có.
- **Từng phần.** Bắt đầu ở một đầu vết thương. Từ phần thứ hai, dải sát cạnh hiển thị một phần ảnh trước. Dịch máy theo hướng mũi tên. Căn một chi tiết chung rồi kiểm tra phần mới và hai tem. Chạm **Đổi cạnh** để đổi hướng. Kết thúc ở bờ cuối.
- **Đối chiếu.** Chạm **Mờ** để tăng độ đậm, chạm **Đậm** để xem đường viền vàng, chạm **Viền** để quay lại ảnh mờ. Nhấn giữ **Ẩn ảnh** để xem cả ảnh trước. Chạm một lần để ẩn lớp đối chiếu. Nếu không dựng được viền, ứng dụng dùng ảnh mờ.
- **Vòng ngắm.** Vòng xanh đầy cho biết khung hình ít thay đổi. Bác sĩ vẫn kiểm tra góc, độ nét, vị trí tem và vùng chung trước khi bấm chụp. Mở **Xem hình** để xem lại cách cầm máy.
- **Tem.** Đường bao xanh lam là vị trí dò được trên ảnh xem trước. Màu vàng nhắc kiểm tra tem sát mép, biến dạng hoặc có ô màu bất thường. Nếu thiếu tín hiệu, kiểm tra trực tiếp từng tem. Việc nhận diện trên ảnh gốc vẫn diễn ra sau khi chụp.

## Đối chiếu bốn dự án

| Nguồn đã đọc | Cơ chế tham khảo | Giới hạn khi áp dụng |
| --- | --- | --- |
| [PhotoSphere Android](https://github.com/theclumsypirate/photosphere-android/blob/main/docs/capture.md) · TargetOverlay, TargetSelection, SphereCaptureCoordinator · MIT | Tách lớp vẽ khỏi quyết định chụp. Dùng tiến độ tích lũy, xóa trạng thái khi mất tín hiệu. | Ảnh vết thương cần dịch máy. Hướng xoay thiết bị không đủ để xác nhận vị trí. Mũi tên theo bước và cạnh đã chọn. Không tự bấm máy. |
| [Ghost Frame](https://github.com/katkodeorg/ghost-frame/tree/main/src) · overlay.ts, edges.ts, capture.ts | Tách lớp tham chiếu khỏi ảnh lưu. Đổi độ mờ và xem cạnh tương phản. | Chưa xác định giấy phép sử dụng mã. Tự viết thuật toán chênh lệch độ sáng cho ảnh vuông, không dùng mã hay tài nguyên từ dự án. |
| [Skinoto](https://github.com/Layered-Labs/skinoto) · skinoto/measure, flags/baseline.py, retake | Đánh giá chi tiết theo ô, vùng sáng gần trắng và gợi ý sửa từng lỗi. | Phân tích vùng giữa ảnh, không phân loại màu da. Da trơn hoặc nền trắng có thể gây cảnh báo. Các ngưỡng chỉ dùng để nhắc kiểm tra. |
| [WoundTrace](https://github.com/woooj02/woundtrace/blob/main/app/vision.py) · find_card, check_photo, measure · MIT | Tách vấn đề hình học của tem và chất lượng ảnh khỏi phép đo. | Dùng bốn góc và mẫu màu của tem 3×3 hiện có. Tỷ lệ cạnh chỉ gợi ý biến dạng. Không suy góc nghiêng theo độ, độ phẳng hoặc sai số diện tích từ một tem. |

## Phạm vi kỹ thuật

Hệ thống tận dụng khung hình có sẵn của bộ bám. Không có lần chụp phụ, dịch vụ bên ngoài hoặc quyền camera mới. Lớp vẽ không đi vào ảnh lưu. Quy tắc khóa nút, lưu ảnh, đo và xác nhận độ phủ giữ nguyên.

- Lấy mẫu lưới 24×24 ở 75% giữa khung. So sánh độ sáng giữa hai lần lấy mẫu. Cần 900 ms ít thay đổi và khoảng cách giữa hai mẫu tối đa 800 ms. Mất mẫu hoặc chuyển ảnh sẽ đặt lại tiến độ.
- Camera có ảnh xem trước RGBA đủ lớn mới dò tem trực tiếp. Khung AR nhỏ hoặc RGB vẫn có thể dùng cho vòng ngắm. Với tem nhận diện được, loại vùng bao tem khỏi thống kê ánh sáng. Kiểm tra mép khung, độ lồi, tỷ lệ cạnh và đường chéo, sai lệch góc và độ rõ của các khe màu. Kiểm tra lại trên ảnh sau chụp, kể cả ảnh AR.
- Dải ảnh rộng 24% cạnh khung là công cụ căn bằng mắt. Kích thước dải không phải tỷ lệ chồng lấn đã đo. Dựng viền từ bản thu nhỏ 160×160 trên thiết bị. Thuật toán tìm riêng độ dịch và phần giao giữa hai khung trên lưới 50×50. Vẫn cần đối chiếu các cặp và xác nhận độ phủ.
- Ở chế độ toàn vết, lấy ảnh đầu làm mốc. Với AR cùng phiên, so sánh vị trí và hướng nhìn. Camera thường bám điểm ảnh để ước lượng dịch chuyển, xoay trong mặt ảnh và thay đổi tỷ lệ.
- Xem [đầu ra và giới hạn thuật toán](camera-interface-pr106.md#kết-quả-xử-lý-ảnh-và-tư-thế). Trước khi dùng làm tiêu chuẩn chấp nhận ảnh cần đánh giá với tem in, điện thoại thật, các điều kiện sáng và bề mặt khác nhau.
