import type { HelpGroup, Lesson } from './helpBook';

/** Bản thu thập: bài thay hoặc thêm vào sách của bác sĩ. Các bài còn lại dùng chung với bản đầy đủ. */
export const COLLECT_DROPPED: readonly string[] = ['devices', 'deviceLog', 'plan'];

export const COLLECT_PATCH: Readonly<Record<string, Partial<Lesson>>> = {
  records: {
    quick: ['Trên điện thoại hỗ trợ quét, chọn “Quét mã bệnh nhân” và quét mã vạch bệnh viện.',
      'Chọn “Còn việc” để xem lý do cần xử lý ở từng hồ sơ.',
      'Mở hồ sơ và kiểm tra lại trước khi chọn vết thương.'],
  },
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
    note: 'Dữ liệu chỉ lưu trên điện thoại này. Đặt khóa màn hình để người khác không mở được hồ sơ.',
  },
  storage: {
    quick: ['Chờ thông báo lưu thành công rồi mở lại đúng hồ sơ để kiểm tra.', 'Xuất dữ liệu thường xuyên để có bản ngoài điện thoại.', 'Không gỡ ứng dụng khi chưa xuất dữ liệu.'],
  },
  position: { result: 'Ảnh và phiếu đánh giá được lưu riêng cho từng vết thương.' },
  wound: {
    quick: ['Đối chiếu hồ sơ đang mở, vị trí và mô tả của vết.', 'Đối chiếu ảnh lần đầu với ảnh gần nhất. Chạm phần trăm thay đổi để mở biểu đồ.', 'Chạm một lần khám để xem ảnh và phiếu.'],
    steps: [
      'Kiểm tra vị trí, bên cơ thể và mô tả vết trong hồ sơ đang mở.',
      'Trong danh sách lần khám, chạm một lần để xem bộ ảnh, số đo và phiếu.',
      'Nút ở cuối màn là việc còn thiếu của lần chụp gần nhất. Mở menu ba chấm để đánh dấu đã liền, kết thúc hoặc mở lại theo dõi.',
    ],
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
      'Chọn “Bộ ảnh hiệu chỉnh màu” để tải bộ 5 ảnh và dữ liệu tem hoặc “Ảnh có nhãn” để tải dữ liệu huấn luyện.',
      'Kiểm tra mục “Ảnh chưa xuất được”. Bổ sung đồng ý hoặc xác nhận nhãn khi cần.',
      'Xem lại ảnh sẽ xuất. Bỏ ảnh có khuôn mặt, giấy tờ hoặc dấu nhận dạng.',
      'Khi có ảnh đủ điều kiện, chọn mã nghiên cứu. Với ảnh có nhãn, chọn cách đặt tên rồi nhấn “Tải bộ dữ liệu”. Gửi tệp qua kênh được đơn vị cho phép.',
    ],
    result: 'Tệp ZIP dùng mã nghiên cứu. Bộ ảnh hiệu chỉnh màu có dữ liệu tem. Ảnh có nhãn đi kèm labels.csv và labels.json.',
    note: 'Tệp có thể gồm cả ảnh đã xuất lần trước nếu còn phù hợp với lựa chọn.',
  },
};
export const COLLECT_GROUP: HelpGroup = ['Đồng ý và xuất dữ liệu', 'server-outline', ['consent', 'export']];
