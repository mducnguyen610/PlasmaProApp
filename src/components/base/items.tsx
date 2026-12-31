import { doctorWoundName } from '@/lib/wound/woundIdentity';
import { woundShortName } from '@/lib/wound/woundLocation';
import { lastExams, woundCareStatus, woundUpdatedAt } from '@/lib/wound/woundStatus';
import { AppIcon } from '@/components/base/AppIcon';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/base/Text';

import { Disclosure, LookupRow, Chip, StatusChip, WoundPhoto } from '@/components/base/ui';
import { fmtDate, LABEL_STATUS, imageCode } from '@/lib/format';
import { formatAreaDisplay } from '@/lib/naming';
import { IMAGE_TYPE_LABEL, LABEL_STATE, labelState } from '@/lib/images/imageLabel';
import { useLookups, useStore } from '@/lib/store';
import { activityLabel, patientCardDate, type ActivityStamp } from '@/lib/roles/activityGroups';
import { useActivityDay } from '@/components/base/ActivityHeading';
import { coverImage } from '@/lib/images/woundImages';
import type { Patient, WoundImage } from '@/lib/types';
import { photoName } from '@/lib/images/photoShape';
import { C, numeric, radius, size, T, space } from '@/theme';
import { SOURCE } from '@/theme.status';
import { SIMILAR_TEXT } from '@/components/patient/PatientCheck';
import { patientTitle } from '@/lib/patient/patientIdentity';
import { similarRecords } from '@/lib/patient/patientMatch';
import { shortAreaStatus } from '@/lib/wound/areaLabel';
import { stampArea, withStampArea } from '@/lib/measure/stampArea';

/** Một lịch hẹn: vạch màu, ngày (đỏ nếu hôm nay), tiêu đề đậm, mô tả. Dùng chung cho Trang chủ và Lịch trình. */
/** showOwner: thêm dòng ngữ cảnh hồ sơ và vị trí vết (B12 gom ảnh của nhiều bệnh nhân). Tên tệp chỉ xem ở B11 (A17). */
export function ImageTile({
  image,
  width = 150,
  showOwner,
  hideSource,
}: {
  image: WoundImage;
  width?: number;
  showOwner?: boolean;
  hideSource?: boolean;
}) {
  const measured = withStampArea(image);
  const areaText =
    measured.areaCm2 !== null ? shortAreaStatus(formatAreaDisplay(measured.areaCm2), measured.measureMethod) : null;
  const st = LABEL_STATUS[image.status];
  const { patient, wound } = useLookups();
  const ownerWound = showOwner ? wound(image.woundId) : undefined;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/images/[id]', params: { id: image.id } })}
      accessibilityRole="button"
      accessibilityLabel={`Ảnh ${imageCode(image.id)}, ${areaText ?? 'chưa đo diện tích'}${image.retakeRequested ? ', cần chụp lại' : ''}`}
      style={{ width }}
    >
      <WoundPhoto image={image} fit="contain" style={{ width, height: (width * 4) / 3, borderRadius: radius.m }} />
      <View style={{ position: 'absolute', top: 6, left: 6 }}>
        <Chip label={areaText ?? 'Chưa đo'} tone={st.tone} />
      </View>
      {image.retakeRequested && (
        <View style={{ position: 'absolute', top: 6, right: 6 }}>
          <Chip label="Chụp lại" tone="amber" icon="camera-outline" />
        </View>
      )}
      <Text style={{ fontSize: T.caption, color: C.text, fontWeight: '600', marginTop: space.s }}>
        {photoName(image)}
      </Text>
      {showOwner ? (
        <Text style={{ fontSize: T.caption, color: C.textSoft }} numberOfLines={1}>
          {patientTitle(patient(image.patientId))} · {ownerWound ? woundShortName(ownerWound) : 'Chưa ghi vị trí'}
        </Text>
      ) : null}
      {/* Giai đoạn B (CN2 S1, A9): trạng thái nhãn và loại ảnh (ví dụ "Ảnh sau điều trị" bệnh nhân gửi). */}
      <Text style={{ fontSize: T.caption, color: C.textSoft }} numberOfLines={1}>
        {[LABEL_STATE[labelState(image)].label, image.label?.imageType ? IMAGE_TYPE_LABEL[image.label.imageType] : null]
          .filter(Boolean)
          .join(' · ')}
      </Text>
      {/* PP-01: ảnh có diện tích thì ghi nguồn số đo ngay dưới ảnh. */}
      {image.areaCm2 !== null && stampArea(image) === null && !hideSource ? (
        <View style={{ flexDirection: 'row', marginTop: space.xs }}>
          <StatusChip status={SOURCE.doctor} label={SOURCE.doctor.label} />
        </View>
      ) : null}
    </Pressable>
  );
}

/** Tổng số vết trong hồ sơ, kể cả vết đã kết thúc theo dõi. */
export function DoctorPatientCard({
  patient,
  readOnly,
  activity,
  lastVisit,
  pending,
}: {
  patient: Patient;
  readOnly?: boolean;
  activity: ActivityStamp | undefined;
  lastVisit?: string | null;
  pending?: ReadonlyMap<string, ReadonlySet<string>>;
}) {
  const { data, server } = useStore();
  const today = useActivityDay();
  const wounds = data.wounds.filter((w) => w.patientId === patient.id);
  const stamp = activityLabel(activity ?? { time: 0, hasTime: false }, today);
  // Hồ sơ máy chủ chưa tải ảnh, phiếu: không nói là chưa khám hay chưa rõ mốc.
  const date = stamp.full ? 'Cập nhật ' + (stamp.text || 'hôm nay') : server ? '' : 'Cập nhật chưa rõ';
  const visit = lastVisit === undefined || server ? '' : lastVisit ? 'Khám ' + fmtDate(lastVisit) : 'Chưa có lần khám';
  const [mostRecent, second, ...others] = readOnly
    ? []
    : wounds
        .map((w) => ({ w, at: woundUpdatedAt(w, data.images, data.plans, data.sessions) }))
        .sort((a, b) => b.at.localeCompare(a.at) || b.w.code.localeCompare(a.w.code));
  const source = { wounds, images: data.images };
  const secondTitle = second && doctorWoundName(second.w, source);
  const attention =
    !readOnly &&
    !patient.archivedAt &&
    (data.reports.some((r) => !r.handled && r.patientId === patient.id)
      ? 'Có báo cáo'
      : wounds.some((w) => woundCareStatus(w, data.plans, lastExams(data)) === 'revisit')
        ? 'Cần tái khám'
        : '');
  const title = patientTitle(patient, today);
  const place = mostRecent ? doctorWoundName(mostRecent.w, source) : '';
  const similar = !readOnly && !patient.archivedAt && similarRecords(data, patient, today).length > 0;
  // Ảnh luôn thuộc vết ở dòng vị trí đầu tiên. Hồ sơ chỉ xem không có mostRecent.
  const photo = mostRecent && coverImage(data.images, mostRecent.w.id, data.visits ?? []);
  const count = wounds.length + '\u00a0vết\u00a0thương';
  // Hồ sơ một vết: dòng vị trí đã là vết đó nên không ghi thêm "1 vết thương".
  const detail = [wounds.length !== 1 && !second && count, visit].filter(Boolean).join(' · ');
  const tasks =
    !pending || readOnly
      ? []
      : Array.from(pending, ([id, reasons]) => {
          const wound = wounds.find((w) => w.id === id);
          const location = !id
            ? 'Vết thương mới'
            : !wound
              ? 'Chưa rõ vị trí'
              : second
                ? doctorWoundName(wound, source)
                : '';
          return { id, location, reason: [...reasons].join(' · ') };
        });
  const warnings = (
    <>
      {tasks.map(({ id, location, reason }) => (
        <View
          key={id}
          style={
            location
              ? { borderLeftWidth: space.xxs, borderLeftColor: C.amber, paddingLeft: space.s, marginVertical: space.xs }
              : undefined
          }
        >
          {!!location && <Text style={{ color: C.text, fontSize: T.small, fontWeight: '600' }}>{location}</Text>}
          <Text style={{ color: C.amber, fontSize: T.small, fontWeight: '700' }}>{reason}</Text>
        </View>
      ))}
    </>
  );
  const updated = !!date && (
    <Text testID="cap-nhat-ho-so" style={[{ color: C.textSoft, fontSize: T.caption }, numeric]}>
      {date}
    </Text>
  );
  const info = !!detail && <Text style={{ color: C.textSoft, fontSize: T.small }}>{detail}</Text>;
  const thumb = { width: size.patientPhoto, height: size.patientPhoto, borderRadius: radius.m };
  const footer = others.length > 0 && (
    <Disclosure
      compact
      testID={`mo-rong-vet-${patient.id}`}
      title={`Xem thêm ${others.length}\u00a0vết khác`}
      expandedTitle="Thu gọn"
    >
      <View style={{ gap: space.s, paddingBottom: space.m }}>
        {others.map(({ w }) => (
          <Text key={w.id} style={{ color: C.text, fontSize: T.small }}>
            {'+\u00a0' + doctorWoundName(w, source)}
          </Text>
        ))}
      </View>
    </Disclosure>
  );
  return (
    <LookupRow
      testID={`the-bn-${patient.id}`}
      footer={footer}
      onPress={() => router.push({ pathname: '/patients/[id]', params: { id: patient.id } })}
      accessibilityLabel={[
        title,
        patient.cue,
        place,
        similar && SIMILAR_TEXT,
        attention,
        ...tasks.flatMap((task) => [task.location, task.reason]),
        secondTitle,
        second && count,
        detail,
        date && 'Cập nhật gần nhất ' + patientCardDate(activity),
        readOnly ? 'Bác sĩ khác phụ trách, chỉ xem' : null,
        patient.archivedAt ? 'Đã lưu trữ' : null,
      ]
        .filter(Boolean)
        .join(', ')}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.m }}>
        {readOnly ? null : photo ? (
          <WoundPhoto image={photo} style={thumb} />
        ) : (
          <View
            testID="ho-so-chua-co-anh"
            style={[thumb, { backgroundColor: C.surfaceMuted, alignItems: 'center', justifyContent: 'center' }]}
          >
            <AppIcon name="image-outline" size={size.icon.m} color={C.textSoft} />
          </View>
        )}
        <View style={{ flex: 1, gap: space.xxs }}>
          <Text testID="tieu-de-ho-so" style={[{ fontSize: T.body, fontWeight: '700', color: C.text }, numeric]}>
            {title}
          </Text>
          {!!patient.cue && (
            <Text testID="ghi-chu-nhan-dien" style={{ color: C.text, fontSize: T.small }}>
              {patient.cue}
            </Text>
          )}
          {!!place && (
            <Text testID="vi-tri-vet" style={{ color: C.text, fontSize: T.small }}>
              {place}
            </Text>
          )}
          {second && <Text style={{ color: C.text, fontSize: T.small }}>{'+\u00a0' + secondTitle}</Text>}
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'baseline',
              columnGap: space.s,
            }}
          >
            {updated}
            {!!attention && <Text style={{ color: C.amber, fontSize: T.small, fontWeight: '700' }}>{attention}</Text>}
          </View>
          {info}
          {similar && (
            <Text testID="ho-so-tuong-tu" style={{ color: C.amber, fontSize: T.small, fontWeight: '600' }}>
              {SIMILAR_TEXT}
            </Text>
          )}
          {warnings}
          {readOnly && (
            <Text style={{ color: C.textSoft, fontSize: T.small, fontWeight: '600' }}>
              Bác sĩ khác phụ trách · chỉ xem
            </Text>
          )}
        </View>
      </View>
    </LookupRow>
  );
}
