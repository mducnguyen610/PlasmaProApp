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
import { visitLabel, visitTime, woundLooseImages, woundVisits, type Visit } from '@/lib/visits';
import { bar, C, F, numeric, radius, T } from '@/theme';

const H = 200;
const PAD = { left: 38, right: 14, top: 26, bottom: 40 };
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
  const plotW = Math.max(0, w - PAD.left - PAD.right);
  const plotH = H - PAD.top - PAD.bottom;
  const inset = Math.min(28, plotW / 6);
  const x = (i: number) => PAD.left + inset + (visits.length === 1 ? (plotW - 2 * inset) / 2 : (i / (visits.length - 1)) * (plotW - 2 * inset));
  const y = (v: number) => PAD.top + plotH - (v / top) * plotH;
  const every = Math.max(1, Math.ceil(visits.length / Math.max(2, Math.floor(plotW / 56))));
  const labeled = (i: number) => i === 0 || i === visits.length - 1 || i % every === 0;
  const pts = visits.map((v, i) => ({ v, i })).filter((p) => p.v.areaCm2 !== null);
  const summary = visits.map((v) => `${visitLabel(v, today)}: ${v.areaCm2 !== null ? formatAreaDisplay(v.areaCm2) : 'chưa có số đo'}`).join('; ');
  return (
    <View testID="bieu-do-dien-tich" style={{ gap: 8 }}>
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: H }} accessibilityLabel={`Biểu đồ diện tích theo lần khám: ${summary}`}>
        {w > 0 && (
          <Svg width={w} height={H}>
            {ticks.map((t) => <Line key={t} x1={PAD.left} x2={w - PAD.right} y1={y(t)} y2={y(t)} stroke={C.divider} strokeWidth={1} />)}
            {ticks.map((t) => <SvgText key={`l${t}`} x={PAD.left - 6} y={y(t) + 4} fontSize={small} fill={C.textSoft} textAnchor="end" fontFamily={F.regular}>{String(t).replace('.', ',')}</SvgText>)}
            {visits.map((v, i) => v.areaCm2 === null
              ? <Line key={`u${v.key}`} x1={x(i)} x2={x(i)} y1={PAD.top} y2={PAD.top + plotH} stroke={C.cardBorder} strokeWidth={1.5} strokeDasharray="4 4" />
              : null)}
            {pts.length > 1 && <Polyline points={pts.map((p) => `${x(p.i)},${y(p.v.areaCm2!)}`).join(' ')} fill="none" stroke={bar.blue} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />}
            {pts.map((p) => <Circle key={p.v.key} cx={x(p.i)} cy={y(p.v.areaCm2!)} r={5.5} fill={C.card} stroke={C.primary} strokeWidth={2.5} />)}
            {pts.map((p) => labeled(p.i) || pts.length <= 6 ? <SvgText key={`v${p.v.key}`} x={x(p.i)} y={y(p.v.areaCm2!) - 11} fontSize={strong} fontWeight="700" fill={C.text} textAnchor="middle" fontFamily={F.bold}>{areaText(p.v.areaCm2!)}</SvgText> : null)}
            {visits.map((v, i) => v.areaCm2 === null ? <SvgText key={`n${v.key}`} x={x(i)} y={PAD.top + plotH / 2} fontSize={small} fill={C.textSoft} textAnchor="middle" fontFamily={F.regular}>Chưa đo</SvgText> : null)}
            {visits.map((v, i) => labeled(i) ? <SvgText key={`d${v.key}`} x={x(i)} y={H - 22} fontSize={small} fill={C.textBody} textAnchor="middle" fontFamily={F.bold}>{shortName(v)}</SvgText> : null)}
            {visits.map((v, i) => labeled(i) ? <SvgText key={`t${v.key}`} x={x(i)} y={H - 6} fontSize={small} fill={C.textSoft} textAnchor="middle" fontFamily={F.regular}>{v.at ? visitTime(v.at) : ''}</SvgText> : null)}
          </Svg>
        )}
        {w > 0 && pts.map((p) => (
          <Pressable key={`h${p.v.key}`} testID={`diem-dien-tich-${p.v.code ?? p.v.key}`} onPress={() => openVisitSource(p.v, patientId)} accessibilityRole="button"
            accessibilityLabel={`${visitLabel(p.v, today)}, ${formatAreaDisplay(p.v.areaCm2)}. Mở ${p.v.areaFrom?.kind === 'evaluation' ? 'phiếu đánh giá' : p.v.areaFrom?.kind === 'measurement' ? 'bản ghi đo thủ công' : 'ảnh gốc'}`}
            style={{ position: 'absolute', left: x(p.i) - HIT / 2, top: y(p.v.areaCm2!) - HIT / 2, width: HIT, height: HIT, borderRadius: HIT / 2 }} />
        ))}
      </View>
      <Text style={{ fontSize: T.caption, color: C.textSoft }}>Chọn lần đo để mở nguồn số đo (ảnh gốc hoặc bản ghi đo thủ công). Chỉ số đo bác sĩ đã xác nhận, đơn vị cm².</Text>
      <View testID="lien-ket-lan-do" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {visits.map((v) => (
          <Pressable key={v.key} testID={`lan-do-${v.code ?? v.key}`} onPress={() => openVisitSource(v, patientId)} accessibilityRole="link"
            accessibilityLabel={`${visitLabel(v, today)}, ${v.areaCm2 !== null ? `${formatAreaDisplay(v.areaCm2)}, mở ${v.areaFrom?.kind === 'evaluation' ? 'phiếu' : v.areaFrom?.kind === 'measurement' ? 'bản ghi đo thủ công' : 'ảnh gốc'}` : 'chưa có số đo, mở lần khám'}`}
            style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', paddingHorizontal: 10, borderRadius: radius.s, backgroundColor: pressed ? C.primarySoft : C.surfaceMuted })}>
            <Text style={[{ color: v.areaCm2 !== null ? C.primary : C.textSoft, fontWeight: '600', fontSize: T.small }, numeric]}>
              {`${v.code ? visitLabel(v, today) : fmtDate(v.date).slice(0, 5)}${v.areaCm2 === null ? ' · Chưa có số đo' : ''}`}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function DateBadge({ iso }: { iso: string }) {
  const [, m, d] = iso.split('-');
  return (
    <View style={{ width: 48, paddingVertical: 4, borderRadius: radius.s, backgroundColor: C.primarySoft, alignItems: 'center' }}>
      <Text style={[{ color: C.navy, fontWeight: '700', fontSize: T.body }, numeric]}>{d}</Text>
      <Text style={[{ color: C.textSoft, fontSize: T.caption }, numeric]}>{`Th${Number(m)}`}</Text>
    </View>
  );
}

/** Lịch sử lần khám của một vết, mới trước. Mỗi dòng mở màn lần khám (chỉ ảnh, số đo của vết này). */
export function VisitHistory({ patient: p, wound: w, visits, loose }: { patient: Patient; wound: Wound; visits: Visit[]; loose: { patientSent: WoundImage[]; unassigned: WoundImage[] } }) {
  const today = localDay();
  const rows = [...visits].reverse();
  const looseCount = loose.patientSent.length + loose.unassigned.length;
  const open = (im: WoundImage) => router.push({ pathname: '/images/[id]', params: { id: im.id } });
  return (
    <View testID="lich-su-lan-kham" style={{ gap: 4 }}>
      {rows.length === 0 ? <Muted>Chưa có lần khám.</Muted> : rows.map((v, i) => (
        <Pressable key={v.key} testID={`dong-lan-kham-${v.code ?? v.key}`} accessibilityRole="button"
          accessibilityLabel={`Lần khám ${visitLabel(v, today)} ngày ${fmtDate(v.date)}, ${v.imageIds.length} ảnh, ${v.areaCm2 !== null ? formatAreaDisplay(v.areaCm2) : 'chưa có số đo'}`}
          onPress={() => router.push({ pathname: '/visits/[visitKey]', params: { visitKey: v.key, patientId: p.id, woundId: w.id } })}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: C.divider, opacity: pressed ? 0.7 : 1 })}>
          <DateBadge iso={v.date} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[{ color: C.text, fontWeight: '700' }, numeric]}>{v.code && v.at ? `${visitTime(v.at)} · ${v.code}` : `${fmtDate(v.date)} · Theo ngày chụp`}</Text>
            <Text style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>{`${v.imageIds.length} ảnh${v.evaluationIds.length ? ` · ${v.evaluationIds.length} phiếu` : ''} · ${v.areaCm2 !== null ? formatAreaDisplay(v.areaCm2) : 'Chưa có số đo'}`}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={C.textSoft} />
        </Pressable>
      ))}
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
