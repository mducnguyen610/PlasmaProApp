import { View } from 'react-native';
import { Text } from '@/components/Text';
import { Card, Disclosure, Divider, Header, Notice, Screen } from '@/components/ui';
import { TERMS_VERSION } from '@/lib/access';
import { C, T } from '@/theme';

/**
 * C04 Điều khoản. Stage 9A (bố cục riêng): mở từng điều trong cùng một thẻ. Phiên bản đặt đầu trang,
 * Giới hạn sử dụng luôn hiện khi thu gọn các điều.
 */
const SECTIONS: { title: string; body: string }[] = [
  { title: '1. Phạm vi sử dụng', body: 'Dữ liệu chỉ lưu trên thiết bị này. Ứng dụng không đồng bộ với máy chủ. Khi đổi thiết bị, bạn sẽ không tự động thấy hồ sơ đã lưu.' },
  { title: '2. Tài khoản và vai trò', body: 'Bệnh nhân theo dõi hồ sơ của mình. Bác sĩ được phân công quản lý hồ sơ, chụp ảnh, nhập diện tích đã đo và đánh giá mức Nhẹ, Trung bình hoặc Nặng. Chọn vai trò để mở tài khoản trình diễn tương ứng.' },
  { title: '3. Thông tin được lưu', body: 'Ứng dụng lưu tài khoản, lịch trình, hồ sơ, ảnh, nhãn, số đo, phiếu đánh giá, báo cáo và lịch sử thiết bị.' },
  { title: '4. Đồng ý nghiên cứu riêng biệt', body: 'Trong Cài đặt, bạn có thể đồng ý hoặc rút lại sự đồng ý cho phép dùng ảnh để nghiên cứu. Bạn vẫn có thể theo dõi điều trị nếu không đồng ý.\nKhi bạn rút lại sự đồng ý, kho dữ liệu sẽ ngừng hiển thị và xuất ảnh. Các tệp đã tải trước đó không tự động được thu hồi.' },
  { title: '5. Bộ dữ liệu kỹ thuật', body: 'Kho chỉ nhận ảnh do bác sĩ thu thập và ghi diện tích. Ảnh phải được kiểm tra để bảo đảm không có khuôn mặt, giấy tờ hay thông tin nhận dạng.\nBản xuất dùng mã nghiên cứu và loại bỏ thông tin liên hệ cùng siêu dữ liệu ảnh. Người xem vẫn có thể nhận diện bệnh nhân qua nội dung ảnh. Bác sĩ cần kiểm tra kỹ trước khi xác nhận.' },
  { title: '6. Giới hạn của bản trình diễn', body: 'Ứng dụng mô phỏng đăng nhập và phân quyền trên thiết bị. Chức năng xác thực, bảo vệ dữ liệu và phân quyền phía máy chủ cần được triển khai trước khi dùng dữ liệu thật.\nỨng dụng hiển thị đánh giá của bác sĩ và không tự chẩn đoán.' },
];

export default function Terms() {
  return <Screen header={<Header back title="Điều khoản" subtitle={`Phiên bản ${TERMS_VERSION}`} />}>
    <Notice tone="blue" icon="information-circle-outline">Bản trình diễn chỉ dùng dữ liệu mô phỏng. Ứng dụng chưa kết nối với hệ thống điều trị thật.</Notice>
    <Card style={{ gap: 14 }}>
      <Text accessibilityRole="header" style={{ fontSize: T.titleM, fontWeight: '700', color: C.text }}>Điều khoản sử dụng và quyền riêng tư</Text>
      {SECTIONS.map((s, i) => (
        <View key={s.title} style={{ gap: 6 }}>
          {i > 0 && <Divider />}
          <Disclosure title={s.title} initiallyOpen={i === 0}>
            {s.body.split('\n').map(paragraph => (
              <Text key={paragraph} style={{ color: C.textBody, lineHeight: 24 }}>{paragraph}</Text>
            ))}
          </Disclosure>
        </View>
      ))}
    </Card>
  </Screen>;
}
