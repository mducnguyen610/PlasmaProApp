import { WoundPhotoPreview } from '@/components/images/PhotoViewer';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { AppIcon, type AppIconName } from '@/components/base/AppIcon';
import { Sheet } from '@/components/base/Sheet';
import { Text } from '@/components/base/Text';
import { Card, Button, Muted, Notice, TextLink, WoundPhoto } from '@/components/base/ui';
import { withAreaStatus } from '@/lib/wound/areaLabel';
import { localDay } from '@/lib/plan/course';
import { fmtDate } from '@/lib/format';
import { formatAreaDisplay } from '@/lib/naming';
import { patientTitle } from '@/lib/patient/patientIdentity';
import { similarRecords } from '@/lib/patient/patientMatch';
import { patientCanSeeImage } from '@/lib/patient/patientView';
import { useStore } from '@/lib/store';
import type { Patient, TreatmentPlan, Wound, WoundImage } from '@/lib/types';
import { woundVisits } from '@/lib/wound/visits';
import { doctorWoundName } from '@/lib/wound/woundIdentity';
import { WRONG_WOUND_OUTCOME, WRONG_WOUND_WAITING, wrongWoundReports } from '@/lib/wound/wrongWound';
import { coverImage } from '@/lib/images/woundImages';
import { woundShortName } from '@/lib/wound/woundLocation';
import { C, numeric, radius, radiusExtra, size, space, T } from '@/theme';

/** Nhận ra bệnh nhân bằng chính vết thương (DESIGN_SYSTEM.md 1.14). Dùng chung cho danh sách việc, kê phác đồ và giao máy. */
export const SIMILAR_TEXT = 'Có hồ sơ tương tự, xem kỹ ảnh vết';

/** Khung trống khi vết chưa có ảnh hoặc ảnh chưa tải về. */
function NoPhoto({ height, text }: { height: number; text?: string }) {
  return (
    <View
      testID="chua-co-anh-doi-chieu"
      style={{
        height,
        borderRadius: radius.m,
        backgroundColor: C.surfaceMuted,
        alignItems: 'center',
        justifyContent: 'center',
        gap: space.xs,
        padding: space.s,
      }}
    >
      <Ionicons name="image-outline" size={size.icon.l} color={C.textSoft} />
      {text ? <Muted style={{ textAlign: 'center' }}>{text}</Muted> : null}
    </View>
  );
}

/** Ảnh vết ở đầu một dòng việc. Biểu tượng loại việc nằm ở góc ảnh; vết chưa có ảnh thì chỉ còn biểu tượng. */
export function WoundThumb({
  woundId,
  icon,
  color = C.textSoft,
}: {
  woundId?: string;
  icon: AppIconName;
  color?: string;
}) {
  const { data } = useStore();
  const image = woundId ? coverImage(data.images, woundId, data.visits ?? []) : undefined;
  if (!image)
    return (
      <View style={{ width: size.taskPhoto, alignItems: 'center' }}>
        <AppIcon name={icon} size={size.icon.l} color={color} />
      </View>
    );
  return (
    <View>
      <WoundPhoto image={image} style={{ width: size.taskPhoto, height: size.taskPhoto, borderRadius: radius.m }} />
      <View
        style={{
          position: 'absolute',
          right: -space.xs,
          bottom: -space.xs,
          padding: space.xxs,
          borderRadius: radiusExtra.pill,
          backgroundColor: C.card,
        }}
      >
        <AppIcon name={icon} size={size.icon.s} color={color} />
      </View>
    </View>
  );
}

/** Một vết để đối chiếu: ảnh gần nhất, giới và tuổi, ghi chú nhận diện, vị trí, lần khám gần nhất. */
function WoundFacts({
  patient,
  wound,
  height,
  heading,
}: {
  patient: Patient;
  wound: Wound;
  height: number;
  heading?: string;
}) {
  const { data } = useStore();
  const image = coverImage(data.images, wound.id, data.visits ?? []);
  const images = data.images.filter((x) => x.woundId === wound.id);
  const last = woundVisits(wound.id, images, data.evaluations, data.visits ?? []).at(-1);
  const area = last?.areaCm2 != null ? withAreaStatus(formatAreaDisplay(last.areaCm2), last.areaMethod) : '';
  return (
    <View style={{ gap: space.s }}>
      {heading ? <Text style={{ color: C.textSoft, fontSize: T.small, fontWeight: '600' }}>{heading}</Text> : null}
      {image ? (
        <WoundPhoto image={image} full style={{ width: '100%', height, borderRadius: radius.m }} />
      ) : (
        <NoPhoto height={height} text="Chưa có ảnh để đối chiếu" />
      )}
      <View style={{ gap: space.xxs }}>
        <Text style={[{ color: C.text, fontSize: T.body, fontWeight: '700' }, numeric]}>{patientTitle(patient)}</Text>
        {patient.cue ? <Text style={{ color: C.text, fontSize: T.small }}>{patient.cue}</Text> : null}
        <Text style={{ color: C.textSoft, fontSize: T.small }}>{doctorWoundName(wound, data)}</Text>
        <Text style={[{ color: C.textSoft, fontSize: T.small }, numeric]}>
          {last ? [`Khám gần nhất ${fmtDate(last.date)}`, area].filter(Boolean).join(' · ') : 'Chưa có lần khám'}
        </Text>
      </View>
    </View>
  );
}

/** Một hàng nhắc đang làm với ai, đặt trong hộp hỏi ngắn như gia hạn, tiếp tục phác đồ. */
export function PatientRow({ patient, wound }: { patient: Patient; wound: Wound }) {
  const { data } = useStore();
  const image = coverImage(data.images, wound.id, data.visits ?? []);
  const side = { width: size.patientPhoto, height: size.patientPhoto } as const;
  return (
    <View testID="hang-nhan-dien" style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
      {image ? (
        <WoundPhoto image={image} style={{ ...side, borderRadius: radius.m }} />
      ) : (
        <View style={side}>
          <NoPhoto height={size.patientPhoto} />
        </View>
      )}
      <View style={{ flex: 1, gap: space.xxs }}>
        <Text style={[{ color: C.text, fontWeight: '700' }, numeric]}>{patientTitle(patient)}</Text>
        {patient.cue ? <Text style={{ color: C.text, fontSize: T.small }}>{patient.cue}</Text> : null}
        <Text style={{ color: C.textSoft, fontSize: T.small }}>{doctorWoundName(wound, data)}</Text>
      </View>
    </View>
  );
}

/** Ảnh lần trước cạnh ảnh vừa chụp, để phát hiện chụp nhầm hồ sơ trước khi lưu. Không kết luận vết tốt lên hay xấu đi. */
export function LastPhotoCompare({
  last,
  now,
  lastDate,
  warning,
}: {
  last?: WoundImage;
  now?: WoundImage;
  lastDate: string | null;
  warning: string | null;
}) {
  if (!last || !now) return null;
  // Ảnh vừa chụp đang ở ngay trên nên chỉ thêm ảnh lần trước, chạm để phóng to.
  return (
    <Card testID="so-lan-truoc">
      <View style={{ flexDirection: 'row', gap: space.m }}>
        <WoundPhotoPreview compact image={last} label="Phóng to ảnh lần trước" title="Ảnh lần trước" />
        <View style={{ flex: 1, gap: space.xs }}>
          <Text accessibilityRole="header" style={{ color: C.text, fontWeight: '700' }}>
            Cùng một vết thương?
          </Text>
          <Text style={[{ color: C.textBody, fontSize: T.small }, numeric]}>
            {lastDate ? `Ảnh lần trước, ${fmtDate(lastDate)}` : 'Ảnh lần trước'}
          </Text>
        </View>
      </View>
      {warning ? <Notice>{warning}</Notice> : null}
      <Muted>Nếu không phải cùng một vết, hãy thoát và chụp lại ở đúng hồ sơ. Hồ sơ này chưa thay đổi.</Muted>
    </Card>
  );
}

/** Hồ sơ đang mở cạnh các hồ sơ dễ nhầm, ảnh cùng cỡ để so. Trả null khi không có hồ sơ tương tự. */
export function SimilarPhotos({ patient, woundId }: { patient: Patient; woundId?: string }) {
  const { data } = useStore();
  const similar = similarRecords(data, patient, localDay(), woundId);
  if (!similar.length) return null;
  const shown = similar.slice(0, 3);
  const own = shown[0].own;
  const hasPhoto = !!coverImage(data.images, own.id, data.visits ?? []);
  const half = { flexBasis: '45%', flexGrow: 1, maxWidth: '50%' } as const;
  return (
    <View testID="so-anh-tuong-tu" style={{ gap: space.s }}>
      <Notice icon="images-outline">{`${similar.length} hồ sơ tương tự. ${hasPhoto ? 'So ảnh với vết thương trước mặt.' : 'Hồ sơ này chưa có ảnh, hãy so tuổi, vị trí và ghi chú nhận diện.'}`}</Notice>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.m }}>
        <View style={half}>
          <WoundFacts patient={patient} wound={own} height={140} heading="Hồ sơ đang mở" />
        </View>
        {shown.map((x) => (
          <View key={x.patient.id} style={half}>
            <WoundFacts patient={x.patient} wound={x.wound} height={140} heading="Hồ sơ tương tự" />
          </View>
        ))}
      </View>
      {similar.length > shown.length ? (
        <Muted>{`Còn ${similar.length - shown.length} hồ sơ tương tự khác trong danh sách bệnh nhân.`}</Muted>
      ) : null}
    </View>
  );
}

/** Nút hiện đúng chỗ nút vừa bấm nên bỏ qua lần chạm trong khoảng này. */
const ARM_AFTER_MS = 800;

/**
 * Hỏi "Đúng bệnh nhân này?" ngay trước khi lưu phác đồ hoặc giao máy. Chỉ dùng cho các việc đó, vì hỏi ở mọi thao tác thì bác sĩ sẽ bấm theo
 * thói quen. `onUnsure` không lưu gì và giữ dữ liệu đã nhập.
 */
export function PatientCheck({
  visible,
  patient,
  wounds,
  detail,
  confirmLabel,
  onConfirm,
  onUnsure,
  onClose,
}: {
  visible: boolean;
  patient: Patient;
  wounds: Wound[];
  /** Việc sắp làm, ví dụ mã máy sẽ giao. */ detail?: ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  onUnsure: () => void;
  onClose: () => void;
}) {
  const { data } = useStore();
  if (!visible) return null;
  const risky = wounds.filter((w) => similarRecords(data, patient, localDay(), w.id).length);
  return (
    <Sheet
      visible
      title="Đúng bệnh nhân này?"
      testID="hop-doi-chieu"
      onClose={onClose}
      footer={
        <View style={{ gap: space.s }}>
          <Button label={confirmLabel} testID="doi-chieu-dung" onPress={onConfirm} armAfterMs={ARM_AFTER_MS} />
          <Button label="Chưa chắc" testID="doi-chieu-chua-chac" variant="secondary" onPress={onUnsure} />
        </View>
      }
    >
      {detail}
      {wounds.map((w) =>
        risky.includes(w) ? (
          <SimilarPhotos key={w.id} patient={patient} woundId={w.id} />
        ) : (
          <WoundFacts key={w.id} patient={patient} wound={w} height={wounds.length > 1 ? 140 : 220} />
        ),
      )}
      <TextLink
        label="Chọn bệnh nhân khác"
        onPress={() => {
          onClose();
          router.navigate('/doctor/patients');
        }}
      />
    </Sheet>
  );
}

/** Bệnh nhân tự xác nhận vết của phác đồ mới. Chỉ dùng ảnh bác sĩ đã cho bệnh nhân xem; không có thì hỏi theo vị trí. Đã báo sai vết thì chờ bác sĩ trả lời, không hỏi lại. */
export function OwnWoundQuestion({
  plan,
  wound,
  value,
  onChange,
}: {
  plan: TreatmentPlan;
  wound: Wound;
  value: boolean | null;
  onChange: (v: boolean) => void;
}) {
  const { data } = useStore();
  const image = coverImage(
    data.images.filter((x) => x.woundId === wound.id && patientCanSeeImage(x)),
    wound.id,
    data.visits ?? [],
  );
  const reports = wrongWoundReports(data.reports, plan);
  const waiting = reports.some((r) => !r.handled);
  return (
    <View testID="vet-cua-ban" style={{ gap: space.m }}>
      <Text accessibilityRole="header" style={{ color: C.text, fontSize: T.cardTitle, fontWeight: '700' }}>
        {waiting ? 'Đang chờ bác sĩ trả lời' : 'Đây có phải vết thương của bạn?'}
      </Text>
      {image ? <WoundPhoto image={image} full style={{ width: '100%', height: 180, borderRadius: radius.m }} /> : null}
      <Text style={{ color: C.text, fontSize: T.body, fontWeight: '600' }}>{woundShortName(wound)}</Text>
      {waiting ? (
        <Notice tone="red">{WRONG_WOUND_WAITING}</Notice>
      ) : (
        <>
          {reports[0]?.outcome ? <Notice tone="amber">{WRONG_WOUND_OUTCOME[reports[0].outcome]}</Notice> : null}
          <View style={{ flexDirection: 'row', gap: space.s }}>
            {(
              [
                [true, 'Đúng', 'vet-dung'],
                [false, 'Không', 'vet-khong-phai'],
              ] as const
            ).map(([v, label, testID]) => (
              <View key={testID} style={{ flex: 1 }}>
                <Button
                  label={label}
                  testID={testID}
                  accessibilityLabel={value === v ? `${label}, đã chọn` : label}
                  variant={value === v ? 'primary' : 'secondary'}
                  onPress={() => onChange(v)}
                />
              </View>
            ))}
          </View>
          {value === false ? (
            <>
              <Notice tone="red">Không điều trị theo phác đồ này. Hãy báo cho bác sĩ.</Notice>
              <Button
                label="Báo cho bác sĩ"
                variant="secondary"
                icon="chatbubble-ellipses-outline"
                onPress={() =>
                  router.push({
                    pathname: '/report',
                    params: { kind: 'wrong_wound', woundId: wound.id, planId: plan.id },
                  })
                }
              />
            </>
          ) : null}
        </>
      )}
    </View>
  );
}
