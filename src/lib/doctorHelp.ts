import { FIXED_STAMP_LABEL } from './stampCalibration';
import { iosDemoScan } from './barcodeVault';
import { CAPTURE_DISTANCE } from './capture/ar';
import type { StepName } from './captureSteps';
import { ISSUES } from './errorCatalog';

export const doctorIssues = ISSUES.filter(issue => issue.who !== 'patient');

type Lesson = {
  title: string;
  quick: readonly [string, string, string];
  purpose: string;
  steps: readonly string[];
  result: string;
  note: string;
};

// Trợ giúp nhanh chỉ hiển thị quick. Bài đầy đủ có quy trình và kết quả riêng.
export const lessons = {
  deviceLog: {
    title: 'Thiết bị và nhật ký',
    quick: [
      'Kiểm tra mã máy, số sê-ri và bệnh nhân đang giữ máy trong “Tổng quan”.',
      'Chọn “Nhật ký” để xem các phiên sử dụng và lịch sử máy.',
      'Kiểm tra thời điểm đồng bộ trước khi đối chiếu số phiên.',
    ],
    purpose: 'Phân biệt thông tin về thiết bị với dữ liệu sử dụng của bệnh nhân đang giữ máy.',
    steps: [
      'Trong “Tổng quan”, kiểm tra trạng thái thiết bị, các báo cáo sự cố và lần đồng bộ gần nhất.',
      'Trong “Nhật ký”, xem số lần điều trị trong 7 ngày gần nhất. Đối chiếu thời gian, thời lượng và trạng thái của từng phiên.',
      'Mở “Xem thêm” nếu có nhiều phiên. Xem “Lịch sử máy” để tra cứu các sự kiện giao máy, thu hồi và xử lý lỗi.',
    ],
    result: 'Có thể tra cứu thời điểm và trạng thái của các phiên đã ghi nhận.',
    note: 'Ngày chưa đồng bộ không đồng nghĩa với ngày không sử dụng. Khi máy chưa được giao, danh sách phiên của bệnh nhân trước không hiển thị.',
  },
  devices: {
    title: 'Tìm và kiểm tra thiết bị',
    quick: [
      'Nhập mã máy, số sê-ri hoặc mã bệnh nhân. Có thể chạm biểu tượng mã vạch để quét mã máy.',
      'Chạm nút ba chấm và chọn “Máy báo lỗi” để xem các máy đang báo lỗi.',
      'Chạm vào máy cần xem để mở thông tin và nhật ký.',
    ],
    purpose: 'Tìm đúng thiết bị và xem trạng thái đang ghi nhận trong ứng dụng.',
    steps: [
      'Nhập mã vào ô “Mã máy, số sê-ri”. Khi quét, đưa một mã máy hoặc số sê-ri vào khung.',
      'Chạm biểu tượng bộ lọc để chọn trạng thái máy. Để xem nhanh các máy có lỗi, chạm nút ba chấm rồi chọn “Máy báo lỗi”.',
      'Chọn thiết bị, đối chiếu mã máy và số sê-ri trước khi xem nhật ký hoặc báo cáo sự cố.',
      'Quay lại danh sách, chạm nút ba chấm và chọn “Tất cả thiết bị” để xóa từ khóa và bộ lọc.',
    ],
    result: 'Màn hình “Thiết bị và nhật ký” hiển thị thông tin của máy đã chọn.',
    note: 'Nếu không quét được, chọn “Nhập mã thủ công”. Nếu tìm thấy nhiều máy, đối chiếu số sê-ri.',
  },
  notifications: {
    title: 'Xử lý thông báo',
    quick: ['Kiểm tra máy báo lỗi và báo cáo bất thường.', 'Chạm tên nhóm để mở các việc còn lại.', 'Chạm từng dòng để xem chi tiết.'],
    purpose: 'Tìm đúng công việc cần xử lý từ biểu tượng chuông trên Trang chủ.',
    steps: ['Đối chiếu mã máy hoặc mã bệnh nhân và thời điểm trước khi mở.', 'Mở nhóm ảnh cần chụp lại, ảnh chưa đủ nhãn hoặc phác đồ chờ xác nhận nếu có.', 'Sau khi xử lý, quay lại danh sách để kiểm tra.'],
    result: 'Các nhóm có việc cần xử lý hiển thị số mục tương ứng.',
    note: 'Mở thông báo chưa có nghĩa là đã xử lý xong công việc.',
  },
  start: {
    title: 'Bắt đầu sử dụng',
    quick: ['Chọn vai trò “Bác sĩ” trên thiết bị thử nghiệm.', 'Quét mã thử nghiệm hoặc tìm hồ sơ ở mục “Bệnh nhân”.', 'Kiểm tra mã bệnh nhân, vị trí vết thương và lần khám trước khi chụp.'],
    purpose: 'Ghi nhận một vết thương từ lúc chọn hồ sơ đến lúc lưu phiếu.',
    steps: [
      'Trên bản trình diễn, chỉ dùng hồ sơ, mã và ảnh thử nghiệm. Không nhập thông tin nhận diện bệnh nhân thật.',
      'Mở đúng hồ sơ, chọn vết thương đang theo dõi hoặc thêm vết thương mới. Kiểm tra bên cơ thể và lần khám.',
      'Chụp một bộ ảnh, chọn một ảnh đại diện để đo và gán nhãn. Lập một phiếu cho vết thương trong lần khám đó.',
      'Trong buồng chụp, xem minh họa rồi chạm “Đã hiểu” để thao tác. Mở nút ba chấm để bật hoặc tắt “Hướng dẫn thao tác” hoặc xem lại. “Xem từ đầu” mở các bước minh họa và giữ nguyên ảnh đang làm.',
      'Chạm biểu tượng dấu hỏi để xem hướng dẫn cho bước hiện tại. Để tiếp tục bản nháp, mở mục “Đang thực hiện” trên Trang chủ.',
    ],
    result: 'Có thể tìm lại bộ ảnh trong “Hình ảnh” và phiếu trong “Đánh giá”.',
    note: 'Bản trình diễn chỉ lưu dữ liệu trên thiết bị này. Việc chọn vai trò không xác thực danh tính người dùng.',
  },
  visit: {
    title: 'Chọn lần khám',
    quick: ['Đối chiếu mã bệnh nhân, mã lần khám và thời gian.', 'Nếu tiếp tục lần khám hiện tại, chọn “Thêm vào lần khám đang có”.', 'Nếu đây là lần khám khác, chọn “Bắt đầu lần khám mới”.'],
    purpose: 'Ghi nhận các vết thương theo từng lần khám, kể cả khi bệnh nhân đến khám nhiều lần trong ngày.',
    steps: [
      'Khi ứng dụng hỏi, đối chiếu mã và giờ bắt đầu từng lần khám. Một ngày có thể có nhiều lần khám.',
      'Chọn “Thêm vào lần khám đang có” để ghi nhận thêm vết thương trong cùng lần khám. Nếu màn hình đề nghị thay bộ ảnh, kiểm tra lại đúng vết và bộ ảnh cần thay.',
      'Chọn “Bắt đầu lần khám mới” nếu bệnh nhân đến khám lần khác. Trước khi chụp ảnh đầu tiên, dùng “Đổi lần khám” nếu chọn nhầm và tùy chọn này hiện ra.',
      'Khi xem chi tiết lần khám, đối chiếu vị trí và mã vết thương trước khi mở ảnh. Nếu phát hiện nhầm sau khi chụp, dừng lưu và kiểm tra lại hồ sơ.',
    ],
    result: 'Bộ ảnh sau khi lưu được gắn với lần khám đã chọn.',
    note: 'Nếu chỉ chụp thêm một vết thương trong cùng lần khám, hãy giữ nguyên mã lần khám.',
  },
  draft: {
    title: 'Lưu nháp và tiếp tục bộ ảnh',
    quick: ['Chạm nút ba chấm và chọn “Lưu nháp và thoát”.', 'Nếu báo lỗi, chọn “Thử lưu lại” khi có và chờ lưu thành công.', 'Trên Trang chủ, mở “Đang thực hiện” và chọn đúng bộ ảnh hoặc nhãn đang làm.'],
    purpose: 'Tạm dừng mà vẫn giữ được ảnh và phần gán nhãn đang làm.',
    steps: [
      'Khi đang chụp, chạm nút ba chấm để kiểm tra trạng thái lưu bộ ảnh. Nếu còn đang lưu, chờ hoàn tất.',
      'Khi đang đánh dấu, chọn “Lưu nháp và thoát”. Việc tự lưu bộ ảnh không bảo đảm giữ các dấu vừa chỉnh.',
      'Ở “Đang thực hiện”, chọn “Xem tất cả” nếu cần. Đối chiếu mã và vị trí, mở đúng nháp và kiểm tra ảnh đại diện. Với nháp chỉnh nhãn, chọn “Tiếp tục” để giữ phần đang làm hoặc “Bắt đầu lại” để trở về nhãn đã lưu.',
      'Nếu muốn đặt lại các dấu, đọc hộp xác nhận “Làm lại từ đầu”. Với bộ ảnh đang chụp, thao tác này giữ ảnh và bỏ phần đánh dấu đang làm.',
    ],
    result: 'Khi mở lại, kiểm tra bước đang làm và phần đã lưu. Bản nháp vẫn cần được hoàn tất.',
    note: '“Bỏ bộ ảnh nháp” hoặc “Hủy lần ghi nhận” có thể xóa nháp. “Hủy chỉnh nhãn” bỏ phần chỉnh chưa lưu. Chỉ xác nhận khi chắc chắn không cần giữ.',
  },
  photo: {
    title: 'Chi tiết ảnh và đổi ảnh đại diện',
    quick: ['Kiểm tra mã vết thương, ngày khám và ảnh đang xem.', 'Trong bộ ảnh đang làm, chọn ảnh rõ nhất ở bước “Chọn ảnh đại diện”.', 'Đọc cảnh báo trước khi chọn “Đổi và đo lại”.'],
    purpose: 'Xác định ảnh dùng để đo và hiểu những dữ liệu cần làm lại khi đổi ảnh.',
    steps: [
      'Mở bộ ảnh trong “Hình ảnh”. Chạm vào từng ảnh để xem chi tiết. Kiểm tra nhãn ảnh đại diện và nguồn số đo.',
      'Trong “Chi tiết ảnh”, chọn “Có nhãn” để xem đường viền và vùng mô đã lưu. Chọn “Ảnh gốc” để đối chiếu. Chạm ảnh để phóng to.',
      'Xem trạng thái trong thẻ “Nhãn ảnh”. Nếu cần sửa, chọn “Sửa nhãn” rồi xác nhận lại sau khi kiểm tra.',
      'Khi đang chụp, chạm ảnh thu nhỏ rồi chọn “Chụp lại” hoặc “Xóa” nếu cần. Kiểm tra đúng ảnh trước khi xác nhận. Nếu thay ảnh đại diện, cần chọn lại và đánh dấu lại.',
      'Trong buồng chụp, quay lại bước chọn ảnh đại diện, chọn ảnh khác rồi chạm “Chọn ảnh này”.',
      'Nếu muốn giữ các dấu hiện tại, chọn “Giữ ảnh cũ”. Nếu chọn “Đổi và đo lại”, hãy hiệu chuẩn lại, kiểm tra hướng, khoanh viền, gán vùng mô và kiểm tra số đo trên ảnh mới.',
      'Khi sửa nhãn của ảnh đã lưu, kiểm tra trạng thái phiếu liên quan và xác nhận lại nếu ứng dụng yêu cầu.',
    ],
    result: 'Đổi ảnh đại diện trong bộ giữ lại các ảnh còn lại. Ảnh mới không nhận các dấu của ảnh cũ.',
    note: 'Hiệu chuẩn, đường viền, vùng mô và số đo đang làm trên ảnh đại diện cũ sẽ bị bỏ khi xác nhận đổi. Thay cả bộ ảnh là thao tác khác.',
  },
  position: {
    title: 'Chỉnh sửa vị trí vết thương',
    quick: ['Kiểm tra mã bệnh nhân và mã vết thương.', 'So sánh vị trí đang lưu với vị trí cần sửa, kể cả bên cơ thể.', 'Chọn “Lưu” và kiểm tra lại hồ sơ.'],
    purpose: 'Sửa thông tin vị trí của vết thương đã ghi nhận.',
    steps: ['Mở đúng hồ sơ và đối chiếu “Vị trí đang lưu”.', 'Chọn lại vùng và bên cơ thể nếu có. Kiểm tra nhóm tổn thương nếu cần.', 'Chọn “Lưu” để cập nhật hoặc “Hủy” nếu chưa chắc chắn. Nếu không được phép sửa, quay lại hồ sơ.'],
    result: 'Thông tin vị trí được cập nhật cho mã vết thương đang chọn sau khi lưu thành công.',
    note: 'Nếu đây là tổn thương khác, hãy thêm vết thương mới để giữ riêng lịch sử theo dõi.',
  },
  tools: {
    title: 'Biểu tượng và thao tác trên ảnh',
    quick: ['Chạm một lần để đặt điểm. Kéo điểm để chỉnh vị trí.', 'Chạm nút mức phóng để chuyển từ 1× sang 2×, 3× rồi về 1×.', 'Dùng “Hoàn tác” để lùi một thay đổi và “Làm lại” để khôi phục nếu nút có sẵn.'],
    purpose: 'Nhận biết biểu tượng trên nút và dấu nhắc bên dưới ảnh.',
    steps: ['Hình bàn tay minh họa thao tác trên ảnh mẫu. Chạm nút 1× để phóng to. Kéo phần ảnh trống để di chuyển khi đang phóng to. Thu nhỏ về 1× để xem toàn bộ ảnh.', 'Chọn “Chỉnh đường viền” để kéo điểm sát bờ. Dùng mũi tên cong trái để hoàn tác hoặc mũi tên cong phải để làm lại khi có thể.', 'Mũi tên hướng tới vạch đứng dùng để bỏ qua. Đọc tên bước trước khi chọn. Dấu tích cho biết thao tác vừa được ghi nhận.'],
    result: 'Có thể kiểm tra và sửa dấu trước khi chuyển bước.',
    note: 'Dấu tích của một bước không có nghĩa là cả bộ ảnh đã lưu. Chờ thông báo lưu thành công.',
  },
  region: {
    title: 'Chỉnh sửa hoặc xóa vùng mô',
    quick: ['Chọn vùng đã khoanh để chỉnh.', 'Kéo điểm hoặc chạm nút ba chấm để chọn “Đổi loại mô” hay “Xóa vùng”.', 'Kiểm tra lại các vùng còn lại rồi chọn “Tiếp tục”.'],
    purpose: 'Sửa một vùng cụ thể mà vẫn giữ những vùng khác.',
    steps: ['Trong danh sách vùng mô, chọn đúng vùng theo số thứ tự. Kiểm tra phần được đánh dấu trên ảnh.', 'Để chỉnh đường viền, kéo các điểm rồi xác nhận vùng. Để sửa loại mô, chạm nút ba chấm khi đang chỉnh, chọn “Đổi loại mô” rồi chọn lại loại phù hợp.', 'Để xóa vùng, chạm nút ba chấm, chọn “Xóa vùng”, kiểm tra số thứ tự vùng trong hộp thoại rồi mới xác nhận.'],
    result: 'Các vùng khác được giữ lại. Đối chiếu danh sách với ảnh trước khi lưu bộ ảnh.',
    note: 'Nếu chỉ cần chỉnh bờ hoặc đổi loại mô, không cần xóa vùng.',
  },
  experience: {
    title: 'Khảo sát trải nghiệm ứng dụng',
    quick: ['Mở “Trải nghiệm ứng dụng” trong “Khảo sát và góp ý”.', 'Bắt đầu khảo sát mới hoặc tiếp tục bản nháp của chính mình.', 'Trả lời từng phần rồi chọn “Gửi khảo sát”.'],
    purpose: 'Ghi nhận mức độ dễ sử dụng và góp ý sau khi dùng ứng dụng.',
    steps: ['Chọn “Bắt đầu khảo sát” hoặc “Khảo sát lại” cho người mới. Nếu đang làm dở, chỉ mở đúng bản nháp của bạn.', 'Đọc từng nhận định và chọn mức phù hợp. Chọn “Tiếp tục” để sang phần sau.', 'Kiểm tra câu trả lời ở phần cuối rồi chọn “Gửi khảo sát”.'],
    result: 'Mỗi lượt gửi được lưu riêng trên thiết bị.',
    note: 'Khi dùng chung tài khoản, không tiếp tục bản nháp của người khác. Không nhập thông tin nhận diện bệnh nhân vào góp ý.',
  },
  criteria: {
    title: 'Khảo sát bộ tiêu chí đánh giá',
    quick: ['Mở “Bộ tiêu chí đánh giá” trên Trang chủ.', 'Kiểm tra đợt khảo sát và điều kiện tham gia.', 'Chọn đúng lượt của bạn, xem lại câu trả lời rồi chọn “Gửi khảo sát”.'],
    purpose: 'Góp ý về bộ tiêu chí sau khi đã sử dụng để đánh giá vết thương.',
    steps: ['Kiểm tra phiên bản và số phiếu cần hoàn thành. Nếu đợt chưa mở, đã đóng hoặc chưa đủ điều kiện, đọc thông báo trên màn hình.', 'Chọn “Bắt đầu khảo sát”, “Bắt đầu lượt mới” hoặc “Khảo sát lại” cho lượt riêng. Chỉ chọn “Tiếp tục khảo sát” nếu đúng bản nháp của bạn.', 'Hoàn thành từng phần. Nếu tạm dừng, chờ thông báo đã lưu nháp. Khi xem lại, bổ sung các mục còn thiếu rồi chọn “Gửi khảo sát”.'],
    result: 'Ứng dụng lưu từng lượt riêng trên thiết bị, kể cả khi nhiều bác sĩ dùng chung tài khoản.',
    note: 'Góp ý trong khảo sát không làm thay đổi phiếu đánh giá đã lưu.',
  },
  storage: {
    title: 'Lưu trữ và bảo vệ dữ liệu',
    quick: ['Dùng dữ liệu thử nghiệm trên bản trình diễn.', 'Chờ thông báo lưu thành công rồi mở lại đúng hồ sơ để kiểm tra.', 'Tiếp tục công việc trên cùng thiết bị. Dữ liệu không tự đồng bộ với máy chủ.'],
    purpose: 'Biết dữ liệu được lưu ở đâu và tránh mất dữ liệu khi đổi máy.',
    steps: ['Ảnh, nhãn, phiếu đánh giá, bản nháp và khảo sát được lưu trên thiết bị này. Dữ liệu vẫn được giữ lại sau khi đăng xuất.', 'Nếu báo lỗi lưu, giữ nguyên màn hình, kiểm tra dung lượng trống và thử lưu lại. Bản nháp chưa phải là hồ sơ hoàn tất.', 'Trước khi đổi máy, gỡ ứng dụng hoặc xóa dữ liệu, liên hệ người phụ trách để kiểm tra việc sao lưu. Không tự gửi ảnh hoặc mã qua kênh cá nhân.'],
    result: 'Có thể kiểm tra dữ liệu đã lưu trên thiết bị đang dùng. Máy khác không tự nhận dữ liệu này.',
    note: 'Không có bản sao lưu tự động trên máy chủ. Gỡ ứng dụng hoặc xóa dữ liệu có thể làm mất bản duy nhất.',
  },
  visitDetail: {
    title: 'Chi tiết lần khám',
    quick: ['Đối chiếu mã lần khám, ngày giờ và vết thương.', 'Chọn ảnh để xem đúng vết thương trong lần khám này.', 'Kiểm tra trạng thái phiếu trước khi mở lại hoặc điền tiếp.'],
    purpose: 'Tìm lại ảnh và phiếu của từng vết thương trong một lần khám.',
    steps: ['Đối chiếu mã bệnh nhân, mã lần khám và thời gian. Nếu có nhiều vết thương, chọn đúng vị trí và bên cơ thể.', 'Chạm ảnh cần xem. Nếu có “Ảnh đã được thay thế”, mở mục này để đối chiếu với ảnh cũ.', 'Chọn “Xem phiếu”, “Tiếp tục nhập” hoặc “Điền phiếu” tùy trạng thái và quyền hiện có.'],
    result: 'Có thể đối chiếu ảnh, nguồn số đo và phiếu của cùng một lần khám.',
    note: 'Nếu cùng ngày có nhiều lần khám, hãy phân biệt bằng mã lần khám và giờ bắt đầu.',
  },
  records: {
    title: 'Danh sách bệnh nhân',
    quick: [
      'Nhập mã bệnh nhân vào ô “Tìm theo mã”.',
      iosDemoScan ? 'Chạm biểu tượng mã vạch để quét mã thử nghiệm.' : 'Nếu có mã vạch bệnh viện, chạm biểu tượng mã vạch để quét.',
      'Đối chiếu mã trên hồ sơ trước khi chọn vết thương.',
    ],
    purpose: 'Tìm đúng hồ sơ để các lần khám của cùng một bệnh nhân được lưu cùng nhau. Mã bệnh nhân trong ứng dụng và mã vạch bệnh viện có thể khác nhau.',
    steps: [
      'Nếu đã biết mã bệnh nhân trong ứng dụng, nhập mã vào ô “Tìm theo mã”.',
      iosDemoScan ? 'Quét mã thử nghiệm đã liên kết trên iPhone này.' : 'Nếu chỉ có mã bệnh viện, mở trình quét bằng biểu tượng mã vạch rồi quét mã trên hồ sơ bệnh viện.',
      'Mở kết quả phù hợp. Kiểm tra mã bệnh nhân và danh sách vết thương trước khi ghi nhận lần khám.',
    ],
    result: 'Hồ sơ hiển thị các vết thương đã ghi nhận cho bệnh nhân vừa chọn.',
    note: 'Nếu không thấy hồ sơ, kiểm tra bộ lọc và danh sách đã lưu trữ trước khi quét lại.',
  },
  barcode: iosDemoScan ? {
    title: 'Quét mã bệnh nhân',
    quick: [
      'Chỉ dùng mã thử nghiệm, ví dụ DEMO-001.',
      'Đưa một mã vạch hoặc mã QR vào camera.',
      'Kiểm tra ảnh cắt và phần cuối mã trước khi lưu.',
    ],
    purpose: 'Thử tạo và tìm hồ sơ trên iPhone bằng Expo Go.',
    steps: [
      'Cho phép dùng camera. Quét một mã mẫu, sau đó chọn “Tạo hồ sơ” hoặc “Mở hồ sơ”.',
      'Để gắn mã vào hồ sơ có sẵn, mở mục “Mã thử nghiệm” trong hồ sơ và chọn “Liên kết mã thử nghiệm”.',
      'Trong Hình ảnh và Đánh giá, chỉ quét mã đã liên kết trên máy.',
    ],
    result: 'Quét lại cùng mã trên máy này để tìm hồ sơ đã liên kết.',
    note: 'Chỉ dùng mã giả. Ảnh được lưu trên máy một lần. Để xem hoặc thay ảnh, mở “Mã thử nghiệm” trong hồ sơ và quét lại đúng mã khi thay.',
  } : {
    title: 'Quét mã bệnh nhân',
    quick: [
      'Cho phép ứng dụng dùng camera khi được hỏi.',
      'Đưa trọn mã vạch bệnh viện vào khung rồi chọn nút quét.',
      'Kiểm tra mã bệnh nhân và hồ sơ tương ứng trước khi tiếp tục.',
    ],
    purpose: 'Dùng mã vạch bệnh viện để tìm hồ sơ trong ứng dụng. Khi liên kết mã với hồ sơ đang mở, cần kiểm tra cả mã và hồ sơ.',
    steps: [
      'Kiểm tra mã vạch thuộc đúng bệnh nhân. Giữ điện thoại ổn định để thấy rõ toàn bộ mã.',
      'Chọn “Quét mã” để tra cứu. Nếu đang gắn mã vào hồ sơ có sẵn, chọn “Quét và liên kết”.',
      'Đối chiếu kết quả với hồ sơ bệnh viện. Chỉ chọn “Quét và thay ảnh” khi cần cập nhật ảnh mã của chính bệnh nhân này.',
    ],
    result: 'Ứng dụng dùng mã đã đọc để nhận diện hồ sơ trong những lần khám tiếp theo.',
    note: 'Nếu thiết bị không hỗ trợ quét, tìm hồ sơ đã lưu bằng mã bệnh nhân trong ứng dụng.',
  },
  archive: {
    title: 'Hồ sơ đã lưu trữ',
    quick: [
      'Tìm hồ sơ bằng mã bệnh nhân.',
      'Mở hồ sơ và đối chiếu các vết thương đã ghi nhận.',
      'Nếu bệnh nhân tiếp tục theo dõi, khôi phục hồ sơ trước khi ghi nhận lần khám mới.',
    ],
    purpose: 'Tra cứu bệnh nhân đã được đưa ra khỏi danh sách đang theo dõi và sử dụng lại hồ sơ khi bệnh nhân quay lại.',
    steps: [
      'Mở “Hồ sơ đã lưu trữ” từ danh sách bệnh nhân. Nhập mã của hồ sơ cần tìm.',
      'Kiểm tra mã bệnh nhân, vị trí vết thương và lịch sử các lần khám. Nếu chỉ cần xem dữ liệu cũ, có thể dừng tại đây.',
      'Để tiếp tục theo dõi, chọn thao tác khôi phục và kiểm tra lại hồ sơ trong danh sách đang theo dõi.',
    ],
    result: 'Sau khi khôi phục, có thể mở lại hồ sơ từ danh sách bệnh nhân.',
    note: 'Tránh tạo thêm hồ sơ cho cùng một bệnh nhân chỉ vì hồ sơ cũ đã được lưu trữ.',
  },
  patient: {
    title: 'Hồ sơ bệnh nhân',
    quick: [
      'Kiểm tra mã bệnh nhân ở đầu màn hình.',
      'Tìm vết thương theo vị trí và mã vết thương.',
      'Mở vết thương đã có để theo dõi tiếp. Chỉ thêm vết thương khi ghi nhận tổn thương mới.',
    ],
    purpose: 'Chọn đúng tổn thương trong hồ sơ của bệnh nhân có một hoặc nhiều vết thương.',
    steps: [
      'Đối chiếu mã ở đầu màn hình với mã bệnh nhân cần khám.',
      'Đọc vị trí và bên cơ thể của từng vết thương. Nếu có nhiều vết ở gần nhau, mở từng vết để đối chiếu ảnh và mã.',
      'Mở vết thương đã ghi nhận để tiếp tục theo dõi. Với tổn thương mới, chọn “Thêm vết thương”.',
    ],
    result: 'Mỗi vết thương có mã riêng để phân biệt ảnh, phiếu đánh giá và phác đồ qua các lần khám.',
    note: 'Vết thương thay đổi kích thước qua các lần khám vẫn được theo dõi dưới cùng mã.',
  },
  wound: {
    title: 'Quản lý vết thương',
    quick: [
      'Đối chiếu mã bệnh nhân, mã vết thương và vị trí tổn thương.',
      'Mở “Ảnh” để xem bộ ảnh theo lần khám.',
      'Chọn “Đánh giá” để xem diễn biến hoặc “Phác đồ” để kiểm tra kế hoạch điều trị.',
    ],
    purpose: 'Xem toàn bộ quá trình theo dõi một vết thương mà không lẫn với tổn thương khác của cùng bệnh nhân.',
    steps: [
      'Kiểm tra vị trí ở tiêu đề. Đối chiếu mã bệnh nhân và mã vết thương ngay bên dưới.',
      'Trong thẻ “Ảnh”, tìm lần khám cần xem. Mở bộ ảnh để kiểm tra ảnh đại diện và các ảnh bổ sung.',
      'Chuyển sang “Đánh giá” để xem tình trạng đã ghi nhận hoặc “Phác đồ” để xem kế hoạch điều trị của vết thương này.',
    ],
    result: 'Ba thẻ cùng hiển thị dữ liệu của vết thương đang mở.',
    note: 'Muốn xem vết thương khác, quay về hồ sơ bệnh nhân và chọn lại theo mã và vị trí.',
  },
  location: {
    title: 'Thêm vết thương',
    quick: [
      'Chọn vùng cơ thể, vị trí và bên trái hoặc phải nếu được hỏi.',
      'Kiểm tra các vết thương đã có ở cùng vị trí.',
      'Ghi nguyên nhân và cho biết nguyên nhân đã được xác nhận hay chưa.',
    ],
    purpose: 'Tạo mục theo dõi riêng cho một tổn thương mới và tránh ghi nhận trùng một vết thương đã có.',
    steps: [
      'Kiểm tra hồ sơ bệnh nhân rồi chọn vùng cơ thể. Chọn vị trí cụ thể và bên cơ thể khi có lựa chọn này.',
      'Xem lại mô tả vị trí. Nếu ứng dụng hiển thị vết thương cùng vị trí, đối chiếu với tổn thương đang khám trước khi tiếp tục.',
      'Ghi nguyên nhân theo thông tin hiện có và chọn mức xác nhận tương ứng. Kiểm tra lại các thông tin trước khi hoàn tất.',
    ],
    result: 'Vết thương mới có mã riêng trong hồ sơ bệnh nhân.',
    note: 'Nếu nhận ra đây là vết đã theo dõi, quay lại và mở vết đó để giữ liền mạch lịch sử.',
  },
  select: {
    title: 'Chọn vết thương để chụp',
    quick: [
      'Tìm hồ sơ bằng mã bệnh nhân hoặc quét mã vạch.',
      'Đối chiếu mã và vị trí vết thương với tổn thương sắp chụp.',
      'Chạm “Chụp vết thương này” rồi kiểm tra lần khám khi được hỏi.',
    ],
    purpose: 'Gắn bộ ảnh sắp chụp với đúng bệnh nhân, vết thương và lần khám ngay từ đầu.',
    steps: [
      iosDemoScan ? 'Tìm bệnh nhân theo mã trong ứng dụng hoặc quét mã thử nghiệm.' : 'Tìm bệnh nhân theo mã trong ứng dụng hoặc dùng mã vạch bệnh viện. Kiểm tra hồ sơ tìm được.',
      'Đối chiếu vị trí và bên cơ thể. Nếu có nhiều vết ở gần nhau, kiểm tra thêm mã vết thương và ảnh cũ.',
      'Chạm “Chụp vết thương này”. Chọn “Thêm vào lần khám đang có” khi tiếp tục lần khám hiện tại hoặc “Bắt đầu lần khám mới” nếu đây là lần khám khác.',
    ],
    result: 'Buồng chụp mở với thông tin nhận diện của vết thương đã chọn.',
    note: 'Nếu thông tin ở đầu buồng chụp không khớp, quay lại chọn đúng vết thương trước khi chụp.',
  },
  capture: {
    title: 'Chụp ảnh',
    quick: [
      'Kiểm tra mã bệnh nhân, mã vết thương và lần khám.',
      `Giữ camera cách vết thương ${CAPTURE_DISTANCE}. Lấy trọn vết thương và tem nếu có.`,
      'Nên chụp 3–5 ảnh. Có thể chọn “Tiếp” ngay khi có 1 ảnh rõ.',
    ],
    purpose: 'Tạo một bộ ảnh cho một vết thương trong lần khám này. Từ bộ ảnh, bác sĩ chọn một ảnh đại diện để đo và gán nhãn.',
    steps: [
      'Đối chiếu thông tin ở đầu màn hình. Loại khỏi khung hình những chi tiết có thể nhận diện bệnh nhân.',
      `Giữ camera cách vết thương ${CAPTURE_DISTANCE}. Hướng ống kính vuông góc với bề mặt vết thương.`,
      'Kiểm tra độ rõ của bờ vết thương và các góc tem. Giữ máy ổn định rồi chạm nút chụp.',
      'Để dùng ảnh có sẵn, chọn “Thư viện”. Có thể chọn nhiều ảnh cùng lúc, tối đa 5 ảnh cho mỗi bộ.',
      'Kiểm tra các ảnh rồi chọn “Tiếp”. Nếu ứng dụng chưa nhận diện được vết thương, chọn “Khoanh thủ công” trên ảnh đại diện.',
    ],
    result: 'Nếu chỉ có 1 ảnh, ứng dụng tự chọn làm ảnh đại diện. Nếu có nhiều ảnh, hãy chọn ảnh rõ nhất.',
    note: 'Nếu chưa thể tiếp tục, kiểm tra số ảnh hợp lệ và chờ ứng dụng lưu xong ảnh vừa chụp.',
  },
  set: {
    title: 'Chọn ảnh đại diện',
    quick: [
      'Chạm từng ảnh thu nhỏ để xem ảnh lớn.',
      'Chọn ảnh rõ, thấy trọn bờ vết thương và đủ bốn góc tem nếu có.',
      'Chạm nút “Chọn ảnh này” để bắt đầu đo và gán nhãn.',
    ],
    purpose: 'Chọn một ảnh làm căn cứ cho đường viền, diện tích và vùng mô của vết thương trong lần khám.',
    steps: [
      'Chạm lần lượt vào các ảnh thu nhỏ. Kiểm tra độ nét của bờ vết thương trên ảnh lớn.',
      'Ưu tiên ảnh thấy trọn tổn thương. Nếu dùng tem để hiệu chuẩn, kiểm tra cả bốn góc tem đều rõ và nằm trong ảnh.',
      'Khi ảnh phù hợp đang hiển thị, chạm nút “Chọn ảnh này”. Kiểm tra lại phạm vi vết thương ở bước tiếp theo.',
    ],
    result: 'Chỉ ảnh đại diện được đo và gán nhãn. Các ảnh còn lại dùng để đối chiếu.',
    note: 'Nếu cần đổi ảnh đã đánh dấu, chọn “Giữ ảnh cũ” để giữ công việc hoặc “Đổi và đo lại” để bỏ hiệu chuẩn, đường viền, vùng mô và số đo trên ảnh cũ.',
  },
  fit: {
    title: 'Kiểm tra ảnh',
    quick: [
      'Kiểm tra xem toàn bộ bờ vết thương có nằm trong ảnh hay không.',
      'Nếu thấy đủ, chọn “Nằm trọn trong ảnh”. Khi khung vàng khớp với tem, chọn “Dùng ảnh này” để xác nhận cả ảnh và tem.',
      'Nếu thiếu bờ, chọn “Chỉ thấy một phần” và ưu tiên chụp lại.',
    ],
    purpose: 'Xác định ảnh có đủ thông tin để khoanh toàn bộ vết thương hay chỉ có thể dùng để tham khảo.',
    steps: [
      'Quan sát lần lượt toàn bộ bờ vết thương, nhất là những đoạn sát mép ảnh.',
      `Nếu thấy trọn bờ, chọn “Nằm trọn trong ảnh”. Kiểm tra khung vàng quanh tem ${FIXED_STAMP_LABEL}. Chọn “Dùng ảnh này” để xác nhận cả ảnh và tem.`,
      'Nếu khung lệch hoặc chưa tìm thấy tem, chọn “Chỉnh tem”. Nếu không dùng tem, chọn “Bỏ qua hiệu chuẩn” và lý do phù hợp.',
      'Nếu một phần bị cắt hoặc che khuất, chọn “Chỉ thấy một phần”. Chụp lại nếu có thể. Nếu cần giữ ảnh này, chọn “Lưu ảnh”.',
    ],
    result: 'Lựa chọn vừa xác nhận cho biết ảnh có bao quát toàn bộ vết thương hay không.',
    note: 'Không dùng phần nhìn thấy trong ảnh để suy ra diện tích toàn vết thương.',
  },
  calib: {
    title: 'Nhận diện tem',
    quick: [
      `Dùng tem ${FIXED_STAMP_LABEL}. Đợi ứng dụng tìm tem trên ảnh đại diện.`,
      'Chỉ chọn “Dùng ảnh này” khi khung vàng khớp với tem.',
      'Nếu khung lệch hoặc ứng dụng bỏ sót tem, chọn “Chỉnh tem”.',
    ],
    purpose: 'Lưu vị trí tem tham chiếu trên ảnh đại diện.',
    steps: [
      `Đặt tem vuông nền sáng ${FIXED_STAMP_LABEL} trong khung hình. Giữ đủ bốn góc, tránh lóa và che khuất.`,
      'Phóng to để kiểm tra khung vàng. Khi khung trùng với mép tem, chọn “Dùng ảnh này”.',
      'Chọn “Chỉnh tem” để kéo các góc cho khớp. Nếu chưa có khung, chạm lần lượt bốn góc theo một chiều quanh tem. Khi đủ bốn góc, chạm trên ảnh sẽ dời góc gần nhất.',
      'Sau khi chỉnh thủ công, chọn “Xác nhận tem” để dùng ảnh hoặc “Hủy” để giữ nguyên vị trí cũ.',
      'Nếu không thể dùng tem, chọn “Bỏ qua hiệu chuẩn” rồi chọn lý do phù hợp.',
    ],
    result: 'Ứng dụng lưu vị trí tem đã xác nhận hoặc lý do không sử dụng tem.',
    note: `Nếu tem khác cỡ ${FIXED_STAMP_LABEL}, chọn “Bỏ qua hiệu chuẩn” rồi chọn “Tem không sử dụng được”. Số đo từ tem là ước tính chưa kiểm chứng.`,
  },
  target: {
    title: 'Chọn điểm trên vết thương',
    quick: [
      'Xác định vết thương cần theo dõi nếu ảnh có nhiều tổn thương.',
      'Chạm vào một điểm bên trong vết thương. Chạm lại để đổi vị trí.',
      'Kiểm tra điểm vừa đặt rồi chọn “Xác nhận điểm”.',
    ],
    purpose: 'Đánh dấu tổn thương cần khoanh trên ảnh đại diện, đặc biệt khi có nhiều vết thương gần nhau.',
    steps: [
      'Đối chiếu vị trí tổn thương trong ảnh với vị trí đã ghi trong hồ sơ. Phóng to nếu khó phân biệt các bờ.',
      'Chạm vào vùng nằm rõ bên trong vết thương cần theo dõi. Tránh đặt điểm trên bờ hoặc vùng da xung quanh.',
      'Kiểm tra dấu chấm trên ảnh. Nếu chưa đúng, chạm lại vào vị trí mới rồi chọn “Xác nhận điểm”.',
    ],
    result: 'Điểm đã chọn giúp xác định vết thương cần khoanh.',
    note: 'Nếu đổi điểm sau khi đã khoanh, kiểm tra lại đường viền trước khi lưu.',
  },
  head: {
    title: 'Xác định hướng đầu',
    quick: [
      'Xác định phía đầu bệnh nhân trên ảnh.',
      'Chạm về phía đó và kéo đầu mũi tên để chỉnh hướng.',
      'Chọn “Xác nhận hướng” hoặc “Bỏ qua hướng đầu” nếu không xác định được.',
    ],
    purpose: 'Ghi lại hướng cơ thể của bệnh nhân trên ảnh để người xem có thể nhận biết tư thế khi chụp.',
    steps: [
      'Dựa vào tư thế bệnh nhân lúc chụp để xác định phía đầu trên ảnh. Phía này có thể nằm bên trái, bên phải hoặc phía dưới màn hình.',
      'Chạm lên ảnh về phía đầu bệnh nhân. Quan sát chiều mũi tên vừa xuất hiện.',
      'Kéo đầu mũi tên để chỉnh lại nếu cần. Chọn “Xác nhận hướng” khi mũi tên chỉ đúng chiều.',
    ],
    result: 'Mũi tên biểu thị hướng về phía đầu bệnh nhân trên ảnh đại diện.',
    note: 'Nếu không xác định được tư thế lúc chụp, chọn “Bỏ qua hướng đầu” thay vì đoán hướng.',
  },
  outline: {
    title: 'Đường viền',
    quick: [
      'Kiểm tra đường viền gợi ý. Nếu cần, chọn “Chỉnh đường viền” hoặc “Khoanh thủ công”.',
      'Đặt các điểm dọc theo bờ vết thương rồi chọn “Khép viền”, hoặc vẽ một nét về điểm đầu.',
      'Kiểm tra đường vừa vẽ rồi chọn “Lưu đường viền”.',
    ],
    purpose: 'Khoanh ranh giới toàn vết thương để xác định vùng đo diện tích và giới hạn các vùng mô.',
    steps: [
      'Nếu đường gợi ý bám đúng bờ, chọn “Xác nhận đường viền”. Nếu chưa khớp, chọn “Chỉnh đường viền”. Khi chưa có gợi ý, chọn “Khoanh thủ công”.',
      'Đặt các điểm liên tiếp dọc bờ rồi chọn “Khép viền”. Nếu vẽ tự do, đưa nét vẽ trở về gần điểm bắt đầu.',
      'Chạm một điểm rồi chọn “Xóa điểm”. Giữ lại ít nhất ba điểm. “Thêm điểm” chèn điểm sau điểm đang chọn hoặc trên cạnh dài nhất nếu chưa chọn điểm.',
      'Khi chỉnh viền, chọn “Mở rộng đường viền” rồi chạm sát phía ngoài để thêm phần thiếu. Chọn “Loại vùng” rồi chạm sát phía trong để bỏ phần thừa.',
      'Kiểm tra đường khép kín, không tự cắt và bao quanh điểm đã chọn. Chọn “Lưu đường viền” sau khi chỉnh.',
    ],
    result: 'Đường viền đã xác nhận xác định vùng dùng để tính diện tích khi ảnh có đủ thông tin hiệu chuẩn.',
    note: 'Nếu chưa xác định được bờ, chọn “Tiếp tục, chưa có đường viền” khi tùy chọn này xuất hiện.',
  },
  tissue: {
    title: 'Gán vùng mô',
    quick: [
      'Chọn một loại mô rồi chọn “Khoanh vùng”.',
      'Kéo các điểm của vùng mẫu sát bờ mô bên trong vết thương rồi xác nhận.',
      'Chọn “Thêm vùng mô” để khoanh tiếp hoặc “Tiếp tục” khi đã hoàn tất.',
    ],
    purpose: 'Đánh dấu vị trí từng loại mô trên ảnh đại diện. Mỗi lần khoanh chỉ gán một loại mô cho vùng đang vẽ.',
    steps: [
      'Chọn loại mô cần đánh dấu và chọn “Khoanh vùng”. Xác định ranh giới của một vùng mô bên trong đường viền toàn vết thương.',
      'Kéo các điểm của vùng mẫu đến sát bờ mô. Có thể khoanh lại bằng điểm hoặc vẽ tự do. Kiểm tra loại mô và hình vừa vẽ rồi xác nhận vùng đó.',
      'Chạm một vùng đã lưu để chỉnh bờ. Khi đang chỉnh, chạm nút ba chấm để đổi loại mô hoặc xóa riêng vùng đó.',
      'Chọn “Thêm vùng mô” nếu còn vùng khác. Có thể giữ loại mô cũ hoặc chọn loại khác trước khi khoanh. Chọn “Tiếp tục” khi xong.',
    ],
    result: 'Ảnh hiển thị các vùng đã xác nhận để bác sĩ kiểm tra trước khi lưu.',
    note: 'Nếu chưa khoanh vùng mô, tỷ lệ mô chưa được xác định. Không mặc định tỷ lệ là 0%.',
  },
  verify: {
    title: 'Kiểm tra số đo',
    quick: [
      'Kiểm tra đường viền và nguồn gốc của số đo diện tích.',
      'Nếu đã đo độc lập, nhập diện tích toàn vết thương theo cm² và chọn phương pháp đo.',
      'Kiểm tra đơn vị trước khi lưu. Để trống nếu chưa đo.',
    ],
    purpose: 'Phân biệt số đo bác sĩ thu được từ một phương pháp độc lập với giá trị ứng dụng ước tính trên ảnh.',
    steps: [
      'Kiểm tra đường viền trên ảnh. Chạm dòng cần sửa để quay lại đúng bước. Kiểm tra lại sau khi chỉnh.',
      'Đọc nguồn ghi bên cạnh từng giá trị. Nếu đã đo độc lập, nhập diện tích toàn vết thương theo cm² và phương pháp đã dùng.',
      'Đối chiếu số vừa nhập với kết quả đo ban đầu. Chọn “Lưu số đo” khi đã kiểm tra xong.',
    ],
    result: 'Số đo nhập tay có thông tin về phương pháp đo để người xem phân biệt với giá trị ước tính.',
    note: 'Nếu chưa đo độc lập, để trống. Không chép giá trị ước tính từ ảnh vào ô số đo độc lập.',
  },
  review: {
    title: 'Xem lại và lưu bộ ảnh',
    quick: [
      'Kiểm tra mã bệnh nhân, vết thương, lần khám và ảnh đại diện.',
      'Chọn “Sửa” tại mục cần điều chỉnh.',
      'Chọn “Lưu và đánh giá” để lập phiếu ngay hoặc “Chỉ lưu ảnh” để đánh giá sau.',
    ],
    purpose: 'Kiểm tra lần cuối trước khi gắn bộ ảnh và các nhãn vào lần khám của bệnh nhân.',
    steps: [
      'Đối chiếu thông tin ở đầu màn hình với hồ sơ. Xem lại ảnh đại diện, đường viền, diện tích và các vùng mô đã đánh dấu.',
      'Chọn “Sửa” ở mục chưa đúng. Sau khi chỉnh, trở về màn xem lại và kiểm tra những mục ứng dụng yêu cầu xác nhận lại.',
      'Chọn “Lưu và đánh giá” để mở phiếu ngay. Nếu chưa đánh giá, chọn “Chỉ lưu ảnh”.',
    ],
    result: 'Sau khi lưu thành công, bộ ảnh nằm trong lịch sử của vết thương. Có thể tiếp tục lập phiếu từ “Cần đánh giá”.',
    note: 'Nếu có cảnh báo thay bộ ảnh, kiểm tra kỹ ngày khám và bộ ảnh sẽ bị thay trước khi đồng ý.',
  },
  edit: {
    title: 'Lưu nhãn đã sửa',
    quick: [
      'Đối chiếu ảnh gốc với đường viền và vùng mô vừa chỉnh.',
      'Kiểm tra các mục cần xác nhận lại sau khi sửa.',
      'Chọn “Lưu nhãn” rồi xem lại phiếu liên quan nếu ứng dụng yêu cầu.',
    ],
    purpose: 'Cập nhật phần đánh dấu trên ảnh đại diện của một lần khám đã có mà không tạo thêm lần khám mới.',
    steps: [
      'Kiểm tra ngày khám và mã vết thương. Mở phần cần chỉnh rồi đối chiếu với ảnh gốc.',
      'Sau khi sửa đường viền, kiểm tra lại từng vùng mô. Xử lý các mục được đánh dấu cần xác nhận lại.',
      'Chọn “Lưu nhãn”. Nếu bộ ảnh có phiếu cần xác nhận lại, mở phiếu và đối chiếu với số đo mới trước khi xác nhận.',
    ],
    result: 'Nhãn đã chỉnh được ghi nhận cho ảnh đại diện sau khi lưu thành công.',
    note: 'Lưu nhãn và xác nhận lại phiếu là hai thao tác riêng. Kiểm tra trạng thái của phiếu trước khi rời hồ sơ.',
  },
  album: {
    title: 'Album ảnh',
    quick: [
      'Trong “Hình ảnh”, tìm theo mã bệnh nhân hoặc lọc theo khoảng thời gian chụp.',
      'Mở bộ ảnh đúng vị trí vết thương và lần khám.',
      'Vuốt ngang hoặc chọn ảnh thu nhỏ. Chạm ảnh lớn để xem toàn màn hình.',
    ],
    purpose: 'Tìm lại ảnh của một lần khám và phân biệt ảnh dùng để đo với các ảnh bổ sung trong cùng bộ.',
    steps: [
      'Mở “Hình ảnh”. Nhập mã bệnh nhân hoặc lọc theo khoảng thời gian chụp. Nếu kết quả trống, kiểm tra lại bộ lọc đang dùng.',
      'Đối chiếu mã vết thương, vị trí và ngày khám trên kết quả trước khi mở bộ ảnh.',
      'Chọn ảnh có dấu sao để đối chiếu số đo. Chọn “Xem chi tiết” ở cuối màn hình để mở thông tin ảnh.',
      'Mở ảnh toàn màn hình. Tách hai ngón để phóng to, kéo để xem phần khác và chụm hai ngón để thu nhỏ. Khi xem ảnh, chạm một lần để ẩn hoặc hiện các nút. Chọn 1× để vuốt sang ảnh khác.',
    ],
    result: 'Các ảnh bổ sung cung cấp góc nhìn khác của cùng vết thương. Số đo của bộ ảnh gắn với ảnh đại diện.',
    note: 'Khi đổi ảnh đại diện, kiểm tra yêu cầu đo lại và xác nhận lại phiếu đánh giá.',
  },
  assess: {
    title: 'Đánh giá vết thương',
    quick: [
      'Mở “Cần đánh giá” và chọn bộ ảnh đúng vết thương, đúng lần khám.',
      'Điền các mục bắt buộc. Mở “Đánh giá bổ sung” nếu cần.',
      'Chọn “Lưu phiếu” để hoàn tất hoặc “Lưu nháp” để tiếp tục sau.',
    ],
    purpose: 'Mỗi phiếu ghi nhận tình trạng của một vết thương trong một lần khám. Bác sĩ chỉ cần đánh giá một lần cho cả bộ ảnh.',
    steps: [
      'Trong “Cần đánh giá”, chọn bộ ảnh theo mã bệnh nhân, vị trí vết thương và ngày khám. Nếu đã có bản nháp, mở lại để tiếp tục.',
      'Kiểm tra số đo trên ảnh đại diện rồi điền các mục bắt buộc. Mở “Đánh giá bổ sung” nếu cần ghi thêm thông tin.',
      'Xem lại nội dung và chọn “Lưu phiếu”. Nếu chưa hoàn tất, chọn “Lưu nháp”.',
    ],
    result: 'Có thể xem lại phiếu đã hoàn thành trong thẻ “Đã đánh giá”.',
    note: 'Ứng dụng ghi nhận đánh giá của bác sĩ. Các số đo trên ảnh không tự xác định tình trạng vết thương.',
  },
  comparison: {
    title: 'So sánh ảnh theo lần khám',
    quick: ['Mở lần khám và chọn đúng vết thương.', 'Chọn “So sánh hai ảnh trong lần khám này” hoặc “So sánh hai lần khám” khi có.', 'Kiểm tra ngày và mã vết thương của từng ảnh.'],
    purpose: 'Đối chiếu các ảnh trong cùng lần khám hoặc ở hai thời điểm khác nhau.',
    steps: ['Từ chi tiết lần khám, mở vết thương cần xem. Kiểm tra vị trí và bên cơ thể.', 'Để đối chiếu các góc chụp, chọn “So sánh hai ảnh trong lần khám này”. Để xem thay đổi theo thời gian, chọn “So sánh hai lần khám”.', 'Đối chiếu ngày, ảnh đại diện và nguồn số đo trước khi đọc kết quả.'],
    result: 'Có thể xem hai ảnh của cùng vết thương khi có đủ dữ liệu.',
    note: 'Hai ảnh có thể khác góc chụp và tỷ lệ. Không suy ra diện tích chỉ từ kích thước hiển thị.',
  },
  history: {
    title: 'Diễn biến vết thương',
    quick: [
      'Kiểm tra mã vết thương và ngày khám.',
      'Đọc trạng thái phiếu và đối chiếu số đo với lần trước nếu có.',
      'Mở bản nháp để tiếp tục hoặc kiểm tra lại phiếu khi có yêu cầu xác nhận.',
    ],
    purpose: 'Theo dõi diễn biến của một vết thương qua các lần khám và nhận biết phiếu nào còn cần xử lý.',
    steps: [
      'Mở thẻ “Đánh giá” trong hồ sơ vết thương. Kiểm tra ngày của lần khám đang xem.',
      'Đọc số đo và mốc so sánh. Phân biệt thay đổi so với lần đo trước và thay đổi so với lần đo đầu.',
      'Nếu phiếu còn nháp, mở để tiếp tục. Nếu có yêu cầu đo lại ảnh đại diện, hoàn thành bước đo trước khi xác nhận lại đánh giá.',
    ],
    result: 'Trạng thái bên cạnh lần khám cho biết phiếu đã lưu hay còn cần bác sĩ xử lý.',
    note: 'Khi thiếu số đo để so sánh, chưa thể kết luận diện tích không đổi.',
  },
  size: {
    title: 'Diện tích và nền vết thương',
    quick: [
      'Đối chiếu diện tích và nguồn số đo với ảnh đại diện.',
      'Nếu đường viền chưa đúng, chọn “Chỉnh đường viền”.',
      'Kiểm tra bờ vết thương và vùng mô. Nếu chưa khoanh vùng, tỷ lệ mô chưa được xác định.',
    ],
    purpose: 'Kiểm tra dữ liệu trên ảnh đại diện trước khi ghi nhận diện tích và tình trạng nền vết thương vào phiếu.',
    steps: [
      'Đọc diện tích và nguồn số đo. Phân biệt giá trị tạm tính với kết quả bác sĩ đã xác nhận.',
      'Nếu cần sửa đường viền, chọn “Chỉnh đường viền”. Sau khi trở về phiếu, kiểm tra lại các giá trị đã thay đổi.',
      'Đối chiếu các vùng mô với ảnh, chỉnh vùng nếu cần và hoàn thành các tiêu chí về bờ và nền vết thương đang hiển thị.',
    ],
    result: 'Phiếu thể hiện thông tin diện tích và tình trạng mô đã ghi nhận cho lần khám.',
    note: 'Không điền 0% chỉ vì chưa có vùng mô được khoanh trên ảnh.',
  },
  exudate: {
    title: 'Dịch tiết và da quanh vết thương',
    quick: [
      'Chọn lượng dịch tiết quan sát được.',
      'Nếu có dịch, ghi nhận tính chất dịch theo các lựa chọn trên phiếu.',
      'Chọn những biểu hiện đã quan sát ở da quanh vết thương. Mở “Đánh giá bổ sung” nếu cần.',
    ],
    purpose: 'Ghi riêng đặc điểm dịch tiết và tình trạng da quanh vết thương trong lần khám hiện tại.',
    steps: [
      'Chọn mức lượng dịch tiết phù hợp với quan sát của bác sĩ. Kiểm tra các trường hiện ra sau khi chọn.',
      'Khi có dịch tiết, ghi nhận tính chất dịch theo các lựa chọn trên phiếu. Nếu thay đổi lượng dịch, kiểm tra lại mục này.',
      'Xem xét từng biểu hiện ở vùng da xung quanh. Chọn các biểu hiện đã ghi nhận và mở “Đánh giá bổ sung” khi cần.',
    ],
    result: 'Các lựa chọn được tổng hợp trong phần xem lại của phiếu đánh giá.',
    note: 'Danh sách tiêu chí có thể khác nhau giữa các khoa. Ưu tiên hoàn thành các mục bắt buộc đang hiển thị.',
  },
  symptom: {
    title: 'Triệu chứng và diễn biến',
    quick: [
      'Chọn nguồn thông tin và ghi mức đau theo thang 0–10.',
      'Ghi nhận các dấu hiệu nghi nhiễm trùng đã quan sát.',
      'So sánh với lần khám trước. Nếu chưa thể so sánh, chọn “Chưa đủ dữ liệu”.',
    ],
    purpose: 'Ghi lại triệu chứng trong lần khám và nhận định của bác sĩ về diễn biến so với lần trước.',
    steps: [
      'Chọn “Nguồn thông tin” phù hợp. Khi ghi mức đau, 0 tương ứng với không đau và 10 là mức đau nhất có thể.',
      'Kiểm tra các dấu hiệu đã ghi ở bước trước rồi hoàn thành mục dấu hiệu nghi nhiễm trùng trên phiếu.',
      'Đối chiếu thông tin của cùng vết thương ở hai lần khám. Chọn mức diễn biến phù hợp hoặc “Chưa đủ dữ liệu” khi chưa thể so sánh.',
    ],
    result: 'Phiếu ghi nhận triệu chứng và nhận định diễn biến của lần khám đang thực hiện.',
    note: 'Nếu là lần đánh giá đầu tiên, tránh dùng lựa chọn “Ổn định” khi chưa có dữ liệu để so sánh.',
  },
  finish: {
    title: 'Xem lại đánh giá',
    quick: [
      'Mở các mục được đánh dấu còn thiếu để bổ sung.',
      'Chọn hướng theo dõi. Nếu chưa ấn định ngày tái đánh giá, chọn “Chưa xác định”.',
      'Chọn “Lưu phiếu” để hoàn tất hoặc “Lưu nháp” để làm tiếp sau.',
    ],
    purpose: 'Rà soát nội dung của cả phiếu và phân biệt việc lưu một bản đang làm dở với xác nhận kết quả chính thức.',
    steps: [
      'Kiểm tra đúng vết thương và lần khám. Mở từng mục cần sửa, bổ sung thông tin rồi quay lại màn xem lại.',
      'Chọn “Hướng theo dõi”. Trong “Ngày tái đánh giá”, chọn thời điểm phù hợp hoặc “Chưa xác định” nếu chưa ấn định ngày.',
      'Chọn “Lưu phiếu” khi đã hoàn tất. Nếu cần bổ sung sau, chọn “Lưu nháp”.',
    ],
    result: 'Phiếu đã xác nhận nằm trong “Đã đánh giá”. Bản nháp vẫn cần được hoàn thành.',
    note: 'Nếu lưu không thành công, kiểm tra thông báo và thử lưu lại trước khi rời màn hình.',
  },
  plan: {
    title: 'Phác đồ',
    quick: [
      'Đối chiếu mã bệnh nhân, vết thương và thời gian áp dụng.',
      'Kiểm tra lịch, thông số và lý do thay đổi nếu đang chỉnh phác đồ.',
      'Xem lại nội dung trước khi xác nhận và lưu. Chọn “Lưu nháp” nếu chưa hoàn tất.',
    ],
    purpose: 'Tạo phác đồ cho một vết thương hoặc cập nhật thông số của phác đồ hiện có theo chỉ định của bác sĩ.',
    steps: [
      'Trong thẻ “Phác đồ”, kiểm tra đợt đang theo dõi. Chọn tạo phác đồ mới hoặc đổi thông số theo mục đích.',
      'Kiểm tra vết thương, thời gian áp dụng và trạng thái. Nhập lịch và thông số theo chỉ định. Khi chỉnh sửa, ghi lý do thay đổi.',
      'Xem lại lịch và thông số. Đọc thông báo về trạng thái áp dụng, xác nhận khi thông tin đã đúng rồi chọn “Lưu phác đồ” hoặc nút lưu phiên bản.',
    ],
    result: 'Khi lưu thành công, phác đồ hoặc phiên bản mới được ghi nhận với trạng thái đã chọn.',
    note: '“Lưu nháp” dành cho nội dung cần tiếp tục chỉnh sửa trước khi xác nhận.',
  },
  errors: {
    title: 'Lỗi thường gặp',
    quick: [
      'Đọc thông báo tại bước đang làm.',
      'Chỉ cần 1 ảnh hợp lệ để tiếp tục. Khuyến nghị 3–5 ảnh cho mỗi vết thương.',
      'Nếu lưu thất bại, giữ màn hình đang mở và thử lại sau khi xử lý nguyên nhân.',
    ],
    purpose: 'Tìm cách xử lý theo thông báo đang hiển thị để có thể tiếp tục công việc mà không bỏ sót dữ liệu chưa lưu.',
    steps: [
      'Xác định thao tác vừa thực hiện, chẳng hạn mở camera, chọn ảnh, đo hoặc lưu. Đọc thông báo trước khi rời màn hình.',
      'Nếu chưa chuyển được bước, kiểm tra số ảnh hợp lệ, ảnh đại diện hoặc các trường bắt buộc đang được đánh dấu.',
      'Nếu ứng dụng báo sự cố, tìm thông báo tương ứng trong bảng bên dưới. Làm theo cách xử lý rồi thử lại thao tác vừa thực hiện.',
    ],
    result: 'Kiểm tra thao tác đã hoàn tất và ứng dụng không còn báo lỗi trước khi tiếp tục.',
    note: 'Nếu lỗi vẫn còn, ghi lại bước và thông báo để báo cho nhóm hỗ trợ. Tránh gửi kèm thông tin nhận diện bệnh nhân.',
  },
} as const satisfies Record<StepName, Lesson> & Record<string, Lesson>;
export type Topic = keyof typeof lessons;
export const captureTopics = ['capture', 'set', 'fit', 'calib', 'target', 'head', 'outline', 'tissue', 'verify', 'review', 'edit'] as const;
export const groups = [
  ['Bắt đầu sử dụng', 'compass-outline', ['start']],
  ['Bệnh nhân', 'people-outline', ['records', 'barcode', 'patient', 'archive']],
  ['Vết thương và lần khám', 'bandage-outline', ['wound', 'location', 'position', 'select', 'visit', 'visitDetail']],
  ['Chụp ảnh và gán nhãn', 'scan-outline', [...captureTopics, 'draft', 'tools', 'region']],
  ['Đánh giá', 'assessment-list', ['assess', 'size', 'exudate', 'symptom', 'finish']],
  ['Theo dõi diễn biến', 'trending-up-outline', ['history', 'comparison']],
  ['Album ảnh', 'images-outline', ['album', 'photo']],
  ['Thông báo', 'notifications-outline', ['notifications']],
  ['Thiết bị', 'plasma-device', ['devices', 'deviceLog']],
  ['Phác đồ', 'document-text-outline', ['plan']],
  ['Khảo sát và góp ý', 'chatbox-ellipses-outline', ['experience', 'criteria']],
  ['Lưu trữ và bảo vệ dữ liệu', 'lock-closed-outline', ['storage']],
  ['Lỗi thường gặp', 'help-buoy-outline', ['errors']],
] as const satisfies readonly (readonly [string, string, readonly Topic[]])[];

export function findHelp(query: string) {
  const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replaceAll('đ', 'd');
  const q = fold(query.trim());
  return groups.flatMap(([title, , ids]) => ids.filter(id => {
    const { title: name, quick, purpose, steps, result, note } = lessons[id];
    const issues = id === 'errors' ? doctorIssues.flatMap(x => [x.problem, x.meaning, x.fix]) : [];
    return fold([title, name, ...quick, purpose, ...steps, result, note, ...issues].join(' ')).includes(q);
  }));
}
