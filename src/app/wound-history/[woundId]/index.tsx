import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { useActivityDay } from '@/components/base/ActivityHeading';
import { recordDay, recordMoment } from '@/lib/roles/activityGroups';
import { Text } from '@/components/base/Text';

import { AreaProgress } from '@/components/wound/AreaProgress';
import { woundShortName } from '@/lib/wound/woundLocation';
import { doctorWoundName } from '@/lib/wound/woundIdentity';
import { NoAccess, useCanView } from '@/components/roles/Guard';
import { KIND_META, SaveStateChip, SESSION_SOURCE, SESSION_STATUS } from '@/components/base/history';
import {
  Card,
  Chip,
  Divider,
  Empty,
  Header,
  LinkRow,
  Muted,
  Screen,
  Segmented,
  SectionTitle,
  StatusChip,
  TextLink,
} from '@/components/base/ui';
import { isOpenStatus } from '@/lib/plan/planLifecycle';
import { features } from '@/lib/variant';
import { localDay, sessionsForWound } from '@/lib/plan/course';
import { fmtDate, PLAN_STATUS } from '@/lib/format';
import { angleName } from '@/lib/images/photoShape';
import { formatAreaDisplay } from '@/lib/naming';
import { useLookups, useStore } from '@/lib/store';
import { buildTimeline, measurementHistory, type MeasurementEntry, type TimelineEntry } from '@/lib/wound/woundHistory';
import { C, T, space } from '@/theme';
import { SOURCE } from '@/theme.status';
import { isStampMethod, shortAreaStatus } from '@/lib/wound/areaLabel';
import { stampArea, withStampArea } from '@/lib/measure/stampArea';

/**
 * Bác sĩ: dòng thời gian của một vết (đánh giá, ảnh, phác đồ, buổi điều trị), mỗi dòng mở đúng màn gốc của bản ghi.
 * Bệnh nhân: lịch sử số đo; ảnh và nhận xét nằm trong hồ sơ vết thương.
 * Bộ lọc nằm trên đường dẫn để quay lại từ màn con vẫn giữ nguyên. Chỉ đọc.
 */
type Filter = 'kham' | 'danh-gia' | 'buoi';
type Measure = 'bieu-do' | 'danh-sach';

export default function WoundHistory() {
  const params = useLocalSearchParams<{ woundId: string; tab?: string; loc?: string; xem?: string }>();
  const { woundId } = params;
  const { data, me } = useStore();
  const today = useActivityDay();
  const { wound, patient, imagesOf, account, sessionsOfPatient } = useLookups();
  const w = wound(woundId);
  const p = patient(w?.patientId);
  const canView = useCanView(p);
  if (!w || !p) return <NoAccess notFound />;
  if (!canView) return <NoAccess />;

  const isDoctor = me?.role === 'doctor';
  const filter: Filter = params.loc === 'danh-gia' || (params.loc === 'buoi' && features.plan) ? params.loc : 'kham';
  const measureView: Measure = params.xem === 'danh-sach' ? 'danh-sach' : 'bieu-do';

  const images = imagesOf(w.id);
  // Bệnh nhân: ảnh và nhận xét nằm trong hồ sơ vết thương, màn này chỉ còn lịch sử số đo.
  if (!isDoctor && params.tab !== 'dien-tich')
    return <Redirect href={{ pathname: '/wounds/[id]', params: { id: w.id } }} />;
  const dev = data.devices.find((x) => x.id === p.deviceId);
  // Giai đoạn B (AU-05): phiên bản cũ đã được gán vết thương khi đọc dữ liệu, không suy theo vết đầu tiên trong mảng.
  // Buổi điều trị: cùng bộ lọc sessionsForWound với B05 và tiến độ đợt. Chỉ bác sĩ.
  // FR11: theo bệnh nhân, không theo máy đang giữ; đổi máy vẫn thấy buổi cũ.
  const woundSessions = isDoctor ? sessionsForWound(sessionsOfPatient(p.id), w.id) : [];
  const timeline = buildTimeline({
    wound: w,
    firstWoundId: undefined,
    images,
    evaluations: data.evaluations,
    plans: data.plans,
    sessions: woundSessions,
    isDoctor,
  }).filter((t) => t.kind !== 'dot' || features.plan);
  const shown = timeline.filter((t) =>
    filter === 'kham' ? t.kind !== 'buoi' : filter === 'danh-gia' ? t.kind === 'danh-gia' : t.kind === 'buoi',
  );
  const sessionCount = timeline.filter((t) => t.kind === 'buoi').length;
  const openRecord = (t: TimelineEntry) => {
    if (t.kind === 'danh-gia') return router.push({ pathname: '/evaluations/[id]', params: { id: t.id } });
    if (t.kind === 'anh') return router.push({ pathname: '/images/[id]', params: { id: t.id } });
    if (t.kind === 'buoi') return router.push({ pathname: '/session-detail/[id]', params: { id: t.id } });
    const plan = data.plans.find((x) => x.id === t.id);
    if (!plan) return;
    // Phác đồ đang mở có một màn gốc duy nhất; chỉ phác đồ cũ mở thẳng màn chi tiết.
    if (data.plans.some((x) => (x.protocolId ?? x.id) === (plan.protocolId ?? plan.id) && isOpenStatus(x.status)))
      return router.push({ pathname: '/wound-plan/[woundId]', params: { woundId: w.id } });
    router.push({ pathname: '/plan-detail/[protocolId]', params: { protocolId: plan.protocolId ?? plan.id } });
  };

  const filterTabs = (
    <Segmented
      value={filter}
      onChange={(v) => router.setParams({ loc: v })}
      options={[
        { value: 'kham' as const, label: 'Tất cả' },
        { value: 'danh-gia' as const, label: 'Đánh giá' },
        ...(features.plan ? [{ value: 'buoi' as const, label: 'Điều trị' }] : []),
      ]}
    />
  );

  return (
    <Screen
      header={
        <Header
          help={isDoctor ? 'history' : 'wound'}
          back
          title={isDoctor ? 'Lịch sử vết' : 'Lịch sử số đo'}
          identity={{ patient: p, location: isDoctor ? doctorWoundName(w, data) : woundShortName(w) }}
        />
      }
    >
      {isDoctor ? filterTabs : null}
      {isDoctor && (
        <Card flat>
          {filter === 'buoi' && !dev && sessionCount === 0 && <Muted>Bệnh nhân chưa được giao máy.</Muted>}
          {shown.length === 0 && !(filter === 'buoi' && !dev) && (
            <Empty
              icon="time-outline"
              text={
                filter === 'danh-gia'
                  ? 'Chưa có đánh giá.'
                  : filter === 'buoi'
                    ? 'Chưa có phiên nào được ghi.'
                    : 'Vết thương này chưa có lịch sử khám, ảnh hoặc phác đồ.'
              }
            />
          )}
          {/* Buổi điều trị nhiều (mỗi ngày một buổi): hiện 30 buổi gần nhất như trước. */}
          {(filter === 'buoi' ? shown.slice(0, 30) : shown).map((t, i, arr) => {
            const month = monthOf(t);
            const newMonth = i === 0 || monthOf(arr[i - 1]) !== month;
            return (
              <View key={`${t.kind}-${t.id}-${i}`}>
                {newMonth ? (
                  <Text
                    accessibilityRole="header"
                    style={{ color: C.text, fontWeight: '700', paddingTop: i === 0 ? 4 : 14, paddingBottom: space.xs }}
                  >
                    {month}
                  </Text>
                ) : (
                  <Divider />
                )}
                {timelineRow(t)}
              </View>
            );
          })}
          {filter === 'buoi' && shown.length > 30 && (
            <Muted>{`Hiện 30 phiên gần nhất trên ${shown.length}. Xem đủ ở Chi tiết máy.`}</Muted>
          )}
          {filter === 'buoi' && dev && (
            <TextLink
              label={`Mở máy ${dev.code}`}
              onPress={() => router.push({ pathname: '/devices/[id]', params: { id: dev.id } })}
            />
          )}
        </Card>
      )}

      {!isDoctor && (
        <>
          <Segmented
            value={measureView}
            options={[
              { value: 'bieu-do' as const, label: 'Biểu đồ' },
              { value: 'danh-sach' as const, label: 'Kết quả đã lưu' },
            ]}
            onChange={(v) => router.setParams({ xem: v })}
          />
          {measureView === 'bieu-do' ? (
            <Card>
              <SectionTitle
                icon="stats-chart-outline"
                right={
                  images.length >= 2 ? (
                    <TextLink
                      label="So sánh"
                      onPress={() => router.push({ pathname: '/compare/[woundId]', params: { woundId: w.id } })}
                    />
                  ) : null
                }
              >
                Diện tích qua các lần đo
              </SectionTitle>
              <AreaProgress
                code={woundShortName(w)}
                woundId={w.id}
                images={images}
                evaluations={data.evaluations}
                today={localDay()}
                isDoctor={false}
                markers={[]}
                accountName={(id) => account(id)?.name}
              />
            </Card>
          ) : (
            <MeasurementList
              today={today}
              entries={measurementHistory({ woundId: w.id, images, evaluations: data.evaluations, isDoctor: false })}
              images={images}
              accountName={(id) => account(id)?.name}
              onOpen={(m) =>
                router.push({
                  pathname: '/wounds/[id]',
                  params:
                    m.recordKind === 'anh'
                      ? { id: w.id, the: 'anh', anh: m.recordId }
                      : { id: w.id, the: 'nhan-xet', nx: m.recordId },
                })
              }
            />
          )}
        </>
      )}
    </Screen>
  );

  function monthOf(entry: TimelineEntry) {
    return entry.dateKnown ? `Tháng ${fmtDate(localDay(entry.at)).slice(3)}` : 'Ngày chưa rõ';
  }

  function showState(entry: TimelineEntry) {
    if (entry.state === 'nhap' || entry.state === 'da-loai') return true;
    return entry.kind === 'dot' && entry.state !== 'xac-nhan';
  }

  function timelineRow(entry: TimelineEntry) {
    const meta = KIND_META[entry.kind];
    const day = entry.dateKnown ? recordDay(entry.at, today) : 'Ngày chụp chưa rõ';
    let title: string = meta.label;
    let sub = day;
    if (entry.kind === 'danh-gia') {
      const e = data.evaluations.find((x) => x.id === entry.id);
      if (e) {
        title = 'Đánh giá';
        sub = `${day}${e.areaCm2 !== null ? ` · ${formatAreaDisplay(e.areaCm2)}` : ''} · ${e.visibleToPatient ? 'hiện với bệnh nhân' : 'chỉ nội bộ'}`;
      }
    } else if (entry.kind === 'anh') {
      const found = images.find((x) => x.id === entry.id);
      if (found) {
        const im = withStampArea(found);
        title = angleName(im) ? `Ảnh ${angleName(im)!.toLowerCase()}` : 'Ảnh chụp';
        sub = `${day} · ${im.areaCm2 === null ? 'chưa đo' : stampArea(found) !== null ? shortAreaStatus(formatAreaDisplay(im.areaCm2), im.measureMethod) : `${formatAreaDisplay(im.areaCm2)}, bác sĩ đo`}`;
      }
    } else if (entry.kind === 'dot') {
      const pl = data.plans.find((x) => x.id === entry.id);
      if (pl) {
        title = `Phác đồ · phiên bản ${pl.version}`;
        sub = `${day} · ${PLAN_STATUS[pl.status].label.toLowerCase()}${entry.state === 'xac-nhan' ? ', đã xác nhận' : ''}`;
      }
    } else {
      const s = woundSessions.find((x) => x.sessionId === entry.id);
      if (s) {
        title = `Phiên điều trị · ${s.durationMin} phút`;
        sub = `${recordMoment(s.start, today)} · ${SESSION_STATUS[s.status]} · ${SESSION_SOURCE[s.source]}`;
      }
    }
    return (
      <LinkRow
        icon={meta.icon}
        tone={meta.tone}
        title={title}
        sub={sub}
        testID={
          entry.kind === 'danh-gia'
            ? 'danh-gia-lich-su'
            : entry.kind === 'buoi'
              ? 'buoi-dieu-tri'
              : `lich-su-${entry.kind}`
        }
        accessibilityLabel={`${title}, ${sub}. Mở chi tiết`}
        onPress={() => openRecord(entry)}
        // Một dòng tiêu đề, một dòng nội dung. Trạng thái lưu thường (đã lưu, đã đo, đã xác nhận)
        // nằm trong dòng nội dung; chỉ trạng thái cần chú ý (nháp, không sử dụng, chưa xác nhận) còn nhãn riêng.
        below={showState(entry) ? <SaveStateChip kind={entry.kind} state={entry.state} /> : undefined}
      />
    );
  }
}

/** Danh sách kết quả đo đã lưu. Mỗi nguồn ghi rõ, số tham khảo tách riêng và không bao giờ trình bày như số đo (QĐ-1). */
function MeasurementList({
  entries,
  images,
  accountName,
  onOpen,
  today,
}: {
  today: string;
  entries: MeasurementEntry[];
  images: {
    id: string;
    areaCm2: number | null;
    status?: string;
    stamp?: { invalidatedAt?: string | null };
    stampEstimate?: { areaCm2?: number | null };
    stampReview?: { accepted: boolean; areaCm2: number; by: string; at: string };
    measureMethod?: string;
    history: { at: string; by: string; toArea: number | null }[];
    capture?: { manualReference?: { areaCm2: number | null; confirmedBy: string | null; confirmedAt: string | null } };
  }[];
  accountName: (id: string) => string | undefined;
  onOpen: (m: MeasurementEntry) => void;
}) {
  return (
    <Card flat>
      <SectionTitle icon="list-outline">{`Kết quả đo đã lưu (${entries.length})`}</SectionTitle>
      <Muted>Diện tích theo dõi là số bác sĩ đo.</Muted>
      {entries.length === 0 && (
        <Empty icon="resize-outline" text="Chưa có kết quả đo nào được lưu cho vết thương này." />
      )}
      {entries.map((m, i) => {
        const day = m.dateKnown ? recordDay(m.at, today) : 'Ngày chụp chưa rõ';
        const stamped = m.kind === 'bac-si' && isStampMethod(m.method);
        return (
          <View key={`${m.kind}-${m.recordId}`} testID={`ket-qua-do-${m.kind}`}>
            {i > 0 && <Divider />}
            <LinkRow
              icon={
                m.kind === 'tham-khao'
                  ? 'sparkles-outline'
                  : m.kind === 'danh-gia'
                    ? 'clipboard-outline'
                    : 'resize-outline'
              }
              tone={m.kind === 'tham-khao' ? 'gray' : 'teal'}
              title={
                m.kind === 'tham-khao'
                  ? `${formatAreaDisplay(m.areaCm2)} (chưa kiểm chứng)`
                  : shortAreaStatus(formatAreaDisplay(m.areaCm2), m.method)
              }
              sub={`${day} · ${m.recordKind === 'anh' ? 'đo trên ảnh' : 'lần đánh giá'}`}
              accessibilityLabel={`${m.kind === 'tham-khao' ? `Ước lượng ${m.refSource === 'ai' ? 'AI' : 'AR'} tham khảo` : m.kind === 'danh-gia' ? 'Diện tích ghi trong đánh giá' : 'Số đo bác sĩ'} ${formatAreaDisplay(m.areaCm2)}, ${day}. Mở chi tiết`}
              onPress={() => onOpen(m)}
              below={
                <View style={{ flex: 1, gap: space.xs }}>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
                    {m.kind === 'bac-si' && !stamped && (
                      <StatusChip status={SOURCE.doctor} label={SOURCE.doctor.label} />
                    )}
                    {m.kind === 'danh-gia' && <Chip label="Ghi trong đánh giá" tone="teal" icon="clipboard-outline" />}
                    {m.kind === 'tham-khao' && (
                      <StatusChip
                        status={SOURCE.ai}
                        label={m.refSource === 'ai' ? 'Ước lượng AI (tham khảo)' : 'Ước lượng AR (tham khảo)'}
                      />
                    )}
                  </View>
                  {m.replaced && m.replaced.length > 0 && (
                    <Text
                      style={{ fontSize: T.caption, color: C.textSoft }}
                    >{`Đã sửa ${m.replaced.length} lần. Các số đo cũ vẫn được lưu: ${m.replaced.map((h) => formatAreaDisplay(h.fromArea)).join(', ')}`}</Text>
                  )}
                </View>
              }
            />
          </View>
        );
      })}
    </Card>
  );
}
