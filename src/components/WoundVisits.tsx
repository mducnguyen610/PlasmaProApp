/**
 * 09/12/2026 (hồ sơ vết): biểu đồ "Diễn biến diện tích" theo lần ghi nhận, lịch sử lần ghi nhận và ảnh ngoài lần ghi nhận.
 * Cùng nguồn lần ghi nhận (visits.ts) cho biểu đồ, lịch sử, album lần ghi nhận và thẻ vết:
 * - Mỗi lần ghi nhận là một vị trí trên trục ngang (hai lần cùng ngày là hai điểm, ghi giờ).
 * - Chỉ diện tích bác sĩ đã xác nhận (cm²); lần chưa đo ghi "Chưa có số đo", không vẽ điểm, không thành 0.
 * - Chạm vào điểm (hoặc nhãn bên dưới) mở đúng ảnh gốc hoặc phiếu đã cho số đo đại diện.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, type ScrollViewInstance, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';

import { useActivityDay } from '@/components/ActivityHeading';
import { captureTimeAt, recordDay, visitMoment } from '@/lib/activityGroups';
import { Text, useScaledSize } from '@/components/Text';
import { Disclosure, Muted, WoundPhoto } from '@/components/ui';
import { fmtDate } from '@/lib/format';
import { formatAreaDisplay } from '@/lib/naming';
import { useLookups, useStore } from '@/lib/store';
import type { Patient, Wound, WoundImage } from '@/lib/types';
import { visitPhoto, visitLabel, woundLooseImages, woundVisits, type Visit } from '@/lib/visits';
import { bar, C, F, numeric, radius, size, space, T } from '@/theme';

const H = 200;
/** Ghi nhận và ảnh ngoài lần ghi nhận của một vết, theo quyền xem của người đang dùng (bệnh nhân chỉ ảnh được duyệt). */
export function useWoundVisits(w: Wound) {
  const { data } = useStore();
  const { imagesOf } = useLookups();
  const images = imagesOf(w.id);
  const visits = woundVisits(w.id, images, data.evaluations, data.visits ?? []);
  const loose = woundLooseImages(w.id, images, data.evaluations, data.visits ?? []);
  return { visits, loose, images };
}

const shortName = (v: Visit) => fmtDate(v.date).slice(0, 5);
const areaText = (v: number) => formatAreaDisplay(v).replace(' cm²', '');

/** Mở nguồn của số đo đại diện (ảnh gốc hoặc phiếu). Lần chưa đo: mở màn lần ghi nhận. */
export function openVisitSource(v: Visit, patientId: string) {
  if (v.areaFrom?.kind === 'image') router.push({ pathname: '/images/[id]', params: { id: v.areaFrom.id } });
  else if (v.areaFrom?.kind === 'measurement') router.push({ pathname: '/measurements/[id]', params: { id: v.areaFrom.id } });
  else if (v.areaFrom?.kind === 'evaluation') router.push({ pathname: '/evaluations/[id]', params: { id: v.areaFrom.id } });
  else router.push({ pathname: '/visits/[visitKey]', params: { visitKey: v.key, patientId, woundId: v.woundId } });
}

export function VisitAreaChart({ visits, patientId, selectedKey }: { visits: Visit[]; patientId: string; selectedKey?: string }) {
  const small = useScaledSize(T.min), strong = useScaledSize(T.caption);
  const [viewport, setViewport] = useState(0);
  const scroll = useRef<ScrollViewInstance>(null);
  const { fontScale } = useWindowDimensions();
  const today = useActivityDay();
  const measured = visits.filter((v) => v.areaCm2 !== null);
  if (visits.length === 0) return <Text testID="bieu-do-dien-tich-trong" style={{ color: C.textSoft }}>Chưa có dữ liệu nào.</Text>;
  const max = Math.max(1, ...measured.map((v) => v.areaCm2!));
  const step = max <= 2 ? 0.5 : max <= 5 ? 1 : max <= 10 ? 2 : max <= 25 ? 5 : max <= 50 ? 10 : Math.ceil(max / 5 / 10) * 10;
  const top = Math.ceil((max * 1.1) / step) * step;
  // Mỗi lượt có một cột riêng, kể cả lượt chưa đo. Không nén vùng chạm khi lịch sử dài.
  const pts = visits.map((v, i) => ({ v, i })).filter((p) => p.v.areaCm2 !== null);
  const hours = visits.map((v, i) => !v.inferred && (v.date === visits[i - 1]?.date || v.date === visits[i + 1]?.date)
    ? captureTimeAt(visits, i) : '');
  const line = Math.ceil(small * 1.3);
  const base = H - line * 2 - space.s;
  const height = H + (hours.some(Boolean) ? line : 0);
  const minColumn = Math.max(size.touch + space.xl, Math.ceil(5.5 * strong * fontScale));
  const visible = Math.max(1, Math.min(visits.length, Math.floor(viewport / minColumn)));
  const column = Math.max(minColumn, viewport / visible);
  const w = column * visits.length;
  const x = (i: number) => (i + 0.5) * column;
  const y = (v: number) => base - (v / top) * (base - space.xxl);
  const segments: { v: Visit; i: number }[][] = [];
  for (const p of pts) { const last = segments[segments.length - 1]; if (last && last[last.length - 1].i === p.i - 1 && last[last.length - 1].v.areaMethod === p.v.areaMethod) last.push(p); else segments.push([p]); }
  const multi = segments.filter((g) => g.length > 1);
  const summary = visits.map((v) => `${visitLabel(v, today)}: ${v.areaCm2 !== null ? [formatAreaDisplay(v.areaCm2), v.areaMethod].filter(Boolean).join(', ') : 'chưa có số đo'}`).join('; ');
  return (
    <View testID="bieu-do-dien-tich" style={{ gap: 8 }}>
      <ScrollView horizontal ref={scroll} testID="cuon-dien-tich" showsHorizontalScrollIndicator={visible < visits.length} snapToInterval={column}
        onLayout={e => setViewport(e.nativeEvent.layout.width)}
        onContentSizeChange={() => {
          const index = visits.findIndex(v => v.key === selectedKey);
          if(index < 0) scroll.current?.scrollToEnd({animated:false});
          else scroll.current?.scrollTo({x:Math.max(0,x(index)-viewport/2),animated:false});
        }}>
        {viewport > 0 && <View style={{ width: w, height }} accessibilityLabel={`Biểu đồ diện tích theo thời gian: ${summary}`}>
          <Svg width={w} height={height}>
            <Line x1={0} x2={w} y1={base} y2={base} stroke={C.cardBorder} strokeWidth={1.5} />
            {visits.map((v, i) => v.areaCm2 === null
              ? <Line key={`u${v.key}`} x1={x(i)} x2={x(i)} y1={space.xxl + space.s} y2={base} stroke={bar.gray} strokeWidth={1.5} strokeDasharray="4 4" />
              : null)}
            {/* 08/12/2026: đường ngắt tại mốc chưa đo; chỉ nối các lượt đo liền nhau, không vượt qua mốc "Chưa đo", không quy thành 0. */}
            {multi.map((seg) => <Polyline key={seg[0].v.key} points={seg.map((p) => `${x(p.i)},${y(p.v.areaCm2!)}`).join(' ')} fill="none" stroke={bar.blue} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />)}
            {pts.map((p) => <Circle key={p.v.key} cx={x(p.i)} cy={y(p.v.areaCm2!)} r={p.v.key === selectedKey ? 7 : 5.5} fill={p.v.key === selectedKey ? C.primary : C.card} stroke={C.primary} strokeWidth={2.5} />)}
            {pts.map((p) => <SvgText key={`v${p.v.key}`} x={x(p.i)} y={y(p.v.areaCm2!) - 11} fontSize={strong} fontWeight="700" fill={C.text} textAnchor="middle" fontFamily={F.bold}>{areaText(p.v.areaCm2!)}</SvgText>)}
            {visits.map((v, i) => v.areaCm2 === null ? <SvgText key={`n${v.key}`} x={x(i)} y={space.xxl} fontSize={small} fill={C.textBody} textAnchor="middle" fontFamily={F.regular}>Chưa đo</SvgText> : null)}
            {visits.map((v, i) => <SvgText key={`d${v.key}`} x={x(i)} y={base + line} fontSize={small} fill={C.textBody} textAnchor="middle" fontFamily={F.bold}>{shortName(v)}</SvgText>)}
            {hours.map((hour, i) => hour ? <SvgText key={visits[i].key} x={x(i)} y={base + 2 * line} fontSize={small} fill={C.textSoft} textAnchor="middle" fontFamily={F.regular}>{hour}</SvgText> : null)}
          </Svg>
          {visits.map((v, i) => {
            const measured = v.areaCm2 != null;
            const source = v.areaFrom?.kind === 'evaluation' ? 'phiếu đánh giá' : v.areaFrom?.kind === 'measurement' ? 'bản ghi đo thủ công' : 'ảnh gốc';
            return <Pressable key={v.key} testID={`${measured ? 'diem-dien-tich' : 'moc-chua-do'}-${v.code ?? v.key}`}
              onPress={() => openVisitSource(v, patientId)} accessibilityRole="button"
              accessibilityLabel={`${visitLabel(v, today)}, ${measured ? [formatAreaDisplay(v.areaCm2), v.areaMethod].filter(Boolean).join(', ') : 'chưa đo'}. Mở ${measured ? source : 'chi tiết lần ghi nhận'}`}
              style={{ position: 'absolute', left: i * column, width: column, top: 0, height }} />;
          })}
        </View>}
      </ScrollView>
      {viewport > 0 && visible < visits.length && <Text style={{ color: C.textSoft, fontSize: T.caption }}>Vuốt ngang để xem các lần ghi nhận khác.</Text>}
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
 * Lịch sử lần ghi nhận của một vết, mới trước. 08/12/2026: mặc định ba lượt gần nhất (ngày, giờ, mã lượt, ảnh đại diện nếu có),
 * còn lượt cũ hơn thì có "Xem tất cả". Mỗi dòng mở màn lần ghi nhận (chỉ ảnh, số đo của vết này). Ảnh khác nhóm riêng.
 */
export function VisitHistory({ patient: p, wound: w, visits, loose, limit = 3 }: { patient: Patient; wound: Wound; visits: Visit[]; loose: { patientSent: WoundImage[]; unassigned: WoundImage[] }; limit?: number }) {
  const { imagesOf } = useLookups();
  const [all, setAll] = useState(false);
  const today = useActivityDay();
  const rows = [...visits].reverse();
  const shown = all ? rows : rows.slice(0, limit);
  const historyImages = imagesOf(w.id);
  const looseCount = loose.patientSent.length + loose.unassigned.length;
  const open = (im: WoundImage) => router.push({ pathname: '/images/[id]', params: { id: im.id } });
  return (
    <View testID="lich-su-lan-kham" style={{ gap: 4 }}>
      {rows.length === 0 ? <Muted>Chưa có dữ liệu.</Muted> : shown.map((v, i) => {
        const cover = visitPhoto(v, historyImages);
        return (
        <Pressable key={v.key} testID={`dong-lan-kham-${v.code ?? v.key}`} accessibilityRole="button"
          accessibilityLabel={`Ghi nhận ${visitLabel(v, today)} ngày ${fmtDate(v.date)}, ${v.imageIds.length} ảnh, ${v.areaCm2 !== null ? formatAreaDisplay(v.areaCm2) : 'chưa có số đo'}`}
          onPress={() => router.push({ pathname: '/visits/[visitKey]', params: { visitKey: v.key, patientId: p.id, woundId: w.id } })}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: C.divider, opacity: pressed ? 0.7 : 1 })}>
          {cover ? <WoundPhoto image={cover} style={{ width: 64, height: 64, borderRadius: radius.s }} /> : <DateBadge iso={v.date} />}
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: C.text, fontWeight: '500' }}>{`${v.imageIds.length} ảnh`}</Text>
            <Text style={[{ color: C.textSoft, fontSize: T.caption }, numeric]}>{visitMoment(v, today)}</Text>
          </View>
          {v.areaCm2 != null ? <Text style={[{ color: C.text, fontWeight: '700' }, numeric]}>{formatAreaDisplay(v.areaCm2)}</Text> : null}
          {v.areaMethod && <Muted>{v.areaMethod}</Muted>}
          <Ionicons name="chevron-forward" size={18} color={C.textSoft} />
        </Pressable>
        );
      })}
      {rows.length > limit ? <Pressable testID="xem-tat-ca-lan-kham" accessibilityRole="button" onPress={() => setAll(!all)}
        accessibilityLabel={all ? 'Thu gọn lịch sử lần ghi nhận' : `Xem tất cả ${rows.length} lần ghi nhận`}
        style={({ pressed }) => ({ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4, opacity: pressed ? 0.6 : 1 })}>
        <Text style={{ color: C.primary, fontWeight: '700' }}>{all ? 'Thu gọn' : `Xem tất cả (${rows.length})`}</Text>
        <Ionicons name={all ? 'chevron-up' : 'chevron-down'} size={16} color={C.primary} />
      </Pressable> : null}
      {looseCount > 0 && (
        <Disclosure title={`Ảnh khác (${looseCount})`} icon="images-outline">
          <View testID="anh-ngoai-lan-kham" style={{ gap: 10, paddingBottom: 8 }}>
            {loose.patientSent.length > 0 && <LooseGroup title={`Bệnh nhân gửi từ nhà (${loose.patientSent.length})`} note="Không đưa vào biểu đồ diện tích." images={loose.patientSent} onOpen={open} />}
            {loose.unassigned.length > 0 && <LooseGroup title={`Ảnh cũ chưa rõ thời điểm (${loose.unassigned.length})`} note="Chưa xác định được thời điểm chụp vì thiếu mã lần ghi nhận, không rõ ngày hoặc có nhiều lần ghi nhận trong cùng ngày." images={loose.unassigned} onOpen={open} />}
          </View>
        </Disclosure>
      )}
    </View>
  );
}

function LooseGroup({ title, note, images, onOpen }: { title: string; note: string; images: WoundImage[]; onOpen: (im: WoundImage) => void }) {
  const today = useActivityDay();
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: C.text, fontWeight: '700', fontSize: T.small }}>{title}</Text>
      <Muted>{note}</Muted>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {images.map((im) => (
          <Pressable key={im.id} onPress={() => onOpen(im)} accessibilityRole="button" accessibilityLabel={`Ảnh ${im.id}, ${im.capture?.sourceDateKnown === false ? 'ngày chụp chưa rõ' : fmtDate(im.captureDate)}`} style={{ gap: 2 }}>
            <WoundPhoto image={im} style={{ width: 72, height: 72, borderRadius: radius.s }} />
            <Text style={[{ color: C.textSoft, fontSize: T.caption }, numeric]}>{im.capture?.sourceDateKnown === false ? 'Chưa rõ ngày' : recordDay(im.captureDate, today)}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
