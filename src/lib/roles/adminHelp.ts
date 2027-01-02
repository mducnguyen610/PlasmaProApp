import type { HelpGroup, Lesson } from './helpBook';

/** Hướng dẫn cho quản trị viên: tổng quan, tra cứu và quản lý. Không có thao tác lâm sàng vì vai trò này không mở hồ sơ bệnh nhân. */
export const lessons = {
  start: {
    title: 'Trang chủ',
    quick: [
      'Xử lý các cảnh báo ở đầu trang trước.',
      'Xem “Việc đang chờ” để duyệt tài khoản hoặc phân công bác sĩ.',
      'Chọn một chức năng ở thanh dưới hoặc trong danh sách bên dưới cảnh báo.',
    ],
    purpose: 'Biết việc cần xử lý và mở nhanh các chức năng quản lý.',
    steps: [
      'Đọc khối “Cần xử lý”: lỗi đồng bộ, máy báo lỗi và sự cố do bệnh nhân báo. Chạm để mở danh sách tương ứng.',
      'Chạm từng dòng trong “Việc đang chờ” để xử lý.',
      'Xem số tài khoản, hồ sơ bệnh nhân, máy đang giao và ảnh đủ điều kiện xuất.',
      'Chạm “Tiêu chí đánh giá” hoặc “Khảo sát và góp ý” để quản lý phiếu của bác sĩ.',
    ],
    result: 'Cảnh báo và việc đã xử lý không còn hiện ở Trang chủ.',
    note: 'Quản trị viên chỉ thấy mã hồ sơ, không xem được dữ liệu lâm sàng.',
  },
  accounts: {
    title: 'Quản lý tài khoản',
    quick: [
      'Tìm theo tên, mã hồ sơ hoặc tên đăng nhập.',
      'Chạm biểu tượng lọc để chọn trạng thái hoặc vai trò.',
      'Chạm một tài khoản để xem chi tiết và thao tác.',
    ],
    purpose: 'Tra cứu tài khoản, duyệt đăng ký và quản lý quyền đăng nhập.',
    steps: [
      'Nhập từ khóa vào ô tìm kiếm hoặc chọn bộ lọc.',
      'Chạm tài khoản có trạng thái “Chờ duyệt” để xem và duyệt.',
      'Trong chi tiết tài khoản, xem quyền và thông tin đăng nhập.',
      'Mở biểu tượng ba chấm để khóa hoặc mở khóa tài khoản.',
    ],
    result: 'Trạng thái tài khoản được cập nhật ngay trên điện thoại này.',
    note: 'Không thể đổi vai trò, đổi tên hoặc xóa tài khoản trong bản này.',
  },
  assign: {
    title: 'Phân công bác sĩ',
    quick: ['Mở “Tài khoản”, chọn “Phân công”.', 'Tìm mã hồ sơ rồi chạm “Đổi bác sĩ”.', 'Chọn bác sĩ mới và xác nhận.'],
    purpose: 'Chuyển hồ sơ sang bác sĩ phụ trách khác.',
    steps: [
      'Tìm hồ sơ theo mã. Danh sách được nhóm theo bác sĩ phụ trách.',
      'Chạm “Đổi bác sĩ” và chọn người nhận.',
      'Đọc thông tin trong hộp xác nhận rồi xác nhận.',
      'Chạm “Hoàn tác” nếu vừa chọn nhầm.',
    ],
    result: 'Bác sĩ mới thấy hồ sơ. Bác sĩ trước không còn quản lý hồ sơ này.',
    note: 'Kiểm tra báo cáo chưa xử lý và phác đồ đang áp dụng trước khi chuyển.',
  },
  devices: {
    title: 'Quản lý máy',
    quick: [
      'Tìm theo mã máy, số sê-ri hoặc mã hồ sơ.',
      'Chạm một máy để xem tổng quan, bảo trì và nhật ký.',
      'Mở biểu tượng ba chấm để đăng ký máy mới.',
    ],
    purpose: 'Quản lý danh mục máy và xem trạng thái của từng máy.',
    steps: [
      'Xem nhóm “Lỗi” trước.',
      'Chạm một máy để mở chi tiết.',
      'Để thêm máy, mở biểu tượng ba chấm và chọn “Đăng ký máy”.',
      'Để sửa mã hoặc số sê-ri, mở chi tiết máy rồi chọn “Sửa thông tin máy” trong biểu tượng ba chấm.',
    ],
    result: 'Danh mục máy được cập nhật.',
    note: 'Bác sĩ là người giao, thu hồi, khử khuẩn và xử lý lỗi máy. Quản trị viên chỉ xem các thông tin này.',
  },
  deviceLog: {
    title: 'Chi tiết máy',
    quick: [
      'Xem trạng thái và lần đồng bộ gần nhất trong “Tổng quan”.',
      'Chọn “Bảo trì” để xem các mục đến hạn.',
      'Chọn “Nhật ký” để xem phiên sử dụng và sự kiện.',
    ],
    purpose: 'Tra cứu tình trạng và lịch sử của một máy.',
    steps: [
      'Kiểm tra mã máy và trạng thái ở đầu trang.',
      'Trong “Tổng quan”, xem thông tin vận hành trước. Mở “Thông tin kỹ thuật” khi cần.',
      'Trong “Nhật ký”, đối chiếu thời gian, thời lượng và kết quả từng phiên.',
    ],
    result: 'Bạn có đủ thông tin để chuyển cho bác sĩ hoặc nhóm kỹ thuật.',
    note: 'Ngày chưa đồng bộ được ghi là chưa có dữ liệu, không có nghĩa là không sử dụng.',
  },
  diagnostics: {
    title: 'Kiểm tra kết nối',
    quick: [
      'Chạm “Kết nối” để mở đường truyền tới máy.',
      'Chạm “Hỏi thông tin máy” để kiểm tra phản hồi.',
      'Xem “Dữ liệu đã truyền” để đối chiếu khi có lỗi.',
    ],
    purpose: 'Kiểm tra đường truyền giữa ứng dụng và máy.',
    steps: [
      'Kiểm tra loại kết nối đang dùng: USB thật hoặc máy giả lập.',
      'Kết nối rồi hỏi thông tin máy.',
      'Xem dữ liệu gửi và nhận. Mở “Đặc tả đang dùng” khi cần đối chiếu.',
    ],
    result: 'Biết máy có phản hồi đúng hay không.',
    note: 'Kết nối USB trực tiếp chỉ có trong bản cài đặt Android. Màn này không nạp phác đồ xuống máy thật.',
  },
  logs: {
    title: 'Lỗi đồng bộ',
    quick: [
      'Xem các lỗi trong “Chưa xử lý” trước.',
      'Chạm một lỗi để xem thời điểm và máy liên quan.',
      'Chạm “Đánh dấu đã xử lý” sau khi đã kiểm tra.',
    ],
    purpose: 'Theo dõi lỗi do ứng dụng ghi lại khi đồng bộ dữ liệu của máy.',
    steps: [
      'Chọn “Chưa xử lý” để xem lỗi còn mở.',
      'Mở chi tiết lỗi, sau đó mở máy liên quan để kiểm tra.',
      'Khi đã xử lý xong, chạm “Đánh dấu đã xử lý”.',
    ],
    result: 'Lỗi chuyển sang “Đã xử lý” và vẫn được giữ trong danh sách.',
    note: 'Đánh dấu đã xử lý không tự sửa lỗi của máy.',
  },
  dataset: {
    title: 'Dữ liệu nghiên cứu',
    quick: [
      'Kiểm tra số ảnh đủ điều kiện và quyền xuất của tài khoản.',
      'Chọn “Bộ 5 ảnh” để lấy đủ 5 ảnh, kể cả bộ chưa có phiếu, hoặc “Có nhãn” để lấy dữ liệu huấn luyện.',
      'Chọn mã nghiên cứu nếu cần, rồi tải tệp ZIP khi đã đủ ảnh.',
    ],
    purpose: 'Xuất bộ ảnh kèm dữ liệu tem hoặc ảnh có nhãn đã xác nhận.',
    steps: [
      'Nếu tài khoản chưa có quyền xuất, cấp quyền trong chi tiết tài khoản.',
      'Chọn “Bộ 5 ảnh” để lấy đủ 5 ảnh, kể cả bộ chưa có phiếu, hoặc “Có nhãn” để lấy dữ liệu huấn luyện.',
      'Kiểm tra số ảnh phù hợp rồi tải bộ dữ liệu.',
    ],
    result:
      'Bộ màu có 5 cặp PNG và JSON theo thứ tự chụp. Tệp manifest.json liên kết mỗi ảnh với dữ liệu tem tương ứng.',
    note: 'Bộ dữ liệu dùng mã nghiên cứu, không có họ tên hoặc số điện thoại. Chỉ gồm ảnh của bệnh nhân đã đồng ý.',
  },
  criteria: {
    title: 'Tiêu chí đánh giá',
    quick: [
      'Mở một nhóm để xem các tiêu chí.',
      'Chạm một tiêu chí để sửa, hoặc chọn “Thêm tiêu chí”.',
      'Chọn “Xem trước” để kiểm tra phiếu của bác sĩ.',
    ],
    purpose: 'Quản lý danh mục tiêu chí dùng trong phiếu đánh giá của bác sĩ.',
    steps: [
      'Mở nhóm cần sửa. Tiêu chí ngừng dùng có nhãn “Ngừng sử dụng”.',
      'Sửa, sắp xếp hoặc thêm tiêu chí rồi lưu.',
      'Chọn “Xem trước” để kiểm tra phiếu.',
      'Chọn “Phiên bản” để xem các lần thay đổi.',
    ],
    result: 'Mỗi lần lưu tạo một phiên bản mới của danh mục.',
    note: 'Phiếu đã lưu và bản nháp vẫn dùng phiên bản ban đầu.',
  },
  survey: {
    title: 'Khảo sát và góp ý',
    quick: [
      'Chọn đợt khảo sát cần xem.',
      'Chọn “Kết quả” để xem số phiếu đã gửi và kết quả từng tiêu chí.',
      'Chạm “Đóng khảo sát” khi đã đủ phiếu.',
    ],
    purpose: 'Theo dõi ý kiến của bác sĩ về bộ tiêu chí và trải nghiệm sử dụng.',
    steps: [
      'Trong “Đợt”, xem trạng thái của đợt khảo sát.',
      'Chọn “Kết quả” để đọc từng tiêu chí, “Sử dụng” để xem góp ý về ứng dụng.',
      'Kiểm tra số phiếu trước khi đóng đợt.',
    ],
    result: 'Kết quả được tổng hợp từ các phiếu trên điện thoại này.',
    note: 'Phiếu trên các điện thoại khác không tự gộp vào kết quả.',
  },
  notifications: {
    title: 'Thông báo',
    quick: [
      'Chạm biểu tượng chuông ở đầu trang.',
      'Xem “Cảnh báo” trước, sau đó xem “Việc đang chờ”.',
      'Chạm một mục để mở nơi xử lý.',
    ],
    purpose: 'Tập hợp các việc cần quản trị viên xử lý.',
    steps: [
      'Chạm biểu tượng chuông. Chấm đỏ cho biết còn việc cần xử lý.',
      'Mở từng mục và xử lý tại màn hình tương ứng.',
    ],
    result: 'Mục đã xử lý xong tự rời khỏi danh sách.',
    note: 'Danh sách được tính từ dữ liệu hiện có, không phải tin nhắn gửi từ máy chủ.',
  },
  storage: {
    title: 'Dữ liệu trên điện thoại',
    quick: [
      'Ứng dụng chỉ lưu dữ liệu trên điện thoại này.',
      'Mở “Cài đặt” để xem thông tin ứng dụng.',
      'Chỉ khôi phục dữ liệu mô phỏng khi muốn bắt đầu lại từ đầu.',
    ],
    purpose: 'Biết phạm vi dữ liệu và hậu quả của việc khôi phục.',
    steps: [
      'Mở “Cài đặt” từ biểu tượng ba chấm.',
      'Mở “Dữ liệu trình diễn” để xem thao tác khôi phục.',
      'Đọc cảnh báo trước khi xác nhận.',
    ],
    result: 'Sau khi khôi phục, ứng dụng trở về dữ liệu mô phỏng ban đầu.',
    note: 'Khôi phục xóa mọi thay đổi của cả ba vai trò trên điện thoại này và không thể hoàn tác.',
  },
  errors: {
    title: 'Lỗi thường gặp',
    quick: [
      'Đọc thông báo tại thao tác vừa thực hiện.',
      'Kiểm tra bộ nhớ trống nếu chưa lưu được.',
      'Ghi lại nội dung lỗi trước khi chuyển cho nhóm kỹ thuật.',
    ],
    purpose: 'Tìm cách xử lý khi ứng dụng báo lỗi.',
    steps: [
      'Nếu chưa lưu được, giữ màn hình đang mở và thử lại.',
      'Nếu không đăng ký được máy, kiểm tra mã và số sê-ri có trùng máy khác không.',
      'Tìm thông báo tương ứng trong bảng bên dưới.',
    ],
    result: 'Thao tác hoàn tất và ứng dụng không còn báo lỗi.',
    note: 'Không gửi kèm thông tin nhận diện bệnh nhân khi báo lỗi.',
  },
} as const satisfies Record<string, Lesson>;

export type AdminTopic = keyof typeof lessons;

export const groups = [
  ['Bắt đầu sử dụng', 'compass-outline', ['start']],
  ['Tài khoản', 'people-outline', ['accounts', 'assign']],
  ['Máy plasma', 'plasma-device', ['devices', 'deviceLog', 'diagnostics']],
  ['Lỗi đồng bộ', 'warning-outline', ['logs']],
  ['Dữ liệu nghiên cứu', 'server-outline', ['dataset']],
  ['Tiêu chí đánh giá', 'assessment-list', ['criteria']],
  ['Khảo sát và góp ý', 'chatbox-ellipses-outline', ['survey']],
  ['Thông báo', 'notifications-outline', ['notifications']],
  ['Lưu trữ dữ liệu', 'lock-closed-outline', ['storage']],
  ['Lỗi thường gặp', 'help-buoy-outline', ['errors']],
] as const satisfies readonly (readonly [string, string, readonly AdminTopic[]])[] & readonly HelpGroup[];

export const related = {
  accounts: ['assign'],
  assign: ['accounts'],
  devices: ['deviceLog', 'diagnostics'],
  deviceLog: ['logs', 'devices'],
  diagnostics: ['devices', 'errors'],
  logs: ['deviceLog'],
  dataset: ['accounts'],
  criteria: ['survey'],
  survey: ['criteria'],
} as const satisfies Partial<Record<AdminTopic, readonly AdminTopic[]>>;
