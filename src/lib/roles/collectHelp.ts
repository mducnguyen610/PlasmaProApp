import type { HelpGroup, Lesson } from './helpBook';

/** Bản thu thập: bài thay hoặc thêm vào sách của bác sĩ. Các bài còn lại dùng chung với bản đầy đủ. */
export const COLLECT_DROPPED: readonly string[] = ['devices', 'deviceLog', 'plan'];

export const COLLECT_PATCH: Readonly<Record<string, Partial<Lesson>>> = {
  records: {
    quick: [
      'Trên điện thoại hỗ trợ quét, chọn “Quét mã bệnh nhân” và quét mã vạch bệnh viện.',
      'Chọn “Còn việc” để xem lý do cần xử lý ở từng hồ sơ.',
      'Mở hồ sơ và kiểm tra lại trước khi chọn vết thương.',
    ],
  },
  notifications: {
    quick: [
      'Mở “Trang chủ” để xem “Việc cần làm”.',
      'Chạm một dòng để mở đúng chỗ đang dở.',
      'Dùng nút ở đầu màn để bắt đầu với một bệnh nhân.',
    ],
    steps: [
      'Danh sách gồm lần khám chưa hoàn tất, ảnh cần chụp lại, bộ ảnh thiếu phiếu và ảnh chưa đủ nhãn. Nhóm không có việc thì không hiện.',
      'Kiểm tra vị trí vết và thời điểm trước khi làm.',
      'Xong việc, quay lại danh sách để kiểm tra.',
    ],
  },
  start: {
    quick: [
      'Khai họ tên bác sĩ trong lần mở đầu tiên.',
      'Mở hồ sơ bệnh nhân và chọn vết thương.',
      'Chụp ảnh, gán nhãn rồi xuất dữ liệu.',
    ],
    purpose: 'Thu thập ảnh vết thương đã gán nhãn từ lúc quét mã đến lúc xuất tệp.',
    steps: [
      'Mở hồ sơ trong danh sách bệnh nhân phụ trách. Trên điện thoại hỗ trợ quét, quét mã bệnh viện để mở hoặc tạo hồ sơ.',
      'Chọn vết thương đang theo dõi hoặc thêm vết thương mới. Kiểm tra bên cơ thể.',
      'Chụp một bộ ảnh, chọn một ảnh đại diện để đo và gán nhãn. Kiểm tra lại đường viền do ứng dụng gợi ý.',
      'Chạm biểu tượng dấu hỏi để xem hướng dẫn cho bước hiện tại. Để làm tiếp lần khám đang dở, mở “Trang chủ”.',
      'Mở “Dữ liệu” để xem ảnh đủ điều kiện và xuất tệp ZIP.',
    ],
    note: 'Dữ liệu chỉ lưu trên điện thoại này. Đặt khóa màn hình để người khác không mở được hồ sơ.',
  },
  storage: {
    quick: [
      'Chờ thông báo lưu thành công rồi mở lại đúng hồ sơ để kiểm tra.',
      'Xuất dữ liệu thường xuyên để có bản ngoài điện thoại.',
      'Không gỡ ứng dụng khi chưa xuất dữ liệu.',
    ],
  },
  position: { result: 'Ảnh và phiếu đánh giá được lưu riêng cho từng vết thương.' },
  patient: {
    steps: [
      'Xem các vết thương đang theo dõi. Thẻ ghi rõ nếu lần khám chưa hoàn tất hoặc còn thiếu phiếu.',
      'Chạm “Bệnh nền, thuốc” để ghi thông tin của bệnh nhân.',
      'Chọn “Chụp lần khám mới”. Nếu có nhiều vết, chọn vết ở bảng “Chụp vết nào?”. Với tổn thương mới, chọn “Vết thương mới”.',
      'Trong “Lần khám trước”, chạm một lần để xem ảnh và phiếu.',
    ],
    result: 'Ảnh và phiếu đánh giá được lưu riêng cho từng vết thương.',
  },
  wound: {
    quick: [
      'Đối chiếu hồ sơ đang mở, vị trí và mô tả của vết.',
      'Đối chiếu ảnh lần đầu với ảnh gần nhất. Chạm phần trăm thay đổi để thu hoặc mở biểu đồ.',
      'Chạm một lần khám để xem ảnh và phiếu.',
    ],
    steps: [
      'Kiểm tra vị trí, bên cơ thể và mô tả vết trong hồ sơ đang mở.',
      'Trong danh sách lần khám, chạm một lần để xem bộ ảnh, số đo và phiếu.',
      'Nút ở đầu màn là việc còn thiếu của lần chụp gần nhất. Mở menu ba chấm để đánh dấu đã liền, kết thúc hoặc mở lại theo dõi.',
    ],
  },
};

export const COLLECT_LESSONS: Readonly<Record<string, Lesson>> = {
  export: {
    title: 'Xuất dữ liệu',
    quick: [
      'Mở “Dữ liệu” trên thanh dưới.',
      'Xem số ảnh đủ điều kiện và lý do ảnh chưa xuất được.',
      'Chọn “Tải bộ dữ liệu” rồi chọn nơi gửi.',
    ],
    purpose: 'Gửi ảnh và nhãn đã xác nhận cho nhóm nghiên cứu.',
    steps: [
      'Chọn “Bộ 5 ảnh” để tải đủ 5 ảnh và dữ liệu tem, kể cả bộ chưa có phiếu, hoặc “Có nhãn” để tải dữ liệu huấn luyện.',
      'Kiểm tra mục “Ảnh chưa xuất được”. Xác nhận nhãn hoặc chụp lại khi cần.',
      'Xem lại ảnh sẽ xuất. Nếu ảnh có khuôn mặt, giấy tờ hoặc bệnh nhân không muốn dùng ảnh, mở ảnh đó và chọn “Không sử dụng ảnh” trong menu ba chấm.',
      'Khi có ảnh đủ điều kiện, chọn mã nghiên cứu. Với ảnh có nhãn, chọn cách đặt tên rồi nhấn “Tải bộ dữ liệu”. Gửi tệp qua kênh được đơn vị cho phép.',
    ],
    result:
      'Tệp ZIP dùng mã nghiên cứu. Bộ 5 ảnh giữ màu lúc chụp, kèm dữ liệu tem. Ảnh có nhãn đi kèm labels.csv và labels.json.',
    note: 'Tệp có thể gồm cả ảnh đã xuất lần trước nếu còn phù hợp với lựa chọn.',
  },
};
export const COLLECT_GROUP: HelpGroup = ['Xuất dữ liệu', 'server-outline', ['export']];
