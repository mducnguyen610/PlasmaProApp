import { doctorWoundName } from '@/lib/woundIdentity';
import { woundShortName } from '@/lib/woundLocation';
import { woundCareStatus, woundUpdatedAt } from '@/lib/woundStatus';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/Text';

import { patientSeverity, SEVERITY } from '@/lib/access';
import { latestAreaIncrease } from '@/lib/areaChange';
import { Disclosure, LookupRow, Chip, IconBadge, PatientAvatar, StatusChip, WoundPhoto, type IconName } from '@/components/ui';
import { fmtDate, fmtDateTime, LABEL_STATUS, imageCode } from '@/lib/format';
import { formatAreaDisplay } from '@/lib/naming';
import { IMAGE_TYPE_LABEL, LABEL_STATE, labelState } from '@/lib/imageLabel';
import { useLookups, useStore } from '@/lib/store';
import { activityLabel, patientCardDate, type ActivityStamp } from '@/lib/activityGroups';
import { useActivityDay } from '@/components/ActivityHeading';
import { coverImage } from '@/lib/woundImages';
import type { Patient, WoundImage } from '@/lib/types';
import { bar, C, numeric, radius, size, T, space } from '@/theme';
import { SEVERITY_ROLE, SOURCE } from '@/theme.status';
import { TODAY_LABEL, type Attention, type TodayState } from '@/lib/attention';
import { patientIdLine, patientTitle } from '@/lib/patientIdentity';
import { shortAreaStatus } from '@/lib/areaLabel';
import { stampArea, withStampArea } from '@/lib/stampArea';

/** Một lịch hẹn: vạch màu, ngày (đỏ nếu hôm nay), tiêu đề đậm, mô tả. Dùng chung cho Trang chủ và Lịch trình. */
/** Ô ngày làm điểm neo: số ngày lớn, tháng nhỏ; nền đỏ nhạt nếu là hôm nay. */
export function DateTile({ date, today }: { date: string; today: string }) {
  const isToday = date === today;
  const [, m, d] = date.split('-');
  return (
    <View accessible accessibilityLabel={isToday ? 'Hôm nay' : `Ngày ${Number(d)} tháng ${Number(m)}`} style={{ minWidth: 56, paddingHorizontal: space.xs, paddingVertical: 6, borderRadius: radius.m, alignItems: 'center', backgroundColor: isToday ? C.primarySoft : C.card, borderWidth: 1, borderColor: isToday ? C.primary : C.border }}>
      <Text style={[{ fontSize: 22, lineHeight: 26, fontWeight: '700', color: isToday ? C.primary : C.text }, numeric]}>{Number(d)}</Text>
      <Text style={{ fontSize: T.caption, fontWeight: '600', color: isToday ? C.primary : C.textSoft }}>{isToday ? 'Hôm nay' : `Th${Number(m)}`}</Text>
    </View>
  );
}

export function AppointmentRow({ date, title, body, today }: { date: string; title: string; body?: string; today: string }) {
  const isToday = date === today;
  return (
    <View style={{ flexDirection: 'row', gap: space.m, alignItems: 'center' }}>
      <View style={{ width: 3, alignSelf: 'stretch', borderRadius: 4, backgroundColor: isToday ? bar.red : bar.blue }} />
      <View style={{ flex: 1, gap: space.xxs }}>
        <Text style={{ color: isToday ? C.red : C.primary, fontWeight: '700' }}>{isToday ? 'Hôm nay' : fmtDate(date)}</Text>
        <Text style={{ color: C.text, fontWeight: '600' }}>{title}</Text>
        {body ? <Text style={{ color: C.textSoft, fontSize: T.small, lineHeight: 21 }}>{body}</Text> : null}
      </View>
    </View>
  );
}

// Theo DESIGN_SYSTEM.md mục 6.2: đã chiếu success, bỏ lỡ warning, đến hạn hôm nay info, còn lại neutral.
const TODAY_TONE: Record<TodayState, 'green' | 'amber' | 'gray' | 'teal'> = { treated: 'green', missed: 'amber', due: 'teal', no_data: 'gray', rest: 'gray', no_plan: 'gray' };

export function PatientCard({ patient, attention, readOnly }: { patient: Patient; attention?: Attention; readOnly?: boolean }) {
  const { device, woundsOf } = useLookups();
  const { data } = useStore();
  const dev = device(patient.deviceId);
  const wounds = woundsOf(patient.id);
  const unlabeled = data.images.filter((i) => i.patientId === patient.id && i.status === 'unlabeled').length;
  const severity = patientSeverity(data, patient.id);
  const active = wounds.some((w) => w.status === 'active');
  // PP-06: vết thương đang điều trị có số đo bác sĩ nhập lần sau lớn hơn lần trước. Chỉ nêu hai con số, không kết luận lâm sàng.
  const increases = wounds.filter((w) => w.status === 'active')
    .map((w) => ({ w, inc: latestAreaIncrease(data.images.filter((i) => i.woundId === w.id)) }))
    .filter((x): x is { w: typeof x.w; inc: NonNullable<typeof x.inc> } => !!x.inc);
  const incText = increases.map(({ w, inc }) => `${w.code}: số đo ${fmtDate(inc.latestDate).slice(0, 5)} lớn hơn lần trước (${formatAreaDisplay(inc.previous)} → ${formatAreaDisplay(inc.latest)})`);
  // PP-10: ngày đánh giá gần nhất của bác sĩ trên mọi vết thương của bệnh nhân (dữ liệu đánh giá, khác số đo).
  const woundIds = new Set(wounds.map((w) => w.id));
  const lastEvalRec = data.evaluations.filter((e) => woundIds.has(e.woundId)).sort((a, b) => a.date.localeCompare(b.date)).pop();
  const lastEval = lastEvalRec?.date;
  // P1-07 (IA 2.2): bệnh nhân có từ 2 vết thì ngày đánh giá kèm mã vết.
  const lastEvalWound = lastEvalRec && wounds.length > 1 ? wounds.find((w) => w.id === lastEvalRec.woundId)?.code : undefined;
  // P1-07a (IA 2.1): dòng định danh cùng định dạng với thanh ngữ cảnh lâm sàng; mã thiết bị không nằm trong dòng định danh.
  const idLine = patientIdLine(patient);
  // P1-01b: không có vết đang điều trị thì chip "Chưa có đợt" chỉ lặp ý của dòng "không có vết thương đang điều trị"; bỏ chip, giữ dòng chữ.
  const showToday = !!attention && !(attention.state === 'no_plan' && !active);
  const reasons = attention?.reasons ?? [];
  // Một dòng trong ListCard (không còn thẻ riêng cho mỗi bệnh nhân). Bản rút gọn (08/11/2026): một dòng tên, một dòng mã; mức độ là điểm neo bên phải; chỉ hiện việc cần làm khi có.
  return (
    <Pressable onPress={() => router.push({ pathname: '/patients/[id]', params: { id: patient.id } })} accessibilityRole="button" style={({ pressed }) => ({ paddingVertical: 12, gap: space.s, opacity: pressed ? 0.7 : 1 })} accessibilityLabel={`${patientTitle(patient)}, ${idLine}${severity ? `, mức độ ${SEVERITY[severity].label}` : ''}${attention ? `, hôm nay ${TODAY_LABEL[attention.state]}` : ''}${reasons.length ? `, ${reasons.join(', ')}` : ''}${unlabeled ? `, ${unlabeled} ảnh chưa đo` : ''}${incText.length ? `, ${incText.join('; ')}` : ''}${lastEval ? `, đánh giá lần cuối ${fmtDate(lastEval)}${lastEvalWound ? ` (${lastEvalWound})` : ''}` : ''}`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
        <PatientAvatar name="" muted={!!patient.archivedAt} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: T.body, fontWeight: '700', color: C.text }}>{patientTitle(patient)}</Text>
          <Text style={[{ color: C.textSoft, fontSize: T.caption }, numeric]}>{idLine}</Text>
          {/* Giai đoạn B (CN1 H9): hồ sơ của bác sĩ khác chỉ xem. */}
          {readOnly ? <Text style={{ color: C.textSoft, fontSize: T.caption, fontWeight: '600' }}>Bác sĩ khác phụ trách · chỉ xem</Text> : null}
        </View>
        {severity ? <StatusChip status={SEVERITY_ROLE[severity]} label={SEVERITY[severity].label} /> : null}
        <Ionicons name="chevron-forward" size={18} color={C.textFaint} />
      </View>
      {attention && (showToday || reasons.length > 0) && (
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', alignItems: 'center', paddingLeft: 52 }}>
          {showToday ? <Chip label={TODAY_LABEL[attention.state]} tone={TODAY_TONE[attention.state]} /> : null}
          {/* FR10: "chưa có dữ liệu" luôn kèm lần đồng bộ cuối, để bác sĩ phân biệt máy chưa gửi với người bệnh không điều trị.
              P1-07a: mã máy chuyển từ dòng định danh xuống đây, nơi nó giúp gọi kiểm tra máy. */}
          {attention.state === 'no_data' && <Text style={{ color: C.textSoft, fontSize: T.caption }}>{dev ? `${dev.code}: ${dev.lastSync ? `đồng bộ lần cuối ${fmtDateTime(dev.lastSync)}` : 'chưa từng đồng bộ'}` : 'chưa từng đồng bộ'}</Text>}
          {/* P1-01b: lý do đầu tiên và số lý do còn lại, để lý do thứ hai (ví dụ bỏ lỡ buổi) không bị ẩn hoàn toàn. Trình đọc màn hình đọc đủ. */}
          {reasons[0] ? <Text style={{ color: C.textSoft, fontSize: T.caption, flexShrink: 1 }}>{reasons[0]}{reasons.length > 1 ? ` · +${reasons.length - 1} lý do` : ''}</Text> : null}
        </View>
      )}
      {/* Việc phụ thành một dòng chữ thay vì thêm chip (V08): mỗi dòng tối đa hai chip, mức độ và trạng thái hôm nay. */}
      {(unlabeled > 0 || !active || !dev) && (
        <Text style={{ color: C.textSoft, fontSize: T.caption, paddingLeft: 52 }}>
          {[unlabeled > 0 ? `${unlabeled} ảnh chưa đo` : null, !active ? 'không có vết thương đang điều trị' : null, !dev ? 'chưa gán thiết bị' : null].filter(Boolean).join(', ').replace(/^./, (c) => c.toUpperCase())}
        </Text>
      )}
      {incText.map((t) => (
        <View key={t} style={{ flexDirection: 'row', gap: 6, alignItems: 'center', paddingLeft: 52 }}>
          <Ionicons name="trending-up" size={16} color={C.amber} />
          <Text style={{ color: C.amber, fontSize: T.caption, fontWeight: '600', flexShrink: 1 }}>{t}</Text>
        </View>
      ))}
      {lastEval ? <Text style={{ color: C.textSoft, fontSize: T.caption, paddingLeft: 52 }}>Đánh giá lần cuối: {fmtDate(lastEval)}{lastEvalWound ? ` (${lastEvalWound})` : ''}</Text> : null}
    </Pressable>
  );
}

/** showOwner: thêm dòng ngữ cảnh hồ sơ và vị trí vết (B12 gom ảnh của nhiều bệnh nhân). Tên tệp chỉ xem ở B11 (A17). */
export function ImageTile({ image, width = 150, showOwner, hideSource }: { image: WoundImage; width?: number; showOwner?: boolean; hideSource?: boolean }) {
  const measured = withStampArea(image);
  const areaText = measured.areaCm2 !== null ? shortAreaStatus(formatAreaDisplay(measured.areaCm2), measured.measureMethod) : null;
  const st = LABEL_STATUS[image.status];
  const { patient, wound } = useLookups();
  const ownerWound = showOwner ? wound(image.woundId) : undefined;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/images/[id]', params: { id: image.id } })}
      accessibilityRole="button"
      accessibilityLabel={`Ảnh ${imageCode(image.id)}, ${areaText ?? 'chưa đo diện tích'}${image.retakeRequested ? ', cần chụp lại' : ''}`}
      style={{ width }}>
      <WoundPhoto image={image} fit="contain" style={{ width, height: width * 4 / 3, borderRadius: radius.m }} />
      <View style={{ position: 'absolute', top: 6, left: 6 }}>
        <Chip label={areaText ?? 'Chưa đo'} tone={st.tone} />
      </View>
      {image.retakeRequested && (
        <View style={{ position: 'absolute', top: 6, right: 6 }}>
          <Chip label="Chụp lại" tone="amber" icon="refresh" />
        </View>
      )}
      <Text style={{ fontSize: T.caption, color: C.text, fontWeight: '600', marginTop: 6 }}>{imageCode(image.id)} · {image.capture?.sourceDateKnown === false ? 'Ngày chụp chưa rõ' : fmtDate(image.captureDate)}</Text>
      {showOwner ? <Text style={{ fontSize: T.caption, color: C.textSoft }} numberOfLines={1}>{patientTitle(patient(image.patientId))} · {ownerWound ? woundShortName(ownerWound) : 'Chưa ghi vị trí'}</Text> : null}
      {/* Giai đoạn B (CN2 S1, A9): trạng thái nhãn và loại ảnh (ví dụ "Ảnh sau điều trị" bệnh nhân gửi). */}
      <Text style={{ fontSize: T.caption, color: C.textSoft }} numberOfLines={1}>{[LABEL_STATE[labelState(image)].label, image.label?.imageType ? IMAGE_TYPE_LABEL[image.label.imageType] : null].filter(Boolean).join(' · ')}</Text>
      {/* PP-01: ảnh có diện tích thì ghi nguồn số đo ngay dưới ảnh. */}
      {image.areaCm2 !== null && stampArea(image) === null && !hideSource ? <View style={{ flexDirection: 'row', marginTop: 4 }}><StatusChip status={SOURCE.doctor} label={SOURCE.doctor.label} /></View> : null}
    </Pressable>
  );
}

export function TaskRow({ icon, tone, title, detail, onPress }: { icon: IconName; tone: 'amber' | 'red' | 'blue' | 'violet'; title: string; detail: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${title}. ${detail}`} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: 8, minHeight: 48, opacity: pressed ? 0.7 : 1 })}>
      <IconBadge icon={icon} tone={tone} size={36} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: '600', color: C.text }}>{title}</Text>
        <Text style={{ color: C.textSoft, fontSize: T.caption }} numberOfLines={2}>{detail}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={C.textFaint} />
    </Pressable>
  );
}

/** Tổng số vết trong hồ sơ, kể cả vết đã kết thúc theo dõi. */
export function DoctorPatientCard({ patient, readOnly, activity, lastVisit, pending }: {
  patient: Patient; readOnly?: boolean; activity: ActivityStamp | undefined; lastVisit?: string | null; pending?: ReadonlyMap<string, ReadonlySet<string>>;
}) {
  const { data, server } = useStore();
  const today = useActivityDay();
  const wounds = data.wounds.filter(w => w.patientId === patient.id);
  const stamp = activityLabel(activity ?? { time: 0, hasTime: false }, today);
  // Hồ sơ máy chủ chưa tải ảnh, phiếu: không nói là chưa khám hay chưa rõ mốc.
  const date = stamp.full ? 'Cập nhật ' + (stamp.text || 'hôm nay') : server ? '' : 'Cập nhật chưa rõ';
  const visit = lastVisit === undefined || server ? '' : lastVisit ? 'Khám ' + fmtDate(lastVisit) : 'Chưa có lần khám';
  const [mostRecent, second, ...others] = readOnly ? [] : wounds
    .map(w => ({ w, at: woundUpdatedAt(w, data.images, data.plans, data.sessions) }))
    .sort((a, b) => b.at.localeCompare(a.at) || b.w.code.localeCompare(a.w.code));
  const source = { wounds, images: data.images };
  const secondTitle = second && doctorWoundName(second.w, source);
  const attention = !readOnly && !patient.archivedAt && (data.reports.some(r => !r.handled && r.patientId === patient.id)
    ? 'Có báo cáo' : wounds.some(w => woundCareStatus(w,data.plans) === 'revisit') ? 'Cần tái khám' : '');
  const title = mostRecent ? doctorWoundName(mostRecent.w, source) : patientTitle(patient);
  // Ảnh luôn thuộc vết ở tiêu đề. Hồ sơ chỉ xem không có mostRecent.
  const photo = mostRecent && coverImage(data.images, mostRecent.w.id, data.visits ?? []);
  const count = wounds.length + '\u00a0vết\u00a0thương';
  const creation = mostRecent ? patientTitle(patient) : '';
  const detail = [!second && count, visit].filter(Boolean).join(' · ');
  const tasks = !pending || readOnly ? [] : Array.from(pending, ([id, reasons]) => {
    const wound = wounds.find(w => w.id === id);
    const location = !id ? 'Vết thương mới' : !wound ? 'Chưa rõ vị trí' : second ? doctorWoundName(wound, source) : '';
    return { id, location, reason: [...reasons].join(' · ') };
  });
  const warnings = <>
    {!!attention && <Text style={{ color: C.amber, fontSize: T.small, fontWeight: '700' }}>{attention}</Text>}
    {tasks.map(({ id, location, reason }) => (
      <View key={id} style={location ? { borderLeftWidth: space.xxs, borderLeftColor: C.amber, paddingLeft: space.s, marginVertical: space.xs } : undefined}>
        {!!location && <Text style={{ color: C.text, fontSize: T.small, fontWeight: '600' }}>{location}</Text>}
        <Text style={{ color: C.amber, fontSize: T.small, fontWeight: '700' }}>{reason}</Text>
      </View>
    ))}
  </>;
  const updated = !!date && <Text testID="cap-nhat-ho-so" style={[{ color: C.textSoft, fontSize: T.caption, marginLeft: second ? 0 : 'auto' }, numeric]}>{date}</Text>;
  const info = <Text style={{ color: C.textSoft, fontSize: T.small, paddingRight: second ? 0 : space.s }}>
    {[creation, detail].filter(Boolean).join(' · ')}
  </Text>;
  const edge = second ? size.avatar : size.patientPhoto;
  const thumb = { width: edge, height: edge, borderRadius: radius.m };
  const footer = others.length > 0 && (
    <Disclosure compact testID={`mo-rong-vet-${patient.id}`} title={`Xem thêm ${others.length}\u00a0vết khác`} expandedTitle="Thu gọn">
      <View style={{ gap: space.s, paddingBottom: space.m }}>
        {others.map(({ w }) => <Text key={w.id} style={{ color: C.text, fontSize: T.small }}>
          {'+\u00a0' + doctorWoundName(w, source)}
        </Text>)}
      </View>
    </Disclosure>
  );
  return (
    <LookupRow testID={`the-bn-${patient.id}`} footer={footer} onPress={() => router.push({ pathname: '/patients/[id]', params: { id: patient.id } })}
      accessibilityLabel={[title, attention, ...tasks.flatMap(task => [task.location, task.reason]), secondTitle, second && count, creation, detail, date && 'Cập nhật gần nhất ' + patientCardDate(activity),
        readOnly ? 'Bác sĩ khác phụ trách, chỉ xem' : null, patient.archivedAt ? 'Đã lưu trữ' : null].filter(Boolean).join(', ')}>
      <View style={{ flexDirection: 'row', alignItems: second ? 'flex-start' : 'center', gap: second ? space.s : space.m }}>
        {readOnly ? null : photo ? <WoundPhoto image={photo} style={thumb} />
          : <View testID="ho-so-chua-co-anh" style={[thumb, { backgroundColor: C.surfaceMuted, alignItems: 'center', justifyContent: 'center' }]}><Ionicons name="image-outline" size={size.icon.m} color={C.textSoft} /></View>}
        <View style={{ flex: 1, gap: space.xxs }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', columnGap: space.s }}>
            <Text testID="tieu-de-ho-so" style={[{ maxWidth: '100%', paddingRight: second ? 0 : space.s, fontSize: T.body, fontWeight: '700', color: C.text }, numeric]}>{title}</Text>
            {!second && updated}
          </View>
          {!second && <>{warnings}{info}</>}
          {readOnly && <Text style={{ color: C.textSoft, fontSize: T.small, fontWeight: '600' }}>Bác sĩ khác phụ trách · chỉ xem</Text>}
        </View>
      </View>
      {second && <>
        {warnings}
        <Text style={{ color: C.text, fontSize: T.small, fontWeight: '500' }}>{'+\u00a0' + secondTitle}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', columnGap: space.s }}>
          {info}
          {updated}
        </View>
      </>}
    </LookupRow>
  );
}
