import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { useActivityDay } from '@/components/base/ActivityHeading';
import { AreaLineChart } from '@/components/wound/AreaLineChart';
import { FlatRow, FlatRows, LeadBlock } from '@/components/base/Lead';
import { PhotoGallery } from '@/components/images/PhotoGallery';
import { PhotoPair } from '@/components/images/PhotoPair';
import { PatientPlanCard } from '@/components/plan/PlanCard';
import { Text } from '@/components/base/Text';
import {
  Button,
  Card,
  Disclosure,
  Empty,
  Header,
  InfoRow,
  ListCard,
  Muted,
  Notice,
  Screen,
  Section,
  StatusChip,
  TextLink,
} from '@/components/base/ui';
import { WoundTimeline } from '@/components/wound/WoundTimeline';
import { useWoundVisits } from '@/components/wound/WoundVisits';
import { noPointsText, progressInput, progressSummary, splitByMethod, summaryText } from '@/lib/wound/areaProgress';
import { confirmedArea } from '@/lib/assessment/assessmentMeasurement';
import { sessionsForWound } from '@/lib/plan/course';
import { WOUND_STATUS } from '@/lib/format';
import { dayLong, dayPast, dayShort } from '@/lib/patient/patientDate';
import { measurementSource } from '@/lib/measure/measurementSource';
import { formatAreaDisplay } from '@/lib/naming';
import { unlinkedSessions } from '@/lib/patient/patientSessions';
import { NO_DOCTOR_EVALUATION } from '@/lib/patient/patientView';
import { useLookups, useStore } from '@/lib/store';
import type { Evaluation, Patient, Wound, WoundImage } from '@/lib/types';
import { firstAndLatest } from '@/lib/wound/woundPage';
import { woundDisplayName, woundShortName } from '@/lib/wound/woundLocation';
import { C, numeric, space, T } from '@/theme';
import { WOUND } from '@/theme.status';
import { isStampMethod, shortAreaStatus } from '@/lib/wound/areaLabel';
import { stampArea, STAMP_METHOD } from '@/lib/measure/stampArea';

/** Trang chính, hoặc một phần mở riêng từ trang chính. Giá trị nằm trên đường dẫn (?the=) vì các màn khác dẫn thẳng tới đây. */
type Part = 'anh' | 'nhan-xet';

const AREA_NOTE = 'Diện tích nhỏ đi chưa có nghĩa là vết thương tốt hơn. Hãy hỏi bác sĩ để được giải thích.';

/**
 * Hồ sơ một vết thương của bệnh nhân, chỉ đọc. Một trang, xếp theo điều bệnh nhân cần: lời bác sĩ, buổi tiếp theo,
 * ảnh lần đầu cạnh ảnh gần nhất, rồi lối vào ảnh, số đo và lịch sử. "Báo bất thường" cố định ở chân màn.
 * Chỉ dùng ảnh gốc, nhận xét bác sĩ đã chia sẻ và phiên gắn đúng vết. Không hiện đường viền hay nhãn chuyên môn trên ảnh.
 */
export function PatientWoundDashboard({ patient: p, wound: w }: { patient: Patient; wound: Wound }) {
  const { the, anh, nx } = useLocalSearchParams<{ the?: string; anh?: string; nx?: string }>();
  const { data } = useStore();
  const { imagesOf, account, sessionsOfPatient } = useLookups();
  const today = useActivityDay();
  const view: Part | null = the === 'anh' || the === 'nhan-xet' ? the : null;
  // Chỉ nhận ảnh đúng bệnh nhân của vết, kể cả khi dữ liệu gắn nhầm mã vết.
  const photos = imagesOf(w.id)
    .filter((i) => i.patientId === w.patientId)
    .sort((a, b) => b.captureDate.localeCompare(a.captureDate) || a.id.localeCompare(b.id));
  const evals = data.evaluations
    .filter((e) => e.woundId === w.id && e.visibleToPatient)
    .sort((a, b) => b.date.localeCompare(a.date) || data.evaluations.indexOf(b) - data.evaluations.indexOf(a));
  const note = evals.find((e) => e.id === nx) ?? evals[0];
  const mine = sessionsOfPatient(p.id);
  const unlinked = unlinkedSessions(mine).length;
  const doctorName = (id: string) => account(id)?.name;
  // Vị trí dài nên nằm ở dòng nhận diện, tiêu đề là tên màn (DESIGN_SYSTEM.md 1.9).
  const location = woundDisplayName(w, data.wounds);
  const report = () => router.push({ pathname: '/report', params: { kind: 'symptom', woundId: w.id } });
  const compare = () => router.push({ pathname: '/compare/[woundId]', params: { woundId: w.id } });
  const openMeasure = () =>
    router.push({ pathname: '/wound-history/[woundId]', params: { woundId: w.id, tab: 'dien-tich' } });
  const open = (next: Part, id?: string) =>
    router.push({ pathname: '/wounds/[id]', params: { id: w.id, the: next, ...(id ? { anh: id } : {}) } });

  return (
    <Screen
      rememberScroll={w.id + (view ?? '')}
      header={
        <Header
          back
          help="wound"
          title={view === 'anh' ? 'Tất cả ảnh' : view === 'nhan-xet' ? 'Nhận xét' : 'Vết thương'}
          titleTestID="vi-tri-vet"
          identity={{ patient: p, wound: w.code, location }}
        />
      }
      footer={
        view ? undefined : (
          <Button
            testID="bao-bat-thuong"
            label="Báo bất thường"
            icon="warning-outline"
            variant="secondary"
            onPress={report}
          />
        )
      }
    >
      {!view && (
        <>
          <LeadBlock
            testID="nhan-xet-gan-nhat"
            tone="next"
            icon="chatbox-ellipses-outline"
            long
            eyebrow="Lời dặn của bác sĩ"
            title={
              evals[0]
                ? evals[0].instructions || evals[0].characteristics || 'Bác sĩ chưa ghi lời dặn.'
                : NO_DOCTOR_EVALUATION
            }
            lines={evals[0] ? [`${doctorName(evals[0].doctorId) ?? 'Bác sĩ'}, ${dayPast(evals[0].date, today)}`] : []}
            onPress={evals[0] ? () => openEvaluation(evals[0]) : undefined}
          />
          <PatientPlanCard patient={p} wound={w} review={evals[0]?.nextReview} />
          {photos.length > 0 && (
            <PairCard
              wound={w}
              photos={photos}
              evaluations={data.evaluations}
              today={today}
              onOpen={(id) => open('anh', id)}
              onMeasure={openMeasure}
            />
          )}
          <FlatRows>
            {photos.length > 0 && (
              <FlatRow title="Tất cả ảnh" value={String(photos.length)} onPress={() => open('anh')} />
            )}
            <FlatRow title="Số đo qua các lần khám" onPress={openMeasure} />
            {evals.length > 1 && (
              <FlatRow title="Các nhận xét trước" value={String(evals.length - 1)} onPress={() => open('nhan-xet')} />
            )}
            <View testID="the-lich-su" style={{ paddingVertical: space.xs }}>
              <Disclosure title="Lịch sử theo dõi">
                <WoundTimeline
                  limit={5}
                  today={today}
                  onPhoto={(id) => open('anh', id)}
                  images={photos}
                  evaluations={evals}
                  sessions={sessionsForWound(mine, w.id)}
                  doctorName={doctorName}
                />
                {unlinked > 0 && (
                  <Muted>{`${unlinked} lần điều trị chưa rõ của vết thương nào nên không có trong danh sách này. Bác sĩ sẽ kiểm tra lại.`}</Muted>
                )}
              </Disclosure>
            </View>
          </FlatRows>
        </>
      )}

      {view === 'anh' && <PhotoTab photos={photos} initial={anh} wound={w} today={today} onCompare={compare} />}

      {view === 'nhan-xet' &&
        (evals.length === 0 ? (
          <Empty icon="chatbox-ellipses-outline" text={NO_DOCTOR_EVALUATION} />
        ) : (
          <>
            <EvaluationCard
              evaluation={note}
              name={doctorName(note.doctorId)}
              today={today}
              photo={photos.find((i) => i.id === (note.imageId ?? note.criteria?.imageId))}
              onPhoto={(id) => open('anh', id)}
            />
            {evals.length > 1 && (
              <Section title="Nhận xét khác" testID="ds-danh-gia">
                <ListCard>
                  {evals
                    .filter((e) => e.id !== note.id)
                    .map((e) => (
                      <Pressable
                        key={e.id}
                        accessibilityRole="button"
                        onPress={() => router.setParams({ nx: e.id })}
                        accessibilityLabel={`Nhận xét ${dayPast(e.date, today)}. Mở chi tiết`}
                        style={({ pressed }) => ({
                          minHeight: 56,
                          paddingVertical: space.m,
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: space.s,
                          opacity: pressed ? 0.7 : 1,
                        })}
                      >
                        <View style={{ flex: 1, gap: space.xxs }}>
                          <Text style={[{ color: C.text, fontWeight: '600' }, numeric]}>
                            {cap(dayPast(e.date, today))}
                          </Text>
                          <Text style={{ color: C.textSoft, fontSize: T.small }}>
                            {doctorName(e.doctorId) ?? 'Bác sĩ'}
                          </Text>
                        </View>
                        <Ionicons name="chevron-forward" size={18} color={C.textSoft} />
                      </Pressable>
                    ))}
                </ListCard>
              </Section>
            )}
          </>
        ))}
    </Screen>
  );
}

const openEvaluation = (e: Evaluation) =>
  router.push({ pathname: '/wounds/[id]', params: { id: e.woundId, the: 'nhan-xet', nx: e.id } });
const photoDate = (im: WoundImage, today: string) =>
  im.capture?.sourceDateKnown === false ? 'Ngày chụp chưa rõ' : cap(dayPast(im.captureDate, today));
const cap = (text: string) => text.charAt(0).toLocaleUpperCase('vi') + text.slice(1);

/** Ảnh lần đầu cạnh ảnh gần nhất. Câu về diện tích lấy từ các lần đo bác sĩ đã xác nhận, không kết luận tốt hay xấu hơn. */
function PairCard({
  wound: w,
  photos,
  evaluations,
  today,
  onOpen,
  onMeasure,
}: {
  wound: Wound;
  photos: WoundImage[];
  evaluations: Evaluation[];
  today: string;
  onOpen: (id: string) => void;
  onMeasure: () => void;
}) {
  const { visits, images } = useWoundVisits(w);
  const { first, latest } = firstAndLatest(
    visits,
    images.filter((i) => i.patientId === w.patientId),
  );
  const shown = latest?.primary ?? photos[0];
  if (!shown)
    return (
      <Card flat testID="anh-gan-nhat">
        <Empty icon="image-outline" text="Chưa có ảnh vết thương." />
      </Card>
    );
  const input = progressInput(photos, w.id, today, evaluations, measurementSource);
  const { main, mainKey, mainLabel } = splitByMethod(input.points);
  const area = main.at(-1);
  const text = summaryText(progressSummary(input.points));
  const when = photoDate(shown, today);
  return (
    <Card testID="anh-gan-nhat" style={{ padding: 0, gap: 0, overflow: 'hidden' }}>
      <PhotoPair
        items={[
          ...(first
            ? [
                {
                  image: first.primary,
                  label: `Lần đầu, ${first.primary.capture?.sourceDateKnown === false ? 'chưa rõ ngày' : dayShort(first.primary.captureDate, today)}`,
                  onPress: () => onOpen(first.primary.id),
                },
              ]
            : []),
          {
            image: shown,
            label:
              when === 'Hôm nay'
                ? when
                : `Gần nhất, ${shown.capture?.sourceDateKnown === false ? 'chưa rõ ngày' : dayShort(shown.captureDate, today)}`,
            onPress: () => onOpen(shown.id),
          },
        ]}
      />
      <View testID="the-dien-tich" style={{ padding: space.l, gap: space.xs }}>
        {w.status !== 'active' ? (
          <View style={{ flexDirection: 'row' }}>
            <StatusChip status={WOUND[w.status]} label={WOUND_STATUS[w.status].label} />
          </View>
        ) : null}
        {!area ? (
          <Muted>{noPointsText(input.excluded, photos.length)}</Muted>
        ) : (
          <>
            <Text
              style={[{ color: C.text, fontWeight: '700' }, numeric]}
            >{`Diện tích ${formatAreaDisplay(area.areaCm2)}`}</Text>
            {!text.headline && text.detail ? (
              <Text style={{ color: C.textBody, fontSize: T.small }}>{text.detail}</Text>
            ) : null}
            <Text
              style={[{ color: C.textBody, fontSize: T.small }, numeric]}
            >{`${isStampMethod(area.method) ? 'Số ước tính' : 'Lần đo gần nhất'}, ${dayPast(area.date, today)}`}</Text>
            {/* Đường diện tích qua các lần đo, chỉ số và ngày; không ghi tăng giảm, tốt hay xấu hơn. */}
            {main.length >= 2 ? (
              <View testID="bieu-do-dien-tich" style={{ gap: space.xs, paddingTop: space.s }}>
                <Text style={{ color: C.textSoft, fontSize: T.small }}>Diện tích qua các lần đo (cm²)</Text>
                <AreaLineChart
                  code={woundShortName(w)}
                  groups={[{ key: mainKey!, label: mainLabel!, shape: 'circle', points: main }]}
                  from={main[0].date}
                  to={today}
                  unmeasuredDates={[]}
                  selectedId={null}
                  onSelect={onMeasure}
                  height={180}
                />
              </View>
            ) : null}
            <Muted>{AREA_NOTE}</Muted>
          </>
        )}
      </View>
    </Card>
  );
}

function PhotoTab({
  photos,
  initial,
  wound: w,
  today,
  onCompare,
}: {
  photos: WoundImage[];
  initial?: string;
  wound: Wound;
  today: string;
  onCompare: () => void;
}) {
  const [picked, setPicked] = useState(initial);
  const [last, setLast] = useState(initial);
  if (initial !== last) {
    setLast(initial);
    if (initial) setPicked(initial);
  }
  const im = photos.find((x) => x.id === picked) ?? photos[0];
  if (!im) return <Empty icon="images-outline" text="Chưa có ảnh vết thương." />;
  const area = confirmedArea(im).value;
  const select = (id: string) => {
    setPicked(id);
    router.setParams({ anh: id });
  };
  return (
    <>
      <Card testID="the-anh-vet">
        <PhotoGallery context="album" plain images={photos} selected={im} select={select} title={woundShortName(w)} />
        <View>
          <InfoRow label="Ngày chụp" value={photoDate(im, today)} />
          <InfoRow
            label="Diện tích"
            value={
              area === null
                ? 'Chưa đo'
                : stampArea(im) !== null
                  ? shortAreaStatus(formatAreaDisplay(area), STAMP_METHOD)
                  : formatAreaDisplay(area)
            }
          />
        </View>
        {im.status === 'excluded' && <Muted>Bác sĩ không dùng ảnh này để theo dõi.</Muted>}
        {im.retakeRequested && (
          <Notice icon="camera-outline">{`Bác sĩ cần chụp lại ảnh này khi bạn tái khám. ${im.retakeRequested}`}</Notice>
        )}
      </Card>
      {photos.length >= 2 && (
        <Button label="So sánh hai ảnh" variant="secondary" icon="images-outline" onPress={onCompare} />
      )}
    </>
  );
}

/** Đủ nội dung bác sĩ đã chia sẻ. */
function EvaluationCard({
  evaluation: e,
  name,
  today,
  photo,
  onPhoto,
}: {
  evaluation: Evaluation;
  name?: string;
  today: string;
  photo?: WoundImage;
  onPhoto?: (id: string) => void;
}) {
  return (
    <Card testID="nhan-xet-day-du">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s }}>
        <Text accessibilityRole="header" style={{ flexGrow: 1, color: C.text, fontWeight: '700' }}>
          Bác sĩ nhận xét
        </Text>
      </View>
      {e.instructions ? <Text style={{ color: C.text }}>{e.instructions}</Text> : null}
      {e.characteristics ? <Muted>{e.characteristics}</Muted> : null}
      {e.symptoms ? <Muted>{`Triệu chứng: ${e.symptoms}`}</Muted> : null}
      {e.areaCm2 !== null ? <InfoRow label="Diện tích" value={formatAreaDisplay(e.areaCm2)} /> : null}
      {e.nextReview ? <InfoRow label="Tái khám dự kiến" value={dayLong(e.nextReview, today)} /> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text
          style={[{ color: C.textSoft, fontSize: T.small }, numeric]}
        >{`${name ?? 'Bác sĩ'}, ${dayPast(e.date, today)}`}</Text>
        {photo && onPhoto ? <TextLink label="Xem ảnh" onPress={() => onPhoto(photo.id)} /> : null}
      </View>
    </Card>
  );
}
