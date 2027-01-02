import { FIXED_STAMP_LABEL } from '../measure/stampCalibration';
import { demoBarcodeMode } from '../patient/barcodeVault';
import { stampRule } from '../capture/protocol';
import { CAPTURE_DISTANCE } from '../capture/readiness';
import type { StepName } from '../capture/captureSteps';
import { ISSUES } from '../errorCatalog';
import type { Lesson } from './helpBook';

export const doctorIssues = ISSUES.filter((issue) => issue.who !== 'patient').map((issue) => ({
  ...issue,
  actions: issue.actions.filter((action) => action !== 'pick_library'),
}));

const scrollFilters =
  'Cuộn xuống để thu gọn bộ lọc. Chạm biểu tượng bộ lọc trên thanh tiêu đề để đổi tiêu chí. Cuộn lên để hiện lại hàng lọc nhanh.';

// Trợ giúp nhanh chỉ hiển thị quick. Bài đầy đủ có quy trình và kết quả riêng.
export const lessons = {
  deviceLog: {
    title: 'Máy plasma và nhật ký',
    quick: [
      'Kiểm tra mã máy, số sê-ri và bệnh nhân đang giữ máy trong “Tổng quan”.',
      'Chọn “Nhật ký” để xem các phiên sử dụng và lịch sử máy.',
      'Kiểm tra thời điểm đồng bộ trước khi đối chiếu số phiên.',
    ],
    purpose: 'Phân biệt thông tin về máy với dữ liệu sử dụng của bệnh nhân đang giữ máy.',
    steps: [
      'Trong “Tổng quan”, kiểm tra trạng thái máy, các báo cáo sự cố và lần đồng bộ gần nhất.',
      'Trong “Nhật ký”, xem số lần điều trị trong 7 ngày gần nhất. Đối chiếu thời gian, thời lượng và trạng thái của từng phiên.',
      'Mở “Xem thêm” nếu có nhiều phiên. Xem “Lịch sử máy” để tra cứu các sự kiện giao máy, thu hồi và xử lý lỗi.',
    ],
    result: 'Có thể tra cứu thời điểm và trạng thái của các phiên đã ghi nhận.',
    note: 'Ngày chưa đồng bộ không đồng nghĩa với ngày không sử dụng. Khi máy chưa được giao, danh sách phiên của bệnh nhân trước không hiển thị.',
  },
  devices: {
    title: 'Tìm và kiểm tra máy',
    quick: [
      'Nhập mã máy hoặc số sê-ri. Có thể chạm biểu tượng mã vạch để quét mã máy.',
      'Chạm nút ba chấm và chọn “Máy báo lỗi” để xem các máy đang báo lỗi.',
      'Chạm vào máy cần xem để mở thông tin và nhật ký.',
    ],
    purpose: 'Tìm đúng máy và xem trạng thái đang ghi nhận trong ứng dụng.',
    steps: [
      'Nhập mã máy hoặc số sê-ri vào ô “Tìm máy”. Khi quét, đưa một mã máy hoặc số sê-ri vào khung.',
      'Chạm biểu tượng bộ lọc để chọn trạng thái máy. Để xem nhanh các máy có lỗi, chạm nút ba chấm rồi chọn “Máy báo lỗi”.',
      'Chọn máy, đối chiếu mã máy và số sê-ri trước khi xem nhật ký hoặc báo cáo sự cố.',
      'Quay lại danh sách, chạm nút ba chấm và chọn “Tất cả máy” để xóa từ khóa và bộ lọc.',
    ],
    result: 'Màn chi tiết máy hiển thị thông tin của máy đã chọn.',
    note: 'Nếu không quét được, chọn “Nhập mã thủ công”. Nếu tìm thấy nhiều máy, đối chiếu số sê-ri.',
  },
  notifications: {
    title: 'Trang chủ và Việc cần làm',
    quick: [
      'Xem khối “Làm trước” trước tiên: báo cáo bất thường, bản ghi chờ xem và máy báo lỗi.',
      'Chạm một dòng trong “Việc cần làm” để mở đúng chỗ đang dở.',
      'Dùng nút ở đầu màn để bắt đầu với một bệnh nhân.',
    ],
    purpose: 'Biết việc nào cần làm trước và mở thẳng tới việc đó.',
    steps: [
      'Mở “Trang chủ”. Khối “Làm trước” chỉ hiện khi có báo cáo bất thường, bản ghi chờ xem hoặc máy báo lỗi.',
      'Có dòng “Báo phác đồ sai vết” thì mở báo cáo, đối chiếu ảnh vết, rồi chọn “Sai vết, kết thúc phác đồ” hoặc “Phác đồ đúng vết”. Bệnh nhân chưa nạp được phác đồ cho tới khi có câu trả lời.',
      'Danh sách “Việc cần làm” gồm lần khám chưa hoàn tất, ảnh cần chụp lại, bộ ảnh thiếu phiếu, ảnh chưa đủ nhãn và vết cần tái khám. Nhóm không có việc thì không hiện.',
      'Mở màn “Việc cần làm” để xem đủ danh sách và các việc đang chờ bệnh nhân, chẳng hạn chưa đọc phác đồ.',
      'Xong việc, quay lại danh sách để kiểm tra.',
    ],
    result: 'Việc đã xong tự rời khỏi danh sách.',
    note: 'Mở một việc chưa có nghĩa là đã xử lý xong.',
  },
  start: {
    title: 'Bắt đầu sử dụng',
    quick: [
      'Chọn vai trò “Bác sĩ” trên điện thoại thử nghiệm.',
      'Ở “Trang chủ”, quét mã bệnh nhân hoặc chọn hồ sơ trong “Bệnh nhân”.',
      'Kiểm tra đúng bệnh nhân và vị trí vết thương trước khi chụp.',
    ],
    purpose: 'Ghi nhận một vết thương từ lúc chọn hồ sơ đến lúc lưu phiếu.',
    steps: [
      'Trên bản trình diễn, chỉ dùng hồ sơ, mã và ảnh thử nghiệm. Không nhập thông tin nhận diện bệnh nhân thật.',
      'Mở đúng hồ sơ, chọn vết thương đang theo dõi hoặc thêm vết thương mới. Kiểm tra bên cơ thể.',
      'Chọn “Chụp lần khám mới”: chụp ảnh, kiểm tra viền, gán vùng mô rồi điền phiếu. Phiếu được lưu cùng ảnh.',
      'Trong buồng chụp, xem minh họa rồi chạm “Đã hiểu” để thao tác. Mở nút ba chấm để bật hoặc tắt “Hướng dẫn thao tác” hoặc xem lại. “Xem từ đầu” mở các bước minh họa và giữ nguyên ảnh đang làm.',
      'Chạm biểu tượng dấu hỏi để xem hướng dẫn cho bước hiện tại. Để làm tiếp lần khám đang dở, mở “Trang chủ”.',
    ],
    result:
      'Mở lại lần khám trong hồ sơ để xem ảnh và phiếu. Danh sách “Hình ảnh” và “Đánh giá” nằm trong menu ba chấm của “Bệnh nhân”.',
    note: 'Bản trình diễn chỉ lưu dữ liệu trên điện thoại này. Việc chọn vai trò không xác thực danh tính người dùng.',
  },
  visit: {
    title: 'Bộ ảnh theo thời gian',
    quick: [
      'Chọn đúng bệnh nhân và vết thương.',
      'Chụp đủ 5 ảnh rồi chọn ảnh đại diện.',
      'Mở lịch sử để xem từng bộ theo ngày giờ chụp.',
    ],
    purpose: 'Phân biệt các bộ ảnh của một vết thương, kể cả khi chụp nhiều lần trong ngày.',
    steps: [
      'Chọn “Chụp lần khám mới” để ghi nhận tại thời điểm khác. Mỗi bộ mới có một phiếu riêng.',
      'Trong khi chụp, chọn ảnh chưa đạt và chụp lại để thay riêng ảnh đó.',
      'Mở lịch sử và chọn thời điểm cần xem để đối chiếu ảnh, số đo và phiếu.',
    ],
    result: 'Mỗi bộ được xếp theo giờ chụp sớm nhất trong 5 ảnh đã lưu.',
    note: 'Ảnh bìa dùng để hiển thị. Ảnh đại diện gắn với số đo và nhãn. Khi đổi ảnh đại diện, kiểm tra lại số đo và phiếu. Thời điểm chụp được giữ nguyên.',
  },
  draft: {
    title: 'Lần khám chưa hoàn tất',
    quick: [
      'Ảnh, đường viền, vùng mô và phiếu tự lưu trong lúc làm.',
      'Nếu phải dừng, mở menu ba chấm và chọn “Thoát, làm tiếp sau”.',
      'Mở lại từ “Trang chủ” hoặc nút “Làm tiếp lần khám” trong hồ sơ.',
    ],
    purpose: 'Dừng giữa chừng khi có việc gấp mà không mất phần đã làm.',
    steps: [
      'Một lần khám gồm chụp ảnh, kiểm tra viền, gán vùng mô và điền phiếu. Làm liền các bước để phiếu được lưu cùng ảnh.',
      'Khi thoát, ứng dụng hỏi lại và ghi “Chưa hoàn tất”. Nếu báo chưa lưu được, chọn “Thử lưu lại” trước khi thoát.',
      'Ở “Trang chủ”, chạm dòng “Lần khám chưa hoàn tất”. Ứng dụng mở đúng bước đang dở.',
      'Khi sửa nhãn của ảnh đã lưu, chọn “Lưu phần đang sửa và thoát” để làm tiếp sau. Mở lại, chọn “Tiếp tục” để giữ phần đang làm hoặc “Bắt đầu lại” để trở về nhãn đã lưu.',
      'Với hồ sơ trên máy chủ, hãy hoàn tất lần khám trước khi đăng xuất hoặc đóng ứng dụng.',
    ],
    result: 'Lần khám chỉ vào hồ sơ khi phiếu đã đủ và được lưu.',
    note: '“Xóa 5 ảnh, chụp lại” sẽ xóa ảnh, viền và số đo của lần khám đang làm. Chỉ xác nhận khi chắc chắn không cần giữ.',
  },
  photo: {
    title: 'Chi tiết ảnh và đổi ảnh đại diện',
    quick: [
      'Kiểm tra vị trí vết thương, ngày chụp và ảnh đang xem.',
      'Trong bộ ảnh đang làm, chọn ảnh rõ nhất ở bước “Chọn ảnh đại diện”.',
      'Đọc cảnh báo trước khi chọn “Đổi và đo lại”.',
    ],
    purpose: 'Xác định ảnh dùng để đo và hiểu những dữ liệu cần làm lại khi đổi ảnh.',
    steps: [
      'Mở bộ ảnh trong “Hình ảnh”. Chạm vào từng ảnh để xem chi tiết. Kiểm tra nhãn ảnh đại diện và nguồn số đo.',
      'Trong “Chi tiết ảnh”, chạm “Xem đánh dấu” để xem đường viền và vùng mô đã lưu. Chạm “Xem ảnh gốc” để đối chiếu. Chạm ảnh để phóng to.',
      'Xem trạng thái trong thẻ “Nhãn ảnh”. Nếu cần sửa, chọn “Sửa nhãn” rồi xác nhận lại sau khi kiểm tra.',
      'Khi đang chụp, chạm ảnh thu nhỏ rồi chọn “Chụp lại” hoặc “Xóa” nếu cần. Kiểm tra đúng ảnh trước khi xác nhận. Nếu thay ảnh đại diện, cần chọn lại và đánh dấu lại.',
      'Ở bước viền và diện tích, mở menu ba chấm, chọn “Xem lại 5 ảnh”. Chọn ảnh khác rồi chạm “Dùng ảnh này”.',
      'Nếu muốn giữ các dấu hiện tại, chọn “Giữ ảnh cũ”. Nếu chọn “Đổi và đo lại”, hãy hiệu chuẩn lại, khoanh viền, kiểm tra số đo và gán vùng mô trên ảnh mới.',
      'Khi sửa nhãn của ảnh đã lưu, kiểm tra trạng thái phiếu liên quan và xác nhận lại nếu ứng dụng yêu cầu.',
    ],
    result: 'Đổi ảnh đại diện trong bộ giữ lại các ảnh còn lại. Ảnh mới không nhận các dấu của ảnh cũ.',
    note: 'Hiệu chuẩn, đường viền, vùng mô và số đo đang làm trên ảnh đại diện cũ sẽ bị bỏ khi xác nhận đổi. Thay cả bộ ảnh là thao tác khác.',
  },
  position: {
    title: 'Sửa vị trí vết thương',
    quick: [
      'Kiểm tra đúng bệnh nhân và vị trí vết thương.',
      'So sánh vị trí đang lưu với vị trí cần sửa, kể cả bên cơ thể.',
      'Chọn “Lưu” và kiểm tra lại hồ sơ.',
    ],
    purpose: 'Sửa thông tin vị trí của vết thương đã ghi nhận.',
    steps: [
      'Mở đúng hồ sơ và đối chiếu “Vị trí đang lưu”.',
      'Chọn lại vùng và bên cơ thể nếu có. Kiểm tra nhóm tổn thương nếu cần.',
      'Chọn “Lưu” để cập nhật hoặc “Hủy” nếu chưa chắc chắn. Nếu không được phép sửa, quay lại hồ sơ.',
    ],
    result: 'Thông tin vị trí được cập nhật cho vết thương đang chọn sau khi lưu thành công.',
    note: 'Nếu đây là tổn thương khác, hãy thêm vết thương mới để giữ riêng lịch sử theo dõi.',
  },
  tools: {
    title: 'Biểu tượng và thao tác trên ảnh',
    quick: [
      'Di một ngón liên tục dọc bờ vết thương để vẽ đường viền.',
      'Chạm nút mức phóng để chuyển từ 1× sang 2×, 4× rồi về 1×. Dùng hai ngón để phóng và kéo ảnh cùng lúc.',
      'Dùng “Hoàn tác” để lùi một thay đổi và “Làm lại” để khôi phục nếu nút có sẵn.',
    ],
    purpose: 'Nhận biết biểu tượng trên nút và dấu nhắc bên dưới ảnh.',
    steps: [
      'Hình bàn tay minh họa thao tác trên ảnh mẫu. Chạm nút 1× để phóng to. Kéo phần ảnh trống để di chuyển khi đang phóng to. Thu nhỏ về 1× để xem toàn bộ ảnh.',
      'Chọn “Chỉnh đường viền” để di ngón tay theo bờ. Dùng mũi tên cong trái để hoàn tác hoặc mũi tên cong phải để làm lại khi có thể.',
      'Mũi tên hướng tới vạch đứng dùng để bỏ qua. Đọc tên bước trước khi chọn. Dấu tích cho biết thao tác vừa được ghi nhận.',
    ],
    result: 'Có thể kiểm tra và sửa dấu trước khi chuyển bước.',
    note: 'Dấu tích của một bước không có nghĩa là cả bộ ảnh đã lưu. Chờ thông báo lưu thành công.',
  },
  region: {
    title: 'Chỉnh sửa hoặc xóa vùng mô',
    quick: [
      'Chạm nút ba chấm và chọn “Sửa vùng” theo số thứ tự.',
      'Kéo điểm, hoặc chạm nút ba chấm để chọn “Đổi loại mô” hay “Xóa vùng”.',
      'Chọn “Xác nhận vùng”, kiểm tra lại rồi chọn “Xong”.',
    ],
    purpose: 'Sửa một vùng cụ thể mà vẫn giữ những vùng khác.',
    steps: [
      'Chạm nút ba chấm, chọn “Sửa vùng” đúng số thứ tự. Kiểm tra phần được đánh dấu trên ảnh.',
      'Để chỉnh đường viền, kéo các điểm rồi xác nhận vùng. Để sửa loại mô, chạm nút ba chấm khi đang chỉnh, chọn “Đổi loại mô” rồi chọn lại loại phù hợp.',
      'Để xóa vùng, chạm nút ba chấm, chọn “Xóa vùng”, kiểm tra số thứ tự vùng trong hộp thoại rồi mới xác nhận.',
    ],
    result: 'Các vùng khác được giữ lại. Đối chiếu danh sách với ảnh trước khi lưu bộ ảnh.',
    note: 'Nếu chỉ cần chỉnh bờ hoặc đổi loại mô, không cần xóa vùng.',
  },
  experience: {
    title: 'Góp ý ứng dụng',
    quick: [
      'Trên “Trang chủ”, ở mục “Khảo sát”, chọn “Góp ý ứng dụng”.',
      'Bắt đầu khảo sát mới hoặc tiếp tục bản nháp của chính mình.',
      'Trả lời từng phần rồi chọn “Gửi khảo sát”.',
    ],
    purpose: 'Ghi nhận mức độ dễ sử dụng và góp ý sau khi dùng ứng dụng.',
    steps: [
      'Chọn “Bắt đầu khảo sát” hoặc “Khảo sát lại” cho người mới. Nếu đang làm dở, chỉ mở đúng bản nháp của bạn.',
      'Đọc từng nhận định và chọn mức phù hợp. Chọn “Tiếp tục” để sang phần sau.',
      'Kiểm tra câu trả lời ở phần cuối rồi chọn “Gửi khảo sát”.',
    ],
    result: 'Mỗi lượt gửi được lưu riêng trên điện thoại.',
    note: 'Khi dùng chung tài khoản, không tiếp tục bản nháp của người khác. Không nhập thông tin nhận diện bệnh nhân vào góp ý.',
  },
  criteria: {
    title: 'Khảo sát tiêu chí',
    quick: [
      'Trên “Trang chủ”, ở mục “Khảo sát”, chọn “Khảo sát tiêu chí”.',
      'Kiểm tra đợt khảo sát và điều kiện tham gia.',
      'Chọn đúng lượt của bạn, xem lại câu trả lời rồi chọn “Gửi khảo sát”.',
    ],
    purpose: 'Góp ý về bộ tiêu chí sau khi đã sử dụng để đánh giá vết thương.',
    steps: [
      'Kiểm tra phiên bản và số phiếu cần hoàn thành. Nếu đợt chưa mở, đã đóng hoặc chưa đủ điều kiện, đọc thông báo trên màn hình.',
      'Chọn “Bắt đầu khảo sát”, “Bắt đầu lượt mới” hoặc “Khảo sát lại” cho lượt riêng. Chỉ chọn “Tiếp tục khảo sát” nếu đúng bản nháp của bạn.',
      'Hoàn thành từng phần. Nếu tạm dừng, chờ thông báo đã lưu nháp. Khi xem lại, bổ sung các mục còn thiếu rồi chọn “Gửi khảo sát”.',
    ],
    result: 'Ứng dụng lưu từng lượt riêng trên điện thoại, kể cả khi nhiều bác sĩ dùng chung tài khoản.',
    note: 'Góp ý trong khảo sát không làm thay đổi phiếu đánh giá đã lưu.',
  },
  storage: {
    title: 'Lưu trữ và bảo vệ dữ liệu',
    quick: [
      'Dùng dữ liệu thử nghiệm trên bản trình diễn.',
      'Chờ thông báo lưu thành công rồi mở lại đúng hồ sơ để kiểm tra.',
      'Khi dùng máy chủ, chờ gửi xong trước khi đổi điện thoại.',
    ],
    purpose: 'Biết dữ liệu được lưu ở đâu và tránh mất dữ liệu khi đổi máy.',
    steps: [
      'Ở chế độ lưu trên điện thoại, dữ liệu vẫn được giữ lại sau khi đăng xuất.',
      'Với hồ sơ trên máy chủ, lần khám, phiếu và phác đồ chưa hoàn tất được lưu trên máy chủ. Phần chưa gửi được giữ trên điện thoại này và gửi tiếp khi đăng nhập lại đúng tài khoản.',
      'Nếu báo lỗi lưu, giữ nguyên màn hình, kiểm tra dung lượng trống và thử lưu lại. Lần khám chưa hoàn tất thì chưa vào hồ sơ.',
      'Trước khi đổi máy, gỡ ứng dụng hoặc xóa dữ liệu, liên hệ người phụ trách để kiểm tra việc sao lưu. Không tự gửi ảnh hoặc mã qua kênh cá nhân.',
    ],
    result: 'Dữ liệu lưu trên điện thoại tách riêng với hồ sơ lưu trên máy chủ.',
    note: 'Dữ liệu trên điện thoại không tự sao lưu lên máy chủ. Gỡ ứng dụng hoặc xóa dữ liệu có thể làm mất bản duy nhất.',
  },
  visitDetail: {
    title: 'Lần khám',
    quick: [
      'Đối chiếu hồ sơ bệnh nhân và thời điểm chụp.',
      'Chọn ảnh để xem đúng vết thương.',
      'Đọc phiếu ngay dưới ảnh. Còn việc chưa xong thì dùng nút ở cuối màn.',
    ],
    purpose: 'Tìm lại ảnh và phiếu của vết thương theo thời điểm chụp.',
    steps: [
      'Đối chiếu hồ sơ bệnh nhân, vị trí và bên cơ thể.',
      'Chạm ảnh cần xem. Kiểm tra ảnh đại diện và các góc khác.',
      'Đọc phiếu ngay dưới ảnh. Chạm “Sửa phiếu và lịch sử sửa” để chỉnh hoặc xem bản cũ. Nếu còn việc chưa xong, dùng nút ở cuối màn.',
    ],
    result: 'Xem được ảnh, nguồn số đo và phiếu của cùng một bộ.',
    note: 'Nếu cùng ngày có nhiều bộ ảnh, đối chiếu giờ chụp và ảnh thu nhỏ.',
  },
  records: {
    title: 'Danh sách bệnh nhân',
    quick: [
      'Với hồ sơ trên điện thoại, chọn “Quét mã bệnh nhân” nếu điện thoại hỗ trợ.',
      'Với hồ sơ trên máy chủ, chọn “Lọc và sắp xếp” cạnh “Thêm hồ sơ”.',
      'Mở hồ sơ và kiểm tra lại trước khi chọn vết thương.',
    ],
    purpose: 'Tìm đúng hồ sơ trong danh sách bệnh nhân phụ trách hoặc bằng cách quét mã vạch.',
    steps: [
      'Trên điện thoại, đưa trọn mã vạch vào khung. Ứng dụng tự tìm hồ sơ đã liên kết.',
      'Với hồ sơ trên điện thoại, chọn “Có báo cáo”, “Còn việc” hoặc “Tái khám” để lọc công việc khi có các mục này.',
      scrollFilters,
      'Nếu đã có hồ sơ nhưng chưa liên kết, mở đúng hồ sơ đó trước khi gắn mã vạch.',
      'Thẻ hiện hai vị trí vừa cập nhật. Ảnh thu nhỏ chỉ thuộc vị trí in đậm.',
      'Nếu có năm vết thương, chọn “Xem thêm 3 vết khác” để xem các vị trí còn lại. Chọn “Thu gọn” để ẩn chúng.',
      'Chọn “Còn việc” để xem việc cần làm theo vị trí vết thương.',
      'Ngày tạo, vị trí vết và thời điểm cập nhật giúp xem lại công việc. Không dùng riêng các thông tin này để xác minh bệnh nhân.',
    ],
    result: 'Hồ sơ hiển thị các vết thương đã ghi nhận cho bệnh nhân vừa chọn.',
    note: 'Nếu không có hồ sơ phù hợp, chọn “Xóa tất cả bộ lọc” để về “Tất cả”. Nếu vẫn không thấy hồ sơ, kiểm tra danh sách đã lưu trữ trước khi quét lại.',
  },
  barcode: demoBarcodeMode
    ? {
        title: 'Quét mã bệnh nhân',
        quick: [
          'Chỉ quét mã vạch thử nghiệm.',
          'Đưa một mã vạch hoặc mã QR vào camera.',
          'Kiểm tra ảnh vừa chụp có đủ hai đầu mã vạch trước khi lưu.',
        ],
        purpose: 'Thử tạo và tìm hồ sơ trên điện thoại bằng mã thử nghiệm.',
        steps: [
          'Cho phép dùng camera. Quét một mã mẫu, sau đó chọn “Tạo hồ sơ” hoặc “Mở hồ sơ”.',
          'Với hồ sơ mới, chọn giới tính và nhập tuổi tại ngày ghi nhận. Chọn “Tiếp tục”.',
          'Để gắn mã vào hồ sơ có sẵn, mở mục “Mã thử nghiệm” trong hồ sơ và chọn “Liên kết mã thử nghiệm”.',
          'Trong Hình ảnh và Đánh giá, chỉ quét mã đã liên kết trên điện thoại. Với hồ sơ trên máy chủ, dùng bộ lọc thay cho quét mã.',
        ],
        result: 'Quét lại cùng mã trên điện thoại này để tìm hồ sơ đã liên kết.',
        note: 'Chỉ dùng mã giả. Ảnh được lưu trên điện thoại một lần. Để xem hoặc thay ảnh, mở “Mã thử nghiệm” trong hồ sơ và quét lại đúng mã khi thay.',
      }
    : {
        title: 'Quét mã bệnh nhân',
        quick: [
          'Cho phép ứng dụng dùng camera khi được hỏi.',
          'Đưa trọn một mã thử nghiệm vào giữa khung và giữ yên.',
          'Kiểm tra hồ sơ vừa mở trước khi tiếp tục.',
        ],
        purpose:
          'Dùng mã vạch bệnh viện để tìm hồ sơ trong ứng dụng. Khi liên kết mã với hồ sơ đang mở, hãy xác minh đúng bệnh nhân trước khi lưu.',
        steps: [
          'Kiểm tra mã vạch thuộc đúng bệnh nhân. Giữ điện thoại ổn định để thấy rõ toàn bộ mã.',
          'Đợi ứng dụng kiểm tra mã. Với mã mới, kiểm tra ảnh trước khi chọn “Tạo hồ sơ”. Nếu đã có hồ sơ, mở hồ sơ đó và chọn “Liên kết mã bệnh viện”.',
          'Khi hồ sơ mới mở, chọn giới tính và nhập tuổi tại ngày ghi nhận. Có thể cập nhật trong hồ sơ.',
          'Kiểm tra hồ sơ được liên kết. Chọn “Quét lại” nếu sai. Chỉ chọn “Thay ảnh mã” khi cần cập nhật ảnh của cùng mã.',
        ],
        result: 'Ứng dụng dùng mã đã đọc để nhận diện hồ sơ trong những lần chụp tiếp theo.',
        note: 'Nếu thiếu sáng, chọn “Bật đèn”. Nếu quét tự động gặp khó khăn, chọn “Chuyển sang chụp mã” rồi “Chụp mã”.',
      },
  archive: {
    title: 'Hồ sơ đã lưu trữ',
    quick: [
      'Chọn hồ sơ đã lưu trữ hoặc quét mã đã liên kết.',
      'Mở hồ sơ và đối chiếu các vết thương đã ghi nhận.',
      'Nếu bệnh nhân tiếp tục theo dõi, khôi phục hồ sơ trước khi ghi nhận bộ ảnh mới.',
    ],
    purpose:
      'Tra cứu bệnh nhân đã được đưa ra khỏi danh sách đang theo dõi và sử dụng lại hồ sơ khi bệnh nhân quay lại.',
    steps: [
      'Mở “Hồ sơ đã lưu trữ” từ danh sách bệnh nhân. Trên điện thoại hỗ trợ quét, chọn “Quét mã bệnh nhân” để mở đúng hồ sơ đã lưu trữ.',
      'Kiểm tra đúng bệnh nhân, vị trí vết thương và lịch sử các lần khám. Nếu chỉ cần xem dữ liệu cũ, có thể dừng tại đây.',
      'Để tiếp tục theo dõi, chọn thao tác khôi phục và kiểm tra lại hồ sơ trong danh sách đang theo dõi.',
    ],
    result: 'Sau khi khôi phục, có thể mở lại hồ sơ từ danh sách bệnh nhân.',
    note: 'Tránh tạo thêm hồ sơ cho cùng một bệnh nhân chỉ vì hồ sơ cũ đã được lưu trữ.',
  },
  patient: {
    title: 'Hồ sơ bệnh nhân',
    quick: [
      'Đối chiếu giới tính, tuổi ở đầu màn và ảnh vết thương.',
      'Chạm thẻ vết thương để xem ảnh và diễn biến.',
      'Chọn “Chụp lần khám mới” để bắt đầu khám.',
    ],
    purpose: 'Xem nhanh một bệnh nhân và bắt đầu lần khám cho đúng vết thương.',
    steps: [
      'Đọc dòng màu cam hoặc đỏ ở đầu màn nếu có: báo cáo chưa xử lý, ghi chú cần xem hoặc máy báo lỗi.',
      'Xem các vết thương đang theo dõi. Thẻ ghi rõ nếu lần khám chưa hoàn tất hoặc còn thiếu phiếu.',
      'Chạm “Phác đồ”, “Máy” hoặc “Bệnh nền, thuốc” để xem và cập nhật.',
      'Chọn “Chụp lần khám mới”. Nếu có nhiều vết, chọn vết ở bảng “Chụp vết nào?”. Với tổn thương mới, chọn “Vết thương mới”.',
      'Trong “Lần khám trước”, chạm một lần để xem ảnh và phiếu. Chọn “Xem cả … lần” để mở đủ danh sách.',
    ],
    result: 'Ảnh, phiếu đánh giá và phác đồ được lưu riêng cho từng vết thương.',
    note: 'Vết thương thay đổi kích thước qua các lần khám vẫn được theo dõi trong cùng hồ sơ vết thương.',
  },
  wound: {
    title: 'Quản lý vết thương',
    quick: [
      'Đối chiếu hồ sơ bệnh nhân, vị trí và mô tả phân biệt.',
      'Đối chiếu ảnh lần đầu với ảnh gần nhất. Chạm phần trăm thay đổi để thu hoặc mở biểu đồ.',
      'Chạm thẻ phác đồ để xem kế hoạch điều trị. Chạm một lần khám để xem ảnh và phiếu.',
    ],
    purpose: 'Xem toàn bộ quá trình theo dõi một vết thương mà không lẫn với tổn thương khác của cùng bệnh nhân.',
    steps: [
      'Đối chiếu hồ sơ bệnh nhân, vị trí và mô tả ở đầu màn hình.',
      'Xem ảnh lần đầu cạnh ảnh gần nhất. Chạm “So sánh hai lần khám” để chọn hai lần khác.',
      'Trong danh sách lần khám, chạm một lần để xem bộ ảnh, số đo và phiếu. Chạm thẻ phác đồ để mở màn “Phác đồ”.',
      'Nút ở đầu màn là việc còn thiếu của lần chụp gần nhất. Mở menu ba chấm để đánh dấu đã liền, kết thúc hoặc mở lại theo dõi.',
    ],
    result: 'Mọi nội dung trên màn thuộc vết thương đang mở.',
    note: 'Muốn xem vết thương khác, quay về hồ sơ bệnh nhân và chọn lại theo vị trí và mô tả.',
  },
  location: {
    title: 'Thêm vết thương',
    quick: [
      'Tìm theo vị trí và bên cơ thể, ví dụ “got trai”, hoặc chọn theo vùng.',
      'Ở mục “Chọn nhanh” có vị trí thường dùng và hay gặp; gõ vào ô tìm để lấy gợi ý đủ vị trí và bên. Kiểm tra các vết trùng vị trí.',
      'Khi chụp vết mới, xác nhận vị trí để vào buồng chụp.',
    ],
    purpose: 'Tạo mục theo dõi riêng cho một tổn thương mới và tránh ghi nhận trùng một vết thương đã có.',
    steps: [
      'Kiểm tra tuổi và giới tính trên hồ sơ. Tìm vị trí có hoặc không dấu hoặc chọn theo vùng. Chọn vị trí cụ thể, bên cơ thể, và mặt hoặc số ngón khi màn hình hỏi.',
      'Xem lại mô tả vị trí. Nếu ứng dụng hiển thị vết thương cùng vị trí, đối chiếu với tổn thương đang khám trước khi tiếp tục.',
      'Chọn nhanh nguyên nhân thường dùng hoặc tìm theo nhóm, loại chi tiết, từ viết tắt như ĐTĐ hoặc TM. Chọn nguyên nhân và ghi đủ ngày/tháng/năm hoặc chọn “Không rõ ngày”.',
    ],
    result: 'Vết thương mới được theo dõi riêng trong hồ sơ bệnh nhân.',
    note: 'Nếu nhận ra đây là vết đã theo dõi, quay lại và mở vết đó để giữ liền mạch lịch sử.',
  },
  select: {
    title: 'Chọn vết thương để chụp',
    quick: [
      'Quét mã hoặc chọn hồ sơ đã lưu.',
      'Chọn “Chụp lần khám mới” ở đầu hồ sơ.',
      'Nếu có nhiều vết, chạm đúng vết ở bảng “Chụp vết nào?”.',
    ],
    purpose: 'Gắn bộ ảnh sắp chụp với đúng bệnh nhân, vết thương ngay từ đầu.',
    steps: [
      'Quét mã bệnh nhân hoặc mở hồ sơ trong “Bệnh nhân”. Đối chiếu giới tính, tuổi và ảnh vết thương.',
      'Chọn “Chụp lần khám mới”. Hồ sơ chỉ có một vết thì buồng chụp mở ngay.',
      'Có nhiều vết thì đối chiếu ảnh, vị trí và bên cơ thể rồi chạm vết cần chụp. Các vết trùng tên hiện thêm ngày bắt đầu.',
      'Nếu vết chưa có vị trí, bổ sung vị trí và lưu để chụp tiếp. Ảnh đã chụp vẫn được giữ.',
    ],
    result: 'Buồng chụp mở với thông tin nhận diện của vết thương đã chọn.',
    note: 'Nếu thông tin ở đầu buồng chụp không khớp, quay lại chọn đúng vết thương trước khi chụp.',
  },
  capture: {
    title: 'Chuẩn bị và chụp đủ 5 ảnh',
    quick: [
      `Dán tem ${FIXED_STAMP_LABEL} theo hướng dẫn của khoa.`,
      `Vết trên một mặt phẳng: vừa khung dán 1 tem, vết lớn dán từ 2 tem ở hai phía đối diện.`,
      `Hai mặt. ${stampRule.planes} Diện tích đo riêng từng mặt.`,
    ],
    purpose: 'Ghi đủ vết thương bằng 5 góc nhìn, 5 phần có vùng chồng lấn hoặc 5 ảnh của hai mặt.',
    steps: [
      'Chọn loại vết: “Vừa khung”, “Vết lớn” hoặc “Hai mặt”. Với vết lớn, nếu không thấy trọn vết trong khung thì ứng dụng chuyển sang chụp từng phần.',
      'Giữ rõ viền trắng, cả 4 góc của tem và 9 ô màu.',
      'Đối chiếu hồ sơ bệnh nhân và vị trí. Chọn loại vết để mở máy ảnh.',
      'Lần đầu dùng mỗi chế độ, hoàn thành các bài mô phỏng của chế độ đó. Có thể học trước trong mục hướng dẫn này. Dùng dấu hỏi để ôn lại. Máy tạm dừng tự chụp trong lúc học.',
      'Nút chụp luôn ở giữa. Mặc định bấm tay. Chọn “Tự chụp” để máy tự chụp khi đúng góc, chọn lần nữa để quay lại bấm tay. Bấm nút chụp cho một góc khó thì các góc sau vẫn tự chụp.',
      'Máy rung một nhịp khi bấm được, rung hai nhịp khi đã có ảnh và đổi góc được. iPhone chỉ rung khi đã có ảnh. Tắt rung ở mục Tài khoản.',
      'Tì khuỷu tay lên mặt phẳng sạch để đỡ mỏi. Có thể hạ máy nghỉ giữa hai ảnh, ảnh đã chụp vẫn được giữ.',
      `Khoảng cách gợi ý là ${CAPTURE_DISTANCE}. Giữ đủ tem trong khung.`,
      `Vừa khung. ${stampRule.standard}`,
      `Vết lớn. ${stampRule.large}`,
      `Từng phần. ${stampRule.sections}`,
      `Hai mặt. ${stampRule.planes}`,
      'Với vết mới, điền nguyên nhân và ngày xuất hiện ở đầu phiếu sau khi chụp. Chọn “Tính lùi” để kiểm tra ngày theo số ngày, tuần hoặc tháng đã qua.',
      'Ứng dụng tự tìm tem trên cả 5 ảnh. Giữ tem trong khung ở mọi góc chụp.',
      'Ảnh 1 là ảnh chính diện, dùng để đo và gán nhãn: chỉnh theo nhắc nhở rồi giữ máy song song với mặt vết. Sau đó chụp từ trái, từ phải, từ trên và từ dưới. Ứng dụng lấy ảnh 1 làm mốc để chỉ góc và kiểm tra bốn ảnh này, nên hãy chụp lại ảnh 1 nếu ảnh chưa thẳng. Khi đổi góc, đưa máy sang bên khoảng 5 đến 7 cm và nghiêng về phía vết, sao cho vết vẫn ở giữa khung. Chỉ dịch thẳng hoặc chỉ nghiêng tại chỗ thì chưa đủ. Trên đĩa tròn ở góc khung, chấm là góc máy hiện tại, vòng là góc cần chụp. Hãy đưa máy theo mũi tên cho tới khi chấm vào vòng, máy sẽ tự chụp khi đủ điều kiện. Nếu đĩa không có chấm hoặc không đưa máy tới góc đó được, hãy kiểm tra góc rồi nhấn “Xác nhận góc” cạnh nút chụp.',
      'Khi chụp hai mặt, chụp 1 ảnh toàn cảnh, rồi mỗi mặt 1 ảnh thẳng để đo và 1 ảnh nghiêng để xem bờ. Chọn “Xác nhận góc” khi máy đã đúng mặt.',
      'Khi chụp từng phần, chọn hướng di chuyển từ đầu. Giữ cùng một chi tiết trong dải ảnh mờ và khung mới. Nếu cần, tắt “Tự chụp”, chọn “Đổi hướng” rồi bật lại “Tự chụp”.',
      'Viền đỏ: chưa nên chụp vì ảnh có thể không dùng được, nhưng nút chụp vẫn mở. Viền cam: chụp được, nên chỉnh thêm. Viền xanh: đủ điều kiện. Viền xám: đang mở camera hoặc kiểm tra ảnh. Nếu bật tự chụp, giữ yên 1 giây. Khi mất tín hiệu, máy đếm lại từ đầu.',
      'Khi thiếu sáng, bật flash bằng nút ở góc trên khung camera. Đèn sáng liên tục cho tới khi tắt. Ảnh tối vẫn chụp tay được, tự chụp chờ tới khi đủ sáng. Nếu flash làm vết bị lóa, tắt flash hoặc đổi hướng đèn. Không nghiêng máy để tránh lóa vì góc chụp sẽ lệch.',
      'Thông báo nằm trong ảnh, mỗi lúc một câu. Thông báo không lưu vào ảnh chụp. Tem đã nhận diện có dấu tích.',
      'Nếu máy ngắm nhầm chỗ, chạm vào vết trên khung camera để lấy nét và tìm viền tại đó. Sau khi chụp, bạn cần xem, sửa và xác nhận viền trên ảnh.',
      'Chạm ảnh đã chụp để xem lại hoặc chụp lại. Nút quay lại đưa về bước chuẩn bị nếu chưa chụp ảnh. Khi đang chụp dở, có thể thoát lần khám để làm tiếp sau, hoặc bỏ các ảnh đã chụp sau khi xác nhận.',
      'Cung màu cam kèm mũi tên nằm ở phía cần đưa máy tới. Cung chuyển xanh khi đã đúng góc. Vòng quanh nút chụp cho biết tiến độ tự chụp. Tự kiểm tra góc chụp, độ nét và vùng chung trước khi bấm chụp.',
    ],
    result:
      'Sau ảnh thứ 5, chụp toàn vết chuyển sang đo và gán nhãn. Chụp từng phần mở phiếu đánh giá toàn vết. Không cộng diện tích các phần. Vết hai mặt được đo riêng từng mặt trước khi mở phiếu.',
    note: 'Khi có cảnh báo, ứng dụng nêu đúng số ảnh và tạm dừng tự chụp. Chọn “Chụp lại” để thay riêng ảnh đó hoặc “Tiếp tục” nếu ảnh đúng yêu cầu.',
  },
  set: {
    title: 'Chọn ảnh đại diện',
    quick: [
      'Ảnh chính diện được chọn sẵn. Chỉ đổi nếu cần đo trên ảnh khác.',
      'Với ảnh từng phần, kiểm tra vùng chung của các cặp ảnh ở cuối phiếu.',
      'Ưu tiên ảnh chính diện. Chọn “Dùng ảnh này” để tiếp tục.',
    ],
    purpose: 'Chọn ảnh để kiểm tra tem. Chỉ đo theo đường viền trên ảnh toàn vết.',
    steps: [
      'Mở nút ba chấm và chọn “Đặt làm ảnh bìa” để đổi ảnh hiển thị. Trong hồ sơ chọn “Đổi ảnh bìa” để giữ nguyên số đo và phiếu.',
      'Đối chiếu thời điểm chụp và vị trí vết thương.',
      'Mở từng ảnh để so sánh. Nếu ảnh chưa đạt, chọn “Chụp lại ảnh này” để thay riêng ảnh đó.',
      'Chọn ảnh rõ tem, ít lóa. Với bộ ảnh từng phần, chọn “Về phiếu đánh giá” và kiểm tra độ phủ sau khi thay ảnh.',
    ],
    result: 'Bốn ảnh còn lại được lưu để đối chiếu.',
    note: 'Đổi ảnh đại diện sau khi đo sẽ cần đánh dấu lại trên ảnh mới.',
  },
  fit: {
    title: 'Tìm tem trên ảnh',
    quick: [
      'Nếu tem nằm ngoài ảnh hoặc ảnh bị rung, chọn “Chụp lại”. Nếu đã thấy đủ tem, chọn “Tìm tem trong ảnh”.',
      'Phóng ảnh và đưa trọn tem chưa nhận diện vào khung, kể cả viền trắng.',
      'Chọn “Nhận diện lại”.',
    ],
    purpose: 'Giúp ứng dụng tìm tem khi chưa nhận diện đủ.',
    steps: [
      'Vết vừa khung cần ít nhất 1 tem. Vết lớn và mỗi phần cần ít nhất 2 tem riêng biệt. Vết trên hai mặt cần 1 tem ở mỗi mặt.',
      'Giữ rõ cả chín ô màu. Nếu tem bị che hoặc lóa, chọn “Chụp lại”.',
    ],
    result: 'Ứng dụng tự giữ ảnh khi đã nhận diện đủ tem.',
    note: 'Không cần đánh dấu từng góc tem.',
  },
  calib: {
    title: 'Xem vị trí tem',
    quick: [
      'Ứng dụng tự xác định vị trí tem trên từng ảnh.',
      'Chụp lại nếu khung lệch.',
      'Chọn “Tiếp tục” để quay lại đo.',
    ],
    purpose: 'Đối chiếu vị trí của tem trên ảnh đại diện.',
    steps: [
      'Kiểm tra khung có bao trọn tem và viền trắng.',
      'Khi chụp từng phần, kiểm tra mỗi khung ứng với một tem khác nhau.',
    ],
    result:
      'Ảnh toàn vết dùng tem chính để quy đổi và các tem khác để đối chiếu. Khi chụp từng phần, trả lời câu hỏi về số đo độc lập ngay trong phiếu.',
    note: 'Nếu tem bị khuất, sai cỡ hoặc lóa, chụp lại.',
  },
  head: {
    title: 'Hướng trên ảnh',
    quick: [
      'Đọc câu hỏi: app hỏi phía đầu, cổ tay, khuỷu tay hoặc gót chân tùy vị trí vết.',
      'Chạm về phía đó và kéo đầu mũi tên để chỉnh hướng.',
      'Chọn “Xác nhận hướng” hoặc “Bỏ qua” nếu không xác định được.',
    ],
    purpose: 'Ghi lại hướng cơ thể của bệnh nhân trên ảnh để người xem có thể nhận biết tư thế khi chụp.',
    steps: [
      'Với vết ở thân, tìm phía đầu bệnh nhân. Với vết ở tay hoặc chân, tìm khớp được hỏi, ví dụ cổ tay. Phía này có thể nằm ở bất kỳ cạnh nào của ảnh.',
      'Chạm lên ảnh về phía đó. Quan sát chiều mũi tên vừa xuất hiện.',
      'Kéo đầu mũi tên để chỉnh lại nếu cần. Chọn “Xác nhận hướng” khi mũi tên chỉ đúng chiều.',
    ],
    result:
      'Mũi tên chỉ về phần cơ thể được hỏi. Chỉ cần đặt trên ảnh đại diện. Khi tem đọc được, các ảnh còn lại trong bộ tự lấy hướng theo chiều của tem.',
    note: 'Nếu không xác định được tư thế lúc chụp, chọn “Bỏ qua” thay vì đoán hướng.',
  },
  outline: {
    title: 'Kiểm tra đường viền',
    quick: [
      'Nếu có nhiều đường viền gợi ý, chọn vùng cần đo và đối chiếu với bờ vết thương.',
      'Nếu lệch, chọn “Chỉnh đường viền”. Khi thiếu gợi ý, vẽ trực tiếp trên ảnh.',
      'Di ngón tay quanh bờ, khép nét và lưu đường viền.',
    ],
    purpose: 'Xác định vùng cần đo trên ảnh đại diện.',
    steps: [
      'Đường nét đứt là viền gợi ý tìm trên ảnh này. Kiểm tra bờ và bốn góc mỗi tem. Nếu đúng, chọn “Đúng”. Nếu viền sai, chạm vào giữa vết để tìm lại hoặc chọn “Sai” để kiểm tra lại tem, đường viền hoặc chiều dài.',
      'Để vẽ tay, đặt ngón tay ở bờ vết thương và di liên tục quanh bờ về điểm bắt đầu.',
      'Dùng hai ngón để phóng hoặc di chuyển ảnh. Có thể hoàn tác rồi vẽ lại.',
      'Chọn “Lưu đường viền” và kiểm tra toàn bộ đường viền.',
      'Sau khi chọn “Đúng”, trả lời “Ảnh đo có đạt chất lượng không?”. Ảnh đạt mới dùng được để lập phác đồ trong ngày. Nếu chọn “Chưa đạt”, chọn lý do hoặc chụp lại ảnh đo.',
    ],
    result:
      'Đường viền được dùng để ước tính diện tích theo tem. Xác nhận bờ và tem không thay cho việc kiểm chứng phương pháp đo.',
    note: 'Sau khi chỉnh đường viền, cần xác nhận lại diện tích và kiểm tra vùng mô.',
  },
  tissue: {
    title: 'Gán vùng mô',
    quick: [
      'Chọn màu mô cần đánh dấu.',
      'Chạm vào mô để tô vùng cùng màu, hoặc khoanh theo bờ. Tô lem thì chọn “Tẩy” rồi xoa. Vùng được tự lưu.',
      'Nếu không thể vẽ vùng mô, chọn “Không thể khoanh vùng mô” và nhập lý do. Phiếu giữ các ước lượng đã nhập.',
    ],
    purpose: 'Gắn loại mô với từng vùng trên ảnh đại diện.',
    steps: [
      'Chọn đúng màu mô, rồi chạm vào vùng đó trên ảnh. Ứng dụng tô phần cùng màu trong viền vết, không tự đoán loại mô.',
      'Phần còn thiếu thì chạm thêm hoặc di ngón tay theo bờ và khép nét. Vùng cùng loại mô chạm nhau được nối lại.',
      '“Tẩy” bỏ đúng phần ngón tay xoa qua, với mọi loại mô. Chạm vào vùng khi đang tẩy thì hiện nút “Xóa cả vùng”.',
      'Mũi tên cong trái hoàn tác thao tác vừa làm. Mũi tên cong phải làm lại.',
      'Tô lan sang mô khác thì vạch một nét ngang chỗ cần chặn. Ứng dụng tô lại và dừng ở vạch.',
      'Vùng nhỏ thì phóng to rồi chạm. Vùng nhỏ nằm trong vùng lớn được tách ra khỏi vùng lớn. Mỗi chỗ chỉ mang một loại mô.',
      'Gân, xương, dị vật hoặc chỗ không rõ thì chọn “Không rõ”. Mô lẫn lấm tấm thì gán loại chiếm phần lớn, mở vùng đó từ nút ba chấm và chọn “Mô lẫn nhau, không có bờ rõ”.',
      '“Tô nốt” gán loại mô đang chọn cho mọi chỗ chưa gán trong viền vết. Kiểm tra lại các vùng trước khi chọn “Xong”.',
    ],
    result: 'Các vùng được lưu cùng ảnh đại diện.',
    note: 'Kiểm tra lại nếu vừa thay đổi đường viền vết thương.',
  },
  verify: {
    title: 'Xác nhận diện tích',
    quick: [
      'Đối chiếu bờ vết thương với diện tích ước tính theo tem.',
      'Chọn “Sai” rồi “Chiều dài” để xem hai điểm xa nhất, chỉnh đường viền hoặc kiểm tra tem.',
      'Kiểm tra bờ và bốn góc tem, chọn “Đúng” hoặc ghi diện tích đo độc lập.',
    ],
    purpose: 'Phân biệt ước tính theo tem với số đo thủ công.',
    steps: [
      'Tem 1 là tem chính, các tem khác dùng để đối chiếu. Khi có từ hai tem, chọn “Xem chi tiết hiệu chuẩn” để xem diện tích từ từng tem.',
      'Chọn “Sai” rồi “Chiều dài” để xem đoạn AB. Kéo A hoặc B chỉ thay đổi khoảng cách đối chiếu theo cm.',
      'Nếu không đo được, chọn “Sai” rồi “Không đo được vết này”, ghi lý do và chọn “Tiếp tục không có số đo”. Diện tích sẽ để trống.',
      'Kiểm tra lại tem hoặc sửa đường viền nếu cần. Muốn dùng số đo độc lập, chọn “Sai” rồi “Nhập tay” và nhập phương pháp đo.',
    ],
    result: 'Phiếu đánh giá hiển thị số đo kèm nguồn.',
    note: 'Phần trăm chênh lệch tính theo diện tích từ tem chính. Đoạn AB chỉ biểu diễn khoảng cách. Diện tích được tính theo đường viền.',
  },
  review: {
    title: 'Điền phiếu và lưu bộ ảnh',
    quick: [
      'Chụp toàn vết thì gán vùng mô ngay từ phiếu. Với 5 phần, nhập số đo độc lập hoặc chọn “Chưa có số đo” hay “Không thể đo”. Chọn mọi loại mô quan sát được.',
      'Đối chiếu ảnh đại diện và số đo, điền các mục bắt buộc rồi chọn “Xem lại”.',
      'Kiểm chứng cả 5 ảnh và phiếu trên cùng màn hình rồi chọn “Lưu ảnh và phiếu”.',
    ],
    purpose: 'Gắn phiếu với đúng bộ ảnh và vết thương.',
    steps: [
      'Kiểm tra chất lượng ảnh và xem cảnh báo. Với 5 phần, đối chiếu từng cặp liền kề rồi xác nhận độ phủ hoặc ghi lý do chưa phủ hết.',
      'Xem lại câu trả lời về chất lượng ảnh đo. Chọn “Đổi” nếu cần. Với 5 phần và vết hai mặt, câu hỏi này hiện khi lưu.',
      'Chạm ảnh có cảnh báo để xem hoặc chụp lại. Thay ảnh đo cần đo và gán nhãn lại. Phiếu giữ thông tin vết và các mục nhập tay.',
      'Ảnh vết đứng yên ở trên khi cuộn câu hỏi. Chạm ảnh để mở lớn, giữ “Lần trước” để xem ảnh cũ.',
      'Kiểm tra từng mục. Chọn “Sửa” nếu cần thay đổi nội dung.',
      'Nếu còn mục bắt buộc chưa điền, chọn “Bổ sung”.',
      'Khi đã đủ thông tin, chọn “Lưu ảnh và phiếu”.',
      'Nếu còn ảnh có cảnh báo chưa mở, ứng dụng hỏi trước khi lưu. Chọn “Xem lại ảnh” hoặc “Đã xem, lưu phiếu”.',
    ],
    result: 'Cả 5 ảnh và phiếu được ghi vào hồ sơ cùng lúc.',
    note: 'Nếu phải dừng, chọn “Thoát, làm tiếp sau” trong menu ba chấm rồi làm tiếp từ “Trang chủ”. Khi thay ảnh từng phần, kiểm tra lại độ phủ.',
  },
  edit: {
    title: 'Lưu nhãn đã sửa',
    quick: [
      'Đối chiếu ảnh gốc với đường viền và vùng mô vừa chỉnh.',
      'Kiểm tra các mục cần xác nhận lại sau khi sửa.',
      'Chọn “Lưu nhãn” rồi xem lại phiếu liên quan nếu ứng dụng yêu cầu.',
    ],
    purpose: 'Cập nhật phần đánh dấu trên ảnh đại diện của bộ ảnh đã lưu.',
    steps: [
      'Kiểm tra ngày chụp và vị trí vết thương. Mở phần cần chỉnh rồi đối chiếu với ảnh gốc.',
      'Sau khi sửa đường viền, kiểm tra lại từng vùng mô. Xử lý các mục được đánh dấu cần xác nhận lại.',
      'Chọn “Lưu nhãn”. Nếu bộ ảnh có phiếu cần xác nhận lại, mở phiếu và đối chiếu với số đo mới trước khi xác nhận.',
    ],
    result: 'Nhãn đã chỉnh được ghi nhận cho ảnh đại diện sau khi lưu thành công.',
    note: 'Lưu nhãn và xác nhận lại phiếu là hai thao tác riêng. Kiểm tra trạng thái của phiếu trước khi rời hồ sơ.',
  },
  album: {
    title: 'Album ảnh',
    quick: [
      'Trong “Bệnh nhân”, mở menu ba chấm và chọn “Hình ảnh”. Quét mã đã liên kết hoặc lọc theo thời gian chụp.',
      'Mở bộ ảnh đúng và vị trí vết thương.',
      'Vuốt ngang hoặc chọn ảnh thu nhỏ. Chạm ảnh lớn để xem toàn màn hình.',
    ],
    purpose: 'Tìm ảnh theo thời gian và phân biệt ảnh dùng để đo với các ảnh bổ sung trong cùng bộ.',
    steps: [
      'Trên điện thoại hỗ trợ quét, chạm “Quét mã bệnh nhân”, kiểm tra kết quả và chọn “Xem kết quả”. Chọn “Bỏ chọn bệnh nhân” để giữ thời gian, nguyên nhân, kiểm chứng và điều kiện xuất khi xem ảnh của các bệnh nhân khác.',
      scrollFilters,
      'Nếu không có ảnh phù hợp, chọn “Xóa tất cả bộ lọc” để xem lại danh sách của tất cả bệnh nhân phụ trách trong thẻ hiện tại.',
      'Xem ký hiệu ở góc ảnh để biết việc còn lại: vòng tròn rỗng là chưa đánh giá, bút là chưa hoàn tất, dấu chấm than là cần xác nhận lại. Chạm “Chú giải” để hiện hoặc ẩn tên ký hiệu.',
      'Đối chiếu vị trí, mô tả và ngày chụp trên kết quả trước khi mở bộ ảnh.',
      'Chọn ảnh có dấu sao để đối chiếu số đo. Chọn “Xem chi tiết” ở cuối màn hình để mở thông tin ảnh.',
      'Mở ảnh toàn màn hình. Tách hai ngón để phóng to, kéo để xem phần khác và chụm hai ngón để thu nhỏ. Khi xem ảnh, chạm một lần để ẩn hoặc hiện các nút. Thu về 1× để vuốt sang ảnh khác.',
    ],
    result: 'Các ảnh bổ sung cung cấp góc nhìn khác của cùng vết thương. Số đo của bộ ảnh gắn với ảnh đại diện.',
    note: 'Khi đổi ảnh đại diện, kiểm tra yêu cầu đo lại và xác nhận lại phiếu đánh giá.',
  },
  assess: {
    title: 'Phiếu đánh giá',
    quick: [
      'Trong “Bệnh nhân”, mở menu ba chấm và chọn “Đánh giá”. Ở “Cần đánh giá”, chọn bộ ảnh đúng vết thương, đúng thời điểm.',
      'Điền các mục bắt buộc. Mở “Bổ sung” nếu cần.',
      'Chọn “Lưu ảnh và phiếu” cho bộ mới hoặc “Lưu phiếu” cho ảnh đã có.',
    ],
    purpose: 'Mỗi bộ ảnh có một phiếu đánh giá tình trạng vết thương tại thời điểm chụp.',
    steps: [
      'Trên điện thoại hỗ trợ quét, chạm “Quét mã bệnh nhân” để lọc phiếu của một bệnh nhân. Đối chiếu vị trí và ngày chụp. Chọn “Bỏ chọn bệnh nhân” để giữ thời gian và trạng thái phiếu khi xem các bệnh nhân khác. Nếu phiếu chưa hoàn tất, mở lại để điền tiếp.',
      scrollFilters,
      'Nếu không có phiếu phù hợp, chọn “Xóa tất cả bộ lọc” để xem lại danh sách của tất cả bệnh nhân phụ trách trong thẻ hiện tại.',
      'Kiểm tra số đo trên ảnh đại diện rồi điền các mục bắt buộc. Mở “Bổ sung” nếu cần ghi thêm thông tin.',
      'Xem lại nội dung rồi chọn “Lưu ảnh và phiếu” hoặc “Lưu phiếu”.',
    ],
    result:
      'Sau khi lưu, màn “Đã lưu đánh giá” hiện ảnh, thay đổi diện tích và các mục khác phiếu trước. Các phiếu đã lưu nằm trong thẻ “Đã đánh giá”.',
    note: 'Ứng dụng ghi nhận đánh giá của bác sĩ. Các số đo trên ảnh không tự xác định tình trạng vết thương.',
  },
  comparison: {
    title: 'So sánh ảnh theo thời điểm chụp',
    quick: [
      'Mở đúng vết thương rồi chọn “So sánh hai lần khám”.',
      'Chọn góc chụp ở dải ảnh nhỏ. Đổi lần khám ở danh sách bên dưới.',
      'Kiểm tra ngày và vị trí vết thương của từng ảnh.',
    ],
    purpose: 'Đối chiếu các ảnh trong cùng bộ ảnh hoặc ở hai thời điểm khác nhau.',
    steps: [
      'Trong vết thương, chọn “So sánh hai lần khám”. Kiểm tra vị trí và bên cơ thể.',
      'Chạm một góc chụp để đổi cả hai ảnh. Chọn “Đổi lần trước” hoặc “Đổi lần sau” rồi chạm lần khám cần xem.',
      'Để đối chiếu các góc của cùng một lần, mở lần khám rồi vuốt dải ảnh. Kiểm tra giờ chụp, ảnh đại diện và phương pháp đo.',
    ],
    result: 'Có thể xem hai ảnh của cùng vết thương khi có đủ dữ liệu.',
    note: 'Hai ảnh có thể khác góc chụp và tỷ lệ. Không suy ra diện tích chỉ từ kích thước hiển thị.',
  },
  history: {
    title: 'Diễn biến vết thương',
    quick: [
      'Kiểm tra vị trí vết thương và ngày chụp.',
      'Đọc trạng thái phiếu và đối chiếu số đo với lần trước nếu có.',
      'Mở phiếu chưa hoàn tất để điền tiếp hoặc kiểm tra lại phiếu khi có yêu cầu xác nhận.',
    ],
    purpose: 'Theo dõi diễn biến của một vết thương qua các lần khám và nhận biết phiếu nào còn cần xử lý.',
    steps: [
      'Trong vết thương, mở menu ba chấm rồi chọn “Xem toàn bộ lịch sử”. Kiểm tra ngày của bộ ảnh đang xem.',
      'Đọc số đo và mốc so sánh. Phân biệt thay đổi so với lần đo trước và thay đổi so với lần đo đầu.',
      'Nếu phiếu chưa hoàn tất, mở để điền tiếp. Nếu có yêu cầu đo lại ảnh đại diện, hoàn thành bước đo trước khi xác nhận lại đánh giá.',
    ],
    result: 'Trạng thái bên cạnh bộ ảnh cho biết phiếu đã lưu hay còn cần bác sĩ xử lý.',
    note: 'Khi thiếu số đo để so sánh, chưa thể kết luận diện tích không đổi.',
  },
  size: {
    title: 'Diện tích và nền vết thương',
    quick: [
      'Đối chiếu diện tích và nguồn số đo với ảnh đại diện.',
      'Nếu đường viền chưa đúng, chọn “Chỉnh đường viền”.',
      'Chọn loại mô, bờ vết, hốc dưới bờ và độ sâu nhìn thấy. Tỷ lệ mô chỉ có khi đã khoanh vùng.',
    ],
    purpose: 'Kiểm tra dữ liệu trên ảnh đại diện trước khi ghi nhận diện tích và tình trạng nền vết thương vào phiếu.',
    steps: [
      'Đọc diện tích và nguồn số đo. Phân biệt giá trị tạm tính với kết quả bác sĩ đã xác nhận.',
      'Nếu cần sửa đường viền, chọn “Chỉnh đường viền”. Sau khi trở về phiếu, kiểm tra lại các giá trị đã thay đổi.',
      'Đối chiếu các vùng mô với ảnh, chỉnh vùng nếu cần. Chọn mọi loại mô thấy được, rồi trả lời các câu về bờ vết, hốc dưới bờ và độ sâu. Chạm nút (i) cạnh tên câu để xem cách khám và nghĩa của từng lựa chọn.',
      'Khi có hốc hoặc vết qua hết da, phiếu hỏi thêm độ sâu đo bằng que thăm, nhập theo mm. Chưa đo được thì chọn “Không rõ”; phiếu ghi “Không thể đánh giá”.',
    ],
    result: 'Phiếu thể hiện thông tin diện tích và tình trạng mô đã ghi nhận cho bộ ảnh.',
    note: 'Không điền 0% chỉ vì chưa có vùng mô được khoanh trên ảnh.',
  },
  exudate: {
    title: 'Dịch tiết và da quanh vết thương',
    quick: [
      'Chọn lượng dịch tiết quan sát được. Kết quả lần trước chỉ để tham khảo, không điền sẵn.',
      'Nếu có dịch, ghi nhận tính chất dịch theo các lựa chọn trên phiếu.',
      'Chọn những biểu hiện đã quan sát ở da quanh vết thương. Có thể chọn nhiều mục.',
    ],
    purpose: 'Ghi riêng đặc điểm dịch tiết và tình trạng da quanh vết thương ở thời điểm đánh giá.',
    steps: [
      'Chọn mức lượng dịch tiết phù hợp với quan sát của bác sĩ. Kiểm tra các trường hiện ra sau khi chọn.',
      'Khi có dịch tiết, ghi nhận tính chất dịch theo các lựa chọn trên phiếu. Nếu thay đổi lượng dịch, kiểm tra lại mục này.',
      'Xem xét từng biểu hiện ở vùng da xung quanh. Chọn các biểu hiện đã ghi nhận. Chọn “Da lành” khi không thấy bất thường. Nút (i) ghi phạm vi cần xem và mốc của từng mức dịch.',
    ],
    result: 'Các lựa chọn được tổng hợp trong phần xem lại của phiếu đánh giá.',
    note: 'Danh sách tiêu chí có thể khác nhau giữa các khoa. Ưu tiên hoàn thành các mục bắt buộc đang hiển thị.',
  },
  symptom: {
    title: 'Triệu chứng và diễn biến',
    quick: [
      'Ghi mức đau theo thang 0–10 và chọn ai cho biết mức đau.',
      'Ghi nhận các dấu hiệu nghi nhiễm trùng đã quan sát.',
      'So sánh với lần khám trước. Nếu chưa thể so sánh, chọn “Chưa đủ dữ liệu”.',
    ],
    purpose: 'Ghi lại triệu chứng khi đánh giá và nhận định của bác sĩ về diễn biến so với lần trước.',
    steps: [
      'Khi ghi mức đau, 0 là không đau và 10 là mức đau nhất có thể. Ở câu “Ai cho biết mức đau?”, chọn người đã trả lời.',
      'Chọn mọi dấu hiệu nghi nhiễm trùng thấy được. Chọn “Không ghi nhận” khi không có dấu hiệu nào.',
      'Đối chiếu thông tin của cùng vết thương ở hai bộ ảnh. Chọn mức tiến triển phù hợp hoặc “Chưa đủ dữ liệu” khi chưa thể so sánh.',
    ],
    result: 'Phiếu ghi nhận triệu chứng và nhận định diễn biến của lần đánh giá hiện tại.',
    note: 'Nếu là lần đánh giá đầu tiên, tránh dùng lựa chọn “Ổn định” khi chưa có dữ liệu để so sánh.',
  },
  finish: {
    title: 'Xem lại đánh giá',
    quick: [
      'Mở các mục được đánh dấu còn thiếu để bổ sung.',
      'Kiểm tra số đo và kết quả đánh giá mô. Chọn “Chỉ xem mục thay đổi” để đối chiếu, sau đó chọn “Xem toàn bộ phiếu”.',
      'Chọn “Lưu phiếu” để hoàn tất. Nội dung đang điền được tự lưu.',
    ],
    purpose: 'Rà soát nội dung của cả phiếu và xác nhận kết quả chính thức.',
    steps: [
      'Kiểm tra đúng vết thương và bộ ảnh. Mở từng mục cần sửa, bổ sung thông tin rồi quay lại màn xem lại.',
      'Khi đã đủ các mục bắt buộc, kiểm tra nội dung lần cuối.',
      'Chọn “Lưu phiếu” khi đã hoàn tất. Nếu phải dừng, phần đã điền được giữ lại và lần khám ghi “Chưa hoàn tất”.',
    ],
    result: 'Phiếu đã xác nhận nằm trong “Đã đánh giá”. Phiếu chưa xong vẫn cần điền đủ.',
    note: 'Nếu lưu không thành công, kiểm tra thông báo và thử lưu lại trước khi rời màn hình.',
  },
  plan: {
    title: 'Phác đồ',
    quick: [
      'Đối chiếu hồ sơ bệnh nhân, vết thương và thời gian áp dụng.',
      'Kiểm tra lịch, thông số và lý do thay đổi nếu đang chỉnh phác đồ.',
      'Xem lại nội dung trước khi xác nhận và lưu. Chọn “Lưu nháp” nếu chưa hoàn tất.',
    ],
    purpose: 'Tạo phác đồ cho một vết thương hoặc cập nhật thông số của phác đồ hiện có theo chỉ định của bác sĩ.',
    steps: [
      'Trong vết thương, chạm thẻ phác đồ để mở màn “Phác đồ” và kiểm tra phiên bản đang áp dụng. Chọn tạo phác đồ mới hoặc đổi thông số theo mục đích.',
      'Mỗi thông số là một dòng, chạm dòng để nhập hoặc đổi. Khi tạo mới, các mục còn thiếu mở sẵn; nhập “Số ngày giữa hai lần chụp ảnh” ở dòng “Khác” nếu muốn bệnh nhân được nhắc tái khám. Khi đổi thông số, chỉ chạm dòng cần đổi rồi ghi lý do.',
      'Ở bước “Trước khi kê”, trả lời đủ các câu về mục tiêu, nền vết, độ ẩm, mạch, cảm giác và điều cần thận trọng. Chọn “Không rõ” khi không khám được.',
      'Ở màn “Xem lại”, giá trị đã đổi ghi cả cũ và mới. Chạm một dòng để về sửa đúng dòng đó. Đọc thông báo về trạng thái áp dụng, xác nhận khi thông tin đã đúng rồi chọn “Lưu phác đồ” hoặc nút lưu phiên bản.',
    ],
    result: 'Khi lưu thành công, phác đồ hoặc phiên bản mới được ghi nhận với trạng thái đã chọn.',
    note: '“Lưu nháp” dành cho nội dung cần tiếp tục chỉnh sửa trước khi xác nhận.',
  },
  errors: {
    title: 'Lỗi thường gặp',
    quick: [
      'Đọc thông báo tại bước đang làm.',
      'Cần đủ 5 ảnh chụp trực tiếp. Khi chụp từng phần, kiểm tra ít nhất 2 tem mỗi ảnh và xác nhận độ phủ cả bộ.',
      'Nếu chưa lưu được, giữ màn hình đang mở và thử lại sau khi xử lý nguyên nhân.',
    ],
    purpose:
      'Tìm cách xử lý theo thông báo đang hiển thị để có thể tiếp tục công việc mà không bỏ sót dữ liệu chưa lưu.',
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
export const captureTopics = [
  'capture',
  'fit',
  'set',
  'calib',
  'outline',
  'verify',
  'tissue',
  'review',
  'edit',
] as const;
export const groups = [
  ['Bắt đầu sử dụng', 'compass-outline', ['start']],
  ['Bệnh nhân', 'people-outline', ['records', 'barcode', 'patient', 'archive']],
  ['Vết thương và bộ ảnh', 'bandage-outline', ['wound', 'location', 'position', 'select', 'visit', 'visitDetail']],
  ['Chụp ảnh và gán nhãn', 'scan-outline', [...captureTopics, 'draft', 'tools', 'region', 'head']],
  ['Đánh giá', 'assessment-list', ['assess', 'size', 'exudate', 'symptom', 'finish']],
  ['Theo dõi diễn biến', 'trending-up-outline', ['history', 'comparison']],
  ['Album ảnh', 'images-outline', ['album', 'photo']],
  ['Trang chủ và việc cần làm', 'home-outline', ['notifications']],
  ['Máy plasma', 'plasma-device', ['devices', 'deviceLog']],
  ['Phác đồ', 'treatment-plan', ['plan']],
  ['Khảo sát và góp ý', 'chatbox-ellipses-outline', ['experience', 'criteria']],
  ['Lưu trữ và bảo vệ dữ liệu', 'lock-closed-outline', ['storage']],
  ['Lỗi thường gặp', 'help-buoy-outline', ['errors']],
] as const satisfies readonly (readonly [string, string, readonly Topic[]])[];

/** Bài liên quan, hiện ở cuối hướng dẫn theo màn. */
export const related: Partial<Record<Topic, readonly Topic[]>> = {
  devices: ['deviceLog'],
  deviceLog: ['devices', 'errors'],
  capture: ['visit', 'draft', 'storage'],
  select: ['visit'],
  visit: ['draft'],
  set: ['photo', 'draft'],
  photo: ['set', 'edit'],
  fit: ['calib', 'photo'],
  calib: ['tools'],
  head: ['tools'],
  outline: ['tools', 'draft'],
  tissue: ['region', 'tools', 'draft'],
  review: ['draft', 'storage'],
  edit: ['region', 'draft'],
  album: ['photo', 'visitDetail'],
  visitDetail: ['visit', 'photo'],
  wound: ['position', 'visitDetail'],
};
