import { notify, success } from '@/lib/dialog';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Linking, Platform, View } from 'react-native';
import { NoAccess } from '@/components/roles/Guard';
import { useActivityDay } from '@/components/base/ActivityHeading';
import { PainScale } from '@/components/patient/PainScale';
import { Text } from '@/components/base/Text';
import { Button, Card, Chip, Choices, Field, Header, ListCard, Screen, Section, Segmented } from '@/components/base/ui';
import { useDiscardGuard } from '@/components/base/useDiscardGuard';
import { recordMoment } from '@/lib/roles/activityGroups';
import { localDay } from '@/lib/plan/course';
import { fmtDate, maskDateInput, maskTimeInput } from '@/lib/format';
import { occurredInput } from '@/lib/assessment/reportView';
import { woundShortName } from '@/lib/wound/woundLocation';
import { WRONG_WOUND_CONTENT, WRONG_WOUND_OUTCOME } from '@/lib/wound/wrongWound';
import { useLookups, useStore } from '@/lib/store';
import type { SymptomReport } from '@/lib/types';
import { C, space, T } from '@/theme';

// Báo triệu chứng / sự cố gửi cho người phụ trách (đặc tả mục 6).
// Ngưỡng đau 7/10 để hiện cảnh báo là đề xuất cho bản demo, cần bác sĩ xác nhận.
const HIGH_PAIN = 7;
export default function Report() {
  const params = useLocalSearchParams<{ kind?: string; woundId?: string; planId?: string }>();
  const { me, data, server, addReport } = useStore();
  const { wound, patient, device } = useLookups();
  const today = useActivityDay();
  // FR10: mở từ Thiết bị thì là sự cố thiết bị; mở từ hồ sơ vết thì là bất thường của đúng vết đó. Cùng một biểu mẫu,
  // loại báo cáo cố định theo nơi mở. Mở không kèm loại (lối cũ) thì vẫn cho chọn.
  // Mở từ câu hỏi "Đây có phải vết thương của bạn?" thì là báo phác đồ sai vết, gắn đúng phác đồ đang hỏi.
  const wrongPlan =
    params.kind === 'wrong_wound'
      ? data.plans.find((x) => x.id === params.planId && x.patientId === me?.patientId)
      : undefined;
  const fixedKind = wrongPlan
    ? 'wrong_wound'
    : params.kind === 'device' || params.kind === 'symptom'
      ? params.kind
      : null;
  const [kind, setKind] = useState<SymptomReport['kind']>(fixedKind ?? 'symptom');
  const [content, setContent] = useState(wrongPlan ? WRONG_WOUND_CONTENT : '');
  const [pain, setPain] = useState<number | null>(null);
  // Bệnh nhân hay báo sau khi đã xảy ra, nên hỏi giờ thay vì lấy giờ lưu.
  const [when, setWhen] = useState<'now' | 'other'>('now');
  const [day, setDay] = useState(() => fmtDate(localDay()));
  const [time, setTime] = useState('');
  const [timeError, setTimeError] = useState<{ field: 'day' | 'time'; error: string } | null>(null);
  // P2-06 (R2-06, A22): đã nhập mà rời màn thì hỏi trước. Không tự lưu.
  const [sent, setSent] = useState(false);
  const allowLeave = useDiscardGuard(
    (content.trim() !== (wrongPlan ? WRONG_WOUND_CONTENT : '') || pain !== null || when === 'other') && !sent,
  );
  if (!me?.patientId) return <NoAccess />;
  // P2-06 (R2-06, A21): báo cáo đã gửi của chính bệnh nhân, trạng thái lấy từ trường handled bác sĩ đánh dấu.
  const w = params.woundId ? wound(params.woundId) : undefined;
  const ownWound = w && w.patientId === me.patientId ? w : undefined;
  const ownPatient = patient(me.patientId);
  const held = device(ownPatient?.deviceId);
  const mine = data.reports.filter((r) => r.patientId === me.patientId).slice(0, 10);

  // Luồng an toàn (UR4): chọn mức đau là đủ để gửi, không bắt gõ chữ.
  const hasPain = kind === 'symptom' && pain !== null;
  const canSend = !!content.trim() || hasPain;

  const send = async () => {
    if (sent) return;
    const occurred = when === 'other' ? occurredInput(day, time) : null;
    if (occurred && 'error' in occurred) {
      setTimeError(occurred);
      return;
    }
    setSent(true);
    let held: string | null;
    try {
      held = await addReport({
        occurredAt: occurred?.at,
        patientId: me.patientId!,
        kind,
        planId: wrongPlan?.id,
        woundId: kind === 'symptom' ? ownWound?.id : undefined,
        content: content.trim() || `Mức đau ${pain}/10`,
        painLevel: kind === 'symptom' && pain !== null ? pain : undefined,
      });
    } catch (e) {
      // Stage 9C (gói D): chưa lưu được thì giữ nguyên nội dung đang nhập, mở lại nút Lưu, không rời màn.
      setSent(false);
      notify(
        'Chưa lưu được',
        `${e instanceof Error ? e.message : String(e)}\nNếu đau tăng, sốt, chảy máu hoặc mủ nhiều, hãy gọi 115 hoặc đến cơ sở y tế.`,
      );
      return;
    }
    allowLeave();
    // Không hứa thời gian phản hồi: bản demo lưu cục bộ, bác sĩ chỉ thấy khi mở ứng dụng.
    success(
      'Đã lưu báo cáo',
      `${held ?? (server ? 'Báo cáo sẽ được gửi cho bác sĩ khi có mạng.' : 'Báo cáo mới lưu trên điện thoại này, bác sĩ chưa nhận được.')} Hãy gọi bác sĩ để báo tin.\nNếu đau tăng, sốt, chảy máu hoặc mủ nhiều, hãy gọi 115 hoặc đến cơ sở y tế.`,
    );
    router.back();
  };

  // PP-15: ở 320 px tiêu đề một dòng bị cắt; cho xuống 2 dòng, giữ chữ. Câu chữ theo bảng đã duyệt C21 đến C24 (Đợt 5).
  return (
    // Giai đoạn 5 giao diện theo tác vụ: nút Lưu ở vùng nút cố định (Screen tự đẩy lên trên bàn phím khi có footer),
    // luôn thấy dù đang nhập mô tả. Khóa sau lần bấm đầu để không gửi trùng.
    <Screen
      header={
        <Header
          back
          help="report"
          title={fixedKind === 'device' ? 'Báo sự cố máy' : wrongPlan ? 'Báo phác đồ sai vết' : 'Báo bất thường'}
          identity={{
            patient: ownPatient,
            ...(kind === 'device'
              ? { location: held ? `Máy ${held.code}` : 'Bạn chưa được giao máy' }
              : ownWound
                ? { wound: ownWound.code, location: woundShortName(ownWound) }
                : { location: 'Báo chung cho hồ sơ' }),
          }}
        />
      }
      footer={
        <Button
          label="Lưu báo cáo"
          icon="save-outline"
          disabled={!canSend || sent}
          onPress={send}
          reason={
            sent
              ? undefined
              : kind === 'symptom'
                ? 'Chọn mức đau hoặc nhập mô tả để lưu.'
                : wrongPlan
                  ? 'Nhập nội dung để lưu.'
                  : 'Nhập mô tả sự cố để lưu.'
          }
        />
      }
    >
      {/* Stage 9A (bố cục riêng N08): cảnh báo khẩn cấp giữ ở đầu màn, gọn trong một hàng có biểu tượng; chọn loại báo cáo đứng riêng
          ngay dưới; mức đau và mô tả là hai thẻ tách nhau để thấy rõ chỉ cần chọn mức đau là gửi được. Câu chữ, thang đau, ngưỡng cảnh
          báo và điều kiện gửi giữ nguyên. */}
      <Card
        style={{
          backgroundColor: C.redSoft,
          boxShadow: 'none',
          flexDirection: 'row',
          gap: space.m,
          alignItems: 'flex-start',
        }}
      >
        <Ionicons name="call" size={24} color={C.red} />
        <View style={{ flex: 1, gap: space.xs }}>
          <Text style={{ color: C.red, fontWeight: '700' }}>
            Khi khẩn cấp, hãy gọi 115 hoặc đến cơ sở y tế gần nhất.
          </Text>
          <Text style={{ color: C.textBody, fontSize: T.small }}>
            {server
              ? 'Bác sĩ chỉ thấy báo cáo khi mở ứng dụng.'
              : 'Báo cáo chỉ lưu trên điện thoại này, không tự gửi đến bác sĩ.'}{' '}
            Hãy gọi bác sĩ để báo tin.
          </Text>
          {Platform.OS !== 'web' && (
            <Button
              label="Gọi 115"
              icon="call"
              variant="danger"
              onPress={() => Linking.openURL('tel:115').catch(() => {})}
            />
          )}
        </View>
      </Card>
      {!fixedKind && (
        <Segmented
          value={kind}
          onChange={setKind}
          options={[
            { value: 'symptom', label: 'Vết thương' },
            { value: 'device', label: 'Máy' },
          ]}
        />
      )}
      {kind === 'symptom' && (
        <Card>
          {/* P2-06 (R2-06): tiêu đề nhóm ghi rõ hai đầu thang; thang, ngưỡng và câu cảnh báo giữ nguyên. */}
          <Text style={{ color: C.text, fontWeight: '600' }}>Mức đau hiện tại</Text>
          <PainScale label="Mức đau" value={pain} onChange={setPain} />
          {pain !== null && pain >= HIGH_PAIN && (
            <Text accessibilityRole="alert" style={{ color: C.red, fontWeight: '700' }}>
              Mức đau {pain}/10 là đau nhiều. Hãy gọi bác sĩ hoặc đến cơ sở y tế ngay.
            </Text>
          )}
        </Card>
      )}
      {!wrongPlan && (
        <Card>
          <Text style={{ color: C.text, fontWeight: '600' }}>Xảy ra lúc nào?</Text>
          <Choices
            value={when}
            onChange={(v) => {
              setWhen(v);
              setTimeError(null);
            }}
            options={[
              { value: 'now', label: 'Bây giờ' },
              { value: 'other', label: 'Lúc khác' },
            ]}
          />
          {when === 'other' && (
            <View testID="gio-xay-ra" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
              <View style={{ flexGrow: 1, flexBasis: 128 }}>
                <Field
                  label="Ngày"
                  value={day}
                  onChangeText={(v) => {
                    setDay(maskDateInput(v));
                    setTimeError(null);
                  }}
                  keyboardType="number-pad"
                  maxLength={10}
                  placeholder="dd/mm/yyyy"
                  error={timeError?.field === 'day' ? timeError.error : null}
                />
              </View>
              <View style={{ flexGrow: 1, flexBasis: 128 }}>
                <Field
                  label="Giờ"
                  value={time}
                  onChangeText={(v) => {
                    setTime(maskTimeInput(v));
                    setTimeError(null);
                  }}
                  keyboardType="number-pad"
                  maxLength={5}
                  placeholder="hh:mm"
                  error={timeError?.field === 'time' ? timeError.error : null}
                />
              </View>
            </View>
          )}
        </Card>
      )}
      <Card flat>
        <Field
          label={kind === 'symptom' ? 'Mô tả thêm (không bắt buộc)' : wrongPlan ? 'Nội dung báo bác sĩ' : 'Mô tả sự cố'}
          value={content}
          onChangeText={setContent}
          multiline
          placeholder={kind === 'symptom' ? 'Ví dụ: rát, chảy dịch, sốt' : 'Ví dụ: máy không bật, máy báo lỗi'}
        />
      </Card>
      {mine.length > 0 && (
        <Section title="Báo cáo đã lưu" testID="bao-cao-da-luu">
          <ListCard>
            {mine.map((r) => (
              <View key={r.id} style={{ gap: space.xs, paddingVertical: space.m }}>
                <Text style={{ color: C.text, fontWeight: '600' }}>
                  {r.kind !== 'device'
                    ? `${r.woundId && wound(r.woundId) ? woundShortName(wound(r.woundId)!) : 'Vết thương'}${r.kind === 'wrong_wound' ? ', báo phác đồ sai vết' : r.painLevel != null ? `, đau ${r.painLevel}/10` : ''}`
                    : `Máy ${r.deviceId ? (device(r.deviceId)?.code ?? '') : '(chưa xác định)'}`}
                </Text>
                <Text style={{ color: C.textBody }}>{r.content}</Text>
                {r.outcome && <Text style={{ color: C.text }}>{WRONG_WOUND_OUTCOME[r.outcome]}</Text>}
                <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.s }}>
                  <Chip
                    label={r.handled ? 'Đã xử lý' : 'Chưa xử lý'}
                    tone={r.handled ? 'green' : 'gray'}
                    icon={r.handled ? 'checkmark-circle-outline' : 'time-outline'}
                  />
                  <Text style={{ color: C.textSoft, fontSize: T.small }}>
                    {recordMoment(r.occurredAt ?? r.date, today)}
                  </Text>
                </View>
              </View>
            ))}
          </ListCard>
        </Section>
      )}
    </Screen>
  );
}
