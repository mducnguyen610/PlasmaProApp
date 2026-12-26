import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { useActivityDay } from '@/components/ActivityHeading';
import { PhotoGallery } from '@/components/PhotoGallery';
import { PhotoPair } from '@/components/PhotoPair';
import { PatientPlanCard } from '@/components/PlanCard';
import { Text } from '@/components/Text';
import { Button, Card, Disclosure, Empty, Header, InfoRow, ListCard, Muted, Notice, Screen, Section, StatusChip, TextLink } from '@/components/ui';
import { WoundTimeline } from '@/components/WoundTimeline';
import { useWoundVisits } from '@/components/WoundVisits';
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
import { pairDay, firstAndLatest } from '@/lib/woundPage';
import { woundDisplayName } from '@/lib/woundLocation';
import { C, numeric, space, T } from '@/theme';
import { SEVERITY_ROLE, TREND_ROLE, WOUND } from '@/theme.status';
import { isStampMethod, shortAreaStatus } from '@/lib/areaLabel';
import { stampArea, STAMP_METHOD } from '@/lib/stampArea';

/** Trang chính, hoặc một phần mở riêng từ trang chính. Giá trị nằm trên đường dẫn (?the=) vì các màn khác dẫn thẳng tới đây. */
type Part = 'anh' | 'nhan-xet';

const AREA_NOTE = 'Diện tích giảm chưa có nghĩa là đã lành. Hãy hỏi bác sĩ để được giải thích.';

/**
 * Hồ sơ một vết thương của bệnh nhân, chỉ đọc. 26/12/2026: một trang, xếp theo điều bệnh nhân cần: lời bác sĩ, phiên tiếp theo,
 * ảnh lần đầu cạnh ảnh gần nhất, rồi lối vào ảnh, số đo và lịch sử. "Báo bất thường" cố định ở chân màn.
 * Chỉ dùng ảnh gốc, nhận xét bác sĩ đã chia sẻ và phiên gắn đúng vết. Không hiện đường viền hay nhãn chuyên môn trên ảnh.
 */
export function PatientWoundDashboard({ patient: p, wound: w }: { patient: Patient; wound: Wound }) {
  const { the, anh } = useLocalSearchParams<{ the?: string; anh?: string }>();
  const { data } = useStore();
  const { imagesOf, account, sessionsOfPatient } = useLookups();
  const today = useActivityDay();
  const view: Part | null = the === 'anh' || the === 'nhan-xet' ? the : null;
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
  const open = (next: Part, id?: string) => router.push({ pathname: '/wounds/[id]', params: { id: w.id, the: next, ...(id ? { anh: id } : {}) } });

  return (
    <Screen rememberScroll={w.id + (view ?? '')} header={<Header back help="wound" title={view === 'anh' ? 'Tất cả ảnh' : view === 'nhan-xet' ? 'Nhận xét của bác sĩ' : title} titleTestID="vi-tri-vet"
      identity={{ patient: p, wound: w.code, location: view ? [title, location].filter(Boolean).join(' · ') : location }} />}
      footer={view ? undefined : <Button testID="bao-bat-thuong" label="Báo bất thường" icon="warning-outline" variant="secondary" onPress={report} />}>
      {!view && <>
        {evals[0] ? <EvaluationCard evaluation={evals[0]} name={doctorName(evals[0].doctorId)} today={today} />
          : <Card testID="nhan-xet-gan-nhat"><Muted>{NO_DOCTOR_EVALUATION}</Muted></Card>}
        <PatientPlanCard patient={p} wound={w} />
        <PairCard wound={w} photos={photos} evaluations={data.evaluations} today={today} onOpen={(id) => open('anh', id)} />
        <ListCard>
          {photos.length > 0 && <Entry label="Tất cả ảnh" value={String(photos.length)} onPress={() => open('anh')} />}
          <Entry label="Lịch sử số đo" onPress={openMeasure} />
          {evals.length > 1 && <Entry label="Các nhận xét trước" value={String(evals.length - 1)} onPress={() => open('nhan-xet')} />}
        </ListCard>
        <Card testID="the-lich-su" style={{ paddingVertical: space.xs }}>
          <Disclosure title="Lịch sử theo dõi">
            <WoundTimeline limit={5} today={today} onPhoto={(id) => open('anh', id)} images={photos} evaluations={evals} sessions={sessionsForWound(mine, w.id)} doctorName={doctorName} />
            {unlinked > 0 && <Muted>{`${unlinked} phiên chưa xác định được vết thương nên không có trong danh sách này. Bác sĩ sẽ kiểm tra lại.`}</Muted>}
          </Disclosure>
        </Card>
      </>}

      {view === 'anh' && <PhotoTab photos={photos} initial={anh} wound={w} today={today} onCompare={compare} />}

      {view === 'nhan-xet' && (evals.length === 0 ? <Empty icon="chatbox-ellipses-outline" text={NO_DOCTOR_EVALUATION} /> : <>
        <EvaluationCard evaluation={evals[0]} name={doctorName(evals[0].doctorId)} today={today} />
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

function Entry({ label, value, onPress }: { label: string; value?: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} accessibilityLabel={value ? `${label}, ${value}` : label}
    style={({ pressed }) => ({ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: space.s, opacity: pressed ? 0.7 : 1 })}>
    <Text style={{ flex: 1, color: C.text }}>{label}</Text>
    {value ? <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{value}</Text> : null}
    <Ionicons name="chevron-forward" size={18} color={C.textSoft} />
  </Pressable>;
}

/** Ảnh lần đầu cạnh ảnh gần nhất. Câu về diện tích lấy từ các lần đo bác sĩ đã xác nhận, không kết luận tốt hay xấu hơn. */
function PairCard({ wound: w, photos, evaluations, today, onOpen }: { wound: Wound; photos: WoundImage[]; evaluations: Evaluation[]; today: string; onOpen: (id: string) => void }) {
  const { visits, images } = useWoundVisits(w);
  const { first, latest } = firstAndLatest(visits, images.filter((i) => i.patientId === w.patientId));
  const shown = latest?.primary ?? photos[0];
  if (!shown) return <Card testID="anh-gan-nhat"><Empty icon="image-outline" text="Chưa có ảnh vết thương." /></Card>;
  const input = progressInput(photos, w.id, today, evaluations, measurementSource);
  const area = splitByMethod(input.points).main.at(-1);
  const text = summaryText(progressSummary(input.points));
  const when = photoDate(shown, today);
  return <Card testID="anh-gan-nhat" style={{ padding: 0, gap: 0, overflow: 'hidden' }}>
    <PhotoPair items={[...(first ? [{ image: first.primary, label: `Lần đầu, ${pairDay(photoDate(first.primary, today), today)}`, onPress: () => onOpen(first.primary.id) }] : []),
      { image: shown, label: when === 'Hôm nay' ? when : `Gần nhất, ${pairDay(when, today)}`, onPress: () => onOpen(shown.id) }]} />
    <View testID="the-dien-tich" style={{ padding: space.l, gap: space.xs }}>
      {w.status !== 'active' ? <View style={{ flexDirection: 'row' }}><StatusChip status={WOUND[w.status]} label={WOUND_STATUS[w.status].label} /></View> : null}
      {!area ? <Muted>{noPointsText(input.excluded, photos.length)}</Muted> : <>
        <Text style={[{ color: C.text, fontWeight: '700' }, numeric]}>{text.headline ? `Diện tích ${text.headline.slice(2).toLocaleLowerCase('vi')}` : `Diện tích ${formatAreaDisplay(area.areaCm2)}`}</Text>
        {!text.headline && text.detail ? <Text style={{ color: C.textBody, fontSize: T.small }}>{text.detail}</Text> : null}
        <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>{`${text.headline ? `${formatAreaDisplay(area.areaCm2)} · ` : ''}${isStampMethod(area.method) ? 'Số ước tính' : 'Lần đo gần nhất'} · ${recordDay(area.date, today)}`}</Text>
        <Muted>{AREA_NOTE}</Muted>
      </>}
    </View>
  </Card>;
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
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s }}>
      <Text accessibilityRole="header" style={{ flexGrow: 1, color: C.text, fontWeight: '700' }}>Bác sĩ nhận xét</Text>
      <StatusChip status={TREND_ROLE[e.trend]} label={TREND[e.trend].label} />
      {e.severity && <StatusChip status={SEVERITY_ROLE[e.severity]} label={`Mức độ ${SEVERITY[e.severity].label.toLowerCase()}`} />}
    </View>
    {e.instructions ? <Text style={{ color: C.text }}>{e.instructions}</Text> : null}
    {e.characteristics ? <Muted>{e.characteristics}</Muted> : null}
    {e.nextReview ? <InfoRow label="Tái khám dự kiến" value={fmtDate(e.nextReview)} /> : null}
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
      <Text style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>{`${name ?? 'Bác sĩ'} · ${recordDay(e.date, today)}`}</Text>
      <TextLink label="Xem đầy đủ" onPress={() => openEvaluation(e)} />
    </View>
  </Card>;
}
