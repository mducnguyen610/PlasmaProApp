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
  records: {
    title: 'Quản lý hồ sơ',
    quick: [
      'Nhập mã bệnh nhân vào ô “Tìm mã BN”.',
      'Nếu có mã vạch bệnh viện, chạm biểu tượng mã vạch để quét.',
      'Đối chiếu mã trên hồ sơ trước khi chọn vết thương.',
    ],
    purpose: 'Tìm đúng hồ sơ để các lần khám của cùng một bệnh nhân được lưu cùng nhau. Mã bệnh nhân trong ứng dụng và mã vạch bệnh viện có thể khác nhau.',
    steps: [
      'Nếu đã biết mã trong ứng dụng, nhập mã vào ô “Tìm mã BN”.',
      'Nếu chỉ có mã bệnh viện, mở trình quét bằng biểu tượng mã vạch rồi quét mã trên hồ sơ bệnh viện.',
      'Mở kết quả phù hợp. Kiểm tra mã bệnh nhân và danh sách vết thương trước khi ghi nhận lần khám.',
    ],
    result: 'Hồ sơ hiển thị các vết thương đã ghi nhận cho bệnh nhân vừa chọn.',
    note: 'Nếu không thấy hồ sơ, kiểm tra bộ lọc và danh sách đã lưu trữ trước khi quét lại.',
  },
  barcode: {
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
      'Chọn vết đã ghi nhận để tiếp tục theo dõi. Nếu đây là một tổn thương khác, dùng chức năng thêm vết thương.',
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
      'Tìm bệnh nhân theo mã trong ứng dụng hoặc dùng mã vạch bệnh viện. Kiểm tra hồ sơ tìm được.',
      'Đối chiếu vị trí và bên cơ thể. Nếu có nhiều vết ở gần nhau, kiểm tra thêm mã vết thương và ảnh cũ.',
      'Chạm “Chụp vết thương này”. Nếu có lựa chọn về lần khám, đọc kỹ ngày và thông tin bộ ảnh trước khi xác nhận.',
    ],
    result: 'Buồng chụp mở với thông tin nhận diện của vết thương đã chọn.',
    note: 'Nếu thông tin ở đầu buồng chụp không khớp, quay lại chọn đúng vết thương trước khi chụp.',
  },
  capture: {
    title: 'Chụp ảnh',
    quick: [
      'Kiểm tra mã bệnh nhân, mã vết thương và lần khám.',
      'Đặt trọn vết thương và tem, nếu có, trong khung. Chạm nút tròn để chụp.',
      'Chụp 3–5 ảnh rõ của cùng một vết thương rồi chọn “Tiếp”.',
    ],
    purpose: 'Tạo một bộ ảnh cho một vết thương trong lần khám này. Từ bộ ảnh, bác sĩ chọn một ảnh đại diện để đo và gán nhãn.',
    steps: [
      'Đối chiếu thông tin ở đầu màn hình. Loại khỏi khung hình những chi tiết có thể nhận diện bệnh nhân.',
      'Giữ máy ổn định, kiểm tra độ rõ của bờ vết thương và bốn góc tem nếu dùng tem. Chạm nút chụp.',
      'Xem lại từng ảnh, chụp lại ảnh mờ. Khi có từ 3 đến 5 ảnh hợp lệ, chọn “Tiếp”.',
    ],
    result: 'Ứng dụng chuyển sang bước chọn ảnh đại diện trong bộ ảnh vừa chụp.',
    note: 'Nếu chưa thể tiếp tục, kiểm tra số ảnh hợp lệ và chờ ứng dụng lưu xong ảnh vừa chụp.',
  },
  set: {
    title: 'Chọn ảnh đại diện',
    quick: [
      'Chạm từng ảnh thu nhỏ để xem ảnh lớn.',
      'Chọn ảnh rõ, thấy trọn bờ vết thương và đủ bốn góc tem nếu có.',
      'Chạm nút “Chọn ảnh này” để bắt đầu đo và gán nhãn.',
    ],
    purpose: 'Chọn một ảnh làm căn cứ cho đường viền, kích thước và vùng mô của vết thương trong lần khám.',
    steps: [
      'Chạm lần lượt vào các ảnh thu nhỏ. Kiểm tra độ nét của bờ vết thương trên ảnh lớn.',
      'Ưu tiên ảnh thấy trọn tổn thương. Nếu dùng tem để hiệu chuẩn, kiểm tra cả bốn góc tem đều rõ và nằm trong ảnh.',
      'Khi ảnh phù hợp đang hiển thị, chạm nút “Chọn ảnh này”. Kiểm tra lại phạm vi vết thương ở bước tiếp theo.',
    ],
    result: 'Chỉ ảnh đại diện được đo và gán nhãn. Các ảnh còn lại dùng để đối chiếu.',
    note: 'Nếu không có ảnh phù hợp, quay lại chụp thêm hoặc chụp lại trước khi đo.',
  },
  fit: {
    title: 'Kiểm tra ảnh',
    quick: [
      'Kiểm tra xem toàn bộ bờ vết thương có nằm trong ảnh hay không.',
      'Nếu thấy đủ, chọn “Nằm trọn trong ảnh” rồi “Dùng ảnh này”.',
      'Nếu thiếu bờ, chọn “Chỉ thấy một phần” và ưu tiên chụp lại.',
    ],
    purpose: 'Xác định ảnh có đủ thông tin để khoanh toàn bộ vết thương hay chỉ có thể dùng để tham khảo.',
    steps: [
      'Quan sát lần lượt toàn bộ bờ vết thương, nhất là những đoạn sát mép ảnh.',
      'Nếu thấy trọn bờ, chọn “Nằm trọn trong ảnh” rồi “Dùng ảnh này” để tiếp tục.',
      'Nếu một phần bị cắt hoặc che khuất, chọn “Chỉ thấy một phần”. Chụp lại nếu có thể. Nếu cần giữ ảnh này, chọn “Lưu ảnh”.',
    ],
    result: 'Lựa chọn vừa xác nhận cho biết ảnh có bao quát toàn bộ vết thương hay không.',
    note: 'Không dùng phần nhìn thấy trong ảnh để suy ra diện tích toàn vết thương.',
  },
  calib: {
    title: 'Hiệu chuẩn bằng tem',
    quick: [
      'Phóng to ảnh nếu cần. Chạm lần lượt bốn góc tem theo chu vi.',
      'Kéo từng điểm về đúng góc rồi chọn “Xác nhận tem”.',
      'Nếu không có tem hoặc tem bị mờ, chọn phương án không dùng tem và ghi lý do.',
    ],
    purpose: 'Dùng kích thước đã biết của tem để quy đổi khoảng cách trên ảnh sang đơn vị đo thực tế.',
    steps: [
      'Kiểm tra cả bốn góc tem. Dùng nút “1×” để thay đổi mức phóng đại nếu cần.',
      'Bắt đầu từ một góc và chạm lần lượt các góc liền kề theo cùng một chiều. Tránh nối chéo qua tâm tem.',
      'Kéo chỉnh từng điểm cho trùng với góc tương ứng. Kiểm tra hình vừa tạo rồi chọn “Xác nhận tem”.',
    ],
    result: 'Khi có đủ thông tin hiệu chuẩn, ứng dụng có thể quy đổi chiều dài sang cm và diện tích sang cm².',
    note: '“Chờ kích thước tem” nghĩa là chưa đủ dữ liệu để quy đổi. Nếu không thấy rõ góc tem, không đặt điểm theo phỏng đoán.',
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
    note: 'Nếu đổi điểm sau khi đã khoanh, kiểm tra lại đường viền và các đường đo trước khi lưu.',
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
      'Đặt điểm dọc bờ rồi chọn “Khép viền”, hoặc vẽ một nét về điểm đầu.',
      'Kiểm tra đường vừa vẽ rồi chọn “Lưu đường viền”.',
    ],
    purpose: 'Khoanh ranh giới toàn vết thương để xác định vùng đo diện tích và giới hạn các vùng mô.',
    steps: [
      'Nếu đường gợi ý bám đúng bờ, chọn “Xác nhận đường viền”. Nếu chưa khớp, chọn “Chỉnh đường viền”. Khi chưa có gợi ý, chọn “Khoanh thủ công”.',
      'Đặt các điểm liên tiếp dọc bờ rồi chọn “Khép viền”. Nếu vẽ tự do, đưa nét vẽ trở về gần điểm bắt đầu.',
      'Kiểm tra đường khép kín, không tự cắt và bao quanh điểm đã chọn. Chọn “Lưu đường viền” sau khi chỉnh.',
    ],
    result: 'Đường viền đã xác nhận xác định vùng dùng để tính diện tích khi ảnh có đủ thông tin hiệu chuẩn.',
    note: 'Nếu chưa xác định được bờ, chọn “Tiếp tục, chưa có đường viền” khi tùy chọn này xuất hiện.',
  },
  length: {
    title: 'Chiều dài',
    quick: [
      'Xác định hai đầu mút của chiều dài theo quy ước của khoa.',
      'Chạm vào hai đầu mút trên ảnh rồi kéo từng điểm để chỉnh.',
      'Chọn “Xác nhận chiều dài” hoặc bỏ qua nếu chưa xác định được.',
    ],
    purpose: 'Ghi lại đoạn thẳng biểu diễn chiều dài của vết thương trên ảnh đại diện.',
    steps: [
      'Kiểm tra đúng vết thương và đường viền trước khi đo. Xác định hai đầu mút theo quy ước đo của khoa.',
      'Chạm lần lượt vào hai vị trí trên ảnh. Quan sát đường nối giữa hai điểm, phóng to nếu cần kiểm tra vị trí đầu mút.',
      'Kéo từng điểm về vị trí phù hợp rồi chọn “Xác nhận chiều dài”. Nếu chưa xác định được, chọn bỏ qua.',
    ],
    result: 'Ứng dụng ghi nhận đoạn đo chiều dài và hiển thị giá trị theo cm khi có đủ dữ liệu hiệu chuẩn.',
    note: 'Nếu chỉnh lại đường viền, kiểm tra xem hai đầu mút còn phù hợp hay không.',
  },
  width: {
    title: 'Chiều rộng',
    quick: [
      'Chọn hai đầu mút của chiều rộng theo quy ước của khoa.',
      'Kéo từng điểm để chỉnh đường đo trên ảnh.',
      'Chọn “Xác nhận chiều rộng”. Nếu chưa xác định được hai đầu mút, chọn bỏ qua.',
    ],
    purpose: 'Ghi lại chiều rộng của cùng vết thương đã đo chiều dài để có thể đối chiếu kích thước qua các lần khám.',
    steps: [
      'Quan sát đường viền và đường chiều dài đã đặt. Xác định vị trí đo chiều rộng theo quy ước của khoa.',
      'Chạm vào hai đầu mút của đoạn đo. Phóng to để kiểm tra điểm đầu và điểm cuối nếu cần.',
      'Kéo chỉnh các điểm rồi chọn “Xác nhận chiều rộng”. Nếu không xác định được đoạn đo, chọn bỏ qua.',
    ],
    result: 'Đường chiều rộng được ghi nhận riêng và có giá trị theo cm khi đủ dữ liệu hiệu chuẩn.',
    note: 'Diện tích được xác định từ vùng đã khoanh hoặc số đo riêng. Không lấy chiều dài nhân chiều rộng để điền diện tích.',
  },
  tissue: {
    title: 'Gán vùng mô',
    quick: [
      'Chọn một loại mô rồi chọn “Khoanh vùng”.',
      'Khoanh phần mô tương ứng bên trong đường viền vết thương và xác nhận.',
      'Chọn “Thêm vùng” để khoanh tiếp hoặc “Tiếp tục” khi đã hoàn tất.',
    ],
    purpose: 'Đánh dấu vị trí từng loại mô trên ảnh đại diện. Mỗi lần khoanh chỉ gán một loại mô cho vùng đang vẽ.',
    steps: [
      'Chọn loại mô cần đánh dấu và chọn “Khoanh vùng”. Xác định ranh giới của một vùng mô bên trong đường viền toàn vết thương.',
      'Khoanh theo ranh giới vừa xác định. Kiểm tra loại mô và hình vừa vẽ rồi xác nhận vùng đó.',
      'Chọn “Thêm vùng” nếu còn vùng khác. Có thể giữ loại mô cũ hoặc chọn loại khác trước khi khoanh. Chọn “Tiếp tục” khi xong.',
    ],
    result: 'Ảnh hiển thị các vùng đã xác nhận để bác sĩ kiểm tra trước khi lưu.',
    note: 'Nếu chưa khoanh vùng mô, tỷ lệ mô chưa được xác định. Không mặc định tỷ lệ là 0%.',
  },
  verify: {
    title: 'Kiểm tra số đo',
    quick: [
      'Đối chiếu đường viền, đường đo và nguồn của từng số đo.',
      'Nếu đã đo độc lập, nhập diện tích toàn vết thương theo cm² và chọn phương pháp đo.',
      'Kiểm tra đơn vị trước khi lưu. Để trống nếu chưa đo.',
    ],
    purpose: 'Phân biệt số đo bác sĩ thu được từ một phương pháp độc lập với giá trị ứng dụng ước tính trên ảnh.',
    steps: [
      'Kiểm tra đường viền và các đường đo trên ảnh. Nếu thấy sai, quay lại chỉnh trước khi ghi nhận kết quả.',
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
      'Đối chiếu thông tin ở đầu màn hình với hồ sơ. Xem lại ảnh đại diện, đường viền, kích thước và các vùng mô đã đánh dấu.',
      'Chọn “Sửa” ở mục chưa đúng. Sau khi chỉnh, trở về màn xem lại và kiểm tra những mục ứng dụng yêu cầu xác nhận lại.',
      'Chọn “Lưu và đánh giá” để mở phiếu ngay. Nếu chưa đánh giá, chọn “Chỉ lưu ảnh”.',
    ],
    result: 'Sau khi lưu thành công, bộ ảnh nằm trong lịch sử của vết thương. Có thể tiếp tục lập phiếu từ “Cần đánh giá”.',
    note: 'Nếu có cảnh báo thay bộ ảnh, kiểm tra kỹ ngày khám và bộ ảnh sẽ bị thay trước khi đồng ý.',
  },
  edit: {
    title: 'Lưu nhãn đã sửa',
    quick: [
      'Đối chiếu ảnh gốc với đường viền, đường đo và vùng mô vừa chỉnh.',
      'Kiểm tra các mục cần xác nhận lại sau khi sửa.',
      'Chọn “Lưu nhãn” rồi xem lại phiếu liên quan nếu ứng dụng yêu cầu.',
    ],
    purpose: 'Cập nhật phần đánh dấu trên ảnh đại diện của một lần khám đã có mà không tạo thêm lần khám mới.',
    steps: [
      'Kiểm tra ngày khám và mã vết thương. Mở phần cần chỉnh rồi đối chiếu với ảnh gốc.',
      'Sau khi sửa đường viền, kiểm tra lại hai đường đo và từng vùng mô. Xử lý các mục được đánh dấu cần xác nhận lại.',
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
      'Chạm từng ảnh thu nhỏ để xem chi tiết. Kiểm tra ảnh đại diện trước khi xem số đo.',
    ],
    purpose: 'Tìm lại ảnh của một lần khám và phân biệt ảnh dùng để đo với các ảnh bổ sung trong cùng bộ.',
    steps: [
      'Mở “Hình ảnh”. Nhập mã bệnh nhân hoặc lọc theo khoảng thời gian chụp. Nếu kết quả trống, kiểm tra lại bộ lọc đang dùng.',
      'Đối chiếu mã vết thương, vị trí và ngày khám trên kết quả trước khi mở bộ ảnh.',
      'Chạm từng ảnh thu nhỏ để kiểm tra. Tìm ảnh được đánh dấu là ảnh đại diện khi cần đối chiếu đường viền và số đo.',
    ],
    result: 'Các ảnh bổ sung cung cấp góc nhìn khác của cùng vết thương. Số đo của bộ ảnh gắn với ảnh đại diện.',
    note: 'Khi đổi ảnh đại diện, kiểm tra yêu cầu đo lại và xác nhận lại phiếu đánh giá.',
  },
  assess: {
    title: 'Đánh giá vết thương',
    quick: [
      'Mở “Cần đánh giá” và chọn bộ ảnh đúng vết thương, đúng lần khám.',
      'Điền các mục bắt buộc. Mở “Đánh giá bổ sung” nếu cần.',
      'Chọn “Xác nhận và lưu” để hoàn tất hoặc “Lưu nháp” để tiếp tục sau.',
    ],
    purpose: 'Mỗi phiếu ghi nhận tình trạng của một vết thương trong một lần khám. Bác sĩ chỉ cần đánh giá một lần cho cả bộ ảnh.',
    steps: [
      'Trong “Cần đánh giá”, chọn bộ ảnh theo mã bệnh nhân, vị trí vết thương và ngày khám. Nếu đã có bản nháp, mở lại để tiếp tục.',
      'Kiểm tra số đo trên ảnh đại diện rồi điền các mục bắt buộc. Mở “Đánh giá bổ sung” nếu cần ghi thêm thông tin.',
      'Xem lại nội dung và chọn “Xác nhận và lưu”. Nếu chưa hoàn tất, chọn “Lưu nháp”.',
    ],
    result: 'Có thể xem lại phiếu đã hoàn thành trong thẻ “Đã đánh giá”.',
    note: 'Ứng dụng ghi nhận đánh giá của bác sĩ. Các số đo trên ảnh không tự xác định tình trạng vết thương.',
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
    title: 'Kích thước và nền vết thương',
    quick: [
      'Đối chiếu kích thước, diện tích và nguồn số đo với ảnh đại diện.',
      'Nếu đường viền chưa đúng, chọn “Chỉnh vùng đo”.',
      'Kiểm tra bờ vết thương và vùng mô. Nếu chưa khoanh vùng, tỷ lệ mô chưa được xác định.',
    ],
    purpose: 'Kiểm tra dữ liệu trên ảnh đại diện trước khi ghi nhận kích thước và tình trạng nền vết thương vào phiếu.',
    steps: [
      'Đọc chiều dài, chiều rộng, diện tích và nguồn của từng số đo. Phân biệt giá trị tạm tính với kết quả bác sĩ đã xác nhận.',
      'Nếu cần sửa đường viền, chọn “Chỉnh vùng đo”. Sau khi trở về phiếu, kiểm tra lại các giá trị đã thay đổi.',
      'Đối chiếu các vùng mô với ảnh, chỉnh vùng nếu cần và hoàn thành các tiêu chí về bờ và nền vết thương đang hiển thị.',
    ],
    result: 'Phiếu thể hiện thông tin kích thước và tình trạng mô đã ghi nhận cho lần khám.',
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
      'Chọn “Xác nhận và lưu” để hoàn tất hoặc “Lưu nháp” để làm tiếp sau.',
    ],
    purpose: 'Rà soát nội dung của cả phiếu và phân biệt việc lưu một bản đang làm dở với xác nhận kết quả chính thức.',
    steps: [
      'Kiểm tra đúng vết thương và lần khám. Mở từng mục cần sửa, bổ sung thông tin rồi quay lại màn xem lại.',
      'Chọn “Hướng theo dõi”. Trong “Ngày tái đánh giá”, chọn thời điểm phù hợp hoặc “Chưa xác định” nếu chưa ấn định ngày.',
      'Chọn “Xác nhận và lưu” khi đã hoàn tất. Nếu cần bổ sung sau, chọn “Lưu nháp”.',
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
      'Nếu chưa thể chọn ảnh đại diện, kiểm tra bộ ảnh có từ 3 đến 5 ảnh hợp lệ.',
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
export const groups = [
  ['Quản lý hồ sơ', 'folder-outline', ['records', 'barcode', 'patient', 'archive']],
  ['Quản lý vết thương', 'bandage-outline', ['wound', 'location', 'select']],
  ['Chụp ảnh', 'camera-outline', ['capture', 'set', 'fit', 'calib']],
  ['Gán nhãn', 'create-outline', ['target', 'head', 'outline', 'length', 'width', 'tissue', 'verify', 'review', 'edit']],
  ['Đánh giá', 'clipboard-outline', ['assess', 'history', 'size', 'exudate', 'symptom', 'finish']],
  ['Album ảnh', 'images-outline', ['album']],
  ['Phác đồ', 'document-text-outline', ['plan']],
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
