import { useRef, type ReactNode } from 'react';
import { View } from 'react-native';

import { Text } from '@/components/Text';
import type { AimView } from '@/lib/capture/useWoundTracker';
import { space, stage, T } from '@/theme';

const BOX = 76;

// Màu khung lấy nét không dùng xanh lá, để dành cho trạng thái sẵn sàng chụp.
const aimColor = (aim: AimView | null) => aim?.status === 'missed' ? stage.amber : stage.guide;

/** Lời nhắc chạm vào vết. Nằm trên ảnh khi khung đủ lớn, chuyển ra ngoài ảnh khi khung nhỏ. */
export function AimHint({ aim, found, outside }: { aim: AimView | null; found: boolean; outside?: boolean }) {
  const text = aim?.status === 'searching' ? 'Đang tìm viền…'
    : aim?.status === 'found' ? 'Đang bám theo vết'
    : aim?.status === 'missed' ? 'Chưa thấy bờ rõ. Chạm lại hoặc khoanh sau khi chụp'
    : found ? 'Viền sai? Chạm vào vết' : 'Chạm vào vết để tìm viền';
  return <Text testID="nhac-cham-vet" accessibilityLiveRegion="polite" style={{ backgroundColor: stage.underlay, color: aim ? aimColor(aim) : stage.text, fontSize: T.caption, fontWeight: '600',
    textAlign: 'center', alignSelf: 'center', borderRadius: space.xs, paddingHorizontal: space.xs, paddingVertical: outside ? 0 : space.xxs, overflow: 'hidden' }}>{text}</Text>;
}

/** Lớp nhận chạm trên khung xem: chạm vào vết để lấy nét tại đó và tìm viền quanh điểm chạm. */
export function AimLayer({ side, aim, hint, onAim }: { side: number; aim: AimView | null; hint?: ReactNode; onAim: (x: number, y: number) => void }) {
  const down = useRef<{ x: number; y: number } | null>(null);
  return <View testID="lop-cham-vet" accessible accessibilityRole="button" accessibilityLabel="Lấy nét và tìm viền vết thương"
    accessibilityHint="Chạm vào vết thương trên khung hình. Với trình đọc màn hình, đưa vết vào giữa khung rồi kích hoạt."
    accessibilityActions={[{ name: 'activate' }]} onAccessibilityAction={() => onAim(0.5, 0.5)}
    onStartShouldSetResponder={() => true}
    onResponderGrant={({ nativeEvent: e }) => { down.current = { x: e.pageX, y: e.pageY }; }}
    onResponderTerminate={() => { down.current = null; }}
    onResponderRelease={({ nativeEvent: e }) => {
      const start = down.current;
      down.current = null;
      if (!start || Math.hypot(e.pageX - start.x, e.pageY - start.y) > 10) return;
      const x = e.locationX / side, y = e.locationY / side;
      if (x > 0 && x < 1 && y > 0 && y < 1) onAim(x, y);
    }}
    style={{ position: 'absolute', inset: 0 }}>
    {aim && <View pointerEvents="none" testID="vong-lay-net" style={{ position: 'absolute', left: aim.x * side - BOX / 2, top: aim.y * side - BOX / 2,
      width: BOX, height: BOX, borderRadius: space.s, borderWidth: 2, borderColor: aimColor(aim) }} />}
    {!!hint && <View pointerEvents="none" style={{ position: 'absolute', left: space.s, right: space.s, bottom: space.s, alignItems: 'center' }}>{hint}</View>}
  </View>;
}
