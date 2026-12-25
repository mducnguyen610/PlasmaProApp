import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { useActivityDay } from '@/components/ActivityHeading';
import { AreaLineChart } from '@/components/AreaLineChart';
import { MoreMenu } from '@/components/MoreMenu';
import { PhotoGallery } from '@/components/PhotoGallery';
import { PlanCard } from '@/components/PlanCard';
import { Text } from '@/components/Text';
import { Button, Card, Empty, Header, InfoRow, ListCard, Muted, Notice, Screen, Section, Segmented, StatusChip, TextLink } from '@/components/ui';
import { WoundTimeline } from '@/components/WoundTimeline';
import { SEVERITY } from '@/lib/access';
import { recordDay } from '@/lib/activityGroups';
import { noPointsText, progressInput, progressSummary, splitByMethod, summaryText } from '@/lib/areaProgress';
import { confirmedArea } from '@/lib/assessmentMeasurement';
import { sessionsForWound } from '@/lib/course';
import { fmtDate, TREND, WOUND_STATUS } from '@/lib/format';
import { measurementSource } from '@/lib/measurementSource';
import { formatAreaDisplay } from '@/lib/naming';
import { unlinkedSessions } from '@/lib/patientSessions';
import { NO_DOCTOR_EVALUATION } from '@/lib/patientView';
import { useLookups, useStore } from '@/lib/store';
import type { Evaluation, Patient, Wound, WoundImage } from '@/lib/types';
import { woundDisplayName } from '@/lib/woundLocation';
import { C, numeric, space, T } from '@/theme';
import { SEVERITY_ROLE, TREND_ROLE, WOUND } from '@/theme.status';
import { isStampMethod, shortAreaStatus } from '@/lib/areaLabel';
import { stampArea, STAMP_METHOD } from '@/lib/stampArea';

type Tab = 'tong-quan' | 'anh' | 'nhan-xet';
const TABS: { value: Tab; label: string }[] = [{ value: 'tong-quan', label: 'Tổng quan' }, { value: 'anh', label: 'Ảnh' }, { value: 'nhan-xet', label: 'Nhận xét' }];

/** Diện tích chỉ là số đo trên ảnh. Ứng dụng không tự kết luận vết thương tốt hay xấu hơn. */
const AREA_NOTE = 'Diện tích là số đo trên ảnh, không cho biết vết thương tốt hay xấu hơn. Hãy hỏi bác sĩ để được giải thích.';

/**
 * Hồ sơ một vết thương của bệnh nhân, chỉ đọc. Cùng khung với hồ sơ vết của bác sĩ: vị trí ở thanh tiêu đề, dải mã hồ sơ và mã vết,
 * ba thẻ nội dung ghi trên đường dẫn (?the=) để quay lại vẫn đúng thẻ.
 * Chỉ dùng ảnh gốc, nhận xét bác sĩ đã chia sẻ và phiên gắn đúng vết. Không hiện đường viền hay nhãn chuyên môn trên ảnh.
 */
export function PatientWoundDashboard({ patient: p, wound: w }: { patient: Patient; wound: Wound }) {
  const { the, anh } = useLocalSearchParams<{ the?: string; anh?: string }>();
  const { data } = useStore();
  const { imagesOf, account, sessionsOfPatient } = useLookups();
  const today = useActivityDay();
  const tab: Tab = TABS.some((t) => t.value === the) ? (the as Tab) : 'tong-quan';
  // Chỉ nhận ảnh đúng bệnh nhân của vết, kể cả khi dữ liệu gắn nhầm mã vết.
  const photos = imagesOf(w.id).filter((i) => i.patientId === w.patientId).sort((a, b) => b.captureDate.localeCompare(a.captureDate) || a.id.localeCompare(b.id));
  const evals = data.evaluations
    .filter((e) => e.woundId === w.id && e.visibleToPatient)
    .sort((a, b) => b.date.localeCompare(a.date) || data.evaluations.indexOf(b) - data.evaluations.indexOf(a));
  const mine = sessionsOfPatient(p.id);
  const unlinked = unlinkedSessions(mine).length;
  const doctorName = (id: string) => account(id)?.name;
  const [title, ...rest] = woundDisplayName(w, data.wounds).split(' · ');
  const detail = rest.filter((part) => part !== w.code).join(' · ');
  const location = detail.charAt(0).toLocaleUpperCase('vi') + detail.slice(1);
  const report = () => router.push({ pathname: '/report', params: { kind: 'symptom', woundId: w.id } });
  const compare = () => router.push({ pathname: '/compare/[woundId]', params: { woundId: w.id } });
  const openMeasure = () => router.push({ pathname: '/wound-history/[woundId]', params: { woundId: w.id, tab: 'dien-tich' } });

  return (
    <Screen rememberScroll={w.id + tab} header={<Header back help="wound" title={title} titleTestID="vi-tri-vet" identity={{ patient: p, wound: w.code, location }} rightInline
      right={<MoreMenu title="Vết thương" testID="menu-vet" items={[
        ...(photos.length >= 2 ? [{ label: 'So sánh hai ảnh', icon: 'images-outline' as const, onPress: compare }] : []),
        { label: 'Lịch sử số đo', icon: 'analytics-outline', onPress: openMeasure },
        { label: 'Báo bất thường', icon: 'warning-outline', onPress: report },
      ]} />} />}>
      <Segmented<Tab> value={tab} options={TABS} onChange={(v) => router.setParams({ the: v })} />

      {tab === 'tong-quan' && <>
        <LatestPhoto photo={photos[0]} wound={w} today={today} onOpen={() => router.setParams({ the: 'anh', anh: photos[0]?.id })} />
        <Section title="Phác đồ"><PlanCard patient={p} wound={w} /></Section>
        <AreaCard wound={w} images={photos} evaluations={data.evaluations} today={today} onOpen={openMeasure} />
        <Section title="Lịch sử theo dõi" testID="the-lich-su">
          <Card>
            <WoundTimeline limit={5} today={today} onPhoto={(id) => router.setParams({ the: 'anh', anh: id })} images={photos} evaluations={evals} sessions={sessionsForWound(mine, w.id)} doctorName={doctorName} />
            {unlinked > 0 && <Muted>{`${unlinked} phiên chưa xác định được vết thương nên không có trong danh sách này. Bác sĩ sẽ kiểm tra lại.`}</Muted>}
          </Card>
        </Section>
        <Button label="Báo bất thường vết thương" icon="warning-outline" variant="secondary" onPress={report} />
      </>}

      {tab === 'anh' && <PhotoTab photos={photos} initial={anh} wound={w} today={today} onCompare={compare} />}

      {tab === 'nhan-xet' && (evals.length === 0 ? <Empty icon="chatbox-ellipses-outline" text={NO_DOCTOR_EVALUATION} /> : <>
        <Section title="Nhận xét gần nhất"><EvaluationCard evaluation={evals[0]} name={doctorName(evals[0].doctorId)} today={today} /></Section>
        {evals.length > 1 && <Section title="Các nhận xét trước" testID="ds-danh-gia">
          <ListCard>
            {evals.slice(1).map((e) => (
              <Pressable key={e.id} accessibilityRole="button" onPress={() => openEvaluation(e)} accessibilityLabel={`Nhận xét ${recordDay(e.date, today)}, ${TREND[e.trend].label}. Mở chi tiết`}
                style={({ pressed }) => ({ minHeight: 56, paddingVertical: space.m, flexDirection: 'row', alignItems: 'center', gap: space.s, opacity: pressed ? 0.7 : 1 })}>
                <View style={{ flex: 1, gap: space.xxs }}>
                  <Text style={[{ color: C.text, fontWeight: '600' }, numeric]}>{recordDay(e.date, today)}</Text>
                  <Text style={{ color: C.textSoft, fontSize: T.small }}>{doctorName(e.doctorId) ?? 'Bác sĩ'}</Text>
                </View>
                <StatusChip status={TREND_ROLE[e.trend]} label={TREND[e.trend].label} />
                <Ionicons name="chevron-forward" size={18} color={C.textSoft} />
              </Pressable>
            ))}
          </ListCard>
        </Section>}
      </>)}
    </Screen>
  );
}

const openEvaluation = (e: Evaluation) => router.push({ pathname: '/wound-history/[woundId]/ban-ghi/[recordId]', params: { woundId: e.woundId, recordId: e.id, loai: 'danh-gia' } });
const photoDate = (im: WoundImage, today: string) => im.capture?.sourceDateKnown === false ? 'Ngày chụp chưa rõ' : recordDay(im.captureDate, today);

function LatestPhoto({ photo, wound, today, onOpen }: { photo?: WoundImage; wound: Wound; today: string; onOpen: () => void }) {
  const status = <StatusChip status={WOUND[wound.status]} label={WOUND_STATUS[wound.status].label} />;
  if (!photo) return <Card><View style={{ flexDirection: 'row' }}>{status}</View><Empty icon="image-outline" text="Chưa có ảnh vết thương." /></Card>;
  return <Section title="Ảnh gần nhất" right={status}>
    <Card testID="anh-gan-nhat">
      <PhotoGallery context="album" plain images={[photo]} selected={photo} select={() => {}} title={wound.code} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={[{ color: C.textBody }, numeric]}>{`Chụp: ${photoDate(photo, today)}`}</Text>
        <TextLink label="Xem tất cả ảnh" onPress={onOpen} />
      </View>
    </Card>
  </Section>;
}

function AreaCard({ wound: w, images, evaluations, today, onOpen }: { wound: Wound; images: WoundImage[]; evaluations: Evaluation[]; today: string; onOpen: () => void }) {
  const input = progressInput(images, w.id, today, evaluations, measurementSource);
  const split = splitByMethod(input.points);
  const latest = split.main.at(-1);
  const text = summaryText(progressSummary(input.points));
  return <Section title="Diện tích" testID="the-dien-tich" right={latest ? <TextLink label="Lịch sử số đo" onPress={onOpen} /> : undefined}>
    <Card>
      {!latest ? <Muted>{images.length ? noPointsText(input.excluded, images.length) : 'Chưa có ảnh để đo.'}</Muted> : <>
        <View accessible style={{ gap: space.xxs }}>
          <Text style={[{ fontSize: T.titleL, fontWeight: '700', color: C.navy }, numeric]}>{formatAreaDisplay(latest.areaCm2)}</Text>
          <Text style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>{`${isStampMethod(latest.method) ? 'Số ước tính' : 'Lần đo gần nhất'} · ảnh chụp ${recordDay(latest.date, today)}`}</Text>
        </View>
        {text.headline || text.detail ? <Text style={{ color: C.textBody }}>{text.headline ? text.headline.replace(/^\S\s/, '') : text.detail}</Text> : null}
        {split.main.length >= 2 && <View testID="bieu-do-thu-gon">
          <AreaLineChart code={w.code} groups={[{ key: split.mainKey!, label: split.mainLabel!, shape: 'circle', points: split.main }]} from={split.main[0].date} to={today}
            unmeasuredDates={input.unmeasuredDates} selectedId={null} onSelect={onOpen} maxLabels={3} height={140} />
        </View>}
        <Muted>{AREA_NOTE}</Muted>
      </>}
    </Card>
  </Section>;
}

function PhotoTab({ photos, initial, wound: w, today, onCompare }: { photos: WoundImage[]; initial?: string; wound: Wound; today: string; onCompare: () => void }) {
  const [picked, setPicked] = useState(initial);
  const [last, setLast] = useState(initial);
  if (initial !== last) { setLast(initial); if (initial) setPicked(initial); }
  const im = photos.find((x) => x.id === picked) ?? photos[0];
  if (!im) return <Empty icon="images-outline" text="Chưa có ảnh vết thương." />;
  const area = confirmedArea(im).value;
  const select = (id: string) => { setPicked(id); router.setParams({ anh: id }); };
  return <>
    <Card testID="the-anh-vet">
      <PhotoGallery context="album" plain images={photos} selected={im} select={select} title={w.code} />
      <View>
        <InfoRow label="Ngày chụp" value={photoDate(im, today)} />
        <InfoRow label="Diện tích" value={area === null ? 'Chưa đo' : stampArea(im) !== null ? shortAreaStatus(formatAreaDisplay(area), STAMP_METHOD) : formatAreaDisplay(area)} />
      </View>
      {im.status === 'excluded' && <Muted>Bác sĩ không dùng ảnh này để theo dõi.</Muted>}
      {im.retakeRequested && <Notice icon="camera-outline">{`Cần hẹn bác sĩ chụp lại. ${im.retakeRequested}`}</Notice>}
    </Card>
    {photos.length >= 2 && <Button label="So sánh hai ảnh" variant="secondary" icon="images-outline" onPress={onCompare} />}
  </>;
}

function EvaluationCard({ evaluation: e, name, today }: { evaluation: Evaluation; name?: string; today: string }) {
  return <Card testID="nhan-xet-gan-nhat">
    <View style={{ gap: space.xxs }}>
      <Text style={[{ color: C.text, fontWeight: '700' }, numeric]}>{recordDay(e.date, today)}</Text>
      <Text style={{ color: C.textSoft, fontSize: T.small }}>{name ?? 'Bác sĩ'}</Text>
    </View>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
      <StatusChip status={TREND_ROLE[e.trend]} label={TREND[e.trend].label} />
      {e.severity && <StatusChip status={SEVERITY_ROLE[e.severity]} label={`Mức độ ${SEVERITY[e.severity].label.toLowerCase()}`} />}
    </View>
    {e.instructions ? <View style={{ gap: space.xs }}>
      <Text style={{ color: C.text, fontWeight: '700' }}>Lời dặn</Text>
      <Text style={{ color: C.text }}>{e.instructions}</Text>
    </View> : null}
    {e.characteristics ? <Muted>{e.characteristics}</Muted> : null}
    {e.nextReview ? <InfoRow label="Tái khám dự kiến" value={fmtDate(e.nextReview)} /> : null}
    <TextLink label="Xem đầy đủ" onPress={() => openEvaluation(e)} />
  </Card>;
}
