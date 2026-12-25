import { Image } from 'react-native';

import { features } from '@/lib/variant';
import { radius } from '@/theme';

// Cùng tệp với biểu tượng cài đặt và favicon. Tên ứng dụng nằm ngay cạnh.
const mark = features.doctorExport
  ? require('../../assets/images/thu-thap/icon.png')
  : require('../../assets/images/icon.png');

export function AppMark({ compact = false }: { compact?: boolean }) {
  const size = compact ? 26 : 60;
  return <Image source={mark} testID="bieu-tuong-ung-dung" accessible={false}
    style={{ width: size, height: size, borderRadius: compact ? radius.s : radius.card }} />;
}
