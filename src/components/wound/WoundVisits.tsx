/**
 * Hồ sơ vết: biểu đồ "Diễn biến diện tích" theo lần ghi nhận, lịch sử lần ghi nhận và ảnh ngoài lần ghi nhận.
 * Cùng nguồn lần ghi nhận (visits.ts) cho biểu đồ, lịch sử, album lần ghi nhận và thẻ vết:
 * - Mỗi lần ghi nhận là một vị trí trên trục ngang (hai lần cùng ngày là hai điểm, ghi giờ).
 * - Chỉ diện tích bác sĩ đã xác nhận (cm²); lần chưa đo ghi "Chưa có số đo", không vẽ điểm, không thành 0.
 * - Chạm vào điểm (hoặc nhãn bên dưới) mở đúng ảnh gốc hoặc phiếu đã cho số đo đại diện.
 */
import { AppIcon } from '@/components/base/AppIcon';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, type ScrollViewInstance, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Line, Rect, G, Text as SvgText } from 'react-native-svg';

import { useActivityDay } from '@/components/base/ActivityHeading';
import { areaMethodText, withAreaStatus } from '@/lib/wound/areaLabel';
import { captureTimeAt, recordDay, visitMoment } from '@/lib/roles/activityGroups';
import { Text, useScaledSize } from '@/components/base/Text';
import { Sheet } from '@/components/base/Sheet';
import { Chip, Disclosure, Muted, Segmented, WoundPhoto, TextPill } from '@/components/base/ui';
import { visitRecords } from '@/components/wound/WoundSets';
import { isHistoricalSource } from '@/lib/capture/captureSet';
import { shortChange, VISIT_STATE, visitState } from '@/lib/wound/woundPage';
import { fmtDate } from '@/lib/format';
import { formatAreaDisplay } from '@/lib/naming';
import { useLookups, useStore } from '@/lib/store';
import type { Patient, Wound, WoundImage } from '@/lib/types';
import {
  visitAxis,
  areaTicks,
  methodWarning,
  visitLabel,
  woundLooseImages,
  woundVisits,
  type Visit,
} from '@/lib/wound/visits';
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
  if (v.areaFrom?.kind === 'image' || v.areaFrom?.kind === 'measurement')
    router.push({ pathname: '/images/[id]', params: { id: v.areaFrom.id } });
  else if (v.areaFrom?.kind === 'evaluation')
    router.push({ pathname: '/evaluations/[id]', params: { id: v.areaFrom.id } });
  else router.push({ pathname: '/visits/[visitKey]', params: { visitKey: v.key, patientId, woundId: v.woundId } });
}

export function VisitAreaChart({
  visits,
  patientId,
  selectedKey,
}: {
  visits: Visit[];
  patientId: string;
  selectedKey?: string;
}) {
  const small = useScaledSize(T.min),
    strong = useScaledSize(T.caption);
  const [viewport, setViewport] = useState(0);
  const scroll = useRef<ScrollViewInstance>(null);
  const { fontScale } = useWindowDimensions();
  const today = useActivityDay();
  const [mode, setMode] = useState<'visits' | 'time'>('visits');
  const [groupKey, setGroupKey] = useState<string>();
  const time = mode === 'time';
  const timeLabels = visits.map((v, i) =>
    v.at && (time || v.date === visits[i - 1]?.date || v.date === visits[i + 1]?.date) ? captureTimeAt(visits, i) : '',
  );
  const ticks = areaTicks(visits.reduce((m, v) => Math.max(m, v.areaCm2 ?? 0), 0));
  const top = ticks[ticks.length - 1];
  const label = (n: number) => String(n).replace('.', ',');
  const axisWidth = Math.ceil(Math.max(...ticks.map((t) => label(t).length)) * small * 0.64) + space.s;
  const line = Math.ceil(small * 1.35);
  const base = Math.max(H - line * 2, line * (ticks.length + 1));
  const cell = Math.ceil(
    Math.max(
      size.touch + space.m,
      strong * (time ? 4.0 : 4.6) * fontScale,
      ...visits.map(
        (v, i) => Math.max(areaText(v.areaCm2 ?? 0).length, timeLabels[i].length) * strong * 0.61 + space.s,
      ),
    ),
  );
  const { points, groups, width: w, column, omitted, daysOnly } = visitAxis(visits, time, viewport, cell);
  const height = base + line * (timeLabels.some(Boolean) || groups.some((g) => g.length > 1) ? 2 : 1) + space.s;
  const y = (v: number) => base - (v / top) * (base - line * 1.6);
  const group = groups.find((g) => g[0].v.key === groupKey);
  const selected = points.find((p) => p.v.key === selectedKey);
  const focusX = selected?.x ?? w;
  // Căn về mép cột để tránh hiển thị nửa nhãn ở hai đầu khi có số cột chẵn.
  const origin = time ? focusX - viewport / 2 : Math.round((focusX - viewport / 2) / column) * column;
  const summary = visits
    .map((v) => visitLabel(v, today) + ' · ' + (v.areaCm2 == null ? 'Chưa đo' : formatAreaDisplay(v.areaCm2)))
    .join('; ');
  const linked = points.flatMap((p, j) => {
    const prev = points[j - 1];
    return prev &&
      prev.i + 1 === p.i &&
      p.v.areaCm2 != null &&
      prev.v.areaCm2 != null &&
      !methodWarning(prev.v.areaMethod, p.v.areaMethod) &&
      (!time || p.t > prev.t)
      ? [{ p, before: prev }]
      : [];
  });
  const detail = (v: Visit, stamp = visitMoment(v, today)) => (
    <Pressable
      key={v.key}
      accessibilityRole="button"
      onPress={() => {
        setGroupKey(undefined);
        openVisitSource(v, patientId);
      }}
      style={{
        minHeight: size.touch,
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: space.xs,
        paddingHorizontal: space.s,
        backgroundColor: v.key === selectedKey ? C.primarySoft : C.card,
        borderRadius: radius.s,
      }}
    >
      <Text style={{ flexGrow: 1, color: C.textBody, fontSize: T.small }}>{stamp}</Text>
      <Text style={[numeric, { flexShrink: 1, fontWeight: '700', color: C.text }]}>
        {v.areaCm2 == null ? 'Chưa đo' : withAreaStatus(formatAreaDisplay(v.areaCm2), v.areaMethod)}
      </Text>
      <AppIcon name="chevron-forward" size={16} color={C.textSoft} />
    </Pressable>
  );
  const rowDetail = ({ v, i }: (typeof points)[number]) =>
    detail(v, [fmtDate(v.date).slice(0, 5), timeLabels[i], v.code].filter(Boolean).join(' · '));
  if (!visits.length)
    return (
      <Text testID="bieu-do-dien-tich-trong" style={{ color: C.textSoft }}>
        Chưa có dữ liệu nào.
      </Text>
    );
  return (
    <View testID="bieu-do-dien-tich" style={{ gap: space.s }}>
      <Segmented<'visits' | 'time'>
        value={mode}
        onChange={setMode}
        options={[
          { value: 'visits', label: 'Theo lần khám' },
          { value: 'time', label: 'Theo thời gian' },
        ]}
      />
      <View style={{ flexDirection: 'row' }}>
        <Svg width={axisWidth} height={height}>
          {ticks.map((t) => (
            <SvgText
              key={t}
              x={axisWidth - space.s}
              y={y(t) + small * 0.33}
              textAnchor="end"
              fontSize={small}
              fontFamily={F.regular}
              fill={C.textSoft}
            >
              {label(t)}
            </SvgText>
          ))}
        </Svg>
        <ScrollView
          key={mode + '-' + viewport + '-' + focusX}
          horizontal
          ref={scroll}
          style={{ flex: 1 }}
          testID="cuon-dien-tich"
          showsHorizontalScrollIndicator={w > viewport}
          snapToInterval={time ? undefined : column}
          onLayout={(e) => setViewport(Math.round(e.nativeEvent.layout.width))}
          onContentSizeChange={() =>
            scroll.current?.scrollTo({ x: Math.max(0, Math.min(w - viewport, origin)), animated: false })
          }
        >
          {viewport > 0 && w > 0 && (
            <View style={{ width: w, height }} accessibilityLabel={summary}>
              <Svg width={w} height={height}>
                {selected && (
                  <Rect
                    x={selected.x - cell * 0.41}
                    y={space.xs}
                    width={cell * 0.82}
                    height={height - space.s}
                    rx={radius.s}
                    fill={C.primarySoft}
                  />
                )}
                {ticks.map((t) => (
                  <Line
                    key={t}
                    x1={0}
                    x2={w}
                    y1={y(t)}
                    y2={y(t)}
                    stroke={t === 0 ? bar.gray : C.cardBorder}
                    strokeWidth={t === 0 ? 1.5 : 1}
                  />
                ))}
                {linked.map(({ p, before }) => {
                  return (
                    <Line
                      key={p.v.key}
                      x1={before.x}
                      y1={y(before.v.areaCm2!)}
                      x2={p.x}
                      y2={y(p.v.areaCm2!)}
                      stroke={bar.blue}
                      strokeWidth={2.5}
                    />
                  );
                })}
                {points.map((p) =>
                  p.v.areaCm2 == null ? (
                    <Line
                      key={p.v.key}
                      x1={p.x}
                      x2={p.x}
                      y1={line * 2}
                      y2={base}
                      stroke={bar.gray}
                      strokeDasharray="4 4"
                    />
                  ) : (
                    <Circle
                      key={p.v.key}
                      cx={p.x}
                      cy={y(p.v.areaCm2)}
                      r={p === selected ? 6.5 : 5}
                      fill={p === selected ? C.primary : C.card}
                      stroke={C.primary}
                      strokeWidth={2.5}
                    />
                  ),
                )}
                {groups.map((g) => {
                  const point = g.find((p) => p === selected) ?? g[0];
                  const { v, i } = point;
                  const x = g[0].x;
                  const mixed = g.some((row) => row.v.date !== v.date);
                  const sub = g.length > 1 ? g.length + ' lần' : timeLabels[i];
                  const pair = g.length === 2 && g.every((row) => row.v.areaCm2 != null);
                  const high = pair ? Math.max(g[0].v.areaCm2!, g[1].v.areaCm2!) : 0;
                  const low = pair ? Math.min(g[0].v.areaCm2!, g[1].v.areaCm2!) : 0;
                  const color = point === selected ? C.primary : C.textBody;
                  return (
                    <G key={v.key}>
                      {pair && (
                        <SvgText
                          x={x}
                          y={y(high) - 11}
                          fontSize={strong}
                          fontFamily={F.bold}
                          fill={C.textBody}
                          textAnchor="middle"
                        >
                          {areaText(high)}
                        </SvgText>
                      )}
                      {pair && low !== high && y(low) + line + 3 < base && (
                        <SvgText
                          x={x}
                          y={y(low) + line + 3}
                          fontSize={strong}
                          fontFamily={F.bold}
                          fill={C.textBody}
                          textAnchor="middle"
                        >
                          {areaText(low)}
                        </SvgText>
                      )}
                      {g.length === 1 && (
                        <SvgText
                          x={x}
                          y={v.areaCm2 == null ? line : y(v.areaCm2) - 11}
                          fontSize={v.areaCm2 == null ? small : strong}
                          fontFamily={F.bold}
                          fill={color}
                          textAnchor="middle"
                        >
                          {v.areaCm2 == null ? 'Chưa đo' : areaText(v.areaCm2)}
                        </SvgText>
                      )}
                      <SvgText
                        x={x}
                        y={base + line}
                        fontSize={small}
                        fontFamily={F.bold}
                        fill={color}
                        textAnchor="middle"
                      >
                        {mixed ? '…' : shortName(v)}
                      </SvgText>
                      {!!sub && (
                        <SvgText
                          x={x}
                          y={base + line * 2}
                          fontSize={small}
                          fontFamily={F.regular}
                          fill={C.textSoft}
                          textAnchor="middle"
                        >
                          {sub}
                        </SvgText>
                      )}
                    </G>
                  );
                })}
              </Svg>
              {groups.map((g) => {
                const { v, x } = g[0];
                if (g.length !== 1)
                  return (
                    <Pressable
                      key={v.key}
                      accessibilityRole="button"
                      accessibilityLabel={'Chọn một trong ' + g.length + ' lần khám'}
                      onPress={() => setGroupKey(v.key)}
                      style={{ position: 'absolute', left: x - cell / 2, width: cell, height, top: 0 }}
                    />
                  );
                return (
                  <Pressable
                    key={v.key}
                    testID={`${v.areaCm2 != null ? 'diem-dien-tich' : 'moc-chua-do'}-${v.code ?? v.key}`}
                    accessibilityRole="button"
                    accessibilityState={{ selected: v.key === selectedKey }}
                    accessibilityLabel={
                      visitLabel(v, today) +
                      ', ' +
                      (v.areaCm2 == null ? 'Chưa đo' : formatAreaDisplay(v.areaCm2)) +
                      ', ' +
                      (areaMethodText(v.areaMethod) ?? '') +
                      '. Mở lần khám'
                    }
                    style={{ position: 'absolute', left: x - cell / 2, width: cell, height, top: 0 }}
                    onPress={() => openVisitSource(v, patientId)}
                  />
                );
              })}
            </View>
          )}
        </ScrollView>
      </View>
      {viewport > 0 && w > viewport + 1 && <Muted>Vuốt ngang để xem các lần khám khác.</Muted>}
      {daysOnly && <Muted>Chỉ có ngày khám. Khoảng cách tính theo ngày.</Muted>}
      {groups.some((g) => g.length > 1) && (
        <View testID="moc-gan-nhau">
          <Muted>Các lần gần nhau trên biểu đồ</Muted>
          {groups.filter((g) => g.length > 1).flatMap((g) => g.map(rowDetail))}
        </View>
      )}
      {group && (
        <Sheet visible title="Chọn lần khám" onClose={() => setGroupKey(undefined)}>
          {group.map(rowDetail)}
        </Sheet>
      )}
      {!!omitted.length && (
        <Disclosure
          title={'Chưa có giờ khám (' + omitted.length + ')'}
          initiallyOpen={omitted.some((p) => p.v.key === selectedKey)}
        >
          <Muted>Các lần này chỉ có ngày nên được liệt kê riêng.</Muted>
          {omitted.map((p) => detail(p.v))}
        </Disclosure>
      )}
    </View>
  );
}

/**
 * Danh sách lần khám của màn vết thương, mới trước. Mỗi dòng: ảnh, số đo và thay đổi so với lần liền trước, ngày giờ,
 * trạng thái phiếu. Dòng phụ chỉ hiện khi cần chú ý (chưa phủ đủ, cần chụp lại, nhiều phiếu). Chạm mở màn lần khám đó.
 */
export function VisitHistory({
  patient: p,
  wound: w,
  visits,
  loose,
  limit = 5,
}: {
  patient: Patient;
  wound: Wound;
  visits: Visit[];
  loose: { patientSent: WoundImage[]; unassigned: WoundImage[] };
  limit?: number;
}) {
  const { data, me } = useStore();
  const { imagesOf } = useLookups();
  const [all, setAll] = useState(false);
  const today = useActivityDay();
  const rows = visits.map((v, i) => ({ v, previous: visits[i - 1] })).reverse();
  const shown = all ? rows : rows.slice(0, limit);
  const historyImages = imagesOf(w.id);
  const looseCount = loose.patientSent.length + loose.unassigned.length;
  const open = (im: WoundImage) => router.push({ pathname: '/images/[id]', params: { id: im.id } });
  return (
    <View testID="lich-su-lan-kham">
      {rows.length === 0 ? (
        <Muted>Chưa có lần khám nào.</Muted>
      ) : (
        shown.map(({ v, previous }, i) => {
          const { rep, set, evaluation, draft } = visitRecords(data, me?.id, w, v);
          const key = visitState({
            needsReconfirm: set?.needsReconfirm,
            draft: !!draft,
            evaluated: !!evaluation || (!rep && v.evaluationIds.length > 0),
          });
          const state = VISIT_STATE[key];
          const change = shortChange(v, previous);
          const area = v.areaCm2 == null ? 'Chưa đo' : formatAreaDisplay(v.areaCm2);
          const retake = historyImages.some((im) => v.imageIds.includes(im.id) && im.retakeRequested);
          const forms = v.evaluationIds.filter((id) => {
            const e = data.evaluations.find((x) => x.id === id);
            return !!e && !isHistoricalSource(data, { imageId: e.imageId, captureSetId: e.criteria?.captureSetId });
          }).length;
          const notes = [
            set?.coverageReview?.status === 'partial' && 'Ảnh chưa phủ đủ vết',
            set && !set.coverageReview && rep?.capture?.framing?.whole === false && 'Chưa xác nhận độ phủ',
            retake && 'Cần chụp lại',
            forms > 1 && `${forms} phiếu`,
            !rep && 'Không có ảnh',
          ]
            .filter(Boolean)
            .join(' · ');
          return (
            <Pressable
              key={v.key}
              testID={`dong-lan-kham-${v.code ?? v.key}`}
              accessibilityRole="button"
              accessibilityLabel={[
                visitMoment(v, today),
                area,
                change && `${change.arrow === 'down' ? 'giảm' : 'tăng'} ${change.text} so với lần trước`,
                state.label,
                notes,
              ]
                .filter(Boolean)
                .join(', ')}
              onPress={() =>
                router.push({
                  pathname: '/visits/[visitKey]',
                  params: { visitKey: v.key, patientId: p.id, woundId: w.id },
                })
              }
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: space.m,
                paddingVertical: space.s,
                borderTopWidth: i ? 1 : 0,
                borderTopColor: C.divider,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              {rep ? (
                <WoundPhoto image={rep} style={{ width: 48, height: 64, borderRadius: radius.s }} />
              ) : (
                <View
                  style={{
                    width: 48,
                    height: 64,
                    borderRadius: radius.s,
                    backgroundColor: C.surfaceMuted,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <AppIcon name="document-text-outline" size={size.icon.m} color={C.textSoft} />
                </View>
              )}
              <View
                style={{
                  flex: 1,
                  minWidth: 0,
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  columnGap: space.s,
                  rowGap: space.xs,
                }}
              >
                <View style={{ flexGrow: 1, flexShrink: 1, gap: space.xxs }}>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.s }}>
                    <Text style={[{ color: v.areaCm2 == null ? C.textBody : C.text, fontWeight: '700' }, numeric]}>
                      {area}
                    </Text>
                    {change ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                        <AppIcon
                          name={change.arrow === 'down' ? 'arrow-down' : 'arrow-up'}
                          size={size.icon.s}
                          color={C.textBody}
                        />
                        <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{change.text}</Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{visitMoment(v, today)}</Text>
                  {notes ? <Text style={{ color: C.amber, fontSize: T.caption }}>{notes}</Text> : null}
                </View>
                {/* Chỉ gắn nhãn khi còn việc. Lần khám mới nhất nhắc bằng màu cam; các lần cũ hơn giữ chữ, màu xám. */}
                {key !== 'done' && <Chip label={state.label} tone={i > 0 && key === 'todo' ? 'gray' : state.tone} />}
              </View>
            </Pressable>
          );
        })
      )}
      {rows.length > limit ? (
        <Pressable
          testID="xem-tat-ca-lan-kham"
          accessibilityRole="button"
          onPress={() => setAll(!all)}
          accessibilityLabel={all ? 'Thu gọn danh sách lần khám' : `Xem tất cả ${rows.length} lần khám`}
          style={({ pressed }) => ({
            minHeight: 44,
            flexDirection: 'row',
            alignItems: 'center',
            gap: space.xs,
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <TextPill
            label={all ? 'Thu gọn' : `Xem tất cả (${rows.length})`}
            icon={all ? 'chevron-up' : 'chevron-down'}
          />
        </Pressable>
      ) : null}
      {looseCount > 0 && (
        <Disclosure title={`Ảnh khác (${looseCount})`} icon="images-outline">
          <View testID="anh-ngoai-lan-kham" style={{ gap: space.s, paddingBottom: space.s }}>
            {loose.patientSent.length > 0 && (
              <LooseGroup
                title={`Bệnh nhân gửi từ nhà (${loose.patientSent.length})`}
                note="Không đưa vào biểu đồ diện tích."
                images={loose.patientSent}
                onOpen={open}
              />
            )}
            {loose.unassigned.length > 0 && (
              <LooseGroup
                title={`Ảnh cũ chưa rõ thời điểm (${loose.unassigned.length})`}
                note="Thiếu ngày chụp hoặc có nhiều lần khám trong cùng ngày."
                images={loose.unassigned}
                onOpen={open}
              />
            )}
          </View>
        </Disclosure>
      )}
    </View>
  );
}

function LooseGroup({
  title,
  note,
  images,
  onOpen,
}: {
  title: string;
  note: string;
  images: WoundImage[];
  onOpen: (im: WoundImage) => void;
}) {
  const today = useActivityDay();
  return (
    <View style={{ gap: space.s }}>
      <Text style={{ color: C.text, fontWeight: '700', fontSize: T.small }}>{title}</Text>
      <Muted>{note}</Muted>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        {images.map((im) => (
          <Pressable
            key={im.id}
            onPress={() => onOpen(im)}
            accessibilityRole="button"
            accessibilityLabel={`Ảnh ${im.id}, ${im.capture?.sourceDateKnown === false ? 'ngày chụp chưa rõ' : fmtDate(im.captureDate)}`}
            style={{ gap: space.xxs }}
          >
            <WoundPhoto image={im} style={{ width: 72, height: 72, borderRadius: radius.s }} />
            <Text style={[{ color: C.textSoft, fontSize: T.caption }, numeric]}>
              {im.capture?.sourceDateKnown === false ? 'Chưa rõ ngày' : recordDay(im.captureDate, today)}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
