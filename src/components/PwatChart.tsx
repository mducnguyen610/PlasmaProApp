import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';

import { Text, useScaledSize } from '@/components/Text';
import { fmtDate } from '@/lib/format';
import { PWAT_MAX, pwatSeries, signedDelta } from '@/lib/pwat';
import type { Evaluation } from '@/lib/types';
import { bar, C, F, numeric, T } from '@/theme';

const H = 190;
const PAD = { left: 34, right: 12, top: 30, bottom: 36 };
const INSET = 22;
const HIT = 44;
const TICKS = [0, 8, 16, 24, 32];
const dayNum = (iso: string) => Math.round(Date.parse(`${iso}T00:00:00Z`) / 86400000);

/**
 * 02/12/2026 (revPWAT): biểu đồ đường tổng điểm PWAT của một vết. Trục ngang là ngày đánh giá (khoảng cách theo số ngày),
 * trục dọc cố định 0 đến 32. Chỉ bản ghi đủ 8 tiêu chí; bản ghi thiếu và bản ghi danh mục cũ không tạo điểm, ghi chú số lượng.
 * Hiện điểm gần nhất và thay đổi so với lần đầu, lần trước (phép trừ); không kết luận lành hay xấu đi.
 */
export function PwatChart({ evaluations, onSelect, compact }: { evaluations: Evaluation[]; onSelect?: (evaluationId: string) => void; compact?: boolean }) {
  const small = useScaledSize(12), strong = useScaledSize(13);
  const [w, setW] = useState(0);
  const { points, incomplete, legacy } = pwatSeries(evaluations);
  const skipped = [incomplete ? `${incomplete} đánh giá chưa đủ 8 tiêu chí` : null, legacy ? `${legacy} đánh giá theo danh mục cũ` : null].filter(Boolean).join(', ');
  const note = skipped ? <Text testID="pwat-bi-loai" style={{ fontSize: T.caption, color: C.textSoft }}>{`Chưa đủ dữ liệu, không vẽ lên biểu đồ (không tính là 0): ${skipped}.`}</Text> : null;
  if (points.length === 0) return <View style={{ gap: 4 }}><Text testID="bieu-do-pwat-trong" style={{ color: C.textSoft }}>Chưa có đánh giá PWAT đủ 8 tiêu chí.</Text>{note}</View>;
  const last = points[points.length - 1], first = points[0], prev = points[points.length - 2];
  const d0 = dayNum(first.date);
  const span = Math.max(1, dayNum(last.date) - d0);
  const plotW = Math.max(0, w - PAD.left - PAD.right - INSET * 2);
  const plotH = H - PAD.top - PAD.bottom;
  // 08/12/2026: mỗi phiếu là một mốc cách đều (hai lượt cùng ngày không chồng lên nhau); nhãn ngày dưới mốc.
  const idx = new Map(points.map((p, i) => [p.id, i]));
  const xi = (i: number) => PAD.left + INSET + (points.length === 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);
  void d0; void span;
  const y = (v: number) => PAD.top + plotH - (v / PWAT_MAX) * plotH;
  const every = Math.max(1, Math.ceil(points.length / Math.max(2, Math.floor(plotW / 64))));
  const labeled = (i: number) => i === 0 || i === points.length - 1 || i % every === 0;
  const summary = points.map((p) => `${fmtDate(p.date)}: ${p.total}/${PWAT_MAX}`).join('; ');
  return (
    <View testID="bieu-do-pwat" style={{ gap: 8 }}>
      {compact ? null : <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' }}>
        <View>
          <Text style={{ color: C.textSoft, fontSize: T.caption }}>{`Gần nhất · ${fmtDate(last.date)}`}</Text>
          <Text testID="pwat-gan-nhat" style={[{ color: C.navy, fontSize: T.stat, fontWeight: '700' }, numeric]}>{`${last.total}/${PWAT_MAX}`}</Text>
        </View>
        {points.length > 1 ? <View testID="pwat-thay-doi" style={{ gap: 2 }}>
          <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{`So với lần đầu (${fmtDate(first.date)}): ${signedDelta(last.total - first.total)}`}</Text>
          <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{`So với lần trước (${fmtDate(prev.date)}): ${signedDelta(last.total - prev.total)}`}</Text>
        </View> : <Text style={{ color: C.textSoft, fontSize: T.small }}>Mới có một lần đủ 8 tiêu chí.</Text>}
      </View>}
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: H }} accessible={!onSelect} accessibilityLabel={`Biểu đồ điểm PWAT, ${points.length} lần: ${summary}`}>
        {w > 0 && (
          <Svg width={w} height={H}>
            {TICKS.map((t) => <Line key={t} x1={PAD.left} x2={w - PAD.right} y1={y(t)} y2={y(t)} stroke={C.divider} strokeWidth={1} />)}
            {TICKS.map((t) => <SvgText key={`l${t}`} x={PAD.left - 6} y={y(t) + 4} fontSize={small} fill={C.textSoft} textAnchor="end" fontFamily={F.regular}>{String(t)}</SvgText>)}
            {points.length > 1 && <Polyline points={points.map((p) => `${xi(idx.get(p.id)!)},${y(p.total)}`).join(' ')} fill="none" stroke={bar.blue} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />}
            {points.map((p) => <Circle key={p.id} cx={xi(idx.get(p.id)!)} cy={y(p.total)} r={5} fill={C.card} stroke={C.primary} strokeWidth={2.5} />)}
            {points.map((p, i) => labeled(i) ? <SvgText key={`v${p.id}`} x={xi(idx.get(p.id)!)} y={y(p.total) - 11} fontSize={strong} fontWeight="700" fill={C.text} textAnchor="middle" fontFamily={F.bold}>{String(p.total)}</SvgText> : null)}
            {points.map((p, i) => labeled(i) ? <SvgText key={`d${p.id}`} x={xi(idx.get(p.id)!)} y={H - 10} fontSize={small} fill={C.textSoft} textAnchor="middle" fontFamily={F.regular}>{fmtDate(p.date).slice(0, 5)}</SvgText> : null)}
          </Svg>
        )}
        {w > 0 && onSelect && points.map((p) => (
          <Pressable key={`h${p.id}`} testID={`diem-pwat-${p.id}`} onPress={() => onSelect(p.id)} accessibilityRole="button"
            accessibilityLabel={`Đánh giá ${fmtDate(p.date)}, PWAT ${p.total} trên ${PWAT_MAX}. Mở chi tiết`}
            style={{ position: 'absolute', left: xi(idx.get(p.id)!) - HIT / 2, top: y(p.total) - HIT / 2, width: HIT, height: HIT, borderRadius: HIT / 2 }} />
        ))}
      </View>
      <Text style={{ fontSize: T.caption, color: C.textSoft }}>{compact ? 'Thang revPWAT 0 đến 32, chỉ phiếu đủ 8 tiêu chí.' : 'Điểm 0 đến 32 · tổng 8 tiêu chí revPWAT do bác sĩ chấm. Ứng dụng không tự kết luận lành hay xấu đi.'}</Text>
      {note}
    </View>
  );
}
