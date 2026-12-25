import type { HelpGroup, Lesson } from './helpBook';

/** Bản thu thập: bài thay hoặc thêm vào sách của bác sĩ. Các bài còn lại dùng chung với bản đầy đủ. */
export const COLLECT_DROPPED: readonly string[] = ['devices', 'deviceLog', 'plan'];

export const COLLECT_PATCH: Readonly<Record<string, Partial<Lesson>>> = {
  notifications: {
    quick: ['Mở nhóm ảnh cần chụp lại hoặc chưa đủ nhãn.', 'Chạm từng dòng để xem chi tiết.', 'Quay lại danh sách sau khi xử lý.'],
    steps: ['Kiểm tra vị trí vết và thời điểm trước khi mở.', 'Mở nhóm ảnh cần chụp lại hoặc ảnh chưa đủ nhãn.', 'Sau khi xử lý, quay lại danh sách để kiểm tra.'],
  },
  start: {
    quick: ['Khai họ tên bác sĩ trong lần mở đầu tiên.', 'Mở hồ sơ rồi ghi nhận phiếu đồng ý.', 'Chụp ảnh, gán nhãn rồi xuất dữ liệu.'],
    purpose: 'Thu thập ảnh vết thương đã gán nhãn từ lúc quét mã đến lúc xuất tệp.',
    steps: [
      'Mở hồ sơ trong danh sách bệnh nhân phụ trách. Trên điện thoại hỗ trợ quét, quét mã bệnh viện để mở hoặc tạo hồ sơ. Ghi nhận phiếu đồng ý đã ký trong hồ sơ bệnh nhân.',
      'Chọn vết thương đang theo dõi hoặc thêm vết thương mới. Kiểm tra bên cơ thể.',
      'Chụp một bộ ảnh, chọn một ảnh đại diện để đo và gán nhãn. Kiểm tra lại đường viền do ứng dụng gợi ý.',
      'Chạm biểu tượng dấu hỏi để xem hướng dẫn cho bước hiện tại. Để tiếp tục bản nháp, mở mục “Đang thực hiện” trên Trang chủ.',
      'Mở “Dữ liệu” để xem ảnh đủ điều kiện và xuất tệp ZIP.',
    ],
    note: 'Dữ liệu chỉ lưu trên thiết bị này. Đặt khóa màn hình để người khác không mở được hồ sơ.',
  },
  storage: {
    quick: ['Chờ thông báo lưu thành công rồi mở lại đúng hồ sơ để kiểm tra.', 'Xuất dữ liệu thường xuyên để có bản ngoài thiết bị.', 'Không gỡ ứng dụng khi chưa xuất dữ liệu.'],
  },
  position: { result: 'Ảnh và phiếu đánh giá được lưu riêng cho từng vết thương.' },
  wound: {
    quick: ['Đối chiếu hồ sơ đang mở, vị trí và mô tả của vết.', 'Mở “Ảnh” để xem bộ ảnh theo thời điểm chụp.', 'Chọn “Đánh giá” để xem diễn biến.'],
    steps: [
      'Kiểm tra vị trí, bên cơ thể và mô tả vết trong hồ sơ đang mở.',
      'Trong thẻ “Ảnh”, tìm bộ ảnh cần xem. Mở bộ ảnh để kiểm tra ảnh đại diện và các ảnh bổ sung.',
      'Chuyển sang “Đánh giá” để xem tình trạng đã ghi nhận.',
    ],
    result: 'Hai thẻ cùng hiển thị dữ liệu của vết thương đang mở.',
  },
};

export const COLLECT_LESSONS: Readonly<Record<string, Lesson>> = {
  consent: {
    title: 'Ghi nhận phiếu đồng ý',
    quick: ['Cho bệnh nhân ký phiếu đồng ý trên giấy.', 'Mở hồ sơ rồi chọn “Ghi nhận phiếu đồng ý”.', 'Nhập ngày ký và mã phiếu.'],
    purpose: 'Chỉ đưa vào tệp xuất ảnh của bệnh nhân đã đồng ý.',
    steps: [
      'Giải thích mục đích thu thập ảnh và để bệnh nhân hoặc người đại diện ký phiếu.',
      'Trong hồ sơ, chọn “Ghi nhận phiếu đồng ý”. Nhập ngày ký và mã trên phiếu rồi chọn “Lưu phiếu đồng ý”.',
      'Khi bệnh nhân đổi ý, chọn “Ghi nhận rút đồng ý”.',
    ],
    result: 'Hồ sơ hiện trạng thái, mã phiếu và ngày ký.',
    note: 'Rút đồng ý không thu hồi tệp đã gửi. Cần báo nơi nhận dữ liệu xóa ảnh.',
  },
  export: {
    title: 'Xuất dữ liệu',
    quick: ['Mở “Dữ liệu” trên thanh dưới.', 'Xem số ảnh đủ điều kiện và lý do ảnh chưa xuất được.', 'Chọn “Tải bộ dữ liệu” rồi chọn nơi gửi.'],
    purpose: 'Gửi ảnh và nhãn đã xác nhận cho nhóm nghiên cứu.',
    steps: [
      'Kiểm tra mục “Ảnh chưa xuất được”. Bổ sung đồng ý hoặc xác nhận nhãn khi cần.',
      'Xem lại ảnh sẽ xuất. Bỏ ảnh có khuôn mặt, giấy tờ hoặc dấu nhận dạng.',
      'Chọn “Tải bộ dữ liệu”. Gửi tệp qua kênh được đơn vị cho phép.',
    ],
    result: 'Tệp ZIP có ảnh PNG, labels.csv và labels.json, dùng mã nghiên cứu.',
    note: 'Mỗi lần xuất gồm mọi ảnh đủ điều kiện trên máy, kể cả ảnh đã gửi lần trước.',
  },
};
export const COLLECT_GROUP: HelpGroup = ['Đồng ý và xuất dữ liệu', 'server-outline', ['consent', 'export']];
