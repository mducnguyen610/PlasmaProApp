import { View } from 'react-native';

import { useInk } from '@/components/surface';
import { Text } from '@/components/Text';
import { T } from '@/theme';

// 09/12/2026: mỗi thao tác một màn (captureSteps.ts). Màn chọn bệnh nhân, vết thương của luồng B dùng hai bước đầu;
// màn chụp tự tính số bước theo phân loại ảnh.
export const FLOW_B_STEPS = ['Bệnh nhân', 'Vết thương', 'Chụp ảnh', 'Phân loại', 'Chọn vết', 'Hướng đầu', 'Đường viền', 'Chiều dài', 'Chiều rộng', 'Xem lại'];

/** Thanh tiến trình của luồng chụp: số bước, tên bước hiện tại, thanh chia đoạn. current tính từ 0. */
export function FlowProgress({ steps, current, flow, sub, nameShown, barOnly }: { steps: string[]; current: number; flow: 'A' | 'B'; /** Màn phụ trong bước (ví dụ Khoanh tay). */ sub?: string; /** 08/12/2026: màn đã có tiêu đề lớn là tên bước thì dòng tiến trình chỉ ghi số bước. */ nameShown?: boolean; /** 15/12/2026: buồng chụp nền tối ghi số bước cạnh tên bước, ở đây chỉ còn thanh chia đoạn. */ barOnly?: boolean }) {
  const C = useInk();
  return <View testID="tien-trinh" accessible accessibilityRole="progressbar" accessibilityLabel={`Luồng ${flow}, bước ${current + 1} trên ${steps.length}: ${steps[current]}`}
    accessibilityValue={{ min: 1, max: steps.length, now: current + 1 }} style={{ gap: 6 }}>
    {/* 02/12/2026 (tối ưu 22 màn): bỏ tên luồng ở bên phải, vì thanh tiêu đề đã ghi "Vết thương mới" hoặc "Theo dõi vết thương cũ". */}
    {barOnly ? null : <Text style={{ color: C.primary, fontWeight: '700', fontSize: T.small }}>{nameShown ? `Bước ${current + 1}/${steps.length}` : `Bước ${current + 1}/${steps.length} · ${steps[current]}${sub ? ` · ${sub}` : ''}`}</Text>}
    <View style={{ flexDirection: 'row', gap: 4 }}>
      {steps.map((s, i) => <View key={s} style={{ flex: 1, height: barOnly ? 4 : 6, borderRadius: 3, backgroundColor: i <= current ? C.primary : C.border }} />)}
    </View>
  </View>;
}
