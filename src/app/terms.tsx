import { View } from 'react-native';
import { Text } from '@/components/Text';
import { features } from '@/lib/variant';
import { Card, Disclosure, Divider, Header, Notice, Screen } from '@/components/ui';
import { TERMS_VERSION } from '@/lib/access';
import { C, space } from '@/theme';

/**
 * C04 Điều khoản. Stage 9A (bố cục riêng): mở từng điều trong cùng một thẻ. Phiên bản đặt đầu trang,
 * Giới hạn sử dụng luôn hiện khi thu gọn các điều.
 */
const FULL: { title: string; body: string }[] = [
  {
    title: '1. Phạm vi sử dụng',
    body: 'Hồ sơ trên máy chỉ lưu trên thiết bị này và không tự gửi đi. Khi đổi thiết bị, bạn sẽ không tự động thấy hồ sơ đó.\nKhi đăng nhập máy chủ bản thử, hồ sơ được lưu trên máy chủ.',
  },
  {
    title: '2. Tài khoản và vai trò',
    body: 'Bệnh nhân theo dõi hồ sơ của mình. Bác sĩ được phân công quản lý hồ sơ, chụp ảnh, nhập diện tích đã đo và đánh giá mức Nhẹ, Trung bình hoặc Nặng. Chọn vai trò để mở tài khoản trình diễn tương ứng.',
  },
  {
    title: '3. Thông tin được lưu',
    body: 'Ứng dụng lưu tài khoản, lịch trình, hồ sơ, ảnh, nhãn, số đo, phiếu đánh giá, báo cáo và lịch sử thiết bị.',
  },
  {
    title: '4. Đồng ý nghiên cứu riêng biệt',
    body: 'Trong Cài đặt, bạn có thể đồng ý hoặc rút lại sự đồng ý cho phép dùng ảnh để nghiên cứu. Bạn vẫn có thể theo dõi điều trị nếu không đồng ý.\nKhi bạn rút lại sự đồng ý, kho dữ liệu sẽ ngừng hiển thị và xuất ảnh. Các tệp đã tải trước đó không tự động được thu hồi.',
  },
  {
    title: '5. Bộ dữ liệu kỹ thuật',
    body: 'Kho chỉ nhận ảnh do bác sĩ thu thập và ghi diện tích. Ảnh phải được kiểm tra để bảo đảm không có khuôn mặt, giấy tờ hay thông tin nhận dạng.\nBản xuất dùng mã nghiên cứu và loại bỏ thông tin liên hệ cùng siêu dữ liệu ảnh. Người xem vẫn có thể nhận diện bệnh nhân qua nội dung ảnh. Bác sĩ cần kiểm tra kỹ trước khi xác nhận.',
  },
  {
    title: '6. Giới hạn của bản trình diễn',
    body: 'Ứng dụng mô phỏng đăng nhập và phân quyền trên thiết bị. Chức năng xác thực, bảo vệ dữ liệu và phân quyền phía máy chủ cần được triển khai trước khi dùng dữ liệu thật.\nỨng dụng hiển thị đánh giá của bác sĩ và không tự chẩn đoán.',
  },
];

/** Bản thu thập. Nội dung mô tả đúng cách ứng dụng xử lý dữ liệu, không thay phiếu đồng ý đã được hội đồng đạo đức duyệt. */
const COLLECT: typeof FULL = [
  {
    title: '1. Mục đích',
    body: 'Bác sĩ dùng ứng dụng để chụp ảnh vết thương, gán nhãn và tạo dữ liệu huấn luyện mô hình nhận diện vết thương.\nỨng dụng không chẩn đoán và không đưa ra chỉ định điều trị. Đường viền và diện tích gợi ý cần bác sĩ kiểm tra.',
  },
  {
    title: '2. Đồng ý của bệnh nhân',
    body: 'Chỉ chụp ảnh nghiên cứu sau khi bệnh nhân hoặc người đại diện ký phiếu đồng ý đã được đơn vị phê duyệt.\nẢnh chưa có ghi nhận đồng ý không vào tệp xuất.',
  },
  {
    title: '3. Dữ liệu trên máy',
    body: 'Ứng dụng lưu tên bác sĩ, mã bệnh nhân, ảnh mã, tuổi, giới tính, ảnh vết thương, nhãn, số đo, phiếu đánh giá và mã phiếu đồng ý.\nDữ liệu chỉ lưu trên thiết bị này và không tự gửi đi. Gỡ ứng dụng sẽ mất dữ liệu. Cần đặt khóa màn hình cho máy.',
  },
  {
    title: '4. Tệp xuất',
    body: 'Tệp ZIP dùng mã nghiên cứu, không có họ tên, số điện thoại, mã bệnh nhân hoặc tên bác sĩ. Siêu dữ liệu ảnh được loại bỏ.\nNội dung ảnh vẫn có thể nhận ra bệnh nhân. Kiểm tra ảnh không có khuôn mặt, giấy tờ hoặc dấu nhận dạng trước khi gửi. Chỉ gửi qua kênh được đơn vị cho phép.',
  },
  {
    title: '5. Rút đồng ý',
    body: 'Khi bệnh nhân rút đồng ý, bác sĩ ghi nhận trong hồ sơ. Ảnh không vào các lần xuất sau.\nTệp đã gửi không tự thu hồi. Cần báo nơi nhận dữ liệu để xóa ảnh.',
  },
];
const SECTIONS = features.demoData ? FULL : COLLECT;

export default function Terms() {
  return (
    <Screen header={<Header back title="Điều khoản" subtitle={`Phiên bản ${TERMS_VERSION}`} />}>
      <Notice tone="blue" icon="information-circle-outline">
        {features.demoData
          ? 'Bản trình diễn chỉ dùng dữ liệu mô phỏng. Ứng dụng chưa kết nối với hệ thống điều trị thật.'
          : 'Chỉ dùng với bệnh nhân thật sau khi việc thu thập ảnh được hội đồng đạo đức phê duyệt.'}
      </Notice>
      <Card style={{ gap: space.m }}>
        {SECTIONS.map((s, i) => (
          <View key={s.title} style={{ gap: space.s }}>
            {i > 0 && <Divider />}
            <Disclosure title={s.title} initiallyOpen={i === 0}>
              {s.body.split('\n').map((paragraph) => (
                <Text key={paragraph} style={{ color: C.textBody, lineHeight: 24 }}>
                  {paragraph}
                </Text>
              ))}
            </Disclosure>
          </View>
        ))}
      </Card>
    </Screen>
  );
}
