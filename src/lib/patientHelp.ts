import type { HelpGroup, Lesson } from './helpBook';

/**
 * Hướng dẫn cho bệnh nhân. Chỉ mô tả thao tác trong ứng dụng và những việc bệnh nhân được làm.
 * Không nêu liều, thông số máy hay cách điều trị: các nội dung đó do bác sĩ hướng dẫn.
 */
export const lessons = {
  start: {
    title: 'Trang chủ',
    quick: [
      'Xem cảnh báo và buổi điều trị tiếp theo ở đầu trang.',
      'Làm các mục trong “Việc cần làm”.',
      'Chọn mục ở thanh dưới để xem lịch, máy hoặc hồ sơ.',
    ],
    purpose: 'Cho biết hôm nay cần làm gì và nơi xem thông tin của bạn.',
    steps: [
      'Đọc cảnh báo ở đầu trang, nếu có.',
      'Đọc khối đầu tiên để biết việc của hôm nay hoặc buổi tiếp theo. Chạm nút trong khối để bắt đầu.',
      'Chạm thẻ buổi điều trị tiếp theo để xem các buổi của tuần này hoặc cả tháng.',
      'Hoàn thành các mục trong “Việc cần làm”, chẳng hạn đọc phác đồ mới.',
      'Chọn “Lịch”, “Máy plasma” hoặc “Hồ sơ” ở thanh dưới khi cần xem thêm.',
    ],
    result: 'Việc đã xong không còn trong “Việc cần làm”.',
    note: 'Ứng dụng không thay thế cấp cứu. Khi khẩn cấp, hãy gọi 115 hoặc đến cơ sở y tế gần nhất.',
  },
  schedule: {
    title: 'Lịch',
    quick: [
      'Lịch mở ra ở tuần này. Chạm “Cả tháng” để mở rộng.',
      'Chạm một ngày để xem việc của ngày đó ngay bên dưới.',
      'Mở “Các buổi đã làm” để xem lại.',
    ],
    purpose: 'Xem lịch bác sĩ đặt và các buổi đã làm.',
    steps: [
      'Xem dấu trên lịch: dấu tích là đã làm, chấm là có buổi điều trị, hình tờ lịch là ngày tái khám.',
      'Đọc khối dưới lịch để biết việc của ngày đang chọn. Nếu hôm nay có buổi điều trị, chạm nút trong khối để bắt đầu.',
      'Chạm “Cả tháng” hoặc hai mũi tên để xem các ngày khác.',
      'Mở “Các buổi đã làm” để xem kết quả hoặc ghi cảm giác.',
    ],
    result: 'Bạn biết ngày điều trị tiếp theo và những buổi đã làm.',
    note: 'Ngày tái khám là dự kiến. Hãy gọi bác sĩ để hẹn giờ.',
  },
  prepare: {
    title: 'Chuẩn bị điều trị',
    quick: [
      'Đọc phác đồ và xác nhận đã đọc.',
      'Cắm cáp USB từ máy vào điện thoại, rồi chạm “Kết nối”.',
      'Chạm “Nạp phác đồ vào máy”. Chờ thông báo “Máy đã nhận phác đồ”.',
    ],
    purpose: 'Chuyển phác đồ bác sĩ đã xác nhận từ điện thoại sang máy.',
    steps: [
      'Kiểm tra vết thương ở đầu trang.',
      'Nếu bác sĩ vừa cập nhật, đọc phác đồ rồi chạm “Tôi đã đọc”.',
      'Nếu phác đồ không phải cho vết thương của bạn, chọn “Không” rồi chạm “Báo cho bác sĩ”. Chờ bác sĩ trả lời, chưa điều trị.',
      'Bật máy, cắm cáp USB vào điện thoại và chạm “Kết nối”.',
      'Chạm “Nạp phác đồ vào máy” và chờ máy xác nhận.',
      'Khi thấy “Bắt đầu trên máy”, bấm nút bắt đầu trên máy và giữ màn hình mở.',
    ],
    result: 'Máy đã nhận phác đồ và sẵn sàng điều trị.',
    note: 'Bạn không cần nhập thông số. Nếu ứng dụng báo máy không nhận phác đồ, hãy báo bác sĩ.',
  },
  monitor: {
    title: 'Theo dõi điều trị',
    quick: [
      'Giữ cáp USB cắm chặt và giữ màn hình này mở.',
      'Xem thời gian còn lại trên màn hình.',
      'Chờ thông báo đã điều trị xong rồi mới rời màn hình.',
    ],
    purpose: 'Theo dõi máy trong lúc điều trị và ghi lại kết quả.',
    steps: [
      'Bấm nút bắt đầu trên máy khi màn hình này đang mở.',
      'Giữ cáp cắm chặt và màn hình mở đến khi máy chạy xong.',
      'Nếu mất kết nối, cắm lại cáp rồi chạm “Kết nối”.',
      'Khi máy chạy xong, chạm “Ghi cảm giác sau khi điều trị”.',
    ],
    result: 'Kết quả được ghi trên điện thoại này.',
    note: 'Rời màn hình không làm máy dừng lại. Muốn dừng ngay, hãy bấm nút dừng trên máy.',
  },
  sessionNote: {
    title: 'Ghi cảm giác sau điều trị',
    quick: [
      'Mở “Lịch”, rồi mở “Các buổi đã làm”.',
      'Chạm một lần điều trị để ghi cảm giác.',
      'Chọn mức đau và triệu chứng, rồi lưu.',
    ],
    purpose: 'Ghi lại cảm giác sau mỗi lần điều trị để bác sĩ xem khi tái khám.',
    steps: [
      'Mở “Lịch”, rồi mở “Các buổi đã làm”.',
      'Chạm lần điều trị có dòng “Chưa ghi cảm giác”.',
      'Chọn cảm giác của bạn và lưu ghi chú.',
    ],
    result: 'Ghi chú hiện ở đúng lần điều trị đó. Bạn có thể sửa lại sau.',
    note: 'Ghi chú không gửi ngay đến bác sĩ. Khi có dấu hiệu bất thường, hãy liên hệ trực tiếp với bác sĩ.',
  },
  records: {
    title: 'Hồ sơ',
    quick: [
      'Chọn vết thương để xem ảnh và nhận xét của bác sĩ.',
      'Kéo xuống “Lần điều trị” để xem các lần gần nhất.',
      'Mở “Thông tin cá nhân” để kiểm tra thông tin của bạn.',
    ],
    purpose: 'Xem vết thương, các lần điều trị và thông tin cá nhân của bạn.',
    steps: [
      'Trong “Vết thương”, chạm một thẻ để mở hồ sơ vết thương.',
      'Trong “Lần điều trị”, chạm một dòng để ghi cảm giác, hoặc chạm “Xem tất cả”.',
      'Nếu thông tin cá nhân chưa đúng, hãy báo bác sĩ phụ trách.',
    ],
    result: 'Bạn xem được các thông tin bác sĩ đã chia sẻ.',
    note: 'Bạn chỉ xem được hồ sơ của chính mình.',
  },
  wound: {
    title: 'Theo dõi vết thương',
    quick: [
      'Đọc nhận xét và lời dặn của bác sĩ ở đầu trang.',
      'Xem ảnh lần đầu cạnh ảnh gần nhất.',
      'Chọn “Báo bất thường” nếu vết thương có dấu hiệu lạ.',
    ],
    purpose: 'Xem quá trình theo dõi của một vết thương.',
    steps: [
      'Kiểm tra vị trí vết thương ở đầu trang.',
      'Đọc nhận xét của bác sĩ. Chọn “Các nhận xét trước” để xem lời dặn cũ.',
      'Xem buổi tiếp theo. Chạm vào đó để mở phác đồ.',
      'Chọn “Tất cả ảnh” để xem các ảnh bác sĩ đã chia sẻ. Vuốt để sang ảnh khác.',
    ],
    result: 'Bạn xem được ảnh, nhận xét và các lần điều trị của vết thương này.',
    note: 'Diện tích chỉ là số đo trên ảnh, không cho biết vết thương tốt hay xấu hơn. Hãy hỏi bác sĩ để được giải thích.',
  },
  plan: {
    title: 'Phác đồ',
    quick: [
      'Đọc lịch và ghi chú của bác sĩ.',
      'Chạm nút xác nhận đã đọc nếu bác sĩ đã đổi phác đồ.',
      'Hỏi bác sĩ nếu có điều chưa rõ.',
    ],
    purpose: 'Xem kế hoạch điều trị bác sĩ đã xác nhận cho vết thương của bạn.',
    steps: [
      'Mở phác đồ từ hồ sơ vết thương hoặc từ “Việc cần làm”.',
      'Đọc lịch, thời gian áp dụng và ghi chú.',
      'Chạm nút xác nhận sau khi đã đọc xong.',
    ],
    result: 'Phác đồ đã đọc có thể được nạp vào máy vào ngày điều trị.',
    note: 'Bạn không thể tự thay đổi phác đồ. Chỉ bác sĩ được chỉnh sửa.',
  },
  afterPhoto: {
    title: 'Ảnh sau điều trị',
    quick: [
      'Chọn đúng lần điều trị vừa xong.',
      'Chạm “Chụp ảnh” hoặc “Chọn ảnh”.',
      'Xem lại ảnh rồi chạm “Lưu ảnh”.',
    ],
    purpose: 'Lưu ảnh vết thương sau khi điều trị tại nhà.',
    steps: [
      'Kiểm tra lần điều trị và vết thương ở đầu trang.',
      'Chụp thẳng vết thương ở nơi đủ sáng, hoặc chọn ảnh có sẵn.',
      'Xem lại ảnh. Ứng dụng có thể nhắc khi ảnh mờ hoặc tối. Chạm “Chọn lại” nếu ảnh không rõ.',
      'Chạm “Lưu ảnh”.',
    ],
    result: 'Ảnh được lưu cùng lần điều trị trên điện thoại này.',
    note: 'Ảnh không tự gửi đến bác sĩ. Muốn bác sĩ xem, hãy mang theo khi tái khám hoặc gọi trực tiếp.',
  },
  device: {
    title: 'Máy của bạn',
    quick: [
      'Xem mã máy và trạng thái ở đầu trang.',
      'Chạm nút trong “Buổi hôm nay” để chuẩn bị điều trị.',
      'Chạm “Báo sự cố máy” nếu máy không hoạt động đúng.',
    ],
    purpose: 'Xem máy được giao và báo sự cố khi cần.',
    steps: [
      'Kiểm tra mã máy trên màn hình có trùng với mã trên máy.',
      'Xem trạng thái máy. Nếu có lỗi, làm theo bước được nêu ngay dưới thông báo.',
      'Nếu có mục cần vệ sinh máy, làm xong rồi chạm “Tôi đã làm xong”.',
      'Chạm “Báo sự cố máy” để ghi lại lỗi.',
    ],
    result: 'Bạn biết máy đã sẵn sàng hay cần báo bác sĩ.',
    note: 'Không tự tháo hoặc sửa máy.',
  },
  report: {
    title: 'Báo bất thường',
    quick: [
      'Chọn mức đau hoặc nhập mô tả ngắn.',
      'Chạm “Lưu báo cáo”.',
      'Gọi bác sĩ để báo tin.',
    ],
    purpose: 'Ghi lại triệu chứng của vết thương hoặc sự cố của máy.',
    steps: [
      'Mở “Báo bất thường” từ “Trang chủ” hoặc từ hồ sơ vết thương. Với sự cố của máy, mở từ “Máy plasma”.',
      'Chọn mức đau, hoặc nhập điều bạn nhận thấy.',
      'Ở mục “Xảy ra lúc nào?”, giữ “Bây giờ” hoặc chọn “Lúc khác” rồi nhập ngày và giờ.',
      'Chạm “Lưu báo cáo”, rồi gọi bác sĩ.',
    ],
    result: 'Báo cáo hiện trong “Báo cáo đã lưu” kèm trạng thái xử lý.',
    note: 'Bác sĩ không nhận được báo cáo ngay. Hãy gọi bác sĩ để báo tin. Khi khẩn cấp, hãy gọi 115.',
  },
  notifications: {
    title: 'Thông báo',
    quick: [
      'Chạm biểu tượng chuông ở đầu trang.',
      'Xem các mục trong “Việc cần làm” trước.',
      'Chạm một mục để mở đúng nơi cần làm.',
    ],
    purpose: 'Xem các việc cần làm và các ngày tái khám ở cùng một nơi.',
    steps: [
      'Chạm biểu tượng chuông. Chấm đỏ cho biết còn việc cần làm.',
      'Chạm từng mục trong “Việc cần làm” để xử lý.',
      'Xem “Ngày tái khám sắp tới” để biết ngày dự kiến.',
      'Chạm “Bật nhắc lịch” nếu muốn điện thoại nhắc vào ngày hẹn.',
    ],
    result: 'Mục đã xử lý xong sẽ tự rời khỏi “Việc cần làm”.',
    note: 'Nhắc lịch cần quyền thông báo và chỉ hoạt động trên điện thoại, không hoạt động trên trình duyệt.',
  },
  storage: {
    title: 'Dữ liệu và quyền riêng tư',
    quick: [
      'Dữ liệu của bạn chỉ lưu trên điện thoại này.',
      'Mở “Cài đặt” để cho phép hoặc ngừng dùng ảnh cho nghiên cứu.',
      'Đăng xuất khi cho người khác mượn điện thoại.',
    ],
    purpose: 'Biết dữ liệu được lưu ở đâu và cách kiểm soát việc dùng ảnh.',
    steps: [
      'Mở “Cài đặt” từ biểu tượng ba chấm trên “Trang chủ”.',
      'Bật hoặc tắt “Dùng ảnh cho nghiên cứu”.',
      'Đọc “Điều khoản sử dụng” để biết thêm.',
    ],
    result: 'Lựa chọn của bạn được lưu ngay.',
    note: 'Đây là bản trình diễn dùng dữ liệu mô phỏng. Ứng dụng chưa đồng bộ với máy chủ.',
  },
  errors: {
    title: 'Lỗi thường gặp',
    quick: [
      'Đọc thông báo đang hiện trên màn hình.',
      'Làm theo cách xử lý được nêu trong thông báo.',
      'Nếu vẫn lỗi, chạm “Báo sự cố máy” hoặc gọi cho bác sĩ.',
    ],
    purpose: 'Tìm cách xử lý khi ứng dụng hoặc máy báo lỗi.',
    steps: [
      'Nếu không kết nối được máy, kiểm tra máy đã bật và cáp đã cắm chặt.',
      'Nếu chưa lưu được, giữ màn hình đang mở và thử lại.',
      'Với lỗi camera hoặc bộ nhớ, tìm thông báo tương ứng trong bảng bên dưới.',
    ],
    result: 'Ứng dụng không còn báo lỗi và bạn có thể tiếp tục.',
    note: 'Khi gọi báo lỗi, hãy đọc mã máy và nội dung thông báo.',
  },
} as const satisfies Record<string, Lesson>;

export type PatientTopic = keyof typeof lessons;

export const groups = [
  ['Bắt đầu sử dụng', 'compass-outline', ['start']],
  ['Lịch', 'calendar-outline', ['schedule', 'sessionNote']],
  ['Điều trị', 'pulse-outline', ['prepare', 'monitor', 'afterPhoto']],
  ['Hồ sơ và vết thương', 'bandage-outline', ['records', 'wound', 'plan']],
  ['Máy plasma', 'plasma-device', ['device']],
  ['Báo bất thường', 'warning-outline', ['report']],
  ['Thông báo', 'notifications-outline', ['notifications']],
  ['Dữ liệu và quyền riêng tư', 'lock-closed-outline', ['storage']],
  ['Lỗi thường gặp', 'help-buoy-outline', ['errors']],
] as const satisfies readonly (readonly [string, string, readonly PatientTopic[]])[] & readonly HelpGroup[];

export const related = {
  schedule: ['sessionNote', 'prepare'], prepare: ['monitor', 'errors'], monitor: ['sessionNote', 'errors'],
  records: ['wound', 'sessionNote'], wound: ['plan', 'report'], device: ['prepare', 'report'], report: ['errors'],
} as const satisfies Partial<Record<PatientTopic, readonly PatientTopic[]>>;
