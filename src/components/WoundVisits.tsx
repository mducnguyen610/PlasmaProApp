/**
 * 09/12/2026 (hồ sơ vết): biểu đồ "Diễn biến diện tích" theo lần khám, lịch sử lần khám và ảnh ngoài lần khám.
 * Cùng nguồn lần khám (visits.ts) cho biểu đồ, lịch sử, album lần khám và thẻ vết:
 * - Mỗi lần khám là một vị trí trên trục ngang (hai lần cùng ngày là hai điểm, ghi giờ).
 * - Chỉ diện tích bác sĩ đã xác nhận (cm²); lần chưa đo ghi "Chưa có số đo", không vẽ điểm, không thành 0.
 * - Chạm vào điểm (hoặc nhãn bên dưới) mở đúng ảnh gốc hoặc phiếu đã cho số đo đại diện.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';

import { Text, useScaledSize } from '@/components/Text';
import { Disclosure, Muted, WoundPhoto } from '@/components/ui';
import { localDay } from '@/lib/course';
import { fmtDate } from '@/lib/format';
import { formatAreaDisplay } from '@/lib/naming';
import { useLookups, useStore } from '@/lib/store';
import type { Patient, Wound, WoundImage } from '@/lib/types';
import { visitPhoto, visitLabel, visitTime, woundLooseImages, woundVisits, type Visit } from '@/lib/visits';
import { bar, C, F, numeric, radius, T } from '@/theme';

const H = 200;
// 10/12/2026 (mẫu nghiệm thu): nhãn "Chưa đo" đặt trên đầu vạch đứt, trục ngang hai dòng (mã lượt, ngày).
const PAD = { left: 38, right: 14, top: 30, bottom: 42 };
const HIT = 44;

/** Lần khám và ảnh ngoài lần khám của một vết, theo quyền xem của người đang dùng (bệnh nhân chỉ ảnh được duyệt). */
export function useWoundVisits(w: Wound) {
  const { data } = useStore();
  const { imagesOf } = useLookups();
  const images = imagesOf(w.id);
  const visits = woundVisits(w.id, images, data.evaluations, data.visits ?? []);
  const loose = woundLooseImages(w.id, images, data.evaluations, data.visits ?? []);
  return { visits, loose, images };
}

const shortName = (v: Visit) => v.code ?? fmtDate(v.date).slice(0, 5);
const areaText = (v: number) => formatAreaDisplay(v).replace(' cm²', '');

/** Mở nguồn của số đo đại diện (ảnh gốc hoặc phiếu). Lần chưa đo: mở màn lần khám. */
export function openVisitSource(v: Visit, patientId: string) {
  if (v.areaFrom?.kind === 'image') router.push({ pathname: '/images/[id]', params: { id: v.areaFrom.id } });
  else if (v.areaFrom?.kind === 'measurement') router.push({ pathname: '/measurements/[id]', params: { id: v.areaFrom.id } });
  else if (v.areaFrom?.kind === 'evaluation') router.push({ pathname: '/evaluations/[id]', params: { id: v.areaFrom.id } });
  else router.push({ pathname: '/visits/[visitKey]', params: { visitKey: v.key, patientId, woundId: v.woundId } });
}

export function VisitAreaChart({ visits, patientId }: { visits: Visit[]; patientId: string }) {
  const small = useScaledSize(12), strong = useScaledSize(13);
  const [w, setW] = useState(0);
  const today = localDay();
  const measured = visits.filter((v) => v.areaCm2 !== null);
  if (visits.length === 0) return <Text testID="bieu-do-dien-tich-trong" style={{ color: C.textSoft }}>Chưa có lần khám nào.</Text>;
  const max = Math.max(1, ...measured.map((v) => v.areaCm2!));
  const step = max <= 2 ? 0.5 : max <= 5 ? 1 : max <= 10 ? 2 : max <= 25 ? 5 : max <= 50 ? 10 : Math.ceil(max / 5 / 10) * 10;
  const top = Math.ceil((max * 1.1) / step) * step;
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => +(i * step).toFixed(2));
  const every = Math.max(1, Math.ceil(visits.length / Math.max(2, Math.floor(Math.max(0, w - PAD.left - PAD.right) / 56))));
  const labeled = (i: number) => i === 0 || i === visits.length - 1 || i % every === 0;
  const pts = visits.map((v, i) => ({ v, i })).filter((p) => p.v.areaCm2 !== null);
  // Mọi điểm đều ghi số: không cần thang dọc, trục ngang bắt đầu sát lề trái.
  const allLabeled = pts.length <= 6 || pts.every((p) => labeled(p.i));
  const left = allLabeled ? 8 : PAD.left;
  const plotW = Math.max(0, w - left - PAD.right);
  const plotH = H - PAD.top - PAD.bottom;
  const inset = Math.min(56, plotW / 5);
  const x = (i: number) => left + inset + (visits.length === 1 ? (plotW - 2 * inset) / 2 : (i / (visits.length - 1)) * (plotW - 2 * inset));
  const y = (v: number) => PAD.top + plotH - (v / top) * plotH;
  const segments: { v: Visit; i: number }[][] = [];
  for (const p of pts) { const last = segments[segments.length - 1]; if (last && last[last.length - 1].i === p.i - 1) last.push(p); else segments.push([p]); }
  const multi = segments.filter((g) => g.length > 1);
  const summary = visits.map((v) => `${visitLabel(v, today)}: ${v.areaCm2 !== null ? formatAreaDisplay(v.areaCm2) : 'chưa có số đo'}`).join('; ');
  return (
    <View testID="bieu-do-dien-tich" style={{ gap: 8 }}>
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: H }} accessibilityLabel={`Biểu đồ diện tích theo lần khám: ${summary}`}>
        {w > 0 && (
          <Svg width={w} height={H}>
            {/* 10/12/2026 (mẫu nghiệm thu): mọi điểm đã ghi số thì bỏ lưới và thang dọc, chỉ giữ trục ngang; còn điểm không ghi số thì giữ thang để đọc được giá trị. */}
            {allLabeled ? null : ticks.map((t) => <Line key={t} x1={left} x2={w - PAD.right} y1={y(t)} y2={y(t)} stroke={C.divider} strokeWidth={1} />)}
            {allLabeled ? null : ticks.map((t) => <SvgText key={`l${t}`} x={left - 6} y={y(t) + 4} fontSize={small} fill={C.textSoft} textAnchor="end" fontFamily={F.regular}>{String(t).replace('.', ',')}</SvgText>)}
            <Line x1={left} x2={w - PAD.right} y1={PAD.top + plotH} y2={PAD.top + plotH} stroke={C.cardBorder} strokeWidth={1.5} />
            {visits.map((v, i) => v.areaCm2 === null
              ? <Line key={`u${v.key}`} x1={x(i)} x2={x(i)} y1={PAD.top + 8} y2={PAD.top + plotH} stroke={bar.gray} strokeWidth={1.5} strokeDasharray="4 4" />
              : null)}
            {/* 08/12/2026: đường ngắt tại mốc chưa đo; chỉ nối các lượt đo liền nhau, không vượt qua mốc "Chưa đo", không quy thành 0. */}
            {multi.map((seg) => <Polyline key={seg[0].v.key} points={seg.map((p) => `${x(p.i)},${y(p.v.areaCm2!)}`).join(' ')} fill="none" stroke={bar.blue} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />)}
            {pts.map((p) => <Circle key={p.v.key} cx={x(p.i)} cy={y(p.v.areaCm2!)} r={5.5} fill={C.card} stroke={C.primary} strokeWidth={2.5} />)}
            {pts.map((p) => allLabeled || labeled(p.i) ? <SvgText key={`v${p.v.key}`} x={x(p.i)} y={y(p.v.areaCm2!) - 11} fontSize={strong} fontWeight="700" fill={C.text} textAnchor="middle" fontFamily={F.bold}>{areaText(p.v.areaCm2!)}</SvgText> : null)}
            {visits.map((v, i) => v.areaCm2 === null ? <SvgText key={`n${v.key}`} x={x(i)} y={PAD.top} fontSize={small} fill={C.textBody} textAnchor="middle" fontFamily={F.regular}>Chưa đo</SvgText> : null)}
            {visits.map((v, i) => labeled(i) ? <SvgText key={`d${v.key}`} x={x(i)} y={H - 22} fontSize={small} fill={C.textBody} textAnchor="middle" fontFamily={F.bold}>{shortName(v)}</SvgText> : null)}
            {/* Ngày dưới mã lượt; giờ khám đọc ở nhãn trợ năng và lịch sử lần khám. */}
            {visits.map((v, i) => labeled(i) && v.code ? <SvgText key={`n${v.key}d`} x={x(i)} y={H - 6} fontSize={small} fill={C.textSoft} textAnchor="middle" fontFamily={F.regular}>{fmtDate(v.date).slice(0, 5)}</SvgText> : null)}
          </Svg>
        )}
        {w > 0 && pts.map((p) => (
          <Pressable key={`h${p.v.key}`} testID={`diem-dien-tich-${p.v.code ?? p.v.key}`} onPress={() => openVisitSource(p.v, patientId)} accessibilityRole="button"
            accessibilityLabel={`${visitLabel(p.v, today)}, ${formatAreaDisplay(p.v.areaCm2)}. Mở ${p.v.areaFrom?.kind === 'evaluation' ? 'phiếu đánh giá' : p.v.areaFrom?.kind === 'measurement' ? 'bản ghi đo thủ công' : 'ảnh gốc'}`}
            style={{ position: 'absolute', left: x(p.i) - HIT / 2, top: y(p.v.areaCm2!) - HIT / 2, width: HIT, height: HIT, borderRadius: HIT / 2 }} />
        ))}
        {/* Mốc chưa đo: chạm mở chi tiết lượt khám. */}
        {w > 0 && visits.map((v, i) => v.areaCm2 === null ? (
          <Pressable key={`hu${v.key}`} testID={`moc-chua-do-${v.code ?? v.key}`} onPress={() => openVisitSource(v, patientId)} accessibilityRole="button"
            accessibilityLabel={`${visitLabel(v, today)}, chưa đo. Mở chi tiết lần khám`}
            style={{ position: 'absolute', left: x(i) - HIT / 2, top: PAD.top, width: HIT, height: plotH }} />
        ) : null)}
      </View>
    </View>
  );
}

export function DateBadge({ iso }: { iso: string }) {
  const [, m, d] = iso.split('-');
  return (
    <View style={{ width: 48, paddingVertical: 4, borderRadius: radius.s, backgroundColor: C.primarySoft, alignItems: 'center' }}>
      <Text style={[{ color: C.navy, fontWeight: '700', fontSize: T.body }, numeric]}>{d}</Text>
      <Text style={[{ color: C.textSoft, fontSize: T.caption }, numeric]}>{`Th${Number(m)}`}</Text>
    </View>
  );
}

/**
 * Lịch sử lần khám của một vết, mới trước. 08/12/2026: mặc định ba lượt gần nhất (ngày, giờ, mã lượt, ảnh đại diện nếu có),
 * còn lượt cũ hơn thì có "Xem tất cả". Mỗi dòng mở màn lần khám (chỉ ảnh, số đo của vết này). Ảnh ngoài lần khám nhóm riêng.
 */
export function VisitHistory({ patient: p, wound: w, visits, loose, limit = 3 }: { patient: Patient; wound: Wound; visits: Visit[]; loose: { patientSent: WoundImage[]; unassigned: WoundImage[] }; limit?: number }) {
  const { imagesOf } = useLookups();
  const [all, setAll] = useState(false);
  const today = localDay();
  const rows = [...visits].reverse();
  const shown = all ? rows : rows.slice(0, limit);
  const historyImages = imagesOf(w.id);
  const looseCount = loose.patientSent.length + loose.unassigned.length;
  const open = (im: WoundImage) => router.push({ pathname: '/images/[id]', params: { id: im.id } });
  return (
    <View testID="lich-su-lan-kham" style={{ gap: 4 }}>
      {rows.length === 0 ? <Muted>Chưa có lần khám.</Muted> : shown.map((v, i) => {
        const cover = visitPhoto(v, historyImages);
        return (
        <Pressable key={v.key} testID={`dong-lan-kham-${v.code ?? v.key}`} accessibilityRole="button"
          accessibilityLabel={`Lần khám ${visitLabel(v, today)} ngày ${fmtDate(v.date)}, ${v.imageIds.length} ảnh, ${v.areaCm2 !== null ? formatAreaDisplay(v.areaCm2) : 'chưa có số đo'}`}
          onPress={() => router.push({ pathname: '/visits/[visitKey]', params: { visitKey: v.key, patientId: p.id, woundId: w.id } })}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: C.divider, opacity: pressed ? 0.7 : 1 })}>
          {cover ? <WoundPhoto image={cover} style={{ width: 64, height: 64, borderRadius: radius.s }} /> : <DateBadge iso={v.date} />}
          <View style={{ flex: 1, gap: 2 }}>
            {/* 09/12/2026: ngày, giờ nếu có; dòng phụ mã lượt và số ảnh của riêng vết này trong lượt. */}
            <Text style={[{ color: C.text, fontWeight: '700' }, numeric]}>{`${fmtDate(v.date)}${v.at && !v.inferred ? ` · ${visitTime(v.at)}` : ''}`}</Text>
            <Text style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>{`${v.code ?? 'Theo ngày chụp'} · ${v.imageIds.length} ảnh`}</Text>
          </View>
          {v.areaCm2 != null ? <Text style={[{ color: C.text, fontWeight: '700' }, numeric]}>{formatAreaDisplay(v.areaCm2)}</Text> : null}
          <Ionicons name="chevron-forward" size={18} color={C.textSoft} />
        </Pressable>
        );
      })}
      {rows.length > limit ? <Pressable testID="xem-tat-ca-lan-kham" accessibilityRole="button" onPress={() => setAll(!all)}
        accessibilityLabel={all ? 'Thu gọn lịch sử lần khám' : `Xem tất cả ${rows.length} lần khám`}
        style={({ pressed }) => ({ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4, opacity: pressed ? 0.6 : 1 })}>
        <Text style={{ color: C.primary, fontWeight: '700' }}>{all ? 'Thu gọn' : `Xem tất cả (${rows.length})`}</Text>
        <Ionicons name={all ? 'chevron-up' : 'chevron-down'} size={16} color={C.primary} />
      </Pressable> : null}
      {looseCount > 0 && (
        <Disclosure title={`Ảnh ngoài lần khám (${looseCount})`} icon="images-outline">
          <View testID="anh-ngoai-lan-kham" style={{ gap: 10, paddingBottom: 8 }}>
            {loose.patientSent.length > 0 && <LooseGroup title={`Bệnh nhân gửi từ nhà (${loose.patientSent.length})`} note="Không tính là lần khám, không vào biểu đồ diện tích." images={loose.patientSent} onOpen={open} />}
            {loose.unassigned.length > 0 && <LooseGroup title={`Chưa xác định lần khám (${loose.unassigned.length})`} note="Ảnh cũ không đủ liên kết (không có mã lượt, không rõ ngày, hoặc cùng ngày với nhiều lượt)." images={loose.unassigned} onOpen={open} />}
          </View>
        </Disclosure>
      )}
    </View>
  );
}

function LooseGroup({ title, note, images, onOpen }: { title: string; note: string; images: WoundImage[]; onOpen: (im: WoundImage) => void }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: C.text, fontWeight: '700', fontSize: T.small }}>{title}</Text>
      <Muted>{note}</Muted>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {images.map((im) => (
          <Pressable key={im.id} onPress={() => onOpen(im)} accessibilityRole="button" accessibilityLabel={`Ảnh ${im.id}, ${im.capture?.sourceDateKnown === false ? 'ngày chụp chưa rõ' : fmtDate(im.captureDate)}`} style={{ gap: 2 }}>
            <WoundPhoto image={im} style={{ width: 72, height: 72, borderRadius: radius.s }} />
            <Text style={[{ color: C.textSoft, fontSize: T.caption }, numeric]}>{im.capture?.sourceDateKnown === false ? 'Chưa rõ ngày' : fmtDate(im.captureDate).slice(0, 5)}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
