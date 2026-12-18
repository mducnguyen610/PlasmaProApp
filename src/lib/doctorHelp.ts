// Nội dung ngoại tuyến dùng chung cho thư viện và trợ giúp tại chỗ.
import type { StepName } from './captureSteps';

type Lesson = readonly [string, string, string, string];
export const lessons = {
  records: ['Quản lý hồ sơ', 'Nhập mã BN để tìm hồ sơ đã lưu.', 'Hoặc chạm biểu tượng mã vạch để quét mã bệnh viện.', 'Đối chiếu mã BN rồi mở hồ sơ để xem các vết thương.'],
  barcode: ['Quét mã bệnh nhân', 'Cho phép dùng camera trên bản Android hỗ trợ quét mã.', 'Đưa mã vạch vào khung rồi bấm nút quét.', 'Đối chiếu đúng hồ sơ trước khi liên kết hoặc thay ảnh mã.'],
  archive: ['Hồ sơ đã lưu trữ', 'Tìm theo mã BN.', 'Mở hồ sơ để xem lại dữ liệu.', 'Khôi phục hồ sơ trước khi tiếp tục theo dõi.'],
  patient: ['Hồ sơ bệnh nhân', 'Đối chiếu mã BN trên tiêu đề.', 'Mở vết cần xem theo mã VT và vị trí.', 'Chỉ thêm vết mới khi chưa có vết tương ứng.'],
  wound: ['Quản lý vết thương', 'Kiểm tra mã BN, mã VT và bên cơ thể.', 'Xem bộ ảnh theo lần khám trong mục Ảnh.', 'Mở Đánh giá để xem diễn biến hoặc Phác đồ để xem kế hoạch.'],
  location: ['Thêm vết thương', 'Chọn vùng cơ thể, vị trí và bên nếu có.', 'Xác nhận vị trí và kiểm tra các vết trùng vị trí.', 'Ghi nguyên nhân và trạng thái xác nhận trước khi tiếp tục.'],
  select: ['Chọn vết để chụp', 'Quét mã hoặc tìm hồ sơ bằng mã BN.', 'Chọn đúng vết theo mã và vị trí. Chỉ thêm vết mới nếu cần.', 'Bấm Chụp vết thương này. Kiểm tra lượt khám khi được hỏi.'],
  capture: ['Chụp ảnh', 'Kiểm tra mã BN, mã VT và lần khám. Tránh chụp thông tin cá nhân.', 'Giữ trọn vết và tem nếu có trong khung. Chạm nút tròn để chụp.', 'Chụp 3–5 ảnh rõ của cùng một vết. Bấm Tiếp khi đủ ảnh.'],
  set: ['Chọn ảnh đại diện', 'Chạm từng ảnh nhỏ để kiểm tra độ rõ.', 'Ưu tiên ảnh thấy trọn vết và đủ bốn góc tem nếu có.', 'Bấm Chọn ảnh này. Chỉ ảnh đại diện được đo và gán nhãn.'],
  fit: ['Kiểm tra ảnh', 'Nếu thấy đủ mép vết, chọn Nằm trọn trong ảnh rồi Dùng ảnh này.', 'Nếu thiếu mép, chọn Chỉ thấy một phần và chụp lại khi có thể.', 'Nếu cần giữ ảnh một phần, chọn Lưu ảnh. Không đo toàn vết từ ảnh này.'],
  calib: ['Hiệu chuẩn tem', 'Chạm bốn góc theo chu vi tem. Dùng nút 1× để phóng to.', 'Kéo chỉnh sát góc rồi bấm Xác nhận tem. Chờ kích thước tem nghĩa là chưa quy đổi được sang cm.', 'Nếu thiếu tem hoặc tem không rõ, chọn mục không sử dụng tem và ghi đúng lý do.'],
  target: ['Chọn điểm trên vết', 'Xác định đúng vết cần theo dõi.', 'Chạm bên trong vết. Chạm lại nếu cần đổi điểm.', 'Bấm Xác nhận điểm. Khi đổi điểm, kiểm tra lại viền và đường đo.'],
  head: ['Xác định hướng đầu', 'Chạm lên ảnh về phía đầu bệnh nhân.', 'Kéo đầu mũi tên để chỉnh hướng rồi bấm Xác nhận hướng.', 'Nếu không xác định được, chọn Bỏ qua hướng đầu.'],
  outline: ['Đường viền', 'Chỉ xác nhận viền gợi ý khi phù hợp. Nếu cần, chọn Chỉnh đường viền hoặc Khoanh thủ công.', 'Khoanh bằng điểm rồi Khép viền, hoặc vẽ tự do một nét về gần điểm đầu.', 'Kiểm tra viền kín, không tự cắt và bao quanh điểm đã chọn. Bấm Lưu đường viền.'],
  length: ['Chiều dài', 'Chạm hai đầu mút của chiều dài theo quy ước của khoa.', 'Kéo chỉnh rồi bấm Xác nhận chiều dài.', 'Chọn Bỏ qua nếu không xác định được. Đường chưa hiệu chuẩn chưa cho số đo theo cm.'],
  width: ['Chiều rộng', 'Đặt hai đầu mút của chiều rộng theo quy ước của khoa.', 'Kéo chỉnh rồi bấm Xác nhận chiều rộng hoặc Bỏ qua nếu không xác định được.', 'Không tính diện tích bằng chiều dài nhân chiều rộng.'],
  tissue: ['Gán vùng mô', 'Chọn một loại mô và bấm Khoanh vùng.', 'Khoanh vùng trong viền toàn vết rồi xác nhận từng vùng.', 'Chọn Thêm vùng để khoanh tiếp hoặc Tiếp tục khi đã kiểm tra xong.'],
  verify: ['Kiểm chứng số đo', 'Đối chiếu các dấu trên ảnh và nguồn số đo.', 'Nếu có số đo độc lập, nhập diện tích toàn vết theo cm² và phương pháp đo rồi lưu.', 'Để trống khi chưa đo. Không dùng ước tính từ tem hoặc AI làm số đo chính thức.'],
  review: ['Xem lại và lưu', 'Kiểm tra mã hồ sơ, lần khám và ảnh đại diện.', 'Chạm Sửa ở mục cần chỉnh. Kiểm tra cảnh báo thay ảnh nếu có.', 'Chọn Lưu và đánh giá để mở phiếu hoặc Chỉ lưu ảnh để đánh giá sau.'],
  edit: ['Lưu nhãn đã sửa', 'Đối chiếu ảnh gốc và các dấu mới.', 'Kiểm tra lại đường đo và vùng mô sau khi sửa viền.', 'Bấm Lưu nhãn. Xác nhận lại phiếu liên quan khi được yêu cầu.'],
  album: ['Album ảnh', 'Tìm theo mã BN hoặc lọc theo ngày chụp.', 'Mở bộ ảnh của đúng vết và lần khám.', 'Xem từng ảnh nhỏ. Khi đổi ảnh đại diện, kiểm tra lại các dấu trên ảnh mới.'],
  assess: ['Đánh giá', 'Mở Cần đánh giá để tìm bộ ảnh chưa hoàn tất phiếu.', 'Chọn đúng vết và lần khám. Mỗi phiếu đánh giá cả vết thương.', 'Mở Đã đánh giá để xem lại phiếu đã lưu.'],
  size: ['Kích thước và nền vết thương', 'Kiểm tra ảnh đại diện và các số đo đã xác nhận.', 'Chỉnh vùng đo trên ảnh nếu cần. Kiểm tra tình trạng bờ và tỷ lệ mô.', 'Chưa gán vùng mô không có nghĩa là tỷ lệ bằng 0%.'],
  exudate: ['Dịch tiết và da quanh vết', 'Chọn lượng dịch tiết.', 'Ghi tính chất dịch khi có dịch.', 'Chọn các tình trạng da quanh vết đã ghi nhận. Mở phần bổ sung nếu cần.'],
  symptom: ['Triệu chứng và diễn biến', 'Ghi nguồn thông tin và mức đau theo thang 0–10.', 'Ghi nhận dấu hiệu nghi nhiễm trùng theo đánh giá thực tế.', 'So sánh với lần trước nếu có. Chọn Chưa đủ dữ liệu khi chưa thể so sánh.'],
  finish: ['Xem lại đánh giá', 'Mở từng mục còn thiếu để bổ sung.', 'Chọn hướng theo dõi và ngày tái đánh giá hoặc Chưa xác định.', 'Bấm Xác nhận và lưu khi đủ thông tin. Chọn Lưu nháp nếu cần tiếp tục sau.'],
  plan: ['Phác đồ', 'Kiểm tra đúng bệnh nhân và vết thương.', 'Đối chiếu thời gian, lịch và thông số với phác đồ đã chỉ định.', 'Khi thay đổi, kiểm tra ngày áp dụng và lý do trước khi xác nhận.'],
  errors: ['Lỗi thường gặp', 'Ảnh mờ không được tính vào bộ. Giữ máy ổn định và chụp lại.', 'Nếu chưa thể tiếp tục, kiểm tra số ảnh hợp lệ và ảnh đại diện.', 'Nếu lưu lỗi, giữ màn hình để thử lại. Dùng Lưu nháp và thoát khi cần tạm dừng.'],
} as const satisfies Record<StepName, Lesson> & Record<string, Lesson>;
export type Topic = keyof typeof lessons;
export const groups = [
  ['Quản lý hồ sơ', 'folder-outline', ['records', 'barcode', 'patient', 'archive']],
  ['Quản lý vết thương', 'bandage-outline', ['wound', 'location', 'select']],
  ['Chụp ảnh', 'camera-outline', ['capture', 'set', 'fit', 'calib']],
  ['Gán nhãn', 'create-outline', ['target', 'head', 'outline', 'length', 'width', 'tissue', 'verify', 'review', 'edit']],
  ['Đánh giá', 'clipboard-outline', ['assess', 'size', 'exudate', 'symptom', 'finish']],
  ['Album ảnh', 'images-outline', ['album']],
  ['Phác đồ', 'document-text-outline', ['plan']],
  ['Lỗi thường gặp', 'help-buoy-outline', ['errors']],
] as const satisfies readonly (readonly [string, string, readonly Topic[]])[];

export function findHelp(query: string) {
  const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replaceAll('đ', 'd');
  const q = fold(query.trim());
  return groups.flatMap(([title, , ids]) => ids.filter(id => fold([title, ...lessons[id]].join(' ')).includes(q)));
}
