import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';

import { Text, useScaledSize } from '@/components/Text';
import { fmtDate } from '@/lib/format';
import { formatAreaDisplay } from '@/lib/naming';
import type { WoundImage } from '@/lib/types';
import { chartPoints } from '@/lib/woundSummary';
import { bar, C, F, T } from '@/theme';

/** Mốc bắt đầu đợt điều trị (PP-08). Giữ kiểu để mã cũ biên dịch; biểu đồ đường hiện không vẽ mốc. */
export type ChartMarker = { date: string; label: string };

const H = 190;
const PAD = { left: 40, right: 12, top: 30, bottom: 36 };
/** Lề trong vùng vẽ để điểm đầu, điểm cuối và số trên điểm không đè lên trục. */
const INSET = 22;
const HIT = 44;

const dayNum = (iso: string) => Math.round(Date.parse(`${iso}T00:00:00Z`) / 86400000);
const fmtNum = (v: number) => formatAreaDisplay(v).replace(' cm²', '');

/** Trục dọc từ 0 tới số tròn trên giá trị lớn nhất, 4 vạch. */
function axisMax(max: number) {
  if (max <= 0) return 1;
  const step = [0.5, 1, 2, 2.5, 5, 10, 20, 25, 50, 100].find((s) => s * 4 >= max) ?? Math.ceil(max / 4);
  return step * 4;
}

/**
 * Biểu đồ đường diện tích của một vết (30/11/2026, thay biểu đồ cột cũ). Chỉ dùng số đo bác sĩ đã nhập trên ảnh, quy tắc chọn điểm
 * không đổi (chartPoints: ảnh đã đo, rõ ngày chụp, mỗi ngày một ảnh có mã nhỏ nhất). Ảnh chưa đo không tạo điểm, không tính là 0.
 * Trục ngang là ngày đo, khoảng cách theo số ngày; trục dọc cm² từ 0. Nối điểm bằng đoạn thẳng, không làm mượt.
 * Chạm một điểm thì gọi onSelect với ảnh của điểm đó.
 */
export function AreaChart({ images, onSelect }: { images: WoundImage[]; markers?: ChartMarker[]; onSelect?: (image: WoundImage) => void }) {
  const small = useScaledSize(12), strong = useScaledSize(13);
  const [w, setW] = useState(0);
  const points = chartPoints(images);
  if (points.length === 0) return <Text testID="bieu-do-trong" style={{ color: C.textSoft }}>Chưa có số đo.</Text>;
  const top = axisMax(Math.max(...points.map((p) => p.areaCm2!)));
  const d0 = dayNum(points[0].captureDate);
  const span = Math.max(1, dayNum(points[points.length - 1].captureDate) - d0);
  const plotW = Math.max(0, w - PAD.left - PAD.right - INSET * 2);
  const plotH = H - PAD.top - PAD.bottom;
  const x = (iso: string) => PAD.left + INSET + (points.length === 1 ? plotW / 2 : ((dayNum(iso) - d0) / span) * plotW);
  const y = (v: number) => PAD.top + plotH - (v / top) * plotH;
  const ticks = [0, 1, 2, 3, 4].map((i) => (top / 4) * i);
  // Nhiều điểm thì chỉ ghi số và ngày ở điểm đầu, điểm cuối và một số điểm giữa để chữ không chồng nhau.
  const every = Math.max(1, Math.ceil(points.length / Math.max(2, Math.floor(plotW / 64))));
  const labeled = (i: number) => i === 0 || i === points.length - 1 || i % every === 0;
  const summary = points.map((p) => `${fmtDate(p.captureDate)}: ${formatAreaDisplay(p.areaCm2)}`).join('; ');
  return (
    <View testID="bieu-do-dien-tich" style={{ gap: 6 }}>
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: H }} accessible={!onSelect} accessibilityLabel={`Biểu đồ diện tích, ${points.length} lần đo: ${summary}`}>
        {w > 0 && (
          <Svg width={w} height={H}>
            {ticks.map((t) => (
              <Line key={t} x1={PAD.left} x2={w - PAD.right} y1={y(t)} y2={y(t)} stroke={C.divider} strokeWidth={1} />
            ))}
            {ticks.map((t) => (
              <SvgText key={`l${t}`} x={PAD.left - 6} y={y(t) + 4} fontSize={small} fill={C.textSoft} textAnchor="end" fontFamily={F.regular}>{Number.isInteger(t) ? String(t) : fmtNum(t)}</SvgText>
            ))}
            {points.length > 1 && (
              <Polyline points={points.map((p) => `${x(p.captureDate)},${y(p.areaCm2!)}`).join(' ')} fill="none" stroke={bar.blue} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
            )}
            {points.map((p) => (
              <Circle key={p.id} cx={x(p.captureDate)} cy={y(p.areaCm2!)} r={5} fill={C.card} stroke={C.primary} strokeWidth={2.5} />
            ))}
            {points.map((p, i) => labeled(i) ? (
              <SvgText key={`v${p.id}`} x={x(p.captureDate)} y={y(p.areaCm2!) - 11} fontSize={strong} fontWeight="700" fill={C.text} textAnchor="middle" fontFamily={F.bold}>{fmtNum(p.areaCm2!)}</SvgText>
            ) : null)}
            {points.map((p, i) => labeled(i) ? (
              <SvgText key={`d${p.id}`} x={x(p.captureDate)} y={H - 10} fontSize={small} fill={C.textSoft} textAnchor="middle" fontFamily={F.regular}>{fmtDate(p.captureDate).slice(0, 5)}</SvgText>
            ) : null)}
          </Svg>
        )}
        {w > 0 && onSelect && points.map((p) => (
          <Pressable key={`h${p.id}`} testID={`diem-${p.id}`} onPress={() => onSelect(p)} accessibilityRole="button"
            accessibilityLabel={`Lần đo ${fmtDate(p.captureDate)}, ${formatAreaDisplay(p.areaCm2)}. Mở ảnh ${p.id}`}
            style={{ position: 'absolute', left: x(p.captureDate) - HIT / 2, top: y(p.areaCm2!) - HIT / 2, width: HIT, height: HIT, borderRadius: HIT / 2 }} />
        ))}
      </View>
      <Text style={{ fontSize: T.caption, color: C.textSoft }}>cm² · Số đo bác sĩ nhập trên ảnh</Text>
    </View>
  );
}
