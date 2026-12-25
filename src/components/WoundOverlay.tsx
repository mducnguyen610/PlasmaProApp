import { View } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';

import { Text } from '@/components/Text';
import { coverMap, type WoundDetection } from '@/lib/capture/woundDetect';
import { C, stage, T } from '@/theme';

/** Bề rộng ước lượng của nhãn "Viền gợi ý", chỉ để chọn chỗ đặt không che tem hoặc mũi tên. */
const HINT = { w: 84, h: 24 };

/**
 * Viền khoanh vết thương, bám theo vị trí dò được trên khung camera (hiển thị kiểu cover).
 * suggestion: viền tạm trong buồng chụp của bác sĩ. Nét đứt vàng kèm nhãn "Viền gợi ý", không dùng màu của trạng thái sẵn sàng chụp.
 * avoid: vùng của tem và mũi tên (tọa độ 0..1 của khung) để nhãn không che.
 */
export function WoundOverlay({ detection, viewWidth, viewHeight, color, label, suggestion, avoid = [] }: {
  detection: WoundDetection | null; viewWidth: number; viewHeight: number; color: string; label?: string;
  suggestion?: boolean; avoid?: (readonly (readonly number[])[])[];
}) {
  if (!detection?.found || !detection.box || !viewWidth || !viewHeight) return null;
  const map = coverMap(detection.width, detection.height, viewWidth, viewHeight);
  // Hull từ khung trước có thể lệch nhẹ so với hộp đã làm mượt; dời theo tâm hộp.
  const shift = detection.center && detection.hull.length
    ? (() => {
      const cx = detection.hull.reduce((s, p) => s + p[0], 0) / detection.hull.length;
      const cy = detection.hull.reduce((s, p) => s + p[1], 0) / detection.hull.length;
      return { dx: detection.center.x - cx, dy: detection.center.y - cy };
    })()
    : { dx: 0, dy: 0 };
  const outline = detection.hull.map(([x, y]) => map.toView(x + shift.dx, y + shift.dy));
  const points = outline.map((v) => `${v.x},${v.y}`).join(' ');
  const top = map.toView(detection.box.x, detection.box.y);
  if (suggestion) {
    const xs = outline.map((v) => v.x), ys = outline.map((v) => v.y);
    const mid = (Math.min(...xs) + Math.max(...xs)) / 2 - HINT.w / 2;
    const clamp = (v: number, max: number) => Math.max(8, Math.min(max - 8, v));
    const places = [[mid, Math.min(...ys) - HINT.h - 6], [mid, Math.max(...ys) + 6], [8, 8], [viewWidth, 8], [8, viewHeight - HINT.h - 8]]
      .map(([x, y]) => [clamp(x, viewWidth - HINT.w), clamp(y, viewHeight - HINT.h)]);
    const free = places.find(([x, y]) => !avoid.some((q) => {
      const qx = q.map((p) => p[0] * viewWidth), qy = q.map((p) => p[1] * viewHeight);
      return x < Math.max(...qx) + 4 && x + HINT.w > Math.min(...qx) - 4 && y < Math.max(...qy) + 4 && y + HINT.h > Math.min(...qy) - 4;
    })) ?? places[0];
    return <View pointerEvents="none" testID="vien-goi-y" accessible accessibilityRole="image" accessibilityLabel="Viền gợi ý quanh vết. Chưa dùng để đo."
      style={{ position: 'absolute', left: 0, top: 0, width: viewWidth, height: viewHeight }}>
      <Svg width={viewWidth} height={viewHeight}>
        <Polygon points={points} fill="none" stroke={stage.underlay} strokeWidth={5} strokeLinejoin="round" />
        <Polygon testID="net-vien-goi-y" points={points} fill="none" stroke={stage.guide} strokeWidth={2.5} strokeDasharray={[8, 5]} strokeLinejoin="round" />
      </Svg>
      <Text testID="nhan-vien-goi-y" style={{ position: 'absolute', left: free[0], top: free[1], color: stage.guide, backgroundColor: stage.underlay, fontSize: T.caption,
        fontWeight: '700', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, overflow: 'hidden' }}>Viền gợi ý</Text>
    </View>;
  }
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: viewWidth, height: viewHeight }}>
      <Svg width={viewWidth} height={viewHeight}>
        <Polygon points={points} fill={color + '33'} stroke={color} strokeWidth={3} strokeLinejoin="round" />
      </Svg>
      {label ? (
        <View style={{ position: 'absolute', left: Math.max(4, top.x), top: Math.max(4, top.y - 30), backgroundColor: color, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 }}>
          <Text style={{ color: C.onPrimary, fontWeight: '700', fontSize: T.caption }}>{label}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** Viền vết thương trên ảnh tĩnh hiển thị vừa khít (cùng tỉ lệ). */
export function WoundOutline({ hull, color }: { hull: [number, number][]; color: string }) {
  if (hull.length < 3) return null;
  return (
    <Svg pointerEvents="none" width="100%" height="100%" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} viewBox="0 0 1 1" preserveAspectRatio="none">
      <Polygon points={hull.map(([x, y]) => `${x},${y}`).join(' ')} fill={color + '33'} stroke={color} strokeWidth={0.006} strokeLinejoin="round" />
    </Svg>
  );
}
