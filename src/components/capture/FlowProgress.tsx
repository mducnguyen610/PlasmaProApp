import { View } from 'react-native';

import { Text } from '@/components/Text';
import { C, T } from '@/theme';

// 08/12/2026: thêm Phân loại (vết trong khung, vượt khung, đã đóng) và Đánh dấu (hướng đầu, đường đo) sau Kết quả.
export const FLOW_A_STEPS = ['Chụp', 'Kết quả', 'Phân loại', 'Đánh dấu', 'Kiểm chứng', 'Đánh giá', 'Bệnh nhân', 'Vết thương', 'Lưu'];
export const FLOW_B_STEPS = ['Bệnh nhân', 'Vết thương', 'Chụp', 'Kết quả', 'Phân loại', 'Đánh dấu', 'Kiểm chứng', 'Đánh giá', 'Lưu'];

/** Thanh tiến trình của luồng chụp: số bước, tên bước hiện tại, thanh chia đoạn. current tính từ 0. */
export function FlowProgress({ steps, current, flow }: { steps: string[]; current: number; flow: 'A' | 'B' }) {
  return <View testID="tien-trinh" accessible accessibilityRole="progressbar" accessibilityLabel={`Luồng ${flow}, bước ${current + 1} trên ${steps.length}: ${steps[current]}`}
    accessibilityValue={{ min: 1, max: steps.length, now: current + 1 }} style={{ gap: 6 }}>
    {/* 02/12/2026 (tối ưu 22 màn): bỏ tên luồng ở bên phải, vì thanh tiêu đề đã ghi "Vết thương mới" hoặc "Theo dõi vết thương cũ". */}
    <Text style={{ color: C.primary, fontWeight: '700', fontSize: T.small }}>{`Bước ${current + 1}/${steps.length} · ${steps[current]}`}</Text>
    <View style={{ flexDirection: 'row', gap: 4 }}>
      {steps.map((s, i) => <View key={s} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: i <= current ? C.primary : C.border }} />)}
    </View>
  </View>;
}
